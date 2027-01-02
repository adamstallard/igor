# Running an Igor

Igor is self-hosted, and not by preference. An Igor runs on Claude subscription seats, and
Anthropic does not let an outside vendor run Igors for you on yours. Every team runs its own.
[§6.8](architecture.md#68-igor-is-necessarily-self-hosted--constraint) quotes the terms, and
says what they leave open about seats lent to a team's own server.

The runnable parts are in [`deploy/`](../deploy). This document covers what cannot be scripted:
credentials, and the handful of things that go wrong.

## What the machine needs

Igor shells out rather than reimplementing, so four things must be on the path:

| | for |
|---|---|
| `git` | cloning a working tree per task |
| `gh` | the tracker and the code host |
| `claude` | triage, execution, and reading a seat's usage |
| `node` 26+ | Igor itself |

The floor is 26 rather than something older because Igor resolves provider reset phrases with
`Temporal`, which 26 is the first release to ship unflagged.

The image in [Docker](#docker) below carries all four at exact versions, which are the ones CI
tests against. On a host you install them yourself; matching those versions gets you what CI
tested.

**To run Igor under systemd, first create its user and the directory for its credentials.**
`deploy/igor.service` runs Igor as the user `igor`, and its credentials go in `/etc/igor`. The commands
below create both, and copy `deploy/env.example` to `/etc/igor/env`, the environment file. Later steps
say which values to set in that file, and which other files to add to the directory. Run the commands
from a clone of the [Igor repository](https://github.com/adamstallard/igor), which holds `deploy/`:

```bash
sudo useradd --create-home --user-group igor
sudo install -d -o igor -g igor -m 0700 /etc/igor
sudo install -o igor -g igor -m 0600 deploy/env.example /etc/igor/env
```

**"On the path" means the service's path, not your shell's.** A service inherits no shell
profile, and systemd's default `PATH` doesn't include `~/.local/bin`, which is where `claude`'s
native installer puts it for whoever ran the installer. `deploy/igor.service` sets
`Environment=PATH=` with the service user's `~/.local/bin` first. Check that it's right with
`sudo -u igor sh -lc 'command -v claude'` and edit the unit to match. If it's wrong, every
triage and worker call fails to start. The same applies to `gh` if it came from Homebrew
(`/opt/homebrew/bin` on macOS, `/home/linuxbrew/.linuxbrew/bin` on Linux).

**Don't let `claude` update itself on the server.** A native install updates in the background,
and a release is expected to change how `claude -p` authenticates: `--bare` will become its
default, and bare mode ignores a seat's `setup-token`
([igor#144](https://github.com/adamstallard/igor/issues/144)). The unit sets
`DISABLE_AUTOUPDATER=1`, so an upgrade only happens when you run `claude update` as the service
user and then restart the Igors. Read the release notes before you do. Claude Code's setup
docs say apt, dnf and apk installs don't update themselves either.

## Before it can run

Three things, in this order. None can be automated, and the last two are the ones people miss.

1. **A lore repository**, holding `igor.config.yaml` and `roles/`, checked out where the
   service runs, because Igor finds its configuration by walking up from there. On a server run by
   systemd that is `/srv/igor/lore`, the `WorkingDirectory` in `deploy/igor.service`. Creating one is
   [Setting up a lore repository](../README.md#setting-up-a-lore-repository) in the README.

2. **A GitHub App per role**, installed on the account that holds both the lore repository and the
   repositories the role works on. Every `gh` and `git` call an Igor makes acts as that App.
   [Giving an Igor its GitHub App](#giving-an-igor-its-github-app) below has the steps.

3. **At least one seat that serves each role.** One seat can serve several roles. A seat is a Claude
   subscription, declared by a file under `seats/` in the lore repository. The file lists the roles
   the seat serves and says where its token is. Igor never uses a stored Claude login, so a role
   that no seat file lists cannot run. For your first seat, see [The first
   seat](#the-first-seat-for-an-organization-with-no-lenders). When somebody lends you theirs, see
   [The server keypair](#the-server-keypair) and [Taking in a seat](#taking-in-a-seat).

And one thing about the repositories a role is pointed at: its work has to be text. A binary
file a worker changes is published corrupted rather than dropped, and the diff gives no sign of
it — [`architecture.md`](architecture.md) §6.7.3 has why that is tolerated and what would
change it.

### Giving an Igor its GitHub App

**An Igor acts on GitHub as a GitHub App, one App per role.** Its pull requests, comments and
claims show as `<name>[bot]`. An App needs no personal token renewed and no seat, and it needs
no server: minting a token and calling the API are outbound, and the Igor polls.

1. **Create the App.** On GitHub, under the account that owns the repositories the role works
   on and its lore repository: **Settings → Developer settings → GitHub Apps → New GitHub App**.

   | Field | Value |
   |---|---|
   | GitHub App name | Any free name, such as `igor-<role>`. Commits and claims show as `<name>[bot]`. |
   | Homepage URL | Any; the lore repository's URL is fine. |
   | Webhook | Untick **Active**. Igor polls; nothing receives events. |
   | Repository permissions | **Contents**, **Issues** and **Pull requests**: Read and write. **Workflows**: Read and write only if the role changes files under `.github/workflows/`. |
   | Where can this GitHub App be installed? | **Only on this account.** |

   On the App's **General** page, copy the **App ID**, and under **Private keys** click
   **Generate a private key**. GitHub downloads a `.pem` file; it is the App's password.

2. **Install it.** In the App's settings, **Install App**, then **Install** on the account,
   choosing **Only select repositories**: every repository the role works on, and its lore
   repository. One installation must cover them all, or the Igor refuses to start.

3. **Store it on the host.** Move the key to `/etc/igor/<role>.pem` and add the three
   variables to `/etc/igor/<role>.env`, both `0600` and owned by the service user:

       GITHUB_APP_IDENTITY=<role>
       GITHUB_APP_ID=<App ID>
       GITHUB_APP_PRIVATE_KEY_FILE=/etc/igor/<role>.pem

   Once the role also has a seat, start the Igor, as [systemd](#systemd) shows. If anything is
   missing or wrong, the Igor refuses to start and names the problem.

**The credentials come from that environment and nowhere else.** A person running an Igor from
a shell exports the same three variables. `GITHUB_APP_PRIVATE_KEY`, holding the key itself,
may replace the file variable; set both and the Igor refuses to start. An ambient `GH_TOKEN`
or a host `gh` login is never used, so don't log `gh` in as the service user: nothing in Igor
needs that login, and a worker allowed to run `gh` could use it. To diagnose an App, the
`github-app` skill's `check` reads the same variables:
`sudo -u igor sh -c 'set -a; . /etc/igor/<role>.env; python3 github_app.py check'`. Igor does
not need the skill.

**Why an App claims with a label.** An App's bot user cannot be an issue assignee or a
requested reviewer: the can-this-user-be-assigned check returns 404, and the assignment 403,
on any plan. So an Igor claims an issue by adding the label `igor:<role>` and posting the claim
comment, and the assignee stays a person's. An Igor leaves alone an issue assigned to a person
unless it carries that Igor's label, and a person adding the label hands the issue to that
Igor, which starts without waiting the settle interval. Adding a label the repository lacks
creates it, so a new role needs no label set up.

**One App per role, never shared.** An Igor tells a person removing its label, which is a
stop, from its own release by comparing the event's actor with its own bot account, and that
works only if no other Igor shares the account. Processes of one role share its App.

**Revoking** an Igor is uninstalling its App. Its history stays attributable to it.

Which seat pays for an Igor's model calls is separate from its App: [`seats.md`](seats.md).

## systemd

```bash
sudo cp deploy/igor.service /etc/systemd/system/igor@.service
sudo systemctl enable --now igor@maintenance
journalctl -u igor@maintenance -f
```

The unit is a template, so the role name is the instance: `igor@maintenance`, `igor@backend`.
Several Igors run from one unit file.

**A unit that shows `failed` is one that refused to start.** systemd leaves it down, because
starting again cannot help until a person has fixed what Igor found wrong. `journalctl -u
igor@<role>` gives the reason. Any other failure is retried after 60 seconds, since starting again may
help: a crash, a start that GitHub did not answer, or one where GitHub refused the App's credential.

**What `igor serve` reads only as it starts takes a restart to change:**

- A change to `/etc/igor/env` or `/etc/igor/<role>.env` takes effect when you run
  `sudo systemctl restart igor@<role>`.
- A change merged to the lore repository reaches the server once you pull it into `/srv/igor/lore`.
  `igor.config.yaml`, the role files and the seat files are read at the next restart after that.

### The server keypair

**The private key is the whole protection for every lent token.** Lenders encrypt their tokens to
the server's public key and commit the result in their seat files, which anyone who can read the
lore repository can read. Whoever holds the private key can read every token.

Make the pair once, on the server, as the service user. `age-keygen` comes with
[age](https://github.com/FiloSottile/age):

```sh
sudo -u igor age-keygen -o /etc/igor/seat-key.txt
sudo chmod 0600 /etc/igor/seat-key.txt
sudo -u igor age-keygen -y /etc/igor/seat-key.txt     # prints the public key
```

1. **Commit the public key** as `seats/recipient.txt` in the lore repository. `igor seat add`
   encrypts to the copy on the default branch.
2. **Name the private key's path** in `igor.config.yaml`. Igor refuses a path inside the lore
   repository, where the key could be committed:

   ```yaml igor:config
   seatKey: /etc/igor/seat-key.txt
   ```

3. **Back the private key up** off the server, where only you can read it. If you lose it, every
   lent seat stops until its holder encrypts a token to a new key.

Only the service user and root may read the private key. Never run `igor run` as the service user:
its worker runs as the same user and could read the key, so Igor refuses to start.

**To rotate the key,** move the old file aside, make a new pair the same way, commit the new public
key, update the server's lore checkout and restart Igor. Then every holder runs `igor seat add <id>`
again. Until a holder's pull request is merged and on the server, their seat is unused.

**If the key leaks,** treat every lent token as leaked. The old ciphertext stays in git history, and
the old key still opens it, so a new key alone protects nothing. Rotate the key as above, and have
every holder first revoke their token at Anthropic, then run `igor seat add <id>` with a new one.

### Taking in a seat

A lender runs `igor seat add`, which opens a pull request adding `seats/<id>.yaml`. Send them
[`seats.md`](seats.md), which has the command.

**What they need from you.** Only the lore repository's name, and the ability to open a pull request
on it. For a lender
who cannot push there, the command makes a fork and opens the pull request from it. The owner of a private repository can
forbid forks on GitHub, so for a private lore repository, allow them or give each lender write
access.

**What to check before you merge:**

- the file's `roles` and `reserve` are ones you can work with;
- the pull request leaves `seats/recipient.txt` alone. Whoever holds the private key for the public
  key in that file can read every token encrypted after it changes.

**A merged seat file is read** once you update the server's lore checkout and restart Igor.

**This release's `igor serve` then leaves a lent seat unused.** Igor decrypts one only where each worker runs as
an operating-system user of its own ([#175](https://github.com/adamstallard/igor/issues/175)), since
a worker could otherwise read the private key. A role whose only seats are lent is refused at start,
so give each role a seat you [declare by hand](#declaring-a-seat-by-hand).

### What to show a lender first

`igor seat add` shows a lender what Anthropic's terms say before it asks for a token. If you take a
token from a person who does not run that command, such as one with no GitHub account, show them the
opening paragraph of [`seats.md`](seats.md) first. It says that Anthropic has not confirmed that
lending is allowed, and that any enforcement would fall on their account.

### Declaring a seat by hand

Use this for a seat whose token you hold yourself: your own, or one bought for the team.

1. **Create the token.** Run `claude setup-token` in your own terminal, sign in with the Claude
   account whose subscription the seat is, and copy the token it prints. It is shown once.
2. **Put the token in `/etc/igor/env`,** the `0600` file every Igor on the server reads. The variable
   is `IGOR_SEAT_` plus the seat's id, uppercased, with `_` for each hyphen:

   ```sh
   IGOR_SEAT_FLEET_1=…
   ```

   No `export`, since systemd parses the file itself. If you keep the token in a secret store, copy
   its value into this file too, because Igor reads it only from its environment.
3. **Add the seat file** by a pull request to the lore repository, as `seats/fleet-1.yaml`. It holds
   the variable's name and never the token, and Igor refuses any other name:

   ```yaml igor:seat
   owner: yourhandle
   reserve: 0
   roles: [maintenance]
   token_env: IGOR_SEAT_FLEET_1
   ```

4. **Pick it up.** Update the server's lore checkout, then `sudo systemctl restart igor@maintenance`.

**Do not set `CLAUDE_CODE_OAUTH_TOKEN` yourself.** `claude` reads that variable, so a `claude` that
inherits it could spend that token instead of the seat's.

### The first seat, for an organization with no lenders

A role runs only once a seat file lists it. With no seat file at all, `igor serve` refuses to
start, naming each role that no seat serves. Create a token from the organization's own subscription
and [declare it by hand](#declaring-a-seat-by-hand). `igor seat add` can lend that subscription too,
but [this release's `igor serve` uses no lent seat](#taking-in-a-seat).

### A token on your own machine

`igor run` on your own machine spends the token in `IGOR_RUN_TOKEN` and no seat under `seats/`. Don't
export the token from your shell profile. That puts it in the environment of every process you start,
a package manager's install scripts included.

Keep it in a keychain. The command below asks for the token twice and doesn't show it, so the token
reaches no command line and no shell history:

```sh
security add-generic-password -a "$USER" -s igor-run-token -w
```

Then have a shell function read it into the environment of one `igor` process:

```sh
igor() {
  IGOR_RUN_TOKEN="$(security find-generic-password -a "$USER" -s igor-run-token -w)" \
    command igor "$@"
}
```

`pass show`, `gopass show` and `op read` work in place of `security find-generic-password`. The
function covers `igor` typed as a command: `npm run igor --` from a clone bypasses it. To run `igor
serve` on your own machine, set the seat's `IGOR_SEAT_<ID>` in the same function the same way.

### What control the lender keeps

**A lender can revoke their token at Anthropic at any time, which stops the seat.** That is also how
they answer an edit to their seat file that they did not agree to, so make sure they hear of one:

- **Keep `.github/workflows/seat-notice.yml` installed.** `igor init` puts it there. It mentions a
  seat's `owner` on any pull request that changes their file.
- **Tell a lender yourself where the workflow can't:** where the file's `owner` is not a GitHub login,
  and before you merge a seat-file change that another workflow opened or pushed with its
  `GITHUB_TOKEN`. GitHub does not run `seat-notice.yml` for what such a workflow does.
- **Require a pull request before merging** to the lore repository's default branch. The
  workflow runs only on pull requests, so it says nothing about a change pushed straight to the
  branch. `igor doctor` reports a branch that does not
  require one.

### Checking a seat

`igor doctor` reports faults in the setup. `igor budget` shows each seat and the roles its file
lists. A seat whose token is readable prints its usage windows: read live where the token answers
with them, and otherwise the last reading recorded. Until there is one, a seat with a reserve says
that nothing has read it, and `igor serve` reads it. A lent seat shows as not used, since this
release's `igor serve` [uses none](#taking-in-a-seat).

### When a seat goes wrong

- **Removing a seat:** delete its file by a pull request, update the server's lore checkout and
  restart Igor. For a `token_env` seat, also remove its `IGOR_SEAT_<ID>` variable from
  `/etc/igor/env`. If you leave it, a later pull request adding a file of that id would spend
  whatever token the variable still holds.
- **A lender withdraws:** they revoke the token at Anthropic, and you delete the file.
- **The server's private key leaks:** see [The server keypair](#the-server-keypair).
- **A seat's token leaks:** its holder revokes it at Anthropic and runs `igor seat add <id>` with a
  new one. For a `token_env` seat, you revoke it and replace the variable's value.

### When a seat token expires

A `claude setup-token` credential lasts **one year**, and the lifetime cannot be configured.
Nothing warns beforehand.

What you get instead is a clear failure. The provider refuses each run on the seat. After three
refusals of one credential in a row, Igor stops the seat on `seat:<id>:credential`: it starts no
work on the seat, and ends each run under way there, whose item goes back to the queue with a
handoff. `igor budget` gives a stopped seat a line that says the provider refused its credential.
A token this machine could not read gets a different line, which says the seat is unreadable.

An expired token is refused until you rotate it, as below, and the seat stays stopped until the
provider accepts its credential. While `igor serve` runs, it tests for that in two ways:

- **One item.** After a cooldown, which starts at 15 minutes and doubles up to 6 hours, Igor
  lets one item run on the seat. If the provider refuses that run too, the next cooldown starts.
- **One call an hour.** `igor serve` makes one minimal model call with the seat's token, unless
  the seat's last reading shows it spending extra usage, the paid use past the subscription's
  limit, where the call could cost money. If the
  answer holds the seat's usage figures, the provider accepted the credential, and the stop
  clears at once, without waiting for the item. Any other answer leaves the seat stopped.

`igor budget --credentials` prints a fingerprint of the credential each seat's token
gives now, and when a stopped seat is next tested: the time the item is due, or the time of the
hourly call when that is sooner.

**To rotate a lent seat's token,** its holder runs `igor seat add <id>`. The new token takes effect
once the pull request it opens is merged and you update the server's lore checkout and restart Igor.

**To rotate a `token_env` seat's token,** create one as in
[Declaring a seat by hand](#declaring-a-seat-by-hand), put it in `/etc/igor/env` and restart Igor.

Either way you do not wait for the test item: Igor reads the new token, sees a credential the
provider never refused, and clears the stop.

A calendar reminder eleven months out is cruder than it should be and is currently the only
way to be told in advance.

`TimeoutStopSec=900` bounds how long shutdown waits, and is not a promise that the item in hand
finishes. The loop stops taking new items as soon as it is signalled, but a worker is bounded by
silence on its stream rather than by the clock and may legitimately run for hours. An Igor
killed mid-item leaves a claim on a tracker with no explanation, which is the single failure the
whole claim protocol exists to prevent — so raise this where a long item matters more than a
prompt shutdown, and do not lower it.

## Docker

The `Dockerfile` at the repository root has two targets on one base:

- `runtime` is what `deploy/docker-compose.yml` runs: node, git, `gh` and `claude`, with `igor`
  on the path, running as the image's `node` user.
- `development` has the same tools, `jq` for the tests, and no Igor. The devcontainer and CI are both built from it.

```bash
cp deploy/env.example deploy/.env       # then fill it in
cp <the App's key> deploy/maintenance.pem && chmod 600 deploy/maintenance.pem
sudo chown 1000:1000 deploy/maintenance.pem   # Linux hosts only; skip on macOS
git clone <your lore repository> deploy/lore
docker compose -f deploy/docker-compose.yml up -d
```

Compose reads `.env`, `lore` and `maintenance.pem` from `deploy/`, beside the compose file, not
from the directory you run it in. Compose mounts the key at `/run/secrets/maintenance.pem`, so
set `GITHUB_APP_PRIVATE_KEY_FILE=/run/secrets/maintenance.pem` in `deploy/.env`, replacing the
systemd path `env.example` ships with.

The container runs as uid 1000, and outside swarm, compose mounts the key and the lore
checkout with their host owner and mode. So on a Linux host the key must be owned by uid 1000,
which is what the `chown` above does. The lore checkout only needs to be readable by uid 1000,
because Igor writes its state to the `igor-state` branch through the GitHub API, not into the
checkout. Without the `chown`, the Igor refuses to start, saying the private key cannot be read.

Docker Desktop on macOS opens mounted files as your own user, so there the key must stay
yours. Chowned to uid 1000 and `0600`, your user can no longer read it, and compose fails to
mount it.

Nothing secret is in the image. Seat tokens and the App's key reach the container at run time,
through `env_file` and `secrets`, and `.dockerignore` keeps `.env` and `.pem` files out of the
build context.

**A container that restarts about every 60 seconds is probably failing its start.** Compose restarts
it each time Igor exits by itself. To space those restarts, Igor waits 60 seconds after a failed start
before it exits, and `docker compose ps` shows the container as running
meanwhile. `docker compose logs` gives the reason.

**A change to `.env` takes effect when `docker compose up -d` recreates the container.** A restart by
compose, `docker compose restart`, and `docker compose stop` followed by `docker compose start` all
keep the old values.

`stop_grace_period: 15m` is the same consideration as the systemd timeout, for the same reason.

### Pinned versions

Each tool's version is set in one place, an `ARG` at the top of the `Dockerfile`. The table
shows the current values:

| tool | version | how the image gets it |
|---|---|---|
| node | 26.15.1 | the `node:26.15.1-trixie-slim` base image |
| git | 2.47.3 | Debian trixie's package, pinned to its full version `1:2.47.3-0+deb13u1` |
| python3 | 3.13.5 | Debian trixie's packages `python3.13` at `3.13.5-2+deb13u5`, which is the interpreter, and `python3` at `3.13.5-1`, which depends on it |
| `jq` | 1.7.1 | Debian trixie's package `1.7.1-6+deb13u4`, in the `development` target only |
| `gh` | 2.94.0 | the release tarball, checked against its SHA-256 for each architecture |
| `claude` | 2.1.296 | `npm install -g @anthropic-ai/claude-code@2.1.296` |

The build checks the installed version of git, python3, `gh` and `claude`, and of `jq` in the
`development` target. It fails if any differs from its pin; node's version is fixed by the base image's tag. The image sets
`DISABLE_AUTOUPDATER=1`, so `claude` changes only when the image is rebuilt with a new pin.

To move `gh`, change the version and its checksums together; each `gh` release publishes a
`checksums.txt`.

Igor's own code is not Python, but the image needs python3. A worker runs the shared skills,
whose scripts are Python (`prose`, `bug-hunter`, `spec-trace`). Igor itself runs `prose.py` to
check the signature on text a worker wants to publish
([#153](https://github.com/adamstallard/igor/issues/153),
[#174](https://github.com/adamstallard/igor/issues/174)). The image has no pip and no virtual
environment, so those scripts can use only Python's standard library.

**A Debian pin holds back security fixes until you move it.** A fix first appears in
`trixie-security` beside the pinned revision. The image keeps building, still with the pinned,
unfixed revision. At Debian's next point release, `trixie` itself carries only the new revision,
apt cannot find the pinned one, and the image stops building. Move a pin when a security fix
for git, python or jq lands, rather than waiting for the build to break. To see what the archive
carries, ask the base image:

```bash
docker run --rm node:26.15.1-trixie-slim sh -c \
  'apt-get update -qq && apt-cache madison git python3 python3.13 jq'
```

`madison` lists each version the archive holds, newest first. Set `GIT_VERSION` to git's newest,
`PYTHON3_VERSION` to python3's, `PYTHON3_13_VERSION` to python3.13's and `JQ_VERSION` to jq's,
epoch and revision included, and let CI run the suite on the rebuilt image. You don't need to
look up any other package: each python variable, and `JQ_VERSION`, also pins the packages that
Debian publishes at the same version. The `Dockerfile` comment above `GIT_VERSION` names them.

### Upgrading the `claude` pin

`claude` is the pin that matters. Igor reads the CLI's output rather than an API with a
contract: the result envelope's `result`, `is_error`, `total_cost_usd`, `modelUsage`,
`terminal_reason`, `rate_limit_info`, `session_id` and `permission_denials`, and the text
`/usage` prints for `igor budget`. A release that renames or reshapes any of these breaks
nothing loudly. Costs read as zero, limits go unnoticed, or a seat reads as unreadable.

1. Read the release notes for every version between the pin and the target. Look for changes
   to `-p`, to `--output-format json` and `stream-json`, to `/usage`, and to authentication:
   a seat's `setup-token` must still be honoured
   ([igor#144](https://github.com/adamstallard/igor/issues/144)).
2. Change `CLAUDE_CODE_VERSION` in the `Dockerfile`, and `claude`'s version in the
   table under [Pinned versions](#pinned-versions).
3. Rebuild and run `igor budget` in the container, with `deploy/.env` holding a seat's token:
   `docker compose -f deploy/docker-compose.yml run --build --rm maintenance igor budget`.
   Every seat should print its windows.
4. Let one Igor work one small item, then read the `igor-state` branch of the lore repository.
   The item's record under `executions/` should show a non-zero cost and per-model usage, and
   its transcript should be under `transcripts/` on the same branch.

CI runs the test suite against the new pin, but the tests run a stand-in script, not the real
CLI. Steps 3 and 4 are what check the format.

### Developing in the image

`.devcontainer/devcontainer.json` opens a clone in the `development` target and runs `npm ci`
when the container is created. That `npm ci` writes Linux builds into the checkout's
`node_modules`, so run `npm ci` again before running anything from the same checkout on a
macOS host. To commit from the container, git needs your identity: VS Code copies it in; with
the `devcontainer` CLI, set `user.name` and `user.email` with `git config` inside the container.

CI (`.github/workflows/ci.yml`) builds the same target on every pull request and every push to
`main`, then runs `npm run typecheck` and `npm test` inside it. In parallel, on the
same events, it builds the `runtime` target and runs `igor --help` in it.
The release workflow (`.github/workflows/release.yml`) calls `ci.yml` too, and its `publish` job waits
for all of that to pass.

## macOS

`launchd` can run `igor serve` much as systemd does, from a job you write yourself. Three traps are
easy to miss:

**A launchd job does not follow the code.** `ProgramArguments` and `WorkingDirectory` are
absolute paths, and moving or renaming the repository leaves them pointing at nothing. The
running process keeps its old paths in memory, so everything looks healthy until the next
restart or login. After any move, update both keys, reinstall dependencies at the new location,
and confirm it is running from the new place rather than merely running:

```bash
lsof -a -p $(lsof -ti :PORT) -d cwd -Fn | grep ^n
```

**A launchd job inherits no shell**, so `PATH` must be spelled out. If `node` came from a
version manager, that path may contain a per-shell directory with a process id in its name,
which disappears when the manager cleans up. Point at a stable interpreter.

**A launchd job has no state directory outside your home.** Without `STATE_DIRECTORY`, Igor keeps
its state in `~/.local/state/igor`. Igor probes a seat from a directory in there, and makes no
probe where a directory above it holds a `.claude`, as your home does once you have used Claude
Code. Until a run reads it, a seat with a reserve then stays unused. Create a directory outside
your home, and set `STATE_DIRECTORY` to it under the job's `EnvironmentVariables`:

```bash
sudo install -d -o "$(id -un)" -m 0755 /var/db/igor
```

## Checking on it

```bash
igor budget                 # what each seat has left, and what state each one is in
igor budget --credentials   # which credential each seat resolves, and any refusals of it
igor conditions             # what is stopped, for every role and seat, and how to cure it
igor run <role> --plan      # what it would claim right now, claiming nothing
```

A *condition* is a fault in the setup that Igor has met and that a person has to fix, such as a
refused credential or a command that a role's `commands` does not allow. Run `igor conditions` under
your own `gh` login, from a checkout of the lore repository, where it finds its configuration. It
lists each open condition with what it stops, what would cure it, and what then clears it. Where
GitHub refuses an Igor's App, the list can lack the condition on that App's credential, because
GitHub may also refuse the write that records it. The log of the Igor that uses the App names the
refusal at each cycle, with the other conditions that affect that Igor.

`--plan` persists nothing: no watermark, no cycle record. Looking at the backlog does not
consume it, so this is safe to run when something is already wrong. `--claim` is not a preview
and the two are refused together, so the claim lines a preview prints are run without `--plan`.

Everything an Igor did is on the `igor-state` branch of the lore repository:
`executions/` for what it worked and what that cost, one `.ndjson` file per UTC day,
`discovery.json` for the watermarks, `transcripts/` for why it did what it did, and
`refusals/` for the whole envelope behind a limit — one JSON file each, which is what a reset
phrase can be read off later. Most are seats that ran out; the rest are runs that met a limit
the provider named in a field of its own and did not stop for it. Each file's `outcome` says
which it was, and `matched` which fields named the limit — `result` alone is the worker's own
prose, which a crash on an item about rate limits trips too. Readable with `git show`, no
checkout needed.

## When something is wrong

| symptom | cause |
|---|---|
| `seat "x" reads its token from IGOR_SEAT_X, which is not set` | the variable is missing from `/etc/igor/env`. Add it there and restart Igor. Until then, Igor chooses this seat only where no seat with a token can take work, and the run then fails, because no other token takes its place |
| `role "x" is served by no seat …` | no file under `seats/` lists the role in `roles`. Where a seat file lists a name that has no role file, the message shows it, since it may be this role misspelt. Correct the name, add the role to a seat's file, or [declare a seat by hand](#declaring-a-seat-by-hand) |
| `role "x" is served by no seat this igor serve can use …` | every seat that lists the role is lent, and this `igor serve` uses no lent seat. [Declare one by hand](#declaring-a-seat-by-hand) |
| `role "x" names seat "y", which has no seat file` | the role's `seat:` is misspelt, or `seats/y.yaml` is missing |
| `role "x" names seat "y", and seats/y.yaml does not list it` | the seat's holder adds the role to `roles` in that file, or you remove `seat:` from the role |
| `seats/x.yaml: encrypted_token is not an age ciphertext …` | probably a plain token, now in git history. Its holder revokes it at Anthropic, then runs `igor seat add`. Nothing starts until the file is fixed |
| `seats/x.yaml: token_env does not hold a variable's name …` | if the value is a token, its holder revokes it at Anthropic, since it is now in git history. Then write the variable name the message gives. Only that seat is out of use |
| any other message starting `seats/x.yaml` | the seat file has the fault the message names. Only that seat is out of use. Fix the file by a pull request |
| `… names no seatKey to decrypt it with` | set `seatKey` in `igor.config.yaml` to the private key's path |
| `… the key at <path> could not be read …` | the path is wrong, or the service user cannot read the file. Restart Igor once it can |
| `… a token encrypted to a different key …` | the server's key changed after the token was encrypted. The seat's holder runs `igor seat add <id>` |
| `… an encrypted token that could not be decrypted …` | the ciphertext is damaged. The seat's holder runs `igor seat add <id>` |
| `… a token encrypted for seat "y", not for this seat` or `… no seat id before it` | the ciphertext was copied from another seat's file, or was not made by `igor seat add`. The seat's holder runs `igor seat add <id>` |
| `the GitHub App "x" is missing GITHUB_APP_ID …` | `/etc/igor/<role>.env` lacks that variable; the Igor reads its App only from its environment |
| `… is set for "default", since GITHUB_APP_IDENTITY is unset, and this Igor acts as "x"` | `GITHUB_APP_IDENTITY` is missing, or names another role; it must be the role's name |
| `both GITHUB_APP_PRIVATE_KEY_FILE and GITHUB_APP_PRIVATE_KEY are set` | keep one of them |
| `the private key for "x" … cannot be read` or `… cannot sign` | the path is wrong, the service user cannot read it, or it is not the `.pem` GitHub generated |
| `GitHub refused the credentials of the App "x" (App ID n)` | the App ID is wrong, or the key was deleted on the App's page |
| `the App "x" is not installed on <owner>` | install it on the account holding the repository |
| `the App "x" is installed on <owner> but cannot reach <repo>` | add the repository to the installation |
| `… through more than one installation` | the role's repositories and its lore repository are on different accounts; one Igor uses one installation |
| `… lacks Issues write` (or another permission) | grant it in the App's settings, then accept the new permissions on the installation |
| `the App's installation lacks Workflows write` | reported, not refused; a publish changing `.github/workflows/` fails until it is granted |
| `taking no new work, GitHub would not mint a token for the App "x"` | the key was deleted or the App uninstalled while it ran; it tries once a cycle and resumes by itself |
| `the tracker did not record <account> as holding <item>` | the claim label did not stick: read back after it was added, the issue does not carry it |
| nothing is ever claimed | run `igor run <role> --plan`; the funnel prints where every candidate was dropped |
| `9 left untriaged — the budget is used up, back at …` | every seat the role may use is held. Nothing is wrong with the host: triage is a spend, so it does not run where the gate names no seat, and those nine items wait rather than being decided about. It keeps discovering and keeps reading comments, so a **stop** still lands |
| `9 left untriaged — the budget is holding back its reserve, back around …` | the same stop, where no seat has used up its limit: every seat's reading is at or past its reserve line. A reserve line rises as its window runs out, and the hour is the earliest at which one seat's line rises past that seat's reading. A seat on which the role has also used its `budget_share` counts from its window's reset instead, which is later |
| `9 left untriaged — none of the role's seats can take work — …` or `… none of the role's seats could be used — …` | no seat the role may use can take work now, each for its own reason, so triage made no model call. The message names each seat with that seat's reason, and ends with the hour one of them is back, or says that is not known. A seat that "has run out", "is holding back its reserve" or "is at this role's share" comes back on a clock. Any other reason, such as "nothing has read" a seat or its "usage could not be read", names what to go and look at |
| `9 left untriaged — this role is at its own share of every seat it could draw on …, back at …` | triage made no model call, because the role has used its `budget_share` of every seat, though other roles may still work on them. A seat has two usage windows, the session and the week. The role may work on a seat again when the window whose share it used resets, or when the later of the two windows resets where it used its share of both. The hour is the earliest at which any seat lets it work |
| `9 left untriaged — no seat's usage could be read …` | the same stop, for a reason a clock will not clear: the sentence names what to go and look at. Only "used up" and "has run out" mean spend |
| an item was claimed and nothing happened | there is no such case; every path that holds a claim posts before releasing. If you find one, it is a bug |

An Igor that is quiet is not necessarily an Igor that is broken, and the cycle line says
which. When every seat is held, running `/login` on the server fixes nothing, because Igor never uses a
stored Claude login.

To stop an Igor working a particular item, comment **stop** on it. That works for anyone, needs
no permission, and is not configurable. To stop an Igor entirely, stop the service — it will
finish the item it holds.
