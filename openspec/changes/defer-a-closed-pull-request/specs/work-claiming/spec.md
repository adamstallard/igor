## ADDED Requirements

### Requirement: A hand-over from before a close does not restart a closed pull request's item

Where the Igor's own pull request for an item was closed without being merged, a hand-over of the
item SHALL start work only where a writer, as `work-triage`'s *Only a writer answers a deferral*
counts one, made it after the close. This holds whatever any other requirement, or a handoff the
Igor has posted, says about when a hand-over starts work.

#### Scenario: A label that waited for the Igor's pull request does not restart the item

- **WHEN** a person added the Igor's `igor:<role>` label while the Igor's own pull request was
  open, and that pull request was then closed without merging
- **THEN** the Igor does not start work, though the holder-field and waited-for-work
  requirements alone would have it start, and asks its question on the item instead

#### Scenario: A writer's hand-over after the close starts work before any question

- **WHEN** the Igor's own pull request was closed without merging, and someone with write access
  removes the Igor's label and adds it again before the Igor has asked its question
- **THEN** the Igor works the item and does not ask its question, as the handoff that
  *A handed-over run that published and then failed says how to try again* posts tells the
  writer it will

#### Scenario: Adding the label anew answers the question

- **WHEN** after the question, someone with write access removes the Igor's label and adds it
  again
- **THEN** the Igor works the item

#### Scenario: A label re-added without write access does not start work

- **WHEN** after the question, someone without write access removes the Igor's label and adds it
  again
- **THEN** the Igor does not start work, and the item stays deferred, though *A stop cancels a
  hand-over* calls a label re-added after a stop a go-ahead

#### Scenario: Handing over again without write access draws the question

- **WHEN** the Igor's own pull request was closed without merging, and someone without write
  access removes the Igor's label and adds it again before the Igor has asked its question
- **THEN** the Igor does not start work, and asks its question, which says that someone with write
  access can restart it

#### Scenario: A writer's reply under an old label makes the item an ordinary candidate

- **WHEN** someone with write access replies after the question while the label added before the
  close is still on the issue
- **THEN** the item goes through triage like any candidate whose holder field names only the
  Igor, and is worked if triage accepts it
- **AND** the old label does not start work without triage

### Requirement: A hand-over waiting on the Igor's own pull request says a close is asked about

Where the work a hand-over waits for is the Igor's own pull request, the one comment that *An item
handed to an Igor waits for work already in flight* requires SHALL say that the Igor takes the item
up once that pull request is merged, if the item is still open then, and that if it is closed
without merging, the Igor asks what the close meant instead. Only for the Igor's own pull request
does this replace that requirement's "once it closes".

#### Scenario: Handed over while the Igor's own pull request is open

- **WHEN** a person adds the Igor's label to an issue the Igor's own open pull request references
- **THEN** the Igor's one comment names that pull request, and says that the Igor takes the issue
  up once it is merged, if the issue is still open then
- **AND** the comment says that if the pull request is closed without merging, the Igor asks what
  the close meant instead
