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

Execution SHALL set 25 minutes as the default time limit of a command that a worker runs in the
foreground, and as the longest limit the worker can ask for there. The limit SHALL stay shorter than
the time a worker may be silent while one of its tool calls is running, because execution kills a
worker that is silent for longer.

#### Scenario: A worker starts with a 25-minute limit

- **WHEN** a worker is started
- **THEN** Claude Code's default time limit for a command is set to 25 minutes, in a way that overrides
  the settings files of the worked repository and of the home directory

#### Scenario: A worker asks for a longer limit than 25 minutes

- **WHEN** a worker asks for a limit of an hour on a foreground command, in a repository whose settings
  allow an hour
- **THEN** the command leaves the foreground after 25 minutes, because execution sets Claude Code's
  maximum to 25 minutes, in a way that overrides the settings files of the worked repository and of the
  home directory

#### Scenario: A silent command reaches its limit before its worker is killed

- **WHEN** a worker's command produces no output for the whole 25 minutes
- **THEN** the window for a silent worker with a tool outstanding has not yet passed

### Requirement: The transcript holds every result a worker gave

Where a worker emits more than one `result` event, the run's transcript SHALL hold the text of each,
in order, except where *A failed worker's errors are no transcript* says there is none. Claude Code gives the worker another turn, with its own result, when a background command
ends only after the worker's turn.

#### Scenario: A follow-up result does not replace the first

- **WHEN** a worker emits a result that describes its change, and then a second one after a background
  command ends
- **THEN** the transcript holds the first result's text, followed by the second's

### Requirement: A failed worker's errors are no transcript

A worker that exits non-zero SHALL leave no transcript where every result with text states an error, so
that the item's transcript from an earlier run is not replaced. This is the one exception to
*Transcripts and outcomes are captured to the state branch*.

#### Scenario: A failed worker reported nothing but errors

- **WHEN** a worker emits two results that both state an error, and exits non-zero
- **THEN** the run leaves no transcript
- **AND** its reason is the second result's error

### Requirement: The last result describes how a run ended

Where a worker emits more than one `result` event, execution SHALL read the run's cost, its
per-model usage, any stated error and the reason for a failure from the last one. Each result's cost
and per-model usage are running totals.

#### Scenario: The last of two results states an error

- **WHEN** a worker emits a result that states no error, and then one that states an error
- **THEN** the run's stated error, its reason, its cost and its per-model usage are the last result's

#### Scenario: The last of two results states no error

- **WHEN** a worker emits a result that states an error, and then one that states none
- **THEN** the run states no error, and its cost is the last result's

### Requirement: A run's refused calls come from every result

Execution SHALL take the tool calls the sandbox refused a worker from every `result` event the worker
emitted, in order, because each event lists only the calls refused in its own turn. Should two
events both list one call, with the same `tool_use_id`, execution SHALL record it once.

#### Scenario: A later result lists no refused call

- **WHEN** a worker emits a result that lists a refused command, and then one that lists none
- **THEN** the run's record holds the refused command, and names the role's `commands` as what would
  permit it

#### Scenario: Two results list one refused call

- **WHEN** a worker emits two results that both list a refused call with the same `tool_use_id`, and
  the second also lists a later call
- **THEN** the run's record holds the first call once, and then the later one
