## REMOVED Requirements

### Requirement: Limits Igor records but the loop does not enforce are still shown

**Reason**: The live `/usage` read was the only source that named a limit on one model, and this
change removes it. Rows already in the log from that read
carry a source that Igor, since #143, does not know, so it skips them. No such limit is left to show.

**Migration**: None. `igor budget` shows each seat's session and week limits.

### Requirement: An observation records how full a window was, and when it resets

**Reason**: It has a rule and a scenario for an observation of a limit on one model, and nothing makes such an
observation any more. The rest stands unchanged in *An observation records a window's fullness and its reset*.

**Migration**: None.

## ADDED Requirements

### Requirement: An observation records a window's fullness and its reset

A capacity observation SHALL record the seat, the window, the fraction consumed, the instant it was
taken, the instant the window resets, and its source: a `rate_limit_event` (`stream`), or a provider
limit error that no `stream` row records (`limit`). The reset SHALL be recorded as an absolute time, so that it can be compared with the present.

#### Scenario: One record shape for every source

- **WHEN** a reading of seat `adam`'s week is recorded from a run's stream
- **THEN** it is a row such as
  `{"at":…,"seat":"adam","window":"week","percentUsed":86,"resetsAt":…,"source":"stream"}`, the
  shape a `limit` row also has

#### Scenario: A limit error becomes an observation at 100%

- **WHEN** the provider refuses a run because a window is exhausted, and the run's stream
  reported no refusal, and its envelope gives a reset two hours away
- **THEN** an observation is recorded at 100% for that window, with that reset and source `limit`

#### Scenario: A reading becomes an observation

- **WHEN** a run's output stream carries a `rate_limit_event` reporting a window's fullness and
  reset
- **THEN** an observation is recorded with that fullness, that reset, and source `stream`

#### Scenario: A reset that cannot be resolved is not invented

- **WHEN** an observation's reset time cannot be resolved to a comparable instant
- **THEN** the observation is still recorded
- **AND** it yields no capacity figure and places no window boundary
- **AND** it stops bearing on the present one window length after it was taken
