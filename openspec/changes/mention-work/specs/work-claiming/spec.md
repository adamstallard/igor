## MODIFIED Requirements

### Requirement: An Igor claims before it starts

Every pickup SHALL take a claim on the tracker before any work begins. An Igor MUST NOT produce an
artifact for an item it has not claimed, save that a reply to a mention, and an issue a filing run
opens for one, need no claim, as `directed-interaction` allows, since neither comes from a pickup.
This rule MUST NOT be configurable.

#### Scenario: Claim precedes work

- **WHEN** triage returns proceed for an item
- **THEN** a claim is taken before the worker is invoked

#### Scenario: Unclaimed work refused

- **WHEN** a claim cannot be taken for any reason
- **THEN** no work is performed on that item

#### Scenario: Rule not overridable

- **WHEN** configuration attempts to disable claiming
- **THEN** validation fails, because claiming is the coordination mechanism the system exists to provide

#### Scenario: An answer is posted unclaimed

- **WHEN** someone with write access mentions the Igor on an item another party holds
- **THEN** the Igor posts its answer without claiming the item

#### Scenario: An issue filed for a mention is opened unclaimed

- **WHEN** someone with write access, on an open issue nobody holds, asks the Igor to file another
  issue
- **THEN** the Igor opens the new issue without claiming either issue
