## MODIFIED Requirements

### Requirement: State is a cache and correctness never depends on it

The tracker SHALL be the source of truth for what is claimed. Losing discovery state MUST NOT
produce a duplicate claim. It MAY cost redundant API calls and triage, and beyond those only the
losses that `directed-interaction`'s requirements accept when discovery state, kept on the state
branch, is lost, such as a mention answered twice.

#### Scenario: State lost entirely

- **WHEN** all discovery state is deleted and the loop runs
- **THEN** previously handled items are re-examined
- **AND** each is found assigned, closed, or already worked and is skipped
- **AND** no duplicate claim is made

#### Scenario: Correctness not delegated to the cache

- **WHEN** the watermark and the tracker disagree about an item's status
- **THEN** the tracker's status governs
