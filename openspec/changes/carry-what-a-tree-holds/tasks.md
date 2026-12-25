## 1. The requirements

- [x] 1.1 The delta spec adds three `task-execution` requirements: *An artifact carries a
      changed path as the tree holds it*, *A path git cannot store as the tree holds it is
      unreadable* and *A lost claim offers no partial merge and no empty draft*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each of them

## 2. Choose the shape, against the consumers

- [ ] 2.1 Enumerate every consumer of `ChangedFile` — `carried()`, `undone()`, the publish path,
      the handoff rendering, the outcome record — and what each does with `content`
- [ ] 2.2 Choose what `content: string` becomes, on that evidence: a union discriminated on
      kind, where a file carries bytes, a link its target and a submodule a commit id; or a byte
      buffer for every kind, with the entry's mode beside it
- [ ] 2.3 Confirm the chosen shape makes a consumer that ignores a kind fail to compile rather
      than fail at runtime

## 3. The read

- [ ] 3.1 Once the worker has exited, and before the status read in `changes()`, the Igor
      writes `* -filter` to the clone's `info/attributes`, so that neither that read nor
      staging runs a filter driver: `git status` runs one on a file whose size an edit left
      unchanged. The status read gets `--ignore-submodules=dirty`, because without it git runs
      `git status` inside each submodule, and with it a filter that the submodule's own
      configuration defines
- [ ] 3.1a The Igor then adds each changed path to the index of its own clone with `git add`,
      except a nested repository, a conflict left alone (3.5), a removal and a submodule. A
      removal comes from the status read and is never staged, because `git add` fails on a path
      whose removal is already staged, as after `git rm` or a merge that brought in a deletion.
      A submodule is staged with `git update-index`, because a second `git add` of a moved
      submodule runs `git status` inside it. The staging passes `-c core.safecrlf=false`,
      because where git configuration sets it to `true`, `git add` refuses a file whose line
      endings it could not convert back
- [ ] 3.1b Paths reach `git add` literally and as bytes, with `git --literal-pathspecs add
      --pathspec-from-file=- --pathspec-file-nul`, since a file named `*` would otherwise stage
      others, and reach `git update-index` through `-z --stdin`. One path git refuses fails the
      whole command, so the Igor then stages the others without it. A path git refuses is
      unreadable (3.5)
- [ ] 3.1c After staging, the Igor reads each entry's mode, and a regular file's blob, back
      from its clone's index. This read of the index must be byte-exact on names, and must not
      pair a removal with an addition as a rename, so give it the `-z` and `--no-renames` flags
      that the status read already has
- [ ] 3.2 `changes()` reports a symbolic link by its target, read with `readlink` rather than by
      following it — a link to a missing path is carried, not skipped
- [ ] 3.3 `changes()` reports a submodule by the commit that the gitlink in the Igor's index
      names after 3.1's staging, not as a deletion. `changes()` never enters the submodule's
      directory, which the Igor's clone leaves empty
      ([#127](https://github.com/adamstallard/igor/issues/127))
- [ ] 3.4 `changes()` reports a file whose bytes are not valid UTF-8 with the bytes of the blob
      3.6 describes, never decoded as text
      ([#67](https://github.com/adamstallard/igor/issues/67))
- [ ] 3.5 `changes()` gives #120's unreadable entry, with the reason, to each path that *A path
      git cannot store as the tree holds it is unreadable* names. The reasons are: a nested
      repository, which it finds before staging and never stages; a path git refused to stage;
      and a conflict left alone (3.5a). #120's code then does the stop, the handoff, the naming
      and the record. A path gone from the working tree is a removal, never one of these
- [ ] 3.5a `merge()` records, for each path git leaves unmerged, whether the index holds a
      version from both sides (stages 2 and 3), whether the file on disk holds conflict
      markers, and the bytes or the link target on disk. `changes()` reports a path as a
      conflict left alone where both sides have a version, there were no markers, and the bytes
      or target are still the same. Record it in `merge()`, because a worker that stages its
      edits clears the stages. A submodule needs no comparison. If its directory is as the
      merge left it, which is empty, `git update-index` refuses it, and the handoff gives the
      unresolved conflict as the reason. If the worker checked it out, the commit it is at is
      the worker's resolution
- [ ] 3.5b In a run that lost its claim, check for an unreadable path that the merge changed or
      left unmerged before the call to `codeHost.resolve`, which comes before the lost-claim
      return, and publish nothing where there is one. Publish nothing either where the
      unreadable paths are all there is. Otherwise publish the rest without them. The loop's
      lost-claim branch posts a message only where there is an artifact to link, so make it
      also post one where a run that lost its claim publishes nothing
- [ ] 3.5c `conflictPrompt` tells the worker about a conflict without markers (3.5a), after its
      sentence on a file one side deleted. The text may be reworded so long as it says that
      leaving the path alone stops the run:

      ```text
      Any other conflicted path without markers, such as a binary file, a symbolic link or a submodule, holds one side's version. If you leave it as it is, nothing is published and a person is asked to resolve it.
      ```

- [ ] 3.6 `changes()` reports a regular file as the blob that 3.1's `git add` stores for it.
      Where a built-in conversion applies (the `core.autocrlf` setting, or an `eol=`, `text`
      or `ident` attribute), the artifact then holds the bytes git stores, not the checkout's

## 4. The publish

- [ ] 4.2 `CodeHost.resolve` and the tree requests send modes `120000` and `160000` for a link
      and a submodule, beside the `100644` and `100755` they already send
- [ ] 4.3 A submodule is sent as a commit id, not a blob

## 5. The comparison

- [ ] 5.1 `undone()` compares a submodule by the commit its gitlink names, and a symbolic link
      by its target
- [ ] 5.2 As it stands, `undone()` passes over a path whose blob the resolution and the base
      share, since only its mode changed. Do not let that skip reach a submodule, which has no
      blob: a comparison that found two absent blobs equal would treat every gitlink as equal
      to every other. Test a resolution that puts a submodule back at the commit the submodule
      named before the base changed it, where the worker wrote no revert declaration for the
      path under *A base change is undone only where the resolution says so*: the resolution
      is refused
- [ ] 5.3 A base change to a symbolic link or a submodule that the resolution keeps is not
      flagged as undone ([#134](https://github.com/adamstallard/igor/issues/134))
- [ ] 5.4 Confirm `undone()` needs no change for a path whose line endings git converts, once
      section 3's read carries what git stores: `undone()` then compares the stored blob the
      resolution publishes with the stored blob the base holds. `undone()` keeps comparing what
      is published, never the checkout's bytes, as *A base change is undone only where the
      resolution says so* states

## 6. Tests

- [ ] 6.1 A symbolic link added, modified and deleted by a worker, each carried
- [ ] 6.1a A file the worker removed with `git rm`, one it renamed with `git mv` and one whose
      deletion a merge of the base brought in: each removal carried, and the run is not handed
      off
- [ ] 6.2 A dangling symbolic link carried rather than skipped — the reachable cause of
      [#115](https://github.com/adamstallard/igor/issues/115)
- [ ] 6.3 A submodule the base bumped, carried through a resolution with no removal published;
      and one the worker checked out and moved, carried at the commit the worker moved it to,
      on a first staging and a second, with a filter defined in the submodule's own
      configuration that does not run
- [ ] 6.4 A real merge that leaves each of these in conflict, and a worker that leaves it
      alone: a submodule, a symbolic link, a binary file and a text file with the attribute
      `-merge`. Each is a run of its own. Holding its claim, the run publishes nothing, its
      handoff names the path and says that the conflict was not resolved, and its recorded
      outcome holds no removal of the path. Having lost its claim, it calls neither
      `codeHost.resolve` nor `codeHost.produce`, and its message names the path
- [ ] 6.4a A submodule that a merge left unmerged and whose directory the worker deleted: its
      removal is published, with the claim held and with it lost
- [ ] 6.4b A symbolic link and a binary file that a merge left in conflict and the worker
      replaced: what the worker wrote is published. A file that one side deleted and the other
      changed, which the worker leaves on disk: that copy is published. A file each side
      renamed to another name, where the worker deletes one of the two: the other is published
- [ ] 6.5 A binary carried byte-for-byte, with no replacement character in what is published
- [ ] 6.5a A changed file at mode `100755` carried at that mode, on a new artifact and on a
      resolution
- [ ] 6.6 A run that holds its claim and changed a nested repository, one with a commit and one
      without, publishes nothing, and its handoff and recorded outcome name the path. The
      Igor's index gains no gitlink for it
- [ ] 6.6a A worker runs `git init` in a directory that holds a tracked file and adds a file
      there: the artifact carries the added file, and nothing is reported as a nested
      repository
- [ ] 6.7 A run that lost its claim and changed a nested repository and a regular file
      publishes a draft that holds the regular file, no gitlink for the nested repository and
      no file under it, and its message names the path. Four cases: a nested repository with no
      commit; one whose every file is as its commit holds it; one with an untracked file; and
      one with a file changed since its commit
- [ ] 6.7a A run that lost its claim and changed only a nested repository calls neither
      `codeHost.produce` nor `codeHost.resolve`, and its message names the path. A second test:
      a run that lost its claim, whose worker changed only a nested repository and whose merge
      of the base branch brought in a file, publishes that file
- [ ] 6.7b A submodule the worker checked out and edited without committing: the submodule is
      not among the run's changes, a run that changed another file publishes that file, and no
      git command ran inside the submodule
- [ ] 6.7c A file with attribute `working-tree-encoding=UTF-16` and no byte order mark, which
      `git add` refuses: a run holding its claim publishes nothing, and its handoff names the
      file; a run that lost its claim publishes its other file, and its message names the
      refused one; and where the merge of the base branch brought the refused file in, a run
      that lost its claim publishes nothing. With `core.safecrlf` set to `true` in the clone's
      `.git/config`, a file with CRLF line endings under `* text` is staged and published
- [ ] 6.8 Every existing test over ordinary text files passes without being edited — that suite
      is the evidence the widening broke nothing
- [ ] 6.9 A run in a clone whose own `.gitattributes` says `* text=auto eol=crlf` publishes no
      change for a path the worker never touched, and the stored bytes, with LF line endings,
      for one it edited. `git status` shows nothing for the untouched paths although their
      checked-out bytes differ from the stored blobs, so the test asserts on what is published
- [ ] 6.10 In a repository where a file was committed with CRLF line endings and `* text=auto`
      was added afterwards without renormalising: a path a merge brought in, which the worker
      never touched, stages to the blob already stored, and a one-line edit publishes one
      changed line
- [ ] 6.11 A file whose attributes name a filter driver that the `.git/config` of the Igor's
      clone defines, edited so that its size does not change: the driver's program does not
      run, in the status read or in staging, and the artifact carries the blob that staging
      stores when no driver runs
- [ ] 6.12 Each of 6.1–6.7c and 6.9–6.11 mutation-checked. Each is also observed red before its
      fix, except one that tests what `main` already does, as 6.5a and 6.6a may

## 7. Documentation

- [ ] 7.1 `docs/architecture.md` §6.7.3 rewritten rather than deleted: the gap is retired, and what
      it records about why reading as `utf8` produces a plausible wrong file is the clearest
      statement of that hazard in the repository
- [ ] 7.2 §8 item 12 removed from the same file's list of work agreed in principle, as done
- [ ] 7.3 §6.7.2a, which describes how the tree is read, says what the read now carries
- [ ] 7.4 Rewrite the other places that say a binary is published corrupted. Remove
      `docs/architecture.md` §6.7.2b's false negative, where `undone()` misses a binary
      restored to the merge base because the corrupted content read from the binary never
      hashes to the base's blob: it no longer happens. Make README's *Point a role only at work
      that is text* and `docs/deployment.md`'s warning that a role's work has to be text say
      that a binary is carried byte for byte
- [ ] 7.5 Make README and `docs/deployment.md` say that a repository storing files through Git
      LFS is not supported. Staging runs no LFS filter, so a file the worker changed is
      published as the working tree holds it, outside LFS. The same can happen to a file nobody
      edited: the checkout wrote its real content, the index holds the LFS pointer, and git,
      with no filter to turn one into the other, reports the file as modified

## 8. Boundaries

- [ ] 8.1 Build this change once [#120](https://github.com/adamstallard/igor/pull/120) has
      merged, on its code: 3.5 reuses its unreadable entry, its handoff and its lost-claim
      message, and adds the reason to the entry, so that the handoff and the message give it.
      On `main` a dangling link cannot be read, so #120 alone would refuse it, and this change
      carries it (6.2). #120's tests use a file without read permission, which `git add`
      refuses too, so they still pass. One needs checking: the test of a run that lost its
      claim and publishes a draft, which is task 3.8 of `rename-arrives-whole`, needs another
      changed file beside the unreadable one
- [ ] 8.2 [#125](https://github.com/adamstallard/igor/pull/125)'s task 4.5 tests the artifact
      of a run whose worker leaves a conflicted symbolic link alone. Under this change that run
      publishes no artifact, so whichever of the two is built second makes the test expect a
      handoff that names the link
