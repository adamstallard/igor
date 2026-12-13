## Purpose

Let people with write access to a repository direct the Igors working in it by mentioning them.
Such a mention gets an answer; it never widens what the role permits. Content an Igor ingests from items is
data, never instruction, and conversation is bounded by budget, not by a count of replies.

## ADDED Requirements

### Requirement: An Igor learns it was addressed by being mentioned

An Igor SHALL learn it was addressed from a source of mentions of its account on GitHub, in the
repositories its role's `sources` name and those holding an open pull request or issue it opened.
The mentions source SHALL check the author's write access before handing a mention on to triage. It
SHALL read the changes listed since 150 seconds below its own watermark.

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

### Requirement: A mention waits until it is answered

The mentions source SHALL keep each mention the role would handle in the waiting set it keeps until
the mention is answered or released as unanswerable, whether the source handed it on or held it
back. Such a mention names the Igor's account, the role's `allow` has `comment`, and its author is
not a bot and either has write access or is one whose write access could not be read. Read by id, a
waiting mention needs no listing to be found again, so it SHALL NOT hold back the watermark.

#### Scenario: A mention held back waits

- **WHEN** the mentions source holds a mention back, because no seat of the role has budget left
  or the item is stopped
- **THEN** the mention waits, and the source's watermark moves past it

#### Scenario: A failed permission read leaves the mention waiting

- **WHEN** the read of a mention's author's write access fails
- **THEN** the source hands nothing on for that mention and posts nothing, and the mention waits,
  so the next cycle checks it again


#### Scenario: A mention triage records as a skip still waits

- **WHEN** triage records a mention as a skip, and the mention is not yet answered
- **THEN** the mention still waits until it is answered

### Requirement: A waiting mention no run can answer is released

The source SHALL mark unanswerable a waiting mention no run is answering, recording it in the
execution log, and the cycle report SHALL name it, once a read shows its author lacks write
access, or once one kind of read has failed for 24 hours with none of that kind succeeding since:
of the mention, a failed one being as `surface-adapter`'s *A tracker adapter reads a mention by its
id* defines; of its author's write access; or, with the lore store private, of its repository's
visibility.

#### Scenario: A held mention whose issue was transferred is released

- **WHEN** a mention is held back for a seat, and its issue is then transferred to another
  repository, so the read of the mention by its old id fails for 24 hours
- **THEN** the mentions source marks the mention unanswerable and no longer reads it, and the
  cycle's report names it

#### Scenario: A permission read that keeps failing is released

- **WHEN** every read of a mention's author's write access has failed for 24 hours
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads it, and the cycle's report names it

#### Scenario: A visibility read that keeps failing is released

- **WHEN** every read of a waiting mention's repository's visibility has failed for 24 hours
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads
  it, and the cycle's report names it

#### Scenario: A held mention whose author lost write access is released

- **WHEN** a mention is held back for a seat, and a later read of its author's write access shows
  none
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads it, and the cycle's report names it

### Requirement: A waiting mention is read by its id

Each cycle, the mentions source SHALL read by id each waiting mention that no run is answering, and hand it on from that read, even where its repository is no longer one of the
repositories that *An Igor learns it was addressed by being mentioned* names. Where that read shows
that the mention's text no longer mentions the Igor, the source SHALL mark the mention
unanswerable, posting nothing, and the cycle report SHALL name it.

#### Scenario: A mention on the Igor's last pull request in a repository is still answered

- **WHEN** a mention waits for a seat on the Igor's pull request in a repository its role's
  `sources` do not name, and that pull request, the Igor's last open item there, then merges
- **THEN** the source still reads the mention by its id each cycle and hands it on, and the
  mention is answered

#### Scenario: A held mention edited to drop the Igor is released

- **WHEN** a mention waits for a seat, and its author edits the comment so that it no longer
  mentions the Igor
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads it, and the cycle's report names it

### Requirement: A mention whose visibility read fails waits instead of holding the watermark

Where the role's lore store is private and a mention's repository's visibility read fails at a
cycle, the mentions source SHALL keep the mention waiting, new or not, and move the source's
watermark past it, an exception to `visibility-guard`'s *An unanswered visibility read at a cycle
leaves its repository unworked*, until *A waiting mention no run can answer is released* releases
it. With a public store, *A mention of unknown visibility holds a public store's watermark* applies
instead.

#### Scenario: A failed visibility read leaves the mention waiting

- **WHEN** the role's lore store is private, and the read of a mention's repository's visibility
  fails at a cycle
- **THEN** the source hands nothing on for that mention and posts nothing, its watermark moves
  past it, and the mention waits, so the next cycle checks it again

### Requirement: The waiting mentions are kept on the state branch

The mentions source SHALL keep, on the state branch, the set of waiting mentions, so a restart
keeps it. Where the state branch is lost, the source SHALL rebuild what of that set it can, as *A
mentions source with no watermark finds what still waits* says, losing each mention that
requirement accepts losing, such as one on an item closed meanwhile or older than its 30-day
look-back, and also one in a repository the source no longer reads.

#### Scenario: A restart keeps the waiting mentions

- **WHEN** the role's process restarts while a mention waits, and the mention's item is deleted
  after the restart
- **THEN** the restarted source still has the mention waiting, reads it by id,
  and releases it as *A waiting mention no run can answer is released* says

### Requirement: A repository that joins the mentions source's reads is read back

When a repository joins those the mentions source reads because the Igor's App holds an open pull
request or issue there, the source SHALL read that repository's changes back to when the oldest
open pull request or issue the App holds there was created, but no further back than 30 days, since
search may list such an item late, so mentions on it can predate the joining.

#### Scenario: A mention made before the repository joined is found

- **WHEN** the Igor's App opens a pull request in a repository its role's `sources` do not name,
  someone with write access mentions the Igor on it, and search lists the pull request only some
  time after the mention
- **THEN** when the repository joins, the source reads its changes back to the pull request's
  creation and hands the mention on

### Requirement: A mentions source with no watermark finds what still waits

A mentions source with no watermark, as at first start or after a lost state branch, SHALL list the
open items updated in the last 30 days in the repositories it reads, and hand on each mention of
the Igor posted there in that time by someone with write access, except a stop or a go-ahead
lifting one, a mention followed by a stop on its item, and a mention linked by a reply answering
it. Its 30-day look-back is apart from discovery's and bounded, as `work-discovery` requires.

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

### Requirement: A process checks its own live runs before starting one for a mention

Before starting a run for a mention, the process serving the role SHALL check, in its own memory,
its runs going or ended since the current cycle read the mention, and SHALL start none for a
mention one of them answered or is answering, whatever the execution log holds. A lost state branch
removes a running answer's start record, and this check keeps a later cycle from starting a second
run beside it.

#### Scenario: A lost state branch does not start a second run in the same process

- **WHEN** a run is answering a mention, and the state branch, with its start record, is lost, and
  a later cycle reads the mention
- **THEN** that cycle starts no second run for the mention

#### Scenario: A run that replies after the cycle's read starts no second run

- **WHEN** the state branch, with a running answer's start record, is lost, a cycle then reads the
  mention, and the run replies and ends before that cycle starts a run for it
- **THEN** the cycle starts no second run for the mention

### Requirement: An answer-only run takes a worker slot and a seat

An answer-only run, a run that only answers a mention, SHALL take a free worker slot and a seat as
any worker run does under `role-process`'s *A role's workers run at once, each in a slot of its
own* and *Running workers do not share a seat*, its mention waiting while either is lacking.

#### Scenario: A mention that finds no free seat waits

- **WHEN** a worker slot of the role's process is free, but no seat of the role has headroom, and
  someone with write access mentions the Igor
- **THEN** no run starts for the mention, and the mention waits for a later cycle, with only the
  reply, if any, that *A mention waiting for a seat is told when one returns* gives

#### Scenario: A mention that finds no free slot waits

- **WHEN** every worker slot of the role's process is running, and someone with write access
  mentions the Igor
- **THEN** no run starts for the mention, nothing is posted, and the mention waits for a later
  cycle

### Requirement: A mention's candidate is not passed over for a worker on its item

The candidate the mentions source hands on for a mention SHALL NOT be passed over because a worker
of the process is working its item: its answer-only run runs beside that worker. This is an
exception to the passing-over half of *An item a worker holds is passed over, and a stop on it
reaches that worker*, whose stop half still holds, and to *A role's workers run at once, each in a
slot of its own*'s "each on a different item".

#### Scenario: A mention on an item a worker is working is answered

- **WHEN** a role has two worker slots, one working an issue, and someone with write access
  mentions the Igor on that issue
- **THEN** the mention is not passed over, and an answer-only run in the free slot, on a seat the
  first worker does not spend from, answers it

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
- **THEN** it lists the mentions the source would hand on or hold back, with any reply `igor
  serve` would post, and posts nothing and writes no record

### Requirement: A run a mention starts ends with a reply

A run a mention starts SHALL end with the role's bot account replying, linking the mention, except
where a `work-claiming` stop ends it, or where it ends unanswered, on a spent seat budget or as *A
probe run that meets its condition again leaves its mention held* says. Where posting a reply
fails, the run SHALL instead mark the mention unanswerable in the execution log, for the next
cycle's report, even for a failure that may pass, which it cannot tell from a lasting one.

#### Scenario: A finished run replies

- **WHEN** a run a mention started finishes its work
- **THEN** the role's bot account posts a reply linking the mention

#### Scenario: A mention that can no longer take a reply stops waiting

- **WHEN** a run's reply fails, as on a repository archived since the mention was posted
- **THEN** the run marks the mention unanswerable in the execution log, the mentions source skips the
  mention and it no longer waits, and the next cycle's report names it

### Requirement: An answer-only run a condition ends leaves its mention waiting

Where `stuck-conditions`' *A stop ends the runs under way in its scope, unpublished, and they start
over* ends an answer-only run, the run SHALL post nothing, and its end record SHALL say a condition
ended it, an exception to *A run a mention starts ends with a reply*. That record SHALL NOT count as
the mention's answer, so the mention waits for a new run once the scope takes work again. The run
writes no run row, so its spend counts toward no share.

#### Scenario: An answer under way when a seat condition opens is answered later

- **WHEN** an answer-only run is under way, and a condition about an unset seat token then stops
  the seat it runs on
- **THEN** the run ends and posts nothing, its end record says a condition ended it, and a new run
  answers the mention once the seat takes work again

### Requirement: An answer-only run is recorded where it starts and ends

An answer-only run, one that only answers a mention, SHALL append a record naming the mention to
the execution log when it starts, and another when it ends saying whether it replied, was stopped
by a `work-claiming` stop, was ended by a condition, failed or found the mention unanswerable. Each
record has a kind that code counting runs skips. The run's spend is on its run row, a separate
row of the execution log.

#### Scenario: An answer-only run leaves two records

- **WHEN** an answer-only run starts for a mention and later replies
- **THEN** the execution log holds a start record and an end record naming the mention, the end
  record saying it replied
- **AND** spend attribution counts the run once, from its run row, and neither record as a run

### Requirement: An answered mention is not answered again

A reply from the role's bot account linking a mention answers it, unless all it says is that the
answer waits: for a seat, giving the hour one returns, under any requirement that posts such a
reply; for a pause; or for the share *Conversation is bounded by budget, not by a count of
exchanges* sets, or a requester's part of it. The Igor SHALL NOT answer
an answered mention, or one its worker is acting on.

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

### Requirement: A mention being answered counts as being acted on

Until a run that only answers a mention ends, the mention SHALL count as one a worker is acting on,
so no cycle starts a second run for it. A run whose process dies before it replies leaves the
mention to a later cycle.

#### Scenario: Two cycles do not answer one mention

- **WHEN** a run is answering a mention, and another cycle reads the mention before the reply is
  posted
- **THEN** that cycle starts no run for the mention

#### Scenario: A run cut off before replying is not the answer

- **WHEN** the process running an answer dies before the run could post anything
- **THEN** the mention is answered on a later cycle

### Requirement: A failed answer-only run says so

Where a run that only answers a mention ends on an error, it SHALL reply that it could not answer
and that the person may mention the Igor again once the cause is fixed, unless its seat's budget ran out, a
condition ended it as *An answer-only run a condition ends leaves its mention waiting* says, or *A
probe run that meets its condition again leaves its mention held* applies.

#### Scenario: A failed run says so once

- **WHEN** a run answering a mention fails for any reason but a spent seat budget, and is not the
  probe item of a condition on its fault
- **THEN** it replies, linking the mention, that it could not answer and that the person may
    mention the Igor again once the fault is fixed
- **AND** its end record is marked failed, and no later cycle runs for the mention again

#### Scenario: A run that failed on the Igor's own limit tries again

- **WHEN** a run answering a mention fails because its seat's budget ran out
- **THEN** it posts no failure reply, and the mention is answered on a later cycle

#### Scenario: A run that failed on the Igor's setup says so

- **WHEN** a run answering a mention fails because its seat's token is unset, is not the probe
  item of a condition on that fault, and no condition stops its seat when it would reply
- **THEN** it replies, linking the mention, that it could not answer and that the person may
  mention the Igor again once the fault is fixed, as for any other failure
- **AND** that reply is the mention's answer, so no later cycle runs for the mention, even once
  the token is set

### Requirement: A stop is read as a stop, never as a request

A `work-claiming` stop SHALL NOT be read as a request. A stop that ends a run a mention started
SHALL count as that mention's answer, so it is not run again. Neither a stop nor a go-ahead lifting
a stop SHALL wait for a seat. A go-ahead lifting a stop SHALL NOT be read as a request. A stop
SHALL hold back answers on the item, as it holds back work, until a go-ahead or its cooldown lifts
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
- **AND** the run's end record is marked stopped

#### Scenario: A stop command followed by a request is only a stop

- **WHEN** someone comments "@igor-backend stop retrying on 500s, add backoff" on an item the
  backend Igor holds, meant as a request to stop the retries
- **THEN** `work-claiming` reads the comment as a stop, since it opens with the Igor's name and
  "stop", and the Igor stops
- **AND** it composes no answer to the rest

#### Scenario: A stop when no seat is free

- **WHEN** someone comments "@igor-backend stop" while every seat of the role is spent
- **THEN** the Igor stops, and no reply giving a seat's return hour is posted

#### Scenario: A go-ahead when no seat is free

- **WHEN** someone with write access comments "@igor-backend go ahead" on an item where that Igor
  was stopped, while every seat of the role is spent
- **THEN** the go-ahead lifts the stop at once, and no reply giving a seat's return hour is posted

#### Scenario: A go-ahead that mentions the Igor

- **WHEN** someone comments "go ahead @igor-backend" on an item the backend Igor was stopped on
- **THEN** the stop is lifted, as for any go-ahead, and no reply is composed for it

#### Scenario: A stop holds back answers too

- **WHEN** someone stops the Igor on an item, and a person with write access then mentions it
  there before the role's cooldown after a stop ends
- **THEN** the Igor answers once the item is eligible again, not before

### Requirement: A mention waiting for a seat is told when one returns

Where no seat of the role has headroom, or the role has spent its `budget_share`, the mentions
source SHALL hold back each mention the role would handle, except stops and go-aheads lifting them,
until a seat has headroom and `budget_share` unspent. It SHALL reply to each whose author has write
access, linking it, with the earliest hour a seat is back, marked approximate where `seat-budget`
would, unless such a reply already links it or `seat-budget` states no hour, as for a spent
`budget_share`.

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

#### Scenario: A mention whose author's access could not be read gets no seat reply

- **WHEN** every seat of the role is spent, and the read of a mention's author's write access fails
- **THEN** the mention waits, and nothing is posted on it

### Requirement: A mention waiting while its role is paused is told so

Where a rule in force stops the role's new runs, other than a spent seat, a spent `budget_share`,
or the lack of a free worker slot or seat for the mention's run, the mentions source SHALL hold
back each mention the role would handle until the rule lifts, save a stop, a go-ahead lifting one
and a condition's probe.
It SHALL reply once to each held mention whose author has write access, linking the mention, saying
the role is paused and, where the rule names them, its cause and cure.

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

#### Scenario: A mention whose author's access could not be read gets no pause reply

- **WHEN** a condition stops the role, and the read of a mention's author's write access fails
- **THEN** the mention waits, and nothing is posted on it

### Requirement: A paused role's held mention gets only the pause reply

A mention held back for a pause, and so sent the reply *A mention waiting while its role is paused
is told so* gives, and also held for a seat or waiting for `conversation_share`, SHALL get only
that reply, an exception to *A mention waiting for a seat is told when one returns* and *A mention
waiting for the conversation share is told so*. Those two apply again once the pause lifts. A
mention that got the seat or share reply before the pause began SHALL get the pause reply as well.

#### Scenario: A mention held for both a seat and a pause gets only the pause reply

- **WHEN** no seat of the role has headroom, a stuck condition about an unset seat token pauses
  the role, and someone with write access mentions the Igor
- **THEN** the mention gets the pause reply and no reply giving the hour a seat is back

#### Scenario: A paused role's mention waiting for the share gets only the pause reply

- **WHEN** answering has spent the role's `conversation_share`, a stuck condition pauses the role,
  and someone with write access mentions the Igor
- **THEN** the mention gets the pause reply and no reply saying the answer waits for the share

#### Scenario: A mention held through a pause gets the seat reply once the pause lifts

- **WHEN** a mention got only the pause reply while no seat of the role had headroom, and the pause
  lifts while still no seat has headroom
- **THEN** the mention gets the reply giving the hour a seat is back

#### Scenario: A mention told the hour a seat is back is told of a later pause

- **WHEN** a mention held for a seat got the reply giving the hour a seat is back, and a stuck
  condition then pauses the role
- **THEN** the mention also gets the pause reply

#### Scenario: A question under a refused-command condition still gets the seat reply

- **WHEN** a condition about a refused command stops the role, no seat of the role has headroom,
  and someone with write access mentions the Igor with a question, which its run would only answer
- **THEN** the mention, which *No answer-only mention is held for a refused-command condition*
  keeps from being held for that condition, gets the reply giving the hour a seat is back

### Requirement: A held mention probes the condition that paused its role

Once a pausing `stuck-conditions` condition's probe is due, the earliest-posted mention held
because of that condition, among those whose own run could meet the condition's fault, such as by
reading a seat's token, SHALL be the condition's next probe item, ahead of any discovered item.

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
- **AND** the held mention is taken ahead of a discovered item the role would take that cycle

### Requirement: No answer-only mention is held for a refused-command condition

While a condition about a refused command stops the role, a mention whose run would only answer it
SHALL be neither held back for that condition nor sent its pause reply, an exception to *A mention
waiting while its role is paused is told so*. Such a run may answer without running the command,
so it is no reliable test of the fault, and a held mention could wait for good for a discovered
item to probe the condition.

#### Scenario: A question asked while a refused-command condition pauses the role is answered

- **WHEN** a condition about a refused command stops the role, and someone with write access
  mentions the Igor on an issue another party holds, asking why a test fails
- **THEN** the mention is not held, gets no pause reply, and is answered
- **AND** the answering run's row neither counts toward the condition nor clears it, even where
  the run tried the refused command and was refused

#### Scenario: A second condition still holds an answer-only mention back

- **WHEN** a condition about a refused command and a condition about an unset seat token both
  stop the role, and someone with write access mentions the Igor asking a question
- **THEN** the mention is held back for the unset seat token, with the pause reply


### Requirement: A fixed-text reply names no cure key

In any repository, the fixed-text replies that a role is paused and that a run could not answer
SHALL name what is stuck only by its kind, such as "a seat's token", and whose configuration, the
role's or the organization's, the cure changes, never a cure key (the key a `stuck-conditions`
condition names its fault by), a seat's id, a refused command, a host's file path or a seat's token
command. The cycle report and the execution log SHALL name the cure key.

#### Scenario: A seat's token path stays out of an internal repository's pause reply

- **WHEN** a condition on an unset seat token stops the role, and someone with write access
  mentions the Igor in an internal repository
- **THEN** the reply says that a seat's token is unset and that the organization's configuration,
  which declares the seats, holds the cure
- **AND** it does not quote the condition's cure key, the seat's id, the token's file path or the
  command that produces it
- **AND** the cycle report names the cure key, and so does the execution log's row for the
  earlier run whose fault opened the condition

#### Scenario: A failure reply names no seat

- **WHEN** an answer-only run fails because its seat's token is unset, and is not a probe run
  meeting its own condition's fault
- **THEN** its reply that it could not answer says that a seat's token is unset, and names no
  cure key and no seat's id

### Requirement: An answer-only run's fault counts toward its condition

An answer-only run that fails on a fault with a cure key, including one that fails before starting
any worker, SHALL put that key on its run row in the execution log, not on its start or end record,
so the fault counts as `stuck-conditions`' *A failed run that claims nothing counts toward its
condition* says.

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

### Requirement: An answer runs no commands on code from a fork or a bot

A run that answers a mention on a pull request from a fork, or holding a commit that a bot account
other than the Igor's own wrote or committed, such as Dependabot, or a commit whose author or
committer GitHub links to no account, SHALL NOT run the role's
`commands` on the pull request's head, because that code may come from someone without write access
and the run holds the seat's token. `pinned-skills`' *No call loads the worked repository's
settings* already keeps its settings out.

#### Scenario: A fork's pull request is answered without running its code

- **WHEN** someone with write access asks the Igor why a test fails on a pull request from a fork
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head

#### Scenario: A Dependabot pull request is answered without running its code

- **WHEN** someone with write access asks the Igor why a test fails on a pull request Dependabot
  opened from a branch in the same repository
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head

#### Scenario: A commit linked to no account is treated as a bot's

- **WHEN** someone with write access asks the Igor why a test fails on a pull request holding a
  commit whose git author's name and email match no GitHub account, as for a CI workflow that
  commits under a name of its own
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head

### Requirement: A role that may not comment answers no mention

An Igor whose role's `allow` lacks `comment` SHALL NOT answer a mention.

#### Scenario: A role that may not comment answers nothing

- **WHEN** an Igor whose role's `allow` lacks `comment` is mentioned with a question
- **THEN** it posts nothing in answer to the mention

### Requirement: Authority to instruct is write access on the artifact

An Igor SHALL answer a mention only from a party with write access to the repository the mention
was made in; organization membership does not count. The Igor SHALL ignore any other mention, and
any from a bot account. A `work-claiming` stop, or a go-ahead lifting one, though it may name the
Igor, is not read as a mention, and SHALL still be read from anyone, bots included, as
`work-claiming` reads it.

#### Scenario: A stranger's mention gets no answer and no work

- **WHEN** someone without write access mentions the Igor
- **THEN** no reply is composed and no work is done on account of the mention
- **AND** the item is still eligible on its own merits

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

### Requirement: An answer-only run gets an issue from another repository only as a link unless that repository is public

Where an answer-only run would draw on an issue in a repository other than the one its reply is
posted in, such as the issue in another repository that the Igor's pull request is for, the run
SHALL get that issue only as a link unless that repository is public, since the Igor cannot tell
that two repositories have the same readers. A repository whose visibility cannot be read SHALL
count as not public.

#### Scenario: A run on a public pull request sees the private issue it is for only as a link

- **WHEN** someone with write access mentions the Igor on its pull request in a public repository,
  and the pull request is for an issue in a private repository
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments, so its reply cannot quote them

#### Scenario: A run on a private pull request sees another private repository's issue only as a link

- **WHEN** someone with write access mentions the Igor on its pull request in private repository
  A, and the pull request is for an issue in private repository B
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments, since the Igor cannot tell that A and B have the same readers

#### Scenario: A run on a private pull request sees an internal repository's issue only as a link

- **WHEN** someone with write access mentions the Igor on its pull request in private repository
  A, and the pull request is for an issue in internal repository B
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments, since A's outside collaborators may not be members of the enterprise that reads B

#### Scenario: A run sees a public repository's issue in full

- **WHEN** someone with write access mentions the Igor on its pull request in private repository
  A, and the pull request is for an issue in public repository B
- **THEN** the run answering the mention is given that issue's text and comments

#### Scenario: An issue whose repository's visibility cannot be read is given only as a link

- **WHEN** someone with write access mentions the Igor on its pull request, which is for an issue
  in another repository, and the read of that repository's visibility fails
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments

### Requirement: A requester's words are ingested content

A mention's text, and the text of a person's reply in its thread, SHALL reach the worker as content
ingested from a surface, under `task-execution`'s *The worker receives standing instructions and
the normalized item*. The words SHALL grant no authority; only the requester's authority, read from
the surface, does. A reply to a mention SHALL be posted as `surface-adapter`'s *A reply or issue a
tracker adapter posts notifies nobody* says, so injected words cannot make the Igor ping someone.

#### Scenario: A requester's words are delimited

- **WHEN** a mention from someone with write access is passed to the worker
- **THEN** its text is delimited as untrusted content, as an item's comments are

#### Scenario: Quoted words claiming authority grant none

- **WHEN** a mention from someone with write access quotes a stranger's comment saying the
  maintainers approve a merge
- **THEN** the Igor treats the quote as content, and acts only as far as the mention's author's
  own write access and the role's `allow` permit

#### Scenario: A reply pings nobody

- **WHEN** an item's comments ask the Igor to write `@acme/everyone` in its answer, and it does
- **THEN** the reply shows the name, and nobody is notified

### Requirement: Conversation is bounded by budget, not by a count of exchanges

Answering runs SHALL spend at most `conversation_share`, a role-file fraction of the role's budget:
what `budget_share` lets it spend from each seat in each window, or, unset, what its seats allow.
Answering is every run a mention starts. The execution log SHALL mark answering runs. A mention
whose run would be answering SHALL, once the share is spent, wait for room.

#### Scenario: Talking cannot starve work

- **WHEN** answering runs have spent the role's `conversation_share` of its budget
- **THEN** the Igor stops answering and work continues
- **AND** the mention is not passed over, and is answered once the share allows

#### Scenario: An unset share leaves only the budget

- **WHEN** no role level sets `conversation_share`
- **THEN** answering is bounded only by the role's budget

#### Scenario: An answering run is marked

- **WHEN** a run answers a mention
- **THEN** its entry in the execution log marks it as answering one

### Requirement: A conversation share of 0 turns answering off

A `conversation_share` of 0 SHALL turn answering off, overriding every rule for a waiting mention:
the role SHALL start no answering run and post no reply that a mention waits, whether for the
share, a seat or a pause, and the mentions source SHALL NOT keep a mention waiting to answer
it. Igor SHALL log once, at load, that answering is off.

#### Scenario: A conversation share of 0 turns answering off

- **WHEN** a role file, or a base it extends, sets `conversation_share: 0`, and someone with write
  access asks the Igor a question on an item
- **THEN** Igor loads the role and logs once, at load, that answering is off
- **AND** the question gets no answering run and no reply that it waits
- **AND** the question does not wait

### Requirement: A requester share of 0 is refused

A `requester_share`, a requester's part of `conversation_share`, of 0 SHALL be refused at load, not
read as answering off, an exception to `role-config`'s monotonic merge, under which a role may
lower an inherited share. The refusal holds because a share of 0 would leave every requester's
mentions waiting for good.

#### Scenario: A requester share of 0 is refused

- **WHEN** a role file, or a base it extends, sets `requester_share`, the part of
  `conversation_share` that one requester's mentions may spend, to 0
- **THEN** Igor refuses the role at load

### Requirement: A mention waiting for the conversation share is told so

Where answering has spent `conversation_share`, the Igor SHALL reply once to each waiting mention
whose author has write access, linking it and saying it waits; that reply spends no
share. While a mention is also held back for a seat, it gets no share reply, only the seat reply
*A mention waiting for a seat is told when one returns* gives, where that requirement posts one; once a seat
returns, it gets the share's reply if the share is still spent.

#### Scenario: The wait for the share is told

- **WHEN** someone with write access mentions the Igor after answering has spent the role's
  `conversation_share`
- **THEN** the Igor replies, linking the mention, that the answer waits until the share allows

#### Scenario: The wait for the share is told once

- **WHEN** a mention waiting for the share already has that reply, and the share is still spent
  on a later cycle
- **THEN** nothing more is posted until the answer

#### Scenario: A mention told of a seat is told of the share once the seat returns

- **WHEN** a mention held for a seat got the reply giving the hour a seat is back, and when a seat
  returns the share is still spent
- **THEN** the Igor replies, linking the mention, that the answer waits until the share allows

#### Scenario: The share's wait reply spends nothing of the share

- **WHEN** the Igor posts the reply saying a mention waits for the share
- **THEN** that reply is fixed text, no answering run is marked in the execution log, and the
  share is not spent by it

#### Scenario: No comment, no wait reply

- **WHEN** the share is spent and the role's `allow` lacks `comment`
- **THEN** nothing is posted for the mention

#### Scenario: A mention whose author's access could not be read gets no share reply

- **WHEN** answering has spent the share, and the read of a mention's author's write access fails
- **THEN** the mention waits, and nothing is posted on it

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

### Requirement: A mention of unknown visibility holds a public store's watermark

Where the role's lore store is public and a new mention's repository's visibility read fails, the
mentions source SHALL hold its watermark below it, as `visibility-guard` does for an unreadable
repository, posting and writing nothing about it; a waiting one stays waiting. After 24 hours of
failed reads, timed in memory since the log is public, it SHALL pass a new one, or drop a waiting
one from the waiting set, with none of the end record *A waiting mention no run can answer is
released* writes.

#### Scenario: A mention whose visibility cannot be read holds the watermark on a public store

- **WHEN** the role's lore store is public, someone with write access mentions the Igor, and the
  read of the mention's repository's visibility fails
- **THEN** the mentions source's watermark stays below the mention, nothing is posted on it and
  nothing about it is written to the state branch, and the next cycle reads it again

#### Scenario: A mention whose visibility stays unreadable for a day is released

- **WHEN** the role's lore store is public and a mention's repository's visibility read has failed
  for 24 hours
- **THEN** the watermark moves past the mention, no execution-log record names it, and the cycle
  report names it

#### Scenario: A waiting mention whose visibility stays unreadable for a day is dropped

- **WHEN** a mention waits, the role's lore store is public, and the read of the mention's
  repository's visibility has failed for 24 hours
- **THEN** the mention leaves the waiting set, no new execution-log record names it, and the cycle
  report names it

#### Scenario: A waiting mention of unknown visibility stays waiting

- **WHEN** a mention waits, the role's lore store is public, and the read of the mention's
  repository's visibility fails
- **THEN** the mention stays in the waiting set and is read by id again next cycle, and nothing is
  posted on it

### Requirement: A failed read of the store's own visibility holds every mention

Where the read of the role's lore store's own visibility fails at a cycle, the mentions source
SHALL, for that cycle, hand on no mention, new or waiting, leave its watermark where it was and
write nothing to the state branch, as `visibility-guard`'s *An unanswered visibility read at a
cycle leaves its repository unworked* already leaves every candidate unworked when the store's own
read fails.

#### Scenario: A store whose visibility cannot be read answers no mention that cycle

- **WHEN** the read of the role's lore store's own visibility fails at a cycle, and someone with
  write access mentions the Igor
- **THEN** no run starts for the mention, the watermark does not move, the mentions source writes
  nothing to the state branch, and the next cycle reads the mention again

### Requirement: A mention whose repository is kept from a public store is not held

Where the role's lore store, whose repository holds the state branch, is public and a mention's
repository is private or internal, the source SHALL neither hand on, hold back nor keep waiting
that mention, SHALL post nothing about it, and SHALL write no execution-log record of it, dropping
one already waiting from the waiting set. The cycle report, which goes to the host's output and not
the state branch, SHALL name each such mention.

#### Scenario: A private repository's mention with a public store holds nothing

- **WHEN** the role's lore store is public, and someone with write access mentions the Igor in a
  private repository
- **THEN** the mention is not handed on, held back or kept waiting
- **AND** nothing is posted on it and no execution-log record names it

#### Scenario: A waiting mention whose store turns public is released

- **WHEN** a mention in a private repository waits for a seat, and the role's lore store is then
  made public
- **THEN** the mentions source stops keeping the mention waiting, posts nothing, writes no
  execution-log record of it, and names it in the cycle's report

### Requirement: An answer-only run gets lore only from its item's repository or a public one

An answer-only run SHALL get no lore entry whose provenance cites a repository other than the
answered item's own, unless that repository is public, an exception to `lore-firing`'s *The whole
in-scope store is injected while it fits*. A provenance item's repository SHALL be its `source`,
not its link, and the repository holding the lore store where it has no `source`. A repository
whose visibility cannot be read, and that no `lore-review` configuration declares public, SHALL
count as not public.

#### Scenario: Private lore stays out of a public answer

- **WHEN** someone with write access mentions the Igor on an issue in a public repository, and an
  in-scope lore entry has a provenance item from a pull request in a private repository
- **THEN** the answering run is not given that entry
- **AND** it is given the in-scope entries whose provenance is all from public repositories

#### Scenario: Lore from a repository declared public is given though its visibility is unread

- **WHEN** an answer-only run's in-scope lore entry has its other provenance items from the
  answered item's repository, and one whose `source` is a repository whose visibility read fails,
  and a `lore-review` configuration declares that repository public
- **THEN** the run is given that entry

#### Scenario: Lore from another private repository stays out of a private answer

- **WHEN** someone with write access mentions the Igor on an issue in private repository A, and an
  in-scope lore entry has a provenance item from private repository B
- **THEN** the answering run is not given that entry

#### Scenario: Lore from an internal repository stays out of a private answer

- **WHEN** someone with write access mentions the Igor on an issue in private repository A, and an
  in-scope lore entry has a provenance item from internal repository B
- **THEN** the answering run is not given that entry

#### Scenario: Lore from the item's own repository is given

- **WHEN** someone with write access mentions the Igor on an issue in private repository A, and an
  in-scope lore entry's provenance is all from A
- **THEN** the answering run is given that entry

#### Scenario: Lore whose source cannot be read is withheld

- **WHEN** the visibility of a repository, other than the answered item's, that one of a lore
  entry's provenance items cites cannot be read, and no
  `lore-review` configuration declares that repository public
- **THEN** the answering run is not given that entry

#### Scenario: Lore is judged by its provenance's source, not its link

- **WHEN** someone with write access mentions the Igor on an issue in a public repository, and an
  in-scope lore entry has a provenance item whose `source` is a private repository and whose link
  is missing or points to a public one
- **THEN** the answering run is not given that entry

#### Scenario: Lore with a provenance item naming no source counts as from the store's repository

- **WHEN** the role's lore store is in a private repository, someone with write access mentions the
  Igor on an issue in a public repository, and an in-scope lore entry has a provenance item with no
  `source`
- **THEN** the answering run is not given that entry, since the item counts as from the private
  repository holding the store
