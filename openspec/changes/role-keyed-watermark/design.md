## Context

The watermark is a `work-discovery` object: *Watermarks reduce reconsideration without governing
it*, *A first run does not face the whole backlog* and *Timestamps are compared as instants* all
live there, and `work-discovery` is also where the cross-stage statements about the state branch
already sit. The subject here is the mark itself — what it is keyed by, and therefore whose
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

### The mark is scoped to a role and a source, and the watermark requirement does not name its key

The mark means *how far this role has considered this source*. A role that has never run has
considered nothing, and a mark that says otherwise is answering a question nobody asked.

Why *Watermarks reduce reconsideration without governing it* does not name the key is the proposal's decision 7.

The cost is one mark per role and source in place of one per source, each mark one `lastSeen`
timestamp string. Why it is one mark per role and source, and not one per process of the role, is
the proposal's decision 3.

### It modifies the requirement it was in tension with

Why it modifies the requirement rather than adding one beside it is the proposal's decision 2.

A `## MODIFIED Requirements` block replaces the whole requirement when the change archives. So the
block for the watermark requirement carries the text #242 (`one-process-per-role`) gives it, with the
edits the proposal's decision 6 lists, and the block for `task-execution`'s *A watermark is looked up by its
source's redacted key* carries #217's text, with the role added to the key and
a scenario for a role whose name was redacted.

Other in-force texts speak of a source's mark: `work-triage`'s candidate that holds "its source's"
mark back (`openspec/specs/work-triage/spec.md:276` and `:304`), and `work-discovery`'s *A first run
does not face the whole backlog* ("a source with no watermark") and *A failing source does not cost
the others their cycle* ("its watermark"). None needs rewording: a cycle runs one role, so within it
a source has one mark, that role's. *A role's watermark is its own* adds that a role with no mark of
its own is on its first run even where another role has a mark for that source.

### The role is its name, and a rename is a cold start

*A role is a file whose name is its identity* already settles this; nothing new is asserted.

Why a mark is keyed by neither the seat nor the process's start is in `work-discovery`'s decision
record. Keying by the role's name alone works because #242 runs one serving process per role, so
no two serving processes of a role write its mark (the proposal's decision 3). `igor run` writes the mark
too, and #242's docs say not to point `igor run` at a served role; that is a convention, not
something the code prevents. What #104, the issue this change answers, needs is that one role's
mark never bounds another role's discovery.

A renamed role has no mark and begins again, bounded by the look-back window; why that is accepted
is in `work-discovery`'s decision record.

### Orphaned entries are left in place

`work-discovery`'s decision record says why a mark nothing resolves to is kept, with evidence from
what `planCycle` and `advance` do on `main`. It also says why no CLI command that reads every role
file and removes the orphaned marks is built either.

### How a cycle computes its marks is unchanged, and how it saves them changes

**Measured on `main`:** the watermark block (`src/loop.ts:1200-1222`) works out, for each
source, which items its mark must stay below, and passes the resulting marks to
`advance(current, marks)`. It maps `result.key` to a watermark and never reads what the key is made
of. Changing what `result.key` *is* therefore leaves that computation alone.

How it saves them must change. On `main`, the block reads `discovery.json`, and `writeState` then
fetches the file's
`sha` in a request of its own (`src/state.ts:129`) and writes the whole file against it. A mark
another role saves between the read and that request is written over with its older value, and the
write is accepted, since the `sha` is current. Sending the `sha` that came with the content instead
should make GitHub refuse that write (*Open Questions*, below). After a refusal, the cycle reads the file again,
applies its own change and writes again, as #242's *A state write refused because the branch moved is
retried* requires for a changed file as well as a moved branch.

Two neighbouring requirements keep their wording: #99's `structured-failure-record`, under which candidates carried to a
later cycle are kept beside the source's mark, under whatever key the mark has, and the in-force `work-triage` rule from #70, "holds its
source's mark back". Both stay true under role scoping, because a cycle runs exactly one role,
and reads that role's one mark per source.

### `docs/architecture.md` states the rule as it holds after the merge

§5.0.2 says each role keeps its own mark for a source, so one role's lane rejection leaves an
item fresh to another. The doc merges with this change and its implementation, so it carries no
interim workaround, such as scoping roles by query (*Roads not taken*, below).

## Roads not taken

Holding the mark below anything a lane rejected, scoping roles by query instead of by lane, and a
state file per role are in `work-discovery`'s decision record. Starting each role's mark from the old
shared entry, when an Igor first runs this change's code, is not done either: that entry has also moved past items the role never considered,
which is the fault this change fixes.

## Open Questions

- **Whether GitHub refuses every write that carries an old `sha`.** The save relies on it, and
  GitHub's documentation does not say it outright. #242's task 2.7 measures it, for the
  GitHub API that this save uses too. If two writes with one `sha` can both land, the save pushes a
  commit instead (task 3.4), which is safe because GitHub refuses a push that is not a fast-forward.
  #242 has the same fallback for its own record of which process serves a role.
