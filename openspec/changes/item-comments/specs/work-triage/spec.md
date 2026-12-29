## ADDED Requirements

### Requirement: An item triage turns down on an answer stays deferred

Where something answered an item's deferral and a role's triage call then turns the item down, the
item SHALL stay deferred for that role, and turning it down SHALL post nothing. This is an exception
to *An item handed back is not re-worked until something answers*, whose scenario *A reply lifts the
suppression* has it worked again. The deferral ends as *Only a new answer reopens a declined item*
says, 30 days after that call, or when a later handoff by any role replaces it.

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

#### Scenario: A no lasts as long as a handoff

- **WHEN** triage turns an item down on an answer given shortly before the end of the 30 days for
  which the record of deferrals keeps a handoff
- **THEN** the record keeps the verdict, and the item stays deferred, for 30 days from that verdict

#### Scenario: A forgotten no costs one call

- **WHEN** the record that triage turned an answered item down is lost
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

### Requirement: Only a new answer reopens a declined item

Where a role's triage turned an answered item down, no comment that triage's cycle had read SHALL
send the item to that role's triage again. Only a comment that answers and was made after that read
SHALL send it there. The Igor's label and `igor run --claim` still start work without triage.

#### Scenario: Not yet, and later yes

- **WHEN** triage turned an item down on a reply of "not yet", and someone who can answer later
  replies "go ahead now"
- **THEN** the item goes to triage again

#### Scenario: A reply posted while triage judges

- **WHEN** a second reply that answers is posted after the cycle read the comments, and triage turns
  the item down without having been given it
- **THEN** a later cycle sends the item to triage again

#### Scenario: A hand-over whose run ends with nothing

- **WHEN** triage turned an item down on a "no", a person adds the Igor's label, and the run that
  follows takes the label off and ends with neither a pull request nor a recorded handoff
- **THEN** the item stays deferred by the "no", and adding the label again starts work again

### Requirement: No edit reopens a declined item

While an item stays deferred because a role's triage turned it down on an answer, no edit to the
item SHALL send it to that role's triage again, whoever made the edit. An edit doesn't say to go
ahead. This is an exception to *An item handed back is not re-worked until something answers*, whose
scenario *An edit lifts the suppression* still holds until the role's triage has turned the item
down.

#### Scenario: A person rewrites the item after a no

- **WHEN** triage turned an item down on a reply of "no", and a person then rewrites the item's title
  and body
- **THEN** the item does not go to triage again until someone who can answer posts a comment

#### Scenario: Triage has already read the edit that answered

- **WHEN** an edit answers the deferral of a handed-back item, triage turns the item down, and that
  edit is later undone or followed by another
- **THEN** the item stays deferred

### Requirement: Only a later handoff keeps an open pull request from being updated

A verdict of a role's triage SHALL NOT keep the Igor from updating its own open pull request for the
item. A handoff SHALL keep it from doing so only where the Igor posted that handoff after the pull
request was opened, and nothing has answered it since. This is an exception to *An item handed back
is not re-worked until something answers*.

#### Scenario: A no before the pull request

- **WHEN** triage turned an item down on a "no", a person then adds the Igor's label, the run that
  follows opens a pull request, and that pull request later conflicts with its base
- **THEN** the Igor updates the pull request

#### Scenario: A handoff before the pull request

- **WHEN** an Igor handed an item back and nothing has answered, a person then adds the Igor's label,
  the run that follows opens a pull request, and that pull request later conflicts with its base
- **THEN** the Igor updates the pull request

#### Scenario: A conflict handed back

- **WHEN** the Igor hands back a conflict on its open pull request for an item
- **THEN** it does not try to update the pull request again until something answers that handoff
