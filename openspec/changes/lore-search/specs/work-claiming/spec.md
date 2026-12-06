## MODIFIED Requirements

### Requirement: A person can direct an Igor through the holder field

Where a person sets the holder field, Linear's delegate or GitHub's `igor:<role>` label, to name
an Igor, the Igor SHALL treat the item as directed to it; on a flagged-held item it is directed
only once the release a writer's label requests completes (`work-triage`). On the next cycle that
finds it, the Igor SHALL post the claim message, naming itself with the stop instruction, and
begin work without the settle interval. A stop, or removal from the holder field, SHALL halt it at
any time.

#### Scenario: Delegated by a person

- **WHEN** a person delegates a Linear issue to an Igor
- **THEN** on its next cycle the Igor posts the claim message and starts work
- **AND** it does not wait the settle interval

#### Scenario: Labelled by a person

- **WHEN** a person adds the label `igor:<role>` to a GitHub issue
- **THEN** on its next cycle the App Igor holding that role posts the claim comment and starts work
- **AND** it does not wait the settle interval

#### Scenario: Directed work can still be stopped

- **WHEN** a person removes the Igor as delegate, removes its `igor:<role>` label, or replies stop,
  after the Igor has started
- **THEN** the Igor halts as it would for any stopped claim
