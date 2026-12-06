## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and have a default, except the probe row's append
deadline, the probe settle interval and the probe lapse bound, which `stuck-conditions` fixes in
code. The claim settle interval SHALL NOT exceed a
ceiling `stuck-conditions` sets. The defaults are a
**claim settle interval** of 10 seconds before a claim is verified, and a **cooldown** of 1 hour
before a stopped item returns to the pool.

Both SHALL be documented as untuned starting points, not derived values.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
