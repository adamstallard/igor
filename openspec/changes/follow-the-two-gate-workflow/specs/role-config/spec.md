## ADDED Requirements

### Requirement: A role may opt into the two-phase workflow

A role file SHALL accept a `workflow` key whose value is one of a closed set, `one-phase` or
`two-phase`. An unset `workflow` SHALL mean `one-phase`, where each item is worked in one run that
publishes one artifact. A value that is neither of the two SHALL be refused, naming the key
and the accepted values.

#### Scenario: A role opts in

- **WHEN** a role sets `workflow: two-phase`
- **THEN** its items are worked in two phases

#### Scenario: A role without the key behaves as before

- **WHEN** neither a role nor any base it extends sets `workflow`
- **THEN** its items are worked in one run

#### Scenario: A role overrides its base

- **WHEN** the org base sets `workflow: two-phase` and a role sets `workflow: one-phase`
- **THEN** the role's effective workflow is `one-phase`

#### Scenario: An unknown workflow is refused

- **WHEN** a role sets `workflow: spec-first`, a value outside the set
- **THEN** the role is refused, naming `workflow` and the accepted values

### Requirement: A two-phase role allows a pull request or a draft

A role whose effective `workflow` is `two-phase` SHALL NOT load unless its effective `allow`
lists `pr` or `draft-pr`. The refusal SHALL name `allow` and both actions.

#### Scenario: A two-phase role that may open no pull request is refused

- **WHEN** a role sets `workflow: two-phase` and its effective `allow` lists neither `pr` nor
  `draft-pr`
- **THEN** the role is refused, naming `allow`, `pr` and `draft-pr`

## MODIFIED Requirements

### Requirement: A role declares its sources, lane, behaviour, permissions, and reviewers

A role file SHALL support: `extends`, `seat`, `sources`, `lane`, `instructions`, `allow`,
`commands`, `budget_share`, `conversation_share`, `requester_share` (the bound that
`directed-interaction` puts on what answering one requester may spend), `reviewers` and
`workflow`. Each `sources`
entry MUST name a `tracker` and hold that tracker's query, sent to it unchanged. A role whose
`sources` entry fails validation SHALL NOT load.

Only `commands` lets the worker, the process that runs an item, run a shell command.
`commands` is declared in a role file or a base, never in the repository worked on.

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

#### Scenario: A role declaring its workflow loads

- **WHEN** a role declares `workflow: two-phase`
- **THEN** validation passes and the role loads

### Requirement: Merge semantics differ by field kind

Inheritance SHALL merge the fields below in three ways, by kind:

- **Monotonic** for permissions (`allow`, `commands`, `budget_share`, `conversation_share`, `requester_share`,
  and the repositories and surfaces a role reaches): a role MAY restrict what it inherits and
  MUST NOT widen it.
- **Override** for settings (`seat`, `workflow`, the poll, settle and cooldown intervals):
  the nearest level that sets one wins.
- **Append** for `instructions` and `lane`: levels accumulate, with lane constraints conjoined.

#### Scenario: Role narrows a permission

- **WHEN** the org base allows `[draft-pr, comment]` and a role allows `[comment]`
- **THEN** the role's effective allow list is `[comment]`

#### Scenario: Opening an issue is granted like any action

- **WHEN** the org base's `allow` is `[comment, issue]` and a role's is `[comment]`
- **THEN** the role may not open an issue; nothing treats `issue` differently from an action
  such as `draft-pr`, which a role that lists its own `allow` holds only by listing it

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
