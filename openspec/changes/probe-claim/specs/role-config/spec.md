## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and have a default: a **claim settle interval** of 10
seconds before a claim is verified, and a **cooldown** of 1 hour before a stopped item returns to
the pool. No configuration SHALL set the probe timings `stuck-conditions` defines: the append
deadline, probe settle interval, keepalive interval, lapse bound, the 14-minute gap ending a probe
row for good, and the 2.5-minute bound on an Igor's clock.

These two SHALL be documented as untuned starting points.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
