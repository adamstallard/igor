## ADDED Requirements

### Requirement: The worker is told to check its own change

Where a role declares `commands`, execution SHALL tell each worker whose job is to change the working
tree, including one that resolves a conflict, to do three things once its other work is done: run
in the foreground those of the commands that test or lint the code, fix what its change broke, and
say what it ran and what still fails. The worker judges which commands those are, because nothing in
the role marks them.

#### Scenario: A worker with commands is told to check its change

- **WHEN** a worker is started to change the working tree and its role declares `commands`
- **THEN** it is told to run, in the foreground and once its other work is done, those that test or
  lint the code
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
- **THEN** it is told not to keep trying a command that is refused or does not finish in
  time, and to say that it could not run or finish it

#### Scenario: No check is given a shorter time limit than the default

- **WHEN** a worker is told to check its change
- **THEN** it is told to set no time limit shorter than the default on the commands that test or lint
  the code

#### Scenario: A slow suite is narrowed to what the change affects

- **WHEN** a worker is told to check its change
- **THEN** it is told that, where the whole test suite is slow and its commands let it pick tests,
  it runs only the tests its change affects

#### Scenario: A conflict's resolver checks its resolution without widening it

- **WHEN** a worker is started to resolve a conflict and its role declares `commands`
- **THEN** it is told to check its change
- **AND** it is told not to edit a file it was told not to touch, even to fix a failure

### Requirement: A worker's command has time to finish in the foreground

Execution SHALL give each worker's commands a default time limit of 25 minutes. The limit SHALL stay
shorter than the time a worker may be silent while one of its tool calls is running, because
execution kills a worker that is silent for longer.

#### Scenario: A worker starts with a 25-minute limit

- **WHEN** a worker is started
- **THEN** its environment sets Claude Code's default time limit for a command to 25 minutes, whatever
  the Igor's own environment sets

#### Scenario: A silent command reaches its limit before its worker is killed

- **WHEN** a worker's command produces no output for its whole time limit
- **THEN** the window for a silent worker with a tool outstanding has not yet passed

## MODIFIED Requirements

### Requirement: The worker is given an explicit environment holding no credential but its seat's

Execution SHALL construct the worker's environment rather than inheriting the Igor's. It SHALL
carry no credential but the token of the seat the work is charged to: the tokens of other seats,
and the credential the Igor acts on its surfaces with, MUST NOT be present. If a token source
the chosen seat names yields no token, execution SHALL fail naming it and spawn no worker.
Besides that token, only the search path, a home directory, the host's network settings and a time
limit that Igor sets for the worker's commands are passed.

#### Scenario: The surface credential is absent

- **WHEN** a worker is spawned while the Igor holds a code-host token
- **THEN** that token is not in the worker's environment

#### Scenario: Only the chosen seat's token is present

- **WHEN** several seats are declared and one is chosen for an item
- **THEN** that seat's token is in the worker's environment
- **AND** no other seat's token is

#### Scenario: A seat whose token variable is unset fails loudly

- **WHEN** the chosen seat names a token variable that is not set
- **THEN** execution fails naming the variable
- **AND** no worker is spawned

#### Scenario: A seat whose file or command yields no token fails loudly

- **WHEN** the chosen seat names a file that cannot be read or is empty, or a command that
  fails, prints nothing, or is killed at its timeout
- **THEN** execution fails naming what was tried and why
- **AND** no worker is spawned

#### Scenario: A toolchain still runs

- **WHEN** a worker runs a build or a test in its working tree
- **THEN** the search path, home directory and network settings it needs are present
