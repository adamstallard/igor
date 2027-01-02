## ADDED Requirements

### Requirement: Three failed runs in a row hand the item back

Where a role's failed run of an item is the third in a row, or a later one, not counting those that
*Which failed runs do not count* excludes, the Igor SHALL hand the item back *deferred*: nobody
works it again until something answers (`work-triage`). It does so whether or not the runs failed
alike. Its post SHALL say that the Igor has stopped retrying, and what brings the item back. An
earlier failed run SHALL NOT defer the item, so a later cycle that finds it may try it again.

#### Scenario: The third failed run hands the item back

- **WHEN** the clone of an item's repository fails on three of a role's runs of the item in a row
- **THEN** the first two runs give the claim back, and a later cycle may claim the item again
- **AND** the third hands the item back deferred, and its post says that the Igor has stopped
  retrying and what brings the item back

#### Scenario: Different failures count together

- **WHEN** a role's runs of an item fail three times in a row: on a clone of a missing branch, on a
  disk that fills up, and on a claim that the tracker refuses
- **THEN** the third run hands the item back deferred

#### Scenario: Each role counts its own runs

- **WHEN** two of one role's runs of an item fail, and then one of another role's
- **THEN** neither role hands the item back for it

#### Scenario: A hand-back that cannot be posted defers nothing

- **WHEN** an item's third failed run in a row cannot post that it hands the item back
- **THEN** the item is not deferred, and its next failed run tries to hand it back again

### Requirement: What a failed run is

A run that took a claim, or tried to, SHALL be a *failed run* where it published nothing and either
its claim was refused or an error ended it. A run that another rule has hand its item back deferred
is not one.

#### Scenario: A claim that the tracker does not record

- **WHEN** the tracker accepts a run's claim and does not record it
- **THEN** the run is a failed run

#### Scenario: A worker that found nothing to do is no failure

- **WHEN** a run's worker finds nothing to do, and the run hands the item back deferred for that
- **THEN** the run is not a failed run

### Requirement: A third failed claim is handed back

Where a run's claim was refused, or could not be announced or verified, and the run is the item's third
failed run in a row that counts, or a later one, it SHALL hand the item back deferred. This is an
exception to *A claim that cannot be kept is given back, out loud*, by which such a run only gives the
claim back and a later cycle may try again.

#### Scenario: A claim that cannot be verified a third time

- **WHEN** an item's third failed run in a row fails after its claim message, because the tracker
  refuses a call that verifies the claim
- **THEN** the run releases the claim and hands the item back deferred

### Requirement: Failed runs defer an item whoever is at fault

As an exception to `work-triage`'s *An item handed back is not re-worked until something answers*, a
hand-back after three failed runs SHALL defer its item even where the cause is a fact about the Igor,
because an error that names no cure does not show whose fault it is.

#### Scenario: A full disk

- **WHEN** an item's third failed run in a row fails because the Igor's disk is full
- **THEN** the item is handed back deferred, and nobody works it until something answers

### Requirement: Which failed runs do not count

A failed run SHALL count unless one of these ended it:

- A call to the tracker or code host that got no answer: no status, a 5xx, a 408, a 429, or a 403 for a
  rate limit.
- A fault in the Igor's own setup for which the run recorded a cure key (`stuck-conditions`) other than
  `role:<role>:runs`.
- A stop by a person, by a condition (`stuck-conditions`) or by the Igor's process shutting down.
- A spent budget, or the loss of its item to someone else.

#### Scenario: A tracker that does not answer

- **WHEN** three of a role's runs of an item in a row end because the tracker answers a call with a 503,
  a 408 or a 429, or with a 403 that says a rate limit was exceeded
- **THEN** the item is not handed back for it

#### Scenario: A refused call counts

- **WHEN** three of a role's runs of an item in a row end because the tracker answers the claim with a
  404 or with a 403 that is not for a rate limit, or accepts the claim and does not record it
- **THEN** each counts, and the third run hands the item back

#### Scenario: A fault in the Igor's own setup

- **WHEN** three of a role's runs of an item in a row fail and record the cure key of a seat whose token
  is unset
- **THEN** none of them counts

#### Scenario: A run that was stopped

- **WHEN** three of a role's runs of an item in a row end because a person tells the Igor to stop
  working the item, a condition stops the run, the Igor's process shuts down, the run's budget runs out,
  or another Igor wins the claim
- **THEN** none of them counts

#### Scenario: A failure whose message names the tracker

- **WHEN** a run ends on an error in its working tree whose message quotes a 503 from GitHub's API
- **THEN** the run counts, because no call to the tracker or code host ended it

### Requirement: A failed clone or fetch is checked with the host

Where a clone or a fetch from the code host fails, the Igor SHALL request the repository's URL from the
code host itself, and SHALL treat the clone or fetch as a call that got no answer only where that
request gets none, because git does not report whether the code host answered. The request SHALL carry no
credential, since a refusal is an answer too.

#### Scenario: A clone during an outage of the code host

- **WHEN** a clone, or the fetch of a base branch to merge, fails, and the request for the repository's
  URL is answered with a 503 or gets no response
- **THEN** the run does not count as a failed run of the item
- **AND** it is a run that ended because the code host did not answer, so it counts
  toward *Two runs in a row that the surface failed stop a cycle*

#### Scenario: A clone that fails while the code host answers

- **WHEN** a clone fails because the disk is full or the repository is gone, and the request for the
  repository's URL is answered with a 200, a 401 or a 404
- **THEN** the run counts

### Requirement: What starts the count of failed runs again

A role's count for an item SHALL start again after a run of the role that published on the item, or
that handed it back deferred for a reason other than the count. Any other run that does not
count SHALL leave the count as it is, and so SHALL a person's answer to a hand-back.

#### Scenario: A run that published

- **WHEN** an item's runs fail twice, a later run publishes a pull request for it, and the run after
  that fails
- **THEN** that failure is the first of a new count

#### Scenario: A worker that found nothing to do

- **WHEN** an item's runs fail twice, a later run hands the item back because its worker found nothing to
  do, a person answers, and the next run fails
- **THEN** that failure is the first of a new count

#### Scenario: A run that does not count comes between

- **WHEN** an item's runs fail twice, the next run ends because the tracker does not answer, and the run
  after that fails
- **THEN** that failure is the third in a row, and the run hands the item back

#### Scenario: A person's answer cured nothing

- **WHEN** an item was handed back after three failed runs, a person's answer brings it back, and its
  next run fails
- **THEN** that run hands the item back again

### Requirement: Failed runs are counted from the execution log

Each failed run that counts SHALL leave a run row in the execution log that says it failed and names its
item, role and run. The Igor SHALL count from the log, each run once, and SHALL order a row that was
written late by the time at which its run ended. The row of a run that started no worker SHALL hold no
error text, because anyone can read the log of a public repository.

#### Scenario: The count survives a restart

- **WHEN** an item's runs fail twice, the Igor restarts, and the item's next run fails
- **THEN** that run hands the item back

#### Scenario: A row written twice counts once

- **WHEN** the row of an item's first failed run is in the log twice, and its second run fails
- **THEN** the item is not handed back, and the row counts once toward the role's pause too

#### Scenario: Rows written late

- **WHEN** an Igor cannot write the rows of an item's first two failed runs, another Igor of the role
  then publishes a pull request for the item, the two rows are written after that, and the item's next
  run fails
- **THEN** that failure is the first of a new count

#### Scenario: A row holds no error text

- **WHEN** a clone fails with a message that names a private repository's branch
- **THEN** the row that the run leaves in the execution log holds no part of the message

### Requirement: An incomplete log hands nothing back

The Igor SHALL NOT hand an item back for its failed runs while it cannot read the whole execution log,
or while a run row of the item that the same process tried to write is not in the log, because a missing
row could be that of a run that published. Its own output SHALL say that it could not count.

#### Scenario: A day of the log cannot be read

- **WHEN** an item's third run in a row fails, and the file holding one day of the execution log
  cannot be read
- **THEN** the item is not handed back, the run's row is still written, and the process's output says
  that the Igor could not count the item's failed runs

#### Scenario: The row of a run that published did not land

- **WHEN** an item's runs fail twice, a later run publishes but its row cannot be written to the log,
  and the next run of the item fails in the same process
- **THEN** the Igor tries again to write the missing row before it counts
- **AND** it does not hand the item back, whether or not the row then lands
