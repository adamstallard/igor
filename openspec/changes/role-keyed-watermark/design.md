## Context

The watermark is a `work-discovery` object: *Watermarks reduce reconsideration without governing
it*, *A first run does not face the whole backlog* and *Timestamps are compared as instants* all
live there, and `work-discovery` is also where the cross-stage statements about the state branch
already sit. The subject here is the mark itself — which role and source it belongs to, and therefore whose
consideration it records — so `work-discovery` is the capability. `role-config` was the near miss:
the role's name is the identifier, but *A role is a file whose name is its identity* is in force
and unchanged, so this change relies on it and adds no `role-config` delta. `work-triage` is the
other near miss and is wrong for the reason [#99](https://github.com/adamstallard/igor/pull/99)
gives about its own sibling requirement: the lane is what rejects the item, but the loss is the
mark moving past something nothing will bring back.

This change modifies two requirements that other open changes write: *Watermarks reduce
reconsideration without governing it*, which #242 modifies, and *A watermark is looked up by its
source's redacted key*, which #217 adds. It builds on both changes, so it starts from the text each
one leaves.

## Decisions

### The mark is scoped to a role and a source

The mark means *how far this role has considered this source*. A role that has never run has
considered nothing, and a mark that says otherwise is answering a question nobody asked.

The cost is one mark per role and source in place of one per source, each mark one `lastSeen`
timestamp string. Why it is one mark per role and source, and not one per process of the role, is
the proposal's decision 3.

### It modifies the requirement it was in tension with

Why it modifies the requirement rather than adding one beside it is the proposal's decision 2.

A `## MODIFIED Requirements` block replaces the whole requirement when the change archives. So the
block for the watermark requirement carries the text #242 (`one-process-per-role`) gives it, with the
edits the proposal's decision 6 lists, and the block for `task-execution`'s *A watermark is looked up by its
source's redacted key* carries #217's text, with the role's own file in place of
`discovery.json`.

Other in-force texts speak of a source's mark: `work-triage`'s candidate that holds "its source's"
mark back (`openspec/specs/work-triage/spec.md:276` and `:304`), and `work-discovery`'s *A first run
does not face the whole backlog* ("a source with no watermark") and *A failing source does not cost
the others their cycle* ("its watermark"). None needs rewording: a cycle runs one role, so within it
a source has one mark, that role's. *A role's watermark is its own* adds that a role with no mark of
its own is on its first run even where another role has a mark for that source.

### The role is its name, and a rename is a cold start

*A role is a file whose name is its identity* already settles this; nothing new is asserted.

Why a mark is identified by neither the seat nor the process's start is in `work-discovery`'s
decision record. The role's name and the source are enough because #242 runs one serving process per role, so
no two serving processes of a role write its mark (the proposal's decision 3). `igor run` writes the mark
too, and #242's docs say not to point `igor run` at a served role; that is a convention, not
something the code prevents. What #104, the issue this change answers, needs is that one role's
mark never bounds another role's discovery.

A renamed role has no mark and begins again, bounded by the look-back window; why that is accepted
is in `work-discovery`'s decision record.

### Marks nothing uses are left in place

A deleted or renamed role leaves its file, and a source removed from a role leaves its entry in that
file. `work-discovery`'s decision record says why neither is removed.

### Each role's marks are in its own file

**Measured on `main`:** the watermark block (`src/loop.ts:1200-1222`) works out, for each source,
which items its mark must stay below, reads `discovery.json` a second time, since the cycle
first read it at its start, folds the marks into it with `advance(current, marks)` and calls `writeState` with the whole file. `writeState` fetches the
file's `sha`, which GitHub checks a write against, in a request of its own just before it writes
(`src/state.ts:129`). Two faults follow when roles share the file:

- Another role can save its mark after this second read and before the `sha` is fetched. This save
  then puts back the older value it read for that mark, and GitHub accepts it, since the `sha` is
  current.
- `readState` returns nothing for any failed read, not only for a missing file, so a save whose read
  failed writes a file that holds only its own role's marks, and every other role's are gone.

With a file per role, neither can reach another role. The second can still drop the role's own marks
for sources the cycle did not poll, so a cycle whose read fails saves nothing (the proposal's
decision 8), a rule either layout needs. The two layouts compare like this:

| | One `discovery.json` | A file per role |
|---|---|---|
| Rule for a save | keep every other role's marks, and write only if the file is as it was read | write only its own role's file |
| When a refused write is retried | the file changed, or the branch moved | the branch moved |
| What would have to be proved about GitHub first | that it refuses the second of two writes with one `sha` | nothing |
| The key | names the role and the source | names the source |
| Two roles whose names differ only in text that credential redaction replaces | share one mark | each keep their own |
| A deleted or renamed role leaves | entries among the live roles' | one file, named for the role |
| Commits | one for each save that changes a mark | the same |

The last row matters to #242. Under it, each serving process keeps rewriting a small file, its
serving record, on the same branch, and any commit that lands during such a write makes it fail and
be tried again. Neither layout makes more commits than the other. Nor does a file per role reduce
the writes the branch refuses, since every write moves the same branch.

Two neighbouring requirements keep their wording: #99's `structured-failure-record`, under which candidates carried to a
later cycle are kept beside the source's mark, and the in-force `work-triage` rule from #70, "holds its
source's mark back". Both stay true under role scoping, because a cycle runs exactly one role,
and reads that role's one mark per source.

## Roads not taken

Holding the mark below anything a lane rejected, scoping roles by query instead of by lane, and a
single state file shared by all roles are in `work-discovery`'s decision record. Starting each role's mark from the old
shared entry, when an Igor first runs this change's code, is not done either: that entry has also moved past items the role never considered,
which is the fault this change fixes.
