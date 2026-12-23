## MODIFIED Requirements

### Requirement: A claim is verified after a settle interval

After claiming, an Igor SHALL wait a configurable claim settle interval, re-read the item, and
stand down if another party holds it. Standing down MUST remove whatever still names the Igor as
holder, and MUST NOT remove anything naming another party. On a single-valued holder field the
losing Igor posts a short reply saying it gives up its claim on the item, and changes nothing else.
For an item a person handed to it, an Igor SHALL begin work without waiting the claim settle
interval.

#### Scenario: Claim confirmed

- **WHEN** a re-read after the claim settle interval shows the Igor still holding the claim
- **THEN** work proceeds

#### Scenario: Claim lost to an earlier writer

- **WHEN** a re-read shows another party holds the item
- **THEN** the Igor stands down and performs no work
- **AND** the Igor records the loss

#### Scenario: Losing Igor leaves a single-valued field alone

- **WHEN** an Igor loses a claim on a single-valued holder field
- **THEN** it does not clear or change the field
- **AND** it posts a reply saying it is handing the item back

#### Scenario: Losing Igor removes itself from a list

- **WHEN** an Igor loses a claim on a holder field that holds a list
- **THEN** it removes its own entry and leaves every other holder in place

#### Scenario: Settle interval configurable

- **WHEN** an operator tunes the claim settle interval
- **THEN** the new value governs subsequent verification
