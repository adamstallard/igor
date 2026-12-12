## MODIFIED Requirements

### Requirement: An Igor claims before it starts

Every pickup SHALL take a claim on the tracker before any work begins. An Igor MUST NOT produce
an artifact for an item it has not claimed, save that a reply to a mention, and an issue filed at
a mention's request where the role claims on another tracker, need no claim, as
`directed-interaction` allows, since neither comes from a pickup. This rule MUST NOT be
configurable.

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

#### Scenario: An issue filed on another tracker takes no claim

- **WHEN** the role claims on Linear and someone with write access asks the Igor, on a GitHub
  issue, to file an issue
- **THEN** the Igor files it on Linear and claims neither the GitHub issue nor the new one
