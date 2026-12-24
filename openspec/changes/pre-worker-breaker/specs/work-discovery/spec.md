## ADDED Requirements

### Requirement: A cycle ended early holds the watermark below items it left

Where *Two runs in a row that the surface failed stop a cycle* or *Two identical failures before the
worker on different items end the cycle* ends a cycle, the watermark SHALL NOT pass an item the
cycle decided to work and never reached. It SHALL stay earlier than that item's last update, as it does for
an item left because the budget ran out (*Watermarks reduce reconsideration without governing it*).

#### Scenario: An item a cycle never reached after two identical failures is seen again

- **WHEN** a cycle decides to work three items, and the first two fail before the worker with the
  same failure, so *Two identical failures before the worker on different items end the cycle*
  ends it
- **THEN** the next cycle reconsiders the third

#### Scenario: An item a cycle never reached after an outage is seen again

- **WHEN** a cycle decides to work three items, and the first two each end because the tracker or
  code host did not answer, so *Two runs in a row that the surface failed stop a cycle* ends it
- **THEN** the next cycle reconsiders the third

### Requirement: A claim refused with a cure key holds the watermark

As an exception to *Watermarks reduce reconsideration without governing it*, under which the
watermark passes an item whose claim the tracker refused, the watermark SHALL NOT pass an item whose
claim was refused in a run that recorded a cure key. Discovery offers only items updated after the
watermark, and curing a fault in the Igor's own setup updates no item.

#### Scenario: A claim refused for a missing App permission is seen again

- **WHEN** a cycle decides to work an item, and its claim is refused with a 403 for a permission
  the App lacks, whose run records a cure key
- **THEN** the watermark does not pass the item, and a later cycle reconsiders it
