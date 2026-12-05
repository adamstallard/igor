## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and SHALL have a default, except those `stuck-conditions` fixes
in code; it also caps the claim settle interval. An unstated default gets guessed differently each
time, so the defaults are a **claim settle interval** of 10 seconds before a claim is verified, and
a **cooldown** of 1 hour before a stopped item returns to the pool.

These are starting points to tune against observation, not derived values, and SHALL be recorded as
such.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
