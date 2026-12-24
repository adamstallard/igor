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
