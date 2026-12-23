## 1. Reading the log

- [ ] 1.1 Give every probe row an identifier unique to it, and have a void row name the probe
      row it ends
- [ ] 1.2 Make `probeRunning`, which answers for one condition key, return the probe row that
      holds the condition's scope. That row's hold stops new claims in the scope, save its own
      probe item, and new bids there, and nothing else, until the row ends (test: *A held scope stops claims and bids, nothing else*). That row
      is the first unended probe row, in storage order, of an earlier cooldown, where such an
      unended row exists (task 1.4a); otherwise it is found among the probe rows of the current
      cooldown, those whose named occurrence row (task 2.13) is the current cooldown's
      occurrence row or the other meeting run row counted as the same recurrence (task 2.14): the
      first of them, in storage order, that has not ended by any of the ends *What ends a probe
      row* lists, among them its lapse and its condition clearing other than by a probe run, as
      by a new discriminator. A probe row naming an occurrence row that a later clear another
      way cleared has ended, whenever it landed, and stays ended though the condition reopens.
      Read storage order as each partition's line order, earlier days first, and accept that it
      can differ from the order the store accepted the rows at midnight, where a row stamped
      before midnight can be accepted after a row already in the next day's file. This replaces
      the walk that answers from the newest probe row. Tests: *A probe row holds nothing once its
      condition clears another way*, *A probe row that lands after a clear another way holds
      nothing*, *A probe row ended by a clear stays ended when its condition reopens* and
      *Storage order, not stamps, picks the deciding row*
- [ ] 1.2a The lapse 1.2 uses. `probeRunning` reports an unended probe row as stale where its
      newest stamp, the row's own or that of a keepalive row naming it, is more than
      `PROBE_LAPSE_MS` old by the reader's clock; the constant is new, 20 minutes, in
      `src/conditions.ts`. A stale row still holds the scope: no row's age ends it. `probe` in
      `src/wiring.ts` reads the log each cycle to see whether a probe is due, whether or not it
      then bids; where that read shows the scope held by a stale row, it appends a void row
      naming that row,
      unless the row is another Igor's and the clock check of task 2.7 finds the reading Igor's
      clock more than 2.5 minutes off GitHub's. The row has lapsed once a read shows that void row as its end.
      `probeRunning` no longer uses `SWEEP_AFTER_MS`, which goes on sizing the tree sweep alone.
      Tests: *A dead Igor's row lapses once another Igor voids it*, *A stale row holds its scope
      until a void row lands*, *Two Igors void one stale row*, *A row whose keepalives all fail
      lapses while its run goes on*, *A reader's clock within the skew does not lapse a live
      row* and *A role's intervals leave the probe lapse bound unchanged*
- [ ] 1.2c Keep a probe row alive: from the append of a probe row in `probe` in `src/wiring.ts`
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
- [ ] 1.2b In `listPartitions` in `src/state.ts`, read the state branch's ref uncached, then list
      the log's day partitions from the tree of the commit that ref names, through the Git trees
      API, in place of the contents API, which lists at most 1,000 entries in a directory. A tree
      answer marked `truncated` counts as unreadable, so the read fails whole, as `src/github.ts`
      already refuses a truncated tree. Test: *A log of more than 1,000 partitions is listed
      whole*
- [ ] 1.3 A void row ends only the probe row it names, wherever it lands; a
      probe's run row carries the identifier of each probe row of its bid, and ends only those.
      Every row the run writes, at any of its steps, carries those identifiers. `conditionOf`
      reads the first of the run's rows in storage order after a probe row as that probe row's
      run row, and the run's other rows, any filed ahead of the probe row included, as run rows
      that are not its end and count toward the condition as nothing, before or after a clear.
      Tests: *A probe run's later meeting row starts no cooldown* and *A probe run's later row
      filed after a clearing judgement counts as nothing*
- [ ] 1.3a In `conditionOf`, take a probe row's one end as the first in storage order of a run row filed after the
      probe row and a void row naming it, whichever Igor appended that void row, unless another
      end that *What ends a probe row* lists ended the probe row before any such run or void row
      landed, wherever that other end is filed.
      A run row settles for that probe row, meeting or clearing its condition and counting in its
      cooldown, only where it is that end. No stamp is read to find the end. Tests: *A run row
      after a void row naming its probe row settles nothing*, *A run row that is its probe row's
      end settles*, *A run row after a lapse settles nothing*, *A run row filed late ahead of
      the void row is its probe row's end* and *A run row that lands before any void row
      settles*
- [ ] 1.4 Expose, beside `conditionOf`, which probe row holds the scope, so the caller can tell
      whether it is its own
- [ ] 1.4a An unended probe row of an earlier cooldown holds the scope for its key until it ends by any of the ends *What ends a probe row* lists, even after a later occurrence lands: task 1.2 finds it as
      the row holding the scope, task 1.4 exposes it, and no probe row of the new cooldown
      decides, so none of its probe items is taken or judged meanwhile. Tests: *A probe row of
      an earlier cooldown holds the scope after a later occurrence*. A probe is due only while
      its cooldown has passed, no run row of the cooldown has counted as clearing and no probe
      row holds the scope, and an Igor bids only for a probe it reads as due. Tests: *A probe
      held by an earlier cooldown's row is not due* and *A probe is due once its cooldown passes
      with nothing holding the scope*
- [ ] 1.5 Make `readLog` cache only partitions older than the reader's yesterday, so every read
      of the log shows a void or run row accepted late into yesterday's partition, and correct
      the comment on `readLog` in `src/state.ts`, which says a past day's partition never
      changes, and `docs/architecture.md`, which says a past day is read once per process

## 2. Taking the probe

- [ ] 2.1 After appending its probe row, the caller waits the probe settle interval, reads the log
      again, and goes on only where its own row decides: the row holding the scope, of the current
      cooldown, with no earlier cooldown's probe row unended. Where its row belongs to an earlier
      cooldown, because a later occurrence row landed before its reread, it voids it and takes no
      item. Where, by the time of its reread, its row's cooldown has cleared another way, it voids
      its row and takes no item, whether or not the condition has reopened since. Test: *A probe row that lands after a clear another way
      holds nothing*. An item that would probe
      several keys bids for them one at a time, in key order, appending the next key's row only
      once the previous one decides, and is taken only where its row decides for every key; change
      `probe` in `src/wiring.ts`, which appends every key's row at once
- [ ] 2.2 Give a probe row's append and a keepalive's append, and no other append, a deadline of 30 seconds, task 4.1's
      figure, that bounds the whole append, and retry no probe row's append, and set the probe settle
      interval to the longer of twice that deadline and the deadline plus 5 minutes, which is 5
      minutes 30 seconds. Test: *The probe settle interval is 5 minutes 30 seconds*
- [ ] 2.3 The read in 2.1 fails as a whole, and the caller voids its rows, where the list of
      partitions or any partition's read fails, rather than return a shorter log that looks
      whole. Task 1.5 makes `readLog` read every partition from yesterday on fresh, so this
      task adds only the failure
- [ ] 2.4 Every path that appended a probe row and takes no item appends a void row naming it: a
      row that does not decide, a row that decides for one key and not another, a read that
      fails, and a lost claim. The code already voids on a lost claim
- [ ] 2.5 A probe-row append that throws or passes its deadline takes no item, and appends a void
      row naming the row it tried to write
- [ ] 2.6 Apply 2.1 to 2.5 at every caller: both loops in `src/serve.ts`, and the claim, catch-up
      and cycle paths in `src/cli.ts`
- [ ] 2.7 In `src/state.ts`, keep the `Date` header of the latest GitHub response and the Igor's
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
- [ ] 2.9 Judge a cooldown's probe outcome, once every probe row of that cooldown in the log has ended
      and the wait of tasks 2.10 and 2.12 has passed: the condition clears where at least one probe run counts as clearing and none meets it, and stops the scope
      for the next cooldown, longer than the judged one up to the cooldown ceiling, where one meets it. A meeting run's row that lands
      first is a new occurrence, and must not make the other probe items read as runs already under
      way. Today `conditionOf` lets whichever probe item's run row landed last win. Tests: *A
      meeting probe run outweighs a clearing one*, *A meeting run that lands first still outweighs a
      clearing one* and *A clearing run does not clear while another probe row is open*
- [ ] 2.10 Once an Igor has read a probe run row of the cooldown that met the condition or
      counted as clearing, have it bid for that condition's probe no more, and judge the cooldown's probe items no sooner than task
      2.12 allows. Never reopen a judgement: a probe row given up before
      the judgement takes no item, even where it lands after. Tests: *A late probe row is judged
      with the others*, *No bid follows a settling run row* and *A row given up before judging
      does not reopen it*
- [ ] 2.11 The Igor that judges appends a judgement row of a new kind, naming the condition key,
      the occurrence row that started the cooldown, the verdict and every probe row of the cooldown its read showed. `conditionOf` takes the
      verdict from the first judgement row of the cooldown in storage order, and treats a probe
      row of the cooldown that row does not list as ended. An Igor that finds no judgement row,
      with the cooldown ready to judge, judges it, so a failed or given-up append is written again
      at the next read. Tests: *A judgement row lists the probe rows it judged*, *A probe row landing
      after the judgement row ends nothing*, *A judgement row that fails to land is written again* and *Two judgement rows for one cooldown
      agree*
- [ ] 2.12 Judge only from a fresh read through task 1.5's `readLog`, made at least a probe
      settle interval, by the judging Igor's clock, after its first read that showed a probe run row of the cooldown that met the condition or counted as clearing, and judge nothing from it where task 2.3's read would
      fail. Tests: *A judging read shows a probe row landed before it*, *A read before the probe
      settle interval judges nothing* and *A judging read that fails judges nothing*
- [ ] 2.13 A probe row names the occurrence row its bid read as current, and belongs to that
      occurrence's cooldown whatever its storage order. `conditionOf` takes each probe row's
      cooldown from the occurrence row it names, not from where it sits after the last
      occurrence, both to pick the deciding probe row and to judge and list probe rows.
      Tests: *A probe row filed after a new occurrence stays in its own cooldown*
- [ ] 2.14 Give every run row and `check` row an identifier unique to the row when it is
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
- [ ] 2.15 For a condition that clears by a probe item, count toward it, while it stops its scope,
      only a probe item's run row that is its probe row's end. Two kinds of row clear it at once,
      as a clear another way, ending the condition's probe rows: a row carrying a new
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
- [ ] 2.16 In the run path in `src/loop.ts` and `src/execute.ts`, end a run under way, other than
      the probe item of the condition stopping its scope with its probe row unended, once a read
      of the log shows a condition that clears by a probe item stopping that scope. Stop its
      worker. Post one comment on its item, composed by `composeHandoff` in `src/handoff.ts`
      with no model call, saying why the run ended (a stop, or the failed read of task 2.18) and
      that the item will be taken again. Then release the claim. Where the release leaves the
      Igor in the item's holder field, post the one further comment that `work-claiming`'s *A
      claim that cannot be kept is given back, out loud* requires. Publish nothing else for the run: no push, pull request, review request
      or label; write its transcript to the state branch as for any run. In any order against the comment and the release, append a void row for each of the run's probe rows not yet
      ended, write no run row for the run, and leave the item to be taken again as a new run, at
      its turn, once the scope takes items again. A condition that does not clear by a probe
      item ends no run. Tests: *A run under way when its role stops ends unpublished*, *The item
      of an ended run is taken again from the start*, *A probe item's run goes on through the
      stop*, *Another condition's probe item ended by a stop settles nothing*, *A condition that
      takes no probe ends no run*, *A run a stop ends says so on its item and releases its
      claim* and *A release that fails after a stop is said on the item*
- [ ] 2.17 While a run is under way, read the log afresh at least once per keepalive interval,
      the constant of task 1.2c, and end the run as task 2.16 says when the read shows the stop. A
      probe item's run may make this read alongside each keepalive append. Test: *A stop is read within a
      keepalive interval*
- [ ] 2.18 Just before each write a run makes outside the execution log, read the log afresh and,
      where it shows a condition that clears by a probe item stopping the run's scope, or the read
      fails, do not make that write, and end the run as task 2.16 says. Three writes skip this read: the
      comment and the release with which task 2.16 hands the item back, and the further comment
      where that release fails. Put the read in one place that every other such write passes through:
      shares: pushes, pull requests, comments, review requests and labels on `main`, and #216's
      citation pushes to a lore repository, which #216's text must route through the same gate.
      A write already made is not undone. Tests: *A stop that lands before the push stops the
      push*, *A failed read before a write ends the run unpublished*, *A write made before the
      stop is read stays made* and *The comment of a run a stop ends waits on no read*
- [ ] 2.19 In `probeRunning` and `conditionOf`, end a probe row that has no run or void row in the
      log, settling nothing, once the row it names as its occurrence row neither starts a cooldown
      nor counts in one; a probe row that a run or void row already ended keeps that end, wherever
      the row filed late that undid its occurrence row lies, and where that run row met the
      condition it is the occurrence that opens the condition at it, starting a new cooldown. Count
      the run rows of a probe row so ended as a non-probe run's rows: as nothing while the condition
      stops the scope, and by the rules `conditionOf` on `main` applies otherwise. Where a meeting
      row filed late ahead of a probe row's occurrence row takes its place as the occurrence row of
      the cooldown it started, the probe row is not ended: it counts in the replacement's cooldown.
      Tests: *A probe row ends when a row filed late undoes its occurrence row* and *A meeting probe
      run row that stands opens the condition again*
- [ ] 2.20 Leave the Igor-scoped App-credential condition out of every rule for conditions
      that clear by a probe item, so the `check` row that `appCredential` in `src/wiring.ts`
      writes still clears it. Test: *An accepted App credential
      clears its condition*

## 3. Tests

- [ ] 3.1 Write the test #226 describes under candidate 4, two Igors racing for one probe, which
      bug-hunter wrote and deleted; check it fails on `main`, then make it pass
- [ ] 3.2 One test per scenario in the `stuck-conditions` delta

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
- [ ] 4.4 Before archiving, check that each of these needs is in the issue body of the change it
      names. File an issue for any need not met by then, and tick this task with a pointer to
      that issue, or to the issue bodies where every need is met:
      - Each bullet below names text another change must take into its own copy of a
        requirement this change also modifies. They assume the archive order that issue #204
        states, which archives this change before #143, #175, #171 and #242. If this change
        archives after one of them instead, this change must first take that change's edits and
        scenarios into its own copy of the requirement, as the #242 bullet below already says
        for *A claim is verified after a settle interval*
      - #175 and #171: their copies of *A condition clears by not recurring, and a probe is what
        observes that* must restate this change's MODIFIED text, its exception for the
        Igor-scoped App-credential condition included. Each copy keeps beside that exception the
        ones it states itself for a condition that clears on a passing check or read and takes no
        probe item, #175's sudoers condition among them
      - #175 and #171: their copies of *A condition's scope is its cure's scope* hold the rule
        that a condition is rebuilt from the execution log alone, with its scenarios, the
        scenario *A probe is taken once* among them. In force, that rule and that scenario are
        under *A condition is rebuilt from the execution log alone*, and this change modifies
        the rule and rewords the scenario there. Both copies must drop the rule and its scenarios, or once either of them and
        this change have both archived the rule stands twice and the old scenario contradicts
        the new one
      - #208 (`lore-pull`): its condition on a role's lore configuration clears with no probe
        item taken. #208's text must state that as an exception to *A condition clears by not
        recurring, and a probe is what observes that*, which excepts only the Igor-scoped
        App-credential condition
      - #217 (`redact-state-branch`): #217's rule for comparing a value read back from the
        state branch must cover these matches, made on the redacted values the log holds, as it covers
        deferrals and watermarks: an Igor finds its own probe row by that row's identifier and
        item, and
        matches by identifier a void row or a keepalive row to the probe row it names and a probe
        row to the occurrence row it names. A rule that covers every value read back needs
        nothing added for them
      - #140 (`directed-interaction`): #140 defers a mention while a condition stops work in the
        scope, and makes the earliest held mention whose run could hit the condition's fault the
        condition's probe item. The Igor taking that mention bids with a probe row and waits for
        the reread like any other probe item, and its run row names that probe row. #140's text
        must leave to this change's *Exactly one Igor takes a due probe, decided by the log after
        it writes* how the mention is taken and how many probe items a cooldown can have: that
        rule lets a second Igor take a second probe item in the two cases it lists
      - #140 (`directed-interaction`): a run of #140's that answers a mention claims no item.
        *Exactly one Igor takes a due probe, decided by the log after it writes* has an Igor take
        a probe item only where its claim of the item holds, so under that rule alone such a run
        could never be a probe. Only #140 defines a run that claims nothing, so the exemption is
        #140's to state, not this change's: a requirement #140 adds, with its scenarios and its
        Rationale entry, says the rule's demand for a claim does not apply to a probe item whose
        run claims nothing and that the rest of the rule applies unchanged. #140 does not modify
        the rule
      - #140 (`directed-interaction`): while a refused-command condition stops a role, #140 lets
        a run of that role that claims no item go on and post its answer. Its going on is an
        exception to this change's *A stop ends the runs under way in its scope, unpublished, and
        they start over*, *A run under way rereads the log once per keepalive interval* and *A run
        rechecks the stop just before each write outside the execution log*: the run still
        rereads and rechecks, and a refused-command condition it finds neither stops nor ends it.
        #140's text must name those three requirements as what it sets aside for such a run under
        such a condition, and for nothing else
      - #140 (`directed-interaction`): #140 keeps the run row of a run that claims no item from
        counting toward a refused-command condition. Where that run row is filed while the
        refused-command condition stops the role, *In a stopped scope, only probe runs settle its
        condition* already counts it as nothing, and #140's text must name that requirement as
        what decides. #140's rule of its own is needed only for a run row filed while the
        condition does not yet stop the role, where the row would otherwise add to the
        recurrences that make the condition stop it
      - #189 (`loop-verifies-commands`): a second worker run and up to two rounds of checks fall
        inside a probe item's life between its probe row and its run row. #189's text must keep
        its probe run's keepalive going through them, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on a probe item's life requires
      - #82 (`stopped-scope-visible`): its listing shows "when its probe is due" as an instant.
        Under this change's *A probe is due once its cooldown has passed and no probe row holds
        the scope*, a probe is due only once no probe row holds the scope as well. #82's text must
        say that the instant its listing shows is when the cooldown passes, the earliest the probe
        can be due, and that a probe row still holding the scope can delay it
      - #82 and #208 (`lore-pull`): each has a scenario in which the service keeps running
        while one of its roles is stopped, and that scenario says the service "probes once the
        condition's cooldown has passed". Under this change the cooldown passing is not enough:
        a probe row that a past probe left unended can still hold the scope, and only the Igor
        whose row decides takes the item. So both scenarios must say the service probes once the
        probe is due
      - #150 (`follow-the-two-gate-workflow`): #150 copies, with the same words, the requirement
        of #82 that holds the listing and the one that holds the scenario, which the two bullets
        above are about. #150's copies need the same two edits
      - #143 and #171: in each, a report of when a seat's credential condition is next tested
        names the seat's next seat probe where that comes before the cooldown ends. This change's
        *A probe is due once its cooldown has passed and no probe row holds the scope* has Igor
        show when the cooldown passes. Their text must state their report as an exception to
        that requirement for a seat's credential condition
      - #150 (`follow-the-two-gate-workflow`): its drafts condition clears on visible signals and its
        spec-check condition on a check at the start of a cycle, so neither needs a probe run to
        observe it clear, and neither takes a probe. For each condition key that a signal or a check meets and no run ever does, such as
        the drafts and spec-check keys, #150 must record an observation that meets
        the condition as main's `check` row with `met: true`, which carries the key and
        discriminator; #150 adds no row kind. Such a row counts toward its condition as
        `conditionOf` on main counts a meeting `check` row. While any
        other condition, such as a seat's, stops a role, #150 must make a resume of one of the role's
        artifacts, to read it, revise it or start its phase two, that condition's probe item, so such a resume bids and ends its probe rows as any probe item
        does, and every row its run writes, at each of its steps, names those probe rows, as *A
        probe row names its bid, and a void row the probe row it ends* requires, so its later
        rows settle nothing and one resume counts as at most one recurrence. Nothing is needed of
        #150 for a run that a stop ends, so no issue body is checked for it. *A stop ends the
        runs under way in its scope, unpublished, and they start over* ends, unpublished, each
        run under way in a scope that a condition that clears by a probe item, such as a seat's,
        stops. Under this change such a run publishes nothing, says on its item why it ended and
        releases the claim it holds, and the item is taken again for a new run; #150's rules
        ask nothing more of a run that ends having published nothing
      - #257 (`mention-work`): while a refused-command condition stops a role, #257 lets a run
        of that role that claims nothing go on: the run files the issue a mention asks for and
        answers the mention. Its going on is an exception to this change's *A stop ends the runs
        under way in its scope, unpublished, and they start over*, *A run under way rereads the
        log once per keepalive interval* and *A run rechecks the stop just before each write
        outside the execution log*, as the third #140 bullet above says of a run that claims no
        item, and #257 must name the same three requirements as what it sets aside for the run
        that files an issue. That run's row counts as the fourth #140 bullet says, so #257 needs
        no rule of its own for the row
      - #216 (`lore-search`): its citation push to a lore repository is a write outside the
        execution log, so it must go through the gate of *A run rechecks the stop just before each
        write outside the execution log*, which task 2.18 builds, and push nothing where that read
        shows the run's scope stopped
      - #216 (`lore-search`): #216 states one exception to *A stop ends the runs under way in its
        scope, unpublished, and they start over*, in a requirement of its own: where the
        stop ends a run after the run handed back a question, #216 has the run still record the
        question and keep its item waiting for the answer, where this change would have the item
        taken again as a new run. Tasks 2.16 and 2.18 build the stop without that exception, and
        #216's tasks must add it to the code those two tasks write
      - #153 (`signed-publishing`): after the worker's run, #153 adds steps that each call a
        language model, and they fall inside a probe item's life between its probe row and its
        run row. #153's text must keep the keepalive of a probe item's run going through those
        steps, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on a probe item's life requires, and each
        write it publishes must go through the gate task 2.18 builds
      - #173 (`pre-worker-breaker`): it adds a condition a probe item can probe, its role key for a
        missing App permission. Its steps lengthen no bound: the lapse bound is no sum of a probe item's
        steps, since another Igor voids a probe row only once its newest stamp is over 20 minutes
        old, however many keys an item bids on and however long its run. It must still keep its
        probe runs' keepalives going, as the Constraint in `openspec/specs/task-execution/decisions.md`
        on a probe item's life requires
      - #173 (`pre-worker-breaker`): it keeps its workerless and cure-key run rows so that they end
        a probe, by item, as the probe code from #101, the change that added probes, reads them.
        Under this change a run row ends only the probe rows it names, so those rows name the
        identifiers of the probe rows they end, as *A probe row names its bid, and a void row the
        probe row it ends* requires. A probe row that no run row names is left holding the scope
        until it lapses
      - #173 (`pre-worker-breaker`): nothing is needed of #173 here; this is a note for whoever
        builds second. #173's task 4.3 has one read bypass `readLog`'s cache from the
        reader's yesterday on and fail on a day file it cannot read. Tasks 1.5 and 2.3 here make
        `readLog` do both for every reader, so whichever change is built second finds that work
        done
      - #143 (`read-seat-windows-from-the-stream`): #143's copy of *Timing values are
        configurable with stated defaults* keeps every exception this change makes to it, beside
        #143's own exception for the seat probe's intervals. #143's scenario that lists the
        intervals fixed in code names the keepalive interval and the probe lapse bound with the
        rest
      - #143 (`read-seat-windows-from-the-stream`): this change sets no cap on the claim settle
        interval, so #143 must drop the cap from four places: the clause in #143's delta saying
        that `stuck-conditions` caps the claim settle interval, #143's scenario of that cap, the
        words "#228 caps the claim settle interval" in #143's proposal, and the cap in #143's
        task 16.5
      - #143 (`read-seat-windows-from-the-stream`): #143's edit to
        `openspec/specs/stuck-conditions/decisions.md` must add a Constraint that a seat probe,
        the model call #143 makes on a seat's token to read its window, writes no probe row: a
        seat probe takes no item, and a probe row would hold a stopped scope as if an item were
        being probed
      - #143 (`read-seat-windows-from-the-stream`): while the seat's credential condition stops
        the seat, this change's *In a stopped scope, only probe runs settle its condition*
        decides what a seat probe's row does, whatever kind of row #143 records the seat probe
        as. That requirement lets a row clear the condition at once, a clear another way, where
        another requirement names the row as clearing it. #143 names one such row: the row of a
        seat probe that gets a `rate_limit_event`, the event that finds the credential accepted.
        Every other row filed during the stop counts as nothing, and the row of a seat probe
        refused for authentication is such a row, so it is no occurrence. Each of
        these must therefore say a refusal counts as an occurrence only while the condition does
        not stop the seat:
        1. #171's copy of *A seat's refused credential is a condition on that seat*, which
           counts a refused seat probe as a refused run;
        2. #143's requirement that a refused seat probe counts as an occurrence of the seat's
           credential condition;
        3. #143's task 6.7;
        4. any scenario in #143's `seat-budget` delta saying a refused seat probe is recorded as
           a row that `stuck-conditions` counts
      - #242: its retry of every state write the branch refused must leave out a probe row's
        append, which is never retried, and must stop retrying a keepalive's append once 30
        seconds have passed since that append began. Its copy of *Timing values are configurable with stated
        defaults* keeps this change's exception for the probe's append deadline, probe settle interval,
        keepalive interval and probe lapse bound; if this change archives second, this change's copy
        first takes in #242's exception for the timings #242 fixes in code.
        Both changes copy `work-claiming`'s *A claim is verified after a settle interval*, so
        whichever archives second carries the other's edit: if #242 archives second, its copy says
        "claim settle interval", keeping the claim's interval named apart from the probe settle
        interval; if this change archives second, its copy first takes in #242's rule that the
        claim's re-read looks for a stop said since the item was read. And #242's design decision
        25 leaves a probe keepalive and a 30-minute maximum poll interval to this change. This
        change takes the keepalive, in *An Igor keeps its probe row alive until the row ends*, and
        needs no such poll interval, so #242's decision 25 must say so, and its decision 17, which
        says this change proposes that poll interval, must drop that statement. #242's adopted claims wait
        for a free slot without being given back, so a probe item adopted after a restart outlives
        the process that took it; #242's text must have the adopting process take up that probe
        row's keepalive at once, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on a probe item's life requires. Where the
        row has ended for good, the run would settle nothing, so the adopting process appends a
        void row naming it and runs no worker for the item. #242 has an adopted claim stay claimed
        and be worked, so #242's text must let the claim on such a probe item be given back unworked. That case
        arises under `igor serve`: #242's stand-down, 20 minutes after a serving process's last
        landed record write, ends that process's runs, and its restart adopts a probe item
        whose row has by then lapsed, where its keepalives failed as the record writes did
      - #242: its stand-down stops a probe item's worker and exits with neither a run row nor a
        void row for the item's probe row. #242's text must have the process try the void row
        that *An Igor that took a probe item and ends with no run row voids its row* requires
        before it exits; where that append fails, the probe row holds the scope until it lapses
      - #242: it works an adopted claim as soon as a slot and a seat are free. Where a condition
        that clears by a probe item stops the role, a run started for an adopted item is ended
        unpublished within a keepalive interval, at the cost of a worker start. #242's text must
        hold an adopted item, other than the condition's probe item, until the scope takes items
- [ ] 4.5 At archive, move this change's `model/` directory to `openspec/specs/stuck-conditions/model/`, where spec-check
      keeps a capability's models, and point `.github/workflows/tla-probe-claim.yml` at it in
      place of the archived change's path it watches today
