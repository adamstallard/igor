import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { delimiter, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { tempDir } from './tmp.js'

/**
 * The seat-notice workflow's script, run under bash as the runner runs it. A local repository
 * stands in for the lore repository on GitHub, reached through the script's own github.com URL.
 * `gh` and `yq` are fakes: `gh` serves the default branch's files from that repository and
 * records each comment, and `yq` reads `owner` with the `yaml` package.
 */

const template = fileURLToPath(new URL('../templates/seat-notice.yml', import.meta.url))
const script = (
  parse(readFileSync(template, 'utf8')) as { jobs: { notify: { steps: { run: string }[] } } }
).jobs.notify.steps[0]?.run as string
const yaml = createRequire(import.meta.url).resolve('yaml')

const REPO = 'team/lore'
const PR = '7'

/** File contents by path, where null deletes the path. */
type Change = Record<string, string | null>

interface Event {
  action?: string
  author?: string
  sender?: string
  /** The pull request's head before a push. */
  before?: string
  baseChanged?: boolean
  /** The branch the pull request targets. */
  into?: string
  /** The commit GitHub gives as the base branch's, where it isn't the branch's newest. */
  base?: string
}

interface Run {
  status: number | null
  output: string
  comments: string[]
  /** The path of every file read through GitHub's contents API. */
  reads: string[]
}

const seat = (owner: string, extra = ''): string => `owner: ${owner}\nreserve: 0.5\n${extra}`

class Lore {
  readonly dir = tempDir('igor-seat-notice-')
  readonly origin = join(this.dir, 'origin.git')
  readonly work = join(this.dir, 'work')
  private marks = 0

  constructor(files: Change) {
    mkdirSync(join(this.dir, 'bin'))
    mkdirSync(this.work)
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', this.origin])
    this.git('config', 'uploadpack.allowFilter', 'true')
    this.git('config', 'uploadpack.allowAnySHA1InWant', 'true')
    this.commit('refs/heads/main', files)
    this.executable(
      'gh',
      `#!/bin/bash
dir='${this.dir}'
# Until this runs, git can reach nothing: the script must sign git in before it fetches.
if [[ "$1 $2" == 'auth setup-git' ]]; then
  git config --global 'url.${pathToFileURL(this.origin).href}.insteadOf' 'https://github.com/${REPO}'
  exit 0
fi
echo call >> "$dir/calls"
if [[ -e "$dir/limit" && $(wc -l < "$dir/calls") -gt $(cat "$dir/limit") ]]; then
  echo 'gh: API rate limit exceeded for installation (HTTP 403)' >&2; exit 1
fi
if [[ "$2 $3" == '-H Accept: application/vnd.github.raw+json' ]]; then raw=yes; shift 2; fi
case "$2" in
  repos/${REPO}/issues/${PR}/comments)
    [[ "$3" == -f && "$4" == body=* ]] || exit 2
    n=$(ls "$dir" | grep -c '^comment-')
    printf '%s' "\${4#body=}" > "$dir/comment-$n" ;;
  repos/${REPO}/contents/*)
    # GitHub's other answer, JSON, holds nothing of a file over 1 MB.
    [[ "\${raw-}" == yes && $# == 2 ]] || exit 2
    path="\${2#repos/${REPO}/contents/}"
    printf '%s\\n' "$path" >> "$dir/reads"
    if [[ -e "$dir/gone" && "$path" == "$(cat "$dir/gone")" ]]; then
      echo 'gh: Not Found (HTTP 404)' >&2; exit 1
    fi
    if [[ -e "$dir/broken" && "$path" == "$(cat "$dir/broken")" ]]; then
      echo '{"message":"Server Error"}'
      echo 'gh: Server Error (HTTP 502)' >&2; exit 1
    fi
    # The script exports GIT_DIR, which would win over -C.
    if ! env -u GIT_DIR git -C '${this.origin}' show "HEAD:$path" 2>/dev/null; then
      echo 'gh: Not Found (HTTP 404)' >&2; exit 1
    fi ;;
  *) echo "unexpected: gh $*" >&2; exit 2 ;;
esac
`,
    )
    this.executable(
      'yq',
      `#!${process.execPath}
if (process.argv[2] !== '-r' || process.argv[3] !== '.owner // ""') process.exit(2)
// Like yq, this answers for each document in turn, so it can print an owner and then fail.
for (const doc of require('${yaml}').parseAllDocuments(require('node:fs').readFileSync(0, 'utf8'))) {
  if (doc.errors.length > 0) process.exit(1)
  console.log(doc.toJS()?.owner ?? '')
}
`,
    )
  }

  private executable(name: string, text: string): void {
    const path = join(this.dir, 'bin', name)
    writeFileSync(path, text)
    chmodSync(path, 0o755)
  }

  git(...args: string[]): string {
    return execFileSync('git', ['-C', this.origin, ...args], { encoding: 'utf8' }).trim()
  }

  /** Commits onto `ref`, creating it from `from`, and merging `merge` in where given. */
  commit(ref: string, files: Change, opts: { from?: string; merge?: string } = {}): string {
    const quote = (path: string): string =>
      `"${path.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n')}"`
    const stream = [`commit ${ref}`, `mark :${++this.marks}`, 'committer T <t@example.com> 0 +0000', 'data 1', 'c']
    if (opts.from !== undefined) stream.push(`from ${this.git('rev-parse', opts.from)}`)
    else if (this.has(ref)) stream.push(`from ${this.git('rev-parse', ref)}`)
    if (opts.merge !== undefined) stream.push(`merge ${this.git('rev-parse', opts.merge)}`)
    for (const [path, text] of Object.entries(files)) {
      if (text === null) stream.push(`D ${quote(path)}`)
      else stream.push(`M 100644 inline ${quote(path)}`, `data ${Buffer.byteLength(text)}`, text)
    }
    execFileSync('git', ['-C', this.origin, 'fast-import', '--quiet', '--force'], {
      input: `${stream.join('\n')}\n`,
    })
    return this.git('rev-parse', ref)
  }

  private has(ref: string): boolean {
    return spawnSync('git', ['-C', this.origin, 'rev-parse', '-q', '--verify', ref]).status === 0
  }

  /** A commit on the pull request, which starts from the default branch as it stands. */
  push(files: Change, opts: { from?: string; merge?: string } = {}): string {
    const ref = `refs/pull/${PR}/head`
    return this.commit(ref, files, this.has(ref) ? opts : { from: 'refs/heads/main', ...opts })
  }

  put(name: string, text: string): void {
    writeFileSync(join(this.dir, name), text)
  }

  private lines(name: string): string[] {
    const path = join(this.dir, name)
    return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n') : []
  }

  private comments(): string[] {
    const all: string[] = []
    for (let n = 0; existsSync(join(this.dir, `comment-${n}`)); n++) {
      all.push(readFileSync(join(this.dir, `comment-${n}`), 'utf8'))
    }
    return all
  }

  /** Runs the script for one event, and returns only what that run said and posted. */
  notice(event: Event = {}): Run {
    const posted = this.comments().length
    const read = this.lines('reads').length
    const temp = tempDir('igor-seat-notice-run-')
    // The step names no shell, so the runner gives it `bash -e` and no other option.
    const run = spawnSync('bash', ['-e', '-c', script], {
      cwd: this.work,
      encoding: 'utf8',
      env: {
        PATH: `${join(this.dir, 'bin')}${delimiter}${process.env['PATH'] ?? ''}`,
        HOME: temp,
        RUNNER_TEMP: temp,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_ALLOW_PROTOCOL: 'file',
        GH_TOKEN: 'not-a-token',
        REPO,
        PR,
        BASE: event.base ?? this.git('rev-parse', `refs/heads/${event.into ?? 'main'}`),
        BASE_REF: event.into ?? 'main',
        DEFAULT: this.git('symbolic-ref', '--short', 'HEAD'),
        AUTHOR: event.author ?? 'olive',
        SENDER: event.sender ?? event.author ?? 'olive',
        ACTION: event.action ?? 'opened',
        BEFORE: event.before ?? '',
        BASE_CHANGED: String(event.baseChanged ?? false),
      },
    })
    return {
      status: run.status,
      output: `${run.stdout}${run.stderr}`,
      comments: this.comments().slice(posted),
      reads: this.lines('reads').slice(read),
    }
  }
}

/** Every login a run mentioned, in the order it did. */
const mentioned = (run: Run): string[] =>
  run.comments.flatMap((c) => [...c.matchAll(/@([A-Za-z0-9_-]+)/g)].map((m) => m[1] as string))

const lore = (more: Change = {}): Lore =>
  new Lore({
    'seats/bob.yaml': seat('bob'),
    'seats/dana.yaml': seat('dana'),
    'roles/triage.yaml': 'allow: [comment]\n',
    ...more,
  })

describe('whom a pull request that changes a seat file mentions', () => {
  // @scenario seat-budget: An operator's change mentions the lender
  // @scenario seat-budget: A pull request from a fork is noticed too
  it('mentions the owner, reading the head only through refs/pull, where a fork’s head is too', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: [triage]\n') })

    const run = store.notice()

    expect(run.status, run.output).toBe(0)
    expect(run.comments).toEqual([
      '- @bob: this pull request changes your seat file, `seats/bob.yaml`.\n\n' +
        'Your seat serves the roles its file on the default branch states, and Igors try to ' +
        'leave you the reserve stated there, though runs already under way can go past it. If ' +
        "you don't agree to this change, say so here. To withdraw your seat, revoke its token " +
        'at Anthropic: once Anthropic refuses it, Igor can run nothing new on your seat, ' +
        'whatever this change does.',
    ])
  })

  // @scenario seat-budget: The owner is taken from the default branch
  it('takes the owner from the default branch, not from the pull request', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('mallory') })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })

  // @scenario seat-budget: A renamed seat file mentions its owner
  it('mentions the owner of a renamed file', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': null, 'seats/robert.yaml': seat('bob') })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })

  // @scenario seat-budget: A deleted seat file mentions its owner
  it('mentions the owner of a deleted file', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': null })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })

  it('mentions the owner of a file replaced by a directory of its name', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': null, 'seats/bob.yaml/x': 'x' })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })

  // @scenario seat-budget: A new seat file mentions nobody
  it('mentions nobody for a new file, and passes', () => {
    const store = lore()
    store.push({ 'seats/carol.yaml': seat('carol') })
    const run = store.notice()
    expect(run.comments).toEqual([])
    expect(run.status, run.output).toBe(0)
  })

  // @scenario seat-budget: A seat file in a very large pull request is still noticed
  it('finds a seat file that sorts after the first 3,000 of 3,101', () => {
    const store = lore()
    const padding = Array.from({ length: 3100 }, (_, n) => [`a/${n}.md`, 'x'] as const)
    store.push({ ...Object.fromEntries(padding), 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })

  it('still reads the owner’s file where new seat files outnumber the calls GitHub allows', () => {
    // The workflow's token gets 1,000 API calls an hour, so a read for each new file would let a
    // pull request that adds enough of them leave none for the file that has an owner.
    const store = lore()
    store.put('limit', '3')
    const padding = Array.from({ length: 6 }, (_, n) => [`seats/a${n}.yaml`, seat('eve')] as const)
    store.push({ ...Object.fromEntries(padding), 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    const run = store.notice()
    expect(mentioned(run)).toEqual(['bob'])
    expect(run.status, run.output).toBe(0)
  })

  // @scenario seat-budget: A pull request with no seat file gets no comment
  it('posts nothing where no seat file changes', () => {
    const store = lore()
    store.push({ 'roles/triage.yaml': 'allow: []\n' })
    const run = store.notice()
    expect(run).toMatchObject({ status: 0, comments: [], reads: [] })
  })
})

describe('an owner’s own events', () => {
  // @scenario seat-budget: The lender's own pull request does not mention them
  it('does not mention the owner who opened the pull request, whatever the case of the login', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    expect(store.notice({ author: 'Bob' })).toMatchObject({ status: 0, comments: [] })
  })

  // @scenario seat-budget: Someone else's push to the lender's pull request mentions them
  it('mentions them for somebody else’s push to it', () => {
    const store = lore()
    const before = store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: [triage]\n') })
    const run = store.notice({ action: 'synchronize', before, author: 'bob', sender: 'olive' })
    expect(mentioned(run)).toEqual(['bob'])
  })

  // @scenario seat-budget: No comment can silence a mention
  it('mentions again whatever comments are there, since it reads none', () => {
    const store = lore()
    const before = store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    const [forged] = store.notice().comments
    store.put('comment-1', forged as string)
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: [triage]\n') })
    // The fake gh fails any call but the contents read and the post.
    const run = store.notice({ action: 'synchronize', before })
    expect(run.status, run.output).toBe(0)
    expect(mentioned(run)).toEqual(['bob'])
  })
})

describe('the events that mention an owner', () => {
  // @scenario seat-budget: Reopening mentions the owner again
  // @scenario seat-budget: Marking a draft ready mentions the owner again
  it.each(['reopened', 'ready_for_review'])('mentions the owner again when %s', (action) => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    expect(mentioned(store.notice())).toEqual(['bob'])
    expect(mentioned(store.notice({ action }))).toEqual(['bob'])
  })

  // @scenario seat-budget: A retargeted pull request is checked again
  it('checks a retargeted pull request against its new base', () => {
    const store = lore()
    const head = store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    store.git('update-ref', 'refs/heads/side', head)
    expect(store.notice({ into: 'side' }).comments).toEqual([])
    expect(mentioned(store.notice({ action: 'edited', baseChanged: true }))).toEqual(['bob'])
  })

  it('mentions the owner of a change that another base branch lacks, though the default branch has it', () => {
    const store = lore()
    store.git('update-ref', 'refs/heads/side', 'refs/heads/main')
    store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'v: 2\n') })
    store.push({ 'roles/triage.yaml': 'allow: []\n' })
    expect(mentioned(store.notice({ into: 'side' }))).toEqual(['bob'])
  })

  // @scenario seat-budget: Each push that changes a seat file mentions its owner again
  it('mentions every owner whose file a push changes', () => {
    const store = lore()
    const before = store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    store.notice()
    store.push({ 'seats/bob.yaml': seat('bob', 'x: 1\n'), 'seats/dana.yaml': seat('dana', 'x: 1\n') })
    const run = store.notice({ action: 'synchronize', before })
    expect(run.comments).toHaveLength(1)
    expect(mentioned(run)).toEqual(['bob', 'dana'])
  })

  // @scenario seat-budget: A push that leaves the seat files alone mentions nobody
  it('mentions nobody for a push that leaves the seat files alone', () => {
    const store = lore()
    const before = store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    store.push({ 'roles/triage.yaml': 'allow: []\n' })
    expect(store.notice({ action: 'synchronize', before })).toMatchObject({ status: 0, comments: [] })
  })

  // @scenario seat-budget: A new title mentions nobody
  it('mentions nobody for an edit that leaves the base branch alone', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    expect(store.notice({ action: 'edited' })).toMatchObject({ status: 0, comments: [] })
  })
})

describe('a push counts only where the pull request changes the file', () => {
  // @scenario seat-budget: Merging the default branch mentions nobody for others' changes
  it('mentions nobody for changes a merge of the default branch brings in', () => {
    const store = lore()
    const before = store.push({ 'roles/triage.yaml': 'allow: []\n' })
    const changed = { 'seats/bob.yaml': seat('bob', 'roles: []\n') }
    store.commit('refs/heads/main', changed)
    store.push(changed, { merge: 'refs/heads/main' })
    expect(store.notice({ action: 'synchronize', before })).toMatchObject({ status: 0, comments: [] })
  })

  // @scenario seat-budget: A change made only on the base branch mentions nobody
  it('mentions nobody for a change made only on the base branch', () => {
    const store = lore()
    store.push({ 'roles/triage.yaml': 'allow: []\n' })
    store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    expect(store.notice({ action: 'ready_for_review' })).toMatchObject({ status: 0, comments: [] })
  })

  // @scenario seat-budget: A push whose earlier head cannot be fetched compares against the base
  it('compares with the base where the earlier head cannot be fetched', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'roles: []\n') })
    store.push({ 'roles/triage.yaml': 'allow: []\n' })
    const run = store.notice({ action: 'synchronize', before: 'd'.repeat(40) })
    expect(run.status, run.output).toBe(0)
    expect(mentioned(run)).toEqual(['bob'])
  })
})

describe('a push that makes the pull request change a seat file without editing it', () => {
  const evil = { 'seats/bob.yaml': seat('bob', 'v: evil\n') }

  // @scenario seat-budget: A push that keeps an old copy mentions the owner
  it('mentions the owner where a push merges the default branch but keeps the old copy', () => {
    const store = lore()
    const before = store.push({ 'roles/triage.yaml': 'allow: []\n' })
    store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'v: 2\n') })
    store.push({}, { merge: 'refs/heads/main' })
    expect(mentioned(store.notice({ action: 'synchronize', before }))).toEqual(['bob'])
  })

  // @scenario seat-budget: A push that keeps a copy planted in the default branch's history mentions the owner
  it('mentions the owner where the content came from an earlier pull request’s history', () => {
    const store = lore()
    const x = store.commit('refs/heads/one', evil, { from: 'refs/heads/main' })
    store.commit('refs/heads/one', { 'seats/bob.yaml': seat('bob') })
    store.commit('refs/heads/main', {}, { merge: 'refs/heads/one' })
    const before = store.push({ 'roles/a.yaml': 'a' }, { from: x })
    expect(store.notice().comments).toEqual([])
    store.push(evil, { merge: 'refs/heads/main' })
    expect(mentioned(store.notice({ action: 'synchronize', before }))).toEqual(['bob'])
  })

  it('fails the run where git cannot tell which commits are shared', () => {
    const store = lore()
    const before = store.push({ 'roles/triage.yaml': 'allow: []\n' })
    store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'v: 2\n') })
    store.push({}, { merge: 'refs/heads/main' })
    const failing = '#!/bin/bash\n[[ "$1" == merge-base && "${@: -1}" == refs/igor/before ]] && exit 128\nPATH="${PATH#*:}" exec git "$@"\n'
    writeFileSync(join(store.dir, 'bin', 'git'), failing, { mode: 0o755 })
    expect(store.notice({ action: 'synchronize', before })).toMatchObject({ status: 128, comments: [] })
  })

  // @scenario seat-budget: A pull request that shares no commit with its base branch is compared with that branch
  it('mentions the owner where a push replaces the pull request with an unrelated history', () => {
    const store = lore()
    store.push({ 'roles/a.yaml': 'a' })
    execFileSync('git', ['-C', store.origin, 'update-ref', '-d', 'refs/pull/7/head'])
    const tree = store.git('rev-parse', store.commit('refs/heads/tmp', evil, { from: 'refs/heads/main' }) + '^{tree}')
    const orphan = store.git('-c', 'user.name=t', '-c', 'user.email=t@e', 'commit-tree', '-m', 'o', tree)
    store.git('update-ref', 'refs/pull/7/head', orphan)
    expect(mentioned(store.notice({ action: 'synchronize', before: 'd'.repeat(40) }))).toEqual(['bob'])
  })

  // @scenario seat-budget: Putting back the copy that one of several shared commits holds mentions the owner
  it('mentions the owner of a file reverted to what one of several shared commits holds', () => {
    const store = lore()
    const root = store.git('rev-parse', 'refs/heads/main')
    const m1 = store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'v: 2\n') })
    const old = store.git('-c', 'user.name=t', '-c', 'user.email=t@e', 'commit-tree', '-m', 'late', '-p', root, `${root}^{tree}`)
    store.git('update-ref', 'refs/heads/topic', old)
    store.commit('refs/heads/main', {}, { merge: 'refs/heads/topic' })
    store.push({ 'seats/bob.yaml': seat('bob') }, { from: 'refs/heads/topic', merge: m1 })
    expect(mentioned(store.notice())).toEqual(['bob'])

    // Once, too, where the file differs from both of them.
    store.push({ 'seats/bob.yaml': seat('bob', 'v: 3\n') })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })
})

describe('the base branch, as GitHub’s event gives it and as it stands', () => {
  const two = { 'seats/bob.yaml': seat('bob', 'v: 2\n') }
  const old = { 'seats/bob.yaml': seat('bob') }

  /** A pull request that starts from `one`, whose change to bob's file the base branch then merges. */
  const startingFromOne = (files: Change): { store: Lore; base: string; head: string } => {
    const store = lore()
    const base = store.git('rev-parse', 'refs/heads/main')
    store.commit('refs/heads/one', two, { from: 'refs/heads/main' })
    const head = store.push(files, { from: 'refs/heads/one' })
    store.commit('refs/heads/main', two, { merge: 'refs/heads/one' })
    return { store, base, head }
  }

  // @scenario seat-budget: An out-of-date base commit hides no change
  it('mentions the owner on reopening where only the branch as it stands shows the change', () => {
    const { store, base } = startingFromOne(old)
    expect(mentioned(store.notice({ action: 'reopened', base }))).toEqual(['bob'])
  })

  // @scenario seat-budget: An out-of-date base commit hides no change
  it('mentions the owner for a push where only the branch as it stands shows the change', () => {
    const { store, base, head: before } = startingFromOne({ 'roles/a.yaml': 'a' })
    store.push(old)
    expect(mentioned(store.notice({ action: 'synchronize', before, base }))).toEqual(['bob'])
  })

  // @scenario seat-budget: A change the out-of-date commit already showed before a push is still noticed
  it('mentions the owner for a push though the out-of-date commit shows the file as changed before it', () => {
    const { store, base, head: before } = startingFromOne({ 'roles/a.yaml': 'a' })
    store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'v: 3\n') })
    store.push({}, { merge: 'refs/heads/main' })
    expect(mentioned(store.notice({ action: 'synchronize', before, base }))).toEqual(['bob'])
  })

  it('mentions nobody for a push that leaves the file alone, whichever commits the base has gained', () => {
    const store = lore()
    const base = store.git('rev-parse', 'refs/heads/main')
    const before = store.push(two)
    store.commit('refs/heads/main', { 'seats/bob.yaml': seat('bob', 'v: 3\n') })
    store.push({ 'roles/a.yaml': 'a' })
    expect(store.notice({ action: 'synchronize', before, base })).toMatchObject({ status: 0, comments: [] })
  })

  it('mentions nobody for a push that leaves the file alone, where the base has taken in the change itself', () => {
    const { store, base, head: before } = startingFromOne({ 'roles/a.yaml': 'a' })
    store.push({ 'roles/a.yaml': 'b' })
    expect(store.notice({ action: 'synchronize', before, base })).toMatchObject({ status: 0, comments: [] })
  })

  // @scenario seat-budget: A pull request merged before the workflow runs still mentions the owner
  it.each(['opened', 'synchronize'])('mentions the owner where the pull request merges before the run for %s', (action) => {
    const store = lore()
    const base = store.git('rev-parse', 'refs/heads/main')
    const before = store.push({ 'roles/a.yaml': 'a' })
    const head = store.push(two)
    store.commit('refs/heads/main', { ...two, 'roles/a.yaml': 'a' }, { merge: head })
    expect(mentioned(store.notice({ action, before, base }))).toEqual(['bob'])
  })

  // @scenario seat-budget: A base branch that cannot be fetched leaves the event's commit to compare with
  it('compares with the event’s commit alone where the base branch is gone, and passes', () => {
    const store = lore()
    const base = store.git('rev-parse', 'refs/heads/main')
    store.push(two)
    const run = store.notice({ base, into: 'gone' })
    expect(run.status, run.output).toBe(0)
    expect(mentioned(run)).toEqual(['bob'])
    expect(run.output).toMatch(/^::warning::.*base branch/)
  })

  it.each(['-f', '--upload-pack=touch${IFS}ran', '+main', '$(touch${IFS}ran)', 'a;touch${IFS}ran;', '@', "a'b\"c", 'c++&#%20'])(
    'reads the base branch named %j as that branch and no more',
    (name) => {
      const { store, base } = startingFromOne(old)
      store.git('update-ref', `refs/heads/${name}`, 'refs/heads/main')
      store.commit('refs/heads/main', {}, { from: base })
      const run = store.notice({ action: 'reopened', base, into: name })
      expect(run).toMatchObject({ status: 0, output: '' })
      expect(mentioned(run)).toEqual(['bob'])
      expect(existsSync(join(store.work, 'ran'))).toBe(false)
    },
  )

  it.each(['main:refs/igor/head', 'main:refs/igor/default', ':refs/igor/head', '*', '', 'main -f', 'main\n::error::forged', '../../refs/heads/main'])(
    'takes the base branch name %j, which git allows no branch, for a branch that is gone',
    (name) => {
      const store = lore()
      const base = store.git('rev-parse', 'refs/heads/main')
      store.push(two)
      const run = store.notice({ base, into: name })
      expect(run.status, run.output).toBe(0)
      expect(mentioned(run)).toEqual(['bob'])
      expect(run.output).toMatch(/^::warning::[^\n]*\n$/)
      expect(run.output).not.toContain('forged')
    },
  )
})

describe('what a pull request’s path names can do', () => {
  // @scenario seat-budget: A path that is not a seat file is ignored
  it('ignores a path that is not a seat file, and reads none of them', () => {
    const store = lore({ 'seats/recipient.txt': 'age1a\n' })
    store.push({
      'seats/recipient.txt': 'age1b\n',
      'seats/Bob.yaml': seat('bob'),
      'seats/nested/bob.yaml': seat('bob'),
      'seats/bob.yml': seat('bob'),
    })
    expect(store.notice()).toMatchObject({ status: 0, comments: [], reads: [] })
  })

  it.each([
    'seats/$(touch ran).yaml',
    'seats/`touch ran`.yaml',
    'seats/a;touch ran;.yaml',
    'seats/a b.yaml',
    'seats/*.yaml',
    'seats/bob.yaml\nseats/dana.yaml',
    'seats/x\n::error::forged.yaml',
    'seats/-f.yaml',
    'seats/bob.yaml?ref=evil&x=.yaml',
    'seats/@dana.yaml',
  ])('neither runs, expands, prints nor reads %j', (path) => {
    // The file is on the default branch too, so only the name is what keeps it from being read.
    const store = lore({ [path]: seat('mallory') })
    store.push({ [path]: seat('mallory', 'x: 1\n') })
    expect(store.notice()).toEqual({ status: 0, output: '', comments: [], reads: [] })
    expect(existsSync(join(store.work, 'ran'))).toBe(false)
  })
})

describe('a seat file the workflow cannot read', () => {
  // @scenario seat-budget: A failed GitHub call fails the run
  it('fails the run after mentioning the others, and names the file', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'x: 1\n'), 'seats/dana.yaml': seat('dana', 'x: 1\n') })
    store.put('broken', 'seats/bob.yaml')
    const run = store.notice()
    expect(mentioned(run)).toEqual(['dana'])
    expect(run.status).toBe(1)
    expect(run.output.match(/::error::.*/g)).toEqual([
      "::error::Could not read the default branch's seats/bob.yaml, so its owner was not mentioned.",
    ])
  })

  // @scenario seat-budget: A file gone from the default branch does not fail the run
  it('passes, mentioning nobody, where the default branch loses the file before the read', () => {
    const store = lore()
    store.push({ 'seats/bob.yaml': seat('bob', 'x: 1\n') })
    store.put('gone', 'seats/bob.yaml')
    expect(store.notice()).toMatchObject({ status: 0, comments: [], reads: ['seats/bob.yaml'] })
  })

  // @scenario seat-budget: A copy that does not parse fails the run
  it('fails the run where the default branch’s copy is not YAML', () => {
    const store = lore({ 'seats/bob.yaml': 'owner: [bob\n' })
    store.push({ 'seats/bob.yaml': seat('bob') })
    const run = store.notice()
    expect(run.comments).toEqual([])
    expect(run.status).toBe(1)
    expect(run.output).toContain('seats/bob.yaml is not a seat file yq can read')
  })

  it('mentions nobody a file names before the point where it stops being YAML', () => {
    const store = lore({ 'seats/bob.yaml': 'owner: bob\n---\nowner: [\n' })
    store.push({ 'seats/bob.yaml': seat('bob') })
    expect(store.notice()).toMatchObject({ status: 1, comments: [] })
  })

  it('reads a seat file of more than 1 MiB', () => {
    const store = lore({ 'seats/bob.yaml': seat('bob', `# ${'x'.repeat(1024 * 1024)}\n`) })
    store.push({ 'seats/bob.yaml': seat('bob') })
    expect(mentioned(store.notice())).toEqual(['bob'])
  })

  it('reads the default branch whatever its name', () => {
    const store = lore()
    store.commit('refs/heads/c++&#%20', { 'seats/bob.yaml': seat('erin') }, { from: 'refs/heads/main' })
    store.git('symbolic-ref', 'HEAD', 'refs/heads/c++&#%20')
    store.push({ 'seats/bob.yaml': seat('bob', 'x: 1\n') })
    expect(mentioned(store.notice())).toEqual(['erin'])
  })

  // @scenario seat-budget: An owner whose login holds an underscore is mentioned
  it('mentions an owner whose login holds an underscore', () => {
    const store = lore({ 'seats/olivia.yaml': seat('olivia_acme') })
    store.push({ 'seats/olivia.yaml': seat('olivia_acme', 'x: 1\n') })
    expect(mentioned(store.notice())).toEqual(['olivia_acme'])
  })

  // @scenario seat-budget: An owner whose login ends in a hyphen is mentioned
  // GitHub has a user with the login `foo-`.
  it('mentions an owner whose login ends in a hyphen', () => {
    const store = lore({ 'seats/foo.yaml': seat('foo-') })
    store.push({ 'seats/foo.yaml': seat('foo-', 'x: 1\n') })
    expect(mentioned(store.notice())).toEqual(['foo-'])
  })

  it.each(['b', '1bob', 'john--doe'])('mentions the owner %s, whose login has a less common form', (owner) => {
    const store = lore({ 'seats/bob.yaml': seat(owner) })
    store.push({ 'seats/bob.yaml': seat(owner, 'x: 1\n') })
    expect(mentioned(store.notice())).toEqual([owner])
  })

  // @scenario seat-budget: An owner that is not a GitHub login is not mentioned
  it.each([
    'Operations Team', '"bob @dana"', '"team/ops"', '"@bob"', '"bob\\n@dana"', '"*bob*"', '"<b>bob</b>"', '"[bob](x)"', '""',
    '"-bob"', '"_bob_"', '"_bob"', '"bob_"', '"bob__x"', '"bob_-x"', '"bob-_x_"', '"bob-_x_-y"',
  ])(
    'mentions nobody for the owner %s',
    (owner) => {
      const store = lore({ 'seats/ops.yaml': seat(owner) })
      store.push({ 'seats/ops.yaml': seat(owner, 'x: 1\n') })
      expect(store.notice()).toMatchObject({ status: 0, comments: [] })
    },
  )
})
