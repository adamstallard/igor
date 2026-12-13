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
- [ ] 1.2a The lapse 1.2 uses: a probe row has lapsed once `PROBE_LAPSE_MS`, a new constant of 20
      minutes in `src/conditions.ts`, has passed since the newest time stamped in it or in a
      keepalive row naming it. `probeRunning` uses it in place of `SWEEP_AFTER_MS`, which goes on
      sizing the tree sweep alone. Tests: a row whose newest stamp is older than it has lapsed and
      one whose newest keepalive is younger has not, *A dead Igor's row lapses 20 minutes after its
      newest stamp* and *A role's intervals leave the probe lapse bound unchanged*
- [ ] 1.2c Keep a probe row alive: from the append of a probe row in `probe` in `src/wiring.ts`
      until a run row or a void row naming it lands, or its Igor gives up on appending that run or void row, append a keepalive row naming it every `KEEPALIVE_MS`, 5 minutes, a constant beside
      `PROBE_LAPSE_MS`, each within the append deadline, on every path that appends a probe row or
      runs its item: both loops in `src/serve.ts`, the claim, catch-up and cycle paths in `src/cli.ts`, and the
      run in `src/loop.ts` and `src/execute.ts`. Try a failed keepalive append again within the
      interval, and go on with the bid or the run whatever those appends do. A keepalive row
      spends nothing and settles nothing, so spend attribution and `conditionOf` skip it except to
      read its stamp. Tests: *A probe run longer than the lapse bound keeps its row*, *A failed
      keepalive is tried again before the next is due*, *A keepalive row settles and spends
      nothing* and *A row whose keepalives all fail lapses while its run goes on*
- [ ] 1.2d A lapsed probe row stays ended: in `probeRunning`, end a row for good at the first gap
      of 14 minutes or more between consecutive stamps of the row, its keepalives and its run or
      void row, in stamp order, as well as lapsing it when the newest is `PROBE_LAPSE_MS` old.
      Tests: *A keepalive after a lapse revives nothing* and *A keepalive read before the lapse
      keeps the row*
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
      probe row and a void row naming it, unless a 14-minute gap in its stamps, counted as just
      before the first stamp after the gap, or another end that *What ends a probe row* lists,
      whenever that end lands, ended the probe row first. A run row settles for that probe row,
      meeting or clearing its condition and counting in its cooldown, only where it is that end.
      Tests: *A run row after a void row naming its probe row settles nothing*, *A run row that is
      its probe row's end settles* and *A run row after a 14-minute gap settles nothing*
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
      `src/wiring.ts`, before each keepalive in task 1.2c's keepalive, before each run or void row naming a probe
      row, and before each judging read in task 2.9's judgement.
      Beyond 2.5 minutes apart, bid for no probe, append no keepalive and judge no cooldown, and
      write to the process's output, not the execution log, how far off the clock is; mark a run or
      void row written then with a field saying it was written off the clock, and in
      `probeRunning` and `conditionOf` read such a row as ending its probe rows for good and
      settling nothing. Tests: *A run row written off the clock settles nothing*, *An
      Igor whose clock is 3 minutes off bids for no probe*, *An Igor whose clock is 3 minutes
      ahead judges no cooldown*, *An Igor whose clock steps back during a probe run stops its
      keepalives* and *An Igor whose clock is 1 minute off bids as usual*
- [ ] 2.9 Judge a cooldown's probe outcome, once every probe row of that cooldown in the log has ended
      and the wait of tasks 2.10 and 2.12 has passed: the condition clears where at least one probe run counts as clearing and none meets it, and stops the scope
      for a cooldown longer than the one before where one meets it. A meeting run's row that lands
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
      only a probe item's run row that is its probe row's end. A row carrying a new discriminator,
      and a row that another change's requirement says clears the condition at once (the row, of
      whatever kind, recording that #143's seat probe got a `rate_limit_event`, the event that finds
      the credential accepted), clear it as a clear another way, ending the condition's probe rows.
      The row that clears the condition is a judgement row that clears it or one of those rows.
      Every other row filed in storage order after the row that stopped the scope and before that
      clearing row counts as nothing: no verdict, no settling, no cooldown. Such rows include a
      run's row whose append raced the stop and any other `check` row or seat probe's row, a refused
      seat probe's included. `conditionOf`'s walk back from the newest row stops at that clearing
      row, so rows after it count by the rules `conditionOf` on `main` applies. Tests: *A run's row
      whose append raced the stop counts as nothing*, *A check row that clears nothing counts as
      nothing* and *A seat probe inside a stop clears at once or counts as nothing*
- [ ] 2.16 In the run path in `src/loop.ts` and `src/execute.ts`, end a run under way, other than
      the probe item of the condition stopping its scope with its probe row unended, once a read
      of the log shows a condition that clears by a probe item stopping that scope: stop its
      worker, make no further write outside the execution log for it but the claim's release,
      release the claim, void each of its probe rows with no run row, and leave the item to be taken again as a new run once the scope takes items. A condition
      that takes no probe ends no run. Tests: *A run under way when its role stops ends
      unpublished*, *The item of an ended run is taken again from the start*, *A probe item's run
      goes on through the stop*, *Another condition's probe item ended by a stop settles
      nothing*, *A condition that takes no probe ends no run* and *A probe row
      ended by a clear stays ended when its condition reopens*
- [ ] 2.17 While a run is under way, read the log afresh at least once per keepalive interval,
      the constant of task 1.2c, and end the run as task 2.16 says when the read shows the stop. A
      probe item's run may make this read alongside each keepalive append. Test: *A stop is read within a
      keepalive interval*
- [ ] 2.18 Just before each write a run makes outside the execution log, read the log afresh and,
      where it shows a condition that clears by a probe item stopping the run's scope, or the read
      fails, make no write and end the run as task 2.16 says. The claim's release is not gated. Gate every such write in one place every writer
      shares: pushes, pull requests, comments, review requests and labels on `main`, and #216's
      citation pushes to a lore repository, which #216's text must route through the same gate.
      A write already made is not undone. Test: *A stop that lands before the push stops the push*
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
      row ends* in `openspec/specs/stuck-conditions/decisions.md` holds the reasoning. The bound
      does not grow with the keys an item bids on or the steps its run takes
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
        Igor-scoped App-credential condition included; #175's copy keeps its own exception for
        its sudoers condition beside it, and #171's carries no sudoers exception. Their copies of *A condition's
        scope is its cure's scope* carry a copy of the scenario *A probe is taken once*, which this
        change rewords where it stands, under *A condition is rebuilt from the execution log
        alone*; they must drop their copy, or once either of them and this change have both archived, the old scenario
        contradicts the new one
      - #217 (`redact-state-branch`): its text states that redaction keeps these matches working
        on the values as the log holds them, as it does for deferrals and watermarks: an Igor
        finds its own probe row by its identifier and item, and matches by identifier a void row
        or a keepalive row to the probe row it names and a probe row to the occurrence row it names
      - #140 (`directed-interaction`): #140 defers a mention while a condition stops work in the
        scope, and makes the earliest held mention whose run could hit the condition's fault the condition's probe
        item. The Igor taking that mention bids with a probe row and waits for the reread like
        any other probe item, its run row names that probe row, and #140's text must allow for a second probe item, taken by a second taker this change's *Exactly one Igor takes a due probe, decided by the log after it writes* allows, rather than saying "one probe item". #140 defines answer-only runs and archives after this change, so #140 carries the
        exemption of an answer-only probe item from the claim as an ADDED requirement, the one
        below, with its scenarios and its Rationale entry, and leaves *Exactly one Igor takes a due
        probe, decided by the log after it writes* unmodified. The requirement stands alone: it
        sets aside that rule's claim condition for an answer-only probe item and applies the rest
        of that rule unchanged. The wording may be adapted to #140's terms but not weakened:

        ```text
        ### Requirement: An answer-only probe item is taken without a claim

        An answer-only run answers a mention and takes no claim. Where the item an answer-only run
        answers is a condition's probe item, which that run's probe row SHALL name, the clause of
        *Exactly one Igor takes a due probe, decided by the log after it writes* requiring that the
        Igor's claim holds SHALL NOT apply, and the rest of that requirement SHALL apply unchanged,
        so that its Igor takes the item on that requirement's checks of the log alone.

        #### Scenario: An answer-only probe item whose row decides is taken

        - **WHEN** the item an answer-only run answers is a condition's probe item, and its Igor's
          reread of the log after its probe row lands shows that row deciding, and shows no run row
          of the cooldown that met the condition or counts as clearing it
        - **THEN** its Igor takes the item and posts the answer, with no claim, and its run row
          names each of its probe rows, one for each condition key it bid on

        #### Scenario: An answer-only probe item whose row does not decide is not taken

        - **WHEN** the item an answer-only run answers is a condition's probe item, and its
          Igor's reread of the log shows another Igor's probe row deciding
        - **THEN** its Igor takes no item, so the mention stays held, and appends, for each of its own
          probe rows, a void row naming and ending only that row, as *A probe row names its bid, and a
          void row the probe row it ends* defines a void row

        Rationale: An answer-only run never claims an item, so the take rule's claim condition
        could never hold, and a mention that gets only an answer could never be a condition's
        probe. The take rule's other two checks, its probe row deciding and no run of the
        cooldown having met the condition or counted as clearing, are made from the log after
        the Igor writes its row, and still stop a second Igor from probing. In ProbeClaim.tla
        the step Claim lets a claim hold, beside ClaimLost, where it is lost, so taking an item
        with no claim behaves as a claim that always holds, which the model already checks.
        ```
      - #140 (`directed-interaction`): its *An answer-only run under a refused-command condition
        settles nothing* lets an answer-only run go on and post its answer while a refused-command
        condition stops the role, and keeps its row from counting as a recurrence. That is an
        exception to this change's *A stop ends the runs under way in its scope, unpublished, and
        they start over*, *A run under way rereads the log once per keepalive interval* and *A run
        rechecks the stop just before each write outside the execution log*, and #140 must name
        those three as what it sets aside. For a row filed while the condition stops the scope, *In a
        stopped scope, only probe runs settle its condition* already keeps it from counting, so
        #140 must name that requirement in place of *Only a probe run clears, and a
        meeting row naming no probe row is a recurrence*, which this change no longer has, and keep
        its own rule only for a row filed before the condition opened. #140 at 3266e4e7 still names
        the old requirement
      - #189 (`loop-verifies-commands`): a second worker run and up to two rounds of checks fall
        inside a probe item's life between its probe row and its run row. #189's text must keep
        its probe run's keepalive going through them, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on a probe item's life requires
      - #82 (`stopped-scope-visible`): its listing shows "when its probe is due" as an instant.
        Under this change's *A probe is due once its cooldown has passed and no probe row holds
        the scope*, a probe is due only once no probe row holds the scope as well. #82's text must
        say that the instant its listing shows is when the cooldown passes, the earliest the probe
        can be due, and that a probe row still holding the scope can delay it
      - #82 and #208: their scenario *A stopped role leaves the service running* says the service
        "probes once the condition's cooldown has passed". Under this change a probe row of an
        earlier cooldown can hold the probe past that, and only the Igor whose row decides takes
        the item, so their text must say the service probes once the probe is due
      - #150 (`follow-the-two-gate-workflow`): its drafts condition clears on visible signals and its
        spec-check condition on a check at the start of a cycle, so neither needs a probe run to
        observe it clear, and neither takes a probe. For each key that no run row carries, such as
        the drafts, spec-check and state-directory keys, #150 must record an observation that meets
        the condition as main's `check` row with `met: true`, which carries the key and
        discriminator; #150 adds no row kind. Such a row counts toward its condition as
        `conditionOf` on main counts a meeting `check` row. While any
        other condition, such as a seat's, stops a role, #150 must make a resume of one of the role's
        artifacts, to read it, revise it or start its phase two, that condition's probe item, so such a resume bids and ends its probe rows as any probe item
        does, and every row its run writes, at each of its steps, names those probe rows, as *A
        probe row names its bid, and a void row the probe row it ends* requires, so its later
        rows settle nothing and one resume counts as at most one recurrence. A run under way in a scope
        that a condition clearing by a probe item, such as a seat's, stops ends unpublished, as *A stop ends the runs under way in its
        scope, unpublished, and they start over* has it; #150's *A two-phase run ends in the process
        that started it* and *A run that ends without publishing is started over* already fit that,
        so #150 needs no change for it. #150 at 9500b15b names *Only a probe run clears, and a
        meeting row naming no probe row is a recurrence*, which this change no longer has, in its
        task 13.26; it must name *In a stopped scope, only probe runs settle its condition*
        instead
      - #257 (`mention-work`): its *Under a refused-command condition a mention is held only once
        triage gives it work* has a filing request filed and answered while a refused-command
        condition stops the role. That is an exception to this change's *A stop ends the runs under
        way in its scope, unpublished, and they start over*, *A run under way rereads the log once
        per keepalive interval* and *A run rechecks the stop just before each write outside the
        execution log*, and #257 must name those three as what it sets aside for a filing run
      - #216 (`lore-search`): its citation push to a lore repository is a write outside the
        execution log, so it must go through the gate of *A run rechecks the stop just before each
        write outside the execution log*, which task 2.18 builds, and push nothing where that read
        shows the run's scope stopped
      - #173 (`pre-worker-breaker`): it adds a condition a probe item can probe, its role key for a
        missing App permission. It need not add its steps to a lapse bound: a probe row lapses 20
        minutes after its newest stamp, however many keys an item bids on. It must still keep its
        probe runs' keepalives going, as the Constraint in `openspec/specs/task-execution/decisions.md`
        on a probe item's life requires
      - #173 (`pre-worker-breaker`): it keeps its workerless and cure-key run rows so that they end
        a probe, by item, as the probe code from #101, the change that added probes, reads them.
        Under this change a run row ends only the probe rows it names, so those rows name the
        identifiers of the probe rows they end, as *A probe row names its bid, and a void row the
        probe row it ends* requires. A probe row that no run row names is left holding the scope
        until it lapses
      - #143 (`read-seat-windows-from-the-stream`): its copy of *Timing values are configurable
        with stated defaults* keeps this change's exceptions, the keepalive interval and probe lapse
        bound among them, as well as #143's own exception for the seat probe's intervals, and its
        scenario *The intervals fixed in code are named* names those two too. This change, #228,
        sets no cap on the claim settle interval, so #143's text must drop its clause that
        `stuck-conditions` caps it, its scenario *The claim settle interval is capped*, its
        proposal's "#228 caps the claim settle interval" and that cap in its task 16.5. And #143's
        edit to `openspec/specs/stuck-conditions/decisions.md` must add a Constraint that a seat probe, the model call #143 makes on a seat's token to read
        its window, writes no probe row: a seat probe takes no item, and a probe row would hold
        a stopped scope as if an item were being probed
      - #143 (`read-seat-windows-from-the-stream`): while the seat's credential condition stops
        the seat, a seat probe's row counts only as this change's *In a stopped scope, only probe
        runs settle its condition* says, whatever kind of row #143 records it as: the row of a
        seat probe that gets a `rate_limit_event`, the event that finds the credential accepted, is a row
        that #143's requirement says clears the condition at once, a clear another way, and a
        refused one counts as nothing. #143's *A seat probe counts toward its seat's credential
        condition, and clears it when it gets an event*, its `seat-budget` scenario saying a
        refused seat probe is recorded as a row that `stuck-conditions` counts, and its task 6.7
        must each say a refusal counts as an occurrence only while the condition does not stop
        the seat
      - #242: its retry of every state write the branch refused leaves out a probe row's append,
        which stops at its deadline. Its copy of *Timing values are configurable with stated
        defaults* keeps this change's exception for the probe's append deadline, probe settle interval,
        keepalive interval and probe lapse bound.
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
        void row naming it and runs no worker for the item; this conflicts with #242's decision 14
        that an adopted item is never given back, and #242 must make that exception. That case arises under `igor serve`: #242's stand-down after 20 minutes of failed
        state writes ends a serving process's runs, a probe run whose keepalives failed that long
        among them, and its restart adopts the item with its row already ended for good
- [ ] 4.5 At archive, move this change's `model/` directory to `openspec/specs/stuck-conditions/model/`, where spec-check
      keeps a capability's models, and point `.github/workflows/tla-probe-claim.yml` at it in
      place of the archived change's path it watches today
