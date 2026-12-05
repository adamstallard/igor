## ADDED Requirements

### Requirement: A hand-over from before a close does not restart a closed pull request's item

Where the Igor's own pull request for an item was closed without being merged, a hand-over of the
item SHALL start work only where it came after the Igor's question under `work-triage`'s *A pull
request closed without merging defers its item, and asks why*, from a person *Only a writer answers
a deferral* counts as a writer, whatever *A hand-over that waited for work in flight takes effect
once it closes* and *Giving a claim back never takes back a person's hand-over* say.

#### Scenario: A label that waited for the Igor's pull request does not restart the item

- **WHEN** a person added the Igor's `igor:<role>` label while the Igor's own pull request was
  open, and that pull request was then closed without merging
- **THEN** the Igor does not start work, which those two requirements alone would have it do,
  and asks its question on the item instead

#### Scenario: Adding the label anew answers the question

- **WHEN** after the question, someone with write access removes the Igor's label and adds it
  again
- **THEN** the Igor works the item

#### Scenario: A label re-added without write access does not start work

- **WHEN** after the question, someone without write access removes the Igor's label and adds it
  again
- **THEN** the Igor does not start work, and the item stays deferred

#### Scenario: A writer's reply under an old label makes the item an ordinary candidate

- **WHEN** someone with write access replies after the question while the label added before the
  close is still on the issue
- **THEN** the item goes through triage like any candidate whose holder field names only the
  Igor, and is worked if triage accepts it
- **AND** the old label does not start work without triage
