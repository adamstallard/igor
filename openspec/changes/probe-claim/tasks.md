## 1. Reading the log

- [ ] 1.1 Give every probe row an identifier unique to it, and have a void row carry the
      identifier of the row it ends
- [ ] 1.2 Make `probeRunning`, which answers for one condition key, return the probe row that
      holds the condition's scope, which stops work in that scope while the probe runs. That row
      is the oldest unended probe row of an earlier cooldown where there is one (task 1.4a);
      otherwise it is found among the probe rows whose named occurrence row (task 2.13) is the
      condition's last occurrence row: the oldest of them, in storage order, that has not ended
      or lapsed. Read storage order as each partition's line order, earlier days first, and
      accept that it can differ from the order the store accepted the rows at midnight, where a
      row stamped before midnight can be accepted after a row already in the next day's file.
      This replaces the walk that answers from the newest probe row.
- [ ] 1.2a The lapse 1.2 uses is a new constant, `PROBE_LAPSE_MS` in `src/conditions.ts`, the run
      ceiling `ABSOLUTE_CEILING_MS` plus 90 minutes, which is 7 hours 30 minutes; `probeRunning`
      uses `PROBE_LAPSE_MS` in place of `SWEEP_AFTER_MS`, and nothing else uses `PROBE_LAPSE_MS`;
      `SWEEP_AFTER_MS` goes on sizing the tree sweep alone. Tests: a row older than it has lapsed and a younger one has not, and
      *A role's intervals leave the probe lapse bound unchanged*
- [ ] 1.2b In `listPartitions` in `src/state.ts`, read the state branch's ref uncached, then list
      the log's day partitions from the tree of the commit that ref names, through the Git trees
      API, in place of the contents API, which lists at most 1,000 entries in a directory. A tree
      answer marked `truncated` counts as unreadable, so the read fails whole, as `src/github.ts`
      already refuses a truncated tree. Test: *A log of more than 1,000 partitions is listed
      whole*
- [ ] 1.3 A void row ends only the probe row whose identifier it carries, wherever it lands; a
      probe's run row carries the identifier of each probe row of its bid, and ends only those
- [ ] 1.4 Expose, beside `conditionOf`, which probe row holds the scope, so the caller can tell
      whether it is its own
- [ ] 1.4a An unended probe row of an earlier cooldown holds the scope for its key until its run
      row, void row or lapse ends it, even after a later occurrence lands: task 1.2 finds it as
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
      again, and goes on only where the row holding the scope is its own. An item that would probe
      several keys bids for them one at a time, in key order, appending the next key's row only
      once the previous one decides, and is taken only where its row decides for every key; change
      `probe` in `src/wiring.ts`, which appends every key's row at once
- [ ] 2.2 Give a probe row's append, and no other append, a deadline of 30 seconds, task 4.1's
      figure, that bounds the whole append, which is not retried, and set the probe settle
      interval to the longer of twice that deadline and the deadline plus 5 minutes, which is 5
      minutes 30 seconds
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
      clock reading when it arrived; in `probe` in `src/wiring.ts`, before each bid and each
      judging read, compare the two.
      Beyond 2.5 minutes apart, bid for no probe and judge no cooldown, and write to the
      process's output, not the execution log, how far off the clock is. Tests: *An Igor whose
      clock is 3 minutes off bids for no probe* and *An Igor whose clock is 3 minutes ahead
      judges no cooldown*
- [ ] 2.8 Refuse to load a role whose claim settle interval exceeds 10 minutes, a constant in the
      code that is the largest value task 4.3 records, naming that constant in the refusal
- [ ] 2.9 Judge a condition's probe outcome once every probe row taken in the cooldown has ended: it
      clears where at least one probe run counts as clearing and none meets it, and stops the scope
      for a cooldown longer than the one before where one meets it. A meeting run's row that lands
      first is a new occurrence, and must not make the other probe items read as runs already under
      way. Today `conditionOf` lets whichever probe item's run row landed last win. Tests: *A
      meeting probe run outweighs a clearing one*, *A meeting run that lands first still outweighs a
      clearing one* and *A clearing run does not clear while another probe row is open*
- [ ] 2.10 Once a run row of the cooldown has met the condition or counted as clearing, bid for
      that condition's probe no more, and judge the cooldown's probe items no sooner than task
      2.12 allows. Never reopen a judgement: a probe row given up before
      the judgement takes no item, even where it lands after. Tests: *A late probe row is judged
      with the others*, *No bid follows a settling run row* and *A row given up before judging
      does not reopen it*
- [ ] 2.11 The Igor that judges appends a judgement row of a new kind, naming the condition key,
      the occurrence row that started the cooldown, the verdict and every probe row of the cooldown
      its read showed. `conditionOf` takes the
      verdict from the first judgement row of the cooldown in storage order, and treats a probe
      row of the cooldown that row does not list as ended. An Igor that finds no judgement row,
      with the cooldown ready to judge, judges it, so a failed or given-up append is written again
      at the next read. Tests: *A judgement row lists the probe rows it judged*, *A probe row landing
      after the judgement row ends nothing*, *A judgement row that fails to land is written again*
      and *Two judgement rows for one cooldown agree*
- [ ] 2.12 Judge only from a fresh read through task 1.5's `readLog`, made at least a probe
      settle interval, by the judging Igor's clock, after its first read that showed a meeting or
      clearing run row of the cooldown, and judge nothing from it where task 2.3's read would
      fail. Tests: *A judging read shows a probe row landed before it*, *A read before the probe
      settle interval judges nothing* and *A judging read that fails judges nothing*
- [ ] 2.13 A probe row names the occurrence row its bid read as current, and belongs to that
      occurrence's cooldown whatever its storage order. `conditionOf` takes each probe row's
      cooldown from the occurrence row it names, not from where it sits after the last
      occurrence, both to pick the deciding probe row and to judge and list probe rows.
      Tests: *A probe row filed after a new occurrence stays in its own cooldown*
- [ ] 2.14 Give every run row, `check` row and void row an identifier unique to the row when it
      is written, in the append path every writer shares, so that rows other changes add, such
      as further `check` rows, which #175 adds beside those `serve`'s App-credential check already
      writes, and #173's run rows, carry one too; on `main` a `SpendRecord`
      (`src/budget.ts`) carries `at`, `kind`, `seat`, `role`, `costUsd`, `cures`, `denials`,
      `tokenFingerprint`, `workerless`, `item`, `key`, `met`, `discriminator` and `void`, and no
      identifier. A probe row names its occurrence row by that identifier. Where two of a
      cooldown's probe items' run rows meet the condition, the first in storage order is the
      occurrence row, the two count as one recurrence, and a probe row naming either counts in
      the cooldown the occurrence row starts. Tests: *A run row, a check row and a void row
      carry identifiers*, *A probe row names its occurrence row's identifier*, *Two meeting run
      rows at midnight start one cooldown* and *A meeting run row accepted late ahead of the
      occurrence row replaces it*. Whatever row starts a cooldown is its occurrence row and
      carries an identifier, including the row ending a probe after which another capability's
      rule starts a further cooldown: that probe's run row, or, where the probe has no run row,
      its void row. Tests: *A further cooldown after a probe run that met nothing names that run
      row* and *A further cooldown after a probe with no run row names its void row*
- [ ] 2.15 Count a run row from a run begun before its condition stopped the scope, which names no
      probe row, in the cooldown whose occurrence row is the latest before it in storage order, as
      a run row of that cooldown: a meeting one is a new occurrence, a clearing one
      counts as clearing in that cooldown's judgement, and it ends no probe row. Tests: *A
      clearing run already under way is judged with the probe items* and *A meeting run already
      under way starts a new cooldown*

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
- [x] 4.3 Check that the probe's lapse bound exceeds by at least 5 minutes the longest a live probe
      row can go before the run row that ends it, and record the largest claim settle interval
      that keeps the margin, since the claim settle interval falls inside that life, between the
      reread and the run. The largest claim settle interval is 10 minutes, and task 2.8 caps a role there. The lapse bound, `PROBE_LAPSE_MS`, is the run ceiling plus 90 minutes, sized so seven condition keys, #150's retried writes, #150's spec-check call and a 10-minute claim settle interval fit, with 14 minutes 30 seconds to spare; the Rationale entry for *A role whose claim settle interval
      would break the lapse margin is refused* in `openspec/specs/stuck-conditions/decisions.md`
      holds the parts measured and the sum. Task 2.8 refuses a role over it, and the shipped
      default of 10 seconds is under it
- [ ] 4.4 Before archiving, check that each of these needs is in the issue body of the change it
      names. File an issue for any need not met by then, and tick this task with a pointer to
      that issue, or to the issue bodies where every need is met:
      - #175 and #171: their copies of *A condition clears by not recurring, and a probe is what
        observes that* must restate this change's MODIFIED text. Their copies of *A condition's
        scope is its cure's scope* carry a copy of the scenario *A probe is taken once*, which this
        change rewords where it stands, under *A condition is rebuilt from the execution log
        alone*; they must drop their copy, or once either of them and this change have both archived, the old scenario
        contradicts the new one
      - #217 (`redact-state-branch`): its text states that redaction keeps these matches working
        on the values as the log holds them, as it does for deferrals and watermarks: an Igor
        finds its own probe row by its identifier and item, and matches by identifier a void row
        to the probe row it names and a probe row to the occurrence row it names
      - #150 (`follow-the-two-gate-workflow`): its text states, as a named exception to this
        change's *Which probe runs settle a condition*, that when #150's probe for the drafts
        condition opens no pull request, a full fresh cooldown passes before the next probe. This
        change's requirement stays general and does not change for #150: a probe run that neither
        meets nor clears the condition, such as a run that observes nothing, settles nothing, and
        the next item may probe at once, as that requirement's scenario *A probe run that observes
        nothing settles nothing* shows. Under this change's *A row that starts a cooldown is
        its occurrence row*, the occurrence row of #150's further cooldown is the row ending the
        drafts probe: its run row, or, where the probe has no run row, the void row ending its
        probe row, which carries an identifier of its own as every void row does. #150's clause
        that, where the probe has no run row, counts the further cooldown from the log row
        appended when the item was taken as the probe, its probe row under this change, must count
        it from that void row instead. The next probe row names that
        row's identifier
      - #140 (`directed-interaction`): #140 defers a mention while a condition stops work in the
        scope, and makes the earliest held mention whose run could hit the condition's fault the condition's probe
        item. The Igor taking that mention bids with a probe row and waits for the reread like
        any other probe item, its run row names that probe row, and #140's text allows for a
        second probe item, the one the midnight exception lets through, rather than saying "one
        probe item". #140 defines answer-only runs and archives after this change, so #140 carries the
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
      - #189 (`loop-verifies-commands`): a second worker run and up to two rounds of checks, each round
        allowed up to 60 minutes, fall inside a probe item's life between its probe row and its
        run row. The lapse bound leaves 85 minutes past the run ceiling once the 5-minute margin
        is taken off, of which 14 minutes 30 seconds are spare, and those cannot hold them. #189's text must keep a
        probe item's life at least 5 minutes inside `PROBE_LAPSE_MS`, by raising that constant or
        by keeping the second run and the checks out of a probe item, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on lengthening a probe item's life requires
      - #82 (`stopped-scope-visible`): its listing shows "when its probe is due" as an instant.
        Under this change's *A probe is due once its cooldown has passed and no probe row holds
        the scope*, a probe is due only once no probe row holds the scope as well. #82's text must
        say that the instant its listing shows is when the cooldown passes, the earliest the probe
        can be due, and that a probe row still holding the scope can delay it
      - #150 (`follow-the-two-gate-workflow`), needs apart from its keys: its two-phase probe run
        writes its run row at the observing step, before the consistency read, fix round,
        second read and archive step that follow its worker's push, which keeps a probe item's
        life inside `PROBE_LAPSE_MS` less 5 minutes, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on lengthening a probe item's life requires.
        And its task 13.26 adds a row of its own kind that ends a probe. #150's text must make that
        row name the identifiers of the probe rows it ends, as *A probe row names its bid, and a
        void row the probe row it ends* requires, and #150's code must extend this change's probe
        code to read that row as a run row, ending those probe rows and counting in their
        cooldowns. #150's text also stops saying this change lapses a probe row at the
        run ceiling plus 60 minutes: its Rationale entry *A two-phase probe run writes its run row
        at the step that observes its key*, its Rejected entry against a longer lapse bound, and
        its task 13.43 say the bound is now `PROBE_LAPSE_MS`, the run ceiling plus 90 minutes
      - #82 and #208: their scenario *A stopped role leaves the service running* says the service
        "probes once the condition's cooldown has passed". Under this change a probe row of an
        earlier cooldown can hold the probe past that, and only the Igor whose row decides takes
        the item, so their text must say the service probes once the probe is due
      - #150 and #173: each adds conditions a probe item can probe, #150's
        `role:<role>:drafts` and `instance:<role>@<host>:spec-check` and #173's role key for a
        missing App permission. Each condition key a probe item appends a probe row for adds about
        6 minutes 30 seconds to that row's life: the 30-second append deadline, the 5 minutes 30
        seconds of probe settle interval and the read after it, rounded up. `PROBE_LAPSE_MS`, the
        run ceiling plus 90 minutes, is sized for seven keys, #150's two and one of #173's beside
        today's four, with #150's retried writes, #150's spec-check call and a claim settle interval
        at its 10-minute cap, as the Rationale entry for
        *A role whose claim settle interval would break the lapse margin is refused* sums it.
        Whichever of the two archives second checks its keys against that sum; a change that adds
        more keys raises `PROBE_LAPSE_MS`, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on lengthening a probe item's life requires
      - #173 (`pre-worker-breaker`): it keeps its workerless and cure-key run rows so that they end
        a probe, by item, as the probe code from #101, the change that added probes, reads them.
        Under this change a run row ends only the probe rows it names, so those rows name the
        identifiers of the probe rows they end, as *A probe row names its bid, and a void row the
        probe row it ends* requires. A probe row that no run row names is left holding the scope
        until it lapses
      - #143 (`read-seat-windows-from-the-stream`): its copy of *Timing values are configurable
        with stated defaults* keeps this change's exceptions, the probe lapse bound among them, as
        well as #143's own exception for the seat probe's intervals, and its scenario *The
        intervals fixed in code are named* names the probe lapse bound too; and its edit to `openspec/specs/stuck-conditions/decisions.md`
        adds a Constraint that a seat probe, the model call #143 makes on a seat's token to read
        its window, writes no probe row: a seat probe takes no item, and a probe row would hold
        a stopped scope as if an item were being probed
      - #242: its retry of every state write the branch refused leaves out a probe row's append,
        which stops at its deadline. Its copy of *Timing values are configurable with stated
        defaults* keeps this change's exception for the probe's append deadline, probe settle interval and
        probe lapse bound.
        Both changes copy `work-claiming`'s *A claim is verified after a settle interval*, so
        whichever archives second carries the other's edit: if #242 archives second, its copy says
        "claim settle interval", keeping the claim's interval named apart from the probe settle
        interval; if this change archives second, its copy first takes in #242's rule that the
        claim's re-read looks for a stop said since the item was read. And #242's design decision
        25, which leaves a probe keepalive and a 30-minute maximum poll interval to this change,
        drops them, and its decision 17, which says this change proposes that poll interval, drops
        that statement. This change needs neither the keepalive nor that poll interval: #242 left both
        to this change in case the lapse margin failed, and task 4.3 found that `PROBE_LAPSE_MS`
        outlasts a live probe row by at least 5 minutes for any claim settle interval up to 10
        minutes.
        #242's adopted claims wait for a free slot without being given back, so a probe
        item adopted after a restart can wait out the workers ahead of it, which the lapse margin
        does not allow for. #242's text must keep that wait inside the margin, or say what ends
        the probe row of an adopted probe item, as the Constraint in
        `openspec/specs/task-execution/decisions.md` on lengthening a probe item's life requires
- [ ] 4.5 At archive, move this change's `model/` directory to `openspec/specs/stuck-conditions/model/`, where spec-check
      keeps a capability's models, and point `.github/workflows/tla-probe-claim.yml` at it in
      place of the archived change's path it watches today
