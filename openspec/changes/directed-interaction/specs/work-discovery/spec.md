## MODIFIED Requirements

### Requirement: State is a cache and correctness never depends on it

The tracker SHALL be the source of truth for what is claimed. Losing discovery state, the mentions
source's waiting set included, MUST NOT produce a duplicate claim; it MUST cost only redundant API
calls and triage, and also what `directed-interaction`'s *The waiting mentions are kept on the state
branch* accepts: losing some waiting mentions, and one more run for a mention whose lost run row
marked it unanswerable.

#### Scenario: State lost entirely

- **WHEN** all discovery state is deleted and the loop runs
- **THEN** previously handled items are re-examined
- **AND** each is found assigned, closed, or already worked and is skipped
- **AND** no duplicate claim is made

#### Scenario: Correctness not delegated to the cache

- **WHEN** the watermark and the tracker disagree about an item's status
- **THEN** the tracker's status governs
