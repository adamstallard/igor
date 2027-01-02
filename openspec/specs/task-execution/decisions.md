# task-execution: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: Igor running a repository's tests and linters itself before it opens a pull request.**
  Facing: when a pull request opens, only the worker's word says that its change passes the tests.
  Lost because: it costs far more than it adds to CI, which can run the tests on each pull request independently of the worker, as [#192](https://github.com/adamstallard/igor/pull/192) sets up for Igor's own repository: a [design for it](https://github.com/adamstallard/igor/tree/75844aa1ae8c079e20d5ef0bd4822b181fd67a4a/openspec/changes/loop-verifies-commands) needed 33 requirements, about a third of them for starting the worker again after a failure.
  Instead: the worker is told to check its own change. A failing test does not change how a pull request opens: one that would open ready for review still does. In a repository without CI, its reviewer relies on the worker's summary, which after a conflict resolution is only in the run's transcript, and, once [#188](https://github.com/adamstallard/igor/pull/188) is built, on a log of the commands the worker ran. Igors often opening pull requests with failing tests despite the instruction would reopen this.
  Paths: src/execute.ts

## Rationale
- **Rationale: A worker's command has time to finish in the foreground.**
  By default, Claude Code moves a command to the background after two minutes, and a worker can raise that limit for one command to at most ten. So a test suite that needs more than ten minutes would always move to the background, where a worker that waits for it in silence is killed after five minutes. Igor raises the default, which raises the ten-minute maximum with it, and passes it with `claude --settings` because a worked repository's settings can override an environment variable, but not that flag.
  Evidence: a headless run of Claude Code 2.1.358 on macOS got a default limit of 25 minutes through `--settings`, in a folder whose own settings set 5 seconds. Its 11-minute command stayed in the foreground and finished, and the run succeeded after 663 seconds, measured on 2027-01-01 with the script of task 2.3 in [#189](https://github.com/adamstallard/igor/pull/189)
  Evidence: the two-minute default, the ten-minute maximum, and a longer default raising that maximum, in [Claude Code's reference for its Bash tool](https://code.claude.com/docs/en/tools-reference.md#timeout-and-output-limits)
  Evidence: the five minutes of silence are `MODEL_SILENCE_MS` in [src/execute.ts](../../../src/execute.ts)
  Evidence: a settings file's `env` entry replaces an inherited environment variable in most sessions, by [Claude Code's page on environment variables](https://code.claude.com/docs/en/env-vars.md#precedence), and `--settings` outranks the project, local and user settings files, by [its page on settings](https://code.claude.com/docs/en/settings.md#settings-precedence)
- **Rationale: A run's refused calls come from every result.**
  Read from the last result alone, the calls refused in every earlier turn would be missing from the run's record, and so would the name of the setting that would have permitted them.
  Evidence: a headless run of Claude Code 2.1.358 on macOS had one Bash call refused, then left a command in the background past the end of its turn. It emitted two `result` events: the first listed one entry in `permission_denials` and the last listed none, measured on 2027-01-01 for [#189](https://github.com/adamstallard/igor/pull/189)
