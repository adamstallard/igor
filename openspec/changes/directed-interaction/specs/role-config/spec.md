## ADDED Requirements

### Requirement: Role-config's own keys merge by a stated kind

Of the keys *A role declares its sources, lane, behaviour, permissions, and reviewers* lists,
`allow`, `commands`, `budget_share` and the repositories and surfaces `sources` reach SHALL merge
monotonically; `seat`, `sources` within its base's reach, `reviewers`, `poll_minutes`,
`settle_seconds` and `cooldown_minutes` by override; and `instructions` and `lane` by append, each kind as *Merge semantics differ by field kind*
defines it. Other keys merge as the requirement declaring them says.

#### Scenario: Reviewers are overridden

- **WHEN** the org base sets `reviewers: [alice]` and a role sets `reviewers: [bob]`
- **THEN** the role's effective reviewers are `[bob]`

#### Scenario: A seat is overridden

- **WHEN** the org base sets `seat: alice` and a role sets `seat: bob`
- **THEN** the role's effective seat is `bob`

## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and SHALL have a default, except those `stuck-conditions`,
`seat-budget`, `role-process` and `directed-interaction` fix in code, which the scenario *The
intervals fixed in code are named* lists;
`stuck-conditions` also caps the claim settle interval. An unstated default gets guessed differently
each time, so the defaults include a claim settle interval of 10 seconds and a cooldown of 1 hour
before a stopped item returns to the pool.

These are starting points to tune against observation, not derived values, and SHALL be recorded as
such.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`

#### Scenario: Each configurable interval has a key and a default

- **WHEN** a role and its bases set none of `settle_seconds`, `poll_minutes` and
  `cooldown_minutes`, and the configuration's `conditions` sets neither `cooldown_minutes` nor
  `max_cooldown_minutes`
- **THEN** its claim settle interval, the wait before a claim is verified, is 10 seconds
- **AND** its poll interval is 10 minutes
- **AND** its cooldown, the wait before an item stopped as `work-claiming`'s *Stop is
  unconditional and open to anyone* describes returns to the pool, is 1 hour
- **AND** the cooldown of a condition, `stuck-conditions`' wait before an item tests it, is 15
  minutes, with a ceiling of 6 hours

#### Scenario: The intervals fixed in code are named

- **WHEN** an operator looks for the intervals no configuration sets
- **THEN** they are a condition probe's append deadline, probe settle interval, keepalive interval,
  probe lapse bound, 14-minute bound on the gap between a probe row's stamps, and 2.5-minute
  clock-skew bound, which `stuck-conditions` fixes; the
  seat probe's hourly limit, five-hour back-off and ten-minute post-reset delay, which
  `seat-budget` fixes; the serving record's timings, which `role-process` fixes; and the mentions
  source's 150-second margin, 24-hour release and 30-day look-back, which `directed-interaction`
  fixes
- **AND** the condition cooldown and its ceiling, which `stuck-conditions` also governs, stay
  configurable under `conditions`

#### Scenario: The claim settle interval is capped

- **WHEN** a role sets `settle_seconds` above the largest claim settle interval `stuck-conditions`
  allows, so that a live probe row could lapse
- **THEN** configuration is refused at load

#### Scenario: The seat probe's intervals are not configuration

- **WHEN** a seat declares `probe_interval_minutes: 30`
- **THEN** configuration is refused, naming the key, as an unknown key is

#### Scenario: A role cannot change the mentions source's timing

- **WHEN** a role file sets every interval it can
- **THEN** the mentions source still reads from 150 seconds below its watermark, releases after
  24 hours and looks back 30 days

### Requirement: Merge semantics differ by field kind

Inheritance SHALL merge each role-file key by the kind the requirement declaring the key names,
*Role-config's own keys merge by a stated kind* naming it for role-config's own keys:

- **Monotonic**: a role MAY restrict what it inherits and MUST NOT widen it.
- **Override**: the most specific level wins.
- **Append**: levels accumulate, with lane constraints conjoined.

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

### Requirement: A role declares its sources, lane, behaviour, permissions, and reviewers

A role file SHALL support `extends`, `seat`, `sources`, `lane`, `instructions`, `allow`,
`commands`, `budget_share`, `reviewers`, `poll_minutes`, `settle_seconds` and `cooldown_minutes`, and each key that any capability's requirements
declare for role files. Every key SHALL merge as *Merge semantics differ by field kind* says. Each `sources` entry MUST name a `tracker` and carry
a query in that tracker's own syntax, passed to it unchanged. A role file with a key or entry that
fails validation SHALL be refused at load.

`commands` names the shell commands a worker may run, and nothing else lets a worker run a
command. It is declared only in role files and the bases they extend, never in the repository the
worker is working.

#### Scenario: Well-formed role accepted

- **WHEN** a role declares a tracker source, a lane, standing instructions, an allow list, and
  reviewers
- **THEN** validation passes and the role loads

#### Scenario: Declared commands bound what the worker may run

- **WHEN** a role declares `commands` and an item is executed
- **THEN** the worker may run those commands and nothing else

#### Scenario: A key another capability declares is accepted

- **WHEN** a role file sets `conversation_share: 0.2`, which `directed-interaction` declares
- **THEN** the role loads, with that share merged as `directed-interaction` says

#### Scenario: Source without a tracker rejected

- **WHEN** a `sources` entry omits `tracker`
- **THEN** validation fails, because a query cannot be dispatched without knowing who executes it

