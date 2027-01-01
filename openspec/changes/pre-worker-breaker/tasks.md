# Tasks

## 1. What ended a run

- [ ] 1.1 In `src/loop.ts`, mark a run as ended by a call that got no answer where two things hold: a
      call to the tracker or the code host threw the error that ended it, and `unanswered` in
      `src/claiming.ts` says that error is no answer. To know which call threw, wrap the tracker and
      the code host that `runItem` passes to `execute`. `unanswered` takes an error with no HTTP
      status as no answer, so never pass it an error that another call threw, such as one for a full
      disk
- [ ] 1.2 Set `surfaceFailed` from that mark alone, in the claimed-run handler and in `takeClaim`, as
      *Two runs in a row that the surface failed stop a cycle* requires. Set it too for a run that
      finished but whose release got no answer, as today. Correct the comments on `surfaceFailed` in
      `ItemRun` and on `abandon` in `src/serve.ts`, which say that every throw counts
- [ ] 1.3 In `src/worktree.ts`, when the clone in `CloneProvider.provision` or a `git fetch` in a
      tree fails, request `<repository URL>/info/refs?service=git-upload-pack` once, with a
      30-second limit and through the proxy that git would use, and report with the failure whether
      that request got an answer, by the same statuses as `unanswered`. Send no token: a private
      repository answers 401, which is an answer. A token mint before the clone is itself a call to
      the code host, so where the mint fails, its own error decides

## 2. The count

- [ ] 2.1 Have every failed run that counts leave a run row, marked `failed: true`, before it gives
      its claim back. Where no worker started, the row is also marked `workerless`, holds no error
      text, and has `role:<role>:runs` in its `cures`. Add that key only as the row is written,
      never to the run's own `cures`, which decide what a handoff names and whether the item is
      deferred. Today a run that throws before its worker leaves no row, because `serve` and `igor
      run` record only a run with an `execution`. Give every run row a `run`, a random id that the
      run draws as it starts. A second copy of the row has the same id, so it cannot serve as the id
      unique to each row that #228 asks for
- [ ] 2.2 Count with one function over the item's and role's run rows, newest first, in the order
      `readLog` returns them. Count the rows marked `failed`. Stop at the first
      row not marked `failed` whose run published or handed the item back deferred. Skip every other
      row, such as that of a budget handoff or of a run with another cure key. Once #217's code has
      merged, compare item ids as it redacts them
- [ ] 2.3 Where the append of a run row fails, keep the row in the process, and append it before the
      next count for its item. Count only once it has landed. Have `readLog` drop a run row whose
      `run` an earlier row already holds, so that neither this count nor `src/conditions.ts` counts a
      run twice
- [ ] 2.4 `readLog` (`src/state.ts`) reads a day's file that it could not fetch as empty. Have it
      report each such file, and where there is one, count nothing and say in the process's output
      that the Igor could not count
- [ ] 2.5 Tests for each scenario of *Which failed runs do not count*, *A failed clone or fetch is
      checked with the host*, *What starts the count of failed runs again*, *Failed runs are counted
      from the execution log* and *An incomplete log hands nothing back*

## 3. The hand-back

- [ ] 3.1 At a count of three or more, hand the item back through `handOffFrom`, and in the claim
      window (`takeClaim`) too, in place of the withdrawal. There the reason it posts is `it could
      not claim this item`, since a claim's error stays off the item (see `claimWithdrawn`). Save
      the deferral as `noteHandoff` does, only where the post landed, with the reason `failed <n>
      runs in a row`, which holds no error text
- [ ] 3.2 The handoff's tail, in place of "It will try again next cycle". Only what follows the
      first sentence may be reworded:

      ```text
      It has failed <n> times in a row on this item, so it has stopped retrying. To have it try again, reply here, edit the item, or add the `igor:<role>` label
      ```

      For an item that a person handed to the Igor by adding its label, `relabelSentence`
      (`src/claiming.ts`) follows the first sentence instead. Where the code of #141 has merged, its
      sentence on how to restart a deferred item follows the first sentence in every case
- [ ] 3.3 Tests for each scenario of *Three failed runs in a row hand the item back*, *What a
      failed run is*, *A third failed claim is handed back* and *Failed runs defer an item whoever is at fault*

## 4. The role's pause

- [ ] 4.1 Check that `src/conditions.ts` needs no change to open, probe and clear the condition from
      the rows of 2.1: it already counts a `workerless` run row toward a key the row holds, and
      toward no other. `serve` and `igor run` append a `void` row, which cancels a condition's probe,
      where a run has no `execution`. Have them do so only where the run left no run row
- [ ] 4.2 `cureFor` of that key returns this text, which may be reworded:

      ```text
      whatever keeps role "<role>"'s runs from starting a worker, such as a full disk; this process's own log holds each run's error
      ```

- [ ] 4.3 Write each failed run's error to the process's own log
- [ ] 4.4 Tests for each scenario of *Failed runs in a row pause their role* and *The key of failed
      runs is an exception to two rules*

## 5. Close

- [ ] 5.1 Describe the count and the pause in `docs/architecture.md`
- [ ] 5.2 `npm test` and `openspec validate pre-worker-breaker --strict` pass
- [ ] 5.3 The pull request that carries the code closes #155
