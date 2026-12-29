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
- **AND** it says that a reply from someone with write access has the Igor triage the item again,
  that closing the item drops the item, and that anyone who can name the Igor in the holder field can
  have the Igor start work without triage. On GitHub, naming it means adding its `igor:<role>` label,
  after removing that label where the item already has it
- **AND** it does not ask about that close again, on any later cycle

#### Scenario: An answer restarts it

- **WHEN** no verdict by which the role's triage turned the item down on an answer to the close
  stands, and someone with write access replies on the item after the close, or edits it after the
  close other than by changing whether the holder field names the Igor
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

#### Scenario: A closed pull request in another repository is not this item's

- **WHEN** the Igor's pull request for issue 12 of `acme/web` was closed without merging, and it
  mentions issue 12 of `acme/api`
- **THEN** that close does not keep the Igor from working issue 12 of `acme/api`, and the Igor asks
  nothing about it there. A question there would name `acme/web`, which may be private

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

### Requirement: A turned-down answer leaves nothing to ask

Where the role's triage turned an item down on an answer to a close, the Igor SHALL NOT ask about
that close, because somebody has already answered it. The item goes to triage again only on a
writer's newer comment that answers, as *Only a new answer reopens a declined item* says in the
change `item-comments`. To follow that requirement, the Igor SHALL read from the record of
handed-back items whether triage turned the item down, since nothing on the item shows it.

#### Scenario: A no leaves the item alone until a later go-ahead

- **WHEN** a writer replies "no" to the question about a close, and the role's triage turns the item
  down
- **THEN** no later cycle asks about that close again
- **AND** while the record holds that verdict, no cycle sends the item to triage again until a writer
  replies later, for example to go ahead, even where a writer has edited the item
- **AND** until then no cycle starts new work on it, unless a person hands it over or names it to
  `igor run --claim`

#### Scenario: A run a person starts leaves the no standing

- **WHEN** triage turned an item down on a writer's "no" to a close, a person then names the item to
  `igor run --claim`, and that run ends with neither a pull request nor a handoff, so that it leaves
  people nothing new to answer
- **THEN** while the record holds that verdict, no cycle sends the item to triage again until a
  writer replies

#### Scenario: A no before the question leaves nothing to ask

- **WHEN** a writer replies "no" after the close and before the Igor has asked, and the role's
  triage turns the item down
- **THEN** no later cycle asks about that close

### Requirement: A new close outranks an earlier no

Where the Igor's pull request for an item is closed without merging, and the cycle whose triage
turned the item down had not read that close, that verdict SHALL no longer stand. The new close then
defers the item, and a writer's reply or edit made after the close answers it. This is an exception to
`item-comments`' *An item triage turns down on an answer stays deferred*, *Only a new answer reopens
a declined item* and *No edit reopens a declined item*.

#### Scenario: A close after a no is asked about

- **WHEN** triage turned an item down on a writer's "no" to a close, and a person then reopens that
  pull request and closes it again without merging
- **THEN** the Igor asks about the second close

#### Scenario: The pull request of a run that overrode the no is closed

- **WHEN** triage turned an item down on a "no", a person then had the Igor work it by adding the
  Igor's label, and the pull request of that run is closed without merging
- **THEN** the Igor asks about that close
- **AND** a writer's edit of the item after the close sends it to triage

### Requirement: The question and the answers to a close are marked

This adds closes to *A handoff and its answers are marked*, from the change `item-comments`. Where
an item's newest close came after the last comment with which an Igor handed the item back, the
question about that close SHALL be marked as the handoff in what triage and the worker read. Each
comment that answers the close SHALL be marked as an answer, even before the question is posted. No
comment from before the close SHALL carry either mark.

#### Scenario: A no before the question is marked as an answer

- **WHEN** an Igor handed an item back, a run of it later opened a pull request that a person
  closed without merging, and a writer then replies "no" before the Igor has asked
- **THEN** triage reads the "no" marked as an answer, and the older handoff carries no mark
- **AND** a reply from before the close, such as one that answered the older handoff, carries no mark

### Requirement: Another Igor's close is marked too

The newest close in *The question and the answers to a close are marked* SHALL be that of any Igor's
pull request for the item, whichever role opened it.

#### Scenario: One role reads another role's question

- **WHEN** the backend role asked about its closed pull request on an item, a writer replied, and
  the frontend role's triage then reads the item
- **THEN** it reads the backend role's question marked as the handoff, and the reply marked as an
  answer

### Requirement: The Igor finds its waiting items on the tracker

Each cycle, the Igor SHALL search the tracker for the open items it has commented on in the
repositories its App's installation covers. Its *waiting items* are those among them whose newest
pull request from a run of the Igor's role was closed without merging.

#### Scenario: A close made while the Igor was stopped is found

- **WHEN** the Igor's pull request was closed without merging while the Igor was not running
- **THEN** the first cycle after it starts again finds the item, however long the Igor was stopped

#### Scenario: A close in a repository no source names is found

- **WHEN** a person named an item of `acme/api` to `igor run --claim`, the App's installation covers
  `acme/api` but no source names it, and the pull request that run opened is closed without merging
- **THEN** the next cycle finds the item, and the Igor asks its question there

#### Scenario: A close where the App can no longer act is left alone

- **WHEN** the Igor's pull request in a public repository is closed without merging, and the App's
  installation no longer covers that repository
- **THEN** the Igor makes no attempt to post its question there

#### Scenario: An item with a newer pull request is no longer waiting

- **WHEN** a closed pull request's item was worked again, the new pull request was merged, the item
  is still open, no source's query returns it, and a writer comments on it
- **THEN** the comment does not bring the item to triage

### Requirement: A closed pull request brings its item back to triage

A waiting item whose close the Igor has neither asked about nor found answered SHALL be a candidate
in every cycle, whatever a watermark or a first run's look-back window says, because a close can
leave the item's `updatedAt` as it was. The Igor SHALL ask its question even where the item is
outside the role's lane, the work the role takes on, since it already worked the item.

#### Scenario: A close of a pull request that only mentions its item is found

- **WHEN** the Igor's pull request says `Answers #31` and is closed without merging, and nothing
  else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and the Igor asks on #31 what the close meant

#### Scenario: A close of a pull request that closes its item is found

- **WHEN** the Igor's pull request says `Closes #30` and is closed without merging
- **THEN** the next cycle considers #30, and the Igor asks on #30 what the close meant

#### Scenario: An old close is asked about on a role's first cycle

- **WHEN** a role has no watermark stored, as on its first cycle or after its state branch was lost,
  and an open item's newest pull request by the Igor was
  closed without merging months ago, never asked about and never answered
- **THEN** the role's next cycle asks the question on the item

#### Scenario: An item reopened later is asked about

- **WHEN** the item was closed before the Igor asked about its closed pull request, and it is later
  reopened with nothing having answered since that pull request was closed
- **THEN** the Igor asks its question

#### Scenario: An item outside the role's lane is still asked about

- **WHEN** a person handed the Igor an item outside its role's lane, and the Igor's pull request for
  it was closed without merging
- **THEN** the Igor asks its question on the item, although triage would not choose an item outside
  the lane by itself
- **AND** after a writer's reply the item is still not worked, since triage finds it outside the lane
- **AND** a person adding the Igor's label again does start work on it

#### Scenario: A private item is asked about once the store is private too

- **WHEN** the Igor's pull request in a private repository is closed without merging while the store,
  which holds the state branch, is public, and the store is later made private
- **THEN** the Igor asks nothing while the store is public, since `visibility-guard` skips the item
  as it does any candidate less visible than the store
- **AND** it asks its question once the store is private, though nobody has updated the item.
  `visibility-guard`'s scenario *The watermark passes a skipped candidate* has a skipped item wait for
  an update, and an unasked close is the exception, because no watermark holds it back

### Requirement: A waiting item is watched as a source's items are

The search for waiting items SHALL count as one more source of the role, with a watermark and carried
items of its own, so an answer on a waiting item is seen even where no other source returns the item.
`work-discovery`'s rules about sources SHALL hold for it, with one exception: its watermark holds
back no unasked close, as *A closed pull request brings its item back to triage* says.

#### Scenario: A reply on an item no query returns restarts it

- **WHEN** no source's query returns an item, the Igor has asked there about its closed pull request,
  and someone with write access replies
- **THEN** the item goes through triage like any other candidate

#### Scenario: An answer triage could not take up yet is kept

- **WHEN** a writer replies after the close and before the Igor has asked, on an item no source's
  query returns, in a cycle where the budget gate names no seat, a model account with usage left
- **THEN** the Igor asks nothing, and triages the item in a later cycle whose gate names a seat

#### Scenario: A carried item that leaves its source's query is still offered

- **WHEN** the triage call about a waiting item that a writer answered failed, so that the item is
  carried by its id, and the item then stops matching the source's query that had returned it
- **THEN** a later cycle still offers the item to triage

#### Scenario: Two roles watch their items apart

- **WHEN** two roles have waiting items in one repository, and one role's cycle handles an answer
  newer than one on the other role's item
- **THEN** the other role's next cycle still triages its own item

### Requirement: A hand-over is looked for on each waiting item

Each cycle, the Igor SHALL look for a hand-over on each waiting item, whatever a watermark says, as it
does in the repositories its sources name.

#### Scenario: A label restarts an item in a repository no source names

- **WHEN** the Igor asked about a closed pull request in a repository that its App's installation
  covers and no source names, a person then adds the Igor's `igor:<role>` label to the item, and a
  cycle that could not read who added the label has since moved the watermark of the search for
  waiting items past the item's `updatedAt`
- **THEN** the Igor starts work on the item without triage

### Requirement: A search result alone starts nothing

Before the Igor asks about a close on a waiting item, or starts work on one, it SHALL read the item
from the tracker and act on what that read shows, because a search can return an item as it was some
seconds earlier.

#### Scenario: A close answered after the search is not asked about

- **WHEN** the search returned an item with an unanswered close, and before the Igor reads the item,
  a writer replies on it or its pull request is reopened
- **THEN** the Igor does not post its question

#### Scenario: An answer to an earlier close starts no work

- **WHEN** the search returned an item whose close a writer had answered, and before the Igor reads
  the item, its pull request is reopened and closed again
- **THEN** the Igor starts no work on the item, and asks about the second close

#### Scenario: A close the search did not show is asked about later

- **WHEN** a cycle's search fails, or leaves out a waiting item whose close the Igor has not asked
  about, and a later cycle's search returns the item
- **THEN** that later cycle asks the question, although nothing has changed the item since

### Requirement: The question waits for somebody else's pull request

While somebody else's pull request for the item is open, the Igor SHALL NOT post its question about a
closed pull request there, because the open one may settle the item.

#### Scenario: A close waits while somebody else's pull request is open

- **WHEN** the Igor's pull request for an item is closed while the item has somebody else's open pull
  request, and that pull request is later closed without merging, with the item still open
- **THEN** the Igor asks nothing while that pull request is open, and asks its question once it has
  closed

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

A reply SHALL answer a deferred item, whether handed back or deferred by a closed pull request,
only where its author has write access to the repository, as `surface-adapter`'s *A tracker adapter
reads whether a party may write to a repository* reports it. An edit SHALL answer only where the
tracker names such a writer as its editor. While a verdict by which the role's triage turned the
item down stands, no edit SHALL send it to triage (*No edit reopens a declined item*).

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

### Requirement: Neither a bot nor a stop answers a deferral

A reply or an edit from a bot account SHALL NOT answer a deferral, even where that account has write
access, and neither SHALL a stop, as `work-claiming` defines one.

#### Scenario: A bot's reply or edit does not

- **WHEN** a bot account comments on or edits a deferred item, even one whose permission read
  shows write access
- **THEN** it is not worked again

#### Scenario: A stop does not

- **WHEN** someone with write access stops the Igor on a deferred item
- **THEN** the stop does not answer the deferral, so the item stays deferred once the stop's
  cooldown ends

### Requirement: A run of `igor run --claim` answers its item's close

Where a person names an item to `igor run --claim`, an unanswered close SHALL NOT hold the run back.
The claim the run posts to start new work SHALL answer the close, unless a person then stops that
run. This is an exception to *Only a writer answers a deferral*, because naming the item, like adding
the label, is a person's decision to start work.

#### Scenario: A named item is worked though nobody has answered its close

- **WHEN** the Igor's pull request for an item was closed without merging, nothing has answered
  since, and a person names the item to `igor run --claim`
- **THEN** the Igor claims the item and works it
- **AND** no cycle that reads the item after the claim asks about that close, whether the run is still
  at work or has ended with a pull request, a handoff or a failure

#### Scenario: A stopped run leaves the close unanswered

- **WHEN** somebody stops the run that `igor run --claim` started on the item
- **THEN** the Igor asks its question about the close once the stop no longer holds, unless it has
  already asked or something else has answered the close

#### Scenario: A run that ends before its claim leaves the close unanswered

- **WHEN** a person names an item to `igor run --claim`, nothing has answered a close there, and the
  budget gate stops the run before it claims the item
- **THEN** the close is still unanswered, and the Igor asks its question about it once the gate names
  a seat

### Requirement: `igor run --claim` works a handed-back item

Where a person names a handed-back item to `igor run --claim`, the item's deferral SHALL NOT hold the
run back, an exception to this spec's *An item handed back is not re-worked until something
answers*. The run's claim SHALL NOT answer that deferral.

#### Scenario: A person names a handed-back item

- **WHEN** an Igor handed an item back, nothing has answered since, and a person names the item to
  `igor run --claim`
- **THEN** the Igor claims the item and works it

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
SHALL NOT hold the source's watermark back for it, an exception to *An answer that could not be read
is looked for again*, because `work-discovery`'s *A carried candidate never holds the source mark*.

#### Scenario: A reply is read again after a failed triage call

- **WHEN** a writer's reply sends a deferred item back to triage, the triage call fails, so that the
  item is carried, and the next cycle's read of the writer's access fails
- **THEN** the item is still carried, and the cycle after that reads the reply and the writer's
  access again

#### Scenario: A carried item does not hold the watermark back

- **WHEN** an item is carried, a cycle cannot read whether something answered it, and that cycle
  handles an item of the same source that was updated later than the carried one
- **THEN** the source's watermark moves to the later update's time, as it would without the carried
  item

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

- **WHEN** no verdict by which the role's triage turned a handed-back item down stands, and someone
  with write access retitles, rewrites or relabels the item, or changes its holder, in an edit that
  neither names the Igor in the holder field nor is a stop, such as removing the Igor's own label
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
