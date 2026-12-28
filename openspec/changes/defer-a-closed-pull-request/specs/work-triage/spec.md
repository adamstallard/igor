## ADDED Requirements

### Requirement: A pull request closed without merging defers its item, and asks why

Where a candidate item has a pull request this Igor opened from a run on it, closed without being
merged, the Igor SHALL NOT work the item until something answers the deferral after the close: a
reply or edit that *Only a writer answers a deferral* accepts, a hand-over, or the claim a run of
`igor run --claim` posts. Until then it SHALL ask on the item what the close meant, once per close.
A close does not say why, and a retry could propose the same change again.

#### Scenario: A closed pull request is not retried unanswered

- **WHEN** an Igor's pull request for an item was closed without merging, and nothing has
  answered the deferral since the close
- **THEN** the item is not worked again

#### Scenario: A closed pull request is not work in flight

- **WHEN** the Igor's only pull request for an item was closed without merging
- **THEN** the in-flight skip does not apply to the item, which is deferred and asked about
  instead

#### Scenario: The Igor asks what the close meant, once

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it says on the item that it has stopped, and asks whether to try another approach
- **AND** where a source's query returned the item in the cycle that posts the question, it says
  that a reply from someone with write access has it triage the item again, that anyone who can name
  the Igor in the holder field (on GitHub, add its `igor:<role>` label, after removing it if it is
  there) can have it start work without triage, and that closing the item drops it
- **AND** it does not ask about that close again, on any later cycle

#### Scenario: An answer restarts it

- **WHEN** a source's query returns the item, and someone with write access replies on it after the
  close, or edits it after the close other than by naming the Igor in the holder field
- **THEN** the item goes through triage like any other candidate, and is worked if triage accepts
  it, although the closed pull request is still linked to it

#### Scenario: A question that could not be posted is posted later

- **WHEN** the question is not posted in the cycle that finds the close, because posting it fails or
  the budget gate names no seat, and nothing moves the item's `updatedAt` afterwards
- **THEN** the item is not worked again, and a later cycle posts the question

#### Scenario: A second close is asked about too

- **WHEN** the pull request a restarted item produced is closed without merging as well
- **THEN** the Igor asks about that pull request, and the item is deferred again

#### Scenario: A pull request closed again is asked about again

- **WHEN** the Igor asked about a pull request's close and a writer answered, and the pull request is
  then reopened and closed without merging a second time
- **THEN** the item is deferred again, and the Igor asks about the second close

#### Scenario: A merged pull request is not a close

- **WHEN** an Igor's pull request for an item was merged
- **THEN** none of this applies

#### Scenario: Only the Igor's own pull request

- **WHEN** a pull request for the item was opened by somebody else and closed without merging
- **THEN** none of this applies, because the Igor proposed nothing that was closed

#### Scenario: An item someone else holds is not asked about

- **WHEN** an Igor's pull request for a GitHub issue was closed without merging, and the issue
  carries another Igor's `igor:` label, or is assigned to a person and carries no `igor:` label
- **THEN** the Igor asks nothing, since *An item someone else holds is not claimed* counts the issue
  as held by someone else

#### Scenario: Closing the item is still how to say no

- **WHEN** the item itself is closed
- **THEN** it leaves discovery, and nothing is asked

### Requirement: The item itself shows whether a close was answered

The Igor SHALL read from the item, never from the record of handed-back items, whether anything has
answered since its pull request was closed, and whether it has already asked about that close.

#### Scenario: A lost record does not restart it

- **WHEN** the Igor has asked about the close and nothing has answered since, and the record of
  handed-back items, `deferred.json`, is then lost or pruned
- **THEN** the item is not worked again, and the question is not asked again

#### Scenario: A reply before the question leaves nothing to ask

- **WHEN** someone with write access replies on the item after the close, before the Igor has posted
  its question
- **THEN** the Igor does not post the question, and the item goes through triage like any other
  candidate

### Requirement: A closed pull request brings its item back to triage

Each cycle, the Igor SHALL search for its own pull requests closed without merging, and SHALL
consider as a candidate the item the adapter links each one to, whatever discovery's watermark says,
because when a pull request's text does not say `Closes #n` for its item, closing it leaves the
item's `updatedAt` unchanged. The role's lane SHALL NOT hold the question back, since the Igor
already worked the item.

#### Scenario: A close of a pull request that only mentions its item is found

- **WHEN** the Igor's pull request says `Answers #31` and is closed without merging, and nothing
  else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and the Igor asks on #31 what the close meant

#### Scenario: A close of a pull request that closes its item is found

- **WHEN** the Igor's pull request says `Closes #30` and is closed without merging
- **THEN** the next cycle considers #30, and the Igor asks on #30 what the close meant

#### Scenario: An item outside the role's lane is still asked about

- **WHEN** a person handed the Igor an item outside its role's lane, and the Igor's pull request for
  it was closed without merging
- **THEN** the Igor asks its question on the item, although triage would not choose an item outside
  the lane by itself
- **AND** after a writer's reply the item is still not worked, since triage finds it outside the lane
- **AND** a person adding the Igor's label again does start work on it

### Requirement: Which repositories are searched for closes

The Igor SHALL search for closes each repository that a source of the role names, and each repository
of an item that a source's query returned that cycle. It SHALL NOT search a repository whose
candidates `visibility-guard` keeps the Igor from working.

#### Scenario: A close in a repository no source names is found

- **WHEN** no source names `acme/api`, an earlier cycle searched it because a source's query
  returned its items, that search left a search mark, and the Igor's pull request there is then
  closed without merging
- **THEN** the next cycle whose query returns an item of `acme/api` finds the close

#### Scenario: A close passed over is found later

- **WHEN** a search of a private repository left a search mark, the store, which holds the state
  branch, was then made public, so that the repository went unsearched, the Igor's pull request
  there was closed without merging, and the store is made private again
- **THEN** the next search of that repository finds the close

### Requirement: Visibility is read before a search for closes

Before it searches a repository for closes, the Igor SHALL read that repository's visibility and the
store's in the same cycle, as `visibility-guard` has it do for a candidate's repository, because the
record of searches would show a private repository's activity on a public store's state branch.

#### Scenario: A private repository's closes stay off a public store

- **WHEN** a source names a private repository, no query returns an item of it, and the store is made
  public while the Igor runs, before the Igor's pull request in that repository is closed without
  merging
- **THEN** each cycle that starts while the store is public reads both visibilities, does not search
  that repository, and writes nothing about its closes to the state branch

#### Scenario: A visibility read that fails puts the search off

- **WHEN** GitHub does not answer the read of a repository's visibility in a cycle
- **THEN** that cycle does not search the repository for closes, and its search
  mark stays as it was

### Requirement: The record of searches for closes

For each repository it searches for closes, the Igor SHALL keep a record for its role on the state
branch: the closes found and not yet handled, and a *search mark*, the time its next search there
counts back from. Where the record holds no search mark, as before a first search or after the
record is lost, the search mark SHALL be the start of the look-back window that `work-discovery`'s
*A first run does not face the whole backlog* sets.

#### Scenario: A first search does not ask about every old close

- **WHEN** a repository is searched for the first time, some of the Igor's pull requests there were
  closed without merging within the look-back window and others a month before it, and one of the
  older ones has a comment from within the window
- **THEN** the search finds only those closed within the window

#### Scenario: Two roles search one repository

- **WHEN** two roles search the same repository, and one role's search moves its search mark past the
  close of the other role's pull request
- **THEN** the other role's search mark stays as it was, and its next search finds the close

#### Scenario: A search that read no closed pull request still leaves a search mark

- **WHEN** a repository's first search reads no closed pull request, the Igor is then stopped for
  longer than the look-back window, and its pull request is closed without merging on the first day
  of the stop
- **THEN** the next search finds the close, since the first search recorded the start of the
  look-back window as the search mark

#### Scenario: An older close is asked about once its item comes up

- **WHEN** a close from before the look-back window was never asked about, and its item later
  becomes a candidate through discovery
- **THEN** the item is not worked, and the Igor asks its question

### Requirement: A search for closes starts just before the search mark

A search of a repository SHALL start 150 seconds before the search mark, because GitHub can show a
change some seconds after the time stamped on it. It SHALL find each of the Igor's pull requests
closed without merging since that start, and none closed earlier, whatever else has updated them.

#### Scenario: A close that GitHub shows late is still found

- **WHEN** the Igor's pull request is closed without merging just before a search, GitHub does not
  show the close until that search has run and left its search mark, and the close's time is at most
  150 seconds before that mark
- **THEN** the next search finds the close, and the Igor asks about it

#### Scenario: A close missed while the Igor was stopped is found

- **WHEN** the Igor's pull request was closed without merging while the Igor was not running, and an
  earlier search left a search mark for its repository
- **THEN** the first cycle that searches the repository after the Igor starts again considers the
  pull request's item, however long the Igor was stopped

### Requirement: Only a complete search moves the search mark

A search for closes SHALL move the search mark to the latest update time among the closed pull
requests it read, anyone's included, where that is later. A search that fails, or that may have
missed a close, SHALL leave the search mark as it was, and so SHALL a `--plan` preview.

#### Scenario: A preview leaves the search where it was

- **WHEN** a `--plan` preview runs after the Igor's pull request was closed without merging
- **THEN** the next real cycle still finds that pull request

#### Scenario: A search that fails partway loses no close

- **WHEN** a search for closes fails after reading some of a repository's closed pull requests
- **THEN** the next search there starts from the same search mark as the one that failed

#### Scenario: A pull request reopened during a search hides no close

- **WHEN** a search reads a repository's closed pull requests in several pages, and one of them is
  reopened between two pages, so that it leaves the list and another moves up to a page already read
- **THEN** the next search starts from the same search mark, and finds the one that moved

### Requirement: The question offers only an answer the Igor would see

Only a source's query shows the Igor a later reply, and the Igor looks for hand-overs only in the
repositories its sources name. So where no source's query returned an item in the cycle that posts
the question about its closed pull request, the question SHALL say that a reply does not restart the
work, and SHALL offer a hand-over instead. Where no source names the item's repository either, it
SHALL offer `igor run --claim` in place of the hand-over.

#### Scenario: An item outside every query is offered the label

- **WHEN** a person handed the Igor an issue that no source's query returns, in a repository a
  source names, and the Igor's pull request for it is closed without merging
- **THEN** the question says that a reply does not restart the work, and that adding the
  `igor:<role>` label again does

#### Scenario: An item in a repository no source names is offered the command

- **WHEN** the Igor finds a close on an item that no source's query returned that cycle, in a
  repository no source names
- **THEN** the question says that neither a reply nor a label restarts the work, and that the person
  who runs the Igor can start it with `igor run --claim`

### Requirement: A reply may go unseen on an item no query returns

Once the question about an item's closed pull request is posted, the close is handled, so the Igor
SHALL look for a reply or an edit only where a source's query returns the item. One on any other
item may go unseen, an exception to *A pull request closed without merging defers its item, and asks
why*. This holds even where a query returned the item when the question was posted, so that the
question said a reply would restart the work.

#### Scenario: An item that leaves the query after the question

- **WHEN** the question said that a reply would restart the work, the item then stops matching every
  source's query, and a writer replies on it
- **THEN** the Igor does not work the item, until a hand-over or a run of `igor run --claim` starts
  work on it, or a query returns the item and the Igor reads the reply

### Requirement: A close is considered each cycle until it is handled

Once the Igor has found a close, by a search or on a candidate item, every later cycle SHALL
consider its item until the close is handled. A close is handled once its question is posted,
something answers it (for `igor run --claim`, once its run has ended without a stop), its pull
request is reopened, or its item is closed, gone, or held by someone else, as `work-claiming`'s *An
item someone else holds is not claimed* defines holding.

#### Scenario: One close that cannot be asked about does not hold up the search

- **WHEN** the question about one close fails to post on every cycle, as where GitHub refuses the
  comment each time
- **THEN** later searches still move forward, and do not read again everything since that close
- **AND** that close's item is still considered each cycle

#### Scenario: A close on an item with nothing to ask is dropped

- **WHEN** a close is found, and its item is closed or held by someone else, or its pull request has
  been reopened
- **THEN** no question is asked, and the close no longer brings the item back to triage

#### Scenario: A close on an item that is gone is dropped

- **WHEN** a close is found, and its item has been deleted or moved to another repository
- **THEN** no question is asked, and later cycles do not consider that item for the close

#### Scenario: A close waits while somebody else's pull request is open

- **WHEN** a close is found while its item has somebody else's open pull request, and that pull
  request is later closed without merging, with the item still open
- **THEN** the Igor asks nothing while that pull request is open, and asks its question once it has
  closed

#### Scenario: An item reopened later is asked about

- **WHEN** a close was dropped, its question never asked, because its item was closed, and the item
  is later reopened with nothing having answered since its pull request was closed, and a source's
  query returns it
- **THEN** discovery finds the item again, and the Igor asks its question

#### Scenario: An older close whose question could not be posted is asked about later

- **WHEN** an update to an item makes it a candidate, the Igor finds on it a close from before the
  look-back window, the question is not posted that cycle, because posting it fails or the budget
  gate names no seat, and nothing touches the item afterwards
- **THEN** each later cycle considers the item until one posts the question

### Requirement: One write saves a cycle's closes and watermark

At a cycle's end, the Igor SHALL save the closes found and not yet handled, the search marks and
discovery's watermarks in one write, because a process can die between two writes, and a mark or a
watermark saved alone would pass a close that nothing records. Since `igor run --since` moves no
watermark, it SHALL save none of them and SHALL NOT search for closes, an exception to *A closed
pull request brings its item back to triage* and *A close is considered each cycle until it is
handled*.

#### Scenario: A process that dies before the write loses no close

- **WHEN** a cycle finds a close and cannot post its question, and the process dies before the write
- **THEN** the search marks and the watermarks are as they were before the cycle, and the next cycle
  finds the close again

#### Scenario: A write that fails loses no close

- **WHEN** a cycle finds a close and cannot post its question, and the write fails
- **THEN** the search marks and the watermarks are as they were before the cycle, and the next cycle
  finds the close again

#### Scenario: A run that looks back leaves the record of closes alone

- **WHEN** `igor run --since 30` considers an item last updated 20 days ago, whose pull request by
  the Igor was closed without merging before then and never asked about
- **THEN** the run does not work the item, and asks on it what the close meant
- **AND** if the question cannot be posted, the run does not store the close
- **AND** it does not look for the Igor's closed pull requests on items it does not consider
- **AND** the closes and the search marks on the state branch are as they were before the run

### Requirement: A save over a changed record drops no close

Where the role's closes, search marks or watermarks on the state branch at a cycle's save are not
those the cycle read at its start, or that read got no answer, the save SHALL keep every close there
and add the cycle's own, because another process may have saved a close this cycle missed or
dropped. A kept close already handled is considered again next cycle, an exception to *A close is
considered each cycle until it is handled*.

#### Scenario: Another process saved a close this cycle dropped

- **WHEN** a person runs `igor run` beside the serving process, one of the two drops a close because
  its item is closed, the item is then reopened, and the other process finds the close due, fails to
  post its question, and saves the close with a watermark past the reopening, all before the first
  process saves
- **THEN** the first process's save keeps the close, and a later cycle asks its question

#### Scenario: A cycle that could not read the record keeps its closes

- **WHEN** a cycle's read of the record at its start gets no answer, and the state branch holds a
  close from before the look-back window whose question was never posted
- **THEN** the close is still on the state branch after the cycle's save, and a later cycle asks its
  question

#### Scenario: A handled close is considered once more

- **WHEN** a cycle posts a close's question, and another process has saved since the cycle read the
  record, which still holds that close
- **THEN** the save keeps the close, and a later cycle drops it without asking again, since the item
  shows the question

### Requirement: A save over a changed record keeps the earlier search mark

Where *A save over a changed record drops no close* has a save keep the closes on the state branch,
the save SHALL also keep, for each repository, the earlier of the search mark there and the cycle's
own, because a cycle that could not read the record may have started its search later than the mark
there. This is an exception to *Only a complete search moves the search mark*.

#### Scenario: A cycle that could not read the record hides no close

- **WHEN** the Igor's pull request is closed without merging while the Igor is stopped for longer than
  the look-back window, and the first cycle afterwards gets no answer to its read of the record, so
  that its search starts after the close
- **THEN** the save keeps the search mark from before the stop, and the next cycle finds the close

### Requirement: Losing the record of closes may leave one unasked

Where the record of searches for closes is lost, the Igor SHALL ask about a close older than the
look-back window, where it never asked before, only once the close's item next becomes a candidate.
This is an exception to `work-discovery`'s *State is a cache and correctness never depends on it*.

#### Scenario: A lost record forgets an old close that was never asked about

- **WHEN** the question about a close older than the look-back window has not been posted, and the
  record of searches is lost
- **THEN** the next search does not find that close, and nothing is asked
- **AND** the item is still not worked, since the item itself shows that nothing answered the close

### Requirement: A run opens its pull request on a new branch

A run that opens a pull request for an item SHALL open it from a new branch. Where the repository
already holds a branch of the name the Igor would give the new one, the run SHALL add `-2` to that
name, or the lowest higher number that is free. The run SHALL leave the older branch as it is,
because it can hold an earlier run's work that no pull request shows.

#### Scenario: A restarted item does not publish onto the closed branch

- **WHEN** an item is worked again after an answer, and the closed pull request's branch is still
  in the repository
- **THEN** the run's pull request opens on a branch the repository did not already hold

#### Scenario: A branch left by a failed run does not fail the next run

- **WHEN** a run created its branch and then failed to open its pull request, and the item, its
  title unchanged, is worked again
- **THEN** the new run opens its pull request from a branch named as the first one with `-2` added
- **AND** the first run's branch still points at the commit that run gave it

#### Scenario: A numbered name that is taken is passed over

- **WHEN** the repository holds both a branch of the name the Igor would give the new one and a
  branch of that name with `-2` added
- **THEN** the run opens its pull request from that name with `-3` added

#### Scenario: A name taken just before the branch is created does not fail the run

- **WHEN** a name is free until just before the run creates its branch, and the code host then
  refuses to create it because a branch of that name exists
- **THEN** the run tries the next number, and does not fail for that refusal

#### Scenario: A pull request whose creation got no answer is not opened twice

- **WHEN** the code host opened a run's pull request but its answer was lost, so that the run
  failed and handed the item back, and someone then answers the handoff
- **THEN** the Igor opens no second pull request while the first is open, since *Items with work
  already in flight are skipped* skips the item, and `work-claiming`'s *An item handed to an Igor
  waits for work already in flight* keeps a handed-over item waiting

### Requirement: The question about a closed pull request needs no claim

The Igor SHALL post the question that *A pull request closed without merging defers its item, and
asks why* requires without claiming the item, whatever *An Igor claims before it starts* says,
because posting it starts no work. Where two processes of the role run cycles at once, as when a
person runs `igor run` beside a serving process, each MAY post it once, as an exception to asking
once per close.

#### Scenario: The question is posted without a claim

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it posts the question with no claim comment before it and no release after it

#### Scenario: Two cycles at once may each ask

- **WHEN** a person runs `igor run` for a role while a process serves it, and both read the item of a
  closed pull request before either posts the question
- **THEN** both may post it, and no later cycle asks about that close again

### Requirement: The question about a closed pull request waits for a seat

The Igor SHALL post the question about a closed pull request only in a cycle whose budget gate names
a seat for the role, because a question the Igor asks unprompted can wait until the Igor could act on
the answer. Where a question is due, the Igor SHALL consult the gate for it, even in a cycle that has
no candidate for the model to judge.

#### Scenario: A cycle with no seat to pay for triage posts no question

- **WHEN** an Igor's pull request for an item was closed without merging, and the budget gate
  names no seat for the role
- **THEN** no question is posted that cycle, and the item is not worked

#### Scenario: The question is posted though no candidate reaches the model stage

- **WHEN** the closed pull request's item is the cycle's only candidate, so that it is held before
  the model stage and no candidate reaches it, and the budget gate names a seat for the role
- **THEN** the question is posted

### Requirement: The question about a closed pull request waits out a stop

While a stop directed at the Igor holds on an item, the Igor SHALL NOT post its question about a
closed pull request there, because a stop tells it to leave the item alone.

#### Scenario: A reviewer says stop and closes the pull request

- **WHEN** someone stops the Igor on an item, and the Igor's pull request for it is closed without
  merging
- **THEN** the Igor asks nothing while the stop holds, which `work-claiming`'s *What follows a stop
  is read from the tracker, not from a second command* decides
- **AND** once the stop no longer holds, the Igor asks its question, unless something has already
  answered since the close: a writer's reply or edit, such as a comment that work may resume, or a
  hand-over the stop did not cancel

### Requirement: Only a writer answers a deferral

A reply SHALL answer a deferred item, whether handed back or deferred by a closed pull request, only
where its author has write access to the repository, as `surface-adapter`'s *A tracker adapter reads
whether a party may write to a repository* reports it, and an edit SHALL answer only where a record
names such a writer as its editor. A reply or an edit from a bot account SHALL NOT answer a
deferral, whatever its permission read shows, and neither SHALL a stop, as `work-claiming` defines
one.

#### Scenario: A reply from someone without write access does not

- **WHEN** someone without write access comments on a deferred item, and nothing else changed
- **THEN** it is not worked again

#### Scenario: An edit by someone without write access does not

- **WHEN** the only change to a deferred item is that someone without write access, such as the
  item's author, edits it in some way other than naming the Igor in the holder field
- **THEN** it is not worked again

#### Scenario: An edit no record attributes does not

- **WHEN** a deferred item changed, and no record of the change names who made it
- **THEN** it is not worked again

#### Scenario: A bot's reply or edit does not

- **WHEN** a bot account comments on or edits a deferred item, even one whose permission read
  shows write access
- **THEN** it is not worked again

#### Scenario: A stop does not

- **WHEN** someone with write access stops the Igor on a deferred item
- **THEN** the stop does not answer the deferral, so the item stays deferred once the stop's
  cooldown ends

### Requirement: A run of `igor run --claim` answers its item's close

Where a person names an item to `igor run --claim`, a close that nobody has answered SHALL NOT hold
the run back. The run's claim on the item SHALL answer the close, an exception to *Only a writer
answers a deferral*: naming the item, like adding the label, is a person's decision to start work. A
stop of the run SHALL cancel that answer. So the close SHALL count as handled, and leave the record,
only once the run has ended without a stop.

#### Scenario: A named item is worked though nobody has answered its close

- **WHEN** the Igor's pull request for an item was closed without merging, nothing has answered
  since, and a person names the item to `igor run --claim`
- **THEN** the Igor claims the item and works it
- **AND** a cycle that reads the item after the claim posts no question about that close

#### Scenario: The close is not asked about after the run ends

- **WHEN** the run that `igor run --claim` started ends, with a pull request, a handoff or a
  failure, and a later search finds the close
- **THEN** the Igor posts no question about it, and the close no longer brings the item back to
  triage

#### Scenario: A stopped run leaves the close unanswered

- **WHEN** somebody stops the run that `igor run --claim` started on the item
- **THEN** the Igor asks its question about the close once the stop no longer holds, unless it has
  already asked or something else has answered the close
- **AND** this holds too where a cycle read the item while the run worked, since that cycle did not
  count the close as handled

### Requirement: Two kinds of `igor run --claim` runs answer no close

Where a run of `igor run --claim` ends before its claim is on the item, the run SHALL NOT answer the
item's close, because nothing on the item shows that the run was started. Nor SHALL the claim of a
run that only brings the Igor's own open pull request up to date, because it starts no new work. A
cycle that read the item before the claim was posted MAY still post its question about the close, as
an exception to *A run of `igor run --claim` answers its item's close*.

#### Scenario: A budget gate that names no seat leaves the close unanswered

- **WHEN** a person names an item to `igor run --claim`, the Igor has not yet asked about a close
  there and nothing has answered it, and the budget gate stops the run before it claims the item
- **THEN** the close is still unanswered, and the Igor asks its question about it once the gate
  names a seat

### Requirement: An answer that could not be read is looked for again

Where the Igor cannot tell whether something answered an item's deferral, because it could not read
the item's replies or edits, or whether the person behind one has write access, it SHALL consider
the item again each cycle until it can tell. Until then it SHALL NOT move the source's watermark past
the item, because an answer passed over would never be read. This is an exception to
`work-discovery`'s *Watermarks reduce reconsideration without governing it*.

#### Scenario: A writer's reply whose permission read failed is read again

- **WHEN** a writer replies on a deferred item, the read of the writer's access fails that cycle, and
  nothing touches the item afterwards
- **THEN** the next cycle reads the reply and the writer's access again

### Requirement: An answer that could not be read keeps a carried item carried

Where an item is carried by its id, as `work-discovery`'s *A failed candidate is carried by its id*
has it, and the Igor cannot tell whether something answered the item's deferral, it SHALL keep
carrying the item, unless it is dropped as *The number of carried candidates is bounded* has it. It
SHALL NOT hold the source's watermark back for it, since carrying it already brings it back, an
exception to *An answer that could not be read is looked for again*.

#### Scenario: A reply is read again after a failed triage call

- **WHEN** a writer's reply sends a deferred item back to triage, the triage call fails, so that the
  item is carried, and the next cycle's read of the writer's access fails
- **THEN** the item is still carried, and the cycle after that reads the reply and the writer's
  access again

### Requirement: An answer that could not be read starts nothing

In a cycle where the Igor cannot tell whether something answered an item's deferral, as *An answer
that could not be read is looked for again* describes, it SHALL neither work the item nor ask about
a close on it.

#### Scenario: A reply whose author's access could not be read restarts nothing

- **WHEN** the only reply on a deferred item is from someone whose write access the Igor could not
  read that cycle
- **THEN** the item is not worked that cycle

#### Scenario: Comments that could not be read hold the question back

- **WHEN** a close has not been asked about, and the read of the item's comments fails
- **THEN** the Igor does not post its question that cycle, and does not work the item

#### Scenario: Another answer needs no second look

- **WHEN** the read of one commenter's write access fails, and someone else, whom the Igor's read
  shows to have write access, has also replied since the deferral
- **THEN** the item goes through triage that cycle

### Requirement: A hand-over needs no write access to answer a deferral

Where a person's hand-over of a deferred item starts work by `work-claiming`'s rules, the deferral
SHALL NOT hold that work back, and the hand-over SHALL answer the deferral. As an exception to
*Only a writer answers a deferral*, the person needs no write access, because GitHub lets only
people with the triage role or higher add a label, while anyone can comment on a public repository.

#### Scenario: A label from someone with only the triage role restarts a handed-back item

- **WHEN** an Igor handed an item back, and someone with the triage role but no write access then
  adds the Igor's `igor:<role>` label, removing it first if it was still there
- **THEN** the Igor starts work on the item without triage

## MODIFIED Requirements

### Requirement: An item handed back is not re-worked until something answers

An item an Igor handed back rather than producing something SHALL be recorded, and SHALL NOT be
worked again until something answers it: a reply or an edit that *Only a writer answers a
deferral* accepts, or a hand-over. The item SHALL NOT be suppressed where the reason it was handed
back was a fact about the Igor rather than the item, such as a seat whose token is unset, a command
its allowlist refuses, a seat nothing has read, so that its usage is unknown, or an exhausted budget.

#### Scenario: A handed-back item does not return unanswered

- **WHEN** an item was handed back and nothing has been said on it since, and the item itself
  is unchanged
- **THEN** it is not worked again

#### Scenario: The Igor's own handoff does not make an item fresh

- **WHEN** the only activity since the handoff is the Igor's own message
- **THEN** that alone does not make the item workable again

#### Scenario: A reply lifts the suppression

- **WHEN** someone with write access to the repository comments on a handed-back item
- **THEN** it goes through triage like any other candidate, and is worked again if triage accepts it

#### Scenario: An edit lifts the suppression

- **WHEN** someone with write access retitles, rewrites or relabels a handed-back item, or
  changes its holder, and the edit neither names the Igor in the holder field nor is a stop, as
  removing the Igor's own label is
- **THEN** it goes through triage like any other candidate, whether or not anyone commented

#### Scenario: Running out of budget is not a decision about the item

- **WHEN** an item was handed back because the budget was exhausted
- **THEN** it is not suppressed, because nothing about the item produced that outcome

#### Scenario: A seat that could not be read is no more a decision about the item

- **WHEN** an item was handed back because the worker could not start, its seat's token unset
- **THEN** it is not suppressed, on the same grounds: the Igor's configuration produced that
  outcome, and the next item would meet it identically

#### Scenario: The record is a cache, not a source of truth

- **WHEN** the record of a handed-back item is missing or unreadable
- **THEN** the item is worked again rather than the cycle failing, unless *A pull request closed
  without merging defers its item, and asks why* still defers it
