## 0. Order

- [ ] 0.1 Build this change on code that holds `redactedStart` in `src/redact.ts` (#217) and the
      `content` argument of `recordExecution` (#220), since it uses both. Archive it after both.

## 1. Measure

- [x] 1.1 On a real `claude -p --output-format stream-json --verbose` run, measure which results
      carry `is_error`, and what marks a result that comes back before its call's work ends. The
      answers are under *An entry says whether its call failed* in
      `openspec/specs/task-execution/decisions.md`.

## 2. Collect

- [ ] 2.1 In `execute`'s `onEvent` (`src/execute.ts`), before its early return, add an entry for
      each `tool_use` block, and complete it from the `tool_result` block with the same id. An
      event's `parent_tool_use_id` is the id of the call that started the subagent. Keep the last
      1,000 entries and count the rest.
- [ ] 2.2 Take an entry's input from the one field that the spec's list gives the tool: `command`,
      `file_path`, `notebook_path` or `pattern`. Claude Code gives `file_path` and `notebook_path`
      as absolute paths, so make the path of a file in the working tree relative to the tree. Then
      pass the input through `redactedStart` with the limit of 1,000.
- [ ] 2.3 Record a call as neither failed nor not where its result is not an error and came back
      before the call's work ended. Recognise a `Monitor` call by the tool's name. For any other
      tool, look in the event's `tool_use_result`: it holds a `backgroundTaskId` for a command in the
      background, whether the worker started it there or Claude Code moved it there, and
      `isAsync: true` for a subagent. Do not update the entry from the `task_notification` event that
      comes when the work ends, because an entry records only the call's own result.
- [ ] 2.4 Return the entries on the `ExecutionResult` of every path that started the worker,
      including the one where the worker was killed or threw.

## 3. Write

- [ ] 3.1 In `recordExecution`, write the log through `writeState` before the run's row. Catch a
      failed log write, and report it as `could not write the action log of <item id>`. Name the
      log's path in the row as `actions`, only where the write succeeded. Where `content` is
      `withhold`, write no log.
- [ ] 3.2 Give the row the same time that the log's path holds, by passing it as `at` in the record
      given to `appendRecord` (`src/state.ts`). Leave `appendRecord` choosing the day's file by the
      clock, so that a row written after midnight goes in the file of the day it is written.
- [ ] 3.3 Write the log in this shape. `in` is the `id` of the call that started the subagent. Leave
      out a field that has no value: `in` on a call of the worker's own, `input` on a call with
      none, `failed` on a call recorded as neither failed nor not, and `exit` where there is no
      code.

      ```json
      {
        "item": "github:acme/web#12",
        "url": "https://github.com/acme/web/issues/12",
        "role": "backend",
        "at": "2027-01-01T09:30:00.123Z",
        "leftOut": 0,
        "calls": [
          { "id": "toolu_01A", "tool": "Read", "input": "src/cart.ts", "failed": false },
          { "id": "toolu_01B", "tool": "Agent" },
          { "id": "toolu_01C", "in": "toolu_01B", "tool": "Grep", "input": "applyDiscount", "failed": false },
          { "id": "toolu_01D", "tool": "Bash", "input": "npm test", "failed": true, "exit": 1 }
        ]
      }
      ```
- [ ] 3.4 In `docs/deployment.md`, where the state branch's files are listed, say that
      `transcripts/` also holds each run's action log.

## 4. Test

- [ ] 4.1 Write a test for each scenario in the spec delta, tagged with `@scenario`.

## 5. Before archiving

- [ ] 5.1 Look for an open issue that asks whether to withhold the transcript and the action log of
      an item whose tracker, such as Linear, is private. File one if there is none. Put the issue's
      number, found or filed, in this task.
