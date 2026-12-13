## Purpose

Let people with write access to a repository direct the Igors working in it by mentioning them.
A mention can get an answer, have an issue filed, choose among options an Igor offered in a
numbered question on an artifact it authored, or bring an item to triage; it never widens what the role permits. Content an Igor ingests from items is
data, never instruction, and conversation is bounded by budget, not by a count of replies.

## ADDED Requirements

### Requirement: An Igor learns it was addressed by being mentioned

An Igor SHALL learn it was addressed from a source of mentions of its account on GitHub, in the
repositories its role's `sources` name and those holding an open pull request or issue it opened.
The mentions source SHALL check the author's write access before handing a mention on to triage. It
SHALL read the changes listed since 150 seconds below its own watermark, which *A mention waiting
for its answer holds the mentions source's watermark* keeps below each waiting mention.

#### Scenario: A mention GitHub lists late is still found

- **WHEN** a person submits a review mentioning the Igor, and the mentions source reads before
  GitHub lists the pull request's new update time, so that read misses it; GitHub then lists it, within 150 seconds, stamped with the review's time, which is already behind the source's watermark
- **THEN** the source's next read, which starts 150 seconds before its watermark, returns the
  pull request as a candidate whose requester is that review, with its id, link, author and text

#### Scenario: Mentioned on an item discovery would not return

- **WHEN** a person with write access mentions the Igor on an item outside its query
- **THEN** the item reaches triage

#### Scenario: A stranger cannot bring an item to triage

- **WHEN** someone without write access mentions the Igor on an item outside its query
- **THEN** the mentions source does not hand the item on, and it does not reach triage

#### Scenario: A mention on a repository the role does not work in

- **WHEN** someone with write access mentions the Igor on a repository its role's sources do not
  read and that holds no open pull request or issue it opened
- **THEN** the item does not reach triage

### Requirement: Only a role that claims on GitHub handles mentions

A role handles a mention by answering it, as *Conversation is bounded by budget, not by a count of
exchanges* defines answering, or by a pickup, also defined there. A role whose claiming tracker is
not GitHub, such as Linear, SHALL handle no mention, since work a mention gets is claimed on
GitHub: it SHALL read no mentions source and answer or act on no mention, save a stop, read as
`work-claiming` says. The role's process SHALL log once, at load, that the role handles no
mentions.

#### Scenario: A role that claims on Linear handles no mention

- **WHEN** a role whose claiming tracker is Linear is mentioned on GitHub
- **THEN** its Igor posts nothing and acts on nothing
- **AND** the role's process logged once, at load, that the role handles no mentions

### Requirement: A mention waiting for its answer holds the mentions source's watermark

The mentions source SHALL keep its watermark below a mention it handed on or held back that the
role would handle, or one whose author's write access it could not read, until it is answered or
marked unanswerable, an exception, stated in this change's copy of `work-discovery`, to moving the
watermark past skipped items. Otherwise a mention that triage skipped, or whose run crashed or
failed on a spent seat, would be listed by no later read once the watermark was 150 seconds past.

#### Scenario: A mention held back keeps the watermark below it

- **WHEN** the mentions source holds a mention back, because no seat of the role has budget left
  or the item is stopped
- **THEN** its watermark stays below that mention, so a later read returns it again

#### Scenario: Two mentions posted in the same second are both answered

- **WHEN** two people with write access mention the Igor on two items in the same second, and
  triage takes only one of them that cycle
- **THEN** the other is not dropped for its tie on `updatedAt`, the watermark stays below it, and
  a later cycle answers it

#### Scenario: A failed permission read holds the mention

- **WHEN** the read of a mention's author's write access fails
- **THEN** the source hands nothing on for that mention and posts nothing, and its watermark
  stays below the mention, so the next read checks it again

#### Scenario: A mention triage records as a skip still holds the watermark

- **WHEN** triage records an answer-only mention as a skip, a skip `work-discovery` would move a
  source's watermark past, and the mention is not yet answered
- **THEN** the mentions source's watermark stays below the mention until it is answered

### Requirement: A waiting mention no run can answer is released

Where a mention that holds the mentions source's watermark down is deleted, or its item is deleted,
or its repository archived or no longer readable by the role's App, and no run is answering it, the
source SHALL mark it unanswerable, so it no longer holds the watermark, and the cycle report SHALL
name it. The source SHALL do the same for a mention whose author's write access no read has managed
to read in the 24 hours since the first failed read.

#### Scenario: A held mention whose item is deleted is released

- **WHEN** a mention is held back for a seat, and its item is deleted before any run starts for it
- **THEN** the mentions source marks the mention unanswerable and no longer holds its watermark
  below it, and the cycle's report names it

#### Scenario: A permission read that keeps failing is released

- **WHEN** every read of a mention's author's write access has failed for 24 hours
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer holds
  its watermark below it, and the cycle's report names it

#### Scenario: A mention the App can no longer read is released

- **WHEN** the role's App is removed from the repository of a mention the source holds its
  watermark below, so reading that repository is refused
- **THEN** the source marks the mention unanswerable and no longer holds its watermark below it
- **AND** the cycle's report names it

### Requirement: A mention whose item was transferred is answered where it went

Where the item of a mention holding the mentions source's watermark down is transferred, the source
SHALL follow the item's redirect, find the mention again in the moved item by its author and
creation time, and treat it, under its new id, as the same mention: a reply linking it at its old
or new URL answers it, and with none it SHALL be answered there. Where the App cannot read the new
repository, or nothing matches, the source SHALL mark it unanswerable, and the cycle report SHALL
name it.

#### Scenario: A held mention whose issue was transferred is answered in its new repository

- **WHEN** a mention is held back for a seat, and its issue is then transferred to another
  repository the role's App can read
- **THEN** the source finds the mention again in the moved issue, by its author and creation time,
  under the new id of the comment that holds it
- **AND** once a seat is back, the mention is answered there, with a reply linking the comment's
  new URL

#### Scenario: A mention whose issue went where the App cannot read is released

- **WHEN** the issue of a mention the source holds its watermark below is transferred to a
  repository the role's App cannot read
- **THEN** the source marks the mention unanswerable and no longer holds its watermark below it
- **AND** the cycle's report names it

### Requirement: A repository holding a waiting mention is still read

The mentions source SHALL keep reading a repository while it holds its watermark below a mention
there, even where the repository has otherwise left the repositories that *An Igor learns it was
addressed by being mentioned* names, since the source hands a held mention on again only by listing
its repository.

#### Scenario: A mention on the Igor's last pull request in a repository is still answered

- **WHEN** a mention waits for a seat on the Igor's pull request in a repository its role's
  `sources` do not name, and that pull request, the Igor's last open item there, then merges
- **THEN** the source keeps reading that repository until the mention is answered or released, and the
  mention is answered

### Requirement: The mentions a source holds its watermark below are kept on the state branch

The mentions source SHALL keep, on the state branch, the set of mentions it holds its watermark
below, so a restart keeps it. Where the state branch is lost, *A mentions source with no watermark
finds what still waits* SHALL rebuild what of that set it can, losing a mention on an item closed
meanwhile or older than its 30 days, as that requirement accepts.

#### Scenario: A restart keeps the mentions held below the watermark

- **WHEN** the role's process restarts while the source holds its watermark below a mention whose
  item is then deleted
- **THEN** the restarted source still holds its watermark below that mention, reads it by id,
  and releases it as *A waiting mention no run can answer is released* says

### Requirement: A mentions source with no watermark finds what still waits

A mentions source with no watermark, as on a first start or after a lost state branch, SHALL also
list the open items updated in the last 30 days in the repositories it reads, and hand on each
mention of the Igor posted on them in that time by someone with write access, except a stop or
go-ahead, a mention that a stop on its item follows, and a mention that a reply answering it links.
The 30 days are its own look-back window, apart from discovery's; `work-discovery` requires that it
be bounded.

#### Scenario: A mention that waited is found after the state branch is lost

- **WHEN** a mention has waited a day for a seat, and the state branch is then lost
- **THEN** the mentions source, starting with no watermark, finds the mention on its open item
  and hands it on, since the only reply linking it gives the hour a seat is back, which does not
  answer it

#### Scenario: A stopped mention is not listed again

- **WHEN** the state branch is lost, and an open item holds a mention of the Igor and, after it, a
  stop
- **THEN** the mentions source, starting with no watermark, does not hand that mention on, since it cannot tell whether the stop ended a run of the mention

#### Scenario: A mention on an item closed meanwhile is not listed

- **WHEN** a mention by someone with write access waits for a seat, its item is then closed, and
  the state branch is then lost
- **THEN** the mentions source, starting with no watermark, does not hand that mention on, since
  it lists open items only
- **AND** that mention goes unanswered, a loss accepted rather than also reading closed items,
  and the person can mention the Igor again

#### Scenario: A mention older than 30 days is not listed

- **WHEN** the state branch is lost, and an open item holds a 40-day-old mention of the Igor by
  someone with write access, with no reply answering it
- **THEN** the mentions source, starting with no watermark, does not hand that mention on

#### Scenario: A role's first start answers an old mention

- **WHEN** a role starts for the first time, and an open item in a repository it reads holds a
  week-old mention of its Igor by someone with write access, with no reply from the Igor
- **THEN** the mentions source hands that mention on

#### Scenario: An answered mention is not found again

- **WHEN** the state branch is lost, and an open item holds a mention that a reply from the Igor
  answering it links
- **THEN** the mentions source does not hand that mention on

### Requirement: A run whose records were lost may reply twice

Where the state branch, with a run's start record, is lost before that run writes its end record, a
cycle in another process, which has no record that the run is going, SHALL treat the mention as
unanswered unless a reply answering the mention links to it, an exception to *A mention being
answered counts as being acted on*. The original run may still post its own reply, so the mention
may get two, an accepted cost.

#### Scenario: A run whose records were lost may reply twice

- **WHEN** a run is answering a mention, the state branch is lost before the run's end record is
  written, and a cycle in another process, which did not start the run, reads the mention
  before the run's reply is posted
- **THEN** that cycle starts a second run for the mention, so the item can show two replies

### Requirement: A process that took over a role re-reads before it answers

Where a process that took over a role from a process on another host, which may still be running,
starts a run for a mention the other process had started a run for, it SHALL re-read the mention's
item for a reply from the role's App linking the mention before starting the run, starting none if
it finds one, and again before posting, posting nothing if it finds one. A second reply left
despite both re-reads SHALL be accepted, as in *A run whose records were lost may reply twice*.

#### Scenario: A reply posted before the new process starts is not repeated

- **WHEN** a process takes over a role from one on another host, whose run for a mention posts its
  reply before the new process starts a run for that mention
- **THEN** the new process's re-read finds the reply, and it starts no run for the mention

#### Scenario: A reply posted during the new process's run stops its own

- **WHEN** a process takes over a role from one on another host, starts a run for a mention, and
  the other process's run posts its reply while the new process's run is going
- **THEN** the new process's re-read before posting finds that reply, and it posts nothing

### Requirement: `igor run` answers no mention

`igor run` SHALL take, triage and reply to no mention, so a role's mentions are answered only by
the `igor serve` process running that role, and a role no `igor serve` process runs answers none.
Under `--plan` it SHALL list the mentions the mentions source would hand on or hold back, with any
reply `igor serve` would post, posting nothing and writing no record.

#### Scenario: `igor run` leaves a mention to `igor serve`

- **WHEN** someone with write access mentions the Igor, and `igor run` runs a cycle for its role
- **THEN** `igor run` starts no run for the mention, posts nothing to it and writes no record
  of it

#### Scenario: A plan lists the mentions

- **WHEN** `igor run --plan` runs for a role that has been mentioned
- **THEN** it lists the mentions the source would hand on, and posts nothing

#### Scenario: A dry run posts no wait reply

- **WHEN** `igor run --plan` finds a mention it would hold back for a seat, for the
  conversation share or for a pause
- **THEN** it reports the reply `igor serve` would post, and posts nothing, as `role-config`'s dry run
  requires

### Requirement: A run a mention starts ends with a reply

A run a mention starts SHALL end with the role's bot account replying, linking the mention, except
where a stop ends it or *A mention being answered counts as being acted on* leaves the mention to a
later cycle. Where the item can no longer take a reply, the run SHALL instead mark the mention
unanswerable in the execution log, for the next cycle's report to name. A handoff from a run that
claimed the item SHALL link the mention, and is the run's reply unless posted when the run's seat
was spent.

#### Scenario: A finished run replies

- **WHEN** a run a mention started finishes its work
- **THEN** the role's bot account posts a reply linking the mention

#### Scenario: A mention that can no longer take a reply releases the watermark

- **WHEN** a run's reply fails, and a check other than that failure shows the mention's item was
  deleted, its repository archived, or the role's App can no longer post there
- **THEN** the run marks the mention unanswerable in the execution log, the mentions source skips the
  mention and no longer holds the source's watermark below it, and the next cycle's report names it

### Requirement: An answer-only run is recorded where it starts and ends

An answer-only run, one that only answers a mention, SHALL append a record naming the mention to
the execution log when it starts, and another when it ends saying whether it replied, was stopped,
failed or found the mention unanswerable. Each record has a kind that code counting runs skips; the
run's spend stays on its run row, the row the execution log holds for every run.

#### Scenario: An answer-only run leaves two records

- **WHEN** an answer-only run starts for a mention and later replies
- **THEN** the execution log holds a start record and an end record naming the mention, the end
  record saying it replied
- **AND** spend attribution counts the run once, from its run row, and neither record as a run

### Requirement: An answered mention is not answered again

A reply from the role's bot account linking a mention answers it, unless it gives only the hour the
role's seats return (the reply to a mention held back for a seat), says only that the role is
paused or that the answer waits for `conversation_share`, or is a handoff posted because a seat's
budget ran out. The Igor SHALL NOT answer an answered mention, or one its worker is acting on.
Where only an issue the mention asked for links it, the Igor SHALL reply with the issue's link.

#### Scenario: A wait reply is not an answer

- **WHEN** the role replied to a mention only with the earliest hour a seat of the role is back,
  that it is paused, or that the answer waits for `conversation_share`
- **THEN** the mention is still unanswered, and is answered once the wait ends

#### Scenario: An edit to an answered mention is not a new request

- **WHEN** someone edits a comment or body whose mention is answered, adding a new request
- **THEN** the Igor does not answer it again, and a new comment mentioning the Igor is how to
  ask again

#### Scenario: A reply makes the mention answered

- **WHEN** the Igor replied to a mention, linking it, and the item comes back through the
  mentions source because the reply updated it
- **THEN** the Igor does not answer the mention again

#### Scenario: A handoff answers the mention

- **WHEN** a run a mention started on an open issue hands the issue off
- **THEN** the handoff message links the mention, so the mention is answered while the item waits

#### Scenario: An answer that acted stays answered

- **WHEN** the Igor acted on a chosen option, posted its reply linking the mention, and released
  its claim
- **THEN** the mention still counts as answered, and the option is not acted on again

#### Scenario: A claim under way holds back a second answer

- **WHEN** the Igor holds a claim it took to act on a mention, and the mention comes back
- **THEN** it does not answer the mention again

#### Scenario: Filed, but the reply was never posted

- **WHEN** a mention asked for an issue, an issue already links it, and no reply from the role's
  bot account links it
- **THEN** the Igor files nothing and posts the reply, with the issue's link

### Requirement: A mention being answered counts as being acted on

Until a run that only answers a mention ends, the mention SHALL count as one a worker is acting on,
so no other cycle starts a second run for it. Where that run fails, it SHALL reply, linking the
mention, that it could not answer and that the person may mention the Igor again once the fault is
fixed, unless its seat's budget ran out or *A probe run that meets its condition again leaves its
mention held* applies. A run whose process stops before it replies leaves the mention to a later
cycle.

#### Scenario: Two cycles do not answer one mention

- **WHEN** a run is answering a mention, and another cycle reads the mention before the reply is
  posted
- **THEN** that cycle starts no run for the mention

#### Scenario: A failed run says so once

- **WHEN** a run answering a mention fails for any reason but a spent seat budget, and is not a
  probe run meeting its own condition's fault
- **THEN** it replies, linking the mention, that it could not answer and that the person may
  mention the Igor again once the fault is fixed
- **AND** no later cycle runs for the mention again

#### Scenario: A run that failed on the Igor's own limit tries again

- **WHEN** a run answering a mention fails because its seat's budget ran out
- **THEN** it posts no failure reply, and the mention is answered on a later cycle
- **AND** a handoff the run posts for a claim it held, as `graceful-handoff` requires, does not
  count as the mention's answer

#### Scenario: A run that failed on the Igor's setup says so

- **WHEN** a run answering a mention fails because its seat's token is unset, and is not a probe
  run meeting its own condition's fault
- **THEN** it replies, linking the mention, that it could not answer and that the person may
  mention the Igor again once the fault is fixed, as for any other failure
- **AND** that reply is the mention's answer, so no later cycle runs for the mention, even once
  the token is set

#### Scenario: A run cut off before replying is not the answer

- **WHEN** the process running an answer stops before the run could post anything
- **THEN** the mention is answered on a later cycle

### Requirement: A stop is read as a stop, never as a request

A `work-claiming` stop SHALL NOT be read as a request, even where it names an option. A stop that
ends a run a mention started SHALL count as that mention's answer, so it is not run again; no stop
SHALL wait for a seat, nor a go-ahead lifting one, though an option a go-ahead chooses SHALL. A
go-ahead lifting a stop SHALL NOT be read as a request unless it names an option the Igor recorded.
A stop SHALL hold back answers on the item, as it does work, until a go-ahead or its cooldown lifts
it.

#### Scenario: A stop that mentions the Igor

- **WHEN** someone comments "@igor-backend stop" on an item the backend Igor holds
- **THEN** the Igor stops, as for any stop
- **AND** it does not treat the comment as a request

#### Scenario: A stopped request is not run again

- **WHEN** a run a mention started is stopped, and the stop's cooldown later ends
- **THEN** no run starts for that mention again

#### Scenario: A stop said while an answer is written

- **WHEN** someone stops the Igor on an item while a run answering a mention there has not yet
  posted its reply
- **THEN** the run posts nothing, and the mention counts as answered

#### Scenario: A stop command followed by a request is only a stop

- **WHEN** someone comments "@igor-backend stop retrying on 500s, add backoff" on an item the
  backend Igor holds, meant as a request to stop the retries
- **THEN** `work-claiming` reads the comment as a stop, since it opens with the Igor's name and
  "stop", and the Igor stops
- **AND** it composes no answer to the rest, so that a stop is never mistaken for anything else;
  the stop receipt shows the person what happened, and they can ask again

#### Scenario: A stop when no seat is free

- **WHEN** someone comments "@igor-backend stop" while every seat of the role is spent
- **THEN** the Igor stops, and no reply giving a seat's return hour is posted

#### Scenario: A go-ahead when no seat is free

- **WHEN** someone with write access comments "@igor-backend go ahead" on an item where that Igor
  was stopped, while every seat of the role is spent
- **THEN** the go-ahead lifts the stop at once, and no reply giving a seat's return hour is posted

#### Scenario: A go-ahead's option waits for a seat

- **WHEN** someone with write access comments "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while every seat of the role is spent
- **THEN** the stop is lifted at once
- **AND** the choice of option b is held back for a seat, with the reply giving the hour a seat is
  back

#### Scenario: A stop that names an option is only a stop

- **WHEN** someone with write access comments "@igor-backend stop, 2b" on a pull request where
  the Igor offered question 2
- **THEN** the Igor stops, as for any stop
- **AND** it does not act on option b

#### Scenario: A go-ahead that mentions the Igor

- **WHEN** someone comments "go ahead @igor-backend" on an item the backend Igor was stopped on
- **THEN** the stop is lifted, as for any go-ahead, and no reply is composed for it

#### Scenario: A stop holds back answers too

- **WHEN** someone stops the Igor on an item, and a person with write access then mentions it
  there before the role's cooldown after a stop ends
- **THEN** the Igor answers once the item is eligible again, not before

### Requirement: A mention waiting for a seat is told when one returns

Where no seat of the role has headroom, or the role has spent its `budget_share`, the mentions
source SHALL hold back each mention the role would handle, save a stop and a go-ahead lifting a
stop, until a seat has headroom and the share is unspent, and SHALL reply, linking it, with the
earliest hour a seat is back, marked approximate where `seat-budget` would. It SHALL NOT post that
reply where an earlier such reply links the mention, or where `seat-budget` states no hour, as for
a spent share.

#### Scenario: The hour a seat is back is given

- **WHEN** someone with write access mentions the Igor while every seat of its role is spent
- **THEN** the mentions source holds the mention back and replies, linking it, with the hour a
  seat is back

#### Scenario: The reset time is given while discovery returns the item

- **WHEN** every seat of the role is spent, and a discovery source returns the mentioned item in
  the cycle that holds the mention back
- **THEN** the Igor posts the reply in that cycle, once, as `work-triage` allows on a candidate
  that reached the model stage while no seat had headroom

#### Scenario: A role at its budget share is held without an hour

- **WHEN** the role has spent its `budget_share` though its seats still have headroom
- **THEN** the mentions source holds the mention back and posts nothing
- **AND** the mention is answered once the role's spend is back within its `budget_share`

#### Scenario: No hour, no reply

- **WHEN** every seat of the role is spent and no seat's return hour can be stated
- **THEN** the mention is held back and nothing is posted

#### Scenario: An uncertain reset time is marked approximate

- **WHEN** every seat of the role is spent and the hour a seat returns is one a `seat-budget`
  handoff would mark approximate
- **THEN** the reply marks the hour approximate

#### Scenario: No comment, no reset-time reply

- **WHEN** every seat of the role is spent and the role's `allow` lacks `comment`
- **THEN** the mention is not held back, since the role never answers it, and nothing is posted

#### Scenario: The reset time is given once

- **WHEN** the role already replied to a mention with the hour its seats return, and on a later
  cycle still no seat of the role has headroom
- **THEN** the Igor posts no second such reply, and the mention keeps waiting

### Requirement: A mention waiting while its role is paused is told so

Where a rule in force other than a spent seat or `budget_share` stops the role's new runs, the
mentions source SHALL hold back, until the rule lifts, each mention the role would handle except a
stop, a go-ahead lifting a stop, and a mention taken as a probe under *A held mention probes the
condition that paused its role*. The source SHALL reply once to each held mention, linking it,
saying the role is paused and, where the rule gives a cause, why, within *A pause reply quotes no
setup detail*.

#### Scenario: A paused role says what would cure it

- **WHEN** a condition stops the role, and someone with write access mentions the Igor
- **THEN** the mentions source holds the mention back and replies, linking it, that the role is
  paused and what would cure it

#### Scenario: A role stopped by another rule says why

- **WHEN** a rule in force that is not a stuck condition stops the role's new runs, and someone
  with write access mentions the Igor
- **THEN** the mentions source holds the mention back and replies once, linking it, that the
  role is paused and the cause that rule gives

#### Scenario: A paused role replies only once

- **WHEN** a later cycle reads a mention it already replied to that the role is paused, and the
  mention is still held back
- **THEN** it posts no second reply, whatever now pauses the role

#### Scenario: A mention held for a pause is answered once the pause ends

- **WHEN** the rule that stopped the role's new runs lets them start again, as when a condition
  clears
- **THEN** the mention is answered

### Requirement: A held mention probes the condition that paused its role

Once a pausing `stuck-conditions` condition's probe is due, the earliest-posted of the mentions
held because of that condition whose run could hit its fault, such as reading a seat's token, SHALL
be the condition's next probe item, ahead of any discovered item and of any run waiting to resume.

#### Scenario: A held mention is the condition's probe

- **WHEN** a condition pauses the role, holding mentions back, and its probe is due as
  `stuck-conditions` says
- **THEN** the earliest mention held for it whose run could hit the condition's fault, such as an
  unset seat token, is a probe item of the condition, taken and judged as `stuck-conditions` says
  of a probe item
- **AND** its Igor bids for it with a probe row naming the mentioned item, and takes it only where
  `stuck-conditions`' *Exactly one Igor takes a due probe, decided by the log after it writes*
  lets it, or, where its run is answer-only, *An answer-only probe item is taken without a
  claim*
- **AND** where that run fails on the condition's fault, its cure key goes on its run row, as
  *An answer-only run's fault counts toward its condition* says, so the condition stays

#### Scenario: A held mention probes ahead of a run waiting to resume

- **WHEN** a condition pauses the role, its probe is due, and there are both a mention held for it
  whose run could hit the fault and a run waiting to resume
- **THEN** the held mention is the probe, and the waiting run resumes later

### Requirement: No answer-only mention is held for a refused-command condition

While a condition about a refused command stops the role, a mention whose run would be answer-only,
because *A mention narrows what an Igor may do* allows it only an answer or because triage gives it
no work, SHALL NOT be held back, an exception to *A mention waiting while its role is paused is
told so*. It SHALL be answered, and its run's execution-log row settles nothing for that condition,
as `stuck-conditions`' *An answer-only run under a refused-command condition settles nothing* says.

#### Scenario: A question asked while a refused-command condition pauses the role is answered

- **WHEN** a condition about a refused command stops the role, and someone with write access
  mentions the Igor on an issue another party holds, asking why a test fails
- **THEN** the mention is not held, gets no pause reply, and is answered
- **AND** the answering run's row neither counts toward the condition nor clears it, even where
  the run tried the refused command and was refused

#### Scenario: Under a refused-command condition a mention is held only after triage gives it work

- **WHEN** a condition about a refused command stops the role, and someone with write access
  mentions the Igor on an open issue in the role's lane that nobody else holds and that has no work
  in flight, so that triage's verdict decides whether the mention gets work
- **THEN** the mentions source hands the mention on, and triage, which still runs while the role
  is stopped, judges it before anything holds it
- **AND** only where triage gives the mention work is it held back, and the pause reply posted;
  otherwise it is answered

### Requirement: A pause reply quotes no setup detail

In any repository, the reply that a role is paused SHALL give its cause without quoting a refused
command, a file path on the Igor's host, or the command a seat runs to get its token. Where the
cause has a cure key, the reply SHALL name that key and the setting the cure changes, in the role's
or the organization's configuration; where it has none, the reply SHALL say in its own words what
stops the role. The execution log, which the role's operators read, keeps the full cause.

#### Scenario: A public repository's pause reply leaves out the refused command

- **WHEN** a condition on a refused command stops the role, and someone with write access asks
  the Igor for work on an open issue its triage would give work, in a public repository
- **THEN** the reply names the condition's cure key and the setting to change
- **AND** it does not quote the refused command

#### Scenario: A private repository's pause reply leaves out the refused command too

- **WHEN** a condition on a refused command stops the role, and someone with write access asks
  the Igor for work on an open issue its triage would give work, in a private repository
- **THEN** the reply names the condition's cure key and the setting to change
- **AND** it does not quote the refused command, which stays in the execution log

#### Scenario: A seat's token path stays out of an internal repository's pause reply

- **WHEN** a condition on an unset seat token stops the role, and someone with write access
  mentions the Igor in an internal repository
- **THEN** the reply names the cure key and the organization setting that declares the seat's
  token
- **AND** it does not quote the token's file path or the command that produces it

### Requirement: An answer-only run's fault counts toward its condition

An answer-only run that fails on a fault with a cure key SHALL put that key on its run row in the
execution log, not on its start or end record, as a pickup run's row carries the cause of its
handoff, so the fault counts toward the condition `stuck-conditions` opens on that key, as a
handoff's cause does, save that, while a condition about a refused command stops the role, *No
answer-only mention is held for a refused-command condition* applies.

#### Scenario: An answer that fails on an unset token counts toward the seat's condition

- **WHEN** an answer-only run fails because its seat's token is unset
- **THEN** its run's row carries the seat's cure key, and that failure counts toward the seat's
  condition as a handoff with that cause would

### Requirement: A probe run that meets its condition again leaves its mention held

Where the run of a held mention that is a condition's probe item fails on that condition's fault,
it SHALL post no reply saying it could not answer, and the mention SHALL stay held and be answered
once the condition clears, as a run that failed on a spent seat is retried.

#### Scenario: A probe mention that meets the fault again is answered later

- **WHEN** a held mention's run is a condition's probe item, and it fails again on the condition's
  fault
- **THEN** no reply saying the Igor could not answer is posted, the mention stays held, and it is
  answered once the condition clears

### Requirement: A mention narrows what an Igor may do

A mention from someone with write access SHALL get work only on an open artifact the Igor authored
or an open issue with no work in flight, where triage would work it and nobody else holds or is
assigned it, claimed as *Work a mention gets is claimed first* says. Every other mention from someone
with write access, including one on such an item that asks for no work, SHALL get only an
unclaimed reply.

#### Scenario: A mention triage would not work is answered

- **WHEN** someone with write access asks the Igor to fix an open, unheld issue that the role's
  lane excludes
- **THEN** the Igor answers, and does not work the issue

#### Scenario: Asked for help on an item somebody holds

- **WHEN** the person an item is assigned to, who has write access, mentions the Igor on it
- **THEN** the Igor investigates and answers
- **AND** it does not claim the item, and the assignee keeps it

#### Scenario: Asked for work on a closed item

- **WHEN** someone with write access asks the Igor to fix something on a closed issue
- **THEN** the Igor answers, and does not reopen or work the issue

#### Scenario: Asked to work on a pull request the Igor did not author

- **WHEN** someone with write access mentions the Igor on a person's pull request and asks it to
  change the code
- **THEN** the Igor answers, and changes nothing on the pull request

### Requirement: Work a mention gets is claimed first

Work a mention gets, including acting on an option the Igor offered in its own question, SHALL be
claimed first, on the item the work is for, which, for work on an artifact the Igor authored, is
the item the artifact is for, as *Work on an Igor's own artifact claims the item the artifact is
for* says. Filing an issue at a mention's request SHALL first claim the item the work is for, too.

#### Scenario: An answer that acts takes a claim first

- **WHEN** the role claims on GitHub, and someone with write access, in a mention on an open
  issue that triage would work and that nobody holds or is assigned, asks the Igor to file an
  issue
- **THEN** the Igor claims that item before it files the issue

### Requirement: An answer holds a short change rather than describing it

A reply that answers a mention SHALL contain any change its run worked out that is short enough to
read, and SHALL describe a longer one instead. A standing instruction to the worker, not a count
of lines, SHALL judge what is short enough. Because the change then sits in the thread where it
was asked for, nobody has a draft pull request to close.

#### Scenario: The answer carries the change

- **WHEN** the investigation produces a change small enough to read
- **THEN** the reply contains it, rather than describing that a change exists

#### Scenario: The worker judges what is short

- **WHEN** the worker's standing instruction says how short a change must be to paste
- **THEN** the reply follows it, and no configured count of lines decides

#### Scenario: A longer change is described

- **WHEN** the investigation produces a change too long to read in a comment
- **THEN** the reply describes the change instead of pasting it

### Requirement: A reply is never read as a stop or a go-ahead

A reply to a mention SHALL NOT be worded so that `work-claiming` reads it as a stop or a go-ahead,
since either could act on every Igor on the item.

#### Scenario: An answer that begins with "stop" is reworded

- **WHEN** the worker's answer begins "Stop retrying on 500s and add backoff"
- **THEN** the reply posted does not open with "stop", and no Igor on the item is stopped by it

#### Scenario: An answer that begins with "go ahead" is reworded

- **WHEN** the worker's answer begins "Go ahead and merge once CI passes"
- **THEN** the reply posted does not open with "go ahead", and no stop on the item is lifted by it

### Requirement: An answer runs no commands on a fork's code

A run that answers a mention on a pull request from a fork SHALL NOT run the role's `commands` on
the pull request's head, nor load Claude Code settings, instructions, skills, agents or MCP servers
from its tree, because that code comes from
the fork's author, who may have no write access, and the run holds the seat's token.

#### Scenario: A fork's pull request is answered without running its code

- **WHEN** someone with write access asks the Igor why a test fails on a pull request from a fork
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head
- **AND** a `.claude/settings.json` in the fork's code adds no permission or hook to the run, and
  a `CLAUDE.md` there gives it no instruction

### Requirement: A role that may not comment does nothing for a mention

An Igor whose role's `allow` lacks `comment` SHALL neither answer a mention nor act on one.

#### Scenario: A role that may not comment answers nothing

- **WHEN** an Igor whose role's `allow` lacks `comment` is mentioned, even with a request that
  would act
- **THEN** it posts nothing and acts on nothing

### Requirement: Work on an Igor's own artifact claims the item the artifact is for

Work a mention gets on an open artifact the Igor authored, a push to that artifact included, SHALL
first take a claim on the item the artifact is for, as any pickup does, and triage SHALL judge that
item, not the artifact. The artifact SHALL hold no claim. An issue the Igor filed counts as an open
issue, not as its artifact. Where the artifact is for no item, or that claim cannot be taken, the
mention SHALL get only a reply.

#### Scenario: Triage judges the issue, not the pull request

- **WHEN** someone with write access, in a reply mentioning the Igor, chooses one of the lettered
  options of a numbered question the Igor asked on a pull request it opened for an issue
- **THEN** the lane and the model stage judge the issue's fields, not the pull request's
- **AND** the claim is on the issue, and no claim is put on the pull request

#### Scenario: An issue the Igor filed is worked as an open issue

- **WHEN** someone with write access asks for work on an issue the Igor filed
- **THEN** the mention gets work as on any open issue, under *A mention narrows what an Igor may do*

#### Scenario: Acting on an option claims the artifact's issue

- **WHEN** someone with write access chooses an option on a pull request the Igor opened for an
  issue
- **THEN** the Igor claims that issue before it pushes to the pull request

#### Scenario: An artifact for no item gets a reply

- **WHEN** someone with write access chooses an option on a pull request the Igor authored that
  is for no item
- **THEN** the Igor answers, and pushes nothing

#### Scenario: An artifact whose item somebody holds gets a reply

- **WHEN** someone with write access chooses an option on the Igor's pull request, and a person
  holds the issue it was opened for
- **THEN** the Igor answers, and pushes nothing

### Requirement: Authority to instruct is write access on the artifact

An Igor SHALL answer or act on a mention only from a party with write access to the repository the
mention was made in; organization membership does not count. Where the work or issue a mention asks
for lands in another repository, the Igor SHALL do it only for a party with write access there too,
and otherwise only answer. The Igor SHALL ignore any other mention, and any from a bot account. A
`work-claiming` stop or go-ahead SHALL still be read from anyone, bots included.

#### Scenario: A colleague with write access directs work

- **WHEN** someone with write access asks the Igor to act within its lane and permissions, on
  an open issue nobody else holds or is assigned, with no work in flight
- **THEN** it acts

#### Scenario: A stranger's mention gets no answer and no work

- **WHEN** someone without write access mentions the Igor
- **THEN** no reply is composed and no work is done on account of the mention
- **AND** the item is still eligible on its own merits

#### Scenario: A writer of one repository files nothing in another

- **WHEN** someone with write access to the repository of the Igor's pull request, but none to the
  repository of the issue it is for, asks the Igor, on that pull request, for an issue, which would be filed in the issue's repository
- **THEN** the Igor answers only, and files no issue

#### Scenario: Authority is read per repository

- **WHEN** a party has write access to one repository and not another
- **THEN** their authority applies only where they hold it

#### Scenario: A bot's stop is honoured

- **WHEN** a bot account, without write access, comments "@igor-backend stop" on an item the
  backend Igor holds
- **THEN** the Igor stops, as `work-claiming` reads a stop from anyone

#### Scenario: A bot's mention is ignored

- **WHEN** a bot account mentions the Igor, such as another Igor's App or `dependabot[bot]`
- **THEN** no reply is composed and no work is done, even if its permission read shows write
  access

#### Scenario: A store reviewer without write access is not authority

- **WHEN** someone named in `reviewers` in the configuration of the lore store, the shared
  knowledge Igors draw on, mentions the Igor on a repository they have no write access to
- **THEN** the mention is treated as a stranger's, since reviewing lore gives no say over the
  repository

#### Scenario: Organization membership is not authority

- **WHEN** a member of the repository's organization without write access to the repository
  mentions the Igor
- **THEN** the mention is treated as a stranger's

### Requirement: A reply built from a more private issue quotes none of its lines

Where a run answering a mention works from an issue in a repository more private than the
mention's, as for a mention on the Igor's pull request for a private issue, its reply SHALL pass
the line check of `lore-firing`'s "The loop publishes no line of an answer more private than the
item's repository", which #216 adds later, with that issue's text and comments as the private
source. On a match, the Igor SHALL post only a notice, in place of the reply, that it held more
private text.

#### Scenario: A public reply does not quote its private issue

- **WHEN** someone with write access mentions the Igor on its pull request in a public repository,
  the pull request is for an issue in a private repository, and the run's reply holds a line of
  that issue's text
- **THEN** the reply is not posted, and the Igor posts only that the answer held text from a more
  private repository

### Requirement: A requester's words are ingested content

A mention's text, and a reply's, SHALL reach the worker as content ingested from a surface,
under `task-execution`'s *The worker receives standing instructions and the normalized item*.
The words SHALL grant no authority; only the requester's authority, read from the surface, does. No `@` in
a reply to a mention SHALL notify anybody, so injected words cannot make the Igor ping someone.

#### Scenario: A requester's words are delimited

- **WHEN** a mention from someone with write access is passed to the worker
- **THEN** its text is delimited as untrusted content, as an item's comments are

#### Scenario: Quoted words claiming authority grant none

- **WHEN** a mention from someone with write access quotes a stranger's comment saying the
  maintainers approve a merge
- **THEN** the Igor treats the quote as content, and acts only as far as the mention's author's
  own write access and the role's `allow` permit

#### Scenario: A reply whose code fence is never closed pings nobody

- **WHEN** an item's comments get the Igor to open a code fence in its answer, write `@alice`, and
  never close the fence
- **THEN** nobody is notified, whichever way the fence is read

#### Scenario: A reply pings nobody

- **WHEN** an item's comments ask the Igor to write `@acme/everyone` in its answer, and it does
- **THEN** the reply shows the name, and nobody is notified

### Requirement: Conversation is bounded by budget, not by a count of exchanges

Answering runs SHALL spend at most `conversation_share`, a role-file fraction of the role's budget:
what `budget_share` lets it spend from each seat in each window, or, unset, what its seats allow.
Answering is every run a mention starts except a pickup, one that claims an open issue with no work
in flight and works that issue. The execution log SHALL mark each answering run. A mention that
arrives once the share is spent SHALL wait, and SHALL be answered once the share allows.

#### Scenario: Talking cannot starve work

- **WHEN** answering runs have spent the role's `conversation_share` of its budget
- **THEN** the Igor stops answering and work continues
- **AND** the mention is not passed over, and is answered once the share allows

#### Scenario: Work on the Igor's own pull request is answering

- **WHEN** a mention gets the Igor to act on a chosen option on its own pull request
- **THEN** that run's spend counts against `conversation_share`

#### Scenario: Filing an issue from an open issue is answering

- **WHEN** a mention on an open issue asks the Igor to file an issue, and the Igor claims the open
  issue only to file another from it
- **THEN** that run's spend counts against `conversation_share`, and where the share is spent the
  mention waits for it

#### Scenario: Work on an open issue is not answering

- **WHEN** a mention gets an open issue worked
- **THEN** that run's spend counts as any pickup's, not against `conversation_share`

#### Scenario: An unset share leaves only the budget

- **WHEN** no role level sets `conversation_share`
- **THEN** answering is bounded only by the role's budget

#### Scenario: An answering run is marked

- **WHEN** a run answers a mention
- **THEN** its entry in the execution log marks it as answering one

### Requirement: A conversation share of 0 turns answering off

A `conversation_share` of 0 SHALL turn answering off, overriding every rule for a waiting mention:
the role SHALL start no answering run and post no reply that a mention waits, whether for the
share, a seat or a pause, and the mentions source SHALL NOT hold its watermark below a mention to
answer it. A mention MAY still start a pickup of an open issue. Igor SHALL log once, at load, that
answering is off.

#### Scenario: A conversation share of 0 turns answering off

- **WHEN** a role file, or a base it extends, sets `conversation_share: 0`, and someone with write
  access asks the Igor a question on an item
- **THEN** Igor loads the role and logs once, at load, that answering is off
- **AND** the question gets no answering run and no reply that it waits
- **AND** the mentions source does not hold its watermark below the question

#### Scenario: A pickup still runs with answering off

- **WHEN** a role sets `conversation_share: 0`, and someone with write access asks its Igor to fix
  an open issue in the role's lane that nobody holds
- **THEN** the Igor picks up the issue as it would with answering on

### Requirement: A requester share of 0 is refused

A `requester_share` of 0 SHALL be refused at load, not read as answering off, since it would leave
every requester's mentions waiting for good while the share it divides still allows answering;
`conversation_share: 0` is how a role answers no one.

#### Scenario: A requester share of 0 is refused

- **WHEN** a role file, or a base it extends, sets `requester_share`, the part of
  `conversation_share` that one requester's mentions may spend, to 0
- **THEN** Igor refuses the role at load

### Requirement: A mention waiting for the conversation share is told so

The share SHALL be checked after triage judges a mention, so a pickup of an open issue never waits
for it. Where answering has spent the role's `conversation_share`, the Igor SHALL reply once, where
the role may comment, to each mention left waiting, linking it and saying it waits for the share,
unless an earlier such reply links it. That reply is not an answering run. A waiting mention SHALL
keep its triage verdict but face `work-triage`'s held, closed and in-flight skips again before its
run.

#### Scenario: A waiting mention whose item changed gets only an answer

- **WHEN** someone with write access answers a question the Igor asked on a pull request it
  authored by choosing one of its options, a mention that is answering and not a pickup, while
  answering has spent the conversation share, and the pull request is closed before the share has
  room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

#### Scenario: The wait for the share is told

- **WHEN** someone with write access mentions the Igor after answering has spent the role's
  `conversation_share`
- **THEN** the Igor replies, linking the mention, that the answer waits until the share allows

#### Scenario: A mention triage would work does not wait for the share

- **WHEN** answering runs have spent the share, and someone with write access mentions the Igor
  asking for work on an open issue that triage would work
- **THEN** the issue is picked up as any discovered item is, and nothing says it waits

#### Scenario: The wait for the share is told once

- **WHEN** a mention waiting for the share already has that reply, and the share is still spent
  on a later cycle
- **THEN** nothing more is posted until the answer

#### Scenario: The share's wait reply spends nothing of the share

- **WHEN** the Igor posts the reply saying a mention waits for the share
- **THEN** that reply is fixed text, no answering run is marked in the execution log, and the
  share is not spent by it

#### Scenario: A mention waiting for the share is not triaged again

- **WHEN** a mention waiting for the share is handed on again on a later cycle
- **THEN** it keeps its earlier triage verdict, recorded in the execution log so that a restart
  keeps it too, and no model call triages it again

#### Scenario: No comment, no wait reply

- **WHEN** the share is spent and the role's `allow` lacks `comment`
- **THEN** nothing is posted for the mention

### Requirement: One requester's answers are bounded by spend

Answering runs for mentions from one person SHALL spend at most the role-file fraction
`requester_share` of what `conversation_share` allows, counted over the same spend and window as
`conversation_share`. With `requester_share` unset, only `conversation_share` bounds them. A
mention left unanswered because its requester's part is spent SHALL be answered later, and SHALL
get the reply, under the same conditions, that *A mention waiting for the conversation share is
told so* gives.

#### Scenario: One person cannot use the whole share

- **WHEN** one person's mentions have spent the role's `requester_share` of its
  `conversation_share`, and another person with write access mentions the Igor
- **THEN** the other person's mention is answered
- **AND** the first person's next mention waits, is told so once, and is answered once their part
  allows

#### Scenario: An unset requester share leaves only the conversation share

- **WHEN** no role level sets `requester_share`
- **THEN** one person's answers are bounded only by `conversation_share`

### Requirement: Nothing limits the number of answers

Nothing SHALL limit the number of answers an Igor gives to mentions, on one item or in all, by a
count; only their spend is bounded, by `requester_share`, `conversation_share` and the role's
budget, because a count bounds only a proxy for that spend.

#### Scenario: A fourth question is answered

- **WHEN** a colleague with write access has had three questions answered on one item and asks a
  fourth
- **THEN** it is answered, budget permitting, and no count of earlier answers stops it

### Requirement: Ambiguity is asked about rather than guessed at

Where an item cannot be acted on as written, an Igor SHALL say what it needs rather than choose
an interpretation, and the number of such questions SHALL NOT be capped. The item then waits as
`work-triage`'s *An item handed back is not re-worked until something answers* says.

#### Scenario: An item that does not say enough

- **WHEN** a worker cannot act on an item as written
- **THEN** the message on the item says what would let it proceed

#### Scenario: A second question is asked too

- **WHEN** a person's answer still leaves the item unclear
- **THEN** the Igor asks again, and nothing stops it at a count

### Requirement: A requested item records who asked and what they said

Where work is done because somebody asked, the run's entry in the execution log on the state branch
SHALL name the requester and carry their words, except that words from a repository that is not
public, private or internal, SHALL NOT be written to that entry where the state branch's repository
is public; a link to the mention stands in for them.

#### Scenario: A request is traceable to its requester

- **WHEN** an Igor acts because it was asked
- **THEN** the record names who asked and what they wrote

#### Scenario: A private repository's words stay off a public state branch

- **WHEN** work is done because someone asked on a private repository, and the state branch is
  in a public repository
- **THEN** the run's entry names the requester and links the mention, without their words

#### Scenario: Discovered work is unchanged

- **WHEN** an Igor acts on an item it discovered
- **THEN** the record names no requester, because the role's discovery query is the provenance

### Requirement: A person with write access can have an Igor file an issue

Asked by someone with write access, where a mention may get work under *A mention narrows what an
Igor may do*, the Igor SHALL open an issue in the repository of the issue the mention concerns (for a mention on
the Igor's pull request, the issue that pull request is for), with
what was asked, linking the mention and naming who asked, unless an issue already links it. No `@`
in the issue SHALL notify anybody. The run that files it SHALL NOT work it.

#### Scenario: Asked to file an issue by someone with write access

- **WHEN** the role claims on GitHub, and someone with write access mentions an Igor on an open
  pull request the Igor authored for an issue, and asks for an issue
- **THEN** the Igor opens one in the repository of the issue the pull request is for, the
  item's repository, naming what was asked, where, and by whom
- **AND** it does not begin the work

#### Scenario: An issue already links the mention

- **WHEN** an Igor reads a mention asking for an issue, and an issue already links it
- **THEN** the Igor files no second issue

#### Scenario: A copied mention notifies nobody

- **WHEN** the request quotes `@alice`
- **THEN** the filed issue shows the name, and Alice is not notified

#### Scenario: A backtick in the copied words does not free a mention

- **WHEN** the request's words hold a backtick before `@alice`, which would end a code span
  around them
- **THEN** the filed issue still notifies nobody

#### Scenario: A blank line in the copied words does not free a mention

- **WHEN** the request's words hold a blank line before `@alice`, which would also end a code
  span
- **THEN** the filed issue still notifies nobody

#### Scenario: A filed issue is discovered like any other

- **WHEN** a filed issue matches a role's query and lane
- **THEN** that role's Igor finds and triages it as it would any issue, whichever Igor filed it

### Requirement: Filing an issue for a mention needs the `issue` action

A role without `issue` in `allow` SHALL NOT file an issue for a mention.

#### Scenario: A role without the action files no issue

- **WHEN** a role whose `allow` lacks `issue` is asked by someone with write access to file an
  issue
- **THEN** the Igor files nothing

### Requirement: An issue filed outside a repository that is not public copies none of its words

This requirement overrides what *A person with write access can have an Igor file an issue* says of
carrying what was asked. Where a mention on a repository that is not public (a private or internal
one) asks for an issue that the Igor files in another repository, the issue SHALL link the mention and
name who asked, and SHALL copy no words from the mention or its item, so those words stay where
only the mention's repository's readers can read them.

#### Scenario: A private pull request's request reaches a public issue as a link

- **WHEN** the role claims on GitHub, and someone with write access, on the Igor's pull request in
  a private repository, asks for an issue, and the issue the pull request is for is in a public
  repository
- **THEN** the Igor files the new issue in that public repository, linking the mention and naming
  who asked
- **AND** it holds none of the words the mention or the pull request contain

### Requirement: An answer to a question the Igor asked may be acted on

An Igor MAY ask numbered questions, options lettered, in the description of an artifact it
authored, recording each question and option, with its text, in the execution log. Where a reply
from someone with write access mentions the Igor and names an option, such as `2b`, the Igor SHALL
act on it where *A mention narrows what an Igor may do* allows work, matched against the record,
never the artifact alone.

#### Scenario: The question goes in the description

- **WHEN** an Igor asks a numbered question on an artifact it authored
- **THEN** it posts the question in the artifact's description, where a reader of the artifact
  sees it, and the answer arrives as a comment, which shows who wrote it
- **AND** the execution log holds a question record with each question and its options

#### Scenario: A reply from someone without write access chooses nothing

- **WHEN** someone without write access replies to an Igor's question, choosing an option
- **THEN** nothing is acted on, since authority is checked against the reply's author

#### Scenario: An answer selects an option the Igor offered

- **WHEN** an Igor posted a numbered question with options on its own pull request, and someone
  with write access replies mentioning it and writing `2b`
- **THEN** the Igor acts on option b of question 2

#### Scenario: A choice phrased as a go-ahead is still a choice

- **WHEN** someone with write access replies "@igor-backend go ahead with 2b" on a pull request
  where the Igor offered question 2
- **THEN** the Igor acts on option b of question 2
- **AND** it lifts stops on the pull request for the Igors `work-claiming` reads the go-ahead as
  naming

#### Scenario: A lost question record fails safe

- **WHEN** the state branch lost the question record, and someone with write access replies
  mentioning the Igor and writing `2b`
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice

#### Scenario: A reply cannot add a question

- **WHEN** a reply mentioning the Igor names a question it did not post, or an option it did not
  offer
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice

#### Scenario: An answer on an artifact the Igor did not author is only an ordinary mention

- **WHEN** a reply chooses an option on a pull request the Igor did not author
- **THEN** it is treated as an ordinary mention, which may only be answered

#### Scenario: Mentioning a different Igor gets an answer only

- **WHEN** a reply chooses an option but mentions a different Igor than the one that asked
- **THEN** the mentioned Igor answers only, as on any artifact it did not author
- **AND** nothing acts on the option

#### Scenario: A question edited into the description is not a question

- **WHEN** someone edits the artifact's description to add a question or an option the Igor never
  recorded, and a reply mentioning the Igor chooses it
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice
