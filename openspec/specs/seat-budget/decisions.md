# seat-budget: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A worker run's rate-limit event is recorded as a reading of the seat that paid.**
  The seat that paid is the one whose token the run used. A seat's windows are its two usage
  limits, the five-hour session and the seven-day week. Igor's seats hold `setup-token`
  credentials, and neither `/usage` nor the usage endpoint reports a window to a `setup-token`.
  Each `claude -p` run that was measured carried a `rate_limit_event` in its output stream: a
  reading of how full each window is and when it resets. Without this rule such a seat has no reading until the provider
  first refuses one of its runs for a usage limit. The reading in an event also counts what the
  seat's owner uses under their own sign-in. The owner's use therefore brings the seat nearer its
  reserve line, the fullness past which Igor starts no new work on it, just as Igor's use does.
  Evidence: a model that Igor does not run can have its own limit, which an event reports under `usageScopes` and Igor ignores: on one seat, a call with `--model fable` listed a limit under `claimed`, and a haiku call listed the same limit under `others`, captured on 2026-12-25 in `2026-12-25-seat-with-no-five-hour-limit.jsonl` and `2026-12-25-fable-call-same-seat.jsonl`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a `claude -p` run's stream carried the event, and the usage endpoint refused the token, [docs/architecture.md §6.3.3](../../../docs/architecture.md#633-a-seat-token-is-measured-from-the-workers-own-stream)
  Evidence: `claude -p /usage` under a `setup-token` printed only that run's cost, durations and token counts, with no line for the five-hour or the weekly window, on a Pro seat and on an Ultra seat, measured on Claude Code 2.1.358 on 2026-12-25, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: two one-call haiku runs under a Pro seat's `setup-token`, at 22:09 and 22:22 UTC on 2026-12-31, read the session at 0% and then 3%, and the week at 0% and then 1%, with both reset times unchanged, so both runs read the same two windows; apart from the two runs' own small calls, the only known use of the account in that time was one long Opus 5.6 chat that its owner held at claude.ai in a browser, under their own sign-in, so a seat's reading counts its owner's use; Claude Code 2.1.358 was the installed version, though the runs did not record it; both readings are in `2026-12-31-owner-use-between-two-readings.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: two readings of that seat on 2026-12-31 were compared with the session figure its account's claude.ai usage page showed at about the same time: a reading of 3% with about 5% on the page, which the account's owner recalled afterwards, a difference that is unexplained; and, after heavy use through the seat's `setup-token`, a reading of 79% with 79% on the page; the readings are in `2026-12-31-owner-use-between-two-readings.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: the JSON envelope of a `claude -p --output-format json` call, the form triage uses, carried no `rate_limit_info` or other reading at any depth, so a triage call yields no reading, measured on Claude Code 2.1.358 on 2026-12-25 under a `setup-token` on a Pro seat, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A refusal the stream reports is not recorded twice.**
  A refused worker run reports its refusal in two places: a `rejected` event in its stream, and its
  terminal envelope. Recording both would log one refusal as two rows. The stream's row is the one
  kept, because the event names the window and gives its reset, and the envelope does neither in a
  form Igor reads.
  Evidence: a sonnet run under a `setup-token`, refused at its start on a Pro seat whose session was used up, carried one `rejected` event that named `five_hour`, at 100%, with its reset, and an envelope with a 429 status, no `rate_limit_info`, and the text "You've hit your 5-hour limit · resets 7pm", followed by a time zone; no refusal midway through a run has been captured; measured on Claude Code 2.1.358 on 2026-12-31, in `2026-12-31-refused-worker-run.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a call on an Ultra seat whose week was used up got a `rejected` event that named `seven_day`, at 100%, with its reset; the run's envelope was not kept; Claude Code 2.1.358 was the installed version, checked shortly after the call and not recorded with it; captured on 2027-01-02 in `2027-01-02-refused-week.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A refusal no stream row records comes from the envelope.**
  A worker run's stream may hold no event that Igor can read as a refusal. Without this rule, the
  seat would then not be held. The envelope alone is enough to recognise the refusal, by its 429
  status.
  Evidence: the envelope of a sonnet worker run under a `setup-token`, refused at its start on a Pro seat whose session was used up, held `is_error: true` and a 429 status, which Igor reads as a refusal without the run's event; the envelope of a week's refusal has not been captured; measured on Claude Code 2.1.358 on 2026-12-31, in `2026-12-31-refused-worker-run.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A seat's fullness is read from the seat, not supplied by a person.**
  The requirement uses a live `/usage` read only where the credential yields windows to it, and
  says a `setup-token` does not. That rests on the measurement below. A seat holding a
  `setup-token` is read from three sources Igor records: readings in its worker runs' streams,
  readings in its seat probes' streams, and the provider's refusals. A seat probe is one minimal
  model call made to get a reading. Since the seat reports its own fullness, no person has to.
  Evidence: `claude -p /usage` under a `setup-token` printed only that run's cost, durations and token counts, with no line for the five-hour or the weekly window, on a Pro seat and on an Ultra seat, measured on Claude Code 2.1.358 on 2026-12-25, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: The reserve is untouchable.**
  A seat's reserve is a share of what remains of each window, left to the seat's owner. The
  requirement keeps it untouchable in one sense: no work starts on a seat whose reading is at or
  past its reserve line. The line is the fullness past which the gate, which decides before each
  work item whether a seat may take it, starts no new work. The requirement's scenario *Human
  capacity preserved* still allows each worker an overshoot, whose size this entry explains.
  Igor does not see a worker's spend between readings. In the
  longest run measured, an event arrived after the first API call, and again after each of the two
  calls at which the session's figure rose by a whole percent. The inference, from that one run, is
  that an event comes with the first call and then whenever a window's figure moves by a whole
  percent. A shorter run whose one event came after its first call fits it, if its figures never
  moved. So a run's last event leaves less than about one percent of a window unseen, and the
  reading on which the gate admits the next item already holds nearly all of the run before. What
  can pass the line is the spend of the item the gate admits, about one run's.
  Evidence: a one-call run carried one event, captured on 2026-10-11, [the capture](https://github.com/adamstallard/igor/blob/87af19b2120fffc133e56780b58fbe4718faade2/openspec/changes/read-seat-windows-from-the-stream/captures/2026-10-11-one-call.jsonl)
  Evidence: a three-call run carried one event, right after the first call's response, captured on 2026-10-11, [the capture](https://github.com/adamstallard/igor/blob/f30e0ae000396046927a052a48092befbf3de409/openspec/changes/read-seat-windows-from-the-stream/captures/2026-10-11-three-call-run-its-one-event.jsonl)
  Evidence: a nine-call run on sonnet carried three events, after its first call with the session at 0%, after its second at 1% and after its seventh at 2%, and none after the others, measured on Claude Code 2.1.358 on 2026-12-25, in `2026-12-25-nine-call-run-event-sequence.jsonl`, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: The seat notice compares with the base branch twice.**
  The commit that GitHub's event gives for the base branch can be out of date. Compared with that commit
  alone, a pull request that undoes a change the branch has since merged shows no change, and the lender
  hears nothing. Compared only with the branch as it stands, a pull request already merged with a merge
  commit shows no change, since the branch then contains its commits.
  Evidence: on a reopening and on a push, GitHub gave a base commit from before a merge that the pull request undid, and the workflow, which then compared only with that commit, mentioned nobody, measured on 2026-12-31 in runs 53078442646 and 53078555408 of a private test repository, [the record in the change's design.md](https://github.com/adamstallard/igor/blob/0bf4f1ae41dd9bd97ccfce41ad3c64b1640a123e/openspec/changes/seat-files/design.md)
  Evidence: a pull request was merged with a merge commit and its workflow run was then started again; comparing with the event's commit showed the change, and comparing with the branch as it then stood did not, measured on 2026-12-31 in attempt 2 of run 53082554862 of the same repository, [the record in the change's design.md](https://github.com/adamstallard/igor/blob/693f01f1639f57a734b2df69fe40abfb8940ce78/openspec/changes/seat-files/design.md)
- **Rationale: A seat nothing has read is probed on the Igor server with its own token.**
  The gate does not draw on a seat with a non-zero reserve unless the seat has an unreset reading,
  meaning one whose reset has not passed. Without a probe, an idle seat with a reserve would never
  be used. A probe reads such a seat, and nobody has to configure a capacity for it. This works
  because a seat reports the event at low fullness, well below the 75% of the week at which the
  provider warns. A minimal call on the seat's token alone also gets the event, for less than $0.001
  on the cheapest model. That cost is no role's spend. The probe's reading serves every role that
  may draw on the seat, so counting the cost for the role whose Igor made the probe would bring that
  role nearer its `budget_share` ceiling for no work of its own.
  Evidence: the provider's warning, in an event captured from a `claude -p` run on a seat with 86% of its week's limit used, named 75% as the threshold passed, [docs/architecture.md §6.3.3](../../../docs/architecture.md#633-a-seat-token-is-measured-from-the-workers-own-stream)
  Evidence: a seat at 2% of its week, and another at 0% of its session and 1% of its week, each got an event, captured on 2026-12-25 in `2026-12-25-seat-with-no-five-hour-limit.jsonl` and `2026-12-25-call-that-started-the-session.jsonl`, in the change's `captures/`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a call made six and a half minutes after an Ultra seat's week reset, the account's first use of the new week as far as its owner knows, got an event with the week at 0% and a reset exactly seven days after the last one; Claude Code 2.1.358 was the installed version, checked shortly after the call and not recorded with it, and the kind of credential was not noted; captured on 2027-01-02 in `2027-01-02-first-call-of-a-week.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a haiku call with the arguments a probe passes, `--tools ""`, `--setting-sources user` and `--strict-mcp-config` among them, from an empty directory with an empty `HOME`, got one event with both windows, and so did the same call with `--plugin-dir` and a plugin of one skill; each sent 3,767 input tokens, and they cost $0.00072 and $0.00011, the second less because it read its prompt from the cache, measured on Claude Code 2.1.358 on 2026-12-25 on a Pro seat, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A seat held by a reading is probed once an hour.**
  The provider sometimes returns a seat's five-hour or seven-day usage to 0 while the window keeps
  its reset time. While a reading keeps a role off a seat, that role makes no run there that would
  read the seat again. Without a probe it could wait until the reset, up to a week, with room on the
  seat. This holds for a role at its `budget_share` ceiling too: the ceiling is measured against the
  seat's reading, so a lower reading lifts it. Where other roles still run on that seat, their runs
  read it as well, and the hourly probe is one more reading, for less than $0.001. The probe is
  hourly even where the provider refuses it for a usage limit, because a refusal shows that the
  window is still full. A probe that fails in any other way without an event shows nothing about the
  window, so no further probe is made for five hours, and usage returned to 0 can then go unseen for
  that long. What a refused
  probe costs has not been measured, but two other calls that were refused at
  their start on 2026-12-31 each reported a cost of 0, in `2026-12-31-refused-worker-run.jsonl` and
  `2026-12-31-refused-triage-call.jsonl`. When the line rises past the reading
  that held a seat, the gate decides on that reading and makes no further probe. The hourly probe
  normally keeps that reading recent. That has a drawback after the Igor server was down, or after a
  probe that read nothing: one item can start for each worker on an older reading, from before the
  seat's owner used more of it. That item's run then brings a new reading.
  Known limits: a seat at 100% whose account allows extra usage, and whose readings do not yet
  report any, can spend a probe's cost as extra usage. That probe's reading then reports extra
  usage, and no further probe is made until the window resets. The reported capacity is the spend
  divided by the fraction used, so after the provider returns usage to 0 it is too high until the
  window resets: it still counts the spend from before. No gate reads that figure. A probe on the
  cheapest model shows whether runs on another model have room, because both draw on the same
  limits: the only separate limit seen is for a model Igor doesn't run. If Igor ever runs a model
  with a limit of its own, seat probes have to use that model.
  Evidence: the repository's owner reports that after an early reset the usage drops and the window keeps its reset time; no reading has been captured across one, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: Anthropic's help centre says of the limit reset it offered until 2026-12-24 that it clears a plan's five-hour and weekly usage and that "your usual reset times don't change", read on 2026-12-25, [Holiday 2026 usage promotion](https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion)
- **Rationale: A seat with no session window is judged on its week alone.**
  Some accounts have no five-hour limit. Without this rule, a reserved seat on such an account would
  never be drawn on, because its session would never be read. A missing five-hour window means that
  the seat has none, not that the window is unused: a call that started a new session got an event
  that reported the five-hour window at 0.
  Igor reads no window from a refusal in a run's envelope, and guesses it from the reset time. So
  it may record a refusal of such a seat's week as a refusal of its session. The seat is held either
  way. The next hourly probe that gets an event shows how full the week is, and that the seat has no
  session window, so the refusal of the session no longer counts.
  Evidence: the event of an Ultra seat with no five-hour limit reported only `seven_day`, captured on 2026-12-25 in `2026-12-25-seat-with-no-five-hour-limit.jsonl`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: the event of a Pro seat, on the call that started its session, reported `five_hour` at 0 and `seven_day` at 1%, captured on 2026-12-25 in `2026-12-25-call-that-started-the-session.jsonl`, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A window's length and schedule are fixed in code.**
  The provider publishes both lengths and both schedules, so Igor makes no call to measure them.
  This is a known limit: if the provider changed a window's length, Igor would not notice, and its
  reserve lines and the return times in its handoffs would be wrong until the constants were changed.
  Evidence: the provider says the five-hour period "starts when you send your first message, and your limit resets in full five hours later", and "Weekly limits reset at a fixed time each week that is assigned to your account", read on 2026-12-24, [How do usage and length limits work?](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work)
- **Rationale: Every directory above a seat probe is checked before it is spawned.**
  A probe's process holds a seat token. Claude Code loads memory files, and the skills under
  `.claude`, from directories above the one it runs in, so a file planted above the probe would
  load into the same process as the token. The requirement therefore checks each directory above the probe for its owner and write
  permissions as well as its contents. Where only root and the Igor's user can write every one of
  them, nobody else can plant a file between the check and the spawn. Until workers run as a
  separate Unix user, they share the Igor's user, so the check does not stop a worker from planting such a file.
  Evidence: the probe run from a directory under a user's home loaded that home's skills although its own `HOME` was empty, measured on Claude Code 2.1.303 on 2026-10-18, [the measurement](https://github.com/adamstallard/igor/blob/6ce1c6e1a5bbe7434bcb7dcf4d84999471c34aa7/openspec/changes/read-seat-windows-from-the-stream/design.md)
  Evidence: Claude Code loads `CLAUDE.md` and `CLAUDE.local.md` from the working directory and the directories above it, and loads an `AGENTS.md` from those directories where none of them holds either, [Claude Code's memory documentation](https://code.claude.com/docs/en/memory)
- **Rationale: A seat probe runs where only the Igor can write.**
  This is why the probe's directories are never under the system's temporary directory. A worker
  runs repository code, so it must not reach a seat token other than its own seat's. Every user,
  the worker user among them, can write `/tmp/.claude`. Where such a directory exists when the
  check runs, the check refuses every probe; where it is written after the check, it loads into
  the call. Igor runs as a systemd unit, and `PrivateTmp=true` does not help, because the workers
  run inside that unit and share its private `/tmp`.
  Evidence: `PrivateTmp=` gives all of a unit's processes one shared private `/tmp`, [systemd.exec](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#PrivateTmp=)
  Evidence: the shipped unit runs Igor and its workers as one service with `PrivateTmp=true`, [deploy/igor.service](../../../deploy/igor.service)
