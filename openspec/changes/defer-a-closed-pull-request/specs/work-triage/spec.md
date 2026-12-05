## ADDED Requirements

### Requirement: A pull request closed without merging defers its item, and asks why

Where a candidate item has a pull request this Igor opened from a run on it, closed without being
merged, the Igor SHALL NOT work the item until a reply or edit that *Only a writer answers a
deferral* accepts follows the close, and until then SHALL ask on the item what the close meant, once
per such pull request. It SHALL read both from the item, never from the record of handed-back items.
A close does not say why, and a retry would re-propose what the reviewer just closed.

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
- **THEN** it says on the item that it has stopped, asks whether to try another approach, and
  says that someone with write access can reply to have the item worked again, or close the item
  to drop it
- **AND** it does not ask about that pull request again, on any later cycle

#### Scenario: Two processes that both ask leave one question

- **WHEN** two processes of the same role each find the close in the same cycle and each post
  the question about that pull request
- **THEN** whichever process next finds both questions deletes the later one, so one question
  stays on the item

#### Scenario: An answer restarts it

- **WHEN** someone with write access replies on the item after the close, or edits the item
  after it
- **THEN** the item may be worked again, although the closed pull request is still linked to it

#### Scenario: A lost record does not restart it

- **WHEN** the record of handed-back items, `deferred.json`, is missing or pruned, and nothing
  has answered the deferral since the close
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

Each cycle, the Igor SHALL find its own pull requests closed without merging and not yet handled,
and SHALL consider as a candidate the item the adapter links each one to, whatever discovery's
watermark says, because closing a pull request that does not say it closes the item leaves the
item's `updatedAt` unchanged. A close is handled once its question is posted, a writer answers, or
its item is found not to be a candidate. A `--plan` preview SHALL NOT change what later searches
find.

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

#### Scenario: A close that shows up late is still found, and handled once

- **WHEN** the Igor's pull request was closed without merging just before a search, but GitHub
  shows the close only after that search has run
- **THEN** a later search still finds that close and the Igor asks about it
- **AND** a close already handled, by its question or by its item not being a candidate, is not
  asked about again

#### Scenario: A preview leaves the search where it was

- **WHEN** a `--plan` preview runs after the Igor's pull request was closed without merging
- **THEN** the next real cycle still finds that pull request

#### Scenario: A close on an item that is not a candidate is not searched for again

- **WHEN** the search finds the Igor's pull request closed without merging, and its item is
  closed, held by someone else or has somebody else's open pull request
- **THEN** no question is asked, and later searches do not find that close again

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
asks why* requires without claiming the item, whatever *An Igor claims before it starts* says. Where
seats are declared, it SHALL post it only in a cycle whose budget gate names a seat for the role,
even where no candidate reaches the model stage, which *The model stage does not run where no seat
can pay for it* would skip, because a cycle that cannot pay to triage stays silent toward every
item.

#### Scenario: The question is posted without a claim

- **WHEN** an Igor first finds that its pull request for an item was closed without merging
- **THEN** it posts the question with no claim comment before it and no release after it

#### Scenario: A cycle with no seat to pay for triage posts no question

- **WHEN** an Igor's pull request for an item was closed without merging, and the budget gate
  names no seat for the role
- **THEN** no question is posted that cycle, and the item is not worked
- **AND** the cycle stays as silent toward the item as toward any candidate it cannot pay to
  triage

#### Scenario: The question is posted though no candidate reaches the model stage

- **WHEN** the closed pull request's item is the cycle's only candidate, so that it is held before
  the model stage and no candidate reaches it, and the budget gate names a seat for the role
- **THEN** the question is posted

#### Scenario: Without declared seats the question is posted

- **WHEN** the organization declares no seats, and an Igor first finds its pull request for an
  item closed without merging
- **THEN** the question is posted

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
