## 1. The requirement

- [x] 1.1 Six added `task-execution` requirements. A run publishes nothing where the tree holds
      a path that execution cannot read. The others say what counts as such a path, that the
      handoff or message names it, that two other refusals name it too, that a message naming
      paths keeps within the host's limit, and that the path is recorded among what the run
      changed
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds the evidence for *A path execution
      cannot read is never silently omitted*, as its Rationale entry

## 2. No unreadable path is skipped

- [x] 2.1 In `src/worktree.ts`, `changes()` keeps an entry for an added or modified path whose
      read throws, marked as unreadable, rather than the bare `continue`
- [x] 2.2 The publishing step in `src/execute.ts` refuses when any entry is unreadable, and names
      each such path in a form markup in it cannot alter. It hands the item off where the claim
      is still held; 2.2a says what a lost claim gets. Two other refusals return earlier in that
      step, for a role that may not open a pull request and for a changed name that is not text:
      their handoffs name the unreadable paths too
- [x] 2.2a The refusal applies with the claim held or lost, and comes before `src/execute.ts`
      calls `codeHost.resolve`. That call publishes a merge of the base branch, and it is made
      before the point where a run that lost its claim returns. In `src/loop.ts`, the branch
      for a lost claim posts a message only where there is an artifact to link. Make it also
      post one, naming each unreadable path, where the run published nothing because of them
- [x] 2.3 The unmerged branch of the catch around `readFile` in `changes()` emits a deletion only
      for a path gone from disk, which is how the worker removes it; an unmerged path the worker
      resolved and left present but unreadable gets the unreadable entry of 2.1. Where a
      directory now stands in an unmerged file's place, that is a deletion too, since git lists
      the directory's files as paths of their own. Where the directory is another git repository,
      git lists nothing in it, so any file it replaced, unmerged or not, gets the unreadable
      entry
- [x] 2.4 No code matches a rename's removal to its addition: git's `D` and `A` records are two
      paths, and the refusal leaves nothing published whatever order they arrive in
- [x] 2.5 A run killed for a limit records the unreadable path among what changed, since
      `changes()` keeps its entry (2.1) rather than skipping it or throwing
- [x] 2.6 `changes()` still checks every candidate removal against HEAD, in both places it does
      now: where it emits a deletion for a path git reports as deleted, and in the unmerged branch
      of the catch. The unreadable entry of 2.1 does not replace that check: the check tells
      whether HEAD holds the path, and the entry tells whether the path could be read. The
      existing tests of the check stay green
- [x] 2.7 `changes()` gives an unreadable entry (2.1), naming the directory, to each directory of
      the working tree that fails `fs.access` with `R_OK | X_OK`. `git status` only warns about
      such a directory, in the locale's language, and exits 0, so walk the tree and check each
      directory. Do not follow symbolic links. Read names as bytes, since a name may not be valid
      UTF-8. Skip any directory named `.git`. Check a submodule's own directory, but count none
      inside it. Then drop those that git ignores and tracks nothing in. `git check-ignore
      --no-index -z --stdin` reports the ignored ones, and `git ls-files` lists the tracked
      files. Without `--no-index`, `check-ignore` matches each name against the index as a
      pattern. An ignored directory whose name is literally `*`, in a `cache` that holds a
      tracked file, would then count as holding that file. On macOS, compare names as the file
      system does, whatever their case or composition
- [x] 2.8 Before the Igor deletes the working tree, it gives itself access again to each
      directory it could not list or enter, by adding the owner's read, write and enter
      permissions. `fs.rm` with `recursive` and `force` fails with `EACCES` on such a directory
      when it holds a file, and the working tree would stay on disk. One such directory can
      hold another, so go into each once it is open. Open ignored directories and `.git` too.
      Do all this as well before the startup sweep deletes a working tree that a dead process left
- [x] 2.9 A handoff or a lost claim's message that names paths never passes what the host accepts.
      Measure the whole text as it is posted. Keep the shortest paths, until no other
      fits. Name those in the order `changes()` returns them, then give the number left out.
      GitHub says `maximum is 65536 characters` and does not document what it counts, so allow
      64,000 bytes of UTF-8: no text has more characters than bytes. The run's recorded outcome
      keeps every path

## 3. Tests

- [x] 3.1 A rename whose destination is a file without read permission: observed publishing a lone
      deletion on the unfixed code, then refusing after. A dangling symlink is not used, since
      [#137](https://github.com/adamstallard/igor/pull/137) and
      [#175](https://github.com/adamstallard/igor/pull/175) each make it readable. A process running as root
      can read a file without read permission, so where the suite runs as root, each test that
      relies on a file without read permission says in its output that it did not run, and why
- [x] 3.2 An addition that cannot be read refuses, with the path named
- [x] 3.3 The refusal names the unreadable path in 3.1 and in 3.2. Where the path holds a backtick,
      nothing in it renders as markup, in the handoff or in the message left after a lost claim
- [x] 3.4 A change whose every path reads is unchanged: the existing tests stay green
- [x] 3.5 A mutation check: restore the bare `continue` and confirm 3.1 goes red
- [x] 3.6 A worker deleting an unmerged `DU` path, which the pull request's branch had deleted
      and the base changed, still publishes, with no removal of it, as *A removal the worker did
      ask for is not published where the base lacks the path* requires; a `UU` path resolved and
      left unreadable refuses, with no removal of it
- [x] 3.7 A run killed for a limit after writing an unreadable file, and a run refused for one,
      each record that file among what changed. A run refused for a directory it cannot enter
      records the directory
- [x] 3.8 A run that lost its claim, wrote an unreadable file and changed one that can be read calls
      neither `codeHost.produce` nor `codeHost.resolve`, and its message names the unreadable
      file. The same for a run that lost its claim and had merged the base branch
- [x] 3.9 A run stopped after writing an unreadable file posts no handoff, and a run killed for a
      limit after writing one posts the handoff that *A killed worker's failure names the limit it
      breached* requires and no other
- [x] 3.10 Each of these directories, with mode `000`, makes a run publish
      nothing, and the refusal names the directory: a new one that holds a file; one that holds
      a tracked file the worker changed; and a new one the worker moved a tracked file into. So
      do a new directory with mode `111`, which can be entered but not listed, and one with
      mode `444`, which can be listed but not entered. An ignored directory with mode `000`
      refuses nothing, unless it holds a tracked file. Skip these tests as root, as 3.1 says
- [x] 3.11 A run that left an unreadable file and whose role may not open a pull request: the
      handoff names the file
- [x] 3.12 After a run whose worker left a directory with mode `000` that holds a file, the
      working tree is gone from disk
- [x] 3.13 With more unreadable paths than a comment can hold, each of these is posted within the
      limit and says how many paths it leaves out: the handoff, the message after a lost claim,
      and the handoffs for a role that may not open a pull request and for a name that is not
      text. A path too long to fit by itself is left out and counted, whether it is the only path
      or one of several
