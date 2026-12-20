## MODIFIED Requirements

### Requirement: State is a cache and correctness never depends on it

The tracker SHALL be the source of truth for what is claimed. Losing discovery state, the mentions
source's waiting set included, MUST NOT produce a duplicate claim; it MUST cost only redundant API
calls and triage, and also the lost mentions that `directed-interaction`'s *The waiting mentions are
kept on the state branch* lists and the extra answer-only runs, which take no claim, that its *A mentions source with no
watermark finds what still waits* allows.

#### Scenario: State lost entirely

- **WHEN** all discovery state is deleted and the loop runs
- **THEN** previously handled items are re-examined
- **AND** each is found assigned to another, closed, or already worked and is skipped, save one
  the Igor itself holds a claim on, which is still a candidate
- **AND** no duplicate claim is made

#### Scenario: Correctness not delegated to the cache

- **WHEN** the watermark and the tracker disagree about an item's status
- **THEN** the tracker's status governs
