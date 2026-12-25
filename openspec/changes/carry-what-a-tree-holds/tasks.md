## 1. The requirements

- [x] 1.1 The delta spec adds seven `task-execution` requirements: *An artifact carries a
      changed path as the tree holds it*, *A run's changed paths are those git status reports*,
      *A path the Igor must not stage is never published*, *A path the Igor must not stage
      stops a run holding its claim*, *A lost claim offers no partial merge and no empty
      draft*, *A path the Igor must not stage is named with its kind* and *A path git add
      refuses is never silently omitted*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each of them
      except two, which have no failure, measurement or outside fact to link, as an entry must:
      the second, which only defines *changed path* and *nested repository*, and *A path the
      Igor must not stage is named with its kind*

## 2. Choose the shape, against the consumers

- [ ] 2.1 Enumerate every consumer of `ChangedFile` — `carried()`, `undone()`, the publish path,
      the handoff rendering, the outcome record — and what each does with `content`
- [ ] 2.2 Choose what `content: string` becomes, on that evidence: a union discriminated on
      kind, where a file carries bytes, a link its target and a submodule a commit id; or a byte
      buffer for every kind, with the entry's mode beside it
- [ ] 2.3 Confirm the chosen shape makes a consumer that ignores a kind fail to compile rather
      than fail at runtime

## 3. The read

- [ ] 3.1 The Igor adds each changed path to the index of its own clone with `git add`, except
      a nested repository, a submodule that a merge left unmerged (3.5) and a removal. It takes
      a removal from the status read and never stages it, because `git add` fails on a path
      whose removal is already staged, as after `git rm` or a merge that brought in a deletion.
      Once the worker has exited, and before the status read in `changes()`, it writes `*
      -filter` to the clone's `info/attributes`, so that neither that read nor staging runs a
      filter driver: `git status` runs one on a file whose size an edit left unchanged. It
      stages with `-c core.safecrlf=false`, because where git configuration sets it to `true`,
      `git add` refuses a file whose line endings it could not convert back. A path `git add`
      still refuses is reported as #120's unreadable entry (8.1), as *A path git add refuses is
      never silently omitted* requires. After staging, the Igor reads each entry's mode, and a
      regular file's blob, back from its clone's index. That read must be byte-exact on names,
      and must not pair a removal with an addition as a rename, so give it the `-z` and
      `--no-renames` flags that the status read in `changes()` already has
- [ ] 3.2 `changes()` reports a symbolic link by its target, read with `readlink` rather than by
      following it — a link to a missing path is carried, not skipped
- [ ] 3.3 `changes()` reports a submodule by the commit that the gitlink in the Igor's index
      names after 3.1's staging, not as a deletion. `changes()` never enters the submodule's
      directory, which the Igor's clone leaves empty
      ([#127](https://github.com/adamstallard/igor/issues/127))
- [ ] 3.4 `changes()` reports a file whose bytes are not valid UTF-8 with the bytes of the blob
      3.6 describes, never decoded as text
      ([#67](https://github.com/adamstallard/igor/issues/67))
- [ ] 3.5 A nested repository, as *A run's changed paths are those git status reports* defines
      it, is never staged. Nor is a submodule that the index holds unmerged because a merge
      left it in conflict, where its directory is in the working tree; where the directory is
      gone, the path is a removal the worker made, and is published as one. `changes()` reports
      each path never staged with its kind, `nested repository` or `unmerged submodule`. A run
      that holds its claim publishes nothing and hands the item off, and its handoff names the
      path and the kind. A run that lost its claim leaves a message on the item that names the
      path and the kind. Where the path is an unmerged submodule, that run publishes nothing:
      check this before the call to `codeHost.resolve`, which comes before the lost-claim
      return. Where the path is a nested repository, the run publishes the rest of its work
      with neither a gitlink nor any file under the path, or nothing where nested repositories
      are all it changed. The loop's lost-claim branch posts a message only where there is an
      artifact to link, so make it post one too where a run that lost its claim publishes
      nothing. The recorded outcome names the path and the kind, whether the run held its claim
      or lost it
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
- [ ] 6.3 A submodule the base bumped, carried through a resolution with no removal published
- [ ] 6.4 A run with a submodule that a merge left unmerged: holding its claim, it publishes
      nothing, hands off naming the path and the kind `unmerged submodule`, and its recorded
      outcome holds no deletion of the submodule; having lost its claim, it calls neither
      `codeHost.resolve` nor `codeHost.produce`, its message on the item and its recorded
      outcome each name the path and the kind, and the outcome holds no deletion of the
      submodule
- [ ] 6.4a A submodule that a merge left unmerged and whose directory the worker deleted: its
      removal is published, with the claim held and with it lost
- [ ] 6.5 A binary carried byte-for-byte, with no replacement character in what is published
- [ ] 6.5a A changed file at mode `100755` carried at that mode, on a new artifact and on a
      resolution
- [ ] 6.6 A run that holds its claim and changed a nested repository publishes nothing, and its
      handoff and recorded outcome name the path and its kind. Where the nested repository has
      a commit checked out, the test also asserts that the Igor's index gains no gitlink for it
- [ ] 6.6a A worker runs `git init` in a directory that holds a tracked file and adds a file
      there: the artifact carries the added file, and nothing is reported as a nested
      repository
- [ ] 6.7 A run that lost its claim and changed a nested repository and a regular file
      publishes a draft that holds the regular file. The draft holds no gitlink for the nested
      repository and no file under it, and the message the run leaves on the item and its
      recorded outcome each name the path and the kind `nested repository`. Four cases, each a
      run of its own: a nested repository with no commit; one whose every file is as its commit
      holds it; one with an untracked file; and one with a file changed since its commit
- [ ] 6.7a A run that lost its claim and changed only a nested repository calls neither
      `codeHost.produce` nor `codeHost.resolve`, and the message it leaves on the item and its
      recorded outcome each name the path and the kind `nested repository`. A second test: a
      run that lost its claim, whose worker changed only a nested repository and whose merge of
      the base branch brought in a file, publishes that file
- [ ] 6.7b A nested repository whose name holds a backtick: nothing in the name renders as
      markup in the handoff or in a lost claim's message
- [ ] 6.7c A file with attribute `working-tree-encoding=UTF-16` and no byte order mark, which
      `git add` refuses: a run holding its claim publishes nothing and its handoff names the
      file; a run that lost its claim and also changed an ordinary file publishes that file,
      and its message names the refused one; and a run that lost its claim and changed only the
      refused file publishes nothing, and its message names the file. With `core.safecrlf` set
      to `true` in the clone's `.git/config`, a file with CRLF line endings under `* text` is
      staged and published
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
      LFS is not supported: staging runs no LFS filter, so a changed file is published as the
      working tree holds it, outside LFS

## 8. Boundaries

- [ ] 8.1 Build this change once [#120](https://github.com/adamstallard/igor/pull/120) has
      merged, on its code. #120 makes `changes()` report a path it cannot read as an
      unreadable entry: report the two kinds of 3.5 as that entry, and reuse #120's handoff
      and lost-claim message for them. On `main` a dangling link cannot
      be read, so #120 alone would refuse it, and this change carries it (6.2). #120's tests
      use a file without read permission, which this change leaves unreadable. Run them: each
      still passes
