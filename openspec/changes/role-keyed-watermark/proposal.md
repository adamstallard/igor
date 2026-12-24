Builds on: redact-state-branch (adamstallard/igor#217)
Builds on: one-process-per-role (adamstallard/igor#242)

## Decisions

1. **A watermark records how far one role has considered a source** (#104). It is identified by the
   role's name and the source, never by a process start and never by a seat (a Claude subscription the role's model calls
   are paid from).
2. **The per-source wording is modified, not narrowed by an added requirement**: the change
   modifies *Watermarks reduce reconsideration without governing it*, so the in-force
   "per-source watermark" wording is replaced. The requirements it adds, *A role's watermark is
   its own* and *Each role's watermarks are in a file of its own*, hold rules that would take
   the watermark requirement past the 500 characters OpenSpec allows one, and narrow nothing.
3. **One mark per role and source.** Under #242 (`one-process-per-role`) one serving process
   serves a role, so no two serving processes of a role write the same mark, and no mark per process is
   needed; a restarted process continues the role's mark.
   `igor run` is a dev tool that #242's design, decision 3, says not to point at a served role.
   Pointed at one anyway, it would write the role's mark beside the serving process, but the two
   would already claim the same items with nothing coordinating them, a larger harm that a rule
   for the mark would not prevent, so nothing here gives it one.
4. **Marks stored before this change are in `discovery.json`, which nothing reads any more**, so
   each role and source starts once with no mark, and considers only items within the look-back
   window.
5. **A stored mark that nothing in the current configuration uses is left in place**, such as the
   file a deleted or renamed role left behind.
6. **This change's copy of the watermark requirement is #242's, scoped to the role.** #242
   (`one-process-per-role`) archives before this change, so the copy is its text with these edits:
   - "per source" made "per role and source";
   - "a cycle that decided nothing" made "a cycle that could not act", since a preview does decide
     what it would claim; `work-triage` tells the same two kinds of cycle apart by whether "a cycle
     could have acted";
   - the reasons an item is left untaken separated by semicolons;
   - a scenario for an item the role's lane skipped.

   #173 (`pre-worker-breaker`) states its further reasons to keep the mark below an item in
   requirements of its own, so this copy carries none of its text. #173 and this change both create `openspec/specs/work-discovery/decisions.md`, and the one archived
   second keeps the other's entries.
7. **Each role's marks are in a file of its own, `discovery/<role>.json`**, so no save can hold,
   overwrite or erase another role's marks. One serving process serves a role (decision 3), so no
   two serving processes write one file. #242 names its serving record, `serving/<role>.json`, the same way.
   A save the state branch refuses, because another write moved the branch, is retried as
   #242's *A state write refused because the branch moved is retried* already says. The role's name
   stands in the path as written: #217's *File contents, names, chat posts and the process log are
   left as written* leaves file paths out of redaction. Since the path already says whose marks a
   file holds, the key of each mark names only its source.
   *Rejected:* a single `discovery.json` shared by all roles; the decision record says why.
8. **A cycle that fails to read its role's file saves no mark.** On `main` a failed read counts as a
   missing file, so the save that follows drops every mark the cycle does not itself set: those of a
   source whose poll failed, and those decision 5 keeps. The cost is that the next cycle considers
   the same items again.

`openspec/specs/work-discovery/decisions.md` gives why the mark is not held below anything a lane
rejected and why roles are not scoped by query instead of by lane.

## Why

Two roles that differ only by `lane` share one watermark, so whichever runs first advances the
mark over items the other would have taken ([#104](https://github.com/adamstallard/igor/issues/104)).

`sourceKey` is `${tracker}:${repo}:${sha256(query).slice(0,8)}` (`src/discovery.ts:32`) — no role,
no seat, no Igor identity. State is one `discovery.json` per destination, and `advance` writes
`watermarks[result.key] = result.watermark` (`src/discovery.ts:179`), so every role in a
destination reads and writes the same map.

The lane is not in the key, and it is applied **after** discovery. `freshCandidates` bounds by the
mark, then `screen(role.lane, fresh, …)` filters (`src/loop.ts:981`), and the lane skip is
pushed at `src/loop.ts:989-990` with no `held` flag (the flag that keeps the mark below a skipped
item). That is correct for a single role, on the principle
that deciding not to act on an item is still having considered it. So:

1. Role A's cycle discovers an item.
2. A's lane rejects it — wrong label, wrong path, too old.
3. The mark advances past it, because A considered it.
4. Role B asks for candidates above the mark. The item is below it.
5. Nothing about the item changes, so nothing lifts it back. It is out of B's pool for good.

**The obvious configuration is the colliding one.** The natural way to split roles is the same
repository, the same query, a narrower lane — exactly the shape that shares a key. Splitting by
query is the shape that does not, and nothing says so.

**The same key loses the other direction too.** A second role added to a source an existing role
has been polling inherits that role's mark, so it sees nothing at all until the tracker next
touches an item — not a bounded cold start, but silence of unbounded length that looks like a
correctly configured role with no work.

**Not reachable today.** `igor-lore` has one role with sources (`generalist.yaml`); `org.yaml` is
the inherited defaults file and declares none. This becomes reachable the moment a second role
exists, which is also the moment nobody will be looking for it.

**Sixth instance of one class in the same watermark logic** — *a candidate is lost for good*. The
per-cycle cap holding no mark, a cooling-down item falling behind the mark (#17) and a tie
concession computed globally while marks move per source are closed; a triage call that ran and
failed is [#99](https://github.com/adamstallard/igor/pull/99); a call never made is
[#70](https://github.com/adamstallard/igor/pull/70). Each of the first three was found only after
the previous was closed. What makes this one different is that the others were defects in code:
this is a gap in **what the key represents**, which is why it is a requirement rather than a fix.

## What Changes

**A watermark belongs to a role and a source, so an item one role's lane rejected is still fresh to
another role polling the same source.** The change:

- modifies `work-discovery`'s *Watermarks reduce reconsideration without governing it*, which now
  keeps a watermark per role and source;
- modifies `task-execution`'s *A watermark is looked up by its source's redacted key*, which #217
  adds, replacing `discovery.json` in it with the role's own file;
- adds *A role's watermark is its own*, which says what identifies a mark and what a role with none
  does;
- adds *Each role's watermarks are in a file of its own*, which says where a role's marks are kept,
  that a mark nothing uses is left there, and that a cycle whose read of the file fails saves none.

It settles four things the implementation must not be left to decide:

- **What identifies the role:** its name, which `role-config`'s *A role is a file whose name is
  its identity* already establishes, so a renamed role begins again.
- **A stored mark that nothing configured uses is left in place** (decision 5).
- **Two roles that save at once both keep their marks**, since each writes its own file
  (decision 7).
- **A cycle that fails to read its role's file saves no mark** (decision 8).

Each one's reason is in `openspec/specs/work-discovery/decisions.md`.

### Explicitly out of scope

- **The query hash.** `sourceKey` hashes the raw query string, so reordering `is:issue label:bug`
  to `label:bug is:issue` produces a different key and a silent cold start. It is the same
  brittleness and a **different fault**: the key changing when nothing about the source did, which
  costs one first run, bounded by the look-back window. The fault this change fixes is a
  key colliding across roles, which loses items permanently for a role that never considered them.
  Why a query normalizer is not built, and why a renamed role's cold start is accepted, is in
  `work-discovery`'s decision record. It is a decision not to act, not deferred work, so no issue
  is filed for it.

## Capabilities

### Modified Capabilities

- `work-discovery` (one modified and two added requirements): a watermark is scoped to the role
  whose consideration it records as well as to the source it bounds; a role with no mark of its own
  for a source is on its first run there, bounded by the look-back window; each role's marks
  are in a file of its own; and a mark nothing now uses is left in place rather than pruned.
- `task-execution` (one modified requirement): a watermark's redacted key is looked up in its
  role's own file.

## Impact

- A second role stops being a trap. The configuration that reads as obvious — same repository,
  same query, narrower lane — becomes the one that works, and *scope roles by query* stops being
  the only safe shape.
- Each role's marks are in `discovery/<role>.json`. `discovery.json` is neither read nor written.
- `loadDiscoveryState` and `saveDiscoveryState` take the role's name, and a failed load is told
  apart from a missing file. `sourceKey`, `advance` and the marks the watermark block at
  `src/loop.ts:1200-1222` works out stay as on `main`.
- `docs/architecture.md` §5.0.2 states the rule and `docs/deployment.md` names the files. Both
  docs merge together with the code that makes them true.
- The implementation lands on this branch once the spec is approved, and is then reviewed
  before the branch merges. It covers loading
  and saving a role's marks, and their tests (`tasks.md` sections 3 and 4).
