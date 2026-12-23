## ADDED Requirements

### Requirement: No role sets a timing that `stuck-conditions` fixes in code

A role's configuration SHALL NOT change a timing value that `stuck-conditions` requires to be fixed
in code.

#### Scenario: Two roles with different intervals share the fixed timings

- **WHEN** two roles set different claim settle intervals and cooldowns
- **THEN** both use the same append deadline, probe settle interval, keepalive interval, probe
  lapse bound and clock-skew bound, the five timings that `stuck-conditions` defines and fixes in
  code

## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Each of the two intervals this spec defines SHALL be configurable and SHALL have a default, since an unstated default is a
value someone guesses differently each time: a **claim settle interval** of 10 seconds before a
claim is verified, and a stopped item's **cooldown**, not a condition's, of 1 hour before it returns to the pool.

The two defaults are starting points to tune against observation, not derived values, and Igor's
documentation of role configuration SHALL say so.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
