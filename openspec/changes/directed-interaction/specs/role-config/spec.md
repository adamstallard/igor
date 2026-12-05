## MODIFIED Requirements

### Requirement: A role's `allow` names only actions from a closed vocabulary

A role's `allow` SHALL list only actions from a closed set: `comment`, `review-comment`, `draft-pr`,
`pr`, `label`, `issue`. A role that lists any other word SHALL be refused at load, naming the valid
actions. An Igor needs `issue` to file an issue a person asks for in a mention
(`directed-interaction`), not to open one for a request made in chat (`work-claiming`). An org base is advised, not required, to
ship with `[draft-pr, comment]`, whose actions are all reversible.

#### Scenario: An action outside the vocabulary is refused

- **WHEN** a role's `allow` lists `unassign`
- **THEN** the role is refused at load, naming the valid actions

#### Scenario: Opening an issue is an action a role may list

- **WHEN** a role's `allow` lists `issue`
- **THEN** the role loads

#### Scenario: A chat request opens its issue without `issue`

- **WHEN** a person in chat asks an Igor for work that has no issue, and the role's `allow` does
  not list `issue`
- **THEN** the Igor still opens the issue on the tracker where it takes claims, as `work-claiming`
  says

### Requirement: Merge semantics differ by field kind

Inheritance SHALL apply three merge semantics, selected per field:

- **Monotonic** for permission-shaped fields (`allow`, `commands`, `budget_share`,
  `conversation_share` (the share of the role's budget answering may spend), repositories and
  surfaces in reach): a role MAY restrict what it inherits and MUST NOT widen it.
- **Override** for settings (`seat`, poll interval, settle interval, cooldown): the most specific
  level wins.
- **Append** for `instructions` and `lane`: levels accumulate.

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

#### Scenario: A conversation share cannot exceed what is inherited

- **WHEN** the org base sets `conversation_share: 0.1` and a role sets `conversation_share: 0.3`
- **THEN** validation fails, as for any widened permission

### Requirement: A role declares its sources, lane, behaviour, permissions, and reviewers

A role file SHALL support: `extends`, `seat`, `sources`, `lane`, `instructions`, `allow`,
`commands`, `budget_share`, `conversation_share` (what answering mentions may spend), and
`reviewers`. Each `sources` entry MUST name a `tracker` and carry its tracker's query verbatim.
Entries failing validation SHALL be rejected.

Only `commands` lets the worker, the process an Igor runs an item in, run a shell command. It is
declared only in role files and their bases, never in the repository worked on.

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

#### Scenario: A role may declare a conversation share

- **WHEN** a role declares `conversation_share: 0.2` and inherits none
- **THEN** the role loads, with that share
