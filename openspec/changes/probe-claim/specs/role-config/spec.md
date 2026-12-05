## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and SHALL have a default, since an unstated default is a
value someone guesses differently each time: a **claim settle interval** of 10 seconds before a
claim is verified, and a **cooldown** of 1 hour before a stopped item returns to the pool.

These are starting points to tune against observation, not derived values, and SHALL be
recorded as such rather than presented as considered.

The exception is a probe's append deadline and probe settle interval, which `stuck-conditions`
defines apart from the claim settle interval above: both are fixed in code, not configured.
Igor refuses to load a role whose claim settle interval exceeds an upper bound that
`stuck-conditions` sets, so that a live probe row cannot lapse.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
