# seat-budget: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A worker run's rate-limit event is recorded as a reading of the seat that paid.**
  The seat that paid is the one whose token the run used. A seat's windows are its two usage
  limits, the five-hour session and the seven-day week. Igor's seats hold `setup-token`
  credentials, and neither `/usage` nor the usage endpoint reports a window to a `setup-token`.
  Each worker run that was measured carried a `rate_limit_event` in its output stream: a reading of how full
  each window is and when it resets. Without this rule such a seat has no reading until the provider
  first refuses one of its runs for a usage limit.
  Evidence: a worker run's stream carried the event, and the usage endpoint refused the token, [docs/architecture.md §6.3.3](../../../docs/architecture.md#633-a-seat-token-is-measured-from-the-workers-own-stream)
  Evidence: `claude -p /usage` under a `setup-token` printed a local cost summary and no window, measured on Claude Code 2.1.303 on 2026-10-18, [the measurement](https://github.com/adamstallard/igor/blob/6ce1c6e1a5bbe7434bcb7dcf4d84999471c34aa7/openspec/changes/read-seat-windows-from-the-stream/design.md)
- **Rationale: A seat's fullness is read from the seat, not supplied by a person.**
  The requirement uses a live `/usage` read only where the credential yields windows to it, and
  says a `setup-token` does not. That rests on the measurement below. A seat holding a
  `setup-token` is read from three sources Igor records: readings in its worker runs' streams,
  readings in its seat probes' streams, and the provider's refusals. A seat probe is one minimal
  model call made to get a reading. Since the seat reports its own fullness, no person has to.
  Evidence: `claude -p /usage` under a `setup-token` printed a local cost summary and no window, measured on Claude Code 2.1.303 on 2026-10-18, [the measurement](https://github.com/adamstallard/igor/blob/6ce1c6e1a5bbe7434bcb7dcf4d84999471c34aa7/openspec/changes/read-seat-windows-from-the-stream/design.md)
- **Rationale: The reserve is untouchable.**
  A seat's reserve is a share of what remains of each window, left to the seat's owner. The requirement keeps it
  untouchable in one sense: no work starts on a seat whose reading is at or past its reserve line.
  The line is the fullness past which the gate, which decides before each work item whether a seat
  may take it, starts no new work. The requirement's scenario *Human capacity preserved* still
  allows each worker an overshoot, and this explains its size. Each process serving a role is an
  Igor, and it does not see its own spend between readings. In each run measured, the run's one
  reading arrived right after its first API call, so nearly all of the run's spend came after its
  reading. A worker can therefore pass the line by about two runs' spend: the item the gate
  admits, and the unseen spend of the run before it.
  Evidence: a one-call run carried one event, captured on 2026-10-11, [the capture](https://github.com/adamstallard/igor/blob/87af19b2120fffc133e56780b58fbe4718faade2/openspec/changes/read-seat-windows-from-the-stream/captures/2026-10-11-one-call.jsonl)
  Evidence: a three-call run carried one event, right after the first call's response, captured on 2026-10-11, [the capture](https://github.com/adamstallard/igor/blob/f30e0ae000396046927a052a48092befbf3de409/openspec/changes/read-seat-windows-from-the-stream/captures/2026-10-11-three-call-run-its-one-event.jsonl)
- **Rationale: A seat nothing has read is probed on the Igor server with its own token.**
  The gate does not draw on a seat with a non-zero reserve unless the seat has an unreset reading,
  meaning one whose reset has not passed. Without a probe, an idle seat with a reserve would never
  be used. A probe reads such a seat, and nobody has to configure a capacity for it. This works
  because a seat reports the event at low fullness, well below the 75% of the week at which the
  provider warns. A minimal call on the seat's token alone also gets the
  event, for about $0.0006 on the cheapest model.
  Evidence: the provider's warning, in an event captured from a worker run at 86% of the week, named 75% as the threshold passed, [docs/architecture.md §6.3.3](../../../docs/architecture.md#633-a-seat-token-is-measured-from-the-workers-own-stream)
  Evidence: a seat at 43% of its session and 11% of its week got an event, captured on 2026-10-11, [the capture](https://github.com/adamstallard/igor/blob/87af19b2120fffc133e56780b58fbe4718faade2/openspec/changes/read-seat-windows-from-the-stream/captures/2026-10-11-one-call.jsonl)
  Evidence: the probe as specified, from empty directories with only the seat's token, got an event and cost $0.00059 on haiku, measured on Claude Code 2.1.303 on 2026-10-18, [the measurement](https://github.com/adamstallard/igor/blob/6ce1c6e1a5bbe7434bcb7dcf4d84999471c34aa7/openspec/changes/read-seat-windows-from-the-stream/design.md)
- **Rationale: A window's length is measured, and so is whether it starts at first use.**
  The provider could change a window's length or schedule at any time, so Igor measures them. Until
  it has, it uses the ones the provider publishes: the session starts at first use, and the week
  resets at a fixed time.
  Evidence: the provider says the five-hour period "starts when you send your first message, and your limit resets in full five hours later", and "Weekly limits reset at a fixed time each week that is assigned to your account", read on 2026-12-24, [How do usage and length limits work?](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work)
- **Rationale: A post-reset probe counts only where no use is recorded.**
  Some windows start at the first call after a reset, whoever makes it. Where a run used the seat
  before a post-reset probe, such a window started at that run. The probe then reads the same reset
  however long after the old reset it was made, and that is what a window on a fixed schedule
  shows. So the probe would name the wrong schedule. The log holds only what Igors did on the seat.
  This is a known limit: where the seat's owner used it from another device after the reset and
  before the probe, the log shows no use, and a window that starts at first use can still be read
  as fixed.
  Evidence: the provider says the five-hour period "starts when you send your first message", read on 2026-12-23, [How do usage and length limits work?](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work)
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
