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
scope, a probe row SHALL hold back no resume that finishes a run cut short (save under the App
credential's condition, under which no finish is tried): the finish claims its item, which the
hold would otherwise stop, but the condition itself lets a finish start.

#### Scenario: A finish runs while a probe row holds the role

- **WHEN** a condition other than the App credential's stops the role, its probe row holds the
  role's scope, and a run of the role was cut short
  after its push
- **THEN** a cycle finishes that run while the probe runs

### Requirement: The first refused draft opens the drafts condition

A handoff recorded under the cure key `role:<role>:drafts` while that key has no open
condition SHALL open one, whatever the count or the configured threshold: an exception to *A
condition that recurs stops the affected scope from taking new work* and *No recurrence count
or cooldown is fixed here*. The code host refuses every draft in the refusing repository until a person acts,
and each refusal costs a worker's whole run. The key names the role, so the role then starts no
first run anywhere.

#### Scenario: The role stops at the first refusal

- **WHEN** a two-phase role whose `allow` lists `draft-pr` and not `pr` hands off for want of
  drafts, and no condition is open under that key
- **THEN** the condition opens
- **AND** because the key names the role, and a role's key stops the role, the role starts no
  first run anywhere, also in repositories that offer drafts
- **AND** the condition's report names the repository that refused the draft and the
  three cures of *The drafts condition's report names its repositories and three cures*

#### Scenario: A refusal after the condition cleared opens it again

- **WHEN** the condition has cleared, and a later run of the role is refused a draft
- **THEN** that one handoff opens the condition again

#### Scenario: The issue that met the refusal waits for the condition to clear

- **WHEN** the handoff is posted on an issue, and `work-triage`'s *An item handed back is not
  re-worked until something answers* leaves that issue a candidate, as it does for a cause
  that is a fact about the Igor
- **THEN** no run starts on that issue while the condition is open
- **AND** while the condition is open the role starts no first run on any issue, so no first run
  costs a worker's run to be refused a draft

### Requirement: A draft-only role on a repository without drafts is a condition on the role

The condition that the cure key `role:<role>:drafts` opens SHALL hold back no resume of an
artifact already open. It SHALL hold back a build that follows a merged specification only where
the build's repository is recorded under the key, holding it as it holds every first run. Letting
every other build and every resume start is an exception to *A condition that recurs stops the
affected scope from taking new work*.

#### Scenario: A second repository's refusal is named too

- **WHEN** a build the condition lets start is refused a draft in another repository than the
  one whose refusal opened the condition
- **THEN** the condition stays open, the condition's report names both repositories, and no
  second condition opens

#### Scenario: Open pull requests are still resumed

- **WHEN** that condition is open, and a reviewer requests changes on a pull request the role
  opened in a repository other than the one that refused the draft
- **THEN** the revision runs as usual, and is not the condition's probe

#### Scenario: A build after a merged specification is not held back

- **WHEN** that condition is open, and a specification of the role's was merged, so that
  its build is due, in a repository not recorded under the key
- **THEN** the build starts as usual, and is not the condition's probe
- **AND** where its repository offers no drafts, the code host refuses the build's draft, and
  that repository is named among the condition's repositories
- **AND** a later build in that repository waits until the condition clears, so no build is
  refused there again on every cycle

### Requirement: The drafts condition's report names its repositories and three cures

The drafts condition's report SHALL name every repository recorded under the key since the
condition opened, and three cures, any of which may be used for each repository: adding `pr` to
the role's `allow`, which cures them all; making the repository public; or enabling drafts on it
and then restarting the Igor, whose trial draft at start (*A process start tries a draft where
the drafts condition is open*) is how it learns that drafts were enabled.

#### Scenario: The report names the repository and the cures

- **WHEN** the drafts condition opened on one repository's refusal
- **THEN** its report names that repository and all three cures

### Requirement: The drafts condition holds back only a mention that would start a first run

Of mentions, the drafts condition SHALL hold back only one whose item's next run would be its first run (`two-phase-workflow`'s *An item's first run is one with no artifact of the Igor's open or merged*), a pickup included, and SHALL take none as its probe. Each held one SHALL get the reply of *A mention waiting while its role is paused is told so*. Holding only these is an exception to that requirement, and taking no probe one to *A held mention probes the condition that paused its role*.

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

### Requirement: The drafts condition's paused reply names no repository

The paused reply a mention gets while the drafts condition holds it SHALL give the drafts
condition as its cause, naming its cure key and the `allow` setting one of its cures changes, and
SHALL name none of the repositories recorded under the key, though the condition's report names
them: a repository that refused a draft may be more private than the repository the mention was
made in.

#### Scenario: A mention in a public repository is not told of a private one

- **WHEN** the drafts condition is open on a private repository's refusal, and someone mentions
  the Igor on a fresh issue in a public repository
- **THEN** the paused reply gives the drafts condition as its cause, naming the key and `allow`,
  and names no repository

### Requirement: The drafts condition clears on what a person does, with no probe

The drafts condition SHALL take no probe or cooldown, and SHALL clear only where the role's
configured `allow` lists `pr`, where the code host reports every repository recorded under the
key public (read once a cycle), or where a start trial opens a draft in each, never by a run:
exceptions to *A condition clears by not recurring, and a probe
is what observes that*, *No recurrence count or cooldown is fixed here* and #228's *A run already
under way counts in the cooldown it lands in*.

#### Scenario: Adding `pr` to the role clears the condition

- **WHEN** the drafts condition is open, and a person adds `pr` to the role's `allow`
- **THEN** the condition clears on the first cycle that reads the new configuration, and the
  role takes items again

#### Scenario: A repository made public clears the condition

- **WHEN** the drafts condition is open with one repository recorded under it, and a person
  makes that repository public
- **THEN** the next cycle reads the repository as public, and the condition clears

#### Scenario: One of two repositories made public leaves the condition open

- **WHEN** the drafts condition is open with two repositories recorded under it, and a person
  makes only one of them public
- **THEN** the condition stays open

#### Scenario: No run clears the condition, and no item probes it

- **WHEN** the drafts condition is open, and a run begun before it opened, or a build the
  condition lets start, opens its pull request in a repository that offers drafts
- **THEN** the condition stays open
- **AND** however long it stays open, the role takes no item as its probe

### Requirement: A process start tries a draft where the drafts condition is open

Each time a serving process of the role (not `igor run`) starts, after
#242's takeover where that is in force, and finds the drafts condition open and `allow` lacking
`pr`, it SHALL in each repository recorded under the key push the branch `igor/drafts-trial`,
holding one new empty commit whose parent is the default branch's head, open a draft pull request
from it, then close it and delete the branch. Where a draft opened in every such repository, the
condition SHALL clear.

#### Scenario: A restart after drafts were enabled clears the condition

- **WHEN** the drafts condition is open with one repository recorded under it, a person enables
  drafts on that repository and restarts the Igor
- **THEN** the starting process opens a draft pull request from a branch holding one empty
  commit, closes it, deletes the branch, and the condition clears

#### Scenario: A restart with nothing changed leaves the condition open

- **WHEN** the drafts condition is open, and a person restarts the Igor without curing it
- **THEN** the trial draft is refused, its branch is deleted, no handoff is posted, and the
  condition stays open

### Requirement: A start trial is no run and leaves nothing behind

A start trial SHALL request no review, assign no one, name no item, and carry a fixed title and
body. A push or open refused or unanswered SHALL leave the condition open, post no handoff and
count as no occurrence. Where only the close or delete fails, the trial SHALL count as a draft that
opened. No failure SHALL keep the process from starting; its first cycle's report SHALL name each.
A trial SHALL first close any open pull request from its branch and delete that branch.

#### Scenario: A trial cut short is cleaned up by the next

- **WHEN** a process was killed after its trial draft opened and before it was closed, and the
  Igor is started again with the drafts condition still open
- **THEN** the next trial closes that pull request and deletes its branch before it pushes its
  own

#### Scenario: A trial that gets no answer does not stop the start

- **WHEN** a trial's push gets no answer from the code host
- **THEN** the condition stays open, the process starts its first cycle as usual, and its cycle
  report names the failed trial

### Requirement: A clear of the drafts condition is a row in the execution log

Each clear of the drafts condition SHALL be an execution-log row naming the key, the signal seen
and the repositories it covers: for an `allow` signal, all recorded under the key. A reader SHALL read
the condition as cleared only where that row covers every repository recorded under the key by
rows stored before it, and as open again once a refusal is stored after it. A clear whose row
fails to land SHALL leave the condition open until a later cycle, or for a trial the next start,
records it.

#### Scenario: Another Igor reads the clear from the log

- **WHEN** one Igor of the role reads the one recorded repository as public, and so records the clear
- **THEN** another Igor of the role reads the condition as cleared from that row, without reading
  the repository's visibility itself

#### Scenario: A refusal the clear did not cover keeps the condition open

- **WHEN** one Igor reads every repository it knows of as public and records the clear, while
  another Igor's build is refused in a private repository, the refusal's row being stored after
  the first Igor last read the log and before the clear row
- **THEN** the clear row does not name that repository, so readers read the condition as still
  open
