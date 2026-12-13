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

### Requirement: In a probe run, the spec-check entry is the run's row

Where the spec-check condition's probe run could not run spec-check's script at that key's step, as `two-phase-workflow` defines it, and did not void its probe row after that step's row failed,
the entry that *A spec-check script that cannot run is an occurrence without a handoff* counts
SHALL be that probe's run row, the row ending its probe row, carrying the cure key, so that *Which probe runs settle a
condition* reads the run as having met the fault again.

#### Scenario: A probe whose script still cannot run carries the key on its run row

- **WHEN** the spec-check condition is open, a cycle resumes a waiting read as its probe, and
  the script still cannot run
- **THEN** the probe's run row carries the cure key, and no separate entry is written

### Requirement: A cycle on which the script runs ends the spec-check key's count

While no condition is open under the spec-check cure key, a cycle on which an instance calls spec-check's script and the script runs SHALL end that instance's count under the key. No other event SHALL end it, not even the clean run that ends an instance's count under *A failed worker spawn is a condition on its instance*. Likewise the script's running SHALL end no other key's count.

#### Scenario: A cycle on which the script runs ends the count

- **WHEN** the script could not run on one cycle of an instance, the instance calls it on a
  later cycle and it runs, and on a cycle after that it cannot run again
- **THEN** the count under the spec-check key starts again at one with that last failure, so
  the two failures open no condition
- **AND** a cycle on which the instance does not call the script leaves the count as it was

### Requirement: An open spec-check condition clears only through its probe

An open condition under the spec-check cure key SHALL clear only through its probe: a run already under way SHALL NOT count as clearing it, though *A run already under way counts in the cooldown it lands in* would count it so.

#### Scenario: A run already under way does not clear the spec-check key

- **WHEN** a condition is open under the spec-check cure key, and a run begun before it opened
  calls the script and it runs
- **THEN** the condition stays open until its probe settles it

### Requirement: The spec-check condition takes no held mention as its probe

The condition under the spec-check cure key SHALL take no held mention as its probe, as an exception to `directed-interaction`'s *A held mention probes the condition that paused its role*: a held mention's run might make no consistency read, and so might never call spec-check's script.

#### Scenario: A held mention is not the spec-check condition's probe

- **WHEN** the spec-check condition is open on an instance, its probe is due, and a mention
  held because of it is the earliest posted
- **THEN** the mention is not taken as the probe, and stays held until the condition clears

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

#### Scenario: A run is finished while its role is stopped

- **WHEN** a condition on the role's seats stops the role, and `two-phase-workflow` has a
  later cycle finish a run of the role that was cut short
- **THEN** a cycle finishes that run, and where every step of the finish succeeds the
  condition neither clears nor counts a recurrence for it
- **AND** where the finish reaches phase two's archive step, the budget gate decides that
  step as it does on any cycle

#### Scenario: A held mention probes ahead of a waiting resume

- **WHEN** an unset seat token stops the role, a read waits for its resume, and a mention is
  held because the role is stopped
- **THEN** the held mention is the condition's next probe, ahead of that waiting read,
  as `directed-interaction`'s scenario *A held mention probes ahead of a run waiting to resume*
  has it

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

### Requirement: A probe row holds back no run its condition lets start

Though #228's *A held scope stops only claims and bids* has a probe row stop new items in its
scope, a probe row SHALL hold back no resume that finishes a run cut short (save the App
credential's, under which no finish is tried). The drafts condition's probe row SHALL hold back no
resume of an artifact already open, a revision included, and no build after a merged
specification. Each of these takes its item, but the condition itself lets it start.

#### Scenario: A finish runs while a probe row holds the role

- **WHEN** a condition other than the App credential's stops the role, its probe row holds the
  role's scope, and a run of the role was cut short
  after its push
- **THEN** a cycle finishes that run while the probe runs

#### Scenario: A build runs while the drafts probe runs

- **WHEN** the drafts condition is open, its probe row holds the role's scope, and a
  specification of the role's was merged after an approving review
- **THEN** phase two's build of that specification starts as usual while the probe runs

#### Scenario: A revision runs while the drafts probe runs

- **WHEN** the drafts condition is open, its probe runs, and a reviewer requests changes on a
  pull request the role opened
- **THEN** the revision runs as usual while the probe runs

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
- **AND** where its repository offers no drafts, the code host refuses the build's draft, which
  meets the condition again, as *A build the drafts condition lets start counts its refused
  draft* has it

### Requirement: A build the drafts condition lets start counts its refused draft

While the drafts condition stops the role, a build that the condition lets start and whose draft
is refused SHALL meet the condition in the cooldown its row lands in, as #228's *A run already
under way counts in the cooldown it lands in* counts a run begun before the condition stopped
the role, though the build began after.

#### Scenario: A build's refused draft meets the condition

- **WHEN** the drafts condition is open, and a build after a merged specification, in a
  repository that offers no drafts, has its draft refused
- **THEN** its row meets the condition in the cooldown it lands in, and is not the probe

### Requirement: The drafts condition holds back only a mention that would start a first run

Of mentions, the drafts condition SHALL hold back only a mention whose item's next run would be its first run (`two-phase-workflow`'s *An item's first run is one with no artifact of the Igor's open or merged*), a pickup included, each getting the paused reply of *A mention waiting while its role is paused is told so*, and SHALL take none as its probe. These are exceptions to that paused-reply requirement and to *A held mention probes the condition that paused its role*.

#### Scenario: A mention is answered while the drafts condition is open

- **WHEN** that condition is open, and someone with write access mentions the Igor on a pull
  request the role opened
- **THEN** the mention is answered as usual, and is not the condition's probe

#### Scenario: A mention asking for work on a fresh issue waits

- **WHEN** that condition is open, and someone with write access mentions the Igor on an
  issue on which the Igor has opened no two-phase artifact that is open or merged
- **THEN** the mention is held back as a first run is, gets the paused reply, and is not the condition's probe
- **AND** where it asks the Igor to work that issue, a pickup, it is held and replied to all the
  same, since `directed-interaction`'s pause rule holds pickups as it holds answering mentions;
  of either kind, the drafts condition holds only those that would start a first run

### Requirement: The drafts condition's probe is a new issue, from a refusing repository first

The probe under `role:<role>:drafts` SHALL be a first run on an issue, perhaps the one that met the refusal: the next candidate from a repository recorded under the key or, with none there, from any. It SHALL clear only where the probe's pull request opens and its step row lands. These are exceptions to *A condition clears by not recurring, and a probe is what observes that*; no run under way SHALL clear it, though *A run already under way counts in the cooldown it lands in* would.

#### Scenario: The probe is a first run whose pull request opens

- **WHEN** that condition is open, its cooldown has passed, and the repository that refused
  the draft has an issue the role would take
- **THEN** the role takes that issue as its probe, ahead of any issue of another repository
- **AND** the condition clears if the issue's pull request opens, as a draft or ready (ready where a
  person added `pr` to the role's `allow`), and the probe run's step row, its run row at that
  opening, lands
- **AND** the condition stays open if the draft is refused again

#### Scenario: With no issue left in the refusing repository, the next issue is the probe

- **WHEN** the cooldown has passed and the role has no candidate in a repository recorded
  under the key
- **THEN** the next issue the role would take is the probe, and the condition clears if its
  pull request opens and the probe run's step row, its run row at that opening, lands
- **AND** a later refusal in the first repository opens the condition again at once

#### Scenario: A pull request opened by a run already under way does not clear the condition

- **WHEN** the drafts condition is open, and a run begun before it opened opens its pull
  request
- **THEN** the condition stays open until its probe's pull request opens and the probe's step
  row lands

### Requirement: A drafts probe that settles nothing is followed by a cooldown

Where the drafts probe's run opens no pull request and has no draft refused, the condition SHALL stay open, and the run's end row, unless its write failed and the probe row was voided, SHALL start a further cooldown as long as the one before this probe and be that cooldown's occurrence row, as exceptions to *A condition clears by not recurring, and a probe is what observes that*, *Which probe runs settle a condition* and *A row that starts a cooldown is its occurrence row*.

#### Scenario: A probe that opens no pull request settles nothing

- **WHEN** the probe's run opens no pull request and has no draft refused: it has nothing
  to publish, say, or its record's write failed after its last try
- **THEN** that run counts neither as a recurrence nor as a clearing: the condition stays
  open, and the next issue chosen as the requirement above chooses is the probe only after a
  cooldown of the same length, not at once: each probe costs a worker's whole run

### Requirement: A row landing after its drafts probe row ended for good starts no cooldown

A run row or void row that lands after its drafts probe row ended for good, by 14 minutes or more
between two consecutive stamps under #228's *A lapsed probe row stays ended*, SHALL start no
further cooldown, an exception to *A drafts probe that settles nothing is followed by a cooldown*
and *A taken drafts probe's void row starts a further cooldown*; #228's rule likewise has such a
late run row settle nothing.

#### Scenario: A run row landing after its probe row ended for good starts no cooldown

- **WHEN** a drafts probe's run opens no pull request, and its end row lands after #228's
  14-minute gap has already ended its probe row for good
- **THEN** no further cooldown starts from that row, as #228's *A lapsed probe row stays ended*
  has it, and the probe is due

#### Scenario: A void row landing after its probe row ended for good starts no cooldown

- **WHEN** a drafts probe's step row failed, and the void row recording its item taken is
  stamped 14 minutes or more after the probe row's previous stamp, a gap that ends the probe
  row for good
- **THEN** no further cooldown starts from that void row, and the probe is due

### Requirement: A taken drafts probe's void row starts a further cooldown

Where a void row recording its item taken ends a drafts probe row, the condition SHALL stay open,
and that void row SHALL start a further cooldown, as long as the cooldown before that probe, and
be its occurrence row. This is an exception to #228's *Which probe runs settle a condition*,
under which a voided probe item settles nothing; a taken item used up the probe as a run would. A void row recording its item never taken SHALL start no cooldown.

#### Scenario: A taken drafts probe voided after its pull request opened waits a cooldown

- **WHEN** a drafts probe's pull request opened, its step row failed, and the run appended a void
  row recording its item taken
- **THEN** the condition stays open, since it clears only where the probe's step row lands, and
  the next probe waits a cooldown as long as the one before,
  from that void row

#### Scenario: A void row recording its item never taken starts no further cooldown

- **WHEN** the drafts condition's probe row won its bid, the Igor's claim on the item failed before it took the item, and it appended a void row recording the item never taken
- **THEN** no further cooldown starts from that void row, as the last sentence of *A taken drafts probe's void row starts a further cooldown* has it, and the
  next probe may be taken at once

### Requirement: One row starts the cooldown after a drafts probe's run

Of a drafts probe's end or void row that would start a further cooldown, and the rows meeting
the condition in the cooldown the probe followed (that cooldown's occurrence row aside), only the
first stored SHALL start the next cooldown, longer where a meeting row is among them (#228's *A
condition's probe items are judged together*). This is an exception to the further-cooldown rules
above and #228's *An occurrence row carries an identifier, and a cooldown has one occurrence row*.

#### Scenario: A build's refused draft while the probe runs leaves the probe's end row starting nothing

- **WHEN** a build's draft is refused while the drafts probe runs, its row is stored ahead of the
  probe's end row, and the probe's run opens no pull request
- **THEN** the build's row, which counts in the cooldown the probe followed, as *A build the drafts
  condition lets start counts its refused draft* has it, is stored first and starts the next cooldown, and
  the probe's end row starts none
- **AND** where the probe was voided with its item taken instead, its void row starts none
  either

#### Scenario: A probe's end row stored ahead of a later refused draft starts the next cooldown

- **WHEN** two Igors each took a drafts probe item after the same cooldown, as the midnight
  exception in #228's *Exactly one Igor takes a due probe, decided by the log after it writes*
  allows, the first's run opens no pull request and its end row is stored, and the second's
  draft is then refused
- **THEN** the first's end row starts the next cooldown, and the second's refused-draft row,
  though it meets the condition in the cooldown both probes followed, starts none
- **AND** that cooldown is longer than the one both probes followed: the second's row is a probe
  item of that earlier cooldown, judged with the first once both probe rows have ended, and it met
  the condition
