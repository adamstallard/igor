## MODIFIED Requirements

### Requirement: Limits Igor records but the loop does not enforce are still shown

Where a recorded observation holds a limit that the loop does not act on, such as a limit on a seat's
use of one model beside the limits on all its use, budget reporting SHALL show that figure. This
covers no limit that an event reports only under `usageScopes`. Igor does not read those: the one
limit seen there is for a model Igor does not run.

#### Scenario: Per-model limit surfaced

- **WHEN** a recorded observation holds a limit scoped to one model
- **THEN** budget reporting includes it

#### Scenario: A limit under usageScopes is not shown

- **WHEN** a run's event lists a limit under `usageScopes` and nowhere else
- **THEN** budget reporting does not include it

### Requirement: An observation records how full a window was, and when it resets

A capacity observation SHALL record the seat, the window, the fraction consumed, the instant it was
taken, the instant the window resets, and its source: a `rate_limit_event` (`stream`), or a provider
limit error that no `stream` row records (`limit`). The reset SHALL be
recorded as an instant comparable with the present. A recorded observation that names a model SHALL
count only toward that model's limit, never toward the limits on all use.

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

#### Scenario: A per-model window is recorded as one

- **WHEN** the log holds an observation that names a model
- **THEN** budget reporting names that model beside its figure
- **AND** the seat is never passed over because of it

#### Scenario: A reset that cannot be resolved is not invented

- **WHEN** an observation's reset time cannot be resolved to a comparable instant
- **THEN** the observation is still recorded
- **AND** it yields no capacity figure and places no window boundary
- **AND** it stops bearing on the present one window length after it was taken
