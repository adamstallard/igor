## Open Questions

### Facts waiting on a measurement

Each fact below is measured by the task or issue named. Until then, the software does what the
fact's entry says it does for now.

- **What `isUsingOverage: true` means** beside `overageStatus` and `overageDisabledReason`
  (the capture issue #284 asks for). No recorded event has the flag true. The flag is taken to mean
  that the seat is spending extra usage. This change acts on it in one place: the server makes no
  seat probe on a seat whose unexpired reading has the flag true, because a probe there could be
  billed for a call that does no work. If the flag means something else, such
  a seat goes unprobed until that reading expires. The gate does not act on the flag, so work
  still starts on a seat spending extra usage. Issue #284 holds the rule under which the gate
  would pass such a seat over, and that rule is not built before the capture.
- **Whether a never-used seat, with no current week, gets an event** (task 1.1c). A seat with no
  current session does. If a never-used seat gets none, a reserved one stays unread and is not drawn
  on, and `igor budget` says that nothing has read it.
- **What a refusal of a seat's week looks like** (#57), and one midway through a run. The refusal
  captured was of the session, on a call refused at its start. Igor reads a week's refusal as it
  reads that one. If a week's event cannot be read, Igor
  records the refusal from the run's envelope.

### A case where the code does not meet the spec

- **The hour stated when a run is refused on a seat with a reserve.** The reserve line, the most of
  a window that Igor may use, rises as the window's reset nears. A run can be refused for the seat's
  session while the seat's week is below 100% but past its line, and the seat then opens only when
  the session has reset and the week's line has risen past the week's reading. *A seat shut in both
  windows returns on the later of the two* asks the handoff to state the later of those two hours.
  It states the session's reset, because the code that handles a refused run does not know the
  seat's reserve. Either that code gets the hour from the gate, which knows the reserve and can read
  the refusal from the capacity log, or the requirement makes an exception for a refused run's
  handoff.

## What the implementation settled where the spec left a choice

Each line states what the code does. None changes a requirement.

### Reading a run

- A run's envelope is the final result object it prints. A run counts as ended in error unless
  its envelope carries `is_error: false`. A run with no envelope ended in error.
- A `rejected` event from a run that Igor stopped counts as a refusal, as it does from a run that
  ended by itself.
- Triage's model call records no reading. Its output form carries none (task 11.1).
- Igor reads an event's `surpassedThreshold` from its top level, where the warning captured on
  2026-09-27 has it. Where the top level has none, Igor reads it from `unifiedWindows`, in the entry
  for the window that the event names. The refusal captured on Claude Code 2.1.358 has it there.
- Where a run's own event is read as its refusal, the handoff and the run's ledger row state the
  reset that the event gives for the used-up window. Where the event shows both windows at 100%, they
  state the later of the two resets, or none if one is missing. If one of the two resets has gone by
  the time the run ends, that window is open again, and they state the other's. For any other refused
  run they state the reset in the envelope. A reset already gone, or more than seven days and one
  minute away, is never stated.
- An event that names a five-hour window with no readable figure, and holds no readable week,
  writes no row in the capacity log.

### The gate and the handoff

- Where both windows shut a seat, one refused and one at its line, the seat's verdict is `spent`.
- Where a seat's week is refused and nothing has read its session, the handoff states the week's
  reset and marks it approximate, because the unread session may keep the seat shut for longer.
- Where a line's crossing and a stated reset fall on the same instant, the handoff states the
  stated reset.
- Where a pool's seats were passed over for different reasons, the handoff names each seat with
  its reason, and then says "One is back" at the earliest hour the gate knows. It does not call
  that seat "the first": the sentence before it may name a seat whose return is not known, and
  that seat could be back sooner.
- The gate does not act on `isUsingOverage`. The rule under which it would pass a seat over for
  extra usage is not in this change: issue #284 holds it.

### The seat probe

- The server decides whether a seat is due a probe from the capacity log and the execution log
  alone. It makes no live `/usage`
  read for that decision.
- A capacity-log row that a seat probe wrote carries `probe: true`, and `igor budget` cites it as `seat probe`.
- A seat that the gate passes over as unread is probed. That includes a seat whose refused
  window has passed its reset: the gate counts that window as unread from then on, and only a probe reads it.
- The five-hour wait after a probe that returned nothing is not applied while the seat's
  credential condition is open, so that the hourly test of the credential goes on. Once that condition clears, the wait applies again, counted from
  the probe that returned nothing.
- The process that started a seat probe ends it where it is still running after two minutes. The
  probe is then recorded according to the events it had received. One
  that had received no event counts as a probe that returned nothing, so a seat whose probe hung
  once, on a slow network for example, is not probed again for five hours.
- Where a probe's rows cannot be written to the logs, the running server still holds a seat to
  one probe an hour, from its own memory of the probes it started.
- A seat probe runs in a directory under `STATE_DIRECTORY`, which `deploy/igor.service` provides.
  Where the variable is unset, the directory is `$XDG_STATE_HOME/igor`, or `~/.local/state/igor`.
  `deploy/docker-compose.yml` does not set the variable, because the repository ships no image for that file to run.

### Spend and the report

- After a session's reset has passed with no newer reset known, the spend reported for the session
  runs up to now, from five hours earlier or from that passed reset, whichever is later.
- `igor budget` shows a role's own line as a row under the seat's window row. The org base, the role
  file that every role inherits from, is listed as a role where its file is a valid role with no other file. A role file that does not load is left out.
- The code never states a seat's return as an hour it got by adding whole window lengths to an
  earlier reset. A reading that names no reset stands for one window length from when it was
  taken, and that hour is marked approximate.
