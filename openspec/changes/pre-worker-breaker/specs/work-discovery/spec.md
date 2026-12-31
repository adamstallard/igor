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

### Requirement: A waiting item's refused claim holds no watermark

As an exception to *A claim refused with a cure key holds the watermark*, a waiting item SHALL NOT hold the
watermark back when its claim is refused in a run that recorded a cure key. Each cycle looks at the
item wherever the watermark is (`work-triage`'s *Every cycle looks at each waiting item*). A
*waiting item* is one whose pull request by the Igor was closed without merging, as `work-triage`'s
*The Igor finds its waiting items on the tracker* defines it in full.

#### Scenario: The search for waiting items brings a refused one back

- **WHEN** the Igor's pull request for an item was closed without merging, someone with write access
  has replied since, and the claim of the item is refused with a 403 for a permission the App lacks,
  whose run records a cure key
- **THEN** the watermark moves past the item
- **AND** the first cycle after the permission is granted considers the item, though nothing has
  updated it since the refusal

### Requirement: A carried candidate holds no watermark back

As an exception to *A cycle ended early holds the watermark below items it left* and *A claim refused
with a cure key holds the watermark*, neither SHALL hold the watermark below a *carried candidate*, an
item that a cycle keeps by its id because a triage call about it failed (*A failed candidate is
carried by its id*). Neither SHALL stop the item being carried, so a later cycle offers it again.

#### Scenario: A carried candidate's claim is refused with a cure key

- **WHEN** triage chooses a carried candidate that the watermark has passed, and its claim is refused
  with a 403 for a permission the App lacks, whose run records a cure key
- **THEN** the watermark does not move back below the item, and the role's next cycle that calls triage
  offers it again

#### Scenario: A carried candidate is chosen and never reached

- **WHEN** triage chooses a carried candidate that the watermark has passed, and a two-in-a-row rule
  ends the cycle before the role claims it
- **THEN** the watermark does not move back below the item, and the next cycle offers it to triage again

### Requirement: An item offered past the watermark never moves it back

As an exception to *A cycle ended early holds the watermark below items it left*, *A claim refused
with a cure key holds the watermark* and *Watermarks reduce reconsideration without governing it*,
the watermark SHALL NOT move back for an item it has already passed that a cycle considers because
`work-claiming`'s *A lifted set-down brings its item back to discovery* has it do so. That
requirement brings the item to the next cycle too, wherever the watermark is.

#### Scenario: An item whose set-down lifted is chosen and never reached

- **WHEN** a cycle considers an item that the watermark passed while the item was set down, triage
  chooses it, and a two-in-a-row rule ends the cycle before the role claims it
- **THEN** the watermark does not move back below the item, and the next cycle considers the item
