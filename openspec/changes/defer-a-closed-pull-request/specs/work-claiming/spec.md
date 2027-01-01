## ADDED Requirements

### Requirement: A hand-over from before a close does not restart a closed pull request's item

Where the Igor's own pull request for an item was closed without being merged, a hand-over of the
item SHALL start work only where it was made after the close. This holds whatever any other
requirement, or a message the Igor has posted, says about when a hand-over starts work. It stops
holding once `work-triage`'s *A merged pull request ends earlier deferrals* has ended the deferral
that the close made.

#### Scenario: A label that waited for the Igor's pull request does not restart the item

- **WHEN** a person added the Igor's `igor:<role>` label while the Igor's own pull request was
  open, and that pull request was then closed without merging
- **THEN** the Igor does not start work, though the holder-field and waited-for-work
  requirements alone would have it start, and asks its question on the item instead

#### Scenario: A hand-over after the close leaves no question to ask

- **WHEN** the Igor's own pull request was closed without merging, and a person removes the Igor's
  label and adds it again before the Igor has asked its question
- **THEN** the Igor works the item and does not ask its question

#### Scenario: Adding the label anew answers the question

- **WHEN** after the question, a person, with or without write access, removes the Igor's label
  and adds it again
- **THEN** the Igor works the item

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

- **WHEN** a person adds the Igor's label to an issue while a pull request that the Igor opened for that
  issue is still open
- **THEN** the Igor's one comment names that pull request, and says that the Igor takes the issue
  up once it is merged, if the issue is still open then
- **AND** the comment says that if the pull request is closed without merging, the Igor asks what
  the close meant instead

### Requirement: A bot's hand-over lifts no stop

Where the item's comments show a stop, a bot's hand-over, such as adding the Igor's label, SHALL
start no work, and no update of the Igor's open pull request for the item, until the cooldown runs
out or a go-ahead comment lifts the stop. The Igor's comment that somebody removed its label during
a run shows a stop too. Only a person's hand-over is a go-ahead. Without a stop, `work-triage`'s *A
bot's hand-over answers no deferral* says when a bot's hand-over starts work.

#### Scenario: A bot's label after a stop waits out the cooldown

- **WHEN** a person's comment stopped an Igor on an item that nothing defers, and a bot then adds the
  Igor's `igor:<role>` label
- **THEN** no work starts on the item while the cooldown runs, unless a later comment, whoever wrote
  it, says to go ahead
- **AND** once the cooldown has run out, the Igor starts work without triage

#### Scenario: A bot's label after a stop starts no update of the pull request

- **WHEN** a person's comment stopped an Igor whose own open pull request for the item conflicts with
  its base, and a bot then adds the Igor's `igor:<role>` label
- **THEN** the Igor does not update that pull request while the cooldown runs

## MODIFIED Requirements

### Requirement: On GitHub, a label removed by anyone but the Igor is a stop

On GitHub, when an Igor finds its `igor:<role>` label gone, it SHALL read the latest `unlabeled`
event for that label from the issue's events. If that event's actor is the Igor's own bot account,
the removal was the Igor's own release. If the actor is anyone else, the removal is a stop by that
person: the Igor SHALL halt, and its stop receipt SHALL name them. A removal while no run of that
Igor is at work is no stop: it SHALL NOT delay the work when a person or a bot adds the label later.

#### Scenario: A person removing the label is a stop that names them

- **WHEN** an Igor working a GitHub issue finds its `igor:<role>` label gone, and the latest
  `unlabeled` event for that label was made by anyone other than the Igor's own bot account
- **THEN** the Igor halts as for any stop
- **AND** its stop receipt names whoever removed the label

#### Scenario: The Igor's own removal is its release

- **WHEN** an Igor finds its `igor:<role>` label gone, and the latest `unlabeled` event for that
  label was made by the Igor's own bot account
- **THEN** the removal is the Igor's own release, and it posts no stop receipt

#### Scenario: A label taken off while nothing runs holds back no later label

- **WHEN** a person takes an Igor's `igor:<role>` label off an issue that nothing defers, on which
  no run of that Igor is at work and no comment says stop, and a person or a bot then adds the label
  again
- **THEN** the Igor starts work without waiting out a cooldown
