## ADDED Requirements

### Requirement: Only a tracker or code host failing counts as the surface failing

A run SHALL count toward *Two runs in a row that the surface failed stop a cycle*, the *outage
rule*, only where a call to the tracker or the code host got no answer. A clone SHALL count as such a
call where git's trace shows no answer, or where the request for its access token got none. No other
failure in the working tree, and no failure in the Igor's own code, SHALL count. Which surface
failed SHALL be known from the call, never from the error's wording.

#### Scenario: A working tree that cannot be provisioned is not a surface failure

- **WHEN** an item's run fails because its working tree could not be cloned onto a full disk, and
  the next item's run fails in its working tree in a different way
- **THEN** the cycle continues to the remaining items and is not recorded as failed

#### Scenario: A clone the code host does not answer is a surface failure

- **WHEN** two runs in a row fail to clone, and in each git's trace shows that the code host did not
  answer the clone's last request
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

#### Scenario: A clone the code host refuses is a working-tree failure

- **WHEN** two runs in a row fail to clone, with different messages, and in each git's trace shows
  that the code host answered the clone's last request with a 403
- **THEN** the outage rule does not end the cycle

#### Scenario: A token mint that fails inside a clone is not a surface failure

- **WHEN** two runs in a row fail to clone because the code host refused the token mint inside
  the clone, the request for the clone's access token, with different messages
- **THEN** the outage rule does not end the cycle

#### Scenario: A token mint inside a clone that gets no answer is a surface failure

- **WHEN** two runs in a row fail to clone because the code host did not answer the token mint
  inside the clone, with different messages
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

#### Scenario: A working tree that fails after the worker ran is not a surface failure

- **WHEN** two runs in a row fail after the worker ran, each because a call to its working tree
  failed
- **THEN** the cycle continues to the remaining items and is not recorded as failed

#### Scenario: A failure in the Igor's own code is not a surface failure

- **WHEN** two runs in a row fail after the worker ran, with an error that no tracker, code
  host or working-tree call threw
- **THEN** the cycle continues to the remaining items and is not recorded as failed

#### Scenario: `igor run` stops on two surface failures in a row

- **WHEN** `igor run`'s cycle meets two runs in a row that fail because a call to the tracker got
  no answer, with different messages
- **THEN** the cycle ends and the remaining items are not attempted
- **AND** neither failure counts toward setting its item down (*A failure before the worker that
  repeats sets the item down*)

#### Scenario: The source is the call, not the wording

- **WHEN** a working-tree call fails with a message that names a GitHub API error
- **THEN** the run is not a surface failure

#### Scenario: A code host that does not answer after the worker ran is a surface failure

- **WHEN** a run fails because the code host did not answer a call made after the worker ran
- **THEN** that run counts toward the two in a row

### Requirement: A call that returns no usable answer got no answer

A call to the tracker or the code host SHALL count as getting no answer where it returns no status,
a 5xx, a 408, a 429, or a 403 for a rate limit. A call that returns any other error status SHALL
count as answered and refused.

#### Scenario: A rate limit is a surface failure

- **WHEN** two runs in a row fail because a tracker call returned a 429, or a 403 that says it is
  a rate limit
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

#### Scenario: A refusal is not an outage

- **WHEN** two runs in a row fail before the worker because the tracker answered and refused a call, each with a
  403 that is neither a rate limit nor a permission the App lacks
- **THEN** the outage rule does not end the cycle
- **AND** each failure counts toward its own item's count of failures before the worker, its
  *breaker* (*A failure before the worker that repeats sets the item down*)

### Requirement: A clone's answer is read from git's trace

The Igor SHALL run each clone with git's HTTP trace on, credentials redacted in it, and read
from it the HTTP status of the clone's last request to the code host. A failed clone got no answer
where git tried to connect and that request got no status, or got a 5xx, a 408 or a 429. A
clone that fails with any other status, or before git tries to connect, SHALL count as a failure of
the working tree.

#### Scenario: A proxy's reply is not the code host's

- **WHEN** a clone goes through a proxy, the proxy answers `CONNECT` with a 200, and nothing follows
- **THEN** the trace shows no status from the code host, and the clone counts as a call the code host
  did not answer

#### Scenario: A 403 for a rate limit counts as an answer to a clone

- **WHEN** the code host refuses a clone with a 403 because of a rate limit
- **THEN** the clone counts as a failure of the working tree, although a tracker call with the same
  answer counts as unanswered, because the trace does not say what the 403 is for

#### Scenario: A clone the code host is too busy to serve got no answer

- **WHEN** a clone's last request to the code host is answered with a 503, a 408 or a 429
- **THEN** the clone counts as a call the code host did not answer

#### Scenario: The trace holds no credential

- **WHEN** a clone sends a token to the code host, and the clone fails
- **THEN** the trace the Igor reads does not hold the token

#### Scenario: A clone that cannot connect got no answer

- **WHEN** a clone fails because the code host's name does not resolve, or its port refuses the
  connection
- **THEN** git's trace shows an attempt to connect and no HTTP status, and the clone counts as a call
  the code host did not answer

#### Scenario: A clone that fails on the disk is not unanswered

- **WHEN** a clone fails because the disk is full, before git tries to connect or after the code host
  answered with a 200
- **THEN** the failure's source is the working tree

### Requirement: A clone that hears nothing is ended

The Igor SHALL end a clone that has finished connecting, TLS handshake included, and then
receives nothing for 60 seconds. A clone that cannot finish connecting SHALL be left to git's own
limit on connecting, because that limit ends it too.

#### Scenario: A code host that accepts a connection and never answers

- **WHEN** a clone connects, sends its request, and receives nothing for 60 seconds
- **THEN** the clone fails, and counts as a call the code host did not answer

#### Scenario: A code host that never finishes connecting

- **WHEN** the code host accepts a clone's connection and never completes the TLS handshake
- **THEN** git ends the clone at its own limit on connecting, and the clone counts as a call the code
  host did not answer

### Requirement: A failure before the worker is retried by default

A run *fails before the worker* when it ends in failure, thrown or returned, after its claim began
and before the worker started. That includes its *claim window*, from starting the claim to
verifying it. Unless it sets its item down, such a run SHALL be *refused*: it gives its claim back
and records no deferral, so a later cycle may take the item again.

#### Scenario: The first two identical failures are retried

- **WHEN** an item the Igor's own search found, not one a person handed over, fails to clone its working tree the same way on two consecutive runs
- **THEN** each run gives the claim back saying it will try again next cycle
- **AND** the item is claimed again next cycle

#### Scenario: A returned failure is retried like a thrown one

- **WHEN** a run's `execute` returns a failure before the worker, such as a catch-up's merge that
  fails, on two consecutive runs of an item
- **THEN** each run gives the claim back to be tried again next cycle, and neither sets the item
  down

#### Scenario: A refused run defers nothing

- **WHEN** a run fails before the worker and is refused, and its role has no set-down on the item
- **THEN** no deferral is recorded for the item in `deferred.json`, and a later cycle may work it again

### Requirement: A stopped run did not fail before the worker

A run ended before its worker started by a person's stop, by a `stuck-conditions` condition that
stops the role or its seat, by an exhausted budget, because nothing has read the usage of its
seat, or by its process stopping its workers (`role-process`) SHALL NOT count as failing before
the worker, because in each the Igor ends the run on purpose.

#### Scenario: A run a person stops is not a failure before the worker

- **WHEN** a person says stop on an item while its run is provisioning the working tree
- **THEN** the run counts toward no item's breaker, and is not one of the two runs that end a cycle

#### Scenario: A run a condition stops is not a failure before the worker

- **WHEN** a `stuck-conditions` condition stops a role, and that ends a run whose worker has not
  started
- **THEN** the run counts toward no item's breaker, and is not one of the two runs that end a cycle

#### Scenario: A run on a seat nothing has read is not a failure before the worker

- **WHEN** a run claims an item, finds that nothing has read its seat, so that the seat's usage
  is unknown, and ends before its worker starts
- **THEN** the run counts toward no item's breaker, and is not one of the two runs that end a cycle

#### Scenario: A run its process stops is not a failure before the worker

- **WHEN** a serving process stops its workers because it cannot rewrite its serving record, while a
  run is provisioning the working tree
- **THEN** the run counts toward no item's breaker, and is not one of the two runs that end a cycle

#### Scenario: A run that finds its budget spent is not a failure before the worker

- **WHEN** a run claims an item, and finds the role's budget exhausted before its worker starts
- **THEN** the run hands the item back as any run that finds the budget exhausted does, and counts
  toward no item's breaker

### Requirement: A resume for a read with no seat is no failure

A resume for a read, a run started only for the consistency read due on a pull request (*In a resume for a read, the read is
the worker*) SHALL NOT count as failing before the worker where it ends because no seat was found for
that read within the wait `two-phase-workflow` allows. A missing seat says nothing about the item.

#### Scenario: A resume for a read gets no seat

- **WHEN** a run claims an item only to run the consistency read due on its pull request, no seat is
  found for the read before the wait ends, and the run ends
- **THEN** the run counts toward no item's breaker, and is not one of the two runs that end a cycle

### Requirement: A run that lost its item did not fail before the worker

A run SHALL NOT count as failing before the worker where it stands down because the item is another's:

- another party won the claim (*A claim is verified after a settle interval*);
- another run has replaced it, after which it posts nothing and leaves the claim alone
  (`two-phase-workflow`'s *A run that another has replaced leaves the claim alone*).

#### Scenario: A run replaced during its clone counts nothing

- **WHEN** a run's host sleeps during its clone, another run takes the item over and writes its own
  work entry, and the first run then finds that entry in place of its own
- **THEN** the first run writes no `pre-worker` row, posts nothing, and leaves the claim to the other run

#### Scenario: A lost race counts nothing

- **WHEN** a role's run loses an item's claim to another Igor on three cycles in a row
- **THEN** the item is not set down, and none of the three writes a `pre-worker` row

### Requirement: The breaker counts one item's failures for one role

For each item, an Igor SHALL count, for its own role alone, the item's failures before the worker
and its refused late finishes, as *A refused late finish counts toward the breaker* defines them.
That count is the item's *breaker*. *A failure before the worker that repeats sets the item down* and
*Three identical refusals end a late finish* say what follows three identical ones in a row.

#### Scenario: Each role counts its own failures

- **WHEN** an item fails before the worker the same way twice for one role and once for another
- **THEN** neither role sets the item down

### Requirement: A failure before the worker that repeats sets the item down

Where a run's failure before the worker is the item's third identical one in a row, or a later one,
the Igor SHALL hand the item back deferred instead of refusing the run, which is to *set the item
down*. The post of a run that sets its item down, and no other post, SHALL say that the Igor has
stopped retrying, and what brings the item back.

#### Scenario: The third identical failure sets the item down

- **WHEN** an item's working tree fails to clone the same way on a third consecutive run
- **THEN** the run hands the item back deferred, saying it has stopped retrying and what brings
  the item back
- **AND** the item is not claimed next cycle

#### Scenario: A set-down's post names adding the label

- **WHEN** a run that triage chose, on an item nobody had labelled, sets the item down
- **THEN** its post says that each of these brings the item back: a person adding the `igor:<role>`
  label, and a reply or an edit by someone with write access

#### Scenario: A set-down after a bot's label offers no reply

- **WHEN** a run that started because a bot added the `igor:<role>` label sets its item down
- **THEN** its post says that a person can add the label again, and does not say that a reply brings
  the item back, as `graceful-handoff`'s *A handoff after a bot's label names a person's label* has it

#### Scenario: A repeated failure in the claim window sets the item down

- **WHEN** a tracker call in the claim window gets no answer, the same way, on three
  consecutive runs of an item, in cycles that continued to other items
- **THEN** the third run releases the claim and says the Igor has stopped retrying
- **AND** the item is not claimed next cycle

#### Scenario: The set-down is said even where the claim message never landed

- **WHEN** the third identical failure in the claim window is the failure to post the claim
  message
- **THEN** the run still posts the withdrawal, saying the Igor has stopped retrying
- **AND** it removes the role's label

#### Scenario: A catch-up's set-down keeps a person's label

- **WHEN** a catch-up on an issue whose `igor:<role>` label a person added fails before the worker
  the same way a third time in a row
- **THEN** the item is set down, and the person's label stays on it, as releasing a catch-up's
  claim leaves it

#### Scenario: A failure of `igor run --claim` counts toward the breaker

- **WHEN** an item failed before the worker the same way twice under `igor serve`, and then
  `igor run --claim` on it fails the same way
- **THEN** the `igor run --claim` run sets the item down
- **AND** its post says to run the command on the item again, as `graceful-handoff`'s *A handoff after `igor run --claim` names the command* has it
- **AND** it ends no cycle, and no `outage` row excludes its failure from the count. An `outage` row is the
  row a cycle writes when a *two-in-a-row rule* ends it: *Two runs in a row that the surface failed
  stop a cycle* or *Two identical failures before the worker on different items end the cycle*

### Requirement: A set-down is saved before it is posted

A run SHALL save its set-down in `deferred.json` before it posts it. Where the record cannot be read or
the save fails, the run SHALL be refused, since an unsaved set-down holds no item. Where the post fails
after the save, the run SHALL take the set-down out of the record and be refused. Where it
cannot be taken out, its process SHALL treat the item as not set down, and try each cycle to remove it.

#### Scenario: A set-down that cannot be saved is not announced

- **WHEN** an item's third identical failure in a row is due to set the item down, and the Igor
  cannot read `deferred.json`
- **THEN** the run is refused, no post says that the Igor has stopped retrying, and `deferred.json` stays
  as it was
- **AND** the item's next identical failure sets it down, once the record can be read and saved

#### Scenario: A set-down whose post fails is refused

- **WHEN** an item's third identical failure in a row is due to set the item down, and the post that
  would say so fails, and the record can still be written
- **THEN** the run takes its set-down out of the record and is refused, so the item is never deferred without a
  post that says so
- **AND** the item's next identical failure sets it down and posts again

#### Scenario: A failed post's set-down stays in the record

- **WHEN** a set-down's post fails, and so does the write that would take the set-down out of the record
- **THEN** the same process works the item again at a later cycle, and removes the set-down once a write
  succeeds

### Requirement: A mention's claim that gets no answer posts nothing

Where a mention started a run and the run's claim got no answer from the tracker, as *A call that returns no
usable answer got no answer* defines one, the run SHALL post nothing and SHALL NOT set its item down, whatever *A failure before the worker that repeats sets the item
down*, *A claim nobody was told of is given back silently* and *A claim that cannot be kept is given
back, out loud* say. The mention waits, as `directed-interaction` has it.

#### Scenario: A mention's third unanswered claim sets nothing down

- **WHEN** a mention's pickup of an item is the item's third run in a row in which GitHub returns the
  same HTTP 500 when the run adds the claim label, which counts as no answer, in cycles that continued to other items
- **THEN** the run posts nothing, the item is not set down, and the mention waits
- **AND** the failure counts toward the item's breaker as any other does

### Requirement: A post about a failure before the worker names it without quoting it

What a run posts for a failure before the worker, whether the run is refused or sets the item down,
SHALL name the kind of failure in plain words: where it failed, and its HTTP status or exit code
where it has one. Where the run records a cure key (*A fault in the Igor's own setup is not the item's
failure*), the post SHALL also name what would cure the fault. The post SHALL NOT quote the error message, which goes only to the Igor process's own log.

#### Scenario: The set-down post names the failure without quoting it

- **WHEN** the third identical failure is a clone that exits 128 with a message quoting a path
- **THEN** the set-down post says the working tree failed, with exit code 128
- **AND** it quotes no part of the message

#### Scenario: The failures before a set-down are named without quoting them

- **WHEN** the clone of an item the Igor's own search found, not one a person handed over, fails
  before the worker, exiting 128 with a message quoting a path, and the run is refused
- **THEN** the refusal's post says the working tree failed, with exit code 128, and that it will
  try again next cycle
- **AND** it quotes no part of the message

#### Scenario: A claim-window refusal is named in plain words

- **WHEN** a run of an item the Igor's own search found has posted its claim message, and a tracker
  call later in its claim window then
  fails with HTTP 500, the item's first such failure
- **THEN** the withdrawal it posts says the tracker failed, with HTTP 500, and that it will try
  again next cycle

#### Scenario: A failure that records a cure key names its cure

- **WHEN** an item's run fails before the worker because the environment variable
  holding the token of the run's seat is unset, and the run records a cure key for it
- **THEN** the post names the variable to set, and quotes no part of the error message

### Requirement: A claim nobody was told of is given back silently

As an exception to *A claim that cannot be kept is given back, out loud* and `graceful-handoff`'s
*An Igor never goes silent on a claimed item*, a run that makes a new claim and fails before it
sends its claim message SHALL say nothing on the item where a read of the item then finds no claim
by the role on it, unless the run sets the item down. Nobody was told of that claim, so there
is nothing to withdraw.

#### Scenario: A refused claim label leaves no comment

- **WHEN** the tracker refuses the call that adds the claim label, the item's first such failure, and
  the label is not on the item afterwards
- **THEN** the run posts nothing on the item

#### Scenario: A claim left by an earlier process is given back with a comment

- **WHEN** a process that takes over works an item its predecessor had claimed, and the run fails
  before it sends its fresh claim message
- **THEN** the run gives the claim back with a comment, since the item already says that the Igor
  holds it

#### Scenario: The Igor says so where its claim label may remain

- **WHEN** the call that adds the claim label fails without an answer, and the release that follows
  cannot confirm that the label is off the item
- **THEN** the Igor says on the item that it may still be held, and that removing the label frees it

### Requirement: One set-down per deferral

A run SHALL NOT post a set-down on an item whose set-down by its role has not lifted. It SHALL
give the claim back without one, and its post SHALL NOT say that it will try again next cycle.

#### Scenario: An item already deferred is not set down again

- **WHEN** an item's role set it down, and before the set-down lifts `igor run --claim` on the
  item fails the same way
- **THEN** the run posts no set-down, and the item stays deferred
- **AND** its post does not say that it will try again next cycle

### Requirement: Identical failures share a source and a masked message

Two failures before the worker SHALL be *identical* only where they have the same source and their
messages are the same once masked. *A failure's source is where it failed* and
*Masking replaces what varies in a failure's message* define the two.

#### Scenario: Failures that differ only in their variable parts are identical

- **WHEN** an item's clone fails three runs in a row with messages that differ only in the
  working tree's temporary path and a timestamp
- **THEN** the third run sets the item down

### Requirement: A failure's source is where it failed

A failure's source SHALL be the tracker, the code host, the working tree or the Igor's own code. A
thrown failure SHALL take the source of the call that threw it, except that a clone that
*Only a tracker or code host failing counts as the surface failing* counts SHALL take the
code host. A failure that `execute`, the part of a run that does the item's work, returns SHALL take the source of the step that failed. Any
failure these leave without a source SHALL take the Igor's own code.

#### Scenario: A returned failure carries its step's source

- **WHEN** a run's `execute` returns a failure before the worker from a step in the working tree
- **THEN** the failure's source is `tree`

#### Scenario: A returned failure with no source is the Igor's own

- **WHEN** a run's `execute` returns a failure before the worker that carries no source
- **THEN** the failure's source is `igor`

### Requirement: Masking replaces what varies in a failure's message

Masking SHALL replace item references, including an issue number in an API path; repository names;
timestamps; durations, each a number and its unit of time; temporary paths, including the
working tree's; hexadecimal identifiers; and any other sequence of four or more digits. Masking SHALL
keep a sequence of up to three digits outside these, because HTTP statuses and exit codes are that short.

#### Scenario: The same failure on two items is identical

- **WHEN** two items' clones fail with messages that differ only in each item's repository name
  and issue number
- **THEN** the two failures are identical

#### Scenario: An issue number in an API path is masked

- **WHEN** two items' tracker calls fail with messages that differ only in the issue number of the
  API path they name, such as `issues/12/labels` and `issues/431/labels`
- **THEN** the two failures are identical

#### Scenario: A Linear issue key is masked

- **WHEN** two items' tracker calls fail with messages that differ only in each item's Linear
  issue key, such as `ENG-123` and `ENG-4`
- **THEN** the two failures are identical

#### Scenario: Request ids and process ids are masked

- **WHEN** an item's clone fails three runs in a row with messages that differ only in a
  hexadecimal request id and a five-digit process id
- **THEN** the third run sets the item down

#### Scenario: Connect times are masked

- **WHEN** the code host's port refuses the connection of an item's clone in three runs in a row, in cycles
  that the outage rule does not end, with messages that differ only in the time it took,
  `after 0 ms`, `after 9 ms` and `after 141 ms`
- **THEN** the third run sets the item down

#### Scenario: Failures with different exit statuses are not identical

- **WHEN** an item's working-tree call fails before the worker twice with a message that ends
  `exit status 128`, then once with `exit status 1`, with messages otherwise the same
- **THEN** the item is not set down, and the newest failure is the first of its count

#### Scenario: A number before a word that is no unit is kept

- **WHEN** an item's tracker call fails before the worker twice with `HTTP 404 sent`, then once with
  `HTTP 500 sent`, with messages otherwise the same
- **THEN** the item is not set down: `404 s` and `500 s` are not masked as durations, because the word is
  `sent`, so the third failure differs from the first two

#### Scenario: Failures with different HTTP statuses are not identical

- **WHEN** an item's tracker call fails before the worker twice with HTTP 404, then once with
  HTTP 500, with messages otherwise the same
- **THEN** the item is not set down, and the newest failure is the first of its count

#### Scenario: Trees of different slots mask alike

- **WHEN** an item's clone fails the same way in two worker slots in turn, with messages that
  differ only in the path of each slot's working tree
- **THEN** the two failures are identical, and both count toward the item's breaker

### Requirement: Only a worker start or a different counted failure starts the count again

A role's run of the item that started the worker, whether or not it records a cure key, SHALL start
that role's count again. So SHALL a failure that counts and is not identical to the ones counted so
far, whether it is a failure before the worker or a refused late finish. An edit, a reply, and a
failure that does not count SHALL NOT: the count passes over them. So once a deferral lifts, an identical failure sets the item down again at once.

#### Scenario: A different failure starts the count again

- **WHEN** an item failed before the worker twice in one way and then once in another
- **THEN** the item is not set down, and the newest failure is the first of its count

#### Scenario: A run that started the worker starts the count again

- **WHEN** an item failed before the worker twice, then a run of it started the worker, then it
  failed before the worker in the first way again
- **THEN** the item is not set down

#### Scenario: A run that started the worker and recorded a cure key starts the count again

- **WHEN** an item fails before the worker the same way twice, then a run of it starts the worker
  and records a cure key, then it fails before the worker the first way again
- **THEN** the item is not set down

#### Scenario: A failure that does not count does not break the sequence

- **WHEN** an item fails before the worker the same way twice, then fails before the worker in a
  run that records a cure key, then fails the first way again
- **THEN** that last run sets the item down

#### Scenario: An excluded failure of another kind does not break the sequence

- **WHEN** an item fails before the worker the same way twice, then fails another way in a cycle
  the outage rule ended, then fails the first way again
- **THEN** that last run sets the item down

#### Scenario: An identical failure after the deferral lifts sets it down at once

- **WHEN** an item set down by its breaker is claimed again after its deferral lifted, and fails
  before the worker in the same way
- **THEN** that run sets it down again, without two more retries

### Requirement: The breaker's count is rebuilt from the execution log

The count SHALL be rebuilt from the execution log, `executions.ndjson` on the state branch, never
held only in memory, so it survives a restart. A count that cannot be read, including one where
any part of the log failed to read, SHALL set nothing down and end no late finish.
A run that fails is then refused, and a failed run or refused late finish still writes its row.

#### Scenario: The count survives a restart

- **WHEN** an item failed before the worker twice, the Igor restarts, and the item fails the same
  way again
- **THEN** the item is set down

#### Scenario: A count that cannot be read sets nothing down

- **WHEN** a run fails before the worker and the execution log cannot be read
- **THEN** the run is refused and the item is tried again next cycle
- **AND** the run still appends its failure's row

#### Scenario: A count that cannot be read ends no late finish

- **WHEN** a late finish is refused the same way on a third cycle in a row, and the execution log
  cannot be read
- **THEN** the breaker does not end the late finish, and a later cycle makes it again

#### Scenario: A count with one day's file unread sets nothing down

- **WHEN** a run fails before the worker and one day's file of the execution log fails to read
  while the others read
- **THEN** the run is refused and the item is tried again next cycle

### Requirement: The breaker's row holds no message text

Each failure before the worker that records no cure key SHALL append a row to the execution log
holding only: the item, role and time; the cycle, if any; the row's kind; the source (`tracker`,
`code-host`, `tree` or `igor`); any HTTP status or exit code; and an unkeyed SHA-256 of the
masked message. Every failure's full message SHALL go to the process's own log after
*Credential redaction replaces every credential the Igor knows*, and the masks SHALL run on that
redacted text.

#### Scenario: A failure's row holds no message text

- **WHEN** an item's clone fails before the worker with a message that holds a seat's token, the
  model-subscription credential the Igor gives its worker
- **THEN** the row the failure appends to the execution log, of kind `pre-worker`, holds its fields
  and fingerprint, and no part of the message
- **AND** the Igor process's own log holds the message, with `[redacted]` where the token was

#### Scenario: The masks run after redaction

- **WHEN** two failures of an item hold different seat tokens in otherwise identical messages
- **THEN** both tokens are redacted before masking, and the two failures are identical

### Requirement: A failure's run row and deferral record hold no message text

The run row and `deferred.json` record of a failure before the worker SHALL carry the plain words
its post uses, never the error message, because the state branch may be public and credential
redaction does not strip a private repository's text.

#### Scenario: The run row and deferral record hold no message text

- **WHEN** an item's clone fails before the worker with a message that names a private
  repository's file
- **THEN** the run row and, if the item is set down, its `deferred.json` record say the working
  tree failed and give the exit code, and hold no part of the message

### Requirement: An outage is not the item's failure

A failure before the worker in a cycle that the outage rule then ended, and either of the two failures that end a cycle
under *Two identical failures before the worker on different items end the cycle*, SHALL be left
out of every count made after that cycle ends.

#### Scenario: An outage does not count

- **WHEN** a run failed before the worker in a cycle that the outage rule then ended
- **THEN** that failure does not count toward the item's breaker

### Requirement: The breaker decides during the failing run

The breaker SHALL decide, and post, during the failing run, without waiting to learn whether the next
run ends the cycle. A run that is itself the second of the two that end a cycle SHALL NOT count its
failure or set its item down. A set-down posted for a failure that a later run then
makes one of the failures an ended cycle excludes SHALL stand, and lift like any other.

#### Scenario: The second surface failure is recorded and does not set its item down

- **WHEN** an item has failed before the worker twice the same way, in cycles that continued,
  and its third identical failure is a surface failure before the worker that comes right after
  another item's surface failure before the worker, so the item's failure is the second of the
  pair and the outage rule ends the cycle during its run
- **THEN** the item is not set down
- **AND** the cycle's `outage` record names both items, with each failure's source, status and
  fingerprint

#### Scenario: A set-down posted before an outage is known stands

- **WHEN** an item has failed before the worker twice the same way, in cycles that continued,
  and its third identical failure is a surface failure that the next item's surface failure
  turns into an outage
- **THEN** the third run sets the item down
- **AND** that failure does not count toward the item's breaker once the deferral lifts

#### Scenario: The run that ends the cycle does not set its item down

- **WHEN** an item has failed before the worker twice the same way, in cycles that continued,
  and its third identical failure is the second of two identical failures on different items
  in a row
- **THEN** the cycle ends, and the item is not set down

### Requirement: A cycle a two-in-a-row rule ends is recorded without message text

A cycle that the outage rule or *Two identical failures before the worker on different items end
the cycle* ends SHALL append an `outage` row naming each failure it excludes, with the fields *The
breaker's row holds no message text* lists and no message text.

#### Scenario: The cycle's record carries each failure's fields

- **WHEN** two items in a row fail to clone the same way, with a message that holds a token
- **THEN** the record of the cycle names both items, with each failure's source, exit code and
  fingerprint
- **AND** it holds no part of either message

#### Scenario: Two items failing the same way are named alone

- **WHEN** a cycle's third item fails to clone one way, and its fourth and fifth items then fail
  before the worker identically, ending the cycle
- **THEN** the `outage` row names the fourth and fifth items only

### Requirement: A fault in the Igor's own setup is not the item's failure

A failure whose run records a *cure key*, `stuck-conditions`' name for what would cure a fault in
the Igor's own setup, SHALL NOT count toward any item's breaker. One such
fault is a permission the GitHub App lacks: where the tracker or code host refuses a call for it, and
that ends a run before the worker, the run SHALL record a cure key naming the permission, scoped to the role. *A missing App permission is read from the installation*
says when a permission is missing.

#### Scenario: A failure that records a cure key does not count

- **WHEN** an item fails before the worker three times in a row, alone in its cycle each time,
  and each run records the same cure key
- **THEN** none of the three counts toward its breaker, and the item is not set down

#### Scenario: A missing App permission sets no item down

- **WHEN** the GitHub App's installation loses the permission to add the claim label while the Igor
  serves, after its start-up check passed, and items' claims are refused with a 403, until the cure
  key's `stuck-conditions` condition opens and the role takes no new items
- **THEN** each run records a cure key naming the permission, scoped to the role, none of the
  failures counts toward its item's breaker, and no item is set down

### Requirement: A missing App permission is read from the installation

Where the tracker or code host refuses a call, a clone included, with a 403 not known to be for a
rate limit, or a 404, and that ends a run before the worker, the Igor SHALL mint a new token and read
its permissions. The App lacks a permission where that token lacks one that `surface-adapter`'s
*An Igor's access is its installation's permissions* requires. Where the token lacks none, or none can
be minted, the failure SHALL count toward the item's breaker.

#### Scenario: A 403 with every permission in place is a refused call

- **WHEN** adding the claim label is refused with a 403 because the repository is archived, and a new
  token carries every permission the role requires
- **THEN** the run records no cure key, and the failure counts toward the item's breaker

#### Scenario: A 404 for a deleted item is a refused call

- **WHEN** adding the claim label is refused with a 404 because the item was deleted, and a new token
  carries every permission the role requires
- **THEN** the run records no cure key, and the failure counts toward the item's breaker

#### Scenario: A permission lost while serving is named

- **WHEN** adding the claim label is refused with a 403, and a new token's permissions lack Issues
  write
- **THEN** the run records a cure key naming Issues write, scoped to the role

#### Scenario: A clone refused for a lost permission is not the item's failure

- **WHEN** the code host answers a clone with a 403, and a new token's permissions lack Contents read
- **THEN** the run records a cure key naming Contents read, and the failure counts toward no item's
  breaker

#### Scenario: A refusal is a refused call where no token can be minted

- **WHEN** adding the claim label is refused with a 403, and minting a new token fails
- **THEN** the run records no cure key for a permission, and the failure counts toward the item's
  breaker

### Requirement: A filing refused for a missing permission has a cure key

A *filing* is the opening of an issue that a mention asked for (`directed-interaction`'s *A filing that
fails says so*). Where a refused call ends one, the Igor SHALL look for a missing permission as *A missing
App permission is read from the installation* has it do for a run. Where one is missing, the Igor SHALL
give `directed-interaction`'s *How a run doing work ends* the cure key that a run would record.

#### Scenario: A filing refused for a lost permission has a cure key

- **WHEN** GitHub refuses a filing's `createIssue` call for a mention with a 403, and a new token's permissions lack Issues write
- **THEN** the failure's cure key names Issues write, so *How a run doing work ends* takes it for a fault and
  counts a failed try for the mention
- **AND** no run row is written, and the failure counts toward no item's breaker

### Requirement: A failure that records a cure key writes a run row

A run that fails before the worker and records a cure key SHALL write a run row carrying the key and
marked `workerless`, as a run that started no worker, and no `pre-worker` row. That run row SHALL
count toward `stuck-conditions`' *A condition that recurs stops the affected scope from taking new
work* as a handoff's does, because a claim the tracker refused is not handed off and
would otherwise open no condition.

#### Scenario: A thrown failure that records a cure key writes a run row

- **WHEN** a run throws before the worker, and the throw records a cure key
- **THEN** a run row carrying the cure key and marked `workerless` is written, and no `pre-worker`
  row is

#### Scenario: Refused claims open their condition

- **WHEN** claims are refused, each run recording the same cure key, and there are as many of them
  as the number of handoffs that would open that key's condition
- **THEN** the condition opens, and the role takes no new items

#### Scenario: A probe whose run records a cure key ends on its run row

- **WHEN** the run of a probe item (*A breaker row takes no part in a probe*) fails before the worker
  and records the condition's cure key
- **THEN** the run row names the item's probe rows and ends the probe, and the failure counts as the
  condition's fault recurring

### Requirement: A breaker row takes no part in a probe

A `stuck-conditions` *probe* is the one item let through to test whether a fault has cleared, and a
*probe row* in the log records it. A `pre-worker` or `outage` row SHALL carry no probe row's
identifier and SHALL NOT end a probe, an exception to
`stuck-conditions`' *Every row of a probe item's run names its probe rows*.

#### Scenario: A probe whose run returns a failure ends on its run row

- **WHEN** a probe item's run returns a failure before the worker that records no cure key, and its
  `pre-worker` row lands before its run row
- **THEN** the probe ends on the run row and not on the `pre-worker` row

#### Scenario: A thrown failure with no cure key voids its probe

- **WHEN** a probe item's run throws before the worker, records no cure key and so writes no run row
- **THEN** its `pre-worker` row does not end the probe, and the probe row is voided

### Requirement: What lifts a set-down

A set-down SHALL lift on whatever `work-triage` accepts as an answer to a deferral, such as a reply or
an edit that *Only a writer answers a deferral* accepts. It SHALL also lift when the role's own pull request for the item merges, as every deferral does
(`work-triage`'s *A merged pull request ends earlier deferrals*), and on another role's success (*Another role's
successful run lifts a set-down*). No post or edit by an Igor SHALL lift it, nor any later run of the same role.

#### Scenario: A writer's reply lifts a set-down

- **WHEN** an item was set down by its breaker, and someone with write access then replies on it
- **THEN** the set-down lifts, and the role may claim the item again as it may any other

#### Scenario: A writer's edit lifts a set-down

- **WHEN** an item was set down by its breaker, and someone with write access then retitles it
- **THEN** the set-down lifts, and the role may claim the item again as it may any other

#### Scenario: Another role's label does not lift a set-down

- **WHEN** one role has set an item down, and another role's claim adds that role's label to it
- **THEN** the first role's set-down stays

#### Scenario: A set-down's own label removal does not lift it

- **WHEN** a person hands an item over by adding the role's label, and the role sets the item down,
  removing the label
- **THEN** at the next cycle the set-down still holds, and the item is not claimed

#### Scenario: Another role's post does not lift a set-down

- **WHEN** one role has set an item down, and another role posts its own set-down or a comment on
  the item
- **THEN** the first role's set-down stays

#### Scenario: The role's own later success does not lift its set-down

- **WHEN** a role has set an item down, and a person's `igor run --claim` for that role then opens a
  pull request for the item
- **THEN** the set-down stays, whether that pull request is open or has closed without merging
- **AND** `work-triage` decides, as for any deferred item, what the role's cycles do about the open pull
  request
- **AND** the item's count starts again, because that run started its worker

#### Scenario: A merge after a set-down lets the role claim the item again

- **WHEN** a role has set an item down, a person's `igor run --claim` for that role then opens a pull
  request for the item, the pull request is merged, and the item is open or is later reopened
- **THEN** the set-down has lifted, and the role may claim the item again as it may any other

### Requirement: Another role's successful run lifts a set-down

As an exception to `work-triage`'s *An item handed back is not re-worked until something answers* and
*Only a writer answers a deferral*, a set-down SHALL also lift once the execution log holds a run row
that is dated after the set-down and records that another role's run on the item started its worker
and produced an artifact, such as a pull request. Where the log cannot be read, no run SHALL lift the
set-down.

#### Scenario: Another role's pull request lifts a set-down

- **WHEN** one role has set an item down, and another role's run on the item then opens a pull
  request, and its run row lands in the execution log
- **THEN** the first role's set-down lifts

#### Scenario: Another role's run that produced nothing does not lift a set-down

- **WHEN** one role has set an item down, and another role's run on the item then hands it back with
  no artifact
- **THEN** the first role's set-down stays

#### Scenario: A run from before the set-down does not lift it

- **WHEN** another role's run on an item opened a pull request, and one role then sets the item down
- **THEN** the set-down stays

#### Scenario: A clean catch-up by another role does not lift a set-down

- **WHEN** one role has set an item down, and another role then brings its own pull request for the
  item up to date with a merge that needed no worker
- **THEN** the first role's set-down stays

#### Scenario: A log that cannot be read lifts nothing

- **WHEN** one role has set an item down, another role's run on it has opened a pull request, and the
  execution log cannot be read
- **THEN** the set-down stays until a cycle reads the log

### Requirement: A lifted set-down brings its item back to discovery

Where another role's successful run lifts a set-down, the role that set the item down SHALL consider
the item in each cycle, whatever discovery's watermark says, until a cycle of its `igor serve` claims
the item, or any cycle of the role skips it for a lasting reason, as *Which skips end a lifted item's
return* defines one. The row that records the other role's run updates nothing on the item, so discovery alone would miss it.

#### Scenario: The watermark has already passed the item

- **WHEN** a role's cycle skips an item it has set down and moves its watermark past it, and the
  row of another role's run that opened a pull request for the item then lands in the log
- **THEN** the first role's next cycle considers the item, although nothing has updated it since

#### Scenario: A log that becomes readable again

- **WHEN** another role's run has succeeded on an item that a role set down, the role's cycle cannot read
  the execution log and so skips the item, and its next cycle can read the log
- **THEN** that next cycle considers the item

#### Scenario: The other role's pull request closes without merging

- **WHEN** another role's pull request lifted a role's set-down on an item, the role's cycles skip the
  item because that pull request is open, and the pull request is then closed without merging
- **THEN** the role's next cycle considers the item, although the close updated nothing on it

#### Scenario: Somebody stopped the Igors on the item

- **WHEN** another role's run lifted a role's set-down on an item, the role's cycles skip the item
  because someone told the Igors to stop on it, and the stop's cooldown then ends
- **THEN** the role's next cycle considers the item, although nothing has updated it since the stop

#### Scenario: An `igor run` of the role was at work on the item

- **WHEN** another role's run lifted a role's set-down on an item, the role's cycles pass over the item
  while an `igor run` of the same role works on it, and that run ends without publishing or deferring
- **THEN** once the run no longer counts as at work, as `two-phase-workflow`'s *A run is at work until its
  entry goes or grows too old* has it, the role's next cycle considers the item, although nothing has updated it since a cycle last passed over it

#### Scenario: The budget runs out before the item is claimed

- **WHEN** a cycle considers an item whose set-down another role's run lifted, triage chooses it, and
  the budget runs out before the role claims it
- **THEN** the role's next cycle considers the item again

### Requirement: Which skips end a lifted item's return

Where *A lifted set-down brings its item back to discovery* has a role consider an item, the reason for a
skip SHALL be *lasting* only where it would still hold however much time passes and after any work under way on
the item has ended. These reasons are not lasting: an open pull request, somebody else's claim, a run
at work on the item, the cooldown after a person's stop, and a failed
read of anything the cycle needs to judge the item.

#### Scenario: Triage decides the item is not the role's work

- **WHEN** another role's run lifted a role's set-down on an item, and the role's next cycle skips the
  item because triage decides that it is not in the role's lane
- **THEN** no later cycle of the role considers the item until something updates it or a person hands it
  to the Igor

### Requirement: Two identical failures before the worker on different items end the cycle

When two runs in a row, of different items, fail before the worker identically, the cycle SHALL end
without attempting its remaining items and be recorded as failed, because a failure that different
items meet alike is not either item's own. *A refused call never pairs, and separates its
neighbours* and *A run that records a cure key neither pairs nor separates* limit which runs count.

#### Scenario: Two items failing to clone the same way end the cycle

- **WHEN** an item's working tree fails to clone, and the next item's working tree fails to clone
  the same way
- **THEN** the cycle ends, is recorded as failed, and the remaining items are not attempted
- **AND** neither failure counts toward its item's breaker

#### Scenario: Different failures that are not the surface's do not end the cycle

- **WHEN** two items in a row fail before the worker, in different ways, neither of them a
  surface failure
- **THEN** the cycle continues to the remaining items
- **AND** each failure counts toward its own item's breaker (*A failure before the worker that
  repeats sets the item down*)

#### Scenario: `igor run`'s cycle ends on two identical failures too

- **WHEN** in `igor run`'s cycle two runs in a row, of different items, fail to clone in the same way
- **THEN** that cycle ends, and the remaining items are not attempted

#### Scenario: An item alone in its cycle counts the failure

- **WHEN** a cycle runs one item, and it fails before the worker in a way every item would
- **THEN** the failure counts once toward that item's breaker

#### Scenario: Two identical failures after one unanswered run end the cycle as failed

- **WHEN** a run ends because the tracker did not answer, and the next two runs, of different items,
  fail to clone in the same way
- **THEN** the cycle ends and is recorded as failed

### Requirement: A refused call never pairs, and separates its neighbours

A *refused call* is a tracker or code-host call, made outside the working tree, that was answered and
refused. A claim that did not take, accepted by the tracker but not on the item when read back, counts
as one. In both
two-in-a-row rules, a run that a refused call ends SHALL NOT be one of the two, and SHALL separate
the runs on either side of it. Such a run that fails
before the worker SHALL still count toward its own item's breaker.

#### Scenario: Two identical refused calls on different items do not end the cycle

- **WHEN** two runs in a row, of different items, fail before the worker because the tracker
  answered adding the claim label with the same 404, the items having been deleted since
  discovery
- **THEN** the cycle continues to the remaining items
- **AND** each failure counts toward its own item's breaker (*A failure before the worker that
  repeats sets the item down*)

#### Scenario: Two claims that did not take do not end the cycle

- **WHEN** two runs in a row, of different items, each add the claim label, the tracker accepts it,
  and the label is not on the item when read back
- **THEN** the cycle continues to the remaining items

#### Scenario: A refused call between two identical failures separates them

- **WHEN** an item fails before the worker, the next item's claim is answered and refused with no
  cure key recorded, and the item after that fails before the worker the same way as the first
- **THEN** the cycle continues to the remaining items

### Requirement: A run that records a cure key neither pairs nor separates

Both two-in-a-row rules SHALL pass over a run that records a cure key, even one that a refused call
ended, as though it had not run: it is never one of the two, and the runs on either side of it count
as in a row.

#### Scenario: A run that records a cure key does not join or split a pair

- **WHEN** an item fails before the worker, the next item's run records a cure key, and the item
  after that fails before the worker the same way as the first
- **THEN** the cycle ends, and neither the first nor the third failure counts toward its item's
  breaker

#### Scenario: Two runs that record a cure key do not end the cycle

- **WHEN** two runs in a row, of different items, fail before the worker identically in their
  working trees, and each records a cure key
- **THEN** the cycle continues to the remaining items

#### Scenario: A run that records a cure key between two unanswered runs does not separate them

- **WHEN** a run ends because the tracker did not answer, the next run records a cure key, and the
  run after that ends because the tracker did not answer
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

#### Scenario: Two unanswered runs that record a cure key do not stop the cycle

- **WHEN** two runs in a row end because the tracker did not answer, and each records a cure key
- **THEN** the cycle goes on to its remaining items

### Requirement: A run that fails before the worker ends when it decides

*Two identical failures before the worker on different items end the cycle* SHALL order runs, and
assign each to a cycle, as *Two runs in a row that the surface failed stop a cycle* does. In both
rules, a run that fails before the worker SHALL count as ending when it checks whether it is the
second of the two. It SHALL check before it counts its failure, posts or releases its claim, so that
its place in the order is settled first.

#### Scenario: A run that decides first is first, whichever finishes first

- **WHEN** the run in slot 1 fails before the worker and decides, and the run in slot 2 then fails
  before the worker identically on another item and finishes releasing its claim before the run in
  slot 1 does
- **THEN** the run in slot 2 is the second of the pair: it ends the cycle and neither counts nor
  sets its item down

#### Scenario: A run that decides between cycles counts toward the next

- **WHEN** a cycle ends while a run is still working, and that run then fails before
  the worker and asks whether it is the second of the two before the next cycle starts
- **THEN** the run counts toward the next cycle in both two-in-a-row rules

### Requirement: In a resume for a read, the read is the worker

In a run that `two-phase-workflow`'s *A pull request waiting for its read is resumed for the read*
starts, the read's run SHALL stand for the worker wherever this capability asks whether a run failed
before its worker or started it. So a failure after the claim began and before the read's run starts
is a failure before the worker.

#### Scenario: A resume for a read that keeps failing sets the item down

- **WHEN** an item is claimed only to run the read due on its pull request, and the working tree
  fails to clone the same way on three such runs in a row
- **THEN** the third run sets the item down, and no cycle runs the read until something lifts the
  set-down

#### Scenario: A read that started starts the count again

- **WHEN** an item fails before the worker the same way twice, then a resume for a read starts the
  read's run, then the item fails before the worker in the first way again
- **THEN** the item is not set down

### Requirement: A run whose ending another rule counts is left out of the breaker

A run SHALL NOT count as failing before the worker in two cases, since other rules limit its retries:

- `two-phase-workflow` counts its end as an unfinished end (*Which causes make a run's end an unfinished
  end*);
- the run only resumes a pull request for its read, and ends because spec-check's script, which runs before
  the read, reports an error in the OpenSpec change or cannot run.

#### Scenario: A read whose work entry cannot be written is counted once

- **WHEN** three runs of an item in a row only resume a pull request for its read, and each fails to write the
  work entry that must be logged before the read starts
- **THEN** none of the three writes a `pre-worker` row or posts a refusal, and the breaker does not set the item
  down
- **AND** the third hands the item off as `two-phase-workflow`'s *Repeated unfinished ends hand the item off* says,
  where `stuck-conditions`' recurrence threshold is set to 3

#### Scenario: A refused credential for a read is counted once

- **WHEN** a resume for a read ends because the model provider refuses the credential of the read's seat
- **THEN** the end is an unfinished end, and counts toward no item's breaker

#### Scenario: A script that cannot run counts toward no breaker

- **WHEN** a resume for a read ends because spec-check is not installed with the Igor, on three
  runs of an item in a row
- **THEN** none of the three counts toward the item's breaker, and none writes a `pre-worker` row

#### Scenario: An error in the change is handed off once

- **WHEN** a resume for a read ends because spec-check's script reports an error in the change
- **THEN** the item gets the handoff `two-phase-workflow` gives it, and nothing counts toward the
  item's breaker

### Requirement: A refused late finish counts toward the breaker

A *late finish* (`two-phase-workflow`'s *What is still written depends on the pull request*) makes the
writes that an ended run left unmade after its push. A *refused late finish* is one
in which a refused call (*A refused call never pairs, and separates its neighbours*) keeps a write
unmade. Each SHALL count once toward the item's breaker, with the source and message of its first
refusal not listed in *Some refusals do not make a late finish refused*. No late finish without one SHALL count.

#### Scenario: A late finish that fails without a refusal does not count

- **WHEN** a late finish's `createIssue` call gets a 502 from the tracker on three cycles in a row
- **THEN** nothing counts toward the item's breaker, and a later cycle makes the late finish again

### Requirement: Some refusals do not make a late finish refused

Two kinds of refusal SHALL NOT make a late finish a refused one, though another refusal in the same
late finish SHALL:

- a refusal because the App lacks a permission, which is a fault in the Igor's own setup and which
  the Igor SHALL recognise as *A missing App permission is read from the installation* says;
- a refused review request, which is not tried again (`two-phase-workflow`'s *A person the code host
  refuses to ask is listed as refused*).

#### Scenario: A late finish refused for a missing permission does not count

- **WHEN** a late finish's `createIssue` call is refused with a 403 on three cycles in a row, and
  each time a new token's permissions lack Issues write
- **THEN** nothing counts toward the item's breaker, and a later cycle makes the late finish again

#### Scenario: A missing permission hides no other refusal

- **WHEN** on three cycles in a row, a late finish's write of the pull request's body is refused with a
  403 because the App lacks Pull requests write, and its `createIssue` call is refused with the same 422
- **THEN** each of the three late finishes counts once, by its 422, and the third is ended as *Three
  identical refusals end a late finish* says

#### Scenario: A refused reviewer does not count

- **WHEN** a late finish's request for one person's review is refused by the code host
- **THEN** nothing counts toward the item's breaker, and the person is listed as refused

### Requirement: Refused late finishes are identical within one run record

Two refused late finishes SHALL be *identical* only where they have the same source and the same
masked message, and make the writes of the same *run record*, the list of writes that a run logs
before its push. A refused late finish SHALL NOT be identical to a failure before the worker.

#### Scenario: Another run's late finish starts at one

- **WHEN** a late finish of one run is refused twice and then succeeds, and a late finish of a later
  run on the same item is refused the same way
- **THEN** that refusal is the first of its count

#### Scenario: A refused late finish starts the count of failures before the worker again

- **WHEN** an item fails before the worker the same way twice, a later run of it pushes and is
killed before it writes the run row that would show its worker started, that run's late finish is
refused once and then succeeds,
  and the item then fails before the worker in the first way again
- **THEN** the item is not set down, and the newest failure is the first of its count

### Requirement: Three identical refusals end a late finish

Where a late finish is the item's third identical refused one in a row, or a later one, the Igor
SHALL end it
as `two-phase-workflow`'s *What cannot be written is handed off* ends one whose write has failed for
24 hours, without waiting for those hours. It SHALL NOT set the item down, because a late finish holds no claim to give back, and
closing its run record already stops the retries.

#### Scenario: The third refused filing hands the writes to a person

- **WHEN** a late finish's `createIssue` call is refused with the same 422 on three cycles in a row
- **THEN** the third cycle makes the writes it can, posts one handoff on the pull request naming the
  writes left, and closes the run record
- **AND** the item is not deferred

#### Scenario: Writes left on a locked pull request are named in the report

- **WHEN** a person locks the pull request, so that a late finish's reply is refused the same way on
  three cycles in a row, and its handoff is then refused on every cycle for 24 hours
- **THEN** the cycle's report names the writes left, and the run record closes

#### Scenario: A handoff that fails is posted by a later cycle

- **WHEN** the third identical refusal ends a late finish, and the post of its handoff gets no answer
- **THEN** the run record stays open, and the next cycle tries the writes left and then the handoff
  again

### Requirement: A late finish takes no part in the two-in-a-row rules

A late finish SHALL NOT be one of the two runs of either two-in-a-row rule, and SHALL NOT separate
the runs on either side of it, because it is no run.

#### Scenario: Two refused late finishes do not end the cycle

- **WHEN** a cycle's late finishes on two different items are refused in the same way
- **THEN** the cycle goes on, and each refusal counts toward its own item's breaker

#### Scenario: A late finish between two unanswered runs does not separate them

- **WHEN** a run ends between two cycles because the tracker did not answer, the next cycle makes a
  late finish, and the first run to end in that cycle ends because the tracker did not answer
- **THEN** that cycle is recorded as failed, and its remaining items are not attempted

### Requirement: A refused late finish's row holds no message text

Each refused late finish SHALL append a row of kind `late-finish` to the execution log,
holding the fields that *The breaker's row holds no message text* lists and the run record's commit,
and no message text. The refusal's full message SHALL be redacted and go to the process's own
log, and only the fingerprint SHALL be made from its masked text.

#### Scenario: A refused filing's row holds no message text

- **WHEN** a late finish's `createIssue` call is refused with a message that quotes the issue's title
- **THEN** the `late-finish` row holds the HTTP status, the fingerprint and the run record's commit,
  and no part of the message

### Requirement: A cycle two unanswered runs stop is recorded as failed

A cycle that *Two runs in a row that the surface failed stop a cycle* stops SHALL be recorded as
failed. A cycle SHALL NOT be recorded as failed for runs that rule counts where no
two of them are in a row.

#### Scenario: A run that ends between cycles counts toward the next

- **WHEN** a run ends between two cycles because the tracker did not answer, and the first run to end
  in the next cycle ends for the same reason
- **THEN** that next cycle is recorded as failed, and its remaining items are not attempted

## MODIFIED Requirements

### Requirement: Two runs in a row that the surface failed stop a cycle

A run that ends because a tracker or code host did not answer (*Only a tracker or code host failing
counts as the surface failing*), or that finished but whose release got no answer, SHALL be told
apart from a refusal about the item, which does not count. Each such run SHALL count when it ends,
toward the cycle then running or, where none is, the next. Two such runs in a row SHALL stop the
cycle from attempting its remaining items.

#### Scenario: A cycle stops when the surface stops answering

- **WHEN** two runs in a row end because a surface did not answer, and neither records a cure key
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

#### Scenario: One run ending that way does not stop the cycle

- **WHEN** a run ends because a surface did not answer, and the next run to end ends otherwise
  and records no cure key
- **THEN** the cycle continues and is not recorded as failed

#### Scenario: A refusal about the item does not stop the cycle

- **WHEN** a claim is refused because the tracker answered and did not record it
- **THEN** the cycle continues to the remaining items

#### Scenario: Runs that end out of order are counted as they end

- **WHEN** the workers in slots 1 and 2 end, one after the other, because GitHub did not answer,
  while a cycle runs
- **THEN** that cycle claims no further item and is recorded as failed

#### Scenario: A failure after a clean run starts the count again

- **WHEN** a run ends because a surface did not answer, the next run to end finishes cleanly, and
  a third ends because a surface did not answer
- **THEN** no cycle is stopped for those runs

#### Scenario: A finished run whose release got no answer counts

- **WHEN** a run finishes its work but the release of its claim gets no answer, and the next run
  ends because the tracker did not answer
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

### Requirement: A claim that cannot be kept is given back, out loud

Where a run holding a claim cannot go on, whether taking the claim or anything after it failed, the
Igor SHALL release the claim and say so on the item, so that no such run ends with the claim still
held and nothing said. A finished run SHALL release its claim too, leaving its artifact and the item open; no role
setting changes that.

If the release fails too, the Igor SHALL say that the item is still held and name the one action
that frees the item, removing the Igor as its holder.

#### Scenario: A finished run releases its claim

- **WHEN** a run publishes its work and finishes
- **THEN** the Igor releases its claim and leaves the artifact in place
- **AND** it does not close the item

#### Scenario: A claim that could not be announced is given back

- **WHEN** a claim is recorded and the message announcing it fails
- **THEN** the claim is released and the run is refused, or, on the item's third identical
  failure before the worker, set down as *A failure before the worker that repeats sets the item
  down* says
- **AND** the item is not left held with nothing said

#### Scenario: A claim that could not be verified is given back and withdrawn

- **WHEN** a claim was announced and verifying it fails
- **THEN** the claim is released, the announcement is withdrawn on the item, and the run is
  refused, or, on the item's third identical failure before the worker, set down as *A failure
  before the worker that repeats sets the item down* says

#### Scenario: A release that did not take is said so

- **WHEN** a claim cannot be kept and releasing it does not clear the holder
- **THEN** what is said names the item as still held rather than as released
- **AND** it names the action that frees it, such as removing the Igor's `igor:<role>` label on
  GitHub, or clearing the Igor from the item's delegate field on Linear

#### Scenario: A failure after the claim hands the item back

- **WHEN** a run holding a claim fails at any point after taking it
- **THEN** the claim is given back with an explanation on the item
