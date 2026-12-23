## 1. The requirement

- [x] 1.1 Four added `task-execution` requirements: the refusal for a path execution cannot read,
      the rule for a run that lost its claim, the form the path is named in, and the record of the path
      among what the run changed
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds the evidence for *A path execution
      cannot read is never silently omitted*, as its Rationale entry

## 2. No unreadable path is skipped

- [ ] 2.1 In `src/worktree.ts`, `changes()` keeps an entry for an added or modified path whose
      read throws, marked as unreadable, rather than the bare `continue`
- [ ] 2.2 The publishing step in `src/execute.ts` refuses when any entry is unreadable, hands the
      item off, and names each such path in a form markup in it cannot alter; where the claim was
      lost, it does what a loss requires and the loss message names the path
- [ ] 2.3 The unmerged branch of the catch around `readFile` in `changes()` emits a deletion only
      for a path gone from disk, which is how the worker removes it; an unmerged path the worker
      resolved and left present but unreadable gets the unreadable entry of 2.1.
      [#125](https://github.com/adamstallard/igor/pull/125)'s task 5.2 rewrites the same branch,
      so whichever of the two tasks is built second builds on the other's code. Under #125,
      `changes()` returns no entry for an unmerged path the worker did not touch
- [ ] 2.4 Nothing depends on pairing: a rename's `D` and `A` records are handled as two paths, and
      the refusal leaves nothing published whatever order they arrive in
- [ ] 2.5 A run killed for a limit records the unreadable path among what changed, since
      `changes()` keeps its entry (2.1) rather than skipping it or throwing
- [ ] 2.6 `changes()` still checks every candidate removal against HEAD, in both places it does
      now: where it emits a deletion for a path git reports as deleted, and in the unmerged branch
      of the catch. The unreadable entry of 2.1 does not replace that check: the check tells
      whether HEAD holds the path, and the entry tells whether the path could be read. The
      existing tests of the check stay green

## 3. Tests

- [ ] 3.1 A rename whose destination is a file without read permission: observed publishing a lone
      deletion on the unfixed code, then refusing after. A dangling symlink is not used, since
      [#137](https://github.com/adamstallard/igor/pull/137) and
      [#175](https://github.com/adamstallard/igor/pull/175) each make it readable. A process running as root
      can read a file without read permission, so where the suite runs as root, each test that
      relies on a file without read permission says in its output that it did not run, and why
- [ ] 3.2 An addition that cannot be read refuses, with the path named
- [ ] 3.3 The refusal names the unreadable path in both cases. Where the path holds a backtick,
      nothing in it renders as markup, in the handoff or in the message a lost claim leaves
- [ ] 3.4 A change whose every path reads is unchanged: the existing tests stay green
- [ ] 3.5 A mutation check: restore the bare `continue` and confirm 3.1 goes red
- [ ] 3.6 A worker deleting an unmerged `DU` path still publishes, with no removal of it, as
      *A removal the worker did ask for is not published where the base lacks the path* requires;
      a `UU` path resolved and left unreadable refuses, with no removal of it
- [ ] 3.7 A run killed for a limit after writing an unreadable file, and a run refused for one,
      each record that file among what changed
- [ ] 3.8 A run that lost its claim and wrote an unreadable file publishes the loss draft, and its
      message names the file
- [ ] 3.9 A run stopped after writing an unreadable file posts no handoff, and a run killed for a
      limit after writing one posts the handoff that *A killed worker's failure names the limit it
      breached* requires and no other
