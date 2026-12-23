## 1. The requirements

- [x] 1.1 The delta spec adds four `task-execution` requirements: *An artifact carries a
      changed path as the tree holds it*, *A path the Igor must not stage is never published*,
      *A path the Igor must not stage stops a run holding its claim* and *A path the Igor must
      not stage is named with its kind*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each of the
      first three. An entry must link a failure, a measurement or an outside fact, and the
      last requirement has none to link, so it gets no entry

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
      a nested repository with no gitlink and a submodule that a merge left unmerged (3.5).
      Before staging, it writes `* -filter` to the clone's `info/attributes`, so that no
      filter driver runs. It reads each entry's mode, and a regular file's blob, back from
      that index. The index read must be byte-exact on names, and must not pair a removal
      with an addition as a rename. The status read in `changes()` already meets both, through
      its `-z` and `--no-renames` flags
- [ ] 3.2 `changes()` reports a symbolic link by its target, read with `readlink` rather than by
      following it — a link to a missing path is carried, not skipped
- [ ] 3.3 `changes()` reports a submodule by the commit that the gitlink in the Igor's index
      names after 3.1's staging, not as a deletion. `changes()` never enters the submodule's
      directory, which the Igor's clone leaves empty
      ([#127](https://github.com/adamstallard/igor/issues/127))
- [ ] 3.4 `changes()` reports a file whose bytes are not valid UTF-8 as those bytes
      ([#67](https://github.com/adamstallard/igor/issues/67))
- [ ] 3.5 A nested repository with no gitlink, and a submodule that the index holds unmerged
      because a merge left it in conflict, are never staged, and `changes()` reports each
      with its kind, `nested repository` or `unmerged submodule`. A run that holds its claim
      publishes nothing and hands the item off, and its handoff names the path and the kind.
      A run that lost its claim publishes its draft without the path, and the message it
      leaves on the item names the path and the kind. For an unmerged submodule the run
      publishes neither a gitlink nor a deletion for the path, so the draft keeps whatever
      the tree it is laid over holds there; for a nested repository, the draft holds neither
      a gitlink nor any file under the path.
      The recorded outcome of either run names the path and the kind too
- [ ] 3.6 `changes()` reports a regular file as the blob that 3.1's `git add` stores for it.
      Where a built-in conversion applies (the `core.autocrlf` setting, or an `eol=`, `text`
      or `ident` attribute), the artifact then holds the bytes git stores, not the checkout's

## 4. The publish

- [ ] 4.1 First, measure the three requests the Igor may send after the tree request when it
      publishes: one that creates a commit on the tree, one that creates a branch at that
      commit, and one that moves a branch to it. Send all three for a tree holding an entry at
      mode `120000`, and for a tree holding an entry at mode `160000` that names a commit the
      repository does not hold. Create every branch the measurement uses, the moved one
      included, and delete them afterwards. Record the result as an Evidence line of *An
      artifact carries a changed path as the tree holds it* in
      `openspec/specs/task-execution/decisions.md`. If GitHub refuses a request for either
      kind of entry, add the fallback that `design.md`'s question names to this change's
      `specs/task-execution/spec.md`, as a requirement, and have 4.2 and 4.3 send no entry of
      the refused kind. Whatever the result, delete `design.md` once it is recorded: the file
      holds only that question
- [ ] 4.2 `CodeHost.resolve` and the tree requests send the mode the entry has rather than
      `100644` for everything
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
- [ ] 6.2 A dangling symbolic link carried rather than skipped — the reachable cause of
      [#115](https://github.com/adamstallard/igor/issues/115)
- [ ] 6.3 A submodule the base bumped, carried through a resolution with no removal published
- [ ] 6.4 A run with a submodule that a merge left unmerged: holding its claim, it publishes
      nothing, hands off naming the path and the kind `unmerged submodule`, and its recorded
      outcome holds no deletion of the submodule; having lost its claim, it publishes no
      entry and no removal for the submodule, so the draft keeps whatever the tree it is laid
      over holds at that path
- [ ] 6.5 A binary carried byte-for-byte, with no replacement character in what is published
- [ ] 6.6 A run that holds its claim and changed a nested repository with no gitlink publishes
      nothing, and its handoff and recorded outcome name the path and its kind. Where the
      nested repository has a commit checked out, the test also asserts that the Igor's index
      gains no gitlink for it
- [ ] 6.7 A run that lost its claim and changed a nested repository with no gitlink publishes
      a draft that holds no gitlink for the path and no file under it, and the message it
      leaves on the item names the path and the kind `nested repository`. Four cases, each a
      run of its own: a nested repository with no commit; one whose every file is as its
      commit holds it; one with an untracked file; and one with a file changed since its commit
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
      clone defines: the driver's program does not run, and the artifact carries the blob
      staging stores without it
- [ ] 6.12 Each of 6.1–6.7 and 6.9–6.11 observed red before its fix, and mutation-checked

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
