## ADDED Requirements

### Requirement: Which failures before the worker suppress their item

*An item handed back is not re-worked until something answers* suppresses no item for a fact about
the Igor. A failure before the worker, as `work-claiming` defines one, SHALL count as such a fact
where its run recorded a cure key, and nowhere else. A set-down, which `work-claiming` also defines,
SHALL suppress its item for the role that made it, even where the failure came from the Igor's own
machine, such as a full disk.

#### Scenario: A failure that records a cure key suppresses nothing

- **WHEN** an item was handed back after a failure whose run recorded a cure key
- **THEN** it is not suppressed, and it is worked again once the condition clears

#### Scenario: A set-down for a full disk suppresses its item

- **WHEN** an item is alone in a role's cycle on three runs in a row, each fails to clone onto a full disk,
  and the third sets the item down
- **THEN** the role does not work the item again until something lifts the set-down

### Requirement: Each role has its own deferral of an item

A deferral SHALL belong to one item and one role, the role whose Igor handed the item back. The Igor
SHALL keep it in `deferred.json` under the item's redacted id, as `task-execution`'s *A deferral is
looked up by its item's redacted id* says, and under that role. One role's deferral SHALL NOT replace
another's, and SHALL NOT keep another role from working the item.

#### Scenario: Two roles defer one item

- **WHEN** one role has set an item down, and another role then sets the same item down
- **THEN** `deferred.json` holds both deferrals, and an answer that lifts one leaves the other to
  its own rules

#### Scenario: One role's deferral does not hold another role

- **WHEN** one role handed an item back and nothing has answered it, and another role's
  configuration lets that role pick the item up
- **THEN** the other role may work the item
