## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and have a default, except the probe timings that
`stuck-conditions` fixes in code: the append deadline, probe settle interval, keepalive interval,
lapse bound, 14-minute gap ending a row for good, and 2.5 minutes a clock may be off GitHub's. The
defaults are a **claim settle interval** of 10 seconds before a claim is verified, and a
**cooldown** of 1 hour before a stopped item returns to the pool.

These two SHALL be documented as untuned starting points.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
