## ADDED Requirements

### Requirement: A pull request says which commands the sandbox refused

A worker's sandbox lets it run only the shell commands that its role's `commands` allows. Where the
sandbox refused the worker a command, execution SHALL name it in one line of the pull request's body
when it opens the pull request, because the worker's summary may leave the refusal out. That line
SHALL stand before the summary, and after the line that links the pull request to the item the
worker was given. Where nothing was refused, execution SHALL add no such line.

#### Scenario: A refused command is named above the summary

- **WHEN** the sandbox refuses the worker's `npm run test:e2e`, the worker's summary does not
  mention it, and execution opens the pull request
- **THEN** the body holds the line linking the item, then a line saying that the sandbox refused
  `npm run test:e2e`, then the summary

#### Scenario: Nothing was refused

- **WHEN** the sandbox refuses the worker no shell command
- **THEN** execution adds no line about refused commands

### Requirement: A refused command is shown as code

Each command that the line names SHALL be shown as inline code, quoted so that no character in the
command ends the code early. Before that it SHALL be redacted and then cut to 200 characters, by the
requirement *Text is redacted before it is cut*.

#### Scenario: A command cannot break out of its code

- **WHEN** a refused command holds a backtick, a line break, `@octocat`, `closes #1` and `<!--`
- **THEN** the command shows as text, and the summary after it still shows
- **AND** the command mentions nobody and closes no issue

#### Scenario: A secret across the cut is not published in part

- **WHEN** a refused command holds a secret that redaction knows, which starts before the command's
  200th character and ends after it
- **THEN** the line holds no part of the secret

### Requirement: The line counts different commands

The line SHALL give the number of different commands that were refused. Commands that read the same
once redacted and cut SHALL count as one and be listed once. The line SHALL list at most the first
10, then say how many more there are.

#### Scenario: A command refused several times is counted once

- **WHEN** the sandbox refuses `npm test` three times and `curl https://example.com` once
- **THEN** the line gives the count as 2 and lists each command once

#### Scenario: A long list is cut

- **WHEN** the sandbox refuses 14 different commands
- **THEN** the line gives the count as 14, lists 10 of them, and says that there are 4 more
