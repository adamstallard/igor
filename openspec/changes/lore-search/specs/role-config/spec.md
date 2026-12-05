## MODIFIED Requirements

### Requirement: A role declares its sources, lane, behaviour, permissions, and reviewers

A role file SHALL support: `extends`, `seat`, `sources`, `lane`, `instructions`, `allow`,
`commands`, `budget_share`, `conversation_share`, `reviewers` and `workflow`. Each `sources`
entry MUST name a `tracker` and carry that tracker's query unchanged. A role whose `sources` entry
fails validation SHALL NOT load.

Only `commands`, declared in a role file or a base and never in the repository worked on, lets a
worker run a shell command, besides `igor lore-search` (`lore-firing`).

#### Scenario: Well-formed role accepted

- **WHEN** a role declares a tracker source, a lane, standing instructions, an allow list, and
  reviewers
- **THEN** validation passes and the role loads

#### Scenario: Declared commands bound what the worker may run

- **WHEN** a role declares `commands` and an item is executed
- **THEN** the worker may run those commands, `igor lore-search`, and nothing else

#### Scenario: Source without a tracker rejected

- **WHEN** a `sources` entry omits `tracker`
- **THEN** validation fails, because a query cannot be dispatched without knowing who executes it

#### Scenario: A role may declare a conversation share

- **WHEN** a role declares `conversation_share: 0.2` and inherits none
- **THEN** the role loads, with that share

#### Scenario: A role declaring its workflow loads

- **WHEN** a role declares `workflow: two-phase`
- **THEN** validation passes and the role loads

#### Scenario: The search command needs no role listing

- **WHEN** a role's `commands` do not list `igor lore-search`
- **THEN** its worker can still run it

### Requirement: Merge semantics differ by field kind

Inheritance SHALL merge fields three ways, by kind:

- **Monotonic** for permissions (`allow`, `commands`, `budget_share`, `conversation_share`,
  and the repositories and surfaces reached): a role MAY narrow, never widen, what it inherits,
  but `igor lore-search` is always allowed.
- **Override** for settings (`seat`, `workflow`, the poll, settle and cooldown intervals): the
  nearest level setting one wins.
- **Append** for `instructions` and `lane`: levels accumulate, lane constraints conjoined.

#### Scenario: Role narrows a permission

- **WHEN** the org base allows `[draft-pr, comment]` and a role allows `[comment]`
- **THEN** the role's effective allow list is `[comment]`

#### Scenario: Opening an issue is granted like any action

- **WHEN** the org base's `allow` is `[comment, issue]` and a role's is `[comment]`
- **THEN** the role may not open an issue; `issue` is granted as `draft-pr` is: a role
  that lists its own `allow` holds an action only by listing it

#### Scenario: Role attempting to widen a permission is rejected

- **WHEN** the org base allows `[comment]` and a role allows `[draft-pr, comment]`
- **THEN** validation fails, because widening an inherited permission is self-escalation

#### Scenario: Role attempting to widen its commands is rejected

- **WHEN** the org base permits the command `npm test` and a role also declares `npm install`
- **THEN** validation fails, for the reason widening `allow` fails: a role that can grant
  itself a command can grant itself every command

#### Scenario: Listing the search command is no widening

- **WHEN** the org base permits the command `npm test` and a role declares `npm test` and
  `igor lore-search`
- **THEN** validation passes, and the role's worker may run both

#### Scenario: A role cannot restrict the search command away

- **WHEN** a role restricts the `commands` it inherits to a list without `igor lore-search`
- **THEN** its worker can still run `igor lore-search`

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
