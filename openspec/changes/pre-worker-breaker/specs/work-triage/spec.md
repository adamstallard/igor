## ADDED Requirements

### Requirement: Which failures before the worker suppress their item

*An item handed back is not re-worked until something answers* suppresses no item for a fact about
the Igor. Where a run hands its item back after a failure before the worker, as `work-claiming` defines
one, the failure SHALL count as such a fact only if the run recorded a cure key. A set-down, which `work-claiming` also defines,
SHALL suppress its item for the role that made it, even where the failure came from the Igor's own
machine, such as a full disk.

#### Scenario: A failure that records a cure key suppresses nothing

- **WHEN** an item was handed back after a failure whose run recorded a cure key
- **THEN** it is not suppressed, and it is worked again once the condition clears

#### Scenario: A set-down for a full disk suppresses its item

- **WHEN** an item is alone in a role's cycle on three runs in a row, each fails to clone onto a full disk,
  and the third sets the item down
- **THEN** the role does not work the item again until something lifts the set-down

### Requirement: Each role has its own set-down of an item

A set-down SHALL keep only the role that made it from working its item. It SHALL replace no other
deferral of the item, and no other kind of deferral SHALL replace it. This is an exception to *An item
triage turns down on an answer stays deferred*, whose last sentence says that a handoff by any role
makes a new deferral, which holds for every role.

#### Scenario: One role's set-down does not hold another role

- **WHEN** one role set an item down and nothing has lifted the set-down, and another role's
  configuration lets that role pick the item up
- **THEN** the other role may work the item

#### Scenario: Another role's handoff leaves a set-down in place

- **WHEN** one role set an item down, and another role's run on the item then produces nothing
  and ends in a handoff that defers the item and is no set-down
- **THEN** the handoff keeps both roles from working the item until something answers it, and the
  first role's set-down still stands beside it

### Requirement: An item's record keeps each role's set-down

The Igor SHALL keep each role's set-down of an item in `deferred.json`, in the item's record, which
is looked up as `task-execution`'s *A deferral is looked up by its item's redacted id* says.

#### Scenario: Two roles set one item down

- **WHEN** one role has set an item down, and another role then sets the same item down
- **THEN** `deferred.json` holds both set-downs, and each stands until something that lifts it happens

### Requirement: Prompts mark the latest handoff or set-down

An item's record can hold a handoff and each role's set-down. As an exception to `item-comments`' *A
handoff and its answers are marked*, by which a record holds at most one handoff, the recorded
handoff that prompts mark SHALL be the latest of these.

#### Scenario: Another role's set-down is marked as the handoff

- **WHEN** one role handed an item back, someone who can answer replied, another role then set the item
  down, and the first role works the item
- **THEN** the first role's prompt marks the set-down's comment as the handoff, and not the earlier handoff, which
  the reply has already answered: the set-down is the latest of the two in the item's record
