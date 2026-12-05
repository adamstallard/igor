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

While no condition is open under the spec-check cure key, a cycle on which an instance calls
spec-check's script and it runs SHALL end that instance's count under the key. No other
event SHALL end that count: *A failed worker spawn is a condition on its instance* has a
clean run end an instance's count, and that does not reach this key. Likewise the script's running SHALL end no other key's count. An open condition under the key
SHALL clear only through its probe.

#### Scenario: A cycle on which the script runs ends the count

- **WHEN** the script could not run on one cycle of an instance, the instance calls it on a
  later cycle and it runs, and on a cycle after that it cannot run again
- **THEN** the count under the spec-check key starts again at one with that last failure, so
  the two failures open no condition
- **AND** a cycle on which the instance does not call the script leaves the count as it was

### Requirement: While a condition stops the role, a resume is tried only as its probe

While an open stuck condition stops a role, or the role's instance, from taking items, a
resume that `two-phase-workflow` gives one of that role's artifacts for a read, a revision or
phase two SHALL count as taking an item, so the loop makes one only as the condition's probe.
A resume that finishes a run cut short SHALL NOT be held back and SHALL NOT be a probe. *A
draft-only role on a repository without drafts is a condition on the role* holds back no
resume at all.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** the spec-check condition is open and three artifacts wait for their reads
- **THEN** each cycle that takes a probe resumes one of the three, and no cycle resumes a
  second beside its probe while the condition is open

#### Scenario: A probe whose script still cannot run has met the condition

- **WHEN** the spec-check condition is open, a cycle resumes a waiting read as its probe, and
  the script still cannot run
- **THEN** the execution-log entry under the cure key names that probe's run, so the probe
  counts as a recurrence of the fault, and the condition stays open

#### Scenario: A run is finished while its role is stopped

- **WHEN** a condition on the role's seats stops the role, and `two-phase-workflow` has a
  later cycle finish a run of the role that was cut short
- **THEN** a cycle finishes that run, and the condition neither clears nor counts a
  recurrence for it
- **AND** where the finish reaches phase two's archive step, the budget gate decides that
  step as it does on any cycle

### Requirement: A draft-only role on a repository without drafts is a condition on the role

A handoff recorded under the cure key `role:<role>:drafts` SHALL count as one occurrence of
that key, whichever repository refused the draft. The condition those occurrences open SHALL
hold back no resume of an artifact already open. Its probe SHALL be a first run, and it SHALL
clear only where that run's pull request opens. Its report SHALL name each such repository
and two cures: adding `pr` to the role's `allow`, or enabling drafts on the repository.

#### Scenario: The role stops after repeated refusals

- **WHEN** a two-phase role whose `allow` lists `draft-pr` and not `pr` has handed off, for
  want of drafts, as many times as it takes handoffs with one cure key to open a condition
- **THEN** the role takes no new item
- **AND** the condition's report names the repository, adding `pr` to the role's `allow`, and
  enabling drafts on the repository

#### Scenario: The probe is a first run whose pull request opens

- **WHEN** that condition is open, and its cooldown has passed
- **THEN** the role takes one new item as its probe
- **AND** the condition clears if that item's pull request opens, as a draft or ready, and
  stays open if the draft is refused again

#### Scenario: A probe that opens no pull request settles nothing

- **WHEN** the probe's run ends with nothing to publish
- **THEN** that run counts neither as a recurrence nor as a clearing: the condition stays
  open, and after the usual cooldown the next new item is the probe

#### Scenario: Open pull requests are still resumed

- **WHEN** that condition is open, and a reviewer requests changes on a pull request the role
  opened in another repository, which offers drafts
- **THEN** the revision runs as usual, and is not the condition's probe
