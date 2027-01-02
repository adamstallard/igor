## ADDED Requirements

### Requirement: A run keeps an action log of its tool calls

Each run whose worker made a tool call SHALL write an *action log*, the list of those calls, to the
state branch, whatever the run's outcome. Where `visibility-guard`'s *Nothing from a private
repository is written to a public state branch* (#220) leaves a run's content out of its records,
the run SHALL write no action log.

#### Scenario: A failed run keeps its log

- **WHEN** a worker runs `npm test`, which fails, and the run ends with no artifact
- **THEN** the run's action log holds that call, recorded as failed

#### Scenario: A killed worker's run keeps its log

- **WHEN** the worker is killed while a shell command is running
- **THEN** the action log holds the calls made before that command, and the command itself

#### Scenario: A run with no tool call writes no log

- **WHEN** a run ends and its worker made no tool call
- **THEN** the run writes no action log, and its row in the execution log names none

#### Scenario: A run whose content is withheld writes no log

- **WHEN** a run on a private repository is under way, and the store is made public before the
  run's records are written
- **THEN** the run writes no action log, and its row in the execution log names none

### Requirement: The action log covers the worker and its subagents

The action log SHALL list the tool calls of the run's worker and of the worker's subagents, in the
order the calls were made, up to the limit of *The action log holds at most the run's last 1,000
calls*.

#### Scenario: A subagent's calls are logged

- **WHEN** the worker starts a subagent, the subagent runs `npm test`, and the worker then reads a
  file
- **THEN** the log lists the worker's call that started the subagent, then the subagent's
  `npm test`, then the read

### Requirement: A failed action log write stops no later write

Where the action log cannot be written, the Igor SHALL report the failure and SHALL still write
the rest of the run's records.

#### Scenario: A failed log write leaves the other records

- **WHEN** writing a run's action log fails
- **THEN** the Igor reports the failure
- **AND** it writes the run's transcript and its row in the execution log, and the row names no
  action log

### Requirement: Each run's action log has a path of its own

A run's action log SHALL be written to `<transcript>.<at>.actions.json`, where `<transcript>` is the
path of the item's transcript without its `.md`, and `<at>` is the time in the run's execution-log
row with each stretch of characters outside `[A-Za-z0-9_-]` replaced by one `-`. The log SHALL be
written before the row, and the row SHALL name the log's path only where that write succeeded.

#### Scenario: A later run of the same item keeps the earlier log

- **WHEN** two runs of `github:acme/web#12` each make tool calls, and the first run's row has the
  time `2027-01-01T09:30:00.123Z`
- **THEN** the first run's log is at
  `transcripts/github/acme/web/12.2027-01-01T09-30-00-123Z.actions.json`, and the second run's is
  at a path of its own
- **AND** each run's row names its own log

### Requirement: An action log entry records one tool call and its result

Each entry SHALL hold the tool's name and, for a subagent's call, a reference to the call that
started the subagent. It SHALL also hold the call's input, whether the call failed, and its exit
code, leaving out any of the three that the other requirements of the action log say is not
recorded. It SHALL hold nothing else a tool was given or returned.

#### Scenario: A failed test run's entry

- **WHEN** the worker runs `npm test`, and the result is an error whose text begins `Exit code 1`
  and goes on with the failing tests' messages
- **THEN** the entry holds the tool `Bash`, the command `npm test`, that the
  call failed, and exit code 1
- **AND** it holds none of the tests' messages

#### Scenario: What a file tool read or wrote is not logged

- **WHEN** the worker reads `src/a.ts` and then edits it
- **THEN** the log holds both calls with the path `src/a.ts`
- **AND** it holds neither the file's contents nor the text of the edit

#### Scenario: A subagent's call names the call that started the subagent

- **WHEN** the worker starts two subagents, and each runs a command
- **THEN** each command's entry names the worker's call that started the subagent which ran it

### Requirement: An entry's input is its command, path or pattern

An entry's input SHALL be the command of a `Bash` or `Monitor` call, the file's path for `Read`,
`Write`, `Edit` and `NotebookEdit`, and the pattern for `Grep` and `Glob`. The path of a file in
the run's working tree SHALL be relative to that tree. A call of any other tool SHALL be recorded
with no input, because the input of a tool not listed here could hold the text it writes.

#### Scenario: A search is logged by its pattern

- **WHEN** the worker searches `src/` for `recordExecution` with `Grep`, and lists `**/*.test.ts`
  with `Glob`
- **THEN** the two entries' inputs are `recordExecution` and `**/*.test.ts`

#### Scenario: A file in the working tree is logged by its path in the tree

- **WHEN** the run's working tree is `/tmp/igor-12`, and the worker calls `Write` on
  `/tmp/igor-12/src/a.ts` and `NotebookEdit` on `/tmp/igor-12/plot.ipynb`
- **THEN** the two entries' inputs are `src/a.ts` and `plot.ipynb`

#### Scenario: A file outside the working tree is logged by its whole path

- **WHEN** the run's working tree is `/tmp/igor-12`, and the worker reads `/etc/hosts`
- **THEN** the entry's input is `/etc/hosts`

#### Scenario: A watched command is logged

- **WHEN** the worker calls `Monitor` with the command `tail -f build.log`
- **THEN** the entry's input is `tail -f build.log`

#### Scenario: A call that starts a subagent has no input

- **WHEN** the worker starts a subagent with a prompt
- **THEN** the entry holds the tool's name and no input, so it holds none of the prompt

#### Scenario: Text inside a command is logged as part of it

- **WHEN** the worker writes a file by running `cat > notes.md` with the file's text in the command
- **THEN** the entry's input is the whole command, that text included, up to the limit of *An
  entry's input is cut to 1,000 characters*

### Requirement: An entry's input is cut to 1,000 characters

An entry's input SHALL be cut to its first 1,000 characters, after the credential redaction that
*Text is redacted before it is cut* (#217) requires.

#### Scenario: A long command keeps its start

- **WHEN** the worker runs a command of 5,000 characters that holds no secret
- **THEN** the entry's input is the command's first 1,000 characters

#### Scenario: A token across the cut leaves no part behind

- **WHEN** a command holds, from its 990th character on, the token that pays for the worker's
  model calls, which the Igor holds
- **THEN** the entry's input holds no part of the token

#### Scenario: A secret the Igor never held is logged as typed

- **WHEN** a command holds an AWS secret key that the Igor never held, which has none of the token
  shapes that credential redaction matches
- **THEN** the entry's input holds the key as typed

### Requirement: An entry says whether its call failed

A call whose result has `is_error` set to true SHALL be recorded as failed. A call SHALL be recorded
as neither failed nor not failed where it returned no result, or where its result is not an error
and comes back before the call's work ends, as it does for a `Monitor` call and for a command or a
subagent that runs in the background. Any other call SHALL be recorded as not failed.

#### Scenario: A result with no error flag is not a failure

- **WHEN** a `Read` call's result carries no `is_error`
- **THEN** the entry says that the call did not fail

#### Scenario: A call cut short is neither failed nor not

- **WHEN** the worker is killed while a shell command is running
- **THEN** the command's entry does not say whether it failed, and holds no exit code

#### Scenario: A background command is neither failed nor not

- **WHEN** the worker runs `npm test` with `run_in_background`, and Claude Code returns a result
  that is not an error
- **THEN** the command's entry does not say whether it failed, and holds no exit code

#### Scenario: A command moved to the background is neither failed nor not

- **WHEN** the worker runs `npm test` in the foreground, and Claude Code moves it to the background
  at its time limit, with a result that is not an error
- **THEN** the command's entry does not say whether it failed, and holds no exit code

#### Scenario: A watched command is neither failed nor not

- **WHEN** the worker calls `Monitor` with a command, and the result says that the watch started
- **THEN** the call's entry does not say whether it failed

#### Scenario: A subagent in the background is neither failed nor not

- **WHEN** the worker starts a subagent, the result says at once that it was launched, and the
  subagent ends later in the run
- **THEN** the entry of the call that started the subagent does not say whether it failed

#### Scenario: A subagent that could not start is a failed call

- **WHEN** the worker asks for a subagent of a type that does not exist, and the result is an error
- **THEN** the call's entry says that it failed

#### Scenario: A failure hidden by a pipe is not recorded as one

- **WHEN** the worker runs `npm test | tail -5`, the tests fail, and the shell exits 0
- **THEN** the entry holds the whole command and says that the call did not fail

### Requirement: A shell call's exit code is read from its result's text

An entry SHALL hold an exit code only for a `Bash` call that failed and whose result's text begins
`Exit code <n>`, and the code SHALL be that `<n>`. Every other call SHALL be recorded with no exit
code. That includes a successful `Bash` call: Claude Code reports some commands that exited non-zero
as successful, so a recorded 0 could be wrong.

#### Scenario: A failing command's code is read from its text

- **WHEN** a `Bash` call's result is an error whose text begins `Exit code 128`
- **THEN** the entry holds exit code 128

#### Scenario: A search that finds nothing has no exit code

- **WHEN** the worker runs `grep -r oldName src`, which finds nothing and exits 1, and Claude Code
  returns a result that is not an error
- **THEN** the entry says that the call did not fail, and holds no exit code

#### Scenario: A refused command has no exit code

- **WHEN** Claude Code refuses to run a command, and returns an error whose text does not begin
  `Exit code`
- **THEN** the entry says that the call failed, and holds no exit code

### Requirement: The action log holds at most the run's last 1,000 calls

Where a run made more than 1,000 tool calls, its action log SHALL hold only the last 1,000. Every
action log SHALL state how many earlier calls it leaves out.

#### Scenario: A long run keeps its end

- **WHEN** a run makes 1,200 tool calls
- **THEN** its log holds the last 1,000, and states that 200 were left out

#### Scenario: A run at the limit keeps every call

- **WHEN** a run makes 1,000 tool calls
- **THEN** its log holds all of them, and states that 0 were left out
