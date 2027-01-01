## Purpose

Run each role as one `igor serve` process at a time, whose throughput comes from the workers it
runs at once: up to the role's `workers`, each in a worker slot of its own and on a seat of its
own. Keep a second process of the role, started by mistake, from working beside the first, and
have a process that starts after a crash or a restart adopt or give back every claim its
predecessor left.

## ADDED Requirements

### Requirement: One process serves a role at a time

At most one `igor serve` process SHALL serve a role at any moment, and no other `igor serve`
process of the role SHALL claim, publish or post for its items. Different roles MAY run on
different hosts.

#### Scenario: A second process of a served role does not serve

- **WHEN** `igor serve backend` starts on host B while a process on host A serves `backend`
- **THEN** the process on B exits with status 78 before its first cycle
- **AND** the process on A goes on serving

#### Scenario: Two roles on two hosts both serve

- **WHEN** `igor serve backend` runs on host A and `igor serve frontend` on host B
- **THEN** both serve, each its own role

### Requirement: A serving process rewrites its serving record every 5 minutes

A serving process SHALL keep its role's serving record on the state branch: a start id picked at
random at each start, a counter, its host name and process id, and its lock directory's id. It
SHALL rewrite it, raising the counter, every 5 minutes, from a timer that runs whatever the poll
interval, cycle and workers.

#### Scenario: The record is rewritten while a long worker runs

- **WHEN** a worker runs for an hour
- **THEN** the serving record's counter rises every 5 minutes while it runs

#### Scenario: A slow poll interval does not slow the record

- **WHEN** a role's poll interval is 30 minutes
- **THEN** its serving process still rewrites the record every 5 minutes

#### Scenario: A write that finds its own record is sent again

- **WHEN** a serving process's conditional write fails, and the record still names its own start
  id, as after an earlier write of its own landed late
- **THEN** it writes again and goes on serving

#### Scenario: A record that is gone is written again

- **WHEN** a serving process finds its role's serving record absent, as after the state branch was
  deleted
- **THEN** it writes the record again and goes on serving

### Requirement: A record write lands only on the branch as it was read

A process SHALL write the serving record as a commit that GitHub accepts only while the head of
the state branch is still the commit at which the process read the record. The write SHALL NOT
create the branch: where the branch is gone, the process SHALL first create it from a new root
commit that holds no serving record. A write that lands late could otherwise put an ended process
back in the record while another serves.

#### Scenario: A write that creates the record does not land late

- **WHEN** a process sends the write that creates its role's serving record and gets no answer,
  another process writes the record, and the record is then lost
- **THEN** GitHub refuses the first write whenever it arrives

#### Scenario: Two processes create the record

- **WHEN** two processes that found no record both send the write that creates it, one write
  lands, and the record is lost before the other arrives
- **THEN** GitHub refuses the other write

#### Scenario: A deleted branch does not let an old write land

- **WHEN** the state branch is deleted and created again while a record write is on its way
- **THEN** GitHub refuses that write

### Requirement: A refused record write is tried again at most four times

Where GitHub refuses a serving-record write because another commit landed first, the process SHALL
read the branch again. Where the record still allows the write under this capability's other
requirements, it SHALL send a new one after a short random wait, up to four times. If the last is
refused too, a serving or stopped process SHALL try again at its next 5-minute firing, and a
starting process SHALL exit with status 1.

#### Scenario: Another role's push comes first once

- **WHEN** another role's commit lands between a serving process's read of the branch and its
  record write, which is refused
- **THEN** the process reads the branch again and writes again, without waiting for its next
  5-minute firing

#### Scenario: Other pushes come first every time

- **WHEN** a serving process's record write and its four further tries are all refused because
  other commits landed first
- **THEN** it goes on serving and writes again at its next 5-minute firing, unless its last landed
  write is by then 20 minutes old

### Requirement: A lost race is told from other refusals by the head

Where GitHub refuses a serving-record write, the process SHALL read the head of the state branch
again. It SHALL treat the write as refused because another commit landed first only where that
head is not the commit the write expected. It SHALL NOT decide this from the kind of error,
because GitHub gives a lost race the type `FORBIDDEN`, which a missing permission can have too.

#### Scenario: A lost race is not a missing permission

- **WHEN** a serving-record write is refused with the type `FORBIDDEN`, and the head read again is
  another role's commit
- **THEN** the process tries the write again under *A refused record write is tried again at most
  four times*, and reports neither a missing permission nor a refused credential

#### Scenario: A refusal on an unmoved branch is not tried again at once

- **WHEN** a serving-record write is refused, and the head read again is still the commit the
  write expected, as when the App has lost its permission to write
- **THEN** a serving or stopped process waits for its next 5-minute firing, and a starting process
  exits with status 1

### Requirement: A serving process another has replaced stops at once

Where a serving process finds that its role's serving record names another start id, it SHALL stop
every worker at once, post nothing, and exit with status 1, because another process has taken over
the role.

#### Scenario: A record another process wrote displaces this one

- **WHEN** a serving process's conditional write fails, and the record names another start id
- **THEN** the process stops every worker at once, posts nothing, and exits with status 1

### Requirement: The serving record's timings are fixed in code

The 5 minutes between serving-record writes, the 20 minutes without a landed write after which a
serving process stops its workers, and the 30 minutes a starting process watches SHALL be fixed in
code. No role file or other configuration SHALL set them, an exception to `role-config`'s *Timing
values are configurable with stated defaults*, because the startup guard is safe only where every
process of the role uses the same timings.

#### Scenario: A role cannot change the serving record's timings

- **WHEN** a role file sets every interval it can
- **THEN** its process still writes the record every 5 minutes, stops its workers 20 minutes after
  its last landed write, and, unless *A process restarted from its own checkout takes over at
  once* applies, watches for 30 minutes before it takes over

### Requirement: A starting process first takes its role's lock

Before it reads the serving record, a starting process SHALL take its role's lock, which the
operating system releases when its holder ends. Where it cannot take the lock, it SHALL exit with
status 78. The lock SHALL be in a *lock directory*, which has an id of its own. Each local clone
of the lore repository SHALL have its own lock directory, on storage that outlives a restart and
that no worker user can write.

#### Scenario: A second process from the same checkout is refused at once

- **WHEN** a person runs `igor serve backend` from the lore checkout the unit `igor@backend`
  serves from, while it serves
- **THEN** the process cannot take the role's lock and exits with status 78 at once

#### Scenario: A recreated container keeps its lock directory

- **WHEN** the container serving `backend` is recreated with the same volumes, as in an upgrade
- **THEN** the new process finds the lock directory its predecessor's record names

#### Scenario: A worker cannot change the lock directory

- **WHEN** a worker running as a worker user tries to write in the lock directory
- **THEN** the write is refused

### Requirement: A starting process refuses to start beside a live process of its role

Before its first cycle, a starting process SHALL watch the serving record for 30 minutes, unless
*A process restarted from its own checkout takes over at once* applies. Where a process with
another lock directory rewrites or creates the record, the starting process SHALL exit with status
78, naming the writer's host, process id and start id. Where the record disappears, it SHALL exit
with status 1.

#### Scenario: A live process on another host is found by its record

- **WHEN** `igor serve backend` starts on host B while a process on host A serves `backend`
- **THEN** within 30 minutes it sees the record's counter rise, logs host A's name, the serving process's start id and
  the other process's id, and exits with status 78

#### Scenario: A record left by a crash on another host is taken over

- **WHEN** the process serving `backend` on host A crashed, and `igor serve backend` starts on
  host B
- **THEN** after 30 minutes with no change to the record, the process on B takes over

#### Scenario: Different poll intervals do not change the watch

- **WHEN** a process polling every 10 minutes starts on host B while a process on host A,
  polling every 30, serves its role
- **THEN** within 30 minutes it sees the record's counter rise, and exits with status 78

#### Scenario: A record lost during the watch restarts the watch

- **WHEN** the serving record disappears while a starting process watches it
- **THEN** the process exits with status 1, not 78
- **AND** its supervisor starts it again to watch afresh

### Requirement: A process takes over its role with one conditional write

A starting process SHALL take over its role by writing the serving record with its own start id.
It SHALL send that write only while the record is as it found it when it started, absent included,
or names its own lock directory. It SHALL NOT discover, triage or claim before it has taken over.

#### Scenario: Two processes started together

- **WHEN** two processes of one role, on two hosts, start within the same minute and watch the
  same record
- **THEN** one takeover write lands, and the other process's write fails and it exits with
  status 78

#### Scenario: Another role's write to the branch does not end a takeover

- **WHEN** a takeover write is refused because another role's process wrote to the state branch,
  and the role's own record is unchanged
- **THEN** the process reads the branch again and tries the takeover again

#### Scenario: Nothing is claimed during the watch

- **WHEN** a starting process is watching the record
- **THEN** it runs no discovery, triage or claim

### Requirement: A process that cannot take over exits

Where a process with another lock directory has written the serving record since a starting
process first read it, that starting process SHALL exit with status 78. Where a record it had
found is gone, the record cannot be read, its takeover write gets no answer, or no further try of
a refused write is allowed, it SHALL exit with status 1, so that its supervisor starts it again.

#### Scenario: GitHub does not answer a starting process

- **WHEN** a starting process cannot read its role's serving record, or its takeover write gets
  no answer
- **THEN** it exits with status 1, and its supervisor starts it again

#### Scenario: Other pushes come first at every try of a takeover

- **WHEN** a starting process's takeover write and its four further tries are all refused because
  other roles' commits landed first
- **THEN** it exits with status 1, not 78, and its supervisor starts it again

### Requirement: A process restarted from its own checkout takes over at once

Where the serving record names the starting process's own lock directory, and the process holds
that directory's role lock, it SHALL take over without watching, because the record's writer held
that lock while it lived and so has ended. This SHALL hold at every read before it takes over, so
a record its predecessor wrote late does not make it refuse.

#### Scenario: A crash restarted by systemd

- **WHEN** the process serving `backend` crashes and systemd starts `igor@backend` again on the
  same host
- **THEN** the new process takes over before its first cycle, without waiting 30 minutes

#### Scenario: A crashed process's last write lands after its restart

- **WHEN** a process crashes with a record write on its way, and that write lands after the
  process restarted from the same checkout has read the record
- **THEN** the restarted process reads the record again, finds its own lock directory in it, and
  takes over
- **AND** it does not exit with status 78

#### Scenario: Another checkout on the same host is another lock directory

- **WHEN** `igor serve backend` starts from a second lore checkout on the host where a process
  serves `backend` from the first
- **THEN** its lock directory differs from the record's, and it watches the record as a process
  on another host does

### Requirement: A serving process that cannot rewrite its record stops its workers

Where a serving process's last landed record write was sent 20 minutes ago, it SHALL stop every
worker at once, post nothing and leave its claims. It SHALL stay up as a *stopped process*,
keeping its role's lock and its start id. A serving process SHALL check that write's age at every
timer firing and before every claim, publication, post or other write to the state branch, on a
clock that counts time the host was suspended.

#### Scenario: GitHub does not answer for 20 minutes

- **WHEN** every record write fails for 20 minutes while three workers run
- **THEN** the process stops all three workers, leaves their items labelled with nothing posted,
  and stays up

#### Scenario: A process that cannot rewrite its serving record still stops

- **WHEN** GitHub has refused the Igor's own credential for 20 minutes, so every write of the
  serving record has failed, and a condition (`stuck-conditions`' record of a fault that stops new
  work) is open on that credential
- **THEN** the process stops its workers and stays up
- **AND** it stops them because the record has gone 20 minutes without a landed write, not because
  the condition is open, since this condition alone stops only new work

#### Scenario: A paused process resumes

- **WHEN** a serving process resumes after a pause longer than 20 minutes
- **THEN** it stops its workers before it claims, publishes or posts anything, or saves the
  watermark of the cycle the pause interrupted
- **AND** it reads the record as a stopped process does, and exits with status 1 where another
  process has taken over

#### Scenario: A long cycle does not delay the check

- **WHEN** a cycle's triage takes longer than 20 minutes while every record write fails
- **THEN** the timer stops the workers once the last landed write is 20 minutes old

### Requirement: A stopped process serves again only through its record

When it stops, and every 5 minutes after, a stopped process SHALL read its serving record. Where
the record names its own start id, it SHALL take over at once, with one record write, and then do
what any process that has taken over does. Where the record is gone or names another start id, it
SHALL exit with status 1.

#### Scenario: GitHub answers again and nobody took over

- **WHEN** a stopped process reads its serving record and it still names the process's own start
  id
- **THEN** the process takes over without a restart or a 30-minute watch
- **AND** before any new claim, it ends any process its stopped workers left running, removes
  their trees, and puts the claims they left through a takeover's checks

#### Scenario: Another process took over while this one was stopped

- **WHEN** a stopped process reads its serving record and it names another process's start id
- **THEN** it exits with status 1, having claimed, published and posted nothing since it stopped
- **AND** where its supervisor starts it again while the other process serves, that start is
  refused with status 78

#### Scenario: A stopped process still holds its lock

- **WHEN** a second process is started from the checkout of a stopped process
- **THEN** it cannot take the role's lock and exits with status 78 at once

#### Scenario: The record is gone

- **WHEN** a stopped process finds its role's serving record absent
- **THEN** it exits with status 1
- **AND** its supervisor starts a new process, which watches for 30 minutes

### Requirement: A stopped process tries again after a failed try

A stopped process whose read of the serving record or takeover write fails SHALL stay stopped
until its next 5-minute try, whether GitHub does not answer, refuses the App's credential, or
gives any other error but one. The exception is a write refused because another commit landed
first, which *A refused record write is tried again at most four times* covers.

#### Scenario: GitHub does not answer a try, or refuses the credential

- **WHEN** GitHub does not answer a stopped process's read of its serving record, or refuses the
  App's credential for it
- **THEN** the process stays up with its workers stopped, and reads the record again 5 minutes
  later

#### Scenario: A takeover write lands after the process gave up on it

- **WHEN** a stopped process's takeover write gets no answer, and lands before its next try
- **THEN** the process stays stopped until that try, finds its own start id in the record, and
  takes over

#### Scenario: The record changes between the read and the write

- **WHEN** a stopped process's takeover write is refused because the commit that landed first
  changed the record
- **THEN** the process reads the record again at once, and acts on what it now holds

### Requirement: A stopped process logs why at each cycle

A stopped process SHALL go on starting a cycle at each poll interval. Until it has taken over
again, a cycle SHALL discover, triage and claim nothing, and SHALL log one line, of a kind cycles
already log. Where GitHub refuses the App's credential, it is the line naming the refused
identity. Otherwise it is a failed cycle's line, saying that the workers are stopped because the
serving record cannot be rewritten, and the error the last try ended with.

#### Scenario: A refused credential is named at each cycle

- **WHEN** a process is stopped because GitHub refuses its App's credential
- **THEN** each cycle claims nothing and logs which identity was refused, as `surface-adapter`'s
  *A credential refused mid-run stops new work and recovers* has it
- **AND** the process takes work again once GitHub issues the App a token again and its takeover
  write lands. No item is claimed to test the credential

#### Scenario: An outage is named at each cycle

- **WHEN** a process is stopped because GitHub does not answer
- **THEN** each cycle logs that the workers are stopped, that the serving record cannot be
  rewritten, and the error GitHub's last read or write ended with

### Requirement: A process asked to stop exits when it cannot write

A process asked to stop SHALL go on rewriting its serving record until its last run ends. Where it
stops its workers meanwhile because it cannot rewrite the record, it SHALL exit instead of staying
up as a stopped process, because it was asked to end. A stopped process that is asked to stop
SHALL exit at once.

#### Scenario: GitHub does not answer during a shutdown

- **WHEN** `igor serve` is sent SIGTERM while two workers run, and every record write then fails
  for 20 minutes
- **THEN** the process stops both workers, posts nothing, leaves their claims, and exits
- **AND** the next process to take over the role adopts those claims

#### Scenario: A stopped process is asked to stop

- **WHEN** a stopped process is sent SIGTERM
- **THEN** it exits at once, without trying to take over again

### Requirement: A process that takes over adopts or gives back every claim of its role

After taking over, before new claims, the process SHALL put every *left claim* (*A left claim is
told by its label and claim message*) through an ordinary cycle's checks, in its order. Where the
Igor has an open pull request for the item, it SHALL make a catch-up's checks and, if they pass,
update that pull request and give the claim back. Otherwise it SHALL make a new item's checks and,
if they pass, work it under a fresh claim message. If a check rules it out, it SHALL give the claim
back.

#### Scenario: A claimed item with no pull request is worked again

- **WHEN** a process takes over and an issue carries `igor:backend`, which the Igor added, with no
  pull request, and triage proceeds
- **THEN** the process posts a fresh claim message and works the issue

#### Scenario: A claimed item whose pull request is open is caught up

- **WHEN** a process takes over and an issue carrying the Igor's own `igor:backend` has the Igor's
  open pull request
- **THEN** the process brings that pull request up to date where it no longer merges, and gives
  the claim back

#### Scenario: A claim triage now refuses is given back out loud

- **WHEN** a process takes over and triage now skips an issue carrying the Igor's own
  `igor:backend`
- **THEN** the process gives the claim back with a comment saying why

#### Scenario: A claim below the watermark is still found

- **WHEN** an issue carrying the Igor's own `igor:backend` was last updated before the source's
  watermark
- **THEN** the process taking over still finds and adopts it

#### Scenario: A label is left after a handoff nobody answered

- **WHEN** the Igor posts a handoff that defers an issue and fails to remove its own `igor:backend`,
  nobody answers the handoff, and another process then takes over
- **THEN** that process gives the claim back with a comment that names the handoff, makes no model
  call about the issue and does not work it

#### Scenario: A label is left after a conflict nobody answered

- **WHEN** the Igor hands back a conflict on its open pull request for an issue and fails to remove
  its own `igor:backend`, nobody answers the handoff, and another process then takes over
- **THEN** that process gives the claim back with a comment that names the handoff, and does not
  update the pull request

#### Scenario: A label is left after a close nobody answered

- **WHEN** the Igor's pull request for an issue is closed without merging while the issue still
  carries the Igor's own `igor:backend`, and a process takes over before anybody answers that close.
  By #141's *A pull request closed without merging defers its item, and asks why*, the close defers
  the issue
- **THEN** the process gives the claim back with a comment that names the closed pull request, makes
  no model call about the issue and does not work it

#### Scenario: A left claim's repository was made private

- **WHEN** a person labelled an issue `igor:backend`, the Igor claimed it and its process crashed,
  the issue's repository is then made private while the lore store is public, and a process takes
  over
- **THEN** the process posts the handoff of #220's *Igor lets go of an item less visible than the
  store* on the issue and removes the label, though a person added it
- **AND** it neither triages nor works the issue

### Requirement: A left claim is kept where a check decides nothing

Where a check of a left claim can neither pass the item nor rule it out, as when a read gets no
answer or no seat can pay for the triage call, the process SHALL keep the claim and SHALL NOT work
the item. Its next cycle SHALL put the item through the checks again, still as a left claim. The
process SHALL go on to other items, unless the failure would end an ordinary cycle; then it SHALL
keep every claim not yet checked.

#### Scenario: The item's comments cannot be read

- **WHEN** a process takes over, and GitHub does not answer its read of the comments of an issue
  that carries the Igor's own `igor:backend`
- **THEN** the label stays, and the process posts nothing on the issue and does not work it
- **AND** its next cycle reads the comments again, and works the issue or gives the claim back

### Requirement: A left claim is told by its label and claim message

Where the Igor itself set an open item's holder entry (`igor:<role>`), the item SHALL count as a
left claim. Where a person set the entry, the item SHALL count as a left claim only if the Igor
has claimed it since and has not given that claim up, as *A claim on a handed-over item is read
from the Igor's messages* tells it. A process that takes over SHALL adopt no other item.

#### Scenario: A handed-over item left by a crash is adopted

- **WHEN** a person adds `igor:backend` to an issue, the Igor posts its claim message and starts
  work, its process crashes, and another process takes over
- **THEN** that process works the issue again or gives it back with a comment

#### Scenario: A hand-over no Igor has claimed is not adopted

- **WHEN** a process takes over and a person added `igor:backend` to an issue on which the Igor
  has posted no claim message since
- **THEN** the process does not adopt the issue, and handles it as any hand-over

### Requirement: A claim on a handed-over item is read from the Igor's messages

The Igor SHALL count as having claimed an item a person handed over where it posted a claim
message after the person set the holder entry. A claim message for a catch-up of its own pull
request SHALL NOT count, because it answers no hand-over. The claim SHALL count as given up where
a later message of the Igor's gives it up, even if removing the holder entry then failed, or where
the claim is lost as `work-claiming` defines it.

#### Scenario: A lost claim on a handed-over item is not adopted

- **WHEN** the Igor posts its claim message on an issue a person labelled `igor:backend`, the
  claim is lost to another party, the process crashes before it gives the claim up, and another
  process takes over while that party still holds the issue
- **THEN** the process does not adopt the issue, and the person's label stays

#### Scenario: A claim that was given up is not adopted again

- **WHEN** a person labels an issue, the Igor posts its claim message and later a handoff there,
  and a process then takes over
- **THEN** the process does not adopt the issue

#### Scenario: A catch-up is not a claim of the hand-over

- **WHEN** a person labels an issue that has the Igor's open pull request, the process crashes
  while it brings that pull request up to date, and another process takes over
- **THEN** the process does not adopt the issue, and the hand-over still waits for the pull
  request to close, as `work-claiming`'s *An item handed to an Igor waits for work already in
  flight* has it

### Requirement: Giving back a left claim keeps a person's label

The process SHALL give a left claim back with a comment saying why. As an exception to
`work-claiming`'s *A claim that cannot be kept is given back, out loud*, it SHALL NOT remove a
holder entry a person set, except at a stop or where the item's repository is less visible than the
lore store. The comment SHALL say that removing the label and adding it again hands the item over
again. The label left on SHALL start no work, because the Igor's claim message already answered that
hand-over.

#### Scenario: Triage refuses a handed-over item at takeover

- **WHEN** a process takes over, and triage skips an issue that a person labelled `igor:backend`
  and the Igor had claimed
- **THEN** the process comments why it gives the issue back and how to hand it over again
- **AND** the label stays, and no later cycle takes it for a new hand-over

### Requirement: A stop said while no process served the role is answered at adoption

In place of an ordinary cycle's check for a stop, the process SHALL first look for one directed at
the Igor and said after the Igor's latest claim message on the item. Unless a go-ahead lifted it, as
`work-claiming` says one can, the process SHALL NOT work the item, and SHALL take the Igor off its
holder field, whoever put it there, and post a stop receipt. As an exception to `work-claiming`, the
cooldown's end SHALL NOT lift such a stop, because nobody has answered it yet.

#### Scenario: A stop said while the role was down

- **WHEN** a person says stop on an issue carrying the Igor's own `igor:backend` while no process
  serves `backend`, and a process then takes over
- **THEN** the process does not work the issue, removes `igor:backend` and posts a stop receipt

#### Scenario: A stop from before the claim does not count

- **WHEN** somebody says stop on an issue, a person then adds `igor:backend` again, the Igor claims
  the issue and its process crashes, and another process takes over before the cooldown has run out
- **THEN** that process does not count the stop, though an ordinary cycle's check still would, and
  the issue goes through the other checks

#### Scenario: A stop that was lifted does not hold the item back

- **WHEN** a person says stop on an issue carrying the Igor's own `igor:backend` while no process
  serves `backend`, and a go-ahead said after it lifts the stop, before a process takes over
- **THEN** the process adopts the issue as it does one with no stop

#### Scenario: A go-ahead does not lift a stop on a handed-over item

- **WHEN** the Igor has claimed an issue a person labelled `igor:backend`, a person says stop
  there while no process serves `backend`, another person says go ahead, and a process then takes
  over
- **THEN** the process does not work the issue, removes the label and posts a stop receipt

### Requirement: A role's workers run at once, each in a slot of its own

A serving process SHALL run up to its role's `workers` workers at once, in worker slots numbered
from 1, each on a different item. A cycle SHALL hand the items it would claim, in the order it would
claim them, to free slots, without waiting for a worker to finish. An item that finds no free slot
or seat SHALL NOT be claimed (`work-discovery` keeps the watermark below it); an adopted one SHALL
stay claimed, unless let go (#220), and be worked before any new one as slots and seats free up.

#### Scenario: More items than slots

- **WHEN** a role with `workers: 2` has three items triage proceeds on, and no worker is running
- **THEN** the cycle claims the first two and starts a worker on each, and leaves the third
  unclaimed for a later cycle

#### Scenario: An adopted item waits for a slot, not given back

- **WHEN** a process with `workers: 1` takes over three claims its predecessor left, and triage
  proceeds on all three
- **THEN** it works the first, keeps the other two claimed, and works each as the slot frees,
  before claiming any new item

#### Scenario: A cycle runs while workers run

- **WHEN** a cycle starts while two workers of the role are still running
- **THEN** it runs, and hands new items only to the free slots

#### Scenario: One worker by default

- **WHEN** a role does not set `workers`
- **THEN** its process runs one worker at a time

### Requirement: Shutdown leaves waiting adopted items to the next process

A process asked to stop SHALL start no adopted item that still waits for a slot or a seat, and SHALL
put no left claim it kept through the checks again. As an exception to `graceful-handoff`'s *An Igor
never goes silent on a claimed item*, it SHALL leave the claims on such items in place and post
nothing there, because the next process to take over finds left claims and adopts them or gives them
back.

#### Scenario: An adopted item still waits at shutdown

- **WHEN** `igor serve` is sent SIGTERM while an adopted item waits for a slot
- **THEN** the process does not start it when a slot frees, and its label stays with nothing
  posted
- **AND** the next process to take over the role adopts it or gives it back

### Requirement: An item a worker holds is passed over, and a stop on it reaches that worker

A cycle SHALL pass over, before triage, each item a worker of the process is working and each
adopted item that waits for a slot or a seat. A stop on an item being worked SHALL be answered by
the run working it, at its next check for a stop, not by the cycle, and the other workers SHALL go
on. On a stop on an adopted item that waits, the process SHALL take the Igor off its holder field,
whoever put it there, and post a stop receipt.

#### Scenario: A cycle meets an item a worker holds

- **WHEN** a cycle's discovery returns an item a worker of the process is working
- **THEN** the cycle neither triages nor claims it

#### Scenario: A stop on an adopted item that waits for a slot

- **WHEN** a person says stop on an adopted item that no worker has started
- **THEN** no cycle triages the item, and the process removes the Igor's holder entry from the
  item and posts a stop receipt

#### Scenario: A stop on one of three running items

- **WHEN** a person says stop on the item in slot 2 while slots 1 and 3 work other items
- **THEN** slot 2's run halts and posts the stop receipt, and slots 1 and 3 go on
- **AND** the cycle posts no stop receipt for that item

### Requirement: Running workers do not share a seat

For each item, the budget gate SHALL pass over every seat a running worker of the process spends
from, and choose among the others as it otherwise would. Where the organization declares seats and
none remains, the item SHALL NOT be claimed. Triage's model call is no worker, so the gate chooses
its seat with busy seats included.

#### Scenario: Three slots and two seats

- **WHEN** a role with `workers: 3` draws on two seats, and two workers are running, one on each
- **THEN** the cycle claims no further item until a worker ends

#### Scenario: A busy seat is passed over

- **WHEN** one of a role's two seats runs a worker of the role, and the other has headroom
- **THEN** the next item's worker spends from the other seat

#### Scenario: Triage may spend from a busy seat

- **WHEN** both of a role's seats run a worker of the role, and a cycle triages an item
- **THEN** triage's model call spends from the seat the budget gate would choose with no workers
  running

### Requirement: A state write names the version its content came from

A process that reads a state file in order to change it SHALL read the file's content and its version
together, and send that version with its write, so that GitHub refuses the write where the file has
changed since.

#### Scenario: Another role writes a file between a process's read and its write

- **WHEN** the `backend` process has read `deferred.json`, which every role writes, and the `frontend`
  process records a deferral there before `backend` sends its write
- **THEN** that write is refused, and after `backend` writes again the file holds both roles' changes

### Requirement: A state write refused because the branch moved is retried

Where GitHub refuses a write because the file has changed since it was read, or because another write
to the state branch landed at the same moment, the process SHALL read the file again, apply its own
change to the new content, and write again. A write refused five times fails, as one refused for any
other reason does. None of this covers the serving record, which *A refused record write is tried
again at most four times* covers.

#### Scenario: Two roles write state at once

- **WHEN** a write by the `backend` process is refused because the `frontend` process wrote to the
  state branch first
- **THEN** the `backend` process writes again, and both writes' changes are on the branch

#### Scenario: Two workers of one process record their runs at once

- **WHEN** the runs in slots 1 and 2 end together and both record their outcomes
- **THEN** both outcomes are on the state branch

### Requirement: Every worker is kept apart and can be ended

An `igor serve` worker, wherever it runs, SHALL be kept from every other worker of its own role:
from that worker's tree, outbox and processes. This extends #175's *The worker runs as a
separate, unprivileged user*, which keeps a worker from the Igor's credentials and from another
role's worker. The process SHALL be
able to end a worker's run and everything that run started, as *A kill reaches the worker's
whole process tree* requires.

#### Scenario: A worker cannot reach another worker of its role

- **WHEN** two workers of one role run at once
- **THEN** neither can read the other's tree or outbox, or see or signal its processes

#### Scenario: A worker cannot reach Igor's credentials

- **WHEN** a worker runs
- **THEN** it cannot read the GitHub App's private key or any token the process holds

#### Scenario: Ending a run ends what it started

- **WHEN** the process ends a worker's run while a build the worker started is still running
- **THEN** the worker and the build both end, and the role's other workers go on

### Requirement: A tree's name carries its role, slot and lock directory

On the process's own host, an `igor serve` tree's name SHALL carry its role, slot and lock
directory id. After taking over, an `igor serve` process SHALL remove every tree named for its
role and lock directory, with its outbox (its worker's files for the Igor) and every other
directory Igor made beside it, whatever its age. Every other tree, including those `igor run`
made, SHALL be left to the sweep at the abandoned-tree threshold; `igor run` SHALL name its trees
with no lock directory id.

#### Scenario: Trees a crash left are removed at once

- **WHEN** a process takes over after a crash that left trees for slots 1 and 2 of its role
- **THEN** it removes both, with the outbox beside each, before its first
  cycle

#### Scenario: Trees named for another lock directory are left to the age sweep

- **WHEN** a process takes over while trees of its role named for another lock directory exist,
  as when a process from another checkout on the host served the role before
- **THEN** it does not remove them, and the age-based sweep reclaims them once they are older
  than its threshold

#### Scenario: Another role's trees are left alone

- **WHEN** a process of `backend` takes over on a host where `frontend` is working a tree
- **THEN** the `frontend` tree is left in place

#### Scenario: A run's tree is left at takeover

- **WHEN** a process of `backend` takes over from its own checkout while `igor run backend` works
  a tree there
- **THEN** the run's tree is left in place, for the sweep at the abandoned-tree threshold

### Requirement: On its own host, each worker slot runs as a worker user of its own

An `igor serve` worker on the process's own host SHALL meet *Every worker is kept apart and can be
ended* this way. Slot 1 SHALL run as #175's `igor-worker-<role>` and slot `k`, for `k` of 2 and
above, as `igor-worker-<role>-<k>`, created and checked as slot 1's user is, with the same rights.
The Unix user that runs `igor serve` SHALL be in every slot's group. Each slot's tree and outbox
SHALL take that slot user's group, and killing one slot user's processes SHALL reach no other
slot's.

#### Scenario: Two slots run as two users

- **WHEN** slots 1 and 2 of role `dev` run workers at once
- **THEN** they run as `igor-worker-dev` and `igor-worker-dev-2`
- **AND** neither can read the other's tree or see the other's processes

#### Scenario: Killing one slot's worker leaves the other running

- **WHEN** the worker in slot 2 is killed
- **THEN** every process of `igor-worker-dev-2` ends, and the worker in slot 1 goes on

### Requirement: A process that takes over ends its predecessor's surviving workers

After taking over, and before removing any tree or starting a worker, the process SHALL end every
worker of its role still running on its host, with everything that worker started, by killing
every process of each of the role's worker users, slots above the current `workers` included.
Without this, the workers of a hand-run `igor serve` killed with SIGKILL would go on spending
seats.

#### Scenario: A lowered `workers` leaves no worker behind

- **WHEN** a process whose role set `workers: 4` is killed with four workers running, and starts
  again with `workers: 2`
- **THEN** the new process ends all four

#### Scenario: Workers a killed process left are ended

- **WHEN** a hand-run `igor serve` is killed with SIGKILL while two workers run, and is started
  again from the same checkout
- **THEN** the new process ends both workers, and every process they started, before it removes
  their trees or starts a worker of its own

### Requirement: `igor run` keeps no serving record and takes no serving lock

`igor run` SHALL neither write nor read its role's serving record, SHALL NOT take the serving
lock (its role's lock in the lock directory), and SHALL run one worker at a time, whatever `workers`. It
SHALL claim by its role's label, as a serving process does. A lock a run holds for its own
files, as #174 gives it, is not the serving lock.

#### Scenario: A run beside a served role starts

- **WHEN** a person runs `igor run backend` while a process serves `backend`
- **THEN** the run starts, and the serving process goes on serving

#### Scenario: A run works one item at a time

- **WHEN** a person runs `igor run backend` for a role that sets `workers: 3`
- **THEN** the run starts one worker, and starts no other until that one ends
