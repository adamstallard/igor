# Say in the pull request which commands the sandbox refused

Builds on: redact-state-branch (adamstallard/igor#217)

## Why

When the sandbox refuses a command, such as the one that runs the tests, a reviewer reads of the
refusal in the pull request only if the worker mentions it ([#181](https://github.com/adamstallard/igor/issues/181)).

## What Changes

- When Igor opens a pull request with a worker's changes and the sandbox refused that worker any
  commands, the body says how many, and lists up to 10 of them.
