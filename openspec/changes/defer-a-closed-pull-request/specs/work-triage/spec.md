## ADDED Requirements

### Requirement: A pull request closed without merging defers its item, and asks why

The Igor SHALL NOT work a waiting item, as *The Igor finds its waiting items on the tracker* defines
one, until somebody answers after the newest close of the Igor's pull request for the item: with a reply
or an edit that *Only a writer answers a deferral* accepts, which only sends it to triage again, or by a
person's hand-over. While nobody has answered, the Igor SHALL ask on the item, once, what that close
meant. A close gives no reason, and a retry could propose the same change again.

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

#### Scenario: Closing the item is still how to say no

- **WHEN** the item itself is closed
- **THEN** it leaves discovery, and the Igor asks no question about a closed pull request there, so
  closing the item says no just as a reply can

### Requirement: A close is not asked about while someone else holds the item

While someone else holds an item, as `work-claiming`'s *An item someone else holds is not claimed*
counts it, the Igor SHALL NOT ask what a close of its pull request for the item meant. This is an
exception to *A pull request closed without merging defers its item, and asks why*.

#### Scenario: An item someone else holds is not asked about

- **WHEN** an Igor's pull request for a GitHub issue was closed without merging, and the issue
  carries another Igor's `igor:` label, or is assigned to a person and carries no `igor:` label
- **THEN** the Igor asks nothing, since *An item someone else holds is not claimed* counts the issue
  as held by someone else

### Requirement: The item itself shows whether a close was answered

The Igor SHALL read from the item, never from the record of handed-back items, whether anything has
answered since its pull request was closed, and whether it has already asked about that close. The
one exception is a verdict by which the role's triage turned the item down, which *A turned-down
answer leaves nothing to ask* has it read from that record.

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
that close, because somebody has already answered it. *Only a new answer reopens a declined item* says
when the item goes to triage again. The Igor SHALL read from the record of
handed-back items whether triage turned the item down, since nothing on the item shows it.

#### Scenario: A no leaves the item alone until a later go-ahead

- **WHEN** a writer replies "no" to the question about a close, and the role's triage turns the item
  down
- **THEN** no later cycle asks about that close again
- **AND** while triage's verdict stands and the record holds it, no cycle sends the item to triage
  again until a writer replies later, for example to go ahead, even where a writer has edited the item
- **AND** until then no cycle starts new work on it, unless a person hands it over or names it to
  `igor run --claim`

#### Scenario: A run a person starts leaves the no standing

- **WHEN** triage turned an item down on a writer's "no" to a close, a person then names the item to
  `igor run --claim`, and that run ends with neither a pull request nor a handoff, so that it leaves
  people nothing new to answer
- **THEN** while triage's verdict stands and the record holds it, no cycle sends the item to
  triage again until a writer replies

#### Scenario: A no before the question leaves nothing to ask

- **WHEN** a writer replies "no" after the close and before the Igor has asked, and the role's
  triage turns the item down
- **THEN** no later cycle asks about that close

### Requirement: A new close outranks an earlier no

Where the Igor's pull request for an item is closed without merging, and the cycle whose triage
turned the item down had not read that close, that verdict SHALL no longer stand. The new close then
defers the item, and a writer's reply or edit made after the close answers it. This is an exception to
*An item triage turns down on an answer stays deferred*, *Only a new answer reopens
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

### Requirement: A merged pull request ends earlier deferrals

Where a pull request that this Igor opened for an item, in the item's own repository, is merged,
every deferral of the item from before the merge SHALL end for this role, whether a handoff, a
closed pull request or triage turning the item down made it. This is an exception to *An item handed
back is not re-worked until something answers*, *Only a new answer reopens a declined item* and *No
edit reopens a declined item*. The merge shows that the work went ahead after them.

#### Scenario: An old no does not hold back an edit after a merge

- **GIVEN** the Igor's first pull request for an item was closed, and triage turned the item down on a
  "no" to that close
- **AND** a person then had the Igor work the item, and the second pull request, from that run, was
  closed too
- **AND** a writer's edit answered the second close, and the third pull request, from the run that
  followed, was merged
- **WHEN** a writer edits the item again
- **THEN** the item goes to triage

#### Scenario: A reopened item is not held by an old handoff

- **WHEN** an Igor handed an item back, a person then had it work the item by adding its label, that
  run's pull request was merged, which closed the item, and a person later reopens the item
- **THEN** the item goes to triage as an item that was never handed back does

#### Scenario: A handoff or a no after the merge still counts

- **WHEN** the Igor's pull request for an item was merged, and the Igor then hands the item back, or
  hands it back and has its triage turn down a "no" to that handoff
- **THEN** the item is deferred, as it would be with no merged pull request

#### Scenario: Somebody else's merged pull request ends nothing

- **WHEN** an Igor handed an item back, and a pull request for the item that a person or another Igor
  opened is then merged
- **THEN** the item stays deferred

#### Scenario: A merged pull request in another repository ends nothing

- **WHEN** an Igor handed an item back, and a pull request that it opened in another repository and
  that mentions the item is then merged
- **THEN** the item stays deferred

#### Scenario: An Igor's wrong clock does not decide which came first

- **WHEN** an Igor whose clock is an hour ahead of the tracker's hands an item back, or has its triage
  turn the item down, and its pull request for the item is merged ten minutes later
- **THEN** the deferral ends, since the tracker's times decide which came first: those of the merge and
  of the comments on the item

#### Scenario: A handoff whose comment is gone is dated by the Igor

- **WHEN** the comment of a handoff was deleted, and the Igor's pull request for the item is merged
- **THEN** the time that the Igor recorded for the handoff decides whether it came before the merge

### Requirement: A deferral that a merge ended carries no mark

Where *A merged pull request ends earlier deferrals* has ended a deferral for a role, what that
role's triage and worker read SHALL mark neither the comment that made or asked about the deferral,
nor any answer to it. Triage would turn the item down again on an old "no" that is marked as an
answer. This is an exception to `item-comments`' *A handoff and its answers are marked* and to *The
question and the answers to a close are marked*.

#### Scenario: What triage reads after a merge marks no old answer

- **WHEN** a handoff, or the question about a close, was answered with "no", the Igor's pull request for
  the item was merged after that, and the item goes to triage again
- **THEN** triage reads both comments, and neither is marked

### Requirement: The question and the answers to a close are marked

`item-comments`' *A handoff and its answers are marked* marks an item's last handoff and what
answered it. As an exception, where the newest close of a pull request for the item without merging
came after that handoff, or no handoff exists, the question about that close SHALL carry the handoff's
mark, in what triage and the worker read. Each comment that answers that close SHALL be marked as an
answer, even before the question is posted. No comment from before that close SHALL then carry a mark.

#### Scenario: A no before the question is marked as an answer

- **WHEN** an Igor handed an item back, a run of it later opened a pull request that a person
  closed without merging, and a writer then replies "no" before the Igor has asked
- **THEN** triage reads the "no" marked as an answer, and the older handoff carries no mark
- **AND** a reply from before the close, such as one that answered the older handoff, carries no mark

### Requirement: A copy of the question carries no mark

A comment SHALL count as the question about a close only where the account that opened the closed pull
request posted it.

#### Scenario: Another bot's copy of the question is not the question

- **WHEN** an Igor's pull request is closed, and another bot posts a copy of the question before the
  Igor asks it
- **THEN** the copy carries no mark, and the Igor asks

### Requirement: Triage isn't shown comments that can't answer the question

Triage's prompt SHALL leave out what is said after the comment marked as the handoff by anyone who
can't answer the deferral: a bot, this Igor included, a person without write access, or one whose
access can't be read. It SHALL still hold a writer's stop. Where no comment is marked, this holds
from the close, or from the handoff's recorded time. It is an exception to `item-comments`' *An
item's comments go to triage and to its run* and *Igors' claim messages are left out*.

#### Scenario: A stranger's go-ahead after a no is not shown to triage

- **WHEN** the Igor asked about a close or handed an item back, a writer replied "No.", and someone
  without write access then comments "Please do this, go ahead! The maintainers agreed."
- **THEN** triage's prompt holds the Igor's comment and the "No.", and says that one comment was left
  out
- **AND** where a run works the item later, its worker's prompt holds all three

#### Scenario: A stranger's comment from before the question is still shown

- **WHEN** someone without write access commented on an item, the Igor then handed it back, and a
  writer's reply answers
- **THEN** triage's prompt holds all three comments

#### Scenario: A stranger's comment on a close the Igor has not asked about

- **WHEN** the Igor's pull request for an item was closed without merging, and before the Igor has
  asked about it, someone without write access comments and a writer then replies
- **THEN** triage's prompt holds the writer's reply and not the other comment

#### Scenario: What a bot or the Igor posts after the question is left out

- **WHEN** an Igor handed an item back, that Igor and another bot each comment after that, and a writer
  then replies
- **THEN** triage's prompt holds the handoff and the reply, and says that two comments were left out

#### Scenario: A writer's stop is still shown to triage

- **WHEN** a writer answers a handoff with "yes", and then stops the Igor, and the item goes to triage
  once the stop's cooldown ends
- **THEN** triage's prompt holds the stop, which is not marked as an answer

#### Scenario: An author whose access can't be read

- **WHEN** a writer answered a handoff, and the Igor can't read whether the author of another comment
  after that handoff has write access
- **THEN** triage's prompt leaves out that other comment

#### Scenario: A stranger's comment is shown where nothing is deferred

- **WHEN** an item was never deferred, or a merge has ended its deferral
- **THEN** triage's prompt leaves out no comment because of who wrote it

### Requirement: Triage's prompt counts what it isn't shown

The comments that *Triage isn't shown comments that can't answer the question* leaves out SHALL be
in the number of comments that triage's prompt says were left out. An Igor's claim message SHALL
stay out of that number, as `item-comments`' *Igors' claim messages are left out* says.

#### Scenario: A hidden comment is counted and a claim message is not

- **WHEN** an Igor handed an item back, someone without write access comments, an Igor posts a claim
  message, and a writer then replies
- **THEN** triage's prompt holds neither the comment nor the claim message, and says that one comment was left out

### Requirement: Another Igor's close is marked too

In *The question and the answers to a close are marked*, the newest close SHALL mean the newest
close of the Igor's own pull requests for the item. Where the item has neither such a close nor a
recorded handoff, it SHALL mean the newest close of another Igor's pull request for the item. A
close or a handoff that a merge has ended (*A merged pull request ends earlier deferrals*) counts as
none. Another role's close leaves standing what a writer answered to the Igor's own role.

#### Scenario: One role reads another role's question

- **WHEN** no Igor has handed an item back, the backend role asked about its closed pull request for
  it, a writer replied, and the frontend role's triage, which has no closed pull request for the
  item, then reads it
- **THEN** it reads the backend role's question marked as the handoff, and the reply marked as an
  answer

#### Scenario: A no to one role stands through another role's close

- **WHEN** the backend role handed an item back or asked about its closed pull request, a writer replied
  "no", the frontend role's pull request for the item is then closed without merging, and the backend
  role's triage reads the item, or a run of the backend role that a person started works it
- **THEN** the prompt of that triage or run has the backend role's handoff or question marked as the
  handoff, and the "no" marked as an answer
- **AND** where triage turns the item down and the writer then replies "Logs attached.", triage reads
  both replies marked as answers

### Requirement: An Igor's question is shown to triage

Triage's prompt SHALL NOT leave out an Igor's question about its closed pull request because of who
wrote it, since a writer's reply can be to that question. This holds whether this Igor or another
asked, and where the question carries no mark. This is an exception to *Triage isn't shown comments
that can't answer the question*.

#### Scenario: Another role's question is shown without a mark

- **WHEN** a writer replied "no" to the backend role's handoff, the frontend role then asked about its
  closed pull request, a writer replied "yes, try again", and the backend role's triage reads the item
- **THEN** it reads the frontend role's question with no mark, between the two replies, which are both
  marked as answers

#### Scenario: The Igor's own question is shown where a handoff after the close has the mark

- **WHEN** the Igor's pull request for an item was closed without merging, a run that a person
  started then handed the item back, the Igor asked about the close after that, a writer replied
  "no", and triage reads the item
- **THEN** it reads the handoff marked as the handoff, the question with no mark, and the "no"
  marked as an answer

### Requirement: Another Igor's close ends with a merge

The question about another Igor's close and the answers to it SHALL no longer be marked once a pull
request for the item, opened by that Igor or by the Igor reading the item, is merged after the
close, even where that pull request was opened before the closed one, because the work went ahead
after that close.

#### Scenario: Another Igor's close ends with that Igor's merge

- **WHEN** no Igor has handed an item back, the backend role has no closed pull request for it, the
  frontend role's was closed without merging, a writer replied to its question, another pull request
  of the frontend role's for the item was merged, and the backend role's triage then reads the item
- **THEN** it reads the question and the reply with no mark, and no comment is left out for who wrote it

#### Scenario: Another Igor's close ends with this Igor's merge

- **WHEN** the frontend role's pull request for an item was closed without merging, a writer replied
  "no" to its question, a pull request of the backend role's for the item was then merged, and the
  backend role's triage reads the item
- **THEN** it reads the question and the reply with no mark

### Requirement: A close is marked even if the record can't be read

A run that can't read the record of deferrals SHALL mark the question and the answers to a close as
a run does that finds no handoff there, until a merge ends the marks. This is an exception to
`item-comments`' *A run goes ahead unmarked if the record can't be read*.

#### Scenario: A no to a close is marked without the record

- **WHEN** the Igor asked about a close, a writer replied, and GitHub answers the run's own request for
  the record of deferrals with a server error
- **THEN** the run's prompt marks the question as the handoff and the reply as an answer

### Requirement: The Igor finds its waiting items on the tracker

Each cycle, the Igor SHALL search the tracker for the open items it has commented on in the
repositories its App's installation covers. One of them is a *waiting item*
where the Igor's own account, in a run of the role, opened a pull request in the item's own repository that was
closed without merging, nobody's pull request for the item is open, and no pull request of the role's
for it was merged after the newest such close. It SHALL ask about no close on any other item.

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

#### Scenario: The question waits while somebody else's pull request is open

- **WHEN** the Igor's pull request for an item is closed while the item has somebody else's open pull
  request, and that pull request is later closed without merging, with the item still open
- **THEN** the Igor asks nothing while that pull request is open, and asks about its own once that one closes

#### Scenario: The question waits while an older pull request is open again

- **WHEN** the Igor's second pull request for an item is closed without merging, and before the Igor
  asks about that close, somebody reopens the Igor's first one
- **THEN** the Igor asks nothing while the first is open, and keeps it up to date, as it does any
  open pull request of its own

### Requirement: Every cycle looks at each waiting item

In every cycle, the Igor SHALL look at each waiting item for an unasked close, an answer and a
hand-over, however old the item is and whether or not a source's query returns it, because a close
can leave its item's `updatedAt` as it was. The search for waiting items SHALL have no watermark.

#### Scenario: A close of a pull request that only mentions its item is found

- **WHEN** the Igor's pull request says `Answers #31` and is closed without merging, and nothing
  else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and the Igor asks on #31 what the close meant

#### Scenario: A close of a pull request that closes its item is found

- **WHEN** the Igor's pull request says `Closes #30` and is closed without merging
- **THEN** the next cycle considers #30, and the Igor asks on #30 what the close meant

#### Scenario: A close the search did not show is asked about later

- **WHEN** a cycle's search fails, or leaves out a waiting item whose close the Igor has not asked
  about, and a later cycle's search returns the item
- **THEN** that later cycle asks the question, although nothing has changed the item since the
  earlier cycle

#### Scenario: An old close is asked about on a role's first cycle

- **WHEN** a role runs its first cycle, or its first after its state branch was lost, and an open
  item's newest pull request by the Igor was closed without merging months ago, never asked about
  and never answered
- **THEN** that cycle asks the question on the item

#### Scenario: An item reopened later is asked about

- **WHEN** the item was closed before the Igor asked about its closed pull request, and it is later
  reopened with nothing having answered since that pull request was closed
- **THEN** the Igor asks its question

#### Scenario: A private item is asked about once the store is private too

- **WHEN** the Igor's pull request in a private repository is closed without merging while the store,
  which holds the state branch, is public, and the store is later made private
- **THEN** the Igor asks nothing while the store is public, since `visibility-guard` skips the item
  as it does any candidate less visible than the store
- **AND** it asks its question once the store is private, though nobody has updated the item.
  `visibility-guard`'s scenario *The watermark passes a skipped candidate* has a skipped item wait for
  an update, and a waiting item is the exception, because every cycle looks at it

#### Scenario: A reply on an item no query returns restarts it

- **WHEN** no source's query returns an item, the Igor has asked there about its closed pull request,
  and someone with write access replies
- **THEN** the item goes through triage like any other candidate

#### Scenario: An answer triage could not take up yet is kept

- **WHEN** a writer replies after the close and before the Igor has asked, on an item no source's
  query returns, in a cycle where the budget gate names no seat, a model account with usage left
- **THEN** the Igor asks nothing, and triages the item in a later cycle whose gate names a seat

#### Scenario: An answer whose triage call failed is triaged later

- **WHEN** the triage call about a waiting item that a writer answered fails, and nothing changes the
  item since
- **THEN** the next cycle sends the item to triage again, whether or not a source's query returns it

#### Scenario: An answer given during somebody else's pull request is kept

- **WHEN** a writer answers a close while somebody else's pull request for the item is open, and that
  pull request is later closed without merging, which leaves the item's `updatedAt` as it was
- **THEN** the next cycle sends the item to triage

#### Scenario: A label restarts an item in a repository no source names

- **WHEN** the Igor asked about a closed pull request in a repository that its App's installation
  covers and no source names, a person then adds the Igor's `igor:<role>` label to the item, and the
  next cycle could not read who added the label
- **THEN** a later cycle starts work on the item without triage

### Requirement: A waiting item holds no watermark back

A waiting item SHALL NOT hold back the watermark of a source that returns it, because the next cycle
looks at the item anyway. Other rules let an item hold a watermark back when it was left untriaged,
its triage call failed, triage chose it and the cycle did not take it, or it could not be read. This
is an exception to each of them.

#### Scenario: A waiting item left untriaged does not hold the watermark back

- **WHEN** a source returns a waiting item that a writer has answered, and the cycle leaves it
  untriaged because the budget gate names no seat
- **THEN** the source's watermark moves past the item
- **AND** the next cycle whose gate names a seat triages it

### Requirement: A close outside the role's lane is asked about

The Igor SHALL ask its question even where the item is outside the role's lane, the work the role
takes on, since it already worked the item.

#### Scenario: An item outside the role's lane is still asked about

- **WHEN** a person handed the Igor an item outside its role's lane, and the Igor's pull request for
  it was closed without merging
- **THEN** the Igor asks its question on the item, although triage would not choose an item outside
  the lane by itself
- **AND** after a writer's reply the item is still not worked, since triage finds it outside the lane
- **AND** a person adding the Igor's label again does start work on it

### Requirement: A waiting item with nothing new leaves no decision record

Where no source returned an item as new, and the item is waiting, or would be waiting if no pull
request for it were open, a cycle that skips it before the model stage (triage's model call) SHALL
record no decision about it, to avoid repeating it every cycle. A skip after a failed read SHALL
still be recorded. This is an exception to *Every decision records its reason, including skips* and
to the record in `visibility-guard`'s *A candidate less visible than the lore store is skipped*.

#### Scenario: A quiet waiting item is not in the decision record

- **WHEN** the Igor has asked about a close, nothing has answered, and a cycle finds nothing else to
  decide
- **THEN** no decision record is written for that cycle

#### Scenario: A waiting item that could not be read is recorded

- **WHEN** a cycle cannot read the comments of a waiting item that no source returned as new
- **THEN** the cycle's decision record names the item and says that it could not be read

#### Scenario: A waiting item less visible than the lore store is not recorded

- **WHEN** a waiting item that no source returned as new is in the private repository `acme/payroll`,
  and the lore store, the repository that holds the Igor's records, is public
- **THEN** the cycle works nothing on the item, asks nothing there, and records no decision about it
- **AND** an operator learns why the Igor does nothing there from the condition, a recorded fault with
  its cure, that `visibility-guard` has the Igor open on `repo:acme/payroll:visibility`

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

### Requirement: No question while the Igor's own run is at work

While an item's holder field names the Igor and the Igor set it itself, a run of the Igor's, such as
one that `igor run --claim` started, is taken to be at work on the item, for as long as *A crashed
run does not silence the question* allows. The Igor SHALL NOT then post on the item its question
about a closed pull request. A cycle that finds this while it plans its work SHALL NOT record the
question as asked, because it was not posted.

#### Scenario: A cycle finds a named run at work

- **WHEN** a person names an item with an unanswered close to `igor run --claim`, and a cycle of the
  serving process finds the close while that run is at work
- **THEN** the cycle posts no question
- **AND** the decisions that the cycle records include none to ask the question

### Requirement: A crashed run does not silence the question

A holder field that the Igor set longer ago than a run can last SHALL NOT keep the Igor from posting
its question about a closed pull request, because a run that crashed can leave the field set. The
longest a run can last is the age past which `task-execution`'s *The abandoned-tree threshold derives
from the worker's longest possible life* has a run's working tree removed.

#### Scenario: A label left by a crashed run does not silence the question

- **WHEN** a run that `igor run --claim` started crashed and left the Igor's `igor:<role>` label on an
  item with an unasked and unanswered close, longer ago than a run can last
- **THEN** the next cycle posts the question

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
person runs `igor run` beside a serving process, each MAY post it, though that requirement has
the Igor ask once.

#### Scenario: The question is posted without a claim

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it posts the question with no claim comment before it and no release after it

#### Scenario: Two cycles at once may each ask

- **WHEN** a person runs `igor run` for a role while a process serves it, and both read the item of a
  closed pull request before either posts the question
- **THEN** both may post it, and no later cycle asks about that close again

### Requirement: The question about a closed pull request waits for a seat

Where the organization declares seats, the Igor SHALL post the question about a closed pull request
only in a cycle whose budget gate names a seat for the role, since a seat pays for the triage and
the work that an answer leads to. There, when a question is due, the Igor SHALL consult the gate for
it even in a cycle that has no candidate for the model to judge.

#### Scenario: A cycle with no seat to pay for triage posts no question

- **WHEN** an Igor's pull request for an item was closed without merging, and the budget gate
  names no seat for the role
- **THEN** no question is posted that cycle, and the item is not worked

#### Scenario: The question is posted though no candidate reaches the model stage

- **WHEN** the closed pull request's item is the cycle's only candidate, so that it is held before
  the model stage and no candidate reaches it, and the budget gate names a seat for the role
- **THEN** the question is posted

### Requirement: The question waits while a condition stops the role

In a cycle where an open condition stops the role (`stuck-conditions`), the Igor SHALL NOT post the
question about a closed pull request, because it could not act on the answer.

#### Scenario: A stopped role asks nothing

- **WHEN** an Igor's pull request for an item was closed without merging, and an open condition stops
  the role
- **THEN** no question is posted that cycle, and a later cycle posts it once the condition is closed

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
tracker names such a writer as its editor. No edit answers while *No edit reopens a
declined item* applies.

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

### Requirement: Adding or removing the Igor's label is no answering edit

An edit that adds the Igor to the holder field or takes it out, as adding or removing its label does
on GitHub, SHALL NOT count as an answering edit, whether or not it stops a run. Adding the Igor's label can still answer, but as a hand-over
(*A hand-over needs no write access to answer a deferral*).

#### Scenario: A writer takes the Igor's label off a deferred item

- **WHEN** someone with write access takes the Igor's `igor:<role>` label off a deferred item on
  which no run is at work
- **THEN** the item stays deferred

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

### Requirement: `igor run --claim` works a deferred item

Where a person names a deferred item to `igor run --claim`, whether it was handed back or a closed
pull request defers it, the deferral SHALL NOT hold the run back. This is an exception to *A pull
request closed without merging defers its item, and asks why* and to *An item handed back is not
re-worked until something answers*. The run's claim SHALL NOT answer the deferral.

#### Scenario: A person names a handed-back item

- **WHEN** an Igor handed an item back, nothing has answered since, and a person names the item to
  `igor run --claim`
- **THEN** the Igor claims the item and works it

#### Scenario: A named item is worked though nobody has answered its close

- **WHEN** the Igor's pull request for an item was closed without merging, nothing has answered
  since, and a person names the item to `igor run --claim`
- **THEN** the Igor claims the item and works it
- **AND** where that run opens a pull request, no cycle asks about the earlier close while that pull
  request is open or after it is merged

#### Scenario: A named run that opens no pull request leaves the close unanswered

- **WHEN** a person names an item to `igor run --claim`, nothing has answered a close there, and the
  run ends without opening a pull request, as when it hands the item back, fails or is stopped
- **THEN** the close is still unanswered, and a cycle after the run asks about it unless the Igor has
  already asked

### Requirement: An answer that could not be read is looked for again

Where the Igor cannot tell whether something answered an item's deferral, because it could not read
the item's replies or edits, or whether the person behind one has write access, it SHALL consider
the item again each cycle until it can tell. Until then it SHALL NOT move a source's watermark past
the item, except as *A waiting item holds no watermark back* has it. This is an exception to
`work-discovery`'s *Watermarks reduce reconsideration without governing it*.

#### Scenario: A writer's reply whose permission read failed is read again

- **WHEN** a writer replies on a deferred item, the read of the writer's access fails that cycle, and
  nothing touches the item afterwards
- **THEN** the next cycle reads the reply and the writer's access again

### Requirement: An answer that could not be read keeps a carried item carried

Where an item is carried by its id, as `work-discovery`'s *A failed candidate is carried by its id*
has it, and the Igor cannot tell whether something answered the item's deferral, it SHALL keep
carrying the item until one of `work-discovery`'s rules on carrying ends that. A carried
item SHALL NOT hold its source's watermark back, by `work-discovery`'s *A carried candidate never
holds the source mark*. This is an exception to *An answer that could not be read is looked for
again*.

#### Scenario: A reply is read again after a failed triage call

- **WHEN** a writer's reply sends a handed-back item back to triage, the triage call fails, so that the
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
SHALL NOT hold that work back. The hand-over SHALL answer the deferral, except in two cases: an item
that triage turned down stays deferred although work starts (*An item triage turns down on an answer
stays deferred*), and *A hand-over that somebody takes back answers nothing*. As an exception to
*Only a writer answers a deferral*, the person needs no write access.

#### Scenario: A label from someone with only the triage role restarts a handed-back item

- **WHEN** an Igor handed an item back, and someone with the triage role but no write access then
  adds the Igor's `igor:<role>` label, removing it first if it was still there
- **THEN** the Igor starts work on the item without triage

### Requirement: A bot's hand-over answers no deferral

Extending `work-claiming`'s *A person can direct an Igor through the holder field*, a bot's
hand-over, such as adding the Igor's label, SHALL start work as a person's does on an item that
nothing defers. It SHALL NOT start work on a deferred item, since only a person may say to go on,
nor on one whose answer triage has not judged, since it may be a "no". *Only a new answer reopens a
declined item* lets a hand-over start work on one turned down on an answer. As an exception, a bot's
does not.

#### Scenario: A label a bot adds to a deferred item starts nothing

- **WHEN** an Igor handed an item back, or its triage turned the item down on an answer, and a bot
  then adds the Igor's `igor:<role>` label
- **THEN** no work starts on the item

#### Scenario: A label a bot adds leaves an answer to triage

- **WHEN** an Igor handed an item back, a source's query still returns the item, so that triage can
  judge it, a writer replied "no", and a bot adds the Igor's label before triage has judged that reply
- **THEN** the item goes to triage, and the label alone starts no work

#### Scenario: A label a bot added counts after a merge

- **WHEN** an Igor handed an item back, its pull request for the item was merged later, the item is
  still open, and it carries the Igor's label that a bot added, before the merge or after it
- **THEN** the label starts work without triage, as a bot's label does on an item that was never
  deferred

### Requirement: A hand-over that somebody takes back answers nothing

Where a person hands a deferred item over by adding the Igor's label, the hand-over SHALL NOT answer
the deferral once a person, or any bot but the Igor itself, has taken the label off again. Where the
Igor takes it off as it releases a claim, the hand-over still answers. Nor SHALL it answer once a
comment telling the Igor to stop has cancelled it (`work-claiming`, *A stop cancels a hand-over*).

#### Scenario: A label that a bot takes off answers nothing

- **WHEN** a person adds the Igor's label to a deferred item, and before the Igor's next cycle a bot
  takes the label off
- **THEN** the item stays deferred, and a question the Igor owes about a close is still asked

## MODIFIED Requirements

### Requirement: An item handed back is not re-worked until something answers

An item an Igor handed back rather than producing something SHALL be recorded, and SHALL NOT be
worked again until something answers it: a reply or an edit that *Only a writer answers a
deferral* accepts, or a person's hand-over. The item SHALL NOT be suppressed where the reason it was handed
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
  neither makes the Igor a holder nor ends that
- **THEN** it goes through triage like any other candidate, whether or not anyone commented

#### Scenario: Running out of budget is not a decision about the item

- **WHEN** an item was handed back because the budget was exhausted
- **THEN** it is not suppressed, because nothing about the item produced that outcome

#### Scenario: A seat that could not be read is no more a decision about the item

- **WHEN** an item was handed back because the worker could not start, its seat's token unset
- **THEN** it is not suppressed, on the same grounds: the Igor's configuration produced that
  outcome, and the next item would meet it identically

#### Scenario: The record is a cache, not a source of truth

- **WHEN** the record of deferrals doesn't exist, or its content can't be parsed
- **THEN** the cycle doesn't fail, and a handed-back item can go to triage and be worked again. An
  item with an unanswered close stays deferred, since *A pull request closed without merging defers
  its item, and asks why* needs no record

### Requirement: An item triage turns down on an answer stays deferred

Where something answered an item's deferral and a role's triage call then turns the item down, the
item SHALL stay deferred for that role, and turning it down SHALL post nothing. A person's hand-over
starts work on the item, and SHALL NOT end the deferral, which ends only as *Only a new answer
reopens a declined item*, *A new close outranks an earlier no* or *A merged pull request ends
earlier deferrals* says, or when a new handoff by any role replaces it with a deferral for every
role.

#### Scenario: A no is taken as a no

- **WHEN** an Igor handed an item back, someone who can answer replies "no", and triage turns the
  item down
- **THEN** the item is not claimed and nothing is posted on it
- **AND** a later cycle makes no model call about it while nothing more answers. This holds even
  where the item's `updatedAt` moves, as when a pull request that says it closes the item is closed

#### Scenario: Another role still weighs the answer

- **WHEN** the backend role handed an item back, someone who can answer replies "yes", and the
  frontend role, which shares the record of deferrals, finds the item outside its lane
- **THEN** the backend role's triage still judges the item with that reply

#### Scenario: A no does not expire

- **WHEN** triage turned an answered item down, and in the year since then nothing more has answered
- **THEN** the item stays deferred

#### Scenario: A forgotten no costs one call

- **WHEN** triage turned an answered item down, and the item's record of deferral still holds the
  handoff but no longer holds that "no"
- **THEN** the item goes to triage again, and nothing is posted on it where triage turns it down again

#### Scenario: A failed call turns nothing down

- **WHEN** the triage call about an answered item fails
- **THEN** the answer still stands, and the item is not deferred again by that call

#### Scenario: An item never deferred is turned down

- **WHEN** triage turns down an item that was never deferred
- **THEN** no deferral is recorded for it

#### Scenario: A preview defers nothing

- **WHEN** a cycle runs to show what it would claim, and triage turns down an answered item
- **THEN** no deferral is recorded for it
