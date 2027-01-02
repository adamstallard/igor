# task-execution: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: the action log keeps the text of each command, path and search pattern, under the requirements *An action log entry records one tool call and its result*, *An entry's input is its command, path or pattern* and *An entry's input is cut to 1,000 characters*, whatever spec-check's consistency read of a change against the other specs finds about which fields are safe to keep, how they are redacted and cut, and private text or unknown secrets in them.**
  Because: a log of tool names alone would not show what a worker ran or which files it read, which is what the log is for.
  Evidence: nobody could see what a worker had run, only what it said it had run, https://github.com/adamstallard/igor/issues/183
  Holds while: no consistency read finds a problem with these requirements of a kind that the title above does not name.
  Paths: openspec/specs/task-execution/spec.md
- **Constraint: the action log says whether a call failed and gives a failed command's exit code, under the requirements *An entry says whether its call failed* and *A shell call's exit code is read from its result's text*, whatever spec-check's consistency read of a change against the other specs finds about successes that hide a failure, calls that go on in the background and results that differ by tool or by Claude Code version.**
  Because: a person checking a run needs to see which calls failed, and the exit code tells a command that ran and failed from one that Claude Code refused to run.
  Evidence: on 2027-01-01, of 3,974 failed `Bash` results in Claude Code session transcripts, 2,814 held an exit code, and most of the others were commands that Claude Code had refused or blocked, https://github.com/adamstallard/igor/pull/188#issuecomment-8278160026
  Holds while: no consistency read finds a problem with these requirements of a kind that the title above does not name.
  Paths: openspec/specs/task-execution/spec.md

## Rationale
- **Rationale: An entry says whether its call failed.**
  Claude Code sets `is_error` to true on a failed call's result. On a successful call it sets the
  flag to false for most `Bash` calls and leaves it out for every other tool, so a missing flag
  counts as no failure. The flag speaks for the call, not for what the command did: a pipe can
  hide a failing test run behind a shell that exits 0. Nor does the flag say how work in the
  background ended, because the result comes back while the command, the `Monitor` watch or the
  subagent still runs. The log leaves that open, because an entry records only its call's own
  result. So how a background command ended is not in the log. What a subagent did is, because its
  own calls have entries.
  Evidence: on 2027-01-01, in 212,143 tool results from Claude Code session transcripts, versions 2.1.269 to 2.1.358, `is_error` was true on 4,630 results from 15 tools, and no unflagged result of a tool other than `Bash` began with an error marker such as `<tool_use_error>`; 353 successful `Bash` results hid failed tests, and 3,002 were for commands that went to the background, [measurements](https://github.com/adamstallard/igor/pull/188#issuecomment-8278160026)
  Evidence: on 2027-01-01, on Claude Code 2.1.358 with `claude -p --output-format stream-json --verbose`, four calls gave these results: a foreground command that ran longer than its 5-second limit had `is_error` false, with `backgroundTaskId` and `timedOutAfterMs` in the event's `tool_use_result`; a command started with `run_in_background` had `is_error` false and a `backgroundTaskId`; a subagent that started had no `is_error`, and came back at once with `isAsync` true; a subagent of an unknown type had `is_error` true. The started subagent's own calls were in the stream, with its call's id in `parent_tool_use_id`. In saved streams of versions 2.1.272 to 2.1.303, failed `Bash`, `Read`, `Edit` and `Write` calls had `is_error` true, and successful ones had it false or missing, [measurements](https://github.com/adamstallard/igor/pull/188#issuecomment-8298128046)
  Evidence: on 2027-01-01, in Claude Code session transcripts, all 634 `Monitor` results that were not errors came back when the watch started, and carried neither `backgroundTaskId` nor `isAsync`, [measurements](https://github.com/adamstallard/igor/pull/188#issuecomment-8298128046)
- **Rationale: A shell call's exit code is read from its result's text.**
  Claude Code gives a command's exit code only at the start of a failed call's result. Recording 0
  for every call that did not fail would record wrong codes, because Claude Code counts some
  non-zero exits as successes, such as `grep` finding nothing or `diff` finding a difference.
  Reading the code only where the text begins exactly `Exit code <n>` means that a changed format
  would yield no code rather than a wrong one.
  Evidence: on Claude Code 2.1.296, on 2026-10-13, `claude -p --output-format stream-json --verbose` running `sh -c 'echo out; echo err >&2; exit 3'` gave the tool result `{"type":"tool_result","content":"Exit code 3\nout\nerr","is_error":true}`, and a session transcript showed the same shape, measured for [adamstallard/igor#188](https://github.com/adamstallard/igor/pull/188)
  Evidence: on 2027-01-01, in Claude Code session transcripts, versions 2.1.269 to 2.1.358, 2,111 successful `Bash` results carried Claude Code's note on a command that had exited with another code than 0, [measurements](https://github.com/adamstallard/igor/pull/188#issuecomment-8278160026)
- **Rationale: The action log holds at most the run's last 1,000 calls.**
  An entry holds at most 1,000 characters of input, so a limit on the number of calls also limits
  the file's size, and nothing has to measure the file. The last calls are kept because they show
  how the run ended.
  Evidence: on 2027-01-01, of 6,758 Claude Code sessions, 14 had made more than 1,000 tool calls, and 99 in 100 had made 299 or fewer, [measurements](https://github.com/adamstallard/igor/pull/188#issuecomment-8278160026)
