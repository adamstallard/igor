## 1. Reading the log

- [x] 1.1 Give every probe row an identifier unique to it, and have a void row name the probe
      row it ends
- [x] 1.2 Make `probeRunning`, which answers for one condition key, return the probe row that holds
      the condition's scope. That row's hold stops new claims in the scope, save its own probe item,
      and new bids there, and nothing else, until the row ends (test: *A held scope stops claims and
      bids, nothing else*). There are two cases. Where an earlier cooldown has an unended probe row,
      the row is the first such in storage order (task 1.4a). Otherwise it is found among the probe
      rows of the current cooldown, those whose named occurrence row (task 2.13) is the current
      cooldown's occurrence row or the other meeting run row counted as the same recurrence (task
      2.14): the first of them, in storage order, that has not ended by any of the ends *What ends a
      probe row* lists, among them its lapse and its condition clearing other than by a probe run,
      as by a new discriminator. After a clear without a probe, read as ended every probe row naming
      an occurrence row from before the clear, whenever it landed. Once a row in the log records the
      clear, such a probe row stays ended even if the condition reopens. Before that, `conditionOf`
      on `main` finds a clear by comparing the discriminator the scope yields now, its `current`
      argument, with the one the condition was observed against, so if the old discriminator
      returns, read the row as if there had been no clear, and write no row for it. Read storage
      order as each partition's line order, earlier days first, and accept that it can differ from
      the order the store accepted the rows at midnight, where a row stamped before midnight can be
      accepted after a row already in the next day's file. This replaces the walk that answers from
      the newest probe row. Tests, the first two for a clear without a probe that ends a row before
      and after it lands: *A probe row holds nothing once its condition clears without a probe*, *A
      probe row that lands after a clear without a probe holds nothing*, *A probe row ended by a
      clear stays ended when its condition reopens*, *An old credential returns before any row
      carries the new one*, *An old credential returns once a row carries the new one* and *Storage
      order, not stamps, picks the deciding row*
- [x] 1.2a Build the lapse, which ends the probe row of an Igor that died. `probeRunning` reports an unended probe row as stale where its
      newest stamp, the row's own or that of a keepalive row naming it, is more than
      `PROBE_LAPSE_MS` old by the reader's clock; the constant is new, 20 minutes, in
      `src/conditions.ts`. A stale row still holds the scope: no row's age ends it. `probe` in
      `src/wiring.ts` reads the log each cycle to see whether a probe is due, whether or not it
      then bids; where that read shows the scope held by a stale row, it appends a void row
      naming that row,
      except in two cases: this Igor is still
      working the row's item; or the row is another Igor's, and the clock check of task 2.7 finds
      this Igor's clock more than 2.5 minutes off GitHub's. The row has lapsed once a read shows that void row as its end.
      `probeRunning` no longer uses `SWEEP_AFTER_MS`, which goes on sizing the tree sweep alone.
      Tests: *An Igor working a probe item does not void its own row*, *A dead Igor's row lapses once
      another Igor voids it*, *A stale row holds its scope
      until a void row lands*, *Two Igors void one stale row*, *A row whose keepalives all fail
      lapses while its run goes on*, *A reader's clock within the skew does not lapse a live
      row* and *A role's intervals leave the probe lapse bound unchanged*
- [x] 1.2c Keep a probe row alive: from the append of a probe row in a bid
      until a run row or a void row naming it lands, or its Igor gives up on appending that run or void row, append a keepalive row naming it every `KEEPALIVE_MS`, 5 minutes, a constant beside
      `PROBE_LAPSE_MS`, each within the append deadline, on every path that appends a probe row or
      runs its item: both loops in `src/serve.ts`, the claim, catch-up and cycle paths in `src/cli.ts`, and the
      run in `src/loop.ts` and `src/execute.ts`. Try a failed keepalive append again within the
      interval, and go on with the bid or the run whatever those appends do. A keepalive row
      spends nothing, settles nothing and brings no ended probe row back, so spend attribution and
      `conditionOf` skip it, and `probeRunning` reads nothing of it but its stamp. Tests: *A probe
      run longer than the lapse bound keeps its row*, *A failed keepalive is tried again before
      the next is due*, *A keepalive row settles and spends nothing* and *A keepalive after a
      lapse revives nothing*
- [x] 1.2b In `listPartitions` in `src/state.ts`, read the state branch's ref uncached, then list
      the log's day partitions from the tree of the commit that ref names, through the Git trees
      API, in place of the contents API, which lists at most 1,000 entries in a directory. A tree
      answer marked `truncated` counts as unreadable, so the read fails whole, as `src/github.ts`
      already refuses a truncated tree. Test: *A log of more than 1,000 partitions is listed
      whole*
- [x] 1.3 A void row ends only the probe row it names, wherever the void row lands; a probe item's
      run row carries the identifier of each probe row by which the Igor running the item took it,
      and can end no other probe row. Every row the run writes, at any of its steps, carries those
      identifiers. For each probe row, `conditionOf` takes the first of the run's rows after it in
      storage order as that probe row's run row; no other row of the run can end that probe row. The
      run's other rows, any filed ahead of the probe row included, end nothing and count toward the
      condition as nothing, whether or not the condition has cleared since. Tests: *A probe run's
      later meeting row starts no cooldown* and *A probe run's later row filed after a clearing
      judgement counts as nothing*
- [x] 1.3a In `conditionOf`, take a probe row's one end as the first in storage order of a run row
      filed after the probe row and a void row naming it, whichever Igor appended that void row.
      Keep no record of what an earlier read showed: another end that *What ends a probe row* lists
      counts only while the log holds neither row. One end is excepted: a clear without a probe can
      be the end whether or not the log holds either row, as task 1.2 says. A run row settles for
      that probe row, meeting or clearing its condition and counting in its cooldown, only where it
      is that end. No stamp is read to find the end. Tests: *A run row after a void row naming its
      probe row settles nothing*, *A run row that is its probe row's end settles*, *A run row after
      a lapse settles nothing*, *A run row filed late ahead of the void row is its probe row's end*,
      *A run row that lands after another end was read is the end* and *A run row that lands before
      any void row settles*
- [x] 1.4 Expose, beside `conditionOf`, which probe row holds the scope, so the caller can tell
      whether it is its own
- [x] 1.4a An unended probe row of an earlier cooldown holds the scope for its key until it ends by any of the ends *What ends a probe row* lists, even after a later occurrence lands: task 1.2 finds it as
      the row holding the scope, task 1.4 exposes it, and no probe row of the new cooldown
      decides, so none of its probe items is taken or judged meanwhile. Tests: *A probe row of
      an earlier cooldown holds the scope after a later occurrence*. A probe is due only while
      its cooldown has passed, no probe run row of the cooldown has met the condition or
      counted as clearing, and no probe row holds the scope, and an Igor bids only for a probe that its own read of the log shows as due. Tests: *A probe
      held by an earlier cooldown's row is not due* and *A probe is due once its cooldown passes
      with nothing holding the scope*
- [x] 1.5 Make `readLog` cache only partitions older than the reader's yesterday, so every read
      of the log shows a void or run row accepted late into yesterday's partition, and correct
      the comment on `readLog` in `src/state.ts`, which says a past day's partition never
      changes, and `docs/architecture.md`, which says a past day is read once per process. The change in
      pull request #173 does two things for a single read of the log, in its task 4.3: that read
      skips `readLog`'s cache from the reader's yesterday on, and it fails on a day file it
      cannot read. Here every read does the first by this task and the second by task 2.3, so
      whichever of this change and #173 is built second finds that work done

## 2. Taking the probe

- [x] 2.1 After appending its probe row, the bidding Igor waits the probe settle interval, reads the log
      again, and goes on only where its own row decides: the row holding the scope, of the current
      cooldown, with no earlier cooldown's probe row unended. Where its row belongs to an earlier
      cooldown, because a later occurrence row landed before its reread, it voids it and takes no
      item. Where, by the time of its reread, the condition has cleared without a probe since the
      occurrence row its own probe row names, it voids its row and takes no item, whether or not the condition has reopened
      since. Test: *A probe row that lands after a clear without a probe holds nothing*. An item that
      would probe several keys bids for them one at a time, in key order, appending the next key's row only
      once the previous one decides, and is taken only where its row decides for every key; change
      `probe` in `src/wiring.ts`, which appends every key's row at once
- [x] 2.2 Give a probe row's append and a keepalive's append, and no other append, a deadline of 30 seconds, task 4.1's
      figure, that bounds the whole append, and retry no probe row's append, and set the probe settle
      interval to the longer of twice that deadline and the deadline plus 5 minutes, which is 5
      minutes 30 seconds. Test: *The probe settle interval is 5 minutes 30 seconds*
- [x] 2.3 Where the list of partitions or any partition's read fails, fail the whole read in 2.1,
      so that the bidding Igor voids its rows. Never return a shorter log that looks
      whole. Task 1.5 makes `readLog` read every partition from yesterday on fresh, so this
      task adds only the failure
- [x] 2.4 Every path that appended a probe row and takes no item appends a void row naming it: a
      row that does not decide, a row that decides for one key and not another, a read that
      fails, and a lost claim. The code already voids on a lost claim
- [x] 2.5 A probe-row append that throws or passes its deadline takes no item, and appends a void
      row naming the row it tried to write
- [x] 2.6 Apply 2.1 to 2.5 on every path that takes an item as a probe: both loops in `src/serve.ts`, and the claim, catch-up
      and cycle paths in `src/cli.ts`
- [x] 2.7 In `src/state.ts`, keep the `Date` header of the latest GitHub response and the Igor's
      clock reading when it arrived, and compare the two before each bid in `probe` in
      `src/wiring.ts`, before each keepalive append that task 1.2c adds, before each void row task
      1.2a appends for another Igor's probe row, and before each judging read in task 2.9's
      judgement. Beyond 2.5 minutes apart, bid for no probe, append no keepalive, void no probe
      row but the Igor's own and judge no cooldown, and write to the process's output, not the
      execution log, how far off the clock is. The 2.5 minutes are a constant in code. Tests: *An
      Igor whose clock is 3 minutes off bids for no probe*, *An Igor whose clock is off voids no
      other Igor's row*, *An Igor whose clock is 3 minutes
      ahead judges no cooldown*, *An Igor whose clock steps back during a probe run stops its
      keepalives* and *An Igor whose clock is 1 minute off bids as usual*
- [x] 2.8a A run row that lands after its cooldown's judgement row changes no verdict and starts no
      cooldown, even where it becomes its probe row's end; where two judgement rows differ, take the
      first in storage order. Tests: *A run row filed late after the judgement changes no verdict* and
      *Two judgement rows that disagree*
- [x] 2.8b When any cooldown of a condition passes, choose as the probe the next item the scope would
      take other than the item in work when the condition opened, except as task 2.8d says. Read that
      item from the `item` of the row that opened the condition. Do not read it from the current
      cooldown's occurrence row: from the second cooldown on, that row's `item` is the last probe's,
      which the next probe may take again.
      Test: *The probe skips the item in work when the condition opened*
- [x] 2.8d Let `igor serve` and `igor run` probe with the item in work when the condition opened, where
      it is the only item they could take. Each passes over an item that was in work when a condition
      now due opened. At the end of the cycle it comes back to the first such item, unless the plan
      chose some other item to claim or catch up. The plan chooses an item that passes every check
      before a claim, triage included, so those are the items that count as available. An item left
      untriaged by the cycle's cap does not count: the cap could leave out the same items every cycle. `igor run --claim` looks for no other item, so it never probes with
      this one. Tests: *The only item an Igor could take may be the probe*, *An Igor told to work the
      item that opened the condition does not probe with it*, *Two items that each opened a condition do
      not bar each other*, and one in which the Igor takes another item whose worker cannot start, and
      does not then come back to the item it passed over
- [x] 2.8c Where an Igor reads that an item's role or seat is stopped before it has started the
      item's worker, start no worker and write no run row. Hand the item off, give the claim back and
      void its probe row if it has one. Test: *An item whose worker has not started has no run under way*
- [x] 2.9 Judge a cooldown's probe outcome, once every probe row of that cooldown in the log has ended
      and the wait of tasks 2.10 and 2.12 has passed: the condition clears where at least one probe run counts as clearing and none meets it, and stops the scope
      for the next cooldown, longer than the judged one up to the cooldown ceiling, where one meets it. A meeting run's row that lands
      first is a new occurrence, and must not make the other probe items read as runs already under
      way. Today `conditionOf` lets whichever probe item's run row landed last win. Tests: *A
      meeting probe run outweighs a clearing one*, *A meeting run that lands first still outweighs a
      clearing one* and *A clearing run does not clear while another probe row is open*
- [x] 2.10 Once an Igor has read a probe run row of a cooldown that met the condition or
      counted as clearing, have it bid for no further probe in that cooldown, and judge the cooldown's probe items no sooner than task
      2.12 allows. Never reopen a judgement: a probe row given up before
      the judgement takes no item, even where that row lands after the judgement. Tests: *A probe item still running is judged with the others*, *No bid follows a settling run row* and *A probe row given up before judging leaves the judgement*
- [x] 2.11 The Igor that judges appends a judgement row of a new kind, naming the condition key,
      the occurrence row that started the cooldown, the verdict and every probe row of the cooldown its read showed. `conditionOf` takes the
      verdict from the first judgement row of the cooldown in storage order, and treats a probe
      row of the cooldown that row does not list as ended. An Igor that finds no judgement row,
      with the cooldown ready to judge, judges it, so a failed or given-up append is written again
      at the next read. Tests: *A judgement row lists the probe rows it judged*, *A probe row that lands after the
      judgement row is given up*, *A judgement row that fails to land is written again* and *Two judgement rows for one cooldown
      agree*
- [x] 2.12 Judge only from a fresh read through task 1.5's `readLog`, made at least a probe
      settle interval, by the judging Igor's clock, after its first read that showed a probe run row of the cooldown that met the condition or counted as clearing, and judge nothing from it where task 2.3's read would
      fail. Tests: *A judging read shows a probe row landed before it*, *A read before the probe
      settle interval judges nothing* and *A judging read that fails judges nothing*
- [x] 2.13 A probe row names the occurrence row its bid read as current, and belongs to that
      occurrence's cooldown whatever its storage order. `conditionOf` takes each probe row's
      cooldown from the occurrence row it names, not from where it sits after the last
      occurrence, both to pick the deciding probe row and to judge and list probe rows.
      Tests: *A probe row filed after a new occurrence stays in its own cooldown*
- [x] 2.14 Give every run row and `check` row an identifier unique to the row when it is
      written, in the append path every writer shares. Rows other changes add carry one too: #175's
      further `check` rows, beside those `serve`'s App-credential check already writes, and #173's
      run rows; on `main` a `SpendRecord` (`src/budget.ts`)
      carries `at`, `kind`, `seat`, `role`, `costUsd`, `cures`, `denials`, `tokenFingerprint`,
      `workerless`, `item`, `key`, `met`, `discriminator` and `void`, and no identifier. A probe
      row names its occurrence row by the identifier this task adds. Where two probe run rows of
      the cooldown they are probes of meet the condition, the first in storage order is the occurrence row
      starting the next cooldown, the two count as one recurrence, and a probe row naming either
      counts in the cooldown the occurrence row starts. Tests: *A run row and a check row carry
      identifiers*, *A probe row names its occurrence row's identifier*, *Two meeting run rows at
      midnight start one cooldown* and *A meeting run row accepted late ahead of the occurrence
      row replaces it*. `conditionOf`'s lookup of the occurrence row a probe row names accepts
      whatever row started the cooldown, including a `check` row or the run row that opened the
      condition, not only a later meeting run row. Test: *The row that opens a condition is its
      first cooldown's occurrence row*
- [x] 2.15 For a condition that clears by a probe item, count toward it, while it stops its scope,
      only a probe item's run row that is its probe row's end. Two kinds of row clear it at once,
      as a clear without a probe, ending the condition's probe rows: a row carrying a new
      discriminator, and a row that another requirement says clears it at once. No requirement of
      this change names a row of the second kind. #143 names one: the row recording that its
      check of a seat's token got a `rate_limit_event`, the stream event reporting the seat's
      usage, which #143 takes as showing that the provider accepted the credential. So
      `conditionOf` asks one function in `src/conditions.ts` whether a row clears at once; a
      later change extends that function, and a test can replace it. The row that clears the
      condition is a clearing judgement row or a row that clears at once. Every other row filed
      in storage order after the row that stopped the scope and before that clearing row counts
      as nothing: no verdict, no settling, no cooldown. Such rows are a run's row whose append
      raced the stop, and each `check` row, or row of #143's token check, that does not clear at
      once, as where the token was refused. `conditionOf` reads the rows filed after the
      clearing row by the rules it applies on `main`. Tests: *A run's row whose append raced the
      stop counts as nothing*, *A check row that clears nothing counts as nothing* and *A token
      check inside a stop clears at once or counts as nothing*, the last with a stand-in row
      that the replaced function says clears at once
- [x] 2.16 In the run path in `src/loop.ts` and `src/execute.ts`, end a run under way once a
      read of the log shows its role or seat stopped by a condition that clears by a probe item. Let
      the run go on where it is that condition's own probe item and its probe row has not ended. Stop its
      worker and end the run by the path a run that cannot go on already takes: the handoff
      composed by `composeHandoff` in `src/handoff.ts` with no model call, giving the reason (a
      stop, or the failed read of task 2.18), and the release of the claim. Make `shouldDefer` in `src/deferred.ts` return false for a handoff whose reason is a stop or
      the failed read of task 2.18, so that the item is a candidate again once the scope takes
      items. Neither cause lies with the item: the first is a condition on the Igor's role or
      seat, the second the Igor's own failure to read its log. Publish no more of the run's
      work: no push, pull request, review request, label or comment that carries the work. Write the run's row as for
      any run, with its cost and outcome, and set on it a new field of `SpendRecord`, `stopped`.
      The row carries the identifiers of the run's probe rows, as task 1.3 has every row of a
      run do, so it ends them. In `conditionOf`, a row with `stopped` set neither meets nor
      clears any condition, whatever else it carries. A condition that does not clear by a probe
      item ends no run. Tests: *A run under way when its role stops ends as a handoff*, *A probe
      item's run goes on through the stop*, *Another condition's probe item ended by a stop
      settles nothing* and *A condition that takes no probe ends no run*
- [x] 2.17 While a run is under way, read the log afresh at least once per keepalive interval,
      the constant of task 1.2c, and end the run as task 2.16 says where the read shows a condition stopping its role or seat. A
      probe item's run may make this read alongside each keepalive append. Where a read fails, let
      the run go on, and read the log again within one keepalive interval of the failed read. Tests: *A stop is read within a keepalive
      interval* and *A failed periodic read leaves the run going*
- [x] 2.18 Just before each write by which a run publishes its work, read the log afresh and,
      where it shows a condition that clears by a probe item stopping the run's scope, or the read
      fails, do not make that write, and end the run as task 2.16 says. Put the read in one place
      that every such write passes through. In the code on `main`, those writes are pushes, pull requests, review requests, labels and the comments that carry a run's work. The handoff and the
      release of task 2.16 do not pass through it. A write already made is not undone. Tests: *A
      stop that lands before the push stops the push*, *A failed read before a write ends the
      run as a handoff*, *A write made before the stop is read stays made* and *The handoff of a
      run a stop ends waits on no read*
- [x] 2.19 In `probeRunning` and `conditionOf`, where the row a probe row names as its occurrence row
      neither starts a cooldown nor counts in one, end the probe row, settling nothing, if the log
      has no run or void row for it; a run or void row of such a probe row is its end, whether it landed before
      or after a read showed the occurrence row undone. Where that end is a run row that met the
      condition, it opens the condition at its own place in storage order and starts a new cooldown,
      unless the condition is already open there, where it counts as nothing. Where a meeting
      row filed late ahead of a probe row's occurrence row takes its place as the occurrence row of
      the cooldown it started, the probe row is not ended: it counts in the replacement's cooldown.
      Tests: *A probe row ends when a row filed late undoes its occurrence row*, *A meeting probe run
      row that stands opens the condition again*, *A meeting probe run row that lands later opens the
      condition too*, *One such run row is enough* and *A second meeting run row counts as nothing*
- [x] 2.20 Leave the Igor-scoped App-credential condition out of every rule for conditions
      that clear by a probe item, so the `check` row that `appCredential` in `src/wiring.ts`
      writes still clears it. Test: *An accepted App credential
      clears its condition*
- [x] 2.21 Set `stopped`, the field of task 2.16, also on the row of a run that ended because a
      person stopped its item. Set it in one place in `src/loop.ts`, wherever `runItem` returns its existing
      outcome `stopped` for a run that has a row to write. That covers a run whose worker was killed and whose
      working tree then could not be read, for which `runItem` builds a result of its own. As in
      task 2.16, the row carries the identifiers of the run's probe rows, so it ends them, and
      `conditionOf` counts it as nothing. The handoff and the change to `shouldDefer` in task 2.16
      are not for such a run: as on `main`, its Igor answers the person with a comment saying it
      stopped, gives the claim back, and leaves the item alone for the
      wait `work-claiming` sets after a person's stop. Tests:
      *A probe item a person stops settles nothing* and *A run a person stops leaves a condition's
      count as it was*
- [x] 2.22 Where the model never answered a run's worker, count the run as nothing toward each
      condition that did not recur in it. This holds for a probe's run and any other, and however the
      worker ended. In `src/execute.ts`, set `unanswered` on the `ExecutionResult` where a worker was
      started and nothing shows an answer from the model: no assistant message in the stream, save
      those `claude` writes itself, which name the model `<synthetic>`; and no model and no cost above
      zero in the final event. Set it in `spend`, which every result of `execute` passes through. Set
      it in `standIn` in `src/loop.ts` too, which builds the result where the model never answered the
      worker, the worker returned, and `execute` then threw. A worker killed on a time limit leaves no
      final event, and one that gives up on a network error leaves one with a cost of 0 and an empty
      `modelUsage`. `recordExecution` writes the field to the row, `SpendRecord` in `src/budget.ts`
      declares it, and `exercisedNothing` in `src/conditions.ts` reads it, as it reads `workerless`.
      Tests: *A probe worker killed before the model answers settles nothing*, *A run the model never
      answered keeps the count of refusals*, *A worker that gives up before the model answers counts as
      nothing* and *A worker killed after the model answered can still clear a condition*

## 3. Tests

- [x] 3.1 Write a test of two Igors racing for one probe, which #226 describes as one bug-hunter
      wrote and deleted; check it fails on `main`, then make it pass
- [x] 3.2 One test per scenario in the change's three deltas, `stuck-conditions`, `role-config` and
      `work-claiming`, with its `@scenario` tag. A scenario that already has a tagged test on `main`
      needs no second one. The five scenarios of *A condition that recurs stops the affected scope from
      taking new work* get none either. They are on `main` already, and this change alters nothing they
      check. `openspec/spec-trace-baseline.txt` lists the scenarios that CI lets go without a test, and
      they are among them
- [x] 3.3 Build the test of *A probe item a person stops settles nothing* from the one in the body
      of [#282](https://github.com/adamstallard/igor/issues/282). That test has two cases, and the
      one where a person stops the probe item fails on `main`. Adapt it to this change: a clock the test controls, since a bid
      now waits 5 minutes 30 seconds; rows that carry their identifiers; and a check of each
      result the scenario lists
- [x] 3.4 Build the tests of task 2.22 from #282's test too, with no person stopping anything. Have
      the fake `claude` print one `init` event and then do one of four things: print nothing more, so
      that the limit on silence kills it; repeat that event, so that the limit on the whole run does;
      print the `<synthetic>` message and the final event of a network error, and exit 1; or print an
      answer from the model and then nothing more. Shorten both limits for the test. Use each
      case in two tests. In one it is the probe item, and the credential of the item after it is
      refused. In the other it is an ordinary run between a second refusal and a third. In the first
      three cases the last refusal of each test stops the seat; on `main` it does not. In the fourth it
      does not here either, since the model's answer shows that the credential works

## 4. Coordination and measurement

- [x] 4.1 Measure how long an append to the state branch takes, including any retry, to choose the
      append deadline. The deadline is 30 seconds and the probe settle interval 5 minutes 30
      seconds; the Rationale entry for *A probe's append deadline and probe settle interval are
      fixed in code* in `openspec/specs/stuck-conditions/decisions.md` holds the measurement and
      the reasoning
- [x] 4.2 Measure whether a read through GitHub's contents API returns every write another client
      has landed, which the reread relies on. It does, in 60 of 60 trials; the
      Rationale entry for *An Igor's reread after its probe row lands is fresh, in storage order* in
      `openspec/specs/stuck-conditions/decisions.md` holds the measurement and its limits
- [x] 4.3 Check that a live probe row cannot lapse. With a keepalive due every 5 minutes, and a
      failed one tried again before the next is due, the stamps of a row whose Igor keeps it alive
      are at most 10 minutes apart, and the newest lands within the 30-second append deadline; with 5 minutes of clock
      skew a reader sees it at most 15 minutes 30 seconds old, under the 20-minute lapse bound by
      4 minutes 30 seconds. The Rationale entry for *An Igor keeps its probe row alive until the
      row ends* in `openspec/specs/stuck-conditions/decisions.md` holds the reasoning, and TLC
      checks it in whole minutes, leaving out the 30 seconds, in `ProbeClaimStampLive.cfg`. The
      20-minute lapse bound does not grow with the keys an item bids on or the steps its run takes
- [ ] 4.5 At archive, move this change's `model/` directory to `openspec/specs/stuck-conditions/model/`, where spec-check
      keeps a capability's models, and point `.github/workflows/tla-probe-claim.yml` at it in
      place of the archived change's path it watches today
