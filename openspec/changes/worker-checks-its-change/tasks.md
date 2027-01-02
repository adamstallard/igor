## 1. The instruction

- [x] 1.1 In `src/execute.ts`, have `workerSystemPrompt` put this text after the list of commands,
      with a blank line between, only where the role has `commands`. Conflict resolutions get the
      same system prompt, so `conflictPrompt` does not change. Use the text word for word.

      ```text
      Once you have made your change and all your other work is done, run those of the commands
      above that test or lint the code, if any do. Run them in the foreground, and set no time limit
      on them shorter than the default. Where the whole test suite is slow and the commands let you
      pick tests, run only those your change affects. Fix what your change broke and run those
      commands again, but do not fix a failure that was there before your change, or edit a file you
      were told not to touch. Do not keep trying a command that is refused or does not finish in time.
      Near the start of your final message, say what you ran, what still fails and whether your
      change caused it, and what you could not run or finish.
      ```

- [x] 1.2 In `src/execute.ts`, have `claudeWorker` pass `--settings` with an `env` entry that sets
      `BASH_DEFAULT_TIMEOUT_MS` and `BASH_MAX_TIMEOUT_MS` to 1500000 (25 minutes), derived from
      `TOOL_SILENCE_MS`, the longest a worker may be silent while a tool runs, so that the limit
      stays below it.
- [x] 1.3 In `src/execute.ts`, have `claudeWorker` keep the text of every `result` event, and have
      `execute`, and the loop's record of a run that threw, use all of it as the transcript. A
      worker that exits non-zero, having reported nothing but errors, leaves no transcript: the last
      error stays the failure reason, and the transcript of an earlier run is not replaced.
- [x] 1.4 In `src/execute.ts`, have `claudeWorker` join the refused calls of every `result` event, in
      order, leaving out a call whose `tool_use_id` is already listed, so that the run's record holds
      them all, with the setting that would permit each.
- [x] 1.5 In `src/execute.ts`, keep, for each result before a worker's last, whether it stated an error,
      and give a run that changed nothing an `explanation`: the text of every result that states no
      error.
- [x] 1.6 In `src/handoff.ts`, have the handoff for a run that changed nothing quote that `explanation`
      after Igor's own lines, and cut it where it is longer than 4,000 characters. Put a zero-width
      space after the `<` of each `<!--`, so that no marker is recognized. Remove `declineReason` from
      `src/loop.ts`: it picked the one paragraph of the report that the handoff used to hold. The
      handoff opens with this line, here for a role named `triage`. Its second sentence is there only
      where a person handed the item over:

      ```text
      **triage** looked into this and released it. To have it try again, add the `igor:triage` label again.
      ```

      The line that introduces the quotation, with an empty line after it, is the first of these two, or
      the second where the report is cut:

      ```text
      Its report:
      The start of its report, which is too long to post whole:
      ```
- [x] 1.7 In `src/execute.ts`, give a run whose worker abandoned a merge conflict an `explanation` too,
      and have its handoff quote that after Igor's own lines, which still open with Igor's reason. The
      handoff for any other failed run quotes nothing.

## 2. Tests

- [x] 2.1 In `test/execute.test.ts`, write one test for each scenario of *The worker is told to
      check its own change*, tagged with that scenario, and one that the whole text of 1.1 is there.
      The conflict test reads the system prompt that a run resolving a conflict gives its worker.
- [x] 2.2 In `test/execute.test.ts`, write one test for each scenario of *A worker's command has
      time to finish in the foreground*, *The transcript holds every result a worker gave*, *A
      failed worker's errors are no transcript*, *The last result describes how a run ended* and *A
      run's refused calls come from every result*, tagged with that scenario.
- [x] 2.3 Adam runs this, which takes 11 minutes, to check that the 25-minute limit of task 1.2 keeps
      a command in the foreground past both of Claude Code's own limits (2 minutes for a command
      given no limit, and 10 minutes as the longest limit a command can be given), and that it
      overrides a repository whose own settings say 5 seconds. It prints `PASS` or `FAIL`. The
      script prints its text in two parts so that `grep` finds only its output, never its source:

      ```sh
      cd "$(mktemp -d)" && mkdir .claude
      echo '{"env":{"BASH_DEFAULT_TIMEOUT_MS":"5000"}}' > .claude/settings.json
      echo 'import time; time.sleep(660); print("slow check", "finished")' > slow.py
      claude -p 'Run this command in the foreground, with no timeout of your own, and then repeat its output: python3 slow.py' \
        --settings '{"env":{"BASH_DEFAULT_TIMEOUT_MS":"1500000"}}' --allowed-tools 'Bash(python3 slow.py)' \
        --model haiku --output-format stream-json --verbose < /dev/null > run.ndjson
      if grep -q 'slow check finished' run.ndjson &&
        ! grep -qE 'moved to the background|running in background|"run_in_background": ?true' run.ndjson
      then echo PASS; else echo "FAIL: see $PWD/run.ndjson"; fi
      ```
- [x] 2.4 In `test/handoff.test.ts` and `test/loop.test.ts`, write a test for each scenario of *A
      handoff with nothing changed quotes the worker's report*, *A failed run quotes only an abandoned
      conflict*, *A very long report is cut, and the handoff says so* and *Igor never obeys or
      recognizes quoted words*, tagged with that scenario.

## 3. Docs

- [x] 3.1 In `README.md`, after "Patterns it cannot state plainly are shown as written.", add:

      ```text
      Where there are commands, the prompt also tells the worker to run those that test or lint the
      code before it finishes, to fix what its change broke, and to say what it ran and what still
      fails. Igor does not run them itself.
      ```
- [x] 3.2 In `README.md`, after the text of 3.1, say that a command can run in the foreground for 25
      minutes, and that the worker can ask for less time there but not for more, whatever the worked
      repository's own settings say.
