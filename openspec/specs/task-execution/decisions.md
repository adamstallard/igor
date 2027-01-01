# task-execution: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: Igor running a repository's tests and linters itself before it opens a pull request.**
  Facing: when a pull request opens, only the worker's word says that its change passes the tests.
  Lost because: it costs far more than it adds to CI, which can run the tests on each pull request independently of the worker, as [#192](https://github.com/adamstallard/igor/pull/192) sets up for Igor's own repository: a [design for it](https://github.com/adamstallard/igor/tree/75844aa1ae8c079e20d5ef0bd4822b181fd67a4a/openspec/changes/loop-verifies-commands) needed 33 requirements, about a third of them for starting the worker again after a failure.
  Instead: the worker is told to check its own change. A failing test does not change how a pull request opens: one that would open ready for review still does. In a repository without CI, its reviewer relies on the worker's summary, which after a conflict resolution is only in the run's transcript, and, once [#188](https://github.com/adamstallard/igor/pull/188) is built, on a log of the commands the worker ran. Igors often opening pull requests with failing tests despite the instruction would reopen this.
  Paths: src/execute.ts
