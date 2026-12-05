## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and SHALL have a default, since an unstated default is a
value someone guesses differently each time: a **claim settle interval** of 10 seconds before a
claim is verified, and a **cooldown** of 1 hour before a stopped item returns to the pool.

These are starting points to tune against observation, not derived values, and SHALL be
recorded as such rather than presented as considered.

Two exceptions are set in `stuck-conditions`. A probe's append deadline and probe settle
interval are fixed in code; the probe settle interval is not the claim settle interval above.
And Igor refuses a claim settle interval above an upper bound, so not every value is accepted.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
