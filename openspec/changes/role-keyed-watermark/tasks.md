## 1. Spec and docs

- [x] 1.1 `docs/architecture.md` §5.0.2 and `docs/deployment.md` name `discovery/<role>.json`, and say
      what it holds and what losing it costs
- [x] 1.2 A TLA+ model of two processes that save one role's file, in
      `openspec/specs/work-discovery/model/`, which `.github/workflows/tla-role-file.yml` checks in CI
- [ ] 1.3 Before archiving, compare the three `MODIFIED` blocks (two in `work-discovery`, one in `task-execution`) with the requirements in force, and bring
      in any change those had after they were copied here. `one-process-per-role` (#242) also replaces
      *Watermarks reduce reconsideration without governing it*, so whichever change is archived second
      adds the other's edits to its own block. In `openspec/specs/task-execution/decisions.md`, have the
      Rationale for *A watermark is looked up by its source's redacted key* name `discovery/<role>.json`

## 2. Code

- [x] 2.1 In `src/discovery.ts`, `loadDiscoveryState` and `updateDiscoveryState` take the role's name
      and use `discovery/<role>.json` in place of `discovery.json`, with the name percent-encoded in the
      request's path. `planCycle` in `src/loop.ts` passes `role.name`
- [x] 2.2 Keep two things as they are. One is `sourceKey`: the role is in the file's name, so the key needs to
      name only the source. The other is the way `updateDiscoveryState` saves. That function already reads the file again, throws if that read fails, and starts over, up to
      five tries, if another process wrote the file in between. Change one thing in `settle`,
      `settleSource` and `planCycle`: the file holds the ids of carried items redacted (#217), so redact
      an item's id, as the tracker gives it, before comparing it with one from the file
- [x] 2.3 Where `planCycle`'s first read of the file fails, other than with a 404, the cycle records the
      failure and its `save` writes nothing. The cycle still offers, claims and works items as a
      first run does
- [x] 2.4 Add no code that reads, copies or deletes the shared `discovery.json`. Each role then starts
      each source once with no watermark, and no candidate is carried over. An item that was still
      waiting, carried or above the old watermark, is offered again if it was updated in the last 7
      days, which is how far a first run looks back; an older one waits until it changes. A person may
      delete the old file
- [x] 2.5 Rewrite the comments that say one file holds every role's watermarks: above
      `updateDiscoveryState` in `src/discovery.ts`, and above its call in `src/loop.ts`. Two more comments in
      `src/discovery.ts`, above `settle` and above `missed` in `settleSource`, explain how a save can
      find more in the file than the cycle's first read did. They give a failed first read as a cause,
      and such a cycle no longer saves. Have them give the cause that remains: the first read
      found no file, or one that was not valid JSON, and another process wrote the file before the save. In
      neither case did the read fail. In the README
      text that `src/state.ts` writes to a new state branch, say that deleting the branch also costs
      items still waiting to be triaged or worked, not only those whose triage call failed

## 3. Tests

Each test names its scenario with `@scenario`, as `AGENTS.md` requires.

- [x] 3.1 Two roles that differ only by lane poll one source: the narrow role's watermark moves beyond an item
      that its lane rejects, and the other role's cycle still offers it to triage though nothing
      updated it
- [x] 3.2 A role added to a source that another role polls, and a renamed role, each start with a first
      run, and leave the other roles' files as they were. An item that the renamed role had left untriaged, last
      updated more than 7 days ago, is not offered
- [x] 3.3 Two roles' cycles each read their own role's file before either saves, and each file ends with its own role's watermarks
      and carried candidates
- [x] 3.4 Point the tests that use `discovery.json` at the role's file. In
      `test/carried-candidates.test.ts` and `test/carried-interleaving.test.ts`, tag the tests that
      already check a scenario of *A save applies only its own cycle's changes*, *A save that
      another write overtakes starts over* or *A cycle that fails to read its file saves nothing*, and add a test for each scenario that has none. Some
      tests expect a save from a cycle whose first read failed: change those about the
      failed read to expect none, and start the rest with no file
- [x] 3.5 Where credential redaction changes a source's repository name, the role's next cycle still
      finds that source's watermark. Where it changes a carried item's id, the next cycle still offers
      the item to triage. If the item's id were compared as the tracker gives it, it would differ from the redacted one in
      the file, and the cycle would stop carrying the item, as it does with one that its
      source's query no longer returns
