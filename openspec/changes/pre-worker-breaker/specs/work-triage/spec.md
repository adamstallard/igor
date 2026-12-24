## ADDED Requirements

### Requirement: Which failures before the worker suppress their item

*An item handed back is not re-worked until something answers* suppresses no item for a fact about
the Igor. Where an item is handed back after a failure before the worker, as `work-claiming` defines one,
the cause SHALL count as such a fact only where the run recorded a cure key. A set-down SHALL suppress its item, even where the failure came
from the Igor's own machine, such as a full disk.

#### Scenario: A failure that records a cure key suppresses nothing

- **WHEN** an item was handed back after a failure whose run recorded a cure key
- **THEN** it is not suppressed, and it is worked again once the condition clears

#### Scenario: A set-down for a full disk suppresses its item

- **WHEN** an item is alone in its cycle on three runs in a row, each fails to clone onto a full disk,
  and the third sets the item down
- **THEN** the item is not worked again until something lifts the set-down
