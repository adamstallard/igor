## 1. The instruction

- [x] 1.1 In `src/execute.ts`, have `workerSystemPrompt` put this text after the list of commands,
      with a blank line between, only where the role has `commands`. Conflict resolutions get the
      same system prompt, so `conflictPrompt` does not change. Use the text word for word.

      ```text
      Once you have made your change, run those of the commands above that test or lint the code,
      if any do, and wait for each to end. Where the whole test suite is slow and the commands let
      you pick tests, run only those your change affects. Fix what your change broke and run them
      again, but do not fix a failure that was there before your change, or edit a file you were
      told not to touch. Do not keep trying a command that is refused or is stopped before it ends.
      Near the start of your final message, say what you ran, what still fails and whether your
      change caused it, and what you could not run.
      ```

- [ ] 1.2 #140 adds a function, `commandLines`, that lists the commands for this prompt and for the
      prompt of a worker that only answers a mention, which changes nothing. If #140 has merged
      when this is built, add the text in `workerSystemPrompt`, not in `commandLines`.

## 2. Tests

- [x] 2.1 In `test/execute.test.ts`, write one test for each scenario of *The worker is told to
      check its own change*, tagged with that scenario, and one that the whole text of 1.1 is there.
      The conflict test reads the system prompt that a run resolving a conflict gives its worker.
- [ ] 2.2 If #140 has merged, test that the prompt its `answerSystemPrompt` returns for a role with
      `commands` lacks the text.

## 3. Docs

- [x] 3.1 In `README.md`, after "Patterns it cannot state plainly are shown as written.", add:

      ```text
      Where there are commands, the prompt also tells the worker to run those that test or lint the
      code before it finishes, to fix what its change broke, and to say what it ran and what still
      fails. Igor does not run them itself.
      ```
