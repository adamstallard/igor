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

### Requirement: A spec-check entry carries an identifier

Each execution-log entry that *A spec-check script that cannot run is an occurrence without a
handoff* counts as an occurrence SHALL carry an identifier unique to it, as *An occurrence row
carries an identifier, and a cooldown has one occurrence row* has a run row carry, so that the
probe rows of a cooldown it starts can name it.

#### Scenario: The entry that opens the condition is named by the next probe row

- **WHEN** a spec-check entry brings the count to the threshold, and, once a cooldown has
  passed, an Igor bids to probe
- **THEN** that Igor's probe row names that entry's identifier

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
- **THEN** a cycle finishes that run, and where every step of the finish succeeds the
  condition neither clears nor counts a recurrence for it
- **AND** where the finish reaches phase two's archive step, the budget gate decides that
  step as it does on any cycle

### Requirement: A finish leaves out what an open condition says is broken

While a condition on the role's instance says that a worker cannot be spawned or spec-check's
script cannot run, a resume that finishes a run SHALL skip phase two's archive step, which
needs both, and request review with the change unarchived. As the one exception to "SHALL NOT
be held back", the loop SHALL try no finish while the condition on the Igor's App credential
is open. A finish SHALL write no execution-log entry that ends a condition's count; a failed
step of it counts as any does.

#### Scenario: A finish under an instance's condition does not archive

- **WHEN** the condition for a worker that cannot be spawned, or for a spec-check script that
  cannot run, is open on the role's instance, and a phase-two run of the role was cut short
  before its archive step
- **THEN** the later cycle starts no archive step, finishes the rest, and requests review with
  the change unarchived

#### Scenario: A finish is not tried while the App is refused

- **WHEN** the condition on the Igor's App credential is open
- **THEN** no cycle tries to finish a run, and the record that `two-phase-workflow` has the
  run write at its push stays open until the condition clears

### Requirement: The first refused draft opens the drafts condition

A handoff recorded under the cure key `role:<role>:drafts` while that key has no open
condition SHALL open one, whatever the count or the configured threshold: an exception to *A
condition that recurs stops the affected scope from taking new work* and *No recurrence count
or cooldown is fixed here*. The reason: the code host refuses every draft until a person
acts, and each refusal comes only after a worker's whole run. The role then takes no new item
in any repository.

#### Scenario: The role stops at the first refusal

- **WHEN** a two-phase role whose `allow` lists `draft-pr` and not `pr` hands off for want of
  drafts, and no condition is open under that key
- **THEN** the condition opens
- **AND** because the key names the role, and a role's key stops the role, the role takes no
  new item anywhere, also in repositories that offer drafts
- **AND** where the stopped role says what would cure it, it names the repository and two
  cures, either of which is enough: adding `pr` to the role's `allow`, or enabling drafts on
  the repository

#### Scenario: A refusal after the condition cleared opens it again

- **WHEN** the condition has cleared, and a later run of the role is refused a draft
- **THEN** that one handoff opens the condition again

#### Scenario: The issue that met the refusal is run again only as the probe

- **WHEN** the handoff is posted on an issue, and `work-triage`'s *An item handed back is not
  re-worked until something answers* leaves that issue a candidate, as it does for a cause
  that is a fact about the Igor
- **THEN** no run starts on that issue while the condition is open, unless it is the
  condition's probe
- **AND** while the condition is open the role starts no first run on any issue but the
  condition's probe, so no other issue costs a worker's run to be refused a draft

### Requirement: A draft-only role on a repository without drafts is a condition on the role

The condition that the cure key `role:<role>:drafts` opens SHALL hold back no resume of an
artifact already open and no build that follows a merged specification. Where the stopped
role says what would cure it, it SHALL name every repository recorded with a handoff under
the key since the condition opened, and two cures: adding `pr` to the role's `allow`, or
enabling drafts. One condition covers every repository: a refusal in another repository opens
no second condition and clears nothing.

#### Scenario: A second repository's refusal is named too

- **WHEN** the condition's probe is refused a draft in another repository than the first
- **THEN** the condition stays open as for any refused probe, and the stopped role names both
  repositories

#### Scenario: Open pull requests are still resumed

- **WHEN** that condition is open, and a reviewer requests changes on a pull request the role
  opened in a repository other than the one that refused the draft
- **THEN** the revision runs as usual, and is not the condition's probe

#### Scenario: A build after a merged specification is not held back

- **WHEN** that condition is open, and a specification of the role's was merged with its
  approval
- **THEN** the build starts as usual, and is not the condition's probe
- **AND** where its repository is one that refuses drafts, the build's pull request is
  refused like any other, which is a recurrence of the condition

### Requirement: The drafts condition holds back only a mention that would start a first run

Of mentions, the condition under `role:<role>:drafts` SHALL hold back only one on an item
whose next run would be its first run, as `two-phase-workflow`'s *An item's first run is one
with no artifact of the Igor's open or merged* decides, until the condition clears. It SHALL
take no mention as its probe, though `directed-interaction`'s *A mention waiting while its role
is paused is told so* would, and each mention it holds SHALL get that requirement's paused
reply.

#### Scenario: A mention is answered while the drafts condition is open

- **WHEN** that condition is open, and someone with write access mentions the Igor on a pull
  request the role opened
- **THEN** the mention is answered as usual, and is not the condition's probe

#### Scenario: A mention asking for work on a fresh issue waits

- **WHEN** that condition is open, and someone with write access mentions the Igor on an
  issue on which the Igor has opened no two-phase artifact that is open or merged
- **THEN** the mention is held back as a first run is, gets the paused reply, and is not the
  condition's probe

### Requirement: The drafts condition's probe is a new issue, from a refusing repository first

The probe of the condition under `role:<role>:drafts` SHALL be a run of the kind
"first run" on an issue, which may be the issue that met the refusal: the next it would take from a
repository recorded under the key or, with no candidate there, the next it would take from
any repository. The condition SHALL clear only where the probe's pull request opens. These
are exceptions to *A condition clears by not recurring, and a probe is what observes that*.

#### Scenario: The probe is a first run whose pull request opens

- **WHEN** that condition is open, its cooldown has passed, and the repository that refused
  the draft has an issue the role would take
- **THEN** the role takes that issue as its probe, ahead of any issue of another repository
- **AND** the condition clears if the issue's pull request opens, as a draft or ready, and
  stays open if the draft is refused again

#### Scenario: With no issue left in the refusing repository, the next issue is the probe

- **WHEN** the cooldown has passed and the role has no candidate in a repository recorded
  under the key
- **THEN** the next issue the role would take is the probe, and the condition clears if its
  pull request opens
- **AND** a later refusal in the first repository opens the condition again at once

### Requirement: A drafts probe that settles nothing is followed by a cooldown

Where the probe's run for `role:<role>:drafts` opens no pull request and has no draft
refused, the condition SHALL stay open, and the next probe SHALL wait a new cooldown, as an
exception to *A condition clears by not recurring, and a probe is what observes that* and to
*Which probe runs settle a condition*. That cooldown SHALL be as long as the one before this
probe and SHALL start at the row that ends this probe, its occurrence row under *A row that starts a
cooldown is its occurrence row*.

#### Scenario: A probe that opens no pull request settles nothing

- **WHEN** the probe's run opens no pull request and has no draft refused: it has nothing
  to publish, say, or its record's write failed after its last try
- **THEN** that run counts neither as a recurrence nor as a clearing: the condition stays
  open, and the next issue chosen as the requirement above chooses is the probe only after a
  cooldown of the same length, not at once: each probe costs a worker's whole run
