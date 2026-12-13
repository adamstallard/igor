## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` names a cure key for a spec-check script that could not run. The loop posts
no handoff for it and, save under `igor run`, appends under it a condition row of kind `check`
with `met: true`, which records the fault as met. Each such row SHALL count as one occurrence of
that cure key, as one handoff with it counts. The key's scope SHALL be the role's
instance: the role's processes on the host where the script could not run take no new item,
unlike those on other hosts.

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

While no condition is open under the spec-check cure key, a cycle on which an instance calls spec-check's script and the script runs SHALL end that instance's count under the key. No other event SHALL end it, not even the clean run that ends an instance's count under *A failed worker spawn is a condition on its instance*. Likewise the script's running SHALL end no other key's count.

#### Scenario: A cycle on which the script runs ends the count

- **WHEN** the script could not run on one cycle of an instance, the instance calls it on a
  later cycle and it runs, and on a cycle after that it cannot run again
- **THEN** the count under the spec-check key starts again at one with that last failure, so
  the two failures open no condition
- **AND** a cycle on which the instance does not call the script leaves the count as it was

### Requirement: An open spec-check condition clears on a passing check at a cycle's start

The spec-check condition SHALL clear only where a cycle of its instance starts by finding
spec-check's script and an `openspec` new enough for it, and takes no probe (*The spec-check, drafts and state-directory conditions take no probe, held mention or cooldown*).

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


#### Scenario: A run already under way does not clear the spec-check key

- **WHEN** a condition is open under the spec-check cure key, and a run begun before it opened
  calls the script and it runs
- **THEN** the condition stays open until a cycle's start finds the script and `openspec`

### Requirement: A check row of the three conditions counts and starts no cooldown

Each `check` row with `met: true` recorded under the spec-check, drafts or state-directory key
SHALL count as one occurrence of that key and SHALL start no cooldown, though *A row that starts
a cooldown is its occurrence row* has a `check` row opening a condition start one, and though
*A condition that recurs stops the affected scope from taking new work* counts only handoffs and
failed answers.

#### Scenario: The row that opens the spec-check condition starts no cooldown

- **WHEN** a `check` row under `instance:dev@host-a:spec-check` opens the condition
- **THEN** the condition is open with no cooldown and no probe due, and the row counts as one
  occurrence

### Requirement: The spec-check, drafts and state-directory conditions take no probe, held mention or cooldown

The spec-check, drafts and state-directory conditions SHALL each take no probe, no held mention
as its probe and no cooldown, and SHALL clear only as its own requirement says. These are exceptions to *A condition clears by not recurring, and a probe is
what observes that*, *No recurrence count or cooldown is fixed here* and `directed-interaction`'s
*A held mention probes the condition that paused its role*.

#### Scenario: A held mention is not the spec-check condition's probe

- **WHEN** the spec-check condition is open on an instance, and a mention held because of it is
  the earliest posted of the mentions held
- **THEN** the mention is not taken as a probe, and stays held until the condition clears

### Requirement: While a condition stops the role, a resume is tried only as its probe

While an open condition stops a role or its instance from taking items, a resume of one of the
role's artifacts for a read, a revision or phase two SHALL count as taking an item, which a
stopped role does only as its probe; a held mention waiting SHALL get the probe first. A resume
that finishes a waiting run SHALL be neither held back nor a probe, save as the next requirement
says. *A draft-only role on a repository without drafts is a
condition on the role*'s condition holds back no resume.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** a condition on the role's seats is open and three artifacts wait for their reads
- **THEN** each cycle that takes a probe resumes one of the three, and no cycle resumes a
  second beside its probe while the condition is open
- **AND** were the open condition one that takes no probe, such as the spec-check condition on
  the role's instance, no cycle would resume any of them until it cleared

#### Scenario: A run is finished while its role is stopped

- **WHEN** a condition on the role's seats stops the role, and a run of the role waits for a
  later cycle to finish it under `two-phase-workflow`
- **THEN** a cycle finishes that run, and where every step of the finish succeeds the
  condition neither clears nor counts a recurrence for it
- **AND** where the finish reaches phase two's archive step, the budget gate decides that
  step as it does on any cycle

#### Scenario: A held mention probes ahead of a waiting resume

- **WHEN** an unset seat token stops the role, a read waits for its resume, and a mention is
  held because the role is stopped
- **THEN** the held mention is the condition's next probe, ahead of that waiting read

### Requirement: A finish leaves out what an open condition says is broken

While a condition on the role's instance says that a worker cannot be spawned or spec-check's
script cannot run, a resume that finishes a run SHALL skip phase two's archive step, which
needs both, and request review with the change unarchived. As the one exception to "SHALL NOT
be held back", the loop SHALL try no finish while the condition on the Igor's App credential
is open.

#### Scenario: A finish under an instance's condition does not archive

- **WHEN** the condition for a worker that cannot be spawned, or for a spec-check script that
  cannot run, is open on the role's instance, and a phase-two run of the role was killed
  before its archive step
- **THEN** the later cycle starts no archive step, finishes the rest, and requests review with
  the change unarchived

#### Scenario: A finish is not tried while the App is refused

- **WHEN** the condition on the Igor's App credential is open
- **THEN** no cycle tries to finish a run, and the record that `two-phase-workflow` has the
  run write at its push stays open until the condition clears

### Requirement: A finish neither ends a condition's count nor clears it

A finish SHALL write no execution-log entry that ends a condition's count or clears an open
condition, save that a finish whose call to spec-check's script runs ends the spec-check key's
count, and one whose held-store writes land ends the state-directory key's. This is an exception
to #175's *A failed worker spawn is a condition on its instance*, under which any clean run ends
an instance's count. A failed step of the finish SHALL count as any failed step does.

#### Scenario: A finish under an open condition leaves the condition as it was

- **WHEN** a condition on the role's seats is open, and a later cycle finishes a waiting run of
  the role, and none of the finish's steps meets the condition
- **THEN** the condition neither clears nor counts a recurrence for that finish

### Requirement: Every row of a resume taken as a probe names its probe rows

Every row that a resume taken as a condition's probe item writes, and every row a later cycle
writes in finishing that run, SHALL name each probe row of the bid the Igor made for the item, one
per condition key the item probes, as #228's *A probe row names its bid, and a void row the probe
row it ends* has every row of a probe item's run do. Under that rule the first such row ends the
probe row and settles its probe; the later rows, a finish's
included, start no cooldown.

#### Scenario: A resumed read taken as a probe names its probe row in every row

- **WHEN** a condition on the role's seats stops the role, and a cycle takes a waiting read as
  the condition's probe item, its bid's probe row naming the item
- **THEN** the read's row, its fix round's row and the review-request entry each name that
  probe row, and only the first of them ends it

### Requirement: A probe row holds back no run its condition lets start

Though #228's *A held scope stops only claims and bids* has a probe row (the execution-log row with which an Igor bids for a condition's probe item) stop new items in its
scope, a probe row SHALL hold back no resume that finishes a waiting run (save under the App
credential's condition, under which no finish is tried): the finish claims its item, which the
hold would otherwise stop, but the condition itself lets a finish start.

#### Scenario: A finish runs while a probe row holds the role

- **WHEN** a condition other than the App credential's stops the role, its probe row holds the
  role's scope, and a run of the role was killed
  after its push
- **THEN** a cycle finishes that run while the probe runs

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

The drafts condition's report SHALL name each repository the open condition recorded,
and its cures: adding `pr` to the role's `allow`, and to an inherited `allow` lacking `pr`, or making draft pull requests
available in each recorded repository, by making it public or moving its owner to a plan with private drafts, and then, either way,
editing the role's file. The Igor clears the condition when it next reads that file changed (*The drafts
condition clears when the role's file changes*).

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

### Requirement: No answer-only or filing mention is held for the spec-check or state-directory condition

While the spec-check or state-directory condition stops an instance, each mention on an item
where work may start SHALL go to triage, as under `directed-interaction`'s *Under a
refused-command condition a mention is held only once triage gives it work*, and only a mention
triage gives work other than filing an issue SHALL be held, with the pause reply. Holding no
other, on such an item or elsewhere, is an exception to *A mention waiting while its role is
paused is told so*.

#### Scenario: A question asked on a host without spec-check is answered

- **WHEN** the spec-check condition stops the role's instance on a host, and someone with write
  access mentions the Igor, on an item that instance watches, asking a question
- **THEN** triage gives it only an answer, and it is not held, gets no pause reply, and is answered

### Requirement: An answer-only or filing run under the spec-check or state-directory condition settles nothing

As an exception to *A condition that recurs stops the affected scope from taking new work*,
neither the spec-check nor the state-directory condition SHALL stop the run of a mention to which
triage gives only an answer or a filing, and such a run's row SHALL neither be counted under
either condition's key nor clear an open one: the run needs neither spec-check's script nor the
held store.

#### Scenario: An answer given while the state directory is read-only counts nothing

- **WHEN** the state-directory condition stops an instance, and triage gives a mention there only
  an answer
- **THEN** the answering run starts and replies
- **AND** its row neither counts toward the condition nor clears it

#### Scenario: A filing request on a host without spec-check is filed

- **WHEN** the spec-check condition stops an instance, and someone with write access asks the
  Igor to file an issue on an item that instance watches, and triage gives the mention a filing
- **THEN** the issue is filed and the mention answered, with no pause reply
- **AND** the filing run's row neither counts toward the condition nor clears it

### Requirement: The drafts condition holds back only a mention whose run would open a pull request

Of mentions, pickups included, the drafts condition SHALL hold back, with the pause reply, only one to which triage gives a first run (`two-phase-workflow`'s *An item's first run is one with no artifact of the Igor's open or merged*) or a build in a recorded repository, and SHALL stop no other mention's run, exceptions to *A mention waiting while its role is paused is told so* and *A condition that recurs stops the affected scope from taking new work*.

#### Scenario: A mention is answered while the drafts condition is open

- **WHEN** that condition is open, and someone with write access mentions the Igor on a pull
  request the role opened
- **THEN** the mention is answered as usual, and is not the condition's probe

#### Scenario: A mention asking for work on a fresh issue waits

- **WHEN** that condition is open, and someone with write access mentions the Igor on an
  issue on which the Igor has opened no two-phase artifact that is open or merged
- **THEN** where triage gives it work, a first run, it is held back with the pause reply
- **AND** where triage gives it only an answer, it is answered as usual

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
of the `allow` value it inherits, so
that *A condition clears by not recurring, and a probe is what observes that* clears it the
moment the role that the process holds in force has a hash other than the open condition's discriminator. Carrying a
discriminator though the key alone names what is stuck is an exception to *A discriminator
qualifies an occurrence, never its scope*.

#### Scenario: Adding `pr` to the role clears the condition

- **WHEN** the drafts condition is open, and a person adds `pr` to the role's `allow`
- **THEN** the condition clears once the Igor reads the changed file, at its next start where it
  reads the file only then, and the role takes items again

#### Scenario: Editing the role file after making drafts available clears the condition

- **WHEN** the drafts condition is open, and a person makes drafts available in the recorded repository
  and then edits the role's file
- **THEN** the condition clears once the Igor reads the changed file
- **AND** where drafts are still missing there, the next refused draft opens it again

### Requirement: igor run neither opens nor clears the drafts condition

Under `igor run`, which may read uncommitted edits of the role's file, the loop SHALL record no
occurrence under the drafts key, whose discriminator would then hash a file `igor serve` may not
hold in force and so clear or reopen the condition there, and SHALL clear no drafts condition. These are exceptions to *The drafts condition clears when the
role's file changes* and to `two-phase-workflow`'s *A role that may open only drafts hands off
where the host offers none*.

#### Scenario: An edited role file under igor run leaves the condition open

- **WHEN** the drafts condition is open, and a person runs `igor run` for the role with an
  uncommitted edit to the role's file
- **THEN** the condition stays open, and a draft that run is refused records nothing under the key

### Requirement: The drafts condition takes no probe, and no run clears it

No run SHALL clear the drafts condition, which takes no probe (*The spec-check, drafts and state-directory conditions take no probe, held mention or cooldown*).

#### Scenario: No run clears the condition, and no item probes it

- **WHEN** the drafts condition is open, and a run begun before it opened, or a build the
  condition lets start, opens its pull request in a repository that offers drafts
- **THEN** the condition stays open
- **AND** however long it stays open, the role takes no item as its probe

### Requirement: A failed write to the held store is an occurrence on its instance

Each write to `two-phase-workflow`'s held store that fails SHALL count as one occurrence of the
cure key `instance:<role>@<host>:state-dir`, recorded on the row of the handoff the failure posts
where it posts one, else in a condition row of kind `check` with `met: true`. Under `igor run`
nothing is recorded under the key, on either row. The key's scope SHALL be the role's instance, and its report SHALL
name as its cure making the Igor's state directory writable.

#### Scenario: A read-only state directory becomes a condition on its host

- **WHEN** the held store's writes fail on as many cycles as it takes handoffs with one cure key
  to open a condition, because the state directory on `host-a` is read-only
- **THEN** the condition under `instance:<role>@host-a:state-dir` opens, and the role's processes
  on `host-a` take no new item
- **AND** the stop names as its cure making the state directory writable

#### Scenario: A transcript write that fails is counted once

- **WHEN** a run's transcript cannot be put in the held store, and the Igor posts the handoff
  saying the item will be tried again
- **THEN** that handoff's row is the one occurrence under the key, and no other entry is written
  for it

### Requirement: A write to the held store that lands ends the state-directory key's count

While no condition is open under the state-directory cure key, a write to the held store that
lands SHALL end its instance's count under the key. Only such a write SHALL end it; a clean run, which ends an instance's count under *A failed worker
spawn is a condition on its instance*, does not.

#### Scenario: A write that lands starts the count again

- **WHEN** a held-store write failed on one cycle, a write on a later cycle lands, and one on a
  cycle after that fails
- **THEN** the count under the key starts again at one, so the two failures are not counted
  together

### Requirement: An open state-directory condition clears on a write at a cycle's start

The state-directory condition SHALL clear only where a cycle of its instance starts by writing a
test file to the held store and deleting it, and takes no probe (*The spec-check, drafts and state-directory conditions take no probe, held mention or cooldown*).

#### Scenario: A writable state directory clears the condition at the next cycle

- **WHEN** the state-directory condition is open on an instance, and a person makes its state
  directory writable
- **THEN** the instance's next cycle writes and deletes its test file at its start, and the
  condition clears, which the cycle records in the execution log
- **AND** no item or mention is taken as the condition's probe

#### Scenario: A failed test write keeps the condition open and counts nothing

- **WHEN** the state-directory condition is open, and a cycle's test write fails
- **THEN** the condition stays open, and the failed test write is no occurrence under the key

## MODIFIED Requirements

### Requirement: An open condition never ends a running service

`igor serve` SHALL NOT exit because a condition is open. It SHALL go on polling, and state in each
cycle's report (its logged summary) which scopes are stopped, on which cure keys, and what
would cure each. Each condition SHALL clear as the requirement for its kind says. A fix the
process does not reread SHALL take effect at the first start whose environment holds it, and one
to a lore file read only at start SHALL take effect at the first start after a person updates
the server's lore checkout.

#### Scenario: A condition on the Igor's own credential leaves the service running

- **WHEN** a condition naming the Igor's own credential is open
- **THEN** the service goes on polling
- **AND** each cycle's report names the cure key and what would cure it

#### Scenario: A stopped role leaves the service running

- **WHEN** a condition stops the role this process serves
- **THEN** the service goes on polling, and probes once the condition's cooldown has passed,
  or, for a condition that takes no probe, takes work again once what clears it is found
- **AND** each cycle's report names the cure key and what would cure it

#### Scenario: Every seat stopped leaves the service running

- **WHEN** a condition has stopped each seat the role this process serves could spend from
- **THEN** the service goes on polling, and each cycle's report names those cure keys and what
  would cure each

#### Scenario: A cure made while the service runs is picked up without a restart

- **WHEN** a condition stops a role because a tool its `commands` need is missing on the server,
  and a person installs the tool while the service runs
- **THEN** the service takes work again once its probe finds the fix

#### Scenario: A fix in the lore repository while the service runs

- **WHEN** a person merges a fix to the lore repository, in a file the process reads only at
  start, while the service runs, before #208 (`lore-pull`) is built
- **THEN** the running process keeps the configuration it read at start
- **AND** the fix takes effect when the process next starts after a person has updated the
  server's lore checkout

#### Scenario: A fix in the environment file waits for a restart

- **WHEN** the operator fixes the App's key path in the unit's environment file while the
  service runs
- **THEN** the running process keeps the value it read at start
- **AND** the fix takes effect when the operator restarts the unit

#### Scenario: A fix in compose's environment waits for the container to be recreated

- **WHEN** the operator fixes the App's key path in the service's `.env` while the service runs,
  and compose then restarts the container after a crash
- **THEN** the restarted process still has the value the container was created with
- **AND** the fix takes effect when the operator runs `docker compose up -d`, which recreates the
  container

#### Scenario: A process that cannot rewrite its serving record still stops

- **WHEN** a condition on the Igor's own credential is open, and the process's last landed write
  of its serving record is 20 minutes old
- **THEN** the process stops its workers and exits as `role-process`'s *A serving process that
  cannot rewrite its record stops its workers* requires, which is not an exit because of the
  condition

### Requirement: Every open condition is readable without naming a role

`igor conditions`, run with no argument, SHALL list every open condition once, however many Igors
met it, with its cure key, the scope it stops or that it stops nothing, what would cure it, its recurrence count where its
kind keeps one, and when its probe is due or, for a kind that clears without a probe, what clears
it, each as the requirement defining that kind says. It SHALL say when none is open, distinctly
from an execution log it cannot read. Reading the listing SHALL change nothing.

#### Scenario: A role-scoped stop is visible to somebody who did not know which role

- **WHEN** a condition stops one role of several
- **THEN** it is listed by a command that was given no role
- **AND** the listing names the cure key, the role it stops, and what would cure it

#### Scenario: A condition that stops nothing says so

- **WHEN** a seat's `seat:<id>:decrypt` is open, and it is #171's read-cleared kind, which stops
  nothing by itself
- **THEN** the listing names the seat, says the condition stops nothing, and says a passing read
  clears it

#### Scenario: One cure met by several Igors reads as one condition

- **WHEN** five Igors have met the same cure key
- **THEN** the listing shows one condition, with one count

#### Scenario: The listing says when the probe is due

- **WHEN** an open condition that clears by a probe is listed
- **THEN** the instant its next probe is due is shown

#### Scenario: A condition with no probe says what clears it

- **WHEN** a read-cleared condition is listed
- **THEN** the listing shows no probe time, and says a passing read clears it

#### Scenario: A refused App credential says a minted token clears it

- **WHEN** a condition on the Igor's refused GitHub App credential is open
- **THEN** the listing shows no probe time, and says a token minted again clears it

#### Scenario: A sudoers condition says a passing check clears it

- **WHEN** #175's condition `instance:dev@host-a:sudoers` is open
- **THEN** the listing shows its count and no probe time, and says a passing check at the start
  of a cycle on `host-a` clears it

#### Scenario: A seat's refused credential shows what budget reporting shows

- **WHEN** a seat's refused-credential condition is open
- **THEN** the listing shows the same count and probe time that budget reporting prints for it

#### Scenario: Reading changes nothing

- **WHEN** an operator reads the listing
- **THEN** every condition is in the state it was in, with the same count and the same cooldown

#### Scenario: Nothing open reads as nothing open

- **WHEN** no condition is open
- **THEN** the listing says so
- **AND** that is distinct from a listing that could not be read

#### Scenario: A spec-check condition says a passing check at a cycle's start clears it

- **WHEN** `instance:dev@host-a:spec-check` is open
- **THEN** the listing shows its count and no probe time, and says that a cycle on `host-a`
  that starts by finding spec-check's script and an `openspec` new enough clears it

#### Scenario: A drafts condition says a changed role file clears it

- **WHEN** a role's drafts condition is open
- **THEN** the listing shows no probe time, and says that the Igor's next read of a changed file
  for the role clears it

#### Scenario: A state-directory condition says a writable state directory clears it

- **WHEN** `instance:dev@host-a:state-dir` is open
- **THEN** the listing shows its count and no probe time, and says that a cycle on `host-a`
  that starts by writing to its held store clears it
