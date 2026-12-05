## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` names a cure key for a spec-check script that could not run, and has the
loop write an execution-log entry under it, except under `igor run`, and post no handoff. Each such entry SHALL count as
one occurrence of that cure key, exactly as one handoff with that cure key counts. The key's
scope SHALL be the role's instance, as this capability defines one: the condition stops new
items for the role's processes on the host where the script could not run, and on no other
host.

#### Scenario: A missing spec-check becomes a condition with no handoff posted

- **WHEN** spec-check's script could not run on as many cycles as handoffs with one cure key
  open a condition, and no handoff was posted for it
- **THEN** the condition for that key opens, and the role's processes on the host that lacks
  the script take no new item
- **AND** the stop names as its cure installing spec-check and an `openspec` no older than
  the script needs

#### Scenario: A loop under `igor run` counts nothing when the script is missing

- **WHEN** a loop that a person started with `igor run`, whose runs name no instance, cannot
  run spec-check's script
- **THEN** that loop writes no entry under the key, and each later cycle of it tries the read
  again

### Requirement: A cycle on which the script runs ends the spec-check key's count

While no condition is open under the spec-check cure key, a cycle on which an instance calls spec-check's script, for whatever purpose, and the script
runs SHALL end that instance's count under the key. No worker's clean run SHALL end it, and that cycle SHALL end no other key's count. An open
condition under the key SHALL clear only as *A condition clears by not recurring, and a probe
is what observes that* has any condition clear.

#### Scenario: A cycle on which the script runs ends the count

- **WHEN** the script could not run on one cycle of an instance, the instance calls it on a
  later cycle and it runs, and on a cycle after that it cannot run again
- **THEN** the count under the spec-check key starts again at one with that last failure, so
  the two failures open no condition
- **AND** a cycle on which the instance does not call the script leaves the count as it was

### Requirement: While a condition stops the role, a resume is tried only as its probe

While an open stuck condition stops a role, or the role's instance, from taking items, each
resume `two-phase-workflow` gives that role's own artifacts, for a read, a revision, phase
two or the finishing of a run, SHALL count as taking an item. A stopped role or instance therefore makes such a
resume only as its probe, the one item that *A condition clears by not recurring, and a probe
is what observes that* lets it take, and that requirement's rules for a probe's item hold
for the resumed item.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** the spec-check condition is open and three artifacts wait for their reads
- **THEN** each cycle that takes a probe resumes one of the three, and no cycle resumes a
  second beside its probe while the condition is open

#### Scenario: A probe whose script still cannot run has met the condition

- **WHEN** the spec-check condition is open, a cycle resumes a waiting read as its probe, and
  the script still cannot run
- **THEN** the execution-log entry under the cure key names that probe's run, so the probe
  counts as a recurrence of the fault, and the condition stays open

### Requirement: A draft-only role on a repository without drafts is a condition on that pair

A handoff recorded under the cure key `role:<role>:drafts@<repository>` (`two-phase-workflow`)
SHALL count as one occurrence of that key. The stuck condition those occurrences open SHALL
stop the role from taking new items from that repository, and from no other: the fault lies
in that pair alone. The condition's report SHALL name two cures, either of which is enough:
adding `pr` to the role's `allow`, or enabling draft pull requests on the repository.

#### Scenario: The role stops for the one repository

- **WHEN** a two-phase role whose `allow` lists `draft-pr` and not `pr` has handed off, for
  want of drafts, on items of one repository, as many times as it takes handoffs with one
  cure key to open a condition
- **THEN** the role takes no new item from that repository, and goes on taking items from
  its other repositories
- **AND** the condition's report names adding `pr` to the role's `allow` and enabling drafts
  on the repository

#### Scenario: The probe is the next item from that repository

- **WHEN** that condition is open, and its cooldown has passed
- **THEN** the role takes one item from that repository as its probe
- **AND** the condition clears if that item's pull request opens, as a draft or ready, and
  stays open if the draft is refused again
