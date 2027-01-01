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

- [x] 1.2 In `src/execute.ts`, have `workerEnv` set `BASH_DEFAULT_TIMEOUT_MS` to 1500000 (25
      minutes), derived from `TOOL_SILENCE_MS`, the longest a worker may be silent while a tool
      runs, so that the limit stays below it.

## 2. Tests

- [x] 2.1 In `test/execute.test.ts`, write one test for each scenario of *The worker is told to
      check its own change*, tagged with that scenario, and one that the whole text of 1.1 is there.
      The conflict test reads the system prompt that a run resolving a conflict gives its worker.
- [x] 2.2 In `test/execute.test.ts`, write one test for each scenario of *A worker's command has
      time to finish in the foreground*, tagged with that scenario.
- [ ] 2.3 Adam runs this, which takes 11 minutes, to check that `BASH_DEFAULT_TIMEOUT_MS` keeps a command in the
      foreground past both of Claude Code's own limits: 2 minutes for a command given no limit, and
      10 minutes as the longest limit a command can be given:

      ```sh
      cd "$(mktemp -d)" && echo 'import time; time.sleep(660); print("slow check", "finished")' > slow.py
      BASH_DEFAULT_TIMEOUT_MS=1500000 claude -p 'Run this command in the foreground, with no timeout of your own, and then repeat its output: python3 slow.py' \
        --model haiku --output-format stream-json --verbose --allowed-tools 'Bash(python3 slow.py)' < /dev/null > run.ndjson
      grep -cE 'moved to the background|running in background|run_in_background' run.ndjson
      grep -c 'slow check finished' run.ndjson
      ```

      It passes when the first count is 0 and the second is at least 1.

## 3. Docs

- [x] 3.1 In `README.md`, after "Patterns it cannot state plainly are shown as written.", add:

      ```text
      Where there are commands, the prompt also tells the worker to run those that test or lint the
      code before it finishes, to fix what its change broke, and to say what it ran and what still
      fails. Igor does not run them itself.
      ```
- [x] 3.2 In `README.md` and in `docs/architecture.md` §6.3.2, name the time limit among what the
      worker's environment holds.
