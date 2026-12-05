## ADDED Requirements

### Requirement: A pull request closed without merging defers its item, and asks why

Where a candidate item has a pull request this Igor opened from a run on it, closed without being
merged, the Igor SHALL ask on the item what the close meant, once per such pull request, and SHALL
NOT work the item until a reply or edit that *Only a writer answers a deferral* accepts follows that
question, as read from the item, never from the record of handed-back items. A close does not say
why, and a retry would re-propose what the reviewer just closed.

#### Scenario: A closed pull request is not retried unanswered

- **WHEN** an Igor's pull request for an item was closed without merging, and nothing has
  answered the Igor's question since it was posted
- **THEN** the item is not worked again

#### Scenario: A closed pull request is not work in flight

- **WHEN** the Igor's only pull request for an item was closed without merging
- **THEN** the in-flight skip does not apply to the item, which is deferred and asked about
  instead
- **AND** a closed pull request stays linked to its item for good, so counting it as in flight
  would skip every item the Igor ever attempted

#### Scenario: The Igor asks what the close meant, once

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it says on the item that it has stopped, asks whether to try another approach, and
  says that someone with write access can reply to have the item worked again, or close the item
  to drop it
- **AND** it does not ask about that pull request again, on any later cycle

#### Scenario: An answer restarts it

- **WHEN** someone with write access replies on the item after the question, or edits the item
  after it
- **THEN** the item may be worked again, although the closed pull request is still linked to it

#### Scenario: A lost record does not restart it

- **WHEN** the record of handed-back items, `deferred.json`, is missing or pruned, and nothing has answered the
  Igor's question
- **THEN** the item is not worked again, and the question is not asked again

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

- **WHEN** an Igor's pull request for an item was closed without merging, and a person has since
  taken the item as its holder
- **THEN** the Igor asks nothing, since the item is not a candidate

#### Scenario: An item with somebody else's open pull request is not asked about

- **WHEN** an Igor's pull request for an item was closed without merging, and somebody else has
  since opened a pull request for the item that is still open
- **THEN** the Igor asks nothing, since the item has work in flight

#### Scenario: Closing the item is still how to say no

- **WHEN** the item itself is closed
- **THEN** it leaves discovery, and nothing is asked

### Requirement: A closed pull request brings its item back to triage

Each cycle, the Igor SHALL find each of its own pull requests closed without merging, since its
first such search, that it has not yet asked about, and SHALL consider as a candidate the item whose
number that pull request's branch name carries, whatever discovery's watermark says, because closing
a pull request that does not say it closes the item leaves the item's `updatedAt` unchanged. A
`--plan` preview SHALL NOT change what a later search finds.

#### Scenario: A close of a pull request that only mentions its item is found

- **WHEN** the Igor's pull request says `Answers #31` and is closed without merging, and nothing
  else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and the Igor asks on #31 what the close meant

#### Scenario: A close of a pull request that closes its item is found

- **WHEN** the Igor's pull request says `Closes #30` and is closed without merging
- **THEN** the next cycle considers #30, and the Igor asks on #30 what the close meant

#### Scenario: A close whose question was not posted is found again

- **WHEN** a cycle found the Igor's pull request closed without merging, and the question about it
  was not posted, because posting failed or no seat was free
- **THEN** the next cycle finds that pull request again and considers its item

#### Scenario: A preview leaves the search where it was

- **WHEN** a `--plan` preview runs after the Igor's pull request was closed without merging
- **THEN** the next real cycle still finds that pull request

#### Scenario: A close missed while the Igor was stopped is found

- **WHEN** the Igor's pull request was closed without merging while the Igor was not running
- **THEN** the first cycle after the Igor starts again considers the pull request's item, since
  the close came after the Igor's last completed search

### Requirement: A restarted item does not publish onto a closed pull request's branch

Where an item is worked again after its pull request was closed without merging, the run SHALL
open its pull request on a branch the repository does not already hold, because the closed pull
request's branch can still hold the name the Igor's branch naming would give it.

#### Scenario: A restarted item does not publish onto the closed branch

- **WHEN** an item is worked again after an answer, and the closed pull request's branch is still
  in the repository
- **THEN** the run's pull request opens on a branch the repository did not already hold

### Requirement: The question about a closed pull request needs no claim

The Igor SHALL post the question that *A pull request closed without merging defers its item, and
asks why* requires without claiming the item, as it posts the comment *An item handed to an Igor
waits for work already in flight* requires, because the question starts no work. Where seats are
declared, it SHALL post the question only where the budget gate, consulted on the question's behalf
even if no candidate reaches the model stage, names a seat for the role.

#### Scenario: The question is posted without a claim

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it posts the question with no claim comment before it and no release after it

#### Scenario: A cycle with no seat to pay for triage posts no question

- **WHEN** an Igor's pull request for an item was closed without merging, and the budget gate
  names no seat for the role
- **THEN** no question is posted that cycle, and the item is not worked

#### Scenario: The question is posted though no candidate reaches the model stage

- **WHEN** the closed pull request's item is the cycle's only candidate, so that it is held before
  the model stage and no candidate reaches it, and the budget gate names a seat for the role
- **THEN** the question is posted

#### Scenario: Without declared seats the question is posted

- **WHEN** the organization declares no seats, and an Igor first finds its pull request for an
  item closed without merging
- **THEN** the question is posted

### Requirement: Only a writer answers a deferral

A reply SHALL answer a deferred item only where its author has write access to the repository,
as `surface-adapter`'s *A tracker adapter reads whether a party may write to a repository*
reports it, and an edit only where a record of the edit names such a person as its editor. A
reply or an edit from a bot account SHALL NOT answer a deferral, even where the bot's permission
read shows write access. A stop, as `work-claiming` defines one, SHALL NOT answer a deferral.

#### Scenario: A reply from someone without write access does not

- **WHEN** someone without write access comments on a deferred item, and nothing else changed
- **THEN** it is not worked again

#### Scenario: An edit by someone without write access does not

- **WHEN** the only change to a deferred item is an edit by someone without write access, such
  as its own author rewriting it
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

### Requirement: On Linear, a workspace member who is neither a guest nor an app user is a writer

On a Linear item, *Only a writer answers a deferral* SHALL count as a writer, in place of write
access, only a workspace member who is neither a guest nor an app user, because nothing maps a
Linear user to a code host account. An edit SHALL answer only where Linear's history names such a
member, and a failed read of the member SHALL answer nothing.

#### Scenario: A workspace member's reply answers on Linear

- **WHEN** a member of the Linear workspace who is neither a guest nor an app user comments on a
  deferred Linear issue
- **THEN** the comment answers the deferral

#### Scenario: A guest does not answer on Linear

- **WHEN** a guest of the Linear workspace comments on a deferred Linear issue
- **THEN** the item stays deferred

#### Scenario: An app user does not answer on Linear

- **WHEN** an app user of the Linear workspace, such as another Igor, comments on a deferred
  Linear issue
- **THEN** the item stays deferred

#### Scenario: A workspace member's edit answers on Linear

- **WHEN** a member of the Linear workspace who is neither a guest nor an app user edits a
  deferred Linear issue, and Linear's history of the issue names that member
- **THEN** the edit answers the deferral

#### Scenario: A failed read of a Linear member answers nothing

- **WHEN** a comment on a deferred Linear issue comes from a user the Linear adapter cannot read
- **THEN** the item stays deferred

## MODIFIED Requirements

### Requirement: An item handed back is not re-worked until something answers

An item an Igor handed back rather than producing something SHALL be recorded, and SHALL NOT be
worked again until something answers it: a reply or an edit that *Only a writer answers a
deferral* accepts. The item SHALL NOT be suppressed where the cause was a fact about the Igor
rather than the item, such as a seat whose token is unset, a command its allowlist refuses, a
seat whose capacity was never observed, or an exhausted budget.

#### Scenario: A handed-back item does not return unanswered

- **WHEN** an item was handed back and nothing has been said on it since, and the item itself
  is unchanged
- **THEN** it is not worked again

#### Scenario: The Igor's own handoff does not make an item fresh

- **WHEN** the only activity since the handoff is the Igor's own message
- **THEN** that alone does not make the item workable again

#### Scenario: A reply lifts the suppression

- **WHEN** someone with write access to the repository comments on a handed-back item
- **THEN** it is worked again

#### Scenario: An edit lifts the suppression

- **WHEN** someone with write access retitles, rewrites or relabels a handed-back item, or
  changes its holder
- **THEN** it is worked again, whether or not anyone commented

#### Scenario: Running out of budget is not a decision about the item

- **WHEN** an item was handed back because the budget was exhausted
- **THEN** it is not suppressed, because nothing about the item produced that outcome

#### Scenario: A seat that could not be read is no more a decision about the item

- **WHEN** an item was handed back because the worker could not start, its seat's token unset
- **THEN** it is not suppressed, on the same grounds: the Igor's configuration produced that
  outcome, and the next item would meet it identically

#### Scenario: The record is a cache, not a source of truth

- **WHEN** the record of a handed-back item is missing or unreadable
- **THEN** the item is worked again rather than the cycle failing
