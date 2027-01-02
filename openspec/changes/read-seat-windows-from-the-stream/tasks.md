## 1. Before building against it

- [x] 1.1 **Taken before anything below is built, and gates the seat probe.** Measure whether a seat
      below every warning threshold emits a `rate_limit_event` at all, and if it does, whether the
      event carries `utilization` and `unifiedWindows`: one minimal `claude -p … --output-format
      stream-json --verbose` call under the seat's `setup-token`, with the full stream kept. Done,
      on a seat at 43% of its session and 11% of its week: an event arrives, with `utilization` and
      `resetsAt` per window in `unifiedWindows`; the top level carries `status`, `resetsAt` and
      `rateLimitType`, and no `utilization`. So the seat probe's design in section 6 stands. The captures are in `captures/`, and seat-budget's decision record cites them under
      *The reserve is untouchable*, as evidence of when a run's events arrive
- [x] 1.1a In the same capture, record **when** in a run each `rate_limit_event` arrives relative to
      the run's first and last API call, which bounds how far one worker can carry a seat past the
      seat's line. Done, on two captured runs, of one API call and of three: one event per run,
      right after the first call's response, and none after later calls. Each capture keeps only its
      events and five fields of the stream's opening `init` message; the three-call one's
      `capture_note` line also says when its event arrived. Task 1.1b measures a longer run
- [x] 1.1b Record how many `rate_limit_event`s an ordinary run carries, and when. Done on
      2026-12-25, on one nine-call run: three events, after the first, second and seventh calls,
      with the session at 0%, 1% and 2%. It looks as though an event comes with the first call and
      then whenever a window's figure moves by a whole percent. That is an inference from one run.
      If so, a run's last event leaves less than about one percent of a window unseen, and the item
      after that run is admitted on a reading that holds nearly all of the run's spend. Nothing
      stops an admitted item's run at the line, so a worker's overshoot is about one run, as
      seat-budget's decision record says under *The reserve is untouchable*. The run crossed no
      warning threshold. No run that crosses one is needed, because a warning decides nothing. The
      sequence is in `captures/2026-12-25-nine-call-run-event-sequence.jsonl`
- [ ] 1.1c When a never-used seat is available, before anything else runs on it, repeat 1.1's
      capture on it, and add to seat-budget's decision record, under *A seat nothing has read is
      probed on the Igor server with its own token*, whether a seat with no current week gets an
      event. A seat with no current session does: on 2026-12-25 the call that started a Pro seat's
      session got one, with `five_hour` at 0 and the week at 1%. A seat whose
      week has just reset gets one too: see `2027-01-02-first-call-of-a-week.jsonl`. If a never-used seat gets no
      event, one with a reserve stays unread and is not drawn on, and `igor budget` says that nothing
      has read it
- [x] 1.2 Test the parser against the events captured in `captures/`, and against the 2026-09-27
      event that `docs/architecture.md` §6.3.3 quotes, so that it is tested against what the
      provider sent rather than what was guessed. Don't use `2026-12-25-nine-call-run-event-sequence.jsonl` as a
      fixture: it holds summaries of events, not the events themselves
- [x] 1.4 Closed for this change by moving it to issue #284, where it is still to do: capturing
      an event with `isUsingOverage: true`. No such event has been captured. The requirement *A
      seat spending extra usage has no headroom* was taken out of this change's `seat-budget`
      delta and is quoted in the issue. So is the wording about extra usage that was in four other
      `seat-budget` requirements:
      - *A newer reading of an instance replaces an older one*
      - *The line is checked against the newest unreset reading, a refusal included*
      - *Older session readings lapse once an event shows no session*
      - *A role has a seat it can spend when the gate would choose one now*

      *Extra usage holds a seat probe off* stays in this change: task 6.1 builds it without waiting
      for a capture
- [x] 1.5 Capture a real refusal (#57) of a worker run, with its `rejected` event, and one of a
      triage call, and check *A refusal the stream reports is not recorded twice*, *A refusal no
      stream row records comes from the envelope* and task 3.3 against them. Done on 2026-12-31, on
      Claude Code 2.1.358, on a Pro seat whose session was used up:
      - **Worker run.** Its one event is `rejected` and names `five_hour`, with its reset. Its
        envelope reports the refusal too, by a 429 status. As the first requirement and task 3.3
        say, Igor records one row for the refusal, from the stream, at 100% of the session.
      - **Triage call.** It has only an envelope, with a 429 status, no `rate_limit_info`, and a
        reset given only in its text, as an hour, which Igor does not read. The worker run's
        envelope has the same status and text, and no `rate_limit_info` either. As the second
        requirement says, Igor records a worker run's refusal from such an envelope where the stream
        holds no event, and the row then has no reset. Igor does not record a triage call's refusal:
        that is #75's work.

      Both calls were refused at their start. No refusal midway through a run has been captured. A
      week's refusal has been captured only as its event, in `2027-01-02-refused-week.jsonl`. The captures
      of these two calls are `2026-12-31-refused-worker-run.jsonl` and
      `2026-12-31-refused-triage-call.jsonl` in `captures/`, and tests run on both
- [ ] 1.6 Once sections 4, 6 and 7 are built, close issue #69, which asks how old a reading may be
      before the line distrusts it, with this change's reasoning. A reading needs no age limit. A
      reading that is too low, because the seat was used since, can let one item start for each worker,
      and that item's run brings a new reading. A reading that is too high, because the
      provider returned the usage to 0 early, holds the seat back, and a held seat is probed every
      hour (*A seat held by a reading is probed once an hour*). Closing the issue is the whole of
      this task: no doc is edited for it
- [x] 1.7 Check that a seat's reading counts its owner's own use: read a seat, have its owner use
      the account under their own sign-in, and read it again. Done on 2026-12-31, on a Pro seat:
      after the owner's chat at claude.ai in a browser, the session's usage had risen from 0% to 3%
      of its limit and the week's from 0% to 1%. Apart from the two small calls that took the
      readings, that chat was the only known use of the account in that time. So a reading counts
      the owner's use, and that use brings a seat nearer its reserve line, past which Igor starts no
      new work on it. The 3% reading was compared with the session figure on the account's usage page,
      which showed about 5%, as the owner recalled afterwards; the difference is unexplained. A third
      reading, taken after heavy use through the seat's own `setup-token`, said 79% when the page
      showed 79%. Seat-budget's
      decision record holds the measurement and both comparisons as Evidence on its *A worker run's
      rate-limit event is recorded as a reading of the seat that paid* entry
- [ ] 1.8 Before archiving this change, take the measurements below again, on the Claude Code release
      that the image then pins (task 1.10). In the decision records of `seat-budget` and `stuck-conditions`, update
      the Evidence lines that rest on them to the new release, and report to the repository's owner
      any result that differs.
      - The probe as specified, last measured on 2.1.358 (task 6.0a), and the `apiKeySource` its
        `init` line reports, last measured on 2.1.303. It was `none` although the token worked,
        which is why only a `rate_limit_event` shows that a token answered. If #174
        (`pinned-skills`), which adds arguments to every call Igor makes, is built by then and its
        final arguments differ from the ones measured, measure with its final arguments.
      - What a call loads from the directories above the one it runs in, last measured on 2.1.303.
        Task 1.10's call measures this and the `apiKeySource`.
      - `claude -p /usage` under a `setup-token`. On 2.1.358 it reported no window on a Pro seat or
        an Ultra seat (2026-12-25), so the seat probe is needed. The image pins 2.1.358, so this one
        needs no repeat. Only if the pin moves again before this change is archived, run the command
        on both seats. If the newer release reports a seat's windows, tell the repository's owner,
        since Igor may then need no seat probe.
- [x] 1.9 Capture a `rate_limit_event` on a seat of an account with no five-hour limit, and record
      whether it carries a five-hour window. Done, on 2026-12-25: an Ultra seat's event reports only
      `seven_day`, and a Pro seat's reports both windows, with `five_hour` at 0 on the call that
      started the session. So an event without a five-hour window shows that the seat has none. The captures of these two seats' events are in `captures/`, and seat-budget's decision record cites them
      under *A seat with no session window is judged on its week alone*
- [ ] 1.9a If the provider resets a seat's usage early, compare the last reading Igor recorded
      before it with the first one after, each with its time, and keep both `rate_limit_event` lines
      where they still exist. Record in seat-budget's decision record, under *A seat held by a
      reading is probed once an hour*, whether the usage drops and the window keeps its reset time.
      Nothing waits on this. If no early reset has been captured when this change is ready to
      archive, file an issue for it and tick this task with a pointer to the issue
- [ ] 1.10 Before this change merges, the repository's owner makes one call in the rebuilt image,
      because it needs a seat's real token. It serves as step 3 of `docs/deployment.md`'s *Upgrading
      the `claude` pin* and takes two of task 1.8's measurements. It is made by a script, given to the
      owner, that differs from step 3's command in two ways. It runs the call in a directory whose
      parent holds a skill in `.claude/skills`. A real probe refuses such a directory, so the script
      leaves that check out. It also keeps the call's `init` line, which gives the `apiKeySource`,
      and lists the skill if the call loaded it. Steps 1 and 2 are done: the image pins 2.1.358, the release the probe and
      the refusal event were measured on. Step 4, one Igor working one small item, waits for the first
      Igor to be set up: [#299](https://github.com/adamstallard/igor/issues/299)

## 2. Parsing, in `src/execute.ts`

- [x] 2.1 In `claudeWorker`'s `consume`, hand each `event.type === 'rate_limit_event'` to the
      runner's caller with the instant it arrived, through `onRateLimit`. A caller that keeps the
      last one (3.2) has the run's reading even where the run fails or is killed. The runner
      returns the terminal `result` as it did before
- [x] 2.2 `readingFrom(event, arrivedAt)` — pure and non-throwing, giving undefined for what it
      cannot read as `asIso` in `src/execute.ts` does: per window,
      `utilization` × 100 and `resetsAt` from epoch seconds via `fromEpoch`; `five_hour` →
      `session`, `seven_day` → `week`, any other window
      name dropped; which window
      `rateLimitType` names; `status`,
      `surpassedThreshold`, `isUsingOverage` kept where they are the right type and dropped where
      not
- [x] 2.3 Take per-window figures from `unifiedWindows`. Where the event has no `unifiedWindows`
      mapping, and only there, use the top-level `utilization`/`resetsAt` for the window
      `rateLimitType` names. A `unifiedWindows` that lacks that window gives no fallback
- [x] 2.3a Return `noSession` in the reading: whether the event shows that the seat has no session
      window. It is true where `unifiedWindows` holds a `seven_day` whose `utilization` can be read and neither `unifiedWindows` nor
      `rateLimitType` names `five_hour`, false where either names `five_hour`, and absent otherwise
      (*An event shows no session window only where it names none*). Tests: true for the Ultra
      capture; false for the Pro one and for a `five_hour` entry that cannot be read; absent for an event that names no `five_hour` and has no `unifiedWindows` or no readable `seven_day`
- [x] 2.4 Tests: the event `docs/architecture.md` §6.3.3 quotes parses to both windows; the runner
      hands over several events in order, so the last handed over is the run's last; a
      malformed or partial event yields no reading for what is missing and never throws; valid
      JSON that is not an object is still skipped; an unknown window name is not mapped;
      `usageScopes` is not read, so an event whose `usageScopes.others` holds an entry with
      `at_limit: true` gives the same reading as one without it

## 3. Recording

- [x] 3.1 Add `'stream'` to `Observation`'s `source` (9.4 removes `'usage'`), and add optional
      `named` (this row is the window the event's `rateLimitType` named), `status`,
      `surpassedThreshold` and `isUsingOverage`; rows without them read exactly as today. Add an
      optional `noSession`, true or false, on the week row of a stream event, holding 2.3a's value
      (*The log records that an event showed no session window*)
- [x] 3.2 `execute` keeps the last event its worker's `onRateLimit` handed over and returns the
      reading on its result, as `reading`. `recordExecution` writes one observation per window of
      that reading through `recordObservation`, against the seat the run was charged to, with `at`
      the instant the event arrived, never the time `recordExecution` runs. A run whose publish
      threw after its worker returned keeps its reading too (`standIn` in `src/loop.ts`)
- [x] 3.3 Every stream row is `source: 'stream'`. A `rejected` event of a run that ended in error
      is written as a refusal: at 100% of the window it names, with that window's reset. A run
      ended in error unless its envelope, the terminal `result` of 2.1, states `is_error: false`,
      so a worker that threw without an envelope ended in error. Three kinds of `rejected` event
      are no refusal, and each window they report is written at the figure they give for it: one
      of a run whose envelope states `is_error: false`; one that names neither the session nor
      the week; and one that gives no reset for the window it names. Where a run of the last two
      kinds was refused, its envelope records the refusal (3.4)
- [x] 3.4 When the stream reading is a refusal, the envelope path in `recordExecution` writes no
      second row for the same run. When there is no event, or the reading is no refusal, the
      envelope path writes its row as it did before
- [x] 3.5 `recordReading` appends each row only once the previous append has finished:
      `appendRecord` can lose one of two appends made at once to the same day's file. The row that
      records a refusal is appended before the run's other observations, since the first append to
      fail skips the rest
- [x] 3.6 Tests: a run with an event appends two rows against the charged seat with the arrival
      instant; a run without one appends none;
      a refusal carried by both stream and envelope appends one row at 100%, from the stream; a
      run that was killed or stopped after it received an event still records it
- [x] 3.7 `runReading` and `recordReading` (`src/execute.ts`) are the one path every model session
      of an item's work is read and recorded through, against the seat whose token that session
      used (*Every model session of an item's work yields a reading*). The worker's session is the
      only one the Igor starts while it works an item, so nothing else calls the two functions
      for an item. Test that a second reading recorded through them, as a later session's would
      be, appends its rows against the seat it is recorded for, timed at arrival
- [x] 3.8 `usageLimit` (`src/execute.ts`) drops a reset more than seven days and one minute away,
      as it drops one already past (*A reset further away than any window lasts is ignored*). Test
      that a refusal whose text quotes a date months away is recorded against the session with no
      reset, and that a reset exactly seven days away is kept


## 4. Feeding the gate and the report, in `src/capacity.ts`

- [x] 4.1 `capacityFor` and `resetAnchor` read stream rows through their existing newest-wins
      paths. `spentFor` takes the window's newest reading by `at` from `standingReading`. It
      reports the window shut only where that reading is at 100% or over and its reset has not
      passed, so a reading at 100% no longer keeps the window shut once a later reading is
      lower. The order of readings follows *The newer of two readings is the one taken later*: of
      two rows with the same `at`, the higher figure counts as the later, and a row's place in
      the log never orders it. `standingReading` skips a row that names a model. Test that a
      newer stream row supersedes an older one, that a row with a lower figure taken after a refusal
      lifts it, that one taken before the refusal and recorded after it does not, and that the
      run's own spend is left out of the capacity estimate's spend by `at`
- [x] 4.1a `sessionlessSince` works out from the log whether a seat has a session window. It takes the seat's `stream` rows that are session rows, or week rows with a
      `noSession` value. Among them, it finds the rows with the latest `at`. The seat has no session
      window if one of those rows is a week row with `noSession: true`. `standingReading`
      skips every session row taken before the latest of all the seat's week rows with
      `noSession: true`. It still skips them after a later event reports a session window again,
      because their window has reset. The gate, the probe selection, the `budget_share` measure
      and the report read the session through `standingReading`, so they skip those rows too
      (*Older session readings lapse once an event shows no session*). Once a seat found to have no
      session window has no session row left to read, the gate judges the week alone and the session
      makes no probe due. A week row that shows a seat has no session window still shows it after
      the row's own reset has passed (*A record of no session window outlives the week's reset*).
      Tests: each scenario about a seat with no session window, and one that reads the log back from
      disk
- [x] 4.2 Closed for this change by moving it to issue #284, where it is still to build: making
      the gate pass over a seat whose reading has `isUsingOverage: true`
- [x] 4.3 Reporting presents an unexpired reading with its time, and a reading past
      its reset as not bearing on the present. Tests for both
- [x] 4.4 `boundsForSeats` hands the gate, per seat and window, the window's newest reading
      that names no model, of any source, where that reading's reset has not passed. It is
      `reading` on `SeatBound` (`src/capacity.ts`), with the instant it stops bearing on the
      window. Where the seat has no session window, the session's `SeatBound` carries
      `noSession: true`. A refusal row counts as
      100%, whatever recorded it: a worker run's stream or envelope, a seat probe, or a refused triage
      call (#75). That is the gate's only input for the line;
      the capacity half stays for the report. Test that a seat whose runs carry no events keeps
      its older readings until their resets pass, and has none after
- [x] 4.5 Capacity stays, as a report only. Reword the comments that make it a bound:
      `CapacityAndSpend` (`src/capacity.ts:396-415`, "the spend cancel out of
      `spend ≥ (1 − reserve) × capacity`", "the one shared sum the reserve is a bound on"),
      `SpentWindow.estimated` (`:390-392`, "cannot overrun anybody's floor"), the `vouched` comment
      in `boundsForSeats` (`:512-516`), and the co-consumer paragraph on `capacityFor`
      (`:256-258`). Keep the tests in `test/capacity.test.ts` 'a seat capacity estimate' (`:308`),
      'a limit error lowers the estimate that permitted it' (`:390`), 'a co-consumer makes the
      estimate low, not high' (`:434`) as tests of a reported figure, and reword any that assert
      it bounds a seat. 'a declared capacity' (`:448`) is removed in task 14.1, together with
      `capacity_estimate`

## 5. Saying so, in `igor budget`

- [x] 5.1 Where `igor budget` says which observation a capacity figure came from, the phrase
      ends with that observation's source in brackets, such as `(limit)`. For an observation
      whose source is `stream` the brackets hold `rate-limit event`, as below, which is true of
      a worker run's event and of a seat probe's. **May be
      reworded**, provided it still tells a `stream` row from a `limit` one:

      ```
      $20.00 capacity observed, from 86% used at 2026-09-27T14:02:11.000Z (rate-limit event)
      ```

- [x] 5.2 A seat whose newest unexpired reading of a window carries `allowed_warning` shows a
      line under its rows. It is shown on every seat, one whose usage `/usage` reported
      included. **May be reworded**, provided it names three things: the provider, as the
      source of the threshold; the window; and the time of the reading:

      ```
      !  the provider warned at 2026-09-27T14:02:11.000Z that seat "adam" is past 75% of its week
      ```

      Where the reading carries no threshold, the line ends `has passed a warning threshold of
      its` and the window's name.

- [x] 5.3 Closed for this change by moving it to issue #284, where it is still to build: the
      reason `igor budget` prints for a seat passed over for extra usage, with its wording
- [x] 5.4 `/usage` reports no window to the token of some seats. `readUsage`'s error for
      such a seat said the seat cannot be measured, and `igor budget` printed that error under
      the seat's rows. The error now says only that `/usage` reports no window to the seat's
      token, and `igor budget` does not print it. Where either window has an unexpired reading,
      and a refusal counts as one, `igor budget` prints no line where the error was. Where
      neither window has one, it prints the line below. **May be reworded:**

      ```
      !  seat "adam" has no unexpired reading: /usage reports no window to its token, and no worker run or probe has read a window of it since that window last reset
      ```

- [x] 5.4a The session row of a seat with no session window (4.1a) says so, in the words below,
      and shows no figure, reserve, reserve line or headroom. Where a run was refused for the
      session after the event that showed the seat has no session window, that refusal is a
      reading, and the session gets an ordinary row. The words below **may be reworded**,
      provided the row is not mistaken for one of an unread window:

      ```
      no session window — the provider reports only a week for this seat
      ```

- [x] 5.5 Tests that each of 5.1, 5.2, 5.4 and 5.4a appears where it should and nowhere else.
      Printing a reason for a seat passed over for extra usage is issue #284's work, and that
      reason's test is written when that work is done

## 6. The seat probe, on the server

- [x] 6.0 Before building 6.1-6.3, measure that a probe in the specified configuration, `HOME`
      and working directory both empty, no tools and only the seat's token, still gets a
      `rate_limit_event`. If it does not, the probe is a question for the owner. Done: it gets
      one, on Claude Code 2.1.303, as the `stuck-conditions` decision record says in its
      entry on how a seat probe counts toward the seat's credential condition and clears that
      condition. The event is the sign there that the provider accepted the token
- [x] 6.0a Measure that the probe with the shared arguments #174 (`pinned-skills`) plans,
      `--plugin-dir` among them, still gets a `rate_limit_event`, and its cost. Done on 2026-12-25,
      on Claude Code 2.1.358, before #174 is built, with one plugin that holds one skill: the call
      got one event with both windows. The plugin added nothing to the call's input. The cost is in
      seat-budget's decision record, under *A seat nothing has read is probed on the Igor server
      with its own token*
- [x] 6.1 In the serve loop, select the seats to probe: the deployment declares seats; a probe is
      due (below); no unexpired reading with `isUsingOverage: true` holds the seat, as *Extra usage
      holds a seat probe off* says; no probe of it recorded by any Igor in the last hour; no probe
      of it that this process started is still running; and every probe of it in the last five hours
      got an event, was refused for a usage limit or was answered with an authentication failure. A
      probe is due for any one of these reasons: a window the seat has (4.1a) has no unexpired
      `stream` observation; the gate starts no work on the seat for this process's role because of a reading
      at 100%, at or past its reserve line, or that puts the role at its `budget_share` ceiling (*A seat
      held by a reading is probed once an hour*); or task 6.7 asks for one, for an open credential
      condition. Where a probe is due but the overage flag, the hourly limit, a running probe or the
      five-hour back-off holds it off, make the probe once none does (*A seat probe that was held
      off is made once nothing holds it off*). Build the rule that a reading with `isUsingOverage: true` holds a probe off, on the flag as it stands, without waiting for the capture issue #284 asks for, which would confirm that the flag means the seat is spending extra usage. If the flag means something else, the cost is a seat not probed until the flagged reading expires. That is the smaller cost: a probe of a seat that is spending extra usage could be billed, for a call that does no work. Skip a seat
      whose token is not available. Until #171's code lands, also skip a seat that names no token.
      #171's code refuses such a seat, so this second skip never fires after that and does no harm.
      #171 leaves it in place, and #175's task 1.10 removes it along with the live `/usage` read;
      this change's task 16.4 checks that #175's task does so
- [x] 6.2 Spawn the probe with the environment written out as `claudeWorker` writes a
      worker's (`docs/architecture.md` §6.3.2), as the Igor's own Unix user, not through #175's worker user: `sudo` to the
      worker user resets `HOME` to that user's home, which would undo the empty `HOME` below,
      and the probe runs no repository code that needs a separate user.
      Give it only that seat's token. Run it from the working directory 6.9 makes and checks,
      with `HOME` set to the second directory 6.9 makes, not the home a worker is given.
      Use `TRIAGE_MODEL`, a trivial prompt, tools denied and `--output-format stream-json
      --verbose`. Where #174 (`pinned-skills`) is built, take the arguments every call gets from
      its shared argument builder, `--setting-sources user` and `--strict-mcp-config` among them:
      measured on 2026-10-18, a call without `--setting-sources user`, run from a directory under a user's home that holds `.claude`, loaded that home's skills although its own `HOME` was empty. Where #174 is not built, pass `--setting-sources user` and
      `--strict-mcp-config` directly. Reuse 2.1–2.3's parsing
- [x] 6.3 Record its event through 3.2's path as `stream` rows, timed at arrival. Record every
      probe, an error exit included, on a spend row of `executions.ndjson` with a `kind` of its own,
      `seat-probe`, against the seat, with its cost (0 where none was reported) and its answer: a
      readable event, a usage-limit refusal, an authentication failure or none of these. 6.1's
      hourly limit and five-hour back-off read these rows. Code that counts runs skips a row with a
      `kind` (`runsOf` in `src/budget.ts`), so have the code that totals a seat's spend for
      reporting and derives its capacity take `seat-probe` rows as well. `roleSharePercent` goes on
      taking only the rows `runsOf` returns, which leaves `seat-probe` rows out, so a probe's cost
      is in neither the role's cost nor the total it is divided by. Test that a `seat-probe` row
      changes no role's share. `observes` in `src/conditions.ts` needs no change: it already ignores
      a row of any kind but `check`. Test that a `seat-probe` row neither opens nor clears any condition, and changes no condition's count of occurrences. Where 6.7 has a probe write a `check` row too, that is a
      second row, with no cost. Where no event arrived, record no observation, except for a usage-limit refusal, which is recorded as a worker run's is
- [x] 6.4 Tests: a seat that declares a reserve and has no reading is probed once; a probe that a limit held off is
      made as soon as no limit holds it off; the probe runs with an empty `HOME`, the cheapest
      model, the trivial prompt and no tools; a seat with an unexpired reading of both windows is
      not probed for want of a reading; a probe this process started and is still running is not
      doubled; an overage seat is not probed until the reset; a seat refused for a usage limit, one whose reading is past its line, and one whose role is at its `budget_share` ceiling are each probed once an
      hour, and a lower reading from that probe lets work start; a seat refused for a usage limit whose probe is refused again stays shut and is probed again an hour later, with no five-hour back-off; the
      hourly bound and the five-hour back-off hold; a probe's cost is recorded as a probe; a probe
      with no event records no reading and is not retried in a loop; another Igor's probe within the
      hour holds this one off; the probe's cost appears in `igor budget`'s spend; the probe runs from an empty directory, and is refused where a directory above that one holds `.claude` (6.9 tests the
      rest of the directory check)
- [x] 6.5 `igor budget` marks a figure that came from a probe as such, says that a seat's probe returned no reading, or says that its probe was not spawned and that the log names the cause, so
      an operator can tell these from a seat nothing has read. The words it prints are the implementer's to choose
- [x] 6.6 Build the probe's intervals as constants, not configuration (*A seat probe's intervals
      are fixed in code*): at most one probe per seat per hour, and the
      five-hour back-off, with its exceptions (6.7 and a probe refused for a usage limit). Test
      that a seat declaring `probe_interval_minutes` is refused as an unknown key
- [x] 6.7 A probe answered with an authentication failure (401) appends to `executions.ndjson`, beside its spend row, a `check` row of `seat:<id>:credential` that found the credential refused, with the credential's full hash. While the condition does not stop the seat, that row counts
      as one occurrence of the seat's credential condition, opening it at #101's recurrence
      threshold; while the condition stops the seat, the row counts as nothing, as #228's *In a
      stopped scope, only probe runs settle its condition* has it. A seat probe appends no row of kind `probe`, the row by which an Igor takes a condition's probe item (*A seat probe writes no probe row*). Where a read of the log
      made after the probe's answer shows any refusal counting toward the condition, open or not, a
      probe that gets a `rate_limit_event` appends a check row of `seat:<id>:credential` that found
      the condition not holding (`met: false`). Before the condition opens, that row sets the count
      back to zero, as `conditionOf` already reads such a row. Once it is open, the row clears it:
      `clearsAtOnce` in
      `src/conditions.ts` (#228's task 2.15), which returns false for every row, is changed to return
      true for a `check` row of a seat's credential with `met: false`. A probe with neither an event nor a
      401 appends no check row, so it changes no count. A 401 is not "no
      event": the five-hour back-off does not follow it. Once a seat's credential condition has
      opened at the recurrence threshold, and until it clears, the back-off holds off no probe of
      the seat. Before it opens and after it clears, the back-off applies, counted from the
      seat's last probe that got neither an event, a usage-limit refusal nor a 401. A seat whose credential condition is open is selected by
      6.1 as a clearing check whatever its readings, still under the hourly limit and the overage
      exclusion. Tests: a 401 records one occurrence and no reading, and enough of them open the condition; a 401
      while the condition stops the seat is no occurrence and no `judgement` row names it; no seat probe appends a row of kind `probe`; a probe that gets an event clears the open condition, and
      its reading is recorded; a probe that gets an event between the second refusal and the third
      keeps the condition from opening; one that gets neither an event nor a 401 there lets the third
      refusal open it; a probe that gets an event on a seat with no refusal counting appends no check
      row; a stopped seat is not re-probed within the hour; a stopped
      seat's probe that errors is followed by another after an hour, not five. A report of when
      the condition will next be tested names the end of its cooldown, or the seat's next hourly
      probe where that is sooner and the seat names a token. Tests: the three scenarios of
      `stuck-conditions`' *An open credential condition's next test may be a seat probe*
- [x] 6.7a Word the count of refusals for runs and seat probes alike (`stuck-conditions`' *The
      refusals reported for a credential include a seat probe's*). `Condition.count` already holds
      the figure once 6.7's `check` rows count, so only words change. Make the replacements below,
      the new words **verbatim** except that `times` becomes `time` where the count is 1. Leave the
      text around them as it is:
      - `describeStop` in `src/budget.ts`, for a refused credential only: `on the last ${c.count}
        runs, the most recent at ${c.last}` becomes `${c.count} times in a row, the last one counted
        at ${c.last}`;
      - the first line of `renderCredentials`: `on ${threshold} runs in a row` becomes `${threshold}
        times in a row`;
      - the line `renderCredentials` prints for a condition in the state `counting`, short of the
        threshold: `refused on the last ${c.count} runs` becomes `refused ${c.count} times in
        a row`;
      - the help of `--credentials` in `src/cli.ts`: `how many runs the provider refused it on`
        becomes `how many times in a row the provider refused it`.

      The comments on `SeatUnmeasurableError` and in `chooseSeat` speak of the record of runs the
      provider refused: change both to say runs and seat probes. Tests, in `test/conditions.test.ts`:
      update 'prints the credential, the refusals and the next probe, and changes nothing by being
      read' to expect the new words; add one test for each scenario of *The refusals reported for a
      credential include a seat probe's*, and one in which a refused run and a refused seat probe,
      short of the threshold, are reported as `refused 2 times in a row`
- [x] 6.9 **The probe's directories** (*A seat probe runs where only the Igor can write*). For
      each probe, make two new directories of mode `0700` with `mkdtemp`, each name prefixed with
      the process's id and start time, in `<state dir>/probes/<role>`. The start time lets a
      restarted `igor serve` tell its own probe directories from those of an earlier process that crashed with the same id, as happens in a container. `<state dir>` is the state directory as the
      requirement *The state directory is found from the environment* finds it, and `<role>` is the role of the `igor serve` process making the probe, though
      the probe is made for no role. #216 (`lore-search`) finds the state directory the same way, in its
      delta to the `graceful-handoff` spec. Until #175's code runs workers as a separate Unix user, a
      worker runs as the Igor's user and could plant a file in any directory that the check described below walks, from the probe's two up to `<state dir>`, between the check and the spawn; build and run the probe anyway, since such a worker can already read
      the Igor's seat tokens. Create `<state dir>/probes` and
      `<state dir>/probes/<role>` with mode `0700` where either is missing. One new
      directory is the probe's working directory, the other its `HOME`. Remove
      both once the probe exits, and when `igor serve` starts, remove whatever is left in the
      role's own directory by a process no longer running on this host, and nothing else. Immediately before
      spawning, resolve the working directory's real path and walk from it to `/`. Using
      `lstat`, refuse the probe where any directory is owned by neither root nor the Igor's
      user, has the group or other write bit set, or holds an entry named `.claude`,
      `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md` or `.mcp.json`. Refuse the probe too where its own two
      directories cannot be made. For a refused probe, spawn nothing, write a spend row with cost 0 and no event, marked as not
      spawned, and write no observation and no check row. Log which directory failed and which of these
      checks it failed, or that the probe's own directories could not be made.
      Add `StateDirectory=igor` and `StateDirectoryMode=0711` to `deploy/igor.service`; without the
      second, systemd gives the directory mode `0755`. Where the container image exists (#192,
      `deploy-image`), have its `Dockerfile` create `/var/lib/igor` with mode `0711`, owned by the
      user Igor runs as, and have `deploy/docker-compose.yml` set `STATE_DIRECTORY=/var/lib/igor`.
      #175's task 8.3 keeps that `STATE_DIRECTORY` value and owns the compose setting from then on. Mode `0711` stops
      other users from listing the directory. It still lets them pass through it, which none needs, because
      #175 keeps its worker users' trees elsewhere. So #175's task 8.2 tightens the unit's mode to `0700`.
      Tests: both directories are in `<state dir>/probes/<role>` and neither is under the system's temporary directory; a start leaves the probe directories of a live process alone, of its own role or another; both are gone after the probe exits, and a start removes ones a crash
      left; an ancestor that is group-writable, one that is world-writable with the sticky bit as
      `/tmp` is, one owned by another user, and one holding a `CLAUDE.md` each refuse the probe;
      a refused probe writes the spend row but no observation and no check row, and is not retried
      while the hourly limit or the five-hour back-off lasts; the log line of a probe the check refused
      names the directory, including a home that holds `.claude` above a state directory found with no
      `STATE_DIRECTORY` set
## 7. The line, in `src/budget.ts`'s gate (replaces the dollar bound)

- [x] 7.1 `lineFor(reserve, resetsAt, length, now)` computes a window's reserve line, the share
      of the window a seat may use before its reserve holds work back. It is pure, and the line
      is computed nowhere else: `1 − r × remaining`, where `remaining` is
      `clamp((resetsAt − now) ÷ length, 0, 1)`, and 1 where `resetsAt` is
      absent or does not resolve. `r` is `max(seat.reserve, role.reserve ?? 0)` (section 12).
      Tests: the table below, clamping before and after the window, an unresolved reset.
      `derivedWindow` blocks a window whose reading is at or past this line, beside the dollar
      bound, which 7.2 removes. It passes the seat's reserve as `r` until section 12 adds the
      role's

      | `r` | just after a reset | one day of a week elapsed | halfway | 10% left | at the reset |
      |---|---|---|---|---|---|
      | 0 | 100% | 100% | 100% | 100% | 100% |
      | 0.3 | 70% | 74% | 85% | 97% | 100% |
      | 0.5 | 50% | 57% | 75% | 95% | 100% |
      | 1 | 0% | 14% | 50% | 90% | 100% |
- [x] 7.2 **Derived path.** Remove the dollar bound from `derivedWindow` (`src/budget.ts`).
      Its parts all go: the allowance `(1 − seat.reserve) * capacity.capacityUsd`, `overBound` /
      `overWhy`, the no-figure branch and `remainingUsd`. In their place, a window is
      blocked when its newest unreset reading (4.4) is at or past its line, with a reason naming
      the reading, its time and the line. A window with no unreset reading is blocked only where
      `r` > 0 and the seat has that window (4.1a), with its own verdict and reason, not `no-figure`. A reading at 100%, a refusal included, blocks
      until its reset or a newer reading that lifts it (4.1), and its reset still reaches the handoff
- [x] 7.3 **Live path.** The live `/usage` read stays (task 9.1) until the change `worker-user`
      (#175) removes it in its task 1.10. Replace today's fixed reserve line
      with the line of *The reserve is untouchable*, which rises toward the reset, in `seatStatus`
      / `hasHeadroom`
      (`src/budget.ts`): `headroomPercent = line × 100 − percentUsed`, with the live
      reading's reset resolved through `resolveRecentReset` and `remaining` = 1 where it does not
      resolve. Its callers: `chooseSeat`'s live path (its passed-over and chosen reasons),
      `budgetGate`'s shut windows and `renderBudget`'s live rows
- [x] 7.4 `chooseSeat` (`src/budget.ts`): the chosen-seat reason on the derived path says the
      headroom to the line rather than dollars of the session bound, and the "no capacity figure
      and no reserve" wording goes. Its doc comment ("judged on `bounds` instead, in dollars") is
      reworded
- [x] 7.5 Verdicts and states. `SeatVerdict` (`src/budget.ts`) replaces `no-figure` with a
      verdict for a seat with no unreset reading (e.g. `unread`) and adds one for a seat at its
      line (e.g. `holding`); its comment drops "`no-figure` to `igor observe` or a declared
      capacity". `SeatVerdict` also holds its `rejected` verdict, which
      stays. `NO_CAPACITY_FIGURE` and `hasBoundHeadroom` go. `poolVerdict` ranks `spent`, then
      `holding`, then `share`, ahead of every other verdict, and the others, `rejected` and
      `unread` included, answer in pool order. `derivedReset` states the instant the line of a seat holding back rises
      past its reading (section 13). For an unread seat it returns no instant, so the handoff says
      the return is not known. The handoff text in
      `src/handoff.ts` that says "no seat has a capacity figure to spend against" says "nothing
      has read" and "holding back" instead. The `capacity_estimate` example in `src/keys.ts`'s
      doc comment is reworded
- [x] 7.6 `WindowState` (`src/budget.ts`): `at-bound` and `bounded` become states on the
      line (e.g. `holding`, `within`); `unobserved` and `unmeasured` become one `unread` state;
      `describeWindow` is rewritten around the reading and the line. These parts of it are
      removed: the allowance, `overBound` / `overWhy`, the no-figure branch and its consequence
      (including "run `igor observe`"), and the at-bound / bounded branches. The capacity figure
      stays in the note, as information. `WindowReport.used` shows the reading in percent where there is one
- [x] 7.7 A worker run under way is not ended when a reading reaches the line; the next gate call
      finds the reading and starts nothing (*Reaching the line ends no worker run under way*).
      Test it
- [x] 7.8 Tests to rewrite in `test/budget.test.ts`, each against the line rather than the dollar
      bound, every test inside each of these `describe` blocks: 'headroom is percent, straight
      from the reading' (including 'gives a dedicated seat the whole limit'), 'a seat sitting
      exactly on its reserve', 'a seat sitting exactly on its dollar bound' (which becomes a seat
      exactly on its line), 'pool order is the allocation mechanism', 'the gate the loop
      consumes', 'an operator can tell the states apart from the report alone', 'a pool nobody
      could read is not a pool that ran out', 'a seat nothing can read is bounded by observation
      and record', 'a seat the provider refused is spent until it resets' and 'regression: what
      the hunt on §5 found'. In `test/handoff.test.ts`, 'names an uncalibrated pool as
      uncalibrated rather than as spent'. In `test/capacity.test.ts`, 'the bounds the gate is
      handed' (`:538`) and 'a window read and still uncalibrated is not a window nobody has read'
      (`:587`)
- [x] 7.9 New tests: a reserved seat with a reading below its line and no capacity figure is chosen;
      one at or past it is passed over; one with no unreset reading is passed over at `r` > 0 and
      chosen at `r` = 0; the line rises with time on unchanged readings, and once it passes a
      reading that held the seat, work starts with no probe made first; both windows' readings must
      be below their lines; a capacity figure changes no verdict
- [x] 7.10 `budget_share` is measured against the reading on every path. On
      the derived path in `chooseSeat` replace
      `(capacity.spentUsd / capacity.capacityUsd) * 100` with the window's newest unreset reading
      (4.4), passed to `roleSharePercent` exactly as the live path does. On both paths give
      `roleSharePercent` only the spend of the current window, as the requirement *A role's
      ceiling counts only the current window's cost* defines it. Test that spend from the window
      before the current one does not count. A window with no unreset reading gives the ceiling nothing to
      measure, and task 7.2's rule for a window with no unreset reading decides the seat. Afterwards no gate reads `capacityUsd`. Update 'budget_share is a ceiling, not a
      reservation' (`test/budget.test.ts`) and add a test that a share is reached on a seat
      with a reading and no capacity figure
- [x] 7.11 **A handoff states the crossing for a window the line shut** (from #74,
      `reset-by-comparison`). Where `budgetGate`'s `live` candidate builder, and
      `derivedReset` on the derived path, find a window shut below 100%, the hour the handoff
      states for the seat's return is the line's crossing,
      `resetsAt − (1 − reading) ÷ r × window length`, with `resetApproximate` set. A window at
      100% still states its reset. Where both windows are shut, the later of the two hours is
      stated, as #74 requires, marked approximate where either hour is a crossing. Tests: the scenarios of *A handoff for a window the
      line shut states its crossing, marked approximate*, and a seat shut in both windows where
      one window's crossing is later than the other's reset

- [x] 7.12 *A cost that a crash zeroed is taken from an earlier result* and *An answered run is not
      recorded as free*: in `claudeWorker`'s `consume`
      (`src/execute.ts`), where a result's cost and token counts are all zero, fill in the cost and
      per-model usage from the last result before it whose cost or token counts are above zero.
      In `spend`, record no cost for a run in which the model answered and no result has a cost or token count above zero.
      The first change puts a crashed run's cost back into its role's share of the seat, which
      `budget_share` limits. The second leaves that share as it was, since a cost of 0 and no cost both add nothing to
      it, but the record no longer says that the run was free.
      Claude Code's documentation says the cost fields of a crashed session's last result may be zeroed: [*Recover totals after a session
      crash*](https://code.claude.com/docs/en/agent-sdk/cost-tracking#recover-totals-after-a-session-crash),
      read on 2027-01-01.

## 8. Window length and schedule

- [x] 8.1 Keep `WINDOW_LENGTH` in `src/capacity.ts` as one constant that holds two fixed lengths,
      five hours for the session and seven days for the week (*A window's length and schedule are
      fixed in code*). The comment on `WINDOW_LENGTH`, and a comment in `test/capacity.test.ts`,
      cite the withdrawn change `scheduled-observation`: have each name that requirement instead
- [x] 8.2 Change `currentInstance` in `src/capacity.ts`, and the code that calls it, so that one
      stated reset places other instances only for the week. An instance of the session is placed
      only from the reset that ends it (*An instance is placed by its window's schedule*).
      `resetAnchor` and `instanceBounds` need no change. Only the spend and the reset reported
      beside a capacity figure change, since the gate decides on readings
- [x] 8.3 Tests: one reset of the week places its other instances; a reset of the session places
      only the instance it ends; session resets four hours apart leave its length at five hours; a
      window length in configuration is refused
- [x] 8.4 Test that after a long gap between readings no fault is reported and no reading is
      added for the gap

## 9. Withdrawing `igor observe` (phase two)

- [x] 9.1 Remove the `observe` command from `src/cli.ts`, and `observeSeat`, `seatToObserve` and
      `reported` from `src/capacity.ts`. Keep `readUsage`, `parseUsage`, `runUsage` and
      `hasSubscription` in `src/budget.ts`: `readAllSeats` still calls them to ask the provider
      for a seat's usage when the gate runs. The change in pull request #175 removes them in its
      task 1.10
- [x] 9.2 Remove `test/observe.test.ts`. In the other tests no fixture row keeps `source:
      'usage'`: a test that is still needed has its rows changed to `stream` rows, or to `limit`
      rows where the row stands for a refusal, and a test that is not needed is removed
- [x] 9.3 Reword the remedies in `src/budget.ts` that send an operator to `igor observe`
      (`SeatVerdict`'s comment, `WindowState`'s comment, and the "run `igor observe …` on the
      owner's machine" consequence in `describeWindow`) to say what lets work start on an unread
      seat: a reading below the seat's reserve line, taken by a run or by a seat probe. Reword in
      the same way the `whyNoFigure` comment in `src/capacity.ts` that says an unread seat "wants
      `igor observe`". Update the tests that assert the old text
- [x] 9.4 Remove `'usage'` from `Observation`'s `source`, and have `loadObservations` skip a row
      whose `source` is neither `limit` nor `stream` (*An observation whose source Igor does not
      know is skipped*). Test it
- [x] 9.5 Verify that `README.md`, `docs/deployment.md` and `docs/seats.md` name no `igor
      observe` command and no `capacity_estimate`

## 10. Docs

The docs on this branch already describe the behaviour once this change's implementation merges:
the stream reading, the probe, the line, a role's reserve, and no dollar bound, `igor observe` or
`capacity_estimate`. They carry no "not built" or "until it ships" wording, and none is added.

- [x] 10.1 Check the docs below against the implementation, what they say about the seat probe
      included, and correct any statement that does not match the implementation: `README.md`
      *Budgets*; `docs/seats.md`; and, in `docs/deployment.md`, step 4 of *Adding a seat somebody
      has given you* and *When a seat token expires*
- [x] 10.2 Check `docs/architecture.md` §6.3, §6.3.1, §6.3.3 (*What Igor does with it*), §6.3.4
      and §6.5 against the implementation, and correct what does not match
- [x] 10.3 Replace the example `igor budget` output in `README.md` with output the implementation
      actually prints, keeping the same seats and readings

## 11. Left open, recorded so they are not lost

- [x] 11.1 Check whether the single envelope of `--output-format json`, the form Igor's triage call
      uses, carries `rate_limit_info`. Done on 2026-12-25, on Claude Code 2.1.358: it carries no
      reading at any depth, as seat-budget's decision record says under *A worker run's rate-limit
      event is recorded as a reading of the seat that paid*
- [ ] 11.3 Before archiving, file an issue to give triage's model call a reading once this
      change is built. The issue asks for the call to be switched to `--output-format stream-json
      --verbose`, as the worker runs. Tick this task with a pointer to the issue
- [ ] 11.4 Before archiving, file an issue for `capacity.ndjson`'s growth: this change adds up
      to two rows per worker run, and the log is still read whole, a limit to revisit before a
      fleet runs many seats. Tick this task with a pointer to the issue
- [ ] 11.5 Before archiving, file an issue for which readings combine into the reported capacity of
      a shared seat. The reported capacity divides Igor's spend in a window instance by the fraction
      of the window a reading reports consumed, and on a shared seat that fraction includes the
      owner's use, so the figure comes out low. Where only Igor used the seat between two readings,
      Igor's spend divided by the difference between the two readings gives the capacity without
      that error, but nothing yet tells which intervals those are. The issue also covers the run
      that carries the reading. *A capacity counts no spend after its observation* leaves that run's
      spend out, but a run's last event already counts most of that run's use, so the figure comes
      out low there too. No gate decision rests on the figure. Tick this task with a pointer to the
      issue
- [x] 11.2 `MODIFIED`, `RENAMED` and `REMOVED`-plus-`ADDED` deltas for every in-force
      `seat-budget` passage the dollar bound made false, written in phase one, the spec's own
      review, and archive-tested in a scratch copy

## 12. A role's reserve, and a reserve on any seat

- [x] 12.1 `src/role.ts`: an optional `reserve`, a number from 0 to 1 inclusive, beside
      `budget_share` in the role's fields, its key list and its parser, refused outside that
      range. It merges as a monotonic field (role-config's *A role's reserve is raised by
      inheritance and never lowered*): a role may declare a reserve equal to or above the one it
      inherits from its parent or `roles/org.yaml`, and a role that declares none takes the one it
      inherits. A role that declares a reserve below the one it inherits is refused, naming both
      values and both roles, as the parser does for a raised `budget_share`. Because no level may
      lower it, the reserve a role ends with is the largest any level above it declares. Tests in `test/role.test.ts`: raise accepted, lower refused naming both,
      none inherits
- [x] 12.2 The gate takes the role's reserve (`chooseSeat`'s and `budgetGate`'s `role` parameter
      in `src/budget.ts`) and uses `max(seat.reserve, role.reserve ?? 0)` for the line
      on every seat the role draws on
- [x] 12.3 `parseOrgBudget` (`src/budget.ts`): remove the refusal "is dedicated, so nobody is there
      to reserve capacity for", stop forcing a dedicated seat's reserve to 0 (a dedicated seat
      that declares none still has 0, as any seat does), and accept a reserve of 1 (the range
      check's `reserveRaw >= 1` becomes `> 1`). The `Seat` interface's comments "Fraction of the
      limit Igors must not consume" and "its reserve is zero" are reworded to say what seat-budget's
      *A seat's reserve is a fraction of its remaining window* says: the reserve is a fraction
      from 0 to 1 of the remaining window, and a seat nobody works on may declare one. Rewrite
      'rejects a reserve on a dedicated seat'
      (`test/budget.test.ts`) to accept it, and add a test for a reserve of 1
- [x] 12.4 Tests: with `frontend` at 0.3 and `generalist` declaring none on one seat, and a
      reading between their lines, the gate chooses the seat for `generalist` and chooses nothing
      for `frontend`; a role at 0.2 on a seat at 0.5 is held to a line that uses 0.5; a role
      reserve with a dedicated seat is valid; a role reserve out of range is refused
- [x] 12.5 `igor budget` shows, per seat and window, the line each role drawing on it checks where
      a role's reserve is larger than the seat's. The words it prints are the implementer's to
      choose

## 13. Holding back, from `budget-pacing`

- [x] 13.1 A gate that chooses nothing because every seat is at or past its line returns the
      holding verdict that task 7.5 adds, distinct from `spent`, from an unread seat and from an
      empty queue, and the cycle report and the decision record name it. Where the role's seats
      are passed over for different reasons, the cycle report and the decision record each name
      every seat with that seat's reason
- [x] 13.2 `igor budget` says a seat is holding back and names the instant its line reaches its
      reading, `resetsAt − (1 − reading) ÷ r × length`. **May be reworded**:

      ```
      holding back — 94% used at 2026-09-27T14:02:11.000Z (rate-limit event), at or past its line of 91%; the line passes it around 2026-09-29T08:00:00.000Z
      ```

- [x] 13.3 Test that an operator can tell holding back, a seat the provider refused for its
      limit (`spent`), an unread seat and an empty queue apart from the decision record alone;
      that a cycle whose seats are passed over for different reasons names each seat's reason;
      and that a seat whose readings have all reset is reported as unread, not as at its line or
      refused

## 14. Removing `capacity_estimate`

- [x] 14.1 Remove the seat key `capacity_estimate`. In `src/budget.ts`, remove
      `Seat.capacityEstimate` and its comment, `DeclaredEstimate`, `parseDeclaredEstimate`, the
      call to `parseDeclaredEstimate` in `parseOrgBudget` and the seat field that call fills, and
      the declared-capacity wording in `describeWindow` ("or declare a capacity_estimate"). In
      `src/capacity.ts`, remove the `declared` basis of `CapacityFigure` and of
      `CapacityAndSpend`, `capacityFor`'s declared argument and fallback, and `boundsForSeats`'
      `capacityEstimate` input with the rolling-window branch and comment for a declared figure.
      Remove any `capacity_estimate` example from `src/keys.ts`'s doc comment
- [x] 14.2 Take `capacity_estimate` out of `SEAT_KEYS` (`src/budget.ts`). Add no message of
      its own: the generic unknown-key refusal is all an old config gets
- [x] 14.3 Tests: remove or rewrite the tests that declare a capacity: every test in
      `test/budget.test.ts` that sets `capacityEstimate` or `capacity_estimate`, and in
      `test/capacity.test.ts` the group 'a declared capacity' and the test of a declared figure's
      rolling window
- [x] 14.4 Verify that `README.md` doesn't mention `capacity_estimate`

## 15. Rules this change adds to `stuck-conditions`

The requirements of #101 (`condition-backoff`) are in force as the capability `stuck-conditions`,
in `openspec/specs/stuck-conditions/spec.md`.

- [x] 15.1 State a seat probe's credential rules in a `stuck-conditions` delta, as added
      requirements: *A seat probe counts toward its seat's credential condition, and clears it when
      it gets an event*, *A seat probe that gets an event sets the count of refusals back to zero*,
      *The refusals reported for a credential include a seat probe's*, *An open credential
      condition's next test may be a seat probe* and *A seat probe writes no probe row*. The delta
      has no `MODIFIED` block: where a requirement in force differs, an added one states the
      exception. So #171's `MODIFIED` copy of *A seat's refused credential is a condition on that
      seat* need not carry these rules
- [x] 15.2 `archive/2026-10-24-condition-backoff/design.md` (from #101) and
      `archive/2026-10-10-reset-by-comparison/design.md` link to `docs/architecture.md` §6.3.4 by
      the anchor `#634-…specified-on-143-not-built`. This change renames that heading to
      "— **built**", so both links are broken on this branch. In phase two (the
      implementation pushed onto this branch), change the link in each archived design to
      the anchor the renamed heading generates
- [ ] 15.3 The in-force `stuck-conditions` requirement *A condition that recurs stops the affected
      scope from taking new work* says "from pacing" in a scenario, and pacing is withdrawn here; the
      state is "holding back at the line". This change has no block on that requirement, so the
      word changes in #171's `MODIFIED` copy of it, which takes effect when #171 archives, after
      this change. Before this change archives, check that the copy says "from holding back at the line"
- [x] 15.4 Update the sentence in `docs/architecture.md` that says one probe 401 opens
      `seat:<id>:credential`: it counts as one occurrence, as task 15.1 says

## 16. Archiving

- [ ] 16.1 Once the checks this section lists are done, archive this change, in a commit that
      holds nothing else, before `seat-files` (#171) is archived. This change goes first because
      `seat-files`' deltas modify the requirements as this change leaves them. Between the two archives, in-force text that only `seat-files` replaces contradicts this
      change: the pool requirement naming `capacity_estimate`, which this change removes; *A
      spend with no seat behind it does not happen*, which allows no probe; two `work-triage`
      passages that treat a seat with no capacity figure as unusable; and the `stuck-conditions`
      scenario 15.3 names. Igor's code does not read the specs, so the gap changes no behaviour.
      `role-config`'s two lists of a role file's keys do not name `reserve`. This change's
      *A role's reserve is raised by inheritance and never lowered* says that a role file may
      declare it and how inheritance merges it, and neither list claims to be complete, so neither needs it. Another `work-triage` requirement, *An item handed back is not re-worked until
      something answers*, says "a capacity never observed". #141, not #171, replaces that requirement:
      before this change archives, check that #141's copy says "a seat nothing has read" there.
      Before archiving, check too that #171's copies of *Seats are named configuration entities
      with an owner and a reserve* and *`budget_share` is a ceiling, not a reservation* carry this change's current text, and that no requirement #171 adds repeats or
      contradicts one of this change's. Also check that #171
      adds `seat` to the commands that take no role in a block on `surface-adapter`'s *A command
      that takes no role is a person's*, the requirement this change modifies. On main, *On
      GitHub, every call an Igor makes acts as its App* lists no commands, so a block there would
      state the list in two requirements
- [ ] 16.1a If the change in pull request #189 has not archived yet, cut the last sentence of this
      change's requirement *A cost that a crash zeroed is taken from an earlier result*. That sentence names
      *The last result describes how a run ended*, which the specs in force would not hold yet. Then ask on
      #189 to add an exception to its requirement, for a cost and per-model usage that a crash zeroed.
      If #189's change has archived, cut only the words "in open pull request #189" from that sentence
- [ ] 16.2 spec-trace is in force on main (`.github/workflows/spec-trace.yml`), and its CI fails
      each scenario with neither a tagged test nor a line in `openspec/spec-trace-baseline.txt`.
      Tag a test for each scenario this change adds, and remove the baseline lines for scenarios
      it removes or renames
- [ ] 16.4 Before archiving, check that #175's task 1.10, which removes the live `/usage` read,
      also removes task 6.1's skip of a seat with no token; where it does not, file
      that as an issue, and tick this task with a pointer to it
