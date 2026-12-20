## ADDED Requirements

### Requirement: A role file accepts each key a capability declares

The keys a role file may set, which *A role file refuses a key nobody reads* calls the set it
declares, SHALL include each key any capability's requirement declares for role files. Inheritance
SHALL merge such a key by the kind its declaring requirement names, one of those *Merge semantics
differ by field kind* defines.

#### Scenario: A key another capability declares is accepted

- **WHEN** a role file sets `conversation_share: 0.2`, which `directed-interaction` declares
- **THEN** the role loads, with that share merged as `directed-interaction` says

## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and have a default, save those `stuck-conditions`,
`seat-budget`, `role-process` and `directed-interaction` fix in code, listed in *The intervals fixed
in code are named*; `stuck-conditions` also caps the claim settle interval. The
defaults include a claim settle interval of 10 seconds and a 1-hour cooldown before a stopped
item returns to the pool. They are starting points to tune against observation, not derived
values, SHALL be documented as such.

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
