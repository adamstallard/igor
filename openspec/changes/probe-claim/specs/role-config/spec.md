## MODIFIED Requirements

### Requirement: Timing values are configurable with stated defaults

Every interval SHALL be configurable and have a default, except the probe intervals
`stuck-conditions` fixes in code. The claim settle interval SHALL NOT exceed the cap
`stuck-conditions` sets. The defaults, stated since an unstated one gets guessed anew each time,
are a **claim settle interval** of 10 seconds before a claim is verified, and a **cooldown** of 1
hour before a stopped item returns to the pool.

These defaults SHALL be documented as untuned starting points, not derived values.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`
