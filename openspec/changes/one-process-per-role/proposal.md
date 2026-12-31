# One process per role

Builds on: item-comments (adamstallard/igor#290)

The change `item-comments` merges first. It adds `updateState`, through which task 6.7 saves `discovery.json` and `reconcile.json`.

## Why

- A role works one item at a time, so its throughput is one worker's, however many seats it could spend (#169).
- Two processes of one role both claim with the role's label, cannot tell their claims apart, and work the same item; nothing stops a second process from being started.
- A process that starts after a crash recovers its predecessor's claims only by accident: an item that triage now skips, or one whose pull request is already open, stays labelled with nobody working it.

## What Changes

**One `igor serve` process serves a role, and runs up to the role's `workers` workers at once,**
each in a numbered worker slot, on its own item and its own seat. A cycle hands the items it
would claim to free slots without waiting for a worker to finish, and passes over items its
workers already hold. A stop on an item reaches the worker working it.

**A second process of the role refuses to start.** Each serving process keeps a serving record on
the state branch and rewrites it every 5 minutes. A starting process takes its role's lock, which
is kept beside its lore checkout, then watches the record for 30 minutes. It exits with status 78
if a write lands on it, and otherwise takes over. These timings are fixed in code, whatever each
process's poll interval. A restart from the same lore checkout, which finds its own lock free and
the record naming that lock, takes over at once. Every write of the record is conditional on the
whole state branch being as the process read it, so a write that arrives late cannot land after
another process's. A serving process that cannot rewrite its record for 20 minutes stops its
workers, so they have stopped before anyone else could take over. It stays up, logs in each cycle
why its workers are stopped, and takes over again once it can write, unless another process has
taken over.

**A process that takes over adopts or gives back every claim its predecessor left.** It puts each
such item through the checks an ordinary cycle makes. Where the item passes, the process posts a
fresh claim message and works it, or, where the Igor's pull request for the item is open, brings the
pull request up to date and gives the claim back. Where a check rules the item out, as when triage
skips it or a handoff on it is unanswered, the process gives the claim back with a comment saying
why. Where a check cannot be made, as when a read gets no answer, it keeps the claim and looks again
at the next cycle. A stop said while no process served the role is answered at adoption. The process
removes its role's working trees whose names carry its own lock directory's id, whatever their age.

**Replaces `concurrent-instances`.** This change replaces both #179's restated
`concurrent-instances` (closed unmerged; see #241) and the earlier version merged on `main`,
whose directory, `openspec/changes/concurrent-instances/`, this change deletes. Both versions of
`concurrent-instances` ran one role as several processes told apart by rank.

**Specs:**
- `role-process` (new): one process per role, the serving record, its fixed timings and the
  startup guard, the stand-down, adoption, worker slots, how workers are kept apart and ended (on
  any host, and on the process's own), seats per worker, stops, retried state writes, and the
  sweep of slot trees.
- `role-config`: adds *A role sets how many workers its process runs*; modifies *An Igor holds
  exactly one role*, which called processes of one role interchangeable; adds *A role whose worker
  user names would be too long is refused*.
- `graceful-handoff`: adds *A process that cannot keep its role posts no handoff*, an exception to
  *An Igor never goes silent on a claimed item*, so that a process that stops its workers says
  nothing on their items, and whichever process takes over the role next adopts the claims.
- `work-discovery`: modifies *The cycle repeats without supervision*, so that shutdown now
  finishes every item in hand, not one, and *Watermarks reduce reconsideration without
  governing it*, which keeps the mark below an item left for want of a slot or seat.
- `work-claiming`: modifies *Two runs in a row that the surface failed stop a cycle*, which now
  counts runs in the order they end, and moves its rule on what a surface answers into *A write
  says what the surface recorded*, which it adds.
- `task-execution`: adds *A graceful wind-down leaves every running worker running* and modifies
  *The abandoned-tree threshold derives from the worker's longest possible life*, which now covers
  only trees no worker slot names.
- `work-triage`: modifies *An item held by another party is never a candidate*, whose scenario
  for an item the Igor holds now excludes items its own workers hold.

No entry in a capability's `decisions.md` record is added, changed or removed.

## Capabilities

### New Capabilities

- `role-process`: one serving process per role, which runs the role's workers concurrently,
  refuses to start beside a live process of its role, and adopts its predecessor's claims.

### Modified Capabilities

- `role-config`: a role sets `workers`; processes of one role are no longer interchangeable; a
  role whose worker user names would pass 32 characters is refused.
- `graceful-handoff`: a stand-down leaves its claims to the process taking over.
- `work-discovery`: shutdown finishes every item in hand; the watermark stays below an item left
  for want of a slot or seat.
- `work-claiming`: surface failures are counted for workers that run at once.
- `task-execution`: winding down leaves every worker running; the age-based tree sweep covers
  only trees no worker slot names.
- `work-triage`: an item the Igor's own workers hold is not a candidate.

## Impact

- `src/serve.ts`, `src/loop.ts`, `src/budget.ts`, `src/sweep.ts`, `src/worktree.ts`,
  `src/state.ts`, `src/role.ts` and `src/cli.ts`; a new module for the serving record and lock.
- `docs/architecture.md` and `docs/deployment.md`, where they say a role may run as several
  interchangeable processes.
- A TLA+ model of the startup guard and adoption, run by a new CI workflow.
- Open pull requests that cite #179 need their citations moved here; #241 lists them.
