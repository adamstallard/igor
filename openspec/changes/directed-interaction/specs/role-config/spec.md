## ADDED Requirements

### Requirement: The mentions source's timing is fixed in code

The mentions source's 150-second margin, its 24-hour release of a mention it cannot read and its
30-day look-back without a watermark SHALL be values fixed in code, an exception to *Timing values
are configurable with stated defaults*, because a role that shortened any of them could miss or
drop mentions it should answer.

#### Scenario: A role cannot change the mentions source's timing

- **WHEN** a role file sets every interval it can
- **THEN** the mentions source still reads from 150 seconds below its watermark, releases after
  24 hours and looks back 30 days

## MODIFIED Requirements

### Requirement: Merge semantics differ by field kind

Inheritance SHALL apply three merge semantics, selected per field:

- **Monotonic** for permission-shaped fields (`allow`, `commands`, `budget_share`,
  `conversation_share`, `requester_share`, repositories and surfaces in reach): a role MAY restrict what it inherits and MUST NOT widen it.
- **Override** for settings (`seat`, poll interval, claim settle interval, cooldown): the most specific
  level wins.
- **Append** for `instructions` and `lane`: levels accumulate, with lane constraints conjoined.

#### Scenario: Role narrows a permission

- **WHEN** the org base allows `[draft-pr, comment]` and a role allows `[comment]`
- **THEN** the role's effective allow list is `[comment]`

#### Scenario: Role attempting to widen a permission is rejected

- **WHEN** the org base allows `[comment]` and a role allows `[draft-pr, comment]`
- **THEN** validation fails, because widening an inherited permission is self-escalation

#### Scenario: Role attempting to widen its commands is rejected

- **WHEN** the org base permits the command `npm test` and a role also declares `npm install`
- **THEN** validation fails, for the reason widening `allow` fails: a role that can grant
  itself a command can grant itself every command

#### Scenario: Setting overridden

- **WHEN** the org base sets `poll_minutes: 10` and a role sets `poll_minutes: 2`
- **THEN** the role's effective poll interval is 2 minutes

#### Scenario: Instructions accumulate

- **WHEN** both the org base and a role declare `instructions`
- **THEN** both texts apply to the worker

#### Scenario: Org lane exclusion is inescapable

- **WHEN** the org base excludes label `Human` and a role declares its own lane
- **THEN** the effective lane still excludes `Human`
- **AND** no role-level declaration can remove it, because lane constraints are conjoined

#### Scenario: A requester share cannot exceed what is inherited

- **WHEN** the org base sets `requester_share: 0.25` and a role sets `requester_share: 0.5`
- **THEN** validation fails, as for any widened permission

#### Scenario: A conversation share cannot exceed what is inherited

- **WHEN** the org base sets `conversation_share: 0.1` and a role sets `conversation_share: 0.3`
- **THEN** validation fails, as for any widened permission

### Requirement: A role declares its sources, lane, behaviour, permissions, and reviewers

A role file SHALL support: `extends`, `seat`, `sources`, `lane`, `instructions`, `allow`,
`commands`, `budget_share`, `conversation_share`, `requester_share` and `reviewers`. Each `sources`
entry MUST name a `tracker` and carry its tracker's query verbatim. A `sources` entry failing
validation SHALL be rejected. `commands` names the shell commands a worker may run, the only thing
that lets it run any. It is declared only in role files and their bases, never in the repository
the worker works in.

#### Scenario: Well-formed role accepted

- **WHEN** a role declares a tracker source, a lane, standing instructions, an allow list, and
  reviewers
- **THEN** validation passes and the role loads

#### Scenario: Declared commands bound what the worker may run

- **WHEN** a role declares `commands` and an item is executed
- **THEN** the worker may run those commands and nothing else

#### Scenario: Source without a tracker rejected

- **WHEN** a `sources` entry omits `tracker`
- **THEN** validation fails, because a query cannot be dispatched without knowing who executes it

#### Scenario: A role may declare a requester share

- **WHEN** a role declares `requester_share: 0.25` and inherits none
- **THEN** the role loads, with that share

#### Scenario: A role may declare a conversation share

- **WHEN** a role declares `conversation_share: 0.2` and inherits none
- **THEN** the role loads, with that share
