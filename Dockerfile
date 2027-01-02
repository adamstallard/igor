# syntax=docker/dockerfile:1
#
# One image for running Igor, developing it and testing it in CI. Igor runs on node and shells
# out to git, gh and the claude CLI, and for a two-phase role to openspec and the spec-check skill.
# Each version is pinned here and nowhere else.
#
#   docker build --target runtime     .   # the igor CLI on PATH; deploy/docker-compose.yml
#   docker build --target development .   # node, git, gh and claude, no Igor; .devcontainer and CI
#
# To upgrade a pin, change its ARG below; gh's two checksums change with its version.
# docs/deployment.md says what to check first. The claude pin matters most: Igor parses that CLI's stream output for results,
# cost and usage, so a new release can change what Igor reads without anything failing loudly.
#
# Nothing secret is baked in. The claude subscription tokens and the GitHub App key arrive at
# run time, through the env_file and secrets in deploy/docker-compose.yml.

ARG NODE_VERSION=26.15.1
# The git, python and jq pins are Debian package versions, epoch and revision included. Each python
# pin covers a family of packages that depend on one another at exactly that version, and the
# base stage's apt-get install names every member. PYTHON3_VERSION: python3, python3-minimal,
# libpython3-stdlib. PYTHON3_13_VERSION: python3.13, python3.13-minimal, libpython3.13-stdlib,
# libpython3.13-minimal. JQ_VERSION covers jq and libjq1, which only the
# development stage installs.
ARG GIT_VERSION=1:2.47.3-0+deb13u1
ARG PYTHON3_VERSION=3.13.5-1
ARG PYTHON3_13_VERSION=3.13.5-2+deb13u5
ARG JQ_VERSION=1.7.1-6+deb13u4
ARG GH_VERSION=2.94.0
ARG GH_SHA256_AMD64=a757f1ba6db18f4de8cbadb244843a5f89bc75b5e7c6fc127d2bd77fbd12ed62
ARG GH_SHA256_ARM64=705a23b70b0f1b7ba4c302fdcef392ce3edaacfa7ce8e85e4d93d72ea800a538
ARG CLAUDE_CODE_VERSION=2.1.296
ARG OPENSPEC_VERSION=2.0.0
# A commit on the main branch of https://github.com/adamstallard/shared-skills. OPENSPEC_VERSION
# must be at least the OPENSPEC_SINCE that this commit's spec_check.py sets.
ARG SHARED_SKILLS_COMMIT=5574a456d538b537c3cf6097bd98bcd820b51509

# --- gh, the release binary checked against its published checksum ---------------------------
FROM node:${NODE_VERSION}-trixie-slim AS gh
ARG GH_VERSION
ARG GH_SHA256_AMD64
ARG GH_SHA256_ARM64
ARG TARGETARCH
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /build
RUN case "${TARGETARCH}" in \
      amd64) sum="${GH_SHA256_AMD64}" ;; \
      arm64) sum="${GH_SHA256_ARM64}" ;; \
      *) echo "no gh checksum for ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
 && curl -fsSLo gh.tar.gz \
      "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${TARGETARCH}.tar.gz" \
 && echo "${sum}  gh.tar.gz" | sha256sum -c - \
 && tar -xzf gh.tar.gz --strip-components=1 \
 && install -m 755 bin/gh /usr/local/bin/gh

# --- base: node, git, gh and claude, shared by every target below ----------------------------
FROM node:${NODE_VERSION}-trixie-slim AS base
ARG GIT_VERSION
ARG PYTHON3_VERSION
ARG PYTHON3_13_VERSION
ARG GH_VERSION
ARG CLAUDE_CODE_VERSION
# git and python3 from Debian at exactly the pinned package versions. Every package of a python
# family is named here. An unnamed one would come in at its newest revision, and that revision
# requires the rest of its family at the same newer revision, not the pinned one, so the build
# would fail the day Debian published an update. Named, the build fails only once Debian drops
# the pinned revision from its archive.
# python3 runs the Python scripts of the skills a worker loads, and prose.py, which Igor runs to
# check the signature on text a worker wants to publish.
# ca-certificates lets git, gh and claude verify TLS. less is the pager git and gh use.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      "git=${GIT_VERSION}" \
      "python3=${PYTHON3_VERSION}" "python3-minimal=${PYTHON3_VERSION}" \
      "libpython3-stdlib=${PYTHON3_VERSION}" \
      "python3.13=${PYTHON3_13_VERSION}" "python3.13-minimal=${PYTHON3_13_VERSION}" \
      "libpython3.13-stdlib=${PYTHON3_13_VERSION}" "libpython3.13-minimal=${PYTHON3_13_VERSION}" \
      ca-certificates less \
 && rm -rf /var/lib/apt/lists/*
COPY --from=gh /usr/local/bin/gh /usr/local/bin/gh
# The npm package installs the native binary for this platform from a version-locked
# optional dependency, so the version here is the version that runs.
RUN npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" \
 && npm cache clean --force
# Without this, claude's background updater replaces the pinned binary in a running container.
# With it, claude changes version only when the image is rebuilt with a new pin.
ENV DISABLE_AUTOUPDATER=1
# A build that installed some other version of git, python, gh or claude fails here. The base
# image tag already fixes node's version.
RUN [ "$(dpkg-query -W -f='${Version}' git)" = "${GIT_VERSION}" ] \
 && [ "$(dpkg-query -W -f='${Version}' python3)" = "${PYTHON3_VERSION}" ] \
 && [ "$(dpkg-query -W -f='${Version}' python3.13)" = "${PYTHON3_13_VERSION}" ] \
 && gh --version | grep -q "^gh version ${GH_VERSION} " \
 && claude --version | grep -q "^${CLAUDE_CODE_VERSION} "

# --- development: the tools and no Igor, for the devcontainer and CI ------------------------
FROM base AS development
ARG JQ_VERSION
# jq is for tests that run a script written for GitHub's runners, which have it. Igor itself does
# not use it, so the runtime image leaves it out.
RUN apt-get update \
 && apt-get install -y --no-install-recommends "jq=${JQ_VERSION}" "libjq1=${JQ_VERSION}" \
 && rm -rf /var/lib/apt/lists/* \
 && [ "$(dpkg-query -W -f='${Version}' jq)" = "${JQ_VERSION}" ]
# The devcontainer and CI both mount the checkout at /workspace. Under a different owner git
# refuses to read it. Some tests need git to read it: they run igor init on the checkout, and
# init asks git which repository a directory is in before it refuses igor's own installation.
# Only /workspace is trusted, because
# tests that simulate a foreign owner need git to keep refusing everywhere else.
RUN git config --system --add safe.directory /workspace \
 # Tests create repositories and check out main by name, so git's default branch must be main.
 && git config --system init.defaultBranch main
WORKDIR /workspace
USER node

# --- build: compile the CLI from source ------------------------------------------------------
FROM base AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# --- skills: spec-check at the pinned commit --------------------------------------------------
FROM base AS skills
ARG SHARED_SKILLS_COMMIT
WORKDIR /build
# git checks what it fetches against the commit's hash, so no other content can arrive under it.
RUN git init -q . \
 && git fetch -q --depth 1 https://github.com/adamstallard/shared-skills "${SHARED_SKILLS_COMMIT}" \
 && git checkout -q FETCH_HEAD -- .agents/skills/spec-check

# --- runtime: the built igor CLI on PATH -----------------------------------------------------
# Laid out the way the published package is: dist, templates and the example config beside
# package.json. igor reads templates and the example config from the directory above dist.
# There is no src, so igor's check that dist is older than src finds nothing to warn about.
FROM base AS runtime
# igor serve stops a worker by killing its whole process group at once. The worker dies in the
# same instant as its children, so it never reaps them, and they pass to PID 1 as zombies.
# node as PID 1 reaps only children it spawned itself, so the zombies would accumulate. tini
# as PID 1 reaps them and passes SIGTERM on to igor.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/*
ENTRYPOINT ["/usr/bin/tini", "--"]
WORKDIR /opt/igor
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /build/dist ./dist
COPY templates ./templates
COPY igor.config.example.yaml ./
RUN ln -s /opt/igor/dist/cli.js /usr/local/bin/igor
# A two-phase role needs openspec and the spec-check skill. Root owns both, so a worker, which runs
# as node, cannot change the tools that check its work.
ARG OPENSPEC_VERSION
RUN npm install -g "@fission-ai/openspec@${OPENSPEC_VERSION}" \
 && npm cache clean --force \
 && [ "$(openspec --version)" = "${OPENSPEC_VERSION}" ]
COPY --from=skills /build/.agents/skills/spec-check ./skills/skills/spec-check
# deploy/docker-compose.yml mounts the lore repository here. A host directory keeps its host
# owner, and git refuses a repository it does not own without this.
RUN git config --system --add safe.directory /srv/lore
WORKDIR /srv/lore
USER node
# The build fails here in three cases: the spec-check skill is not where Igor looks for it, openspec
# is older than that skill needs, or the skill's script, spec_check.py, does not start. The first
# command is the check that Igor makes at the start of a two-phase role.
RUN node --input-type=module -e "import { findSpecCheck } from '/opt/igor/dist/spec-check.js'; \
      await findSpecCheck({ name: 'any', workflow: 'two-phase' }, 'serve')" \
 && python3 -I /opt/igor/skills/skills/spec-check/scripts/spec_check.py --help > /dev/null
