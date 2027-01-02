# Tasks

## 1. What ended a run

- [x] 1.1 In `src/loop.ts`, mark a run as ended by a call that got no answer. Two things must both hold
      for the mark: a call to the tracker or the code host threw the error that ended the run, and
      `unanswered` in `src/claiming.ts` says that error is no answer. To know which call threw, wrap the tracker and
      the code host that `runItem` passes to `execute`. `unanswered` takes an error with no HTTP
      status as no answer, so never pass it an error that another call threw, such as one for a full
      disk
- [x] 1.2 Where an error ended the run, set `surfaceFailed` only where that mark is set, in the claimed-run
      handler and in `takeClaim`, as
      *Two runs in a row that the surface failed stop a cycle* requires. Set it too for a run that
      finished but whose release got no answer, as today. Correct the comments on `surfaceFailed` in
      `ItemRun` and on `abandon` in `src/serve.ts`, which say that every throw counts
- [x] 1.3 In `src/worktree.ts`, when the clone in `CloneProvider.provision` or a `git fetch` in a
      tree fails, request `<repository URL>/info/refs?service=git-upload-pack` once, with a
      30-second limit and through the proxy that git would use, and report with the failure whether
      that request got an answer, by the same statuses as `unanswered`. Send no token: a private
      repository answers 401, which is an answer. A token mint before the clone is itself a call to
      the code host, so where the mint fails, its own error decides

## 2. The count

- [x] 2.1 Have every failed run that counts toward handing its item back (*Which failed runs do not
      count*) leave a run row, marked `failed: true`, before it gives its claim back. Where no worker started, the row is also marked `workerless`, holds no error
      text, and has `role:<role>:runs` in its `cures`. Add that key only as the row is written,
      never to the run's own `cures`, which decide what a handoff names and whether the item is
      deferred. Today a run that throws before its worker leaves no row, because `serve` and `igor
      run` record only a run with an `execution`. Give every run row a `run`, a random id that the
      run draws as it starts. A second copy of the row has the same id, so it cannot serve as the id
      unique to each row that #228 asks for
- [x] 2.2 Count with one function over the item's and role's run rows, in the order that
      `readLog` returns, except for the late rows of 2.3. Count the rows marked `failed`. Stop at the first
      row not marked `failed` whose run published or handed the item back deferred. Skip every other
      row, such as that of a budget handoff or of a run with another cure key. Once #217's code has
      merged, compare item ids as it redacts them
- [x] 2.3 Where the append of a run row fails, keep the row in the process, and append it before the
      next count for its item. The row of the run that has just failed is
      appended after the kept ones. Count only once all of them have landed, because a missing row could
      be that of a run that published. Another Igor's rows of later runs
      may land first, so mark a kept row `late` and leave its `at` at the time its run ended:
      - No condition observes a late row.
      - The count compares a late row with the others by `at`, not by its place in the log.
      - A late row ends a condition's probe (the one item tried to see whether the condition still
        holds) only where its run ended after that item was taken. Once #228's code has merged, a run
        row that names the probe ends it instead.

      Have `readLog` drop a run row whose `run` an earlier row already holds, so that neither this count nor
      `src/conditions.ts` counts a run twice
- [x] 2.4 Where `readLog` (`src/state.ts`) cannot fetch a day's file, it treats the day as empty. Have it
      report each such file, and where there is one, count nothing and say in the process's output
      that the Igor could not count
- [x] 2.5 Tests for each scenario of *Which failed runs do not count*, *A failed clone or fetch is
      checked with the host*, *What starts the count of failed runs again*, *Failed runs are counted
      from the execution log* and *An incomplete log hands nothing back*

## 3. The hand-back

- [x] 3.1 At a count of three or more, hand the item back through `handOffFrom`, and in the claim
      window (`takeClaim`) too, in place of the message that withdraws the claim. There the reason it posts is `it could
      not claim this item`, since a claim's error stays off the item (see `claimWithdrawn`). Save
      the deferral as `noteHandoff` does, only where the post landed, with the reason `failed <n>
      runs in a row`, which holds no error text
- [x] 3.2 The handoff's tail, in place of "It will try again next cycle". Only what follows the
      first sentence may be reworded:

      ```text
      It has failed <n> times in a row on this item, so it has stopped retrying. To have it try again, reply here, edit the item, or add the `igor:<role>` label
      ```

      For an item that a person handed to the Igor by adding its label, `relabelSentence`
      (`src/claiming.ts`) follows the first sentence instead. Where the code of #141 has merged, its
      sentence on how to restart a deferred item follows the first sentence in every case
- [x] 3.3 Tests for each scenario of *Three failed runs in a row hand the item back*, *What a
      failed run is*, *A third failed claim is handed back* and *Failed runs defer an item whoever is at fault*

## 4. The role's pause

- [x] 4.1 Check that, beyond 2.3's late rows, `src/conditions.ts` needs no change to open, probe and
      clear the condition from the rows of 2.1: it already counts a `workerless` run row toward a key the row holds, and
      toward no other. `serve` and `igor run` append a `void` row, which cancels a condition's probe,
      where a run has no `execution`. Have them do so only where the run left no run row
- [x] 4.2 `cureFor` of `role:<role>:runs` returns this text, which may be reworded:

      ```text
      whatever keeps role "<role>"'s runs from starting a worker, such as a full disk; the error of each run is in the log of the process that ran it
      ```

- [x] 4.3 Write each failed run's error to the process's own log
- [x] 4.4 Tests for each scenario of *Failed runs in a row pause their role*, *The key of failed
      runs is an exception to two rules* and *A run row written late opens and clears no condition*

## 5. Close

- [x] 5.1 Describe the count and the pause in `docs/architecture.md`
- [x] 5.2 `npm test` and `openspec validate pre-worker-breaker --strict` pass
- [x] 5.3 The pull request that carries the code closes #155
