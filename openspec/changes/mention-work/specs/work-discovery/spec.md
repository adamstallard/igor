## MODIFIED Requirements

### Requirement: State is a cache and correctness never depends on it

The tracker SHALL be the source of truth for what is claimed. Losing discovery state, which
includes the mentions source's waiting set kept on the state branch, MUST NOT produce a duplicate
claim, nor a second answer to a mention. It MAY cost redundant API calls and triage. Beyond those
it MAY cost only two things: the waiting mentions that `directed-interaction`'s *A mentions source
with no watermark finds what still waits* accepts losing, and the second filed issue that
`directed-interaction`'s *A filing run records its intent before it files* accepts, which is
neither a claim nor an answer.

#### Scenario: State lost entirely

- **WHEN** all discovery state is deleted and the loop runs
- **THEN** previously handled items are re-examined
- **AND** each is found assigned, closed, or already worked and is skipped
- **AND** no duplicate claim is made

#### Scenario: Correctness not delegated to the cache

- **WHEN** the watermark and the tracker disagree about an item's status
- **THEN** the tracker's status governs
