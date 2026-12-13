## MODIFIED Requirements

### Requirement: State is a cache and correctness never depends on it

The tracker SHALL be the source of truth for what is claimed. Losing discovery state, which
includes the mentions waiting for an answer, MUST NOT produce a duplicate claim, nor a second
answer to a mention. Beyond repeated API calls and triage, it MAY cost only losses
`directed-interaction` accepts: waiting mentions the mentions source's watermark-less read misses,
the duplicate issue of *A filing run records its intent before it files*, and question records,
whose options the Igor then refuses.

#### Scenario: State lost entirely

- **WHEN** all discovery state is deleted and the loop runs
- **THEN** previously handled items are re-examined
- **AND** each is found assigned, closed, or already worked and is skipped
- **AND** no duplicate claim is made

#### Scenario: Correctness not delegated to the cache

- **WHEN** the watermark and the tracker disagree about an item's status
- **THEN** the tracker's status governs
