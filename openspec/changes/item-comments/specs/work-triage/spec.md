## ADDED Requirements

### Requirement: An item triage turns down on an answer stays deferred

Where something answered an item's deferral and a role's triage call then turns the item down, the
item SHALL stay deferred for that role, and turning it down SHALL post nothing. This is an exception
to *An item handed back is not re-worked until something answers*, whose scenario *A reply lifts the
suppression* has it worked again. A person's go-ahead, by the Igor's label or by
`igor run --claim`, SHALL end that deferral once its run claims the item.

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

- **WHEN** triage turns an item down on an answer given shortly before the handoff's deferral would
  have expired
- **THEN** the item stays deferred for as long after that verdict as a new handoff would keep it

#### Scenario: A hand-over ends the no

- **WHEN** triage turned an item down on a "no", a person then hands the item over by adding the
  Igor's label, the run that follows opens a pull request, and that pull request later conflicts with
  its base
- **THEN** the earlier "no" doesn't keep the Igor from updating that pull request, as the deferral
  would have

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

Where a role's triage turned an answered item down, nothing that the cycle had read SHALL count as an
answer for that role any more. While the item stays deferred, it SHALL go to that role's triage
again only on an answer that came after that read.

#### Scenario: Not yet, and later yes

- **WHEN** triage turned an item down on a reply of "not yet", and someone who can answer later
  replies "go ahead now"
- **THEN** the item goes to triage again

#### Scenario: A reply posted while triage judges

- **WHEN** a second reply that answers is posted after the cycle read the comments, and triage turns
  the item down without having been given it
- **THEN** a later cycle sends the item to triage again

#### Scenario: An edit triage has already read

- **WHEN** an edit answers the deferral of an item that has no comments, and triage turns the item
  down
- **THEN** that edit does not send the item to triage again, and a person's later edit does

### Requirement: A bot's edit reopens no declined item

Once a role's triage has turned an answered item down, an edit by a bot account SHALL NOT send the
item to triage again, because bots edit items as routine, as when one adds a "stale" label. *An
item handed back is not re-worked until something answers* counts any edit as an answer, in its
scenario *An edit lifts the suppression*. This is an exception to that.

#### Scenario: A bot's relabel reopens nothing

- **WHEN** triage turned an answered item down, and a bot account then adds a label to the item
- **THEN** that label does not send the item to triage again, and a person's later reply does
