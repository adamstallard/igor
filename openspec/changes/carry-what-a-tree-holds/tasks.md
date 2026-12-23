## 1. The requirement

- [x] 1.1 Four added `task-execution` requirements: an artifact carries a changed path as the
      tree holds it, whatever kind of entry that is; a nested repository with no gitlink and an
      unmerged submodule count as paths execution cannot read; each is named with its kind; and
      a nested repository with working content stops a run that lost its claim
- [x] 1.2 Added rather than modifying what is in force, argued in `proposal.md`: the requirements
      already there turn on what execution *read*, and a path `readFile` throws on was never read
- [x] 1.3 Say why refusing alone is insufficient: #134's symptom is already a refusal, so a
      requirement forbidding misrepresentation would change nothing about it (`design.md`,
      *Carrying, not merely refusing*)
- [x] 1.4 `design.md` for the four choices with live alternatives: carrying versus refusing, what
      `content: string` becomes, where the mode comes from, and what the comparison does with a
      submodule

## 2. Choose the shape, against the consumers

- [ ] 2.1 Enumerate every consumer of `ChangedFile` — `carried()`, `undone()`, the publish path,
      the handoff rendering, the outcome record — and what each does with `content`
- [ ] 2.2 Choose among the three shapes in `design.md` on that evidence and record which and why.
      **A `string | Buffer` union is rejected already** (`design.md`): `.length` and `+` work on
      either, so a consumer that forgets to ask which it holds is wrong in silence
- [ ] 2.3 Confirm the chosen shape makes a consumer that ignores a kind fail to compile rather
      than fail at runtime

## 3. The read

- [ ] 3.1 `changes()` reports a symbolic link by its target, read with `readlink` rather than by
      following it — a link to a missing path is carried, not skipped
- [ ] 3.2 It reports a submodule by the commit its gitlink names in the index, not as a deletion.
      Measure first what the Igor's clone holds for a submodule, which it never checks out
      ([#127](https://github.com/adamstallard/igor/issues/127))
- [ ] 3.3 It reports a file whose bytes are not valid UTF-8 as those bytes
      ([#67](https://github.com/adamstallard/igor/issues/67))
- [ ] 3.4 The mode comes from the Igor's own index after staging, and that index read disagrees
      with the porcelain read about neither names nor rename folding (`design.md`)
- [ ] 3.5 A nested repository with no gitlink, and a submodule the index holds unmerged, are
      never staged. `changes()` reports each as the unreadable entry
      [#120](https://github.com/adamstallard/igor/pull/120) adds, with its kind, `nested
      repository` or `unmerged submodule`, and every place that names the path names the kind
- [ ] 3.6 Where the claim was lost, and a nested repository with no gitlink that the run
      changed holds working content, the run publishes nothing, not even a draft. Working
      content is a file its checked-out commit lacks or holds differently, or any file where it
      has no commit. Where the repository holds none, the run publishes its draft with no entry
      for the path
- [ ] 3.7 A regular file is reported as the blob `git add` into the Igor's own index stores, so a
      clean filter (`core.autocrlf`, an `eol=` or `text=auto` attribute, an `ident`) does not put
      the smudged checkout in the artifact. A regular file is staged only after whatever checks
      are in force on files the Igor reads from the worker's tree (`design.md`)

## 4. The publish

- [ ] 4.1 `CodeHost.resolve` and the tree requests send the mode the entry has rather than
      `100644` for everything
- [ ] 4.2 A submodule is sent as a commit id, not a blob
- [ ] 4.3 Confirm the tree API accepts each mode as sent, measured rather than assumed — the
      archived `artifacts-carry-removals` work records what it accepts for removals and is the
      precedent for how to find out

## 5. The comparison

- [ ] 5.1 `undone()` compares a submodule by commit id
- [ ] 5.2 Establish what the mode-only skip means for an entry with no content, since it has no
      analogue there. **This is the quiet one**: a gitlink comparison that always returns equal
      suppresses a real revert and no test that does not bump a submodule would notice
- [ ] 5.3 A base change to a symbolic link or a submodule is no longer flagged as undone
      ([#134](https://github.com/adamstallard/igor/issues/134))
- [ ] 5.4 Confirm `undone()` needs no change for a filtered path once the read is fixed: it
      compares what the resolution publishes against what the base holds, and with the read
      carrying what git stores those are the same basis. **It is wrong to "fix" the comparison
      here** — `guard-silent-reverts` states the requirement over what is published, and a
      comparison against the checkout would contradict its own requirement while leaving every
      other path in the same publish smudged

- [ ] 5.5 Settle with [#138](https://github.com/adamstallard/igor/pull/138) how a declaration of
      a reverted base submodule bump names the commit the base held, and whether this change
      modifies the in-force declaration requirement for it (`design.md`, *Open Questions*)

## 6. Tests

- [ ] 6.1 A symbolic link added, modified and deleted by a worker, each carried
- [ ] 6.2 A dangling symbolic link carried rather than skipped — the reachable cause of
      [#115](https://github.com/adamstallard/igor/issues/115)
- [ ] 6.3 A submodule the base bumped, carried through a resolution with no removal published
- [ ] 6.4 A run with a submodule left unmerged refuses to publish, naming the path and the kind
      `unmerged submodule`, and records no deletion
- [ ] 6.5 A binary carried byte-for-byte, with no replacement character in what is published
- [ ] 6.6 A run that changed a nested repository with no gitlink refuses to publish, naming the
      path and its kind. Where the nested repository has a commit checked out, the test also
      asserts that no gitlink for it is staged
- [ ] 6.7 A run that lost its claim and changed a nested repository with no gitlink publishes
      nothing where the repository holds working content, as 3.6 defines it. Where it holds
      none, the draft has no entry for the path, and the message names the path and the kind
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
- [ ] 6.11 A file stored through Git LFS's clean filter is carried as the pointer staging stores
- [ ] 6.12 Each of 6.1–6.7 and 6.9–6.11 observed red before its fix, and mutation-checked

## 7. Documentation

- [ ] 7.1 `docs/architecture.md` §6.7.3 rewritten rather than deleted: the gap is retired, and what
      it records about why reading as `utf8` produces a plausible wrong file is the clearest
      statement of that hazard in the repository
- [ ] 7.2 §8 item 12 removed from the same file's list of work agreed in principle, as done
- [ ] 7.3 §6.7.2a, which describes how the tree is read, says what the read now carries
- [ ] 7.4 The other places that say a binary is published corrupted say what is true once this is
      built: `docs/architecture.md` §6.7.2b's false negative, where the revert check misses a
      binary restored to the merge base because its corrupted read never hashes to the base's blob, README's *Point a role only at work that is text*, and `docs/deployment.md`'s
      warning that a role's work has to be text

## 8. Boundaries

- [ ] 8.1 [#125](https://github.com/adamstallard/igor/pull/125) closes #127 by a different route —
      not inferring a deletion from an unreadable path. Confirm the two compose: that guard is
      still wanted for paths that are genuinely unreadable, and should not be removed because this
      made submodules readable
- [ ] 8.2 [#120](https://github.com/adamstallard/igor/pull/120)'s requirement is phrased over *any*
      path the worker added or modified that cannot be read, so it holds with fewer cases reaching
      it. A dangling link is unreadable on `main`, so it would fall under #120, but this change carries
      it (6.2); #120's tests use a file without read permission instead, which stays unreadable. Confirm nothing here weakens it
- [ ] 8.3 Land after #120, whose refusal for a path execution cannot read refuses a nested
      repository
- [ ] 8.4 Decide, before building the read, which filters it runs before #175 is built
      (`design.md`, *Open Questions*)

## 9. At archive

- [ ] 9.1 Move the rejections and reasons in `design.md` that carry evidence into
      `openspec/specs/task-execution/decisions.md`. #175 also creates that record, so whichever
      archives second adds to it
