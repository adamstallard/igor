## ADDED Requirements

### Requirement: The worker is told to check its own change

Where a role declares `commands`, execution SHALL tell each worker it starts to change the working
tree, including one that resolves a conflict, to do three things before it finishes: run those of
the commands that test or lint the code, fix what its change broke, and say what it ran and what
still fails. The worker judges which commands those are, because nothing in the role marks them.

#### Scenario: A worker with commands is told to check its change

- **WHEN** a worker is started to change the working tree and its role declares `commands`
- **THEN** it is told to run, once it has made its change, those that test or lint the code
- **AND** it is told to fix what its change broke, and to say what it ran and what still fails

#### Scenario: A worker with no commands is not told to run any

- **WHEN** a worker is started to change the working tree and its role declares no `commands`
- **THEN** it is not told to run tests or linters

#### Scenario: A failure the change did not cause is reported, not fixed

- **WHEN** a worker is told to check its change
- **THEN** it is told not to fix a failure that was there before its change, and to say of each
  failure that remains whether its change caused it

#### Scenario: A command that could not be run is reported

- **WHEN** a worker is told to check its change
- **THEN** it is told not to keep trying a command that the sandbox refuses or a time limit stops,
  and to say that it could not run it

#### Scenario: A slow suite is narrowed to what the change affects

- **WHEN** a worker is told to check its change
- **THEN** it is told that, where the whole test suite is slow and its commands let it pick tests,
  it runs only the tests its change affects

#### Scenario: A conflict's resolver checks its resolution without widening it

- **WHEN** a worker is started to resolve a conflict and its role declares `commands`
- **THEN** it is told to check its change
- **AND** it is told not to edit a file it was told not to touch, even to fix a failure
