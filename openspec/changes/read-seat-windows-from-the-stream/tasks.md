## 1. Before building against it

- [x] 1.1 **Taken before anything below is built, and gates the seat probe.** Measure whether a seat
      below every warning threshold emits a `rate_limit_event` at all, and if it does, whether the
      event carries `utilization` and `unifiedWindows`: one minimal `claude -p … --output-format
      stream-json --verbose` call under the seat's `setup-token`, with the full stream kept. Done,
      on a seat at 43% of its session and 11% of its week: an event arrives, with `utilization` and
      `resetsAt` per window in `unifiedWindows`; the top level carries `status`, `resetsAt` and
      `rateLimitType`, and no `utilization`. So the seat probe's design in section 6 stands. The captures are in `captures/`, and seat-budget's decision record cites them under
      *A seat nothing has read is probed on the Igor server with its own token*
- [x] 1.1a In the same capture, record **when** in a run each `rate_limit_event` arrives
      relative to the run's first and last API call, which bounds how far past its line one worker
      can carry a seat. Done, on two captured runs, of one API call and of three: one event per
      run, right after the first call's response, and none after later calls. Each worker's
      overshoot is therefore about two runs: the item the gate admits, and nearly all of the run
      before it, spent after its only reading, as seat-budget's decision record says under *The
      reserve is untouchable*. The captures keep only their events and five `init` fields, so
      this task, not the captures, records when each event arrived. Ordinary worker runs are 1.1b
- [ ] 1.1b On several ordinary worker runs, including one that crosses a warning threshold
      mid-run, record how many `rate_limit_event`s arrive and when. If a run carries an event
      after its first call, correct the overshoot figure in seat-budget's decision record, under
      *The reserve is untouchable*
- [ ] 1.1c When a never-used seat is available, before anything else runs on it, repeat 1.1's
      capture on it, and add to seat-budget's decision record, under *A seat nothing has read is
      probed on the Igor server with its own token*, whether a seat with no current instance gets
      an event. If it does not, a never-used reserved seat stays unread and is not drawn on, and
      `igor budget` says that nothing has read it
- [ ] 1.2 Keep the capture as a test fixture beside the 2026-09-27 one from §6.3.3, so the parser
      is tested against what the provider sent rather than what was guessed
- [ ] 1.3 Check that fullness does not fall within an instance: compare the successive readings of
      one window instance across several runs on one seat, and record in seat-budget's decision
      record whether any later reading is lower. If one is, report it to the owner: the gate then
      admits work that the older, higher reading would have held back, since *A newer reading of an
      instance replaces an older one* follows the newer reading. It does not follow the newer
      reading where the older one is at 100% or reports extra usage: either shuts the window
      until the window resets
- [ ] 1.4 Capture an event with `isUsingOverage: true`, and record what it means beside
      `overageStatus` and `overageDisabledReason` in seat-budget's decision record, under *A seat
      spending extra usage has no headroom*. Task 4.2 is not built until this confirms the flag
      means extra usage is being spent; if it means something else, 4.2 reads the field that does.
      If there is still no capture when the rest of phase two, this change's implementation, is
      built, file *A seat spending extra usage has no headroom* as a follow-up issue, move the
      requirement out of this change's `seat-budget` delta, and tick 4.2 and this task with a
      pointer to the issue. Move to that issue, too, what other requirements say about extra usage: in
      `seat-budget`, *A newer reading of an instance replaces an older one*, *A seat that could
      not be used is not probed* and *A role has a seat it can spend when the gate would choose
      one now*
- [ ] 1.5 Capture a `rejected` event from a real refusal (#57), worker run and triage call, and
      check *A refusal the stream reports is not recorded twice*, *A refusal no stream row records
      comes from the envelope* and 3.3 against it, including which window a per-model refusal names
- [ ] 1.6 Once 1.3 confirms that no later reading of an instance is lower, close issue #69, which
      asks how old a reading may be before the line distrusts it, with this change's reasoning: a reading bounds its window from below until its reset, so it needs no
      age limit (*A reading bounds its window from below until the window resets*), and remove the *Still open* line naming #69 from `docs/architecture.md` §6.3.4.
      If 1.3 finds a lower reading, leave #69 open
- [ ] 1.7 Check that a seat's reading counts its owner's own use: probe a seat, spend from it in
      the owner's own session on another device, probe again, and record whether the second
      reading rose by that spend. Record the result as Evidence on seat-budget's *A worker run's
      rate-limit event is recorded as a reading of the seat that paid* entry. If it did not rise,
      the reserve line does not see the owner's use, and the reserve's design goes back to review
- [ ] 1.8 Before building section 6, take the measurements below again, on the Claude Code release
      Igor will then run. The decision records of `seat-budget` and `stuck-conditions` hold them
      as measured on 2.1.296 and 2.1.303: `/usage` under a `setup-token`, the probe as specified,
      and what a call loads from the directories above it. Task 1.1b's runs repeat the count of
      events in a run. Update each Evidence line to the new release, and report to the owner any
      result that differs


## 2. Parsing, in `src/execute.ts`

- [ ] 2.1 In `claudeWorker`'s `consume`, keep the last `event.type === 'rate_limit_event'` and the
      instant it arrived, beside the terminal `result`; return both from the
      runner without changing `final`, the terminal `result` the runner returns now
- [ ] 2.2 `readingFrom(event, arrivedAt)` — pure, non-throwing, in the style of `asIso`: per window,
      `utilization` × 100 and `resetsAt` from epoch seconds via `fromEpoch`; `five_hour` →
      `session`, `seven_day` → `week`, a per-model weekly window → `week` with its `model` (its
      name is unmeasured, task 1.5), any other window name dropped; which window
      `rateLimitType` names; `status`,
      `surpassedThreshold`, `isUsingOverage` kept where they are the right type and dropped where
      not
- [ ] 2.3 Prefer `unifiedWindows` for per-window figures; fall back to the top-level
      `utilization`/`resetsAt` for the window `rateLimitType` names only when `unifiedWindows` is
      absent
- [ ] 2.4 Tests: the §6.3.3 capture parses to both windows; several events keep the last; a
      malformed or partial event yields no reading for what is missing and never throws; valid
      JSON that is not an object is still skipped; an unknown window name is not mapped

## 3. Recording

- [ ] 3.1 Extend `Observation`'s `source` to `'usage' | 'limit' | 'stream'`, and add optional
      `named` (this row is the window the event's `rateLimitType` named), `status`,
      `surpassedThreshold` and `isUsingOverage`; rows without them read exactly as today
- [ ] 3.2 In `recordExecution`, write one observation per window from the run's reading through
      `recordObservation`, against the seat the run was charged to, with `at` the arrival instant
      from 2.1 — never the time `recordExecution` runs
- [ ] 3.3 Every stream row is `source: 'stream'`. A `rejected` event on a run whose envelope is an
      error is written at 100% of the window it names, with its reset; a `rejected` event on a run
      with `is_error: false` is written at the figure it gives, not as a refusal
- [ ] 3.4 When the stream reading is a refusal, the envelope path in `recordExecution` writes no
      second row for the same run; when there is no event, the envelope path is unchanged
- [ ] 3.5 Append each row only once the previous append has finished, the pattern `observeSeat`
      follows until 9.1 removes it:
      `appendRecord` can lose one of two appends made at once to the same day's file
- [ ] 3.6 Tests: a run with an event appends two rows against the charged seat with the arrival
      instant; a run without one appends none;
      a refusal carried by both stream and envelope appends one row; an aborted run that received
      an event still records it
- [ ] 3.7 Read every other model session the Igor starts while it works an item through the same
      path as the worker's own (2.1-2.3, 3.2-3.5), recording against the seat whose token that
      session used (*Every model session of an item's work yields a reading*). Test that a
      second session's event on an item appends its rows against that seat, timed at arrival


## 4. Feeding the gate and the report, in `src/capacity.ts`

- [ ] 4.1 `capacityFor`, `resetAnchor` and `spentFor` read stream rows through their existing
      newest-wins paths; add no selection rule. Test that a stream row newer than a `/usage` row
      supersedes it, and that the run's own spend is excluded from the numerator by `at`
- [ ] 4.2 A row with `isUsingOverage: true` for the window its event's `rateLimitType` named is
      treated by `spentFor` like a row at 100%: no headroom in that window until its reset, with
      its own reason, once 1.4 has confirmed the flag. The same flag on the event's other row
      shuts nothing. Tests: passed over
      while unexpired, usable after the reset with nothing run, a session overage leaves the week
      bounded as before
- [ ] 4.3 Reporting presents an unexpired reading as a lower bound with its time, and a reading past
      its reset as not bearing on the present. Tests for both
- [ ] 4.4 Hand the gate, per seat and window, the newest unreset all-models observation of any
      source, with its `resetsAt`, or the older one that shuts the window until its reset (*A
      reading that shuts its window is the one checked until the reset*), as a new field on
      `SeatBound` (`src/capacity.ts:419-442`) or a new type beside it. A refusal row counts as
      100% until its reset, whatever model it carries: a refused worker run's row, which #39
      added, and #75's row for a refused triage call. That is the gate's only input for the line;
      the capacity half stays for the report. Test that a seat whose runs carry no events keeps
      its older unreset readings until they reset, and has none after
- [ ] 4.5 Capacity stays, as a report only. Reword the comments that make it a bound:
      `CapacityAndSpend` (`src/capacity.ts:396-415`, "the spend cancel out of
      `spend ≥ (1 − reserve) × capacity`", "the one shared sum the reserve is a bound on"),
      `SpentWindow.estimated` (`:390-392`, "cannot overrun anybody's floor"), the `vouched` comment
      in `boundsForSeats` (`:512-516`), and the co-consumer paragraph on `capacityFor`
      (`:256-258`). Keep the tests in `test/capacity.test.ts` 'a seat capacity estimate' (`:308`),
      'a limit error lowers the estimate that permitted it' (`:390`), 'a co-consumer makes the
      estimate low, not high' (`:434`) as tests of a reported figure, and reword any that assert
      it bounds a seat. 'a declared capacity' (`:448`) goes with `capacity_estimate` (14.1)

## 5. Saying so, in `igor budget`

- [ ] 5.1 A figure derived from a stream row names its route. The tail currently ends
      `(usage)` or `(limit)`; for a stream row it ends as below. **May be reworded**, provided it
      still distinguishes a stream reading from a `/usage` one:

      ```
      $20.00 capacity observed, from 86% used at 2026-09-27T14:02:11.000Z (worker stream)
      ```

- [ ] 5.2 A seat whose newest unexpired reading carries `allowed_warning` shows a line under its
      rows. **May be reworded**, provided it names the provider as the source of the threshold,
      the window, and the time of the reading:

      ```
      !  the provider warned at 2026-09-27T14:02:11.000Z that seat "adam" is past 75% of its week
      ```

- [ ] 5.3 A seat passed over for overage gives this reason. **May be reworded**, provided it says
      extra usage and names when the seat returns:

      ```
      spending extra usage beyond its subscription — passed over until 2026-10-02T23:00:00.000Z
      ```

- [ ] 5.4 The shipped line saying a seat `is authenticated … but its credential carries no
      subscription, and a window is only ever reported against one`, at `src/budget.ts:386-388`,
      is false for a seat with stream readings. Where such a seat has an unexpired stream row,
      omit the line; where all its stream rows have expired, keep the line but reword it to what
      is true. **May be reworded:**

      ```
      !  seat "adam" has no reading yet: /usage reports no window to its token, and no worker run or probe has reported one
      ```

- [ ] 5.5 Tests that each of 5.1–5.4 appears where it should and nowhere else


## 6. The seat probe, on the server (only if 1.1 found an event below threshold)

- [x] 6.0 Before building 6.1-6.3, measure that a probe in the specified configuration, `HOME`
      and working directory both empty, no tools and only the seat's token, still gets a
      `rate_limit_event`. If it does not, the probe is a question for the owner. Done: it gets
      one, on Claude Code 2.1.303, as seat-budget's decision record says under *A seat nothing has
      read is probed on the Igor server with its own token*
- [ ] 6.0a Once #174 (`pinned-skills`) is built, measure that the probe with #174's shared
      arguments, `--plugin-dir` among them, still gets a `rate_limit_event`, and its cost, and
      record both in seat-budget's decision record, under *A seat nothing has read is probed on
      the Igor server with its own token*. If it gets no event, the probe is a question for the
      owner
- [ ] 6.1 In the serve loop, select the seats to probe: the deployment declares seats; some window has no unexpired `usage` or `stream` observation; no unexpired row at
      100%; no unexpired overage reading for the window its `rateLimitType` names; no window whose
      newest unreset reading is at or past that window's line (7.1), computed with the seat's own
      reserve, since a probe is made for no role (the crossing probe of 6.8 checks the role's line
      instead); no probe of it recorded by any Igor in the last hour; no
      probe of it this process started still running; and every probe of it in the last five
      hours got an event or was answered with an authentication failure. Where a reading expired at a reset the server knows of and 8.1's post-reset
      probe is due at that reset, the probe is that post-reset probe, not a second one. Where the
      post-reset probe is excluded, the ordinary probe is made once no exclusion applies. Build
      the overage exclusion only once 1.4 confirms what `isUsingOverage` means. Until #171's code
      lands, skip a seat that names no token, since the requirement probes only a seat that names
      one. #171's code refuses such a seat, so the
      skip never fires after that. The change that removes the live read also removes this skip,
      and task 16.4's issue names it
- [ ] 6.2 Spawn the probe with the environment written out as `claudeWorker` writes a
      worker's (§6.3.2), as the Igor's own Unix user, not through #175's worker user: `sudo` to the
      worker user resets `HOME` to that user's home, which would undo the empty `HOME` below,
      and the probe runs no repository code that needs a separate user.
      Give it only that seat's token. Run it from the working directory 6.9 makes and checks,
      with `HOME` set to the second directory 6.9 makes, not the home a worker is given.
      Use `TRIAGE_MODEL`, a trivial prompt, tools denied and `--output-format stream-json
      --verbose`. Where #174 (`pinned-skills`) is built, take the arguments every call gets from
      its shared argument builder, `--setting-sources user` and `--strict-mcp-config` among them:
      measured on 2026-10-18, a call without `--setting-sources user` run under a home holding
      `.claude` loads that home's skills. Where #174 is not built, pass `--setting-sources user` and
      `--strict-mcp-config` directly. Reuse 2.1–2.3's parsing
- [ ] 6.3 Record its event through 3.2's path as `stream` rows, timed at arrival. Record every probe,
      an error exit included, on a spend row that `loadSpend` returns: against the seat, marked
      as a seat probe in place of a role, with its cost (0 where none was reported) and whether
      an event arrived. 6.1's hourly limit and five-hour back-off read these rows. Make #101's
      condition reader skip a row marked as a seat probe, and test
      that such a row neither opens nor clears any condition. Its `check` row for the credential (6.7) is a
      second row and carries no cost. Record no observation when no event arrived
- [ ] 6.4 Tests: a reserved seat with no reading is probed once; a seat whose post-reset probe
      was excluded is probed once no exclusion applies; the probe runs with an empty `HOME`, the
      cheapest model, the trivial prompt and no tools; a seat with both windows unexpired
      is not probed to read it; a probe this process started and is still running is not doubled; a refused or overage seat is not until the reset; a seat whose week reading is past
      the week's line is not though its session reading has expired, and is once the line has
      risen past the reading; the hourly bound and the
      five-hour back-off hold; a probe's cost is recorded as a probe; a probe with no event
      records nothing and is not retried in a loop; another Igor's probe within the hour holds
      this one off; the probe's cost appears in `igor budget`'s spend; the probe runs from an
      empty directory, and refuses one with a `.claude` directory above it (6.9 tests the rest of
      the directory check)
- [ ] 6.5 `igor budget` names a figure that came from a probe, or says a seat was probed and
      returned nothing, so an operator can tell a probed seat from an unread one. **May be
      reworded**
- [ ] 6.6 Build the probe's intervals as constants, not configuration (*A seat probe's intervals
      are fixed in code*): at most one probe per seat per hour, five hours before re-probing
      after a probe that got no event, and the post-reset probe's ten-minute delay (8.1). Test
      that a seat declaring `probe_interval_minutes` is refused as an unknown key
- [ ] 6.7 A probe answered with an authentication failure (401) appends its row to
      `executions.ndjson` (a row of its own kind, #101's task 2.3) carrying `seat:<id>:credential`
      and the credential's full hash. While the condition does not stop the seat, that row counts
      as one occurrence of the seat's credential condition, opening it at #101's recurrence
      threshold; while the condition stops the seat, the row counts as nothing, as #228's *In a
      stopped scope, only probe runs settle its condition* has it. A seat probe appends no probe
      row (*A seat probe writes no probe row*). While the condition is open, a probe that gets a
      `rate_limit_event` appends a check row of `seat:<id>:credential` that found the
      condition not holding (`met: false`), which clears it. A 401 is not "no
      event": the five-hour back-off does not follow it, nor does it follow any probe of a seat
      whose credential condition is open. A seat whose credential condition is open is selected by
      6.1 as a clearing check whatever its readings, still under the hourly limit and the refusal,
      overage and line exclusions. Tests: a 401 records one occurrence and no reading, and enough of them open the condition; a 401
      while the condition stops the seat is no occurrence and enters no judgement; no probe
      appends a probe row; a success clears it and records its reading; a stopped seat is not re-probed within the hour; a stopped
      seat's probe that errors is followed by another after an hour, not five. A report of when
      the condition will next be tested names the end of its cooldown, or the seat's next hourly
      probe where that is sooner and the seat names a token. Tests: the three scenarios of
      `stuck-conditions`' *An open credential condition's next test may be a seat probe*
- [ ] 6.8 **A seat is probed at its crossing before it is drawn on again**.
      Where the gate (7.2, 7.3) finds that the line has risen past a seat's most recent unreset
      reading, and that reading was at or past the line when taken, it starts no work on the seat
      and selects it for a probe (6.1); the next gate call decides on the probe's reading. A probe
      made at the crossing that records nothing leaves the gate deciding on the old reading,
      without waiting for another probe. A seat that names no token gets no probe, and the gate decides on its old reading too.
      A probe made within the hour before the crossing that recorded an observation leaves the
      seat held, not drawn on, until the hourly limit (6.6) allows the crossing probe. One that
      recorded no observation counts as the crossing probe: at the crossing the gate decides on
      the old reading, and the five-hour back-off after that probe does not hold the seat. An
      earlier probe that recorded no observation does not count, so the seat stays held until
      that back-off allows the crossing probe. Tests: the scenarios of *A seat is probed at its
      crossing before it is drawn on again* and of *A crossing probe that reads nothing leaves the
      old reading*, among them *A crossing probe the directory check refuses shuts no seat out*, where 6.9's
      directory check refuses the probe
- [ ] 6.9 **The probe's directories** (*A seat probe runs where only the Igor can write*). For
      each probe, make two new directories of mode `0700` with `mkdtemp`, each name prefixed with
      the process's id and start time, in `<state dir>/probes/<role>`. The start time lets a
      container whose `igor serve` is always PID 1 tell its own probes from a crashed start's. `<state dir>` is the state directory as the
      scenario *The state directory is found from the environment* finds it, as #216
      (`lore-search`) also defines it in `graceful-handoff`, and `<role>` is the role of the `igor serve` process making the probe, though
      the probe is made for no role. Until #175's code runs workers as a separate Unix user, a
      worker runs as the Igor's user and could plant a file in any directory the check walks,
      from the probe's two up to `<state dir>`, between the check and the spawn; build and run the probe anyway, since such a worker can already read
      the Igor's seat tokens. Create `<state dir>/probes` and
      `<state dir>/probes/<role>` with mode `0700` where either is missing. One new
      directory is the probe's working directory, the other its `HOME`. Remove
      both once the probe exits, and when `igor serve` starts, remove whatever is left in the
      role's own directory by a process no longer running on this host, and nothing else. Immediately before
      spawning, resolve the working directory's real path and walk from it to `/`. Using
      `lstat`, refuse the probe where any directory is owned by neither root nor the Igor's
      user, has the group or other write bit set, or holds an entry named `.claude`,
      `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md` or `.mcp.json`. Refuse the probe too where its own two
      directories cannot be made. A refused probe spawns
      nothing, writes a spend row with cost 0 and no event (6.3), writes no observation and no
      check row, and logs the directory and the condition it failed. 6.8 treats a refused
      crossing probe as one that recorded nothing.
      Add `StateDirectory=igor` to `deploy/igor.service`. Where the container image exists (#192, `deploy-image`), its
      `Dockerfile` creates `/var/lib/igor` owned by the user Igor runs as, mode `0755`, and
      `deploy/docker-compose.yml` sets `STATE_DIRECTORY=/var/lib/igor`, as #216 also does.
      Tests: both directories are in `<state dir>/probes/<role>`, a start leaves the probe
      directories of a live process alone, of its own role or another, and neither is under the system's
      temporary directory; both are gone after the probe exits, and a start removes ones a crash
      left; an ancestor that is group-writable, one that is world-writable with the sticky bit as
      `/tmp` is, one owned by another user, and one holding a `CLAUDE.md` each refuse the probe;
      a refused probe writes the spend row and nothing else, is not retried within the hour, and
      lets the crossing gate decide on its old reading; the log line of a probe the check refused
      names the directory, including a home that holds `.claude` above a state directory found with no
      `STATE_DIRECTORY` set
## 7. The line, in `src/budget.ts`'s gate (replaces the dollar bound)

- [ ] 7.1 `lineFor(reserve, resetsAt, length, now)` — pure, the only place the line is computed:
      `1 − r × clamp((resetsAt − now) ÷ length, 0, 1)`, with `remaining` = 1 where `resetsAt` is
      absent or does not resolve. `r` is `max(seat.reserve, role.reserve ?? 0)` (section 12).
      Tests: the table below, clamping before and after the window, an unresolved reset

      | `r` | just after a reset | one day of a week elapsed | halfway | 10% left | at the reset |
      |---|---|---|---|---|---|
      | 0 | 100% | 100% | 100% | 100% | 100% |
      | 0.3 | 70% | 74% | 85% | 97% | 100% |
      | 0.5 | 50% | 57% | 75% | 95% | 100% |
      | 1 | 0% | 14% | 50% | 90% | 100% |
- [ ] 7.2 **Derived path.** Replace the dollar bound in `derivedWindow` (`src/budget.ts`):
      the allowance `(1 − seat.reserve) * capacity.capacityUsd`, `overBound` / `overWhy`, the
      no-figure branch and `remainingUsd`. A window is
      blocked when its newest unreset reading (4.4) is at or past its line, with a reason naming
      the reading, its time and the line. A window with no unreset reading is blocked only where
      `r` > 0, with its own verdict and reason, not `no-figure`. A refusal (`bound.spent`) still
      blocks as it does, and its reset still reaches the handoff
- [ ] 7.3 **Live path.** The live `/usage` read stays (task 9.1) until #175 (`worker-user`), the
      first change built after #171's code lands, removes it in its task 1.10. Replace today's fixed reserve line
      with the line of *The reserve is untouchable*, which rises toward the reset, in `seatStatus`
      / `hasHeadroom`
      (`src/budget.ts`): `headroomPercent = line × 100 − percentUsed`, with the live
      reading's reset resolved through `resolveRecentReset` and `remaining` = 1 where it does not
      resolve. Its callers: `chooseSeat`'s live path (its passed-over and chosen reasons),
      `budgetGate`'s shut windows and `renderBudget`'s live rows
- [ ] 7.4 `chooseSeat` (`src/budget.ts`): the chosen-seat reason on the derived path says the
      headroom to the line rather than dollars of the session bound, and the "no capacity figure
      and no reserve" wording goes. Its doc comment ("judged on `bounds` instead, in dollars") is
      reworded
- [ ] 7.5 Verdicts and states. `SeatVerdict` (`src/budget.ts`) replaces `no-figure` with a
      verdict for a seat with no unreset reading (e.g. `unread`) and adds one for a seat at its
      line (e.g. `holding`); its comment drops "`no-figure` to `igor observe` or a declared
      capacity". `SeatVerdict` also holds its `rejected` verdict, which
      stays. `NO_CAPACITY_FIGURE` and `hasBoundHeadroom` go. `poolVerdict` orders the new
      verdicts, `rejected` included. `derivedReset` states the instant a seat holding back passes
      its line (section 13), and keeps "not known" for an unread one. The handoff text in
      `src/handoff.ts` that says "no seat has a capacity figure to spend against" says "nothing
      has read" and "holding back" instead. The `capacity_estimate` example in `src/keys.ts`'s
      doc comment is reworded
- [ ] 7.6 `WindowState` (`src/budget.ts`): `at-bound` and `bounded` become states on the
      line (e.g. `holding`, `within`); `unobserved` and `unmeasured` become one `unread` state;
      `describeWindow` is rewritten around the reading and the line: the allowance,
      `overBound` / `overWhy`, the no-figure branch and its consequence (including "run
      `igor observe`"), and the at-bound / bounded branches. The capacity figure stays in the
      note, as information. `WindowReport.used` shows the reading in percent where there is one
- [ ] 7.7 A worker run under way is not ended when a reading reaches the line; the next gate call
      finds the reading and starts nothing (*Reaching the line ends no worker run under way*).
      Test it
- [ ] 7.8 Tests to rewrite in `test/budget.test.ts`, each against the line rather than the dollar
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
- [ ] 7.9 New tests: a reserved seat with a reading below its line and no capacity figure is
      chosen; one at or past it is passed over; one with no unreset reading is passed over at
      `r` > 0 and chosen at `r` = 0; the line rises with time on unchanged readings; both windows
      must pass; a capacity figure changes no verdict
- [ ] 7.10 `budget_share` is measured against the reading on every path. On
      the derived path in `chooseSeat` replace
      `(capacity.spentUsd / capacity.capacityUsd) * 100` with the window's newest unreset reading
      (4.4), passed to `roleSharePercent` exactly as the live path does. On both paths give
      `roleSharePercent` only the spend *A role's ceiling counts only the current window's cost*
      counts, since today it is given all recorded spend. Test that spend from an earlier instance
      does not count. A window with
      no unreset reading gives the ceiling nothing to measure, and the no-reading rule decides the
      seat. Afterwards no gate reads `capacityUsd`. Update 'budget_share is a ceiling, not a
      reservation' (`test/budget.test.ts`) and add a test that a share is reached on a seat
      with a reading and no capacity figure
- [ ] 7.11 **A handoff states the crossing for a window the line shut** (from #74,
      `reset-by-comparison`). Where `budgetGate`'s `live` candidate builder, and
      `derivedReset` on the derived path, find a window shut below 100%, the hour is the line's
      crossing, `resetsAt − (1 − reading) ÷ r × window length`, with `resetApproximate` set. A
      window at 100% still states its reset. Where both windows are shut, the later of the two
      hours is stated, as #74 requires. Tests: the scenarios of *A handoff for a window the
      line shut states its crossing, marked approximate*, and a seat shut in both windows where
      one window's crossing is later than the other's reset

## 8. Window length and schedule

- [ ] 8.1 The post-reset probe: for each seat, schedule a seat probe ten minutes
      after each reset a reading has stated, once per window type until measured, then again about
      weekly. It goes through 6.1's limits and exclusions, but is made even where the seat holds
      an unexpired reading of every window, where 6.1's ordinary probe would not be. Where one is
      excluded, its measurement waits for the next known reset, but the seat is still read: it
      falls to 6.1's ordinary probe as soon as no exclusion applies
- [ ] 8.2 Where the log holds a `stream` observation of the seat, or an invocation recorded
      against it, and the row's `at` is after the reset the probe follows and before the probe,
      record the probe's reading and
      measure nothing from it (*A post-reset probe counts only where no use is recorded*); the
      next known reset's post-reset probe is still due. Otherwise take two differences from the
      probe's reading: new reset less old reset, and new reset less the time the probe's reading
      arrived. Whichever is within five minutes of the built-in (or last measured) length names
      the schedule, and the built-in or last measured length stays in use; where neither is, the
      next post-reset probe for that window uses a delay at least ten minutes longer, and whichever
      difference is the same, within five minutes, after both probes names the schedule and is the
      length. Record the measurement as
      its own row (or as fields on the observation), with the time, so it survives restarts
- [ ] 8.3 The passive fallback: the smallest positive difference between two differing `resetsAt`
      among a window's `stream` observations (*A shorter window length is also taken from ordinary
      readings*), counting resets less than an hour apart as one. It is used only where shorter
      than the length in use, since two resets with an unread instance between them differ by more
      than one length, and it is reported either way
- [ ] 8.4 `WINDOW_LENGTH` (`src/capacity.ts:73-76`) becomes the built-in default of a per-seat,
      per-window length and schedule: five hours from first use for the session, seven days on a
      fixed schedule for the week. Replace the `scheduled-observation` citations on it in
      `src/capacity.ts` and `test/capacity.test.ts` with this change's requirement
- [ ] 8.5 Change `resetAnchor` (`src/capacity.ts:223-233`), `instanceBounds` (`:93`) and
      `currentInstance` (`:360`) so they tile instances only on a measured fixed schedule, and
      place an instance that starts at first use only from its own reset. This affects the reported capacity only
- [ ] 8.6 Tests: fixed schedule from a probe ten minutes after a reset; first use from the same;
      a probe whose two differences both miss the known length asks for a second probe at another
      delay; a post-reset probe on a seat with a run whose row's `at` is after the reset the probe
      follows and before the probe measures nothing, and the next reset's probe is still due;
      a post-reset probe skipped by
      the hourly limit or the line; a longer length measured after a reset is used; a longer
      passive one is not; a shorter passive one is; two resets seconds apart count as one; before
      any measurement each window's built-in length and schedule are used and reported as built-in
- [ ] 8.7 Test that a long gap between readings raises nothing and records nothing for the gap

## 9. Withdrawing `igor observe` (phase two)

- [ ] 9.1 Remove the `observe` command from `src/cli.ts`, and `observeSeat`, `seatToObserve` and
      `reported` from `src/capacity.ts`. Keep `readUsage`, `parseUsage`, `runUsage` and
      `hasSubscription` in `src/budget.ts`: `readAllSeats` still reads live through them, until
      #175, the first change built after #171's code lands, removes them in its task 1.10
- [ ] 9.2 Remove `test/observe.test.ts`. Keep the `source: 'usage'` fixtures in the other tests:
      they are existing rows, which must still be read
- [ ] 9.3 Reword the remedies in `src/budget.ts` that send an operator to `igor observe`
      (`SeatVerdict`'s comment, `WindowState`'s comment, and the "run `igor observe …` on the
      owner's machine" consequence in `describeWindow`) to what starts a seat now: a reading below
      its line, from a run or the probe. Also the `whyNoFigure` comment in
      `src/capacity.ts` that says an unread seat "wants `igor observe`". Update the tests that
      assert the old text
- [ ] 9.4 Leave `Observation.source`'s `'usage'` member in place, and test that a `usage` row is
      still read while nothing writes one
- [ ] 9.5 Verify that `README.md`, `docs/deployment.md` and `docs/seats.md` name no `igor
      observe` command and no `capacity_estimate`

## 10. Docs

The docs on this branch already describe the behaviour once this change's implementation merges:
the stream reading, the probe, the line, a role's reserve, and no dollar bound, `igor observe` or
`capacity_estimate`. They carry no "not built" or "until it ships" wording, and none is added.

- [ ] 10.1 Verify `README.md` Budgets, `docs/seats.md` and `docs/deployment.md` step 4 against
      the implementation, and correct any statement it makes untrue, including what 1.1 decides
      about the seat probe
- [ ] 10.2 Verify `docs/architecture.md` §6.3, §6.3.1, §6.3.3 (*What Igor does with it*), §6.3.4
      and §6.5 the same way
- [ ] 10.3 Replace the example `igor budget` output in `README.md` with output the implementation
      actually prints, keeping the same seats and readings

## 11. Left open, recorded so they are not lost

- [ ] 11.1 Triage: capture whether `--output-format json`'s single envelope carries
      `rate_limit_info`, and record the answer in seat-budget's decision record
- [ ] 11.3 Before archiving, file an issue to give triage's model call a reading once this
      change is built: switch it to `--output-format stream-json --verbose`, as the worker runs,
      or read `rate_limit_info` from its envelope if 11.1 finds it there. If 11.1 is not done
      by then, the issue includes doing it first. Tick this task with a pointer to the issue
- [ ] 11.4 Before archiving, file an issue for `capacity.ndjson`'s growth: this change adds up
      to two rows per worker run, and the log is still read whole, a limit to revisit before a
      fleet runs many seats. Tick this task with a pointer to the issue
- [ ] 11.5 Before archiving, file an issue for which readings combine into the reported capacity
      of a shared seat. The reported capacity divides Igor's spend in a window instance by the
      fraction of the window a reading reports consumed, and on a shared seat that fraction
      includes the owner's use, so the figure comes out low. Between two readings in which only
      Igor spent, Igor's spend divided by the difference between the two readings gives the
      capacity without that error, but nothing yet tells which intervals those are. No gate
      decision rests on the figure. Tick this task with a pointer to the issue
- [x] 11.2 `MODIFIED`, `RENAMED` and `REMOVED`-plus-`ADDED` deltas for every in-force
      `seat-budget` passage the dollar bound made false, written in phase one, the spec's own
      review, and archive-tested in a scratch copy

## 12. A role's reserve, and a reserve on any seat

- [ ] 12.1 `src/role.ts`: an optional `reserve`, a number from 0 to 1 inclusive, beside
      `budget_share` in the role's fields, its key list and its parser, refused outside that
      range. It merges as a monotonic field: inheritance raises, never lowers (role-config's *A
      role's reserve is raised by inheritance and never lowered*): resolve the effective reserve as the largest
      along the role's parents and `roles/org.yaml` (where `budget_share` takes the smallest), a
      role declaring none inheriting its parent's. A child declaring a reserve below its parent's
      is refused, naming both values and both roles, as the parser does for a raised
      `budget_share`. Tests in `test/role.test.ts`: raise accepted, lower refused naming both,
      none inherits
- [ ] 12.2 The gate takes the role's reserve (`chooseSeat`'s and `budgetGate`'s `role` parameter
      in `src/budget.ts`) and uses `max(seat.reserve, role.reserve ?? 0)` for the line
      on every seat the role draws on
- [ ] 12.3 `parseOrgBudget` (`src/budget.ts`): remove the refusal "is dedicated, so nobody is there
      to reserve capacity for", stop forcing a dedicated seat's reserve to 0 (it defaults to 0),
      and accept a reserve of 1 (the range check's `reserveRaw >= 1` becomes `> 1`). The `Seat`
      interface's comments ("Fraction of the limit Igors must not consume", "its reserve is
      zero", and the `capacityEstimate` comment that a reserved seat with no figure is passed
      over) are reworded. Rewrite 'rejects a reserve on a dedicated seat'
      (`test/budget.test.ts`) to accept it, and add a test for a reserve of 1
- [ ] 12.4 Tests: `frontend` at 0.3 and `generalist` at none on one seat, with a reading between
      their lines, choose for `generalist` and not for `frontend`; a role at 0.2 on a seat at 0.5
      uses 0.5; a role reserve with a dedicated seat is valid; one out of range is refused
- [ ] 12.5 `igor budget` shows, per seat and window, the line each role drawing on it checks where
      a role's reserve is larger than the seat's. **May be reworded**

## 13. Holding back, from `budget-pacing`

- [ ] 13.1 A gate that chooses nothing because every seat is at or past its line returns the
      holding verdict (7.5), distinct from `spent`, from an unread seat and from an empty queue,
      and the cycle report and decision record name it. Where the role's seats are passed over
      for different reasons, the record names each seat with its own reason
- [ ] 13.2 `igor budget` says a seat is holding back and names the instant its line reaches its
      reading, `resetsAt − (1 − reading) ÷ r × length`. **May be reworded**:

      ```
      holding back — 94% used at 2026-09-27T14:02:11.000Z is past its 91% line; the line reaches it at 2026-09-29T08:00:00.000Z
      ```

- [ ] 13.3 Test that an operator can tell holding back, a refusal, an unread seat and an empty
      queue apart from the record alone; that a cycle whose seats are passed over for different
      reasons names each seat's reason; and that a seat whose readings have all reset is
      reported as unread, not as at its line or refused

## 14. Removing `capacity_estimate`

- [ ] 14.1 Remove the key. In `src/budget.ts`: `Seat.capacityEstimate` and its
      comment, `DeclaredEstimate`, `parseDeclaredEstimate`, its call and field in
      `parseOrgBudget`, and the declared-capacity wording in `describeWindow` ("or declare a
      capacity_estimate"). In
      `src/capacity.ts`: the `declared` basis of `CapacityFigure` (`:154`) and `CapacityAndSpend`
      (`:409`), `capacityFor`'s declared argument and fallback (`:276`), and `boundsForSeats`'
      `capacityEstimate` input and rolling-window branch for a declared figure (`:504`, `:528`,
      and the rolling-window comment around `:560-568`). The `capacity_estimate` example in
      `src/keys.ts`'s doc comment
- [ ] 14.2 Take `capacity_estimate` out of `SEAT_KEYS` (`src/budget.ts`). Add no message of
      its own: the generic unknown-key refusal is all an old config gets
- [ ] 14.3 Tests: remove or rewrite the tests that
      declare it: every test in `test/budget.test.ts` that sets `capacityEstimate` or
      `capacity_estimate`, and
      `test/capacity.test.ts` 'a declared capacity' (`:448-490`) and `:569-571`
- [ ] 14.4 Verify that `README.md` doesn't mention `capacity_estimate`

## 15. Rules this change adds to `stuck-conditions`

The requirements of #101 (`condition-backoff`) are in force as the capability `stuck-conditions`,
in `openspec/specs/stuck-conditions/spec.md`.

- [x] 15.1 State a seat probe's credential rules in a `stuck-conditions` delta, as added
      requirements: *A seat probe counts toward its seat's credential condition, and clears it
      when it gets an event*, *An open credential condition's next test may be a seat probe* and
      *A seat probe writes no probe row*. The delta modifies no requirement in force, so #171's
      block on *A seat's refused credential is a condition on that seat* need not carry these
      rules
- [ ] 15.2 `archive/2026-10-24-condition-backoff/design.md` (from #101) and
      `archive/2026-10-10-reset-by-comparison/design.md` link to `docs/architecture.md` §6.3.4 by
      the anchor `#634-…specified-on-143-not-built`. This change renames that heading to
      "— **built**", so both links are broken on this branch. #82's `stopped-scope-visible` and
      #75's `triage-refusal-calibrates` designs link to it too, so tell the authors of #82 and
      #75 that their links break. In phase two (the implementation pushed onto this branch),
      update the two archived designs to the anchor the renamed heading generates
- [ ] 15.3 The in-force `stuck-conditions` requirement *A condition that recurs stops the affected
      scope from taking new work* says "from pacing" in a scenario, and pacing is withdrawn here; the
      state is "holding back at the line". This change has no block on that requirement, so the
      word changes in #171's `MODIFIED` copy of it, which takes effect when #171 archives, after
      this change. Before this change archives, check that the copy says "from holding back at the line"
- [x] 15.4 Update the sentence in `docs/architecture.md` that says one probe 401 opens
      `seat:<id>:credential`: it counts as one occurrence, as task 15.1 says

## 16. Archiving

- [ ] 16.1 Archive this change in its own commit, in the order issue #204 holds, which puts it
      before `seat-files` (#171). This change goes first because `seat-files`' deltas are written
      against this change's text. Between the two archives, in-force text that only `seat-files` replaces contradicts this
      change: the pool requirement naming `capacity_estimate`, which this change removes; *A
      spend with no seat behind it does not happen*, which allows no probe; two `work-triage`
      passages that treat a seat with no capacity figure as unusable; and the `stuck-conditions`
      scenario 15.3 names. Igor's code does not read the specs, so the gap changes no behaviour.
      #171's `MODIFIED` blocks replace these requirements of this change, so before archiving
      check that each block carries this change's current text and scenarios for its
      requirement. Check too that it holds no sentence or scenario this change states under
      another requirement, which would then be stated twice: *A seat nothing has read is probed on the Igor server with its own token*, *A seat
      probe is one minimal call on the seat's own token alone*, *A seat is probed at most once an
      hour, and not for five hours after a probe got no event*, *A seat that could not be used is
      not probed*, *A role may hold back more of a seat
      than the seat does*, *Seats are named…* and *`budget_share` is a ceiling…*. Also check that #171
      adds `seat` to the commands that take no role in a block on `surface-adapter`'s *A command
      that takes no role is a person's*, the requirement this change modifies. On main, *On
      GitHub, every call an Igor makes acts as its App* lists no commands, so a block there would
      state the list in two requirements
- [ ] 16.2 spec-trace is in force on main (`.github/workflows/spec-trace.yml`), and its CI fails
      each scenario with neither a tagged test nor a line in `openspec/spec-trace-baseline.txt`.
      Tag a test for each scenario this change adds, and remove the baseline lines for scenarios
      it removes or renames
- [ ] 16.4 Before archiving, check that #175's task 1.10, which removes the live `/usage` read,
      also removes task 6.1's skip of a seat with no token; where it does not, file
      that as an issue, and tick this task with a pointer to it
