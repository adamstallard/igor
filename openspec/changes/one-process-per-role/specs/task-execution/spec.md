## ADDED Requirements

### Requirement: A graceful wind-down leaves every running worker running

Where `igor serve` winds down gracefully, as on SIGINT or SIGTERM, it SHALL leave every running
worker running until its run ends, as *Igor forwards the termination it is sent* has it leave the
worker in hand, unless `role-process`'s *A process asked to stop exits when it cannot write*
applies. Where the process exits before those runs end, as when it fails, the workers still
running SHALL be killed as *Igor forwards the termination it is sent* says.

#### Scenario: Winding down leaves every item in hand running

- **WHEN** `igor serve` is sent SIGTERM while three workers run
- **THEN** each worker keeps running, and each item is completed or handed off as it would be
- **AND** the process exits after the last of the three runs ends

#### Scenario: A process that fails kills its running workers

- **WHEN** `igor serve` ends on an uncaught error while two workers run
- **THEN** it kills both workers, and every process they started, before it exits

## MODIFIED Requirements

### Requirement: The abandoned-tree threshold derives from the worker's longest possible life

The sweep that reclaims trees left by a dead process covers every working tree that a starting
`igor serve` does not remove at once (`role-process`). For those trees, it SHALL use a threshold
above the longest a tree can be in use: the absolute ceiling plus the provisioning and publication
either side of the worker. The margin SHALL be additive, because the clone before a worker and the
push after it do not take longer when the worker does.

#### Scenario: A tree in use by the longest possible worker is not swept

- **WHEN** a worker has run to the absolute ceiling and its tree is still held
- **THEN** the sweep does not remove that tree

#### Scenario: The threshold follows the ceiling

- **WHEN** the absolute ceiling changes
- **THEN** the sweep threshold changes with it
