## MODIFIED Requirements

### Requirement: An item handed to an Igor waits for work already in flight

Where a person hands an item to an Igor through its holder field and the item has work in
flight, such as an open pull request, the Igor SHALL NOT claim it. The next cycle that finds it
SHALL post one comment naming the work and saying the Igor takes the item up once it closes, and
SHALL NOT repeat it while the work is open. Bringing the Igor's own pull request up to date when
it no longer merges is not a claim of the hand-over, and draws no such comment. A revision or phase
two of the Igor's own two-phase artifact (`two-phase-workflow`) is likewise no claim of the
hand-over: the Igor is not barred from claiming the item for it, and that claim draws no such
comment.

#### Scenario: Handed over while a pull request is open

- **WHEN** a person adds `igor:frontend` to a GitHub issue that an open pull request references
- **THEN** the `frontend` Igor does not claim it
- **AND** it posts one comment naming that pull request and saying it takes the issue up once
  the pull request closes

#### Scenario: Resuming a two-phase artifact is not a claim of the hand-over

- **WHEN** a person adds `igor:frontend` to an issue while the `frontend` Igor's own phase-one
  pull request for it awaits review, and that pull request is then approved
- **THEN** the Igor claims the issue for phase two, as `two-phase-workflow` says
- **AND** that claim draws no comment about work in flight, and the label stays on the issue
  when the Igor releases the claim

### Requirement: Giving a claim back never takes back a person's hand-over

Where a person put the Igor in the holder field and the run is the Igor bringing its own artifact
up to date, or revising or implementing its own two-phase artifact, rather than answering that
hand-over, releasing the claim SHALL leave that holder entry
in place, except where a person stops the Igor: a stop removes the Igor from the holder field, and
the person hands the item over again by adding it anew. Bringing its own work up to date is not a
claim of the hand-over (*An item handed to an Igor waits for work already in flight*).

#### Scenario: A catch-up gives its claim back and keeps a person's label

- **WHEN** an Igor brings its own pull request up to date on an issue whose `igor:<role>` label a
  person added, and the run ends other than by a stop
- **THEN** the label is still on the issue afterwards
- **AND** once that pull request closes, the label directs the Igor as for any hand-over

#### Scenario: A stop during a catch-up takes the label off

- **WHEN** a person stops an Igor while it brings its own pull request up to date on an issue
  whose `igor:<role>` label a person added
- **THEN** the label is removed, and the stop receipt says the Igor released the issue
- **AND** adding the label again later hands the issue over again

#### Scenario: A resumed two-phase run gives its claim back and keeps a person's label

- **WHEN** an Igor runs a revision or phase two on its own two-phase pull request, on an issue
  whose `igor:<role>` label a person added, and the run ends other than by a stop
- **THEN** the label is still on the issue afterwards
