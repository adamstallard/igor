## ADDED Requirements

### Requirement: An item triage turns down on an answer stays deferred

Where something answered an item's deferral and a role's triage call then turns the item down, the
item SHALL stay deferred for that role, and turning it down SHALL post nothing. This is an exception
to *An item handed back is not re-worked until something answers*, whose scenario *A reply lifts the
suppression* has it worked again. The deferral ends only as *Only a new answer reopens a declined
item* says, or when any role hands the item back again, which defers it anew.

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

- **WHEN** triage turned an answered item down, and that verdict is lost from the record of
  deferrals while the handoff before it is kept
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

### Requirement: The record of deferrals has a limit of 500 items

The record of deferrals SHALL hold at most 500 items. Where adding an item would make 501, the record
SHALL drop the item whose last handoff or verdict came longest ago, which ends that item's deferral.
This is an exception to *An item handed back is not re-worked until something answers* and *An item
triage turns down on an answer stays deferred*. The record SHALL drop no item for any other reason,
such as its age.

#### Scenario: A deferral past the limit is forgotten

- **WHEN** the record holds 500 items, and an item that it doesn't hold is handed back
- **THEN** the record holds the item just handed back, and no longer the one whose last handoff or
  verdict came longest ago

### Requirement: A failed read of the record of deferrals fails the cycle

Where a cycle's request for the record of deferrals fails, the cycle SHALL fail with a reason that
names the record, and SHALL work no item. An item handed over by label waits too, an exception to
`work-claiming`'s *A person can direct an Igor through the holder field*. Where the request finds no
record, or one that can't be parsed, the cycle SHALL go on as with an empty record.
`igor run --claim` SHALL still work the item a person names.

#### Scenario: A cycle that can't read the record

- **WHEN** GitHub answers a cycle's request for the record with a server error
- **THEN** the cycle fails with a reason that names the record, and works no item, not even one handed
  over by label
- **AND** the record stays as it was
- **AND** a later cycle that can read the record goes on as usual

#### Scenario: A named item needs no record

- **WHEN** a person names an item with `igor run --claim` while the record can't be read
- **THEN** the item is worked

### Requirement: A failed request for the record leaves it unchanged

The Igor requests the record of deferrals before adding a handoff or a verdict to it. Where that
request fails, the Igor SHALL leave the record as it is, because writing without the earlier deferrals
would erase them. That handoff or verdict then defers nothing, an exception to *An item handed back is
not re-worked until something answers* and *An item triage turns down on an answer stays deferred*.

#### Scenario: A handoff made while the record can't be read

- **WHEN** a run hands its item back, and the request for the record that comes before saving the
  handoff fails
- **THEN** the record keeps every deferral it held, and the new handoff is missing from it

## MODIFIED Requirements

### Requirement: An item handed back is not re-worked until something answers

Where an Igor has handed an item back rather than producing something, that outcome SHALL be
recorded, and the item SHALL NOT be worked again while nothing has answered it. An answer is a
reply from anyone other than the Igor, or an edit to the item itself. The item SHALL NOT be
suppressed where the cause was a fact about the Igor rather than the item, such as a seat whose
token is unset, a command its allowlist refuses, a capacity never observed, or an exhausted budget.

#### Scenario: A handed-back item does not return unanswered

- **WHEN** an item was handed back and nothing has been said on it since, and the item itself
  is unchanged
- **THEN** it is not worked again

#### Scenario: The Igor's own handoff does not make an item fresh

- **WHEN** the only activity since the handoff is the Igor's own message
- **THEN** that alone does not make the item workable again

#### Scenario: A reply lifts the suppression

- **WHEN** anyone other than the Igor comments on a handed-back item
- **THEN** it is worked again

#### Scenario: An edit lifts the suppression

- **WHEN** a handed-back item is retitled, rewritten, relabelled, or its holder changes
- **THEN** it is worked again, whether or not anyone commented

#### Scenario: Running out of budget is not a decision about the item

- **WHEN** an item was handed back because the budget was exhausted
- **THEN** it is not suppressed, because nothing about the item produced that outcome

#### Scenario: A seat that could not be read is no more a decision about the item

- **WHEN** an item was handed back because the worker could not start, its seat's token unset
- **THEN** it is not suppressed, on the same grounds: the Igor's configuration produced that
  outcome, and the next item would meet it identically

#### Scenario: The record is a cache, not a source of truth

- **WHEN** the record doesn't exist, or its content can't be parsed
- **THEN** the item is worked again rather than the cycle failing
