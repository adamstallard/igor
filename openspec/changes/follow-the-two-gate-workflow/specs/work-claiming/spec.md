## ADDED Requirements

### Requirement: Resuming a two-phase artifact is not a claim of a hand-over

Where a person hands an item to an Igor through its holder field while the Igor's own two-phase
artifact (`two-phase-workflow`) for it is open, the rule that an Igor does not claim a
handed-over item with work in flight SHALL NOT keep the Igor from claiming it for a revision or
phase two on that artifact. That claim SHALL draw no comment about work in flight. Releasing it
SHALL leave the person's holder entry in place; a stop removes the entry, as it does for any run.

#### Scenario: Resuming a two-phase artifact is not a claim of the hand-over

- **WHEN** a person adds `igor:frontend` to an issue while the `frontend` Igor's own phase-one
  pull request for it awaits review, and that pull request is then approved
- **THEN** the Igor claims the issue for phase two, as `two-phase-workflow` says
- **AND** that claim draws no comment about work in flight, and the label stays on the issue
  when the Igor releases the claim

#### Scenario: A resumed two-phase run gives its claim back and keeps a person's label

- **WHEN** an Igor runs a revision or phase two on its own two-phase pull request, on an issue
  whose `igor:<role>` label a person added, and the run ends other than by a stop
- **THEN** the label is still on the issue afterwards
