## ADDED Requirements

### Requirement: A pull request closed without merging defers its item, and asks why

Where a candidate item has a pull request this Igor opened from a run on it, closed without being
merged, the Igor SHALL NOT work the item until something answers the deferral after the close: a
reply or edit that *Only a writer answers a deferral* accepts, or a hand-over. Until then it SHALL
ask on the item what the close meant, once per such pull request. A close does not say why, and a
retry could propose the same change again.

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
- **AND** it says that a reply from someone with write access has it triage the item again, that
  anyone who can name the Igor in the holder field anew (on GitHub, add its `igor:<role>` label
  again) can have it start work without triage, and that closing the item drops it
- **AND** it does not ask about that pull request again, on any later cycle

#### Scenario: An answer restarts it

- **WHEN** someone with write access replies on the item after the close, or edits the item
  after it other than by naming the Igor in the holder field
- **THEN** the item goes through triage like any other candidate, and is worked if triage accepts
  it, although the closed pull request is still linked to it

#### Scenario: A question that could not be posted is posted later

- **WHEN** posting the question fails
- **THEN** the item is not worked again, and a later cycle posts the question

#### Scenario: A second close is asked about too

- **WHEN** the pull request a restarted item produced is closed without merging as well
- **THEN** the Igor asks about that pull request, and the item is deferred again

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

#### Scenario: An item with somebody else's open pull request is not asked about

- **WHEN** an Igor's pull request for an item was closed without merging, and somebody else has
  since opened a pull request for the item that is still open
- **THEN** the Igor asks nothing, since the item has work in flight

#### Scenario: Closing the item is still how to say no

- **WHEN** the item itself is closed
- **THEN** it leaves discovery, and nothing is asked

### Requirement: The item itself shows whether a close was answered

The Igor SHALL read from the item, never from the record of handed-back items, whether anything has
answered since its pull request was closed, and whether it has already asked about that pull
request.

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

Each cycle, the Igor SHALL search for its own pull requests closed without merging that no earlier
search found, and SHALL consider as a candidate the item the adapter links each one to, whatever
discovery's watermark says, because closing a pull request that does not say it closes the item
leaves the item's `updatedAt` unchanged. A `--plan` preview SHALL NOT change what later searches
find.

#### Scenario: A close of a pull request that only mentions its item is found

- **WHEN** the Igor's pull request says `Answers #31` and is closed without merging, and nothing
  else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and the Igor asks on #31 what the close meant

#### Scenario: A close of a pull request that closes its item is found

- **WHEN** the Igor's pull request says `Closes #30` and is closed without merging
- **THEN** the next cycle considers #30, and the Igor asks on #30 what the close meant

#### Scenario: A close that GitHub shows late is still found

- **WHEN** the Igor's pull request was closed without merging just before a search, but GitHub
  shows the close only after that search has run
- **AND** the close's timestamp is at most 150 seconds older than the newest update the search saw,
  a margin well past the longest delay measured on GitHub
- **THEN** a later search still finds that close, and the Igor asks about it

#### Scenario: A preview leaves the search where it was

- **WHEN** a `--plan` preview runs after the Igor's pull request was closed without merging
- **THEN** the next real cycle still finds that pull request

#### Scenario: A close missed while the Igor was stopped is found

- **WHEN** the Igor's pull request was closed without merging while the Igor was not running
- **THEN** the first cycle after the Igor starts again considers the pull request's item, since
  the close came after the Igor's last completed search

### Requirement: A close is considered each cycle until it is handled

Once a search has found a close, every later cycle SHALL consider its item until the close is
handled. A close is handled once its question is posted, a writer's reply or edit or a hand-over
answers it, its pull request is reopened, or its item is closed, gone, or held by someone else, as
`work-claiming`'s *An item someone else holds is not claimed* counts it.

#### Scenario: A close whose question was not posted is considered again

- **WHEN** a cycle found the Igor's pull request closed without merging, and the question about it
  was not posted, because posting failed or the budget gate named no seat
- **THEN** the next cycle considers the pull request's item again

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
  is later reopened with nothing having answered since the close
- **THEN** discovery finds the item again, and the Igor asks its question

#### Scenario: An item outside the role's lane is still asked about

- **WHEN** a person handed the Igor an item outside its role's lane, and the Igor's pull request for
  it was closed without merging
- **THEN** the Igor asks its question on the item, although triage would not choose an item outside
  the lane by itself
- **AND** after a writer's reply the item is still not worked, since triage finds it outside the lane
- **AND** a person adding the Igor's label again does start work on it

### Requirement: A first search for closes looks back only so far

Where the Igor has no record of an earlier search for closes, as on a first run or after the record
is lost, the search SHALL reach back only over the look-back window that `work-discovery`'s *A first
run does not face the whole backlog* sets.

#### Scenario: A first search does not ask about every old close

- **WHEN** the search runs with no record of an earlier one, in a repository where the Igor's pull
  requests were closed without merging both before and within the look-back window
- **THEN** it finds only those closed within the window

#### Scenario: An older close is asked about once its item comes up

- **WHEN** a close from before the look-back window was never asked about, and its item later
  becomes a candidate through discovery
- **THEN** the item is not worked, and the Igor asks its question

### Requirement: Losing the record of closes may leave one unasked

Where the record of the Igor's searches for closes is lost, the Igor SHALL ask about a close older
than the look-back window only once the close's item next becomes a candidate. This is an exception to
`work-discovery`'s *State is a cache and correctness never depends on it*.

#### Scenario: A lost record forgets an old close that was never asked about

- **WHEN** the question about a close older than the look-back window has not been posted, and the
  record of searches is lost
- **THEN** the next search does not find that close, and nothing is asked
- **AND** the item is still not worked, since the item itself shows that nothing answered the close

### Requirement: No search for closes in a repository Igor may not work

In a cycle where `visibility-guard` keeps the Igor from working a repository's candidates, the Igor
SHALL NOT search that repository for closes or record anything about its closes, because the record
would show a private repository's activity on the state branch of a public lore store.

#### Scenario: A private repository's closes stay off a public store

- **WHEN** the lore store is made public while the Igor runs, and the Igor's pull request in a
  private repository is then closed without merging
- **THEN** no cycle searches that repository or writes that pull request's number to the state
  branch while the store stays public

#### Scenario: A close passed over is found later

- **WHEN** a pull request was closed without merging while its repository was not searched, and the
  store is then made private
- **THEN** the next search of that repository covers the time since its last search, and finds the
  close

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
because posting it starts no work.

#### Scenario: The question is posted without a claim

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it posts the question with no claim comment before it and no release after it

### Requirement: The question about a closed pull request waits for a seat

The Igor SHALL post the question about a closed pull request only in a cycle whose budget gate names
a seat for the role, because a question the Igor asks unprompted can wait
until the Igor could act on the answer.
Triage consults the gate only when it has a candidate for the model to judge, so where a question is
due, the Igor SHALL consult the gate for the question itself.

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

#### Scenario: A permission read that fails answers nothing

- **WHEN** the read of a commenter's write access fails
- **THEN** the comment does not answer the deferral

#### Scenario: A stop does not

- **WHEN** someone with write access stops the Igor on a deferred item
- **THEN** the stop does not answer the deferral, so the item stays deferred once the stop's
  cooldown ends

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
