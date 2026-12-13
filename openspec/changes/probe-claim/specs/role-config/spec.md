## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

No role sets the probe values `stuck-conditions` fixes in code: the append deadline, probe settle
interval, keepalive interval, lapse bound, 14-minute gap and 2.5-minute clock-skew bound. Every other interval SHALL be configurable and have a default; two of them, set here, are a
**claim settle interval** of 10 seconds before a claim is verified and a stopped item's
**cooldown**, not a condition's, of 1 hour before it returns to the pool.

These two SHALL be documented as untuned starting points.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
