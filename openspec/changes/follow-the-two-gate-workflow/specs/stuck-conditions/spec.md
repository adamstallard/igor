## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` names a cure key for a spec-check script that could not run. The loop posts
no handoff for it and, save under `igor run`, appends under it a condition row of kind `check`
with `met: true`, which records the fault as met. Each such row SHALL count as one occurrence of
that cure key, as one handoff with it counts. The key's scope SHALL be the role's
instance: the role's processes on the host where the script could not run take no new item,
unlike those on other hosts.

#### Scenario: A missing spec-check becomes a condition with no handoff posted

- **WHEN** spec-check's script could not run as many times as the count of handoffs that
  opens a condition under one cure key, and no handoff was posted for it
- **THEN** the condition for that key opens, and the role's processes on the host that lacks
  the script take no new item
- **AND** the stop names as its cure installing spec-check and an `openspec` no older than
  the script needs

#### Scenario: A loop under `igor run` counts nothing when the script is missing

- **WHEN** a loop that a person started with `igor run`, whose runs name no instance, cannot
  run spec-check's script
- **THEN** that loop writes no entry under the key, and each later cycle of that loop tries the
  script again

### Requirement: A cycle on which the script runs ends the spec-check key's count

While no condition is open under the spec-check cure key, a cycle on which an instance calls
spec-check's script and it runs SHALL end that instance's count under the key, by a
`check` row with `met: false` that the loop appends under the key. No other event SHALL end that count, not even the clean run that ends an instance's count under
*A failed worker spawn is a condition on its instance*, since a clean run need not call the
script. Nor SHALL the script's running end another key's count.

#### Scenario: A cycle on which the script runs ends the count

- **WHEN** the script could not run on one cycle of an instance, the instance calls it on a
  later cycle and it runs, and on a cycle after that it cannot run again
- **THEN** the count under the spec-check key starts again at one with that last failure, so
  the two failures open no condition
- **AND** a cycle on which the instance does not call the script leaves the count as it was

### Requirement: An open spec-check condition clears on a passing check at a cycle's start

The spec-check condition SHALL clear only where a cycle of its instance starts by finding
spec-check's script and an `openspec` new enough for it; that cycle SHALL append a `check` row
with `met: false`, which clears the condition and ends the count under the key. The condition
takes no probe (*The
spec-check and drafts conditions take no probe, held mention or cooldown*).

#### Scenario: Installing spec-check clears the condition at the next cycle

- **WHEN** the spec-check condition is open on an instance, and a person installs spec-check's
  script and an `openspec` new enough on its host
- **THEN** the instance's next cycle finds both at its start, as `two-phase-workflow`'s *A script
  that lacks the `openspec` it needs counts as a script that cannot run* checks them, and the
  condition clears
- **AND** the cycle records the clear in the execution log, from which every process rebuilds
  the condition
- **AND** no item is taken as the condition's probe

#### Scenario: A failed check at a cycle's start keeps the condition open and counts nothing

- **WHEN** the spec-check condition is open, and a cycle's start still finds no script
- **THEN** the condition stays open, and the failed check is no occurrence under the key

#### Scenario: A role the spec-check condition stops leaves the service running

- **WHEN** the spec-check condition stops the instance that an `igor serve` process serves
- **THEN** the process goes on running its cycles, as *An open condition never ends a running
  service* requires, and lets no item through as a probe
- **AND** the instance takes items again from the cycle of its own whose start finds the script
  and an `openspec` new enough for it, with no restart of the process

#### Scenario: A run already under way does not clear the spec-check key

- **WHEN** a condition is open under the spec-check cure key, and a run begun before it opened
  calls the script and it runs
- **THEN** the condition stays open until a cycle's start finds the script and `openspec`

### Requirement: A check row of the spec-check or drafts condition counts and starts no cooldown

Each `check` row with `met: true` recorded under the spec-check or drafts key
SHALL count as one occurrence of that key and SHALL start no cooldown, though *A row that starts
a cooldown is its occurrence row* has a `check` row opening a condition start one, and though
*A condition that recurs stops the affected scope from taking new work* counts only handoffs and
failed answers.

#### Scenario: The row that opens the spec-check condition starts no cooldown

- **WHEN** a `check` row under `instance:dev@host-a:spec-check` opens the condition
- **THEN** the condition is open with no cooldown and no probe due, and the row counts as one
  occurrence

### Requirement: The spec-check and drafts conditions take no probe, held mention or cooldown

The spec-check and drafts conditions SHALL each take no probe, no held mention
as its probe and no cooldown, and SHALL clear only as its own requirement says. These are exceptions to *A condition clears by not recurring, and a probe is
what observes that*, *No recurrence count or cooldown is fixed here* and `directed-interaction`'s
*A held mention probes the condition that paused its role*.

#### Scenario: A held mention is not the spec-check condition's probe

- **WHEN** the spec-check condition is open on an instance, and a mention held because of it is
  the earliest posted of the mentions held
- **THEN** the mention is not taken as a probe, and stays held until the condition clears

#### Scenario: No run clears the drafts condition, and no item probes it

- **WHEN** the drafts condition is open, and a run begun before it opened, or a phase two on
  a fresh branch that the condition lets start, opens its pull request in a repository that offers drafts
- **THEN** the condition stays open
- **AND** however long it stays open, the role takes no item as its probe

### Requirement: While a condition stops the role, a resume is tried only as its probe

While an open condition stops a role or its instance from taking items, resuming a role's
artifact for a read, revision or phase two SHALL count as taking an item, which a stopped role
does only as its probe, after any held mention *A held mention probes the condition that paused
its role* makes the probe. The exception is the drafts condition (*A draft-only role on a
repository without drafts is a condition on the role*): it holds back no resume, and a build only
in a repository its rows name.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** a condition on the role's seats is open and three artifacts wait for their reads
- **THEN** each cycle that takes a probe resumes one of the three, and no cycle resumes a
  second beside its probe while the condition is open
- **AND** were the open condition one that takes no probe, such as the spec-check condition on
  the role's instance, no cycle would resume any of them until it cleared

#### Scenario: A held mention probes ahead of a waiting resume

- **WHEN** an unset seat token stops the role, a read waits for its resume, and a mention is
  held because the role is stopped
- **THEN** the held mention is the condition's next probe, ahead of that waiting read

### Requirement: The first refused draft opens the drafts condition

A `check` row with `met: true` under the cure key `role:<role>:drafts`, appended, as a row of its own, before the drafts
handoff while that key has no open condition, SHALL open one, whatever the count or the configured threshold: an exception to *A
condition that recurs stops the affected scope from taking new work* and *No recurrence count
or cooldown is fixed here*. The key names the role, so the role then starts no
first run anywhere.

#### Scenario: The role stops at the first refusal

- **WHEN** a two-phase role whose `allow` lists `draft-pr` and not `pr` hands off for want of
  drafts, and no condition is open under that key
- **THEN** the condition opens
- **AND** because the key names the role, and a role's key stops the role, the role starts no
  first run anywhere, also in repositories that offer drafts
- **AND** the condition's report names the repository that refused the draft and the
  cures of *The drafts condition's report names its repositories and its cures*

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

### Requirement: The drafts condition's report names its repositories and its cures

The drafts condition's report SHALL name each repository the open condition recorded and two
cures:

- adding `pr` to the role's `allow`, and to any `allow` it inherits that lacks it, since a
  role may do only what every one of them lists;
- making draft pull requests available in each recorded repository, by making it public or moving
  its owner to a plan that offers draft pull requests in private
  repositories, and then editing the role's file, since only a changed
  file clears the condition.

#### Scenario: The report names the repository and the cures

- **WHEN** the drafts condition opened on one repository's refusal
- **THEN** its report names that repository, and says to add `pr` to the role's `allow`, or to
  make drafts available there and then edit the role's file

### Requirement: The drafts condition's cure says to restart the Igor

The drafts condition's report and its paused reply SHALL tell the person, after the cure, to
update the Igor's copy of the repository holding its roles and restart the Igor, since the Igor
now reads a role's file only at its start.

#### Scenario: The report says to restart the Igor after the cure

- **WHEN** the drafts condition is open
- **THEN** its report names the cures and says to update the Igor's copy of the roles and
  restart the Igor; the condition clears when the restarted Igor reads the changed file

### Requirement: No answer-only or filing mention is held for the spec-check condition

While the spec-check condition stops an instance, each mention that may get work
(`directed-interaction`'s *A mention narrows what an Igor may do*) SHALL go to triage, as under
*Under a refused-command condition a mention is held only once triage gives it work*. Only a
mention that triage gives more than an answer or an issue to file SHALL be held, with the pause
reply: an exception to *A held mention is told why it waits, once for each cause*, under which a
stopped role's mentions are all held.

#### Scenario: A question asked on a host without spec-check is answered

- **WHEN** the spec-check condition stops the role's instance on a host, and someone with write
  access mentions the Igor, on an item that instance watches, asking a question
- **THEN** triage gives it only an answer, and it is not held, gets no pause reply, and is answered

### Requirement: An answer-only or filing run under the spec-check condition settles nothing

As an exception to *A condition that recurs stops the affected scope from taking new work* and
*A run that claims nothing is held to every condition but a refused command's*, the run of a mention to which triage gives only an answer or a filing SHALL neither be stopped
by the spec-check condition nor have its row counted under that key or clear it: the run needs
no spec-check script.

#### Scenario: An answer given on a host without spec-check counts nothing

- **WHEN** the spec-check condition stops an instance, and triage gives a mention there only
  an answer
- **THEN** the answering run starts and replies
- **AND** its row neither counts toward the condition nor clears it

#### Scenario: A filing request on a host without spec-check is filed

- **WHEN** the spec-check condition stops an instance, and someone with write access asks the
  Igor to file an issue on an item that instance watches, and triage gives the mention a filing
- **THEN** the issue is filed and the mention answered, with no pause reply
- **AND** the filing run's row neither counts toward the condition nor clears it

### Requirement: The drafts condition holds back only a mention whose run would open a pull request

The drafts condition SHALL hold back, with the pause reply, only a mention to which triage gives
a first run (`two-phase-workflow`'s *An item's first run is one with no artifact of the Igor's
open or merged*) in any repository, or a build in a repository that the open condition recorded
as refusing drafts. This is an exception to
`directed-interaction`'s *A held mention is told why it waits, once for each cause*, under which
a stopped role's mentions are all held.

#### Scenario: A mention asking for work on a fresh issue waits

- **WHEN** that condition is open, and someone with write access mentions the Igor on an
  issue on which the Igor has opened no two-phase artifact that is open or merged
- **THEN** where triage gives it work, a first run, it is held back with the pause reply
- **AND** where triage gives it only an answer, it is answered as usual

### Requirement: A mention the drafts condition does not hold back runs as usual

While the drafts condition is open, a mention it lets through (*The drafts condition holds back
only a mention whose run would open a pull request*) SHALL run as usual, even where its run
claims no item:
an exception to *A condition that recurs stops the affected scope from taking new work* and *A
run that claims nothing is held to every condition but a refused command's*.

#### Scenario: A mention is answered while the drafts condition is open

- **WHEN** that condition is open, and someone with write access mentions the Igor on a pull
  request the role opened
- **THEN** the mention is answered as usual, and is not the condition's probe

### Requirement: The drafts condition's paused reply names no repository

The paused reply a mention gets while the drafts condition holds it SHALL give the drafts
condition as its cause, naming the `allow` setting, which one of its cures changes, but not the condition's cure key,
as `directed-interaction`'s *A fixed-text reply names no cure key* requires, and SHALL name none
of the repositories recorded under the key, though the condition's report names
them: a repository that refused a draft may be more private than the repository the mention was
made in.

#### Scenario: A mention in a public repository is not told of a private one

- **WHEN** the drafts condition is open on a private repository's refusal, and someone mentions
  the Igor on a fresh issue in a public repository
- **THEN** the paused reply gives the drafts condition as its cause, naming `allow`, and names no
  repository and no cure key

### Requirement: The drafts condition clears when the role's file changes

The drafts condition's entries SHALL carry as their discriminator a hash of the role's file and
of the `allow` value the role inherits. The first cycle whose role file and
inherited `allow` give another hash than the open condition's SHALL append under
`role:<role>:drafts` a `check` row with `met: false` and the new hash, which clears the condition. Carrying a discriminator though the key alone names what is stuck
is an exception to *A discriminator qualifies an occurrence, never its scope*.

#### Scenario: Adding `pr` to the role clears the condition

- **WHEN** the drafts condition is open, and a person adds `pr` to the role's `allow`
- **THEN** the condition clears once the Igor reads the changed file, at its next start where it
  reads the file only then, and the role takes items again
- **AND** the first cycle that reads the changed file appends a `check` row with `met: false`
  under the drafts key, so
  `igor conditions` shows the condition clear

#### Scenario: Editing the role file after making drafts available clears the condition

- **WHEN** the drafts condition is open, and a person makes drafts available in the recorded repository
  and then edits the role's file
- **THEN** the condition clears once the Igor reads the changed file
- **AND** where drafts are still missing there, the next refused draft opens it again

### Requirement: igor run neither opens nor clears the drafts condition

Under `igor run`, the loop SHALL record no occurrence under the drafts key and SHALL clear no
drafts condition. Such a loop may read uncommitted edits of the role's file, and a row carrying their hash would
clear the condition, or count a refusal, for an `igor serve` that runs on another version of the
file. These are exceptions to *The drafts condition clears when the
role's file changes* and to `two-phase-workflow`'s *A role that may open only drafts hands off
where the host offers none*.

#### Scenario: An edited role file under igor run leaves the condition open

- **WHEN** the drafts condition is open, and a person runs `igor run` for the role with an
  uncommitted edit to the role's file
- **THEN** the condition stays open, and a draft that run is refused records nothing under the key

### Requirement: The listing says what clears a spec-check condition

For an open spec-check condition, the listing of `igor conditions` SHALL show its recurrence
count and no probe time, and SHALL say that a cycle of the condition's instance that starts by
finding spec-check's script and an `openspec` new enough clears it, as *The listing shows each
condition as its kind defines it* requires for each kind.

#### Scenario: A spec-check condition says a passing check at a cycle's start clears it

- **WHEN** `instance:dev@host-a:spec-check` is open
- **THEN** the listing shows its count and no probe time, and says that a cycle on `host-a`
  that starts by finding spec-check's script and an `openspec` new enough clears it

### Requirement: The listing says what clears a drafts condition

For an open drafts condition, the listing of `igor conditions` SHALL show no probe time, and
SHALL say that a change to the role's file clears it once the Igor reads that file, which is
how *The drafts condition clears when the role's file changes* has it clear. *The listing shows
each condition as its kind defines it* requires this for each kind.

#### Scenario: A drafts condition says a changed role file clears it

- **WHEN** a role's drafts condition is open
- **THEN** the listing shows no probe time, and says that a change to the role's file clears it
  once the Igor reads that file
