## ADDED Requirements

### Requirement: An item triage turns down on an answer stays deferred

Where something answered an item's deferral and a role's triage call then turns the item down, the
item SHALL stay deferred for that role, and turning it down SHALL post nothing. This is an exception
to *An item handed back is not re-worked until something answers*, whose scenario *A reply lifts the
suppression* has it worked again. What ends that deferral is in *Only a new answer reopens a
declined item* and *A role's own claim ends its deferral*.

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

### Requirement: A role's own claim ends its deferral

The claim message a role posts as it starts new work on an item SHALL end the item's deferral for
that role, whether a handoff or a verdict of its triage made it. This is an exception to *An item
handed back is not re-worked until something answers*. A claim SHALL end nothing where somebody then
stops its run, or where its run only updates the Igor's open pull request. For every other role the
deferral SHALL stand, because one role's claim message answers nothing for another.

#### Scenario: A later handoff still holds the item

- **WHEN** a person hands a handed-back item over, and the run that follows hands it back again
- **THEN** the item is deferred by that new handoff until something answers it

#### Scenario: A hand-over nobody answered first

- **WHEN** a person hands over a handed-back item that nothing has answered, its run opens a pull
  request, and that pull request later conflicts with its base
- **THEN** the earlier handoff doesn't keep the Igor from updating that pull request

#### Scenario: Another role's claim leaves the no standing

- **WHEN** the backend role's triage turned an item down on a "no", and a person then hands the item
  to the frontend role, which claims it
- **THEN** that claim does not send the item to the backend role's triage

#### Scenario: A stopped run's claim ends nothing

- **WHEN** a person hands over a handed-back item that nothing has answered, and takes the Igor's
  label off again while the run is at work
- **THEN** the item stays deferred

#### Scenario: An edit after a claim and an unanswered handoff

- **WHEN** a role claims a handed-back item that nothing has answered, that run ends with neither a
  pull request nor a new handoff, triage then turns the item down, and a person edits the item
- **THEN** the item goes to triage again. Nothing had answered when triage turned it down, so that
  verdict deferred nothing

#### Scenario: A claim made while triage judges

- **WHEN** a cycle has read an item's "no", a person's `igor run --claim` then claims the item, and
  the cycle's triage turns the item down
- **THEN** that verdict doesn't keep the Igor from updating the pull request that the run opens

### Requirement: An Igor's label is no edit that answers a handoff

Putting an `igor:` label on a handed-back item, or taking one off, SHALL NOT count as an edit that
answers the handoff, because an Igor does both itself as it claims an item and gives it back. This is
an exception to *An edit lifts the suppression*. A person who adds the Igor's label still hands the
item over.

#### Scenario: A label the run could not take off

- **WHEN** a run hands an item back and can't take the Igor's label off, and the label comes off later
- **THEN** the item stays deferred, both while the label is on and after

### Requirement: A verdict given during the role's own run defers nothing

While a role's run is at work on an item, a verdict of that role's triage on the item SHALL NOT defer
it. A claim ends a deferral only where it came after what triage had read, and here triage may have
read the claim message of the run.

#### Scenario: A cycle judges an item that a run is working on

- **WHEN** triage turned an item down on a "no", a person's `igor run --claim` is now at work on the
  item, and a cycle of another process of the role reads the item and turns it down again
- **THEN** that verdict doesn't keep the Igor from updating the pull request that the run opens

### Requirement: A hand-over lets a deferred item's pull request be updated

Where a person hands a deferred item over, as by adding the Igor's label, the earlier handoff or
verdict SHALL NOT keep the Igor from updating its open pull request for the item. The update posts
no claim for new work, so *A role's own claim ends its deferral* doesn't cover it.

#### Scenario: A label after a no gets the pull request updated

- **WHEN** triage turned an item down on a "no", the Igor's own open pull request for the item
  conflicts with its base, and a person then adds the Igor's label
- **THEN** the Igor updates the pull request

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
