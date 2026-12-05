## MODIFIED Requirements

### Requirement: An Igor claims before it starts

Every pickup SHALL take a claim on the tracker before any work begins. An Igor MUST NOT produce
an artifact for an item it has not claimed, except the reply of a run that only answers a mention.
`directed-interaction` lets such a run go unclaimed, and it is not a pickup. This rule MUST NOT be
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
