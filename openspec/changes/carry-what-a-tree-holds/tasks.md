## 1. The requirements

- [x] 1.1 The delta spec adds five `task-execution` requirements: *An artifact carries a changed
      path as the tree holds it*, *A path git cannot store as the tree holds it is unreadable*,
      *An unresolved conflict without markers is unreadable*, *A changed file that names a filter
      is unreadable* and *A filtered file left alone keeps its blob*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each of them

## 2. Choose the shape, against the consumers

- [x] 2.1 List every consumer of `ChangedFile` and what each does with `content`. Four read it, all
      in `src/execute.ts`: the check for conflict markers, `undone()`, and the requests to
      `codeHost.produce` and `codeHost.resolve`, which `src/github.ts` turns into blobs. The rest
      use only the path and whether it was added, modified, deleted or unreadable: `carried()`,
      the counts in the handoff, the lost claim's message and the recorded outcome
- [x] 2.2 `ChangedFile` and both requests to the code host hold a union, `Stored`: a file carries
      its content and its executable bit, a link its target and a submodule a commit id. A file's
      content is a string where its bytes are UTF-8 text, and the bytes otherwise, so that the
      existing tests over text pass (6.8). `openspec/specs/task-execution/decisions.md` says why
      not one byte buffer for every kind
- [x] 2.3 Code that reads the content of a path, and does not handle a link, a submodule and a file
      that is not text, does not compile: each kind declares the other kinds' fields as
      `undefined`. `test/stored.test.ts` holds two such pieces of code, each marked with
      `@ts-expect-error`, so the type check fails if either one ever compiles

## 3. The read

- [x] 3.1 Once the worker has exited, `changes()` runs every git command in a git directory of
      the Igor's own (`OwnGit` in `src/worktree.ts`), made outside the clone and removed
      afterwards. It gives up on a command after ten minutes: one that reads a pipe the worker
      named `.gitattributes` would wait for ever. The directory holds a copy of the clone's index, reads
      the clone's objects as git alternates, and compares with the commit the run started from.
      Its configuration is the one `git config --list` gave in the clone before the worker
      started, without any setting that names a filter, a hook or `core.fsmonitor`. So nothing the worker wrote under `.git` names a program that git runs or moves git to
      another directory, an `index.lock` the worker left changes nothing, and the clone's own
      index never changes. The `info/attributes` and `info/exclude` that the clone had before the
      worker started, which come from the machine's git template directory, are copied into the
      Igor's directory. The
      status read gets
      `--ignore-submodules=dirty`, because without it git runs `git status` inside each
      submodule, and that runs any filter the submodule's own configuration defines
- [x] 3.1a The Igor then stages each changed path in that copy of the index, except each path
      already known to be unreadable (3.5), a file whose attributes name a filter (3.1d) and a
      removal. A removal comes from the status read and is never staged. Every kind of path is
      staged with `git update-index --add --replace`, which converts line endings as `git add`
      does. `git add` is not used, because where the index already names the commit that a
      submodule is at, it runs `git status` inside the submodule. The machine's `core.safecrlf`
      is left out of the configuration too, because where it is `true`, git refuses a file whose
      line endings it could not convert back
- [x] 3.1f The worker's index is read for what only it holds, such as a submodule the worker
      added. Nothing in it stands in for a file on disk. Before the status read, the Igor clears
      `skip-worktree` and `assume-unchanged` from each file that is on disk, and before staging
      it clears the size and times of each changed path's entry, so that git reads the file. A
      changed path that a sparse checkout keeps off the disk is published as the index holds it
- [x] 3.1b Paths reach `git update-index` literally and as bytes, through `-z --stdin`. One path
      git refuses fails the whole command, so the Igor then tries each half of the list apart,
      down to the paths that fail alone. A path git refuses is unreadable (3.5)
- [x] 3.1c After staging, the Igor reads each entry's mode and object from that index with `git
      ls-files -s -z`, and the blobs with one `git cat-file --batch`
- [x] 3.1d Before the worker starts, once any merge is made, record each file's index entry and a
      hash of its bytes on disk. Every file is recorded, because the worker can name a filter for
      any of them. After the worker exits, a changed regular file whose attributes name a filter
      driver is unreadable, with the filter as the reason, unless its bytes still match the
      record. Where they do, never stage it: put its recorded entry in the Igor's index, with the
      mode the file now has. Where the clone's index still has HEAD's entry for it, with the same
      blob and mode, leave it out of the changes: git reported it only because the filter's output
      differs from the blob. The handoff and the message name the filter in a code span that no
      backtick in the name can end
- [x] 3.1e Ask for the attributes of the changed files three ways, and count a driver that any of
      them names: from the working tree, with `git check-attr -z --stdin filter`; and from the
      commit the run started from and, where the run merged a base, that base's commit. Each
      commit is read into a temporary index
      with `GIT_INDEX_FILE=<temporary> git read-tree <commit>` and asked with `git check-attr
      --cached`. A value of `unset`, `unspecified` or `set` names no driver. Each runs in the
      Igor's own git directory, with the configuration and `info/attributes` recorded before the
      worker started. So nothing the worker writes in the clone's `.git` can turn a filter off.
      `git check-attr` runs no driver
- [x] 3.2 `changes()` reports a symbolic link by its target, taken as bytes from the blob that
      staging stores, since a target need not be valid UTF-8. It never follows the link, so a
      link to a missing path is carried, not skipped
- [x] 3.3 `changes()` reports a submodule by the commit that the gitlink in the Igor's index
      names after 3.1's staging, not as a deletion. `changes()` runs no git command in the
      submodule's directory, which the Igor's clone leaves empty
      ([#127](https://github.com/adamstallard/igor/issues/127))
- [x] 3.4 `changes()` reports a file whose bytes are not valid UTF-8 with the bytes of the blob
      3.6 describes, never decoded as text
      ([#67](https://github.com/adamstallard/igor/issues/67))
- [x] 3.5 `changes()` gives an entry of kind `unreadable`, which
      [#120](https://github.com/adamstallard/igor/pull/120) added, to each path that the
      requirements *A path git cannot store as the tree holds it is unreadable*, *An unresolved
      conflict without markers is unreadable* and *A changed file that names a filter is
      unreadable* name. The entry says why. The reasons are: a nested repository, which it finds
      before staging and never stages; files in a submodule that is not checked out (3.5d); a
      path git refused to stage; a file too large to send; an unresolved conflict (3.5a); and a
      filter (3.1d). #120's code
      then stops the run, hands it off naming each path, and lists the paths in the recorded
      outcome. A path that is gone from the working tree, and that git reports as deleted, is a
      removal and not unreadable
- [x] 3.5a `merge()` records each path that it leaves in conflict without markers, with what is on
      disk there: the kind, the bytes or the link's target, and the executable bit. It records
      this because a worker that stages its edits clears git's own record of the conflict.
      `changes()` then reports each of these as a conflict left alone:
      - a path that both sides have a version of (stages 2 and 3), where what is on disk is still
        the same;
      - a submodule that at least one side has a version of, where its directory is still empty.
        If the worker checked it out, the commit it is at is the worker's resolution;
      - a path under a name git made up, where anything is still on disk there. The name ends in
        `~HEAD` or `~<the base commit's id>`, with a number after it where that name was taken.
        A file's real name can end that way too. So the name counts as made up only where neither
        side's commit holds a path with the same last part. The directory may differ, since git
        moves files along with a renamed directory. The handoff gives the name without the
        ending too

      A path of any of these kinds also counts as left alone where the worker staged it and a
      sparse checkout then took it off the disk
- [x] 3.5c `conflictPrompt` tells the worker about a conflict without markers (3.5a), after its
      sentence on a file one side deleted. The text may be reworded so long as it says which
      paths stop the run if left alone, and how to resolve a file under a name git made up:

      ```text
      Other conflicted paths can have no markers. A file that each side renamed is on disk under both names: delete the one you do not want, and if you delete the base branch's name, declare that deletion as you would any base change you undo. If one side turned a file into a link or a directory, git puts the other side's version beside it under a made-up name such as `a~HEAD`: keep what you want at the original name and delete the made-up one. Any other path without markers, such as a binary file, a symbolic link or a submodule, is as the merge left it. If you leave such a path as it is, or leave a made-up name on disk, nothing is published and a person is asked to resolve it.
      ```

- [x] 3.5d For each gitlink in the index, list the submodule's directory. Where it holds
      anything and is not a repository with a commit, the submodule is unreadable, since a
      repository with no commit is no checkout of it. `OwnGit.holdsCommit` asks git that, from
      outside the submodule. `OwnGit.isRepository` decides whether a nested repository is there,
      by git's own test, so an empty directory or a broken pointer file named `.git` makes none
- [x] 3.6 `changes()` reports a regular file as the blob that 3.1a's staging stores for it.
      Where a built-in conversion applies (the `core.autocrlf` setting, or an `eol=`, `text`
      or `ident` attribute), the artifact then holds the bytes git stores, not the checkout's

## 4. The publish

- [x] 4.2 `CodeHost.produce` and `CodeHost.resolve` send modes `120000` and `160000` for a link
      and a submodule in their requests to GitHub's tree API, beside the `100644` and `100755`
      they send for a file
- [x] 4.3 A submodule is sent as a commit id, not a blob

## 5. The comparison

- [x] 5.1 `undone()` compares a submodule by the commit its gitlink names, and a symbolic link
      by its target. It tells a link from a file that holds only the link's target, which has
      the same blob. So where the base changes one to the other, a resolution that puts the old
      kind back is refused like any other that undoes a base change
- [x] 5.2 `undone()` passes over a path that has the same kind and blob at the merge base and on
      the base, since there the base changed only the executable bit. Do not let that skip
      reach a submodule, which has no blob: a comparison that found two absent blobs equal
      would treat every gitlink as equal to every other. Test a resolution that puts a
      submodule back at the commit the submodule named before the base changed it, where the
      worker wrote no revert declaration for the path under *A base change is undone only where
      the resolution says so*: the resolution is refused
- [x] 5.3 A base change to a symbolic link or a submodule that the resolution keeps is not
      flagged as undone ([#134](https://github.com/adamstallard/igor/issues/134))
- [x] 5.4 Confirm `undone()` needs no change for a path whose line endings git converts, once
      section 3's read carries what git stores: `undone()` then compares the stored blob the
      resolution publishes with the stored blob the base holds. `undone()` keeps comparing what
      is published, never the checkout's bytes, as *A base change is undone only where the
      resolution says so* states

## 6. Tests

- [x] 6.1 A symbolic link added, modified and deleted by a worker, each carried
- [x] 6.1a A file the worker removed with `git rm`, one it renamed with `git mv` and one whose
      deletion a merge of the base brought in: each removal carried, and the run is not handed
      off
- [x] 6.2 A dangling symbolic link carried rather than skipped, which is what
      caused [#115](https://github.com/adamstallard/igor/issues/115)
- [x] 6.3 A submodule the base bumped, carried through a resolution with no removal published;
      and one the worker checked out and moved, carried at the commit the worker moved it to,
      on a first staging and a second, with a filter defined in the submodule's own
      configuration that does not run
- [x] 6.4 Four runs, each with a real merge that leaves one path in conflict and a worker that
      leaves that path alone. The path is a submodule, a symbolic link, a binary file, or a
      text file with the attribute `-merge`. Each run publishes nothing, its handoff names the
      path and says that the conflict was not resolved, and its recorded outcome holds no
      removal of the path
- [x] 6.4a A submodule that a merge left unmerged and whose directory the worker deleted: its
      removal is published
- [x] 6.4b A symbolic link and a binary file that a merge left in conflict and the worker
      replaced: what the worker wrote is published. A submodule in conflict that the worker
      checked out: it is carried at the commit the worker checked out. A file that the artifact's branch deleted and
      the base changed, which the worker leaves on disk: that copy is published. A file each
      side renamed to another name, where the worker deletes the copy under the name the branch
      gave it: the copy under the base's name is published
- [x] 6.5 A binary carried byte-for-byte, with no replacement character in what is published
- [x] 6.5a A changed file at mode `100755` carried at that mode, on a new artifact and on a
      resolution
- [x] 6.6 A run that created or changed a nested repository, one with a commit and one without,
      publishes nothing, and its handoff and recorded outcome name the path. The clone's index
      gains no gitlink for it
- [x] 6.6a A worker runs `git init` in a directory that holds a tracked file and adds a file
      there: the artifact carries the added file, and nothing is reported as a nested
      repository
- [x] 6.7 A run that created or changed a nested repository, and changed a regular file, calls
      neither `codeHost.produce` nor `codeHost.resolve`. Four cases: a nested repository with
      no commit; one whose every file is as its commit holds it; one with an untracked file;
      and one with a file changed since its commit
- [x] 6.7b A submodule the worker checked out and edited without committing: the submodule is
      not among the run's changes, a run that changed another file publishes that file, and no
      git command ran inside the submodule
- [x] 6.7c A file with attribute `working-tree-encoding=UTF-16` and no byte order mark, which
      `git add` refuses: the run publishes nothing, and its handoff names the file. With
      `core.safecrlf` set to `true` in the clone's `.git/config`, a file with CRLF line endings
      under `* text` is staged and published
- [x] 6.7d A worker writes a new file into the empty directory of a submodule, or moves a tracked
      file there, whose removal is all that git reports: the run publishes nothing, and its
      handoff names the submodule
- [x] 6.7e Two real merges, one where a side replaced a file with a link and one where it
      replaced the file with a directory, while the other side edited the file. The worker
      leaves the file under the name git made up, and in a second case edits it there: nothing
      is published, and the handoff names the made-up name and the original one. In a third case
      the worker deletes the file under the made-up name, and the artifact carries the link or
      the directory
- [x] 6.7f A worker killed for a limit that left an `index.lock` in the clone: the recorded
      outcome names the paths it changed
- [x] 6.8 The existing tests over ordinary text files pass with the same assertions: that
      suite is the evidence that carrying the other kinds broke nothing for text. One line of
      `test/loop.test.ts` reads `content` with `?.`, because a changed path can now have none.
      What it asserts is the same
- [x] 6.9 A run in a clone whose own `.gitattributes` says `* text=auto eol=crlf` publishes no
      change for a path the worker never touched, and the stored bytes, with LF line endings,
      for one it edited. `git status` shows nothing for the untouched paths although their
      checked-out bytes differ from the stored blobs, so the test asserts on what is published
- [x] 6.10 In a repository where a file was committed with CRLF line endings and `* text=auto`
      was added afterwards without renormalising: a path a merge brought in, which the worker
      never touched, stages to the blob already stored, and a one-line edit publishes one
      changed line
- [x] 6.11 A file whose attributes name a filter driver that the `.git/config` of the Igor's
      clone defines, edited so that its size does not change: the driver's program does not
      run, in the status read or in staging
- [x] 6.11a With the driver defined in no configuration, each of these stops the run, and the
      handoff names the file and the filter: a new file whose attributes name a filter; a
      changed one; a changed one whose line in `.gitattributes` the worker removed; and a
      changed one whose filter is turned off by a `.git/info/attributes` that the worker wrote.
      Where the filter's name holds a backtick, nothing in it renders as markup
- [x] 6.11b With the driver defined in the global configuration, so that the checkout holds
      what the filter produced: a file the worker left alone, whose modification time the test
      sets, does not stop the run and is not among the published files. One that a merge
      brought in is published as the base's stored blob
- [x] 6.12 Each of 6.1–6.7f and 6.9–6.11b mutation-checked. Each is also observed red before its
      fix. The exception is a test of what `main` already does, as some in 6.5a and 6.6a are

## 7. Documentation

- [x] 7.1 `docs/architecture.md` §6.7.3 rewritten rather than deleted. Binaries are no longer
      published corrupted, but what it records about why reading as `utf8` produces a plausible wrong file is the clearest
      statement of that hazard in the repository
- [x] 7.2 Item 12 of `docs/architecture.md` §8, the list of work agreed in principle, removed,
      since this change does that work
- [x] 7.3 `docs/architecture.md` §6.7.2a, which describes how the tree is read, says which kinds of
      path are read and which stop the publish
- [x] 7.4 Rewrite the other places that say a binary is published corrupted. Remove
      `docs/architecture.md` §6.7.2b's false negative, where `undone()` misses a binary
      restored to the merge base because the corrupted content read from the binary never
      hashes to the base's blob: it no longer happens. Make README's *Point a role only at work
      that is text* and `docs/deployment.md`'s warning that a role's work has to be text say
      that a binary is carried byte for byte
- [x] 7.5 Make README and `docs/deployment.md` say what happens in a repository that stores
      files through a filter, such as Git LFS or a filter that encrypts: the Igor runs no
      filter, so a run whose worker created or changed such a file publishes nothing and hands
      the item off. Say too that the Igor does not notice filtered content that a worker copies
      or moves to a file no filter covers

## 8. Boundaries

- [x] 8.1 Build this change on the code of
      [#120](https://github.com/adamstallard/igor/pull/120): 3.5 reuses its unreadable entry, its
      handoff and its lost-claim message, and adds the reason to the entry, so that the handoff
      and the message give it. This change's branch holds a merge of #120's, and this change's pull
      request has #120's branch as its base. #120's code refuses a dangling link, because it
      cannot read one, and this change carries the link (6.2). #120's tests use a file without read permission, which git cannot
      stage either, so they still pass
