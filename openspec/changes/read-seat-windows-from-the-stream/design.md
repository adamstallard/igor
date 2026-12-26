## Open Questions

### Facts waiting on a measurement

Each fact below is measured by the task named. Until then, the software does what its fallback
says.

- **What `isUsingOverage: true` means** beside `overageStatus` and `overageDisabledReason`
  (task 1.4). No capture holds a true value. Until one does, the gate does not act on the flag,
  so work still starts on a seat spending extra usage. The server does act on it: it makes no seat
  probe on such a seat. If
  there is still no capture when the rest of this change's implementation is built, whoever does
  task 1.4 moves *A seat spending extra usage has no headroom* out of this change into a follow-up
  issue.
- **Whether a never-used seat, with no current week, gets an event** (task 1.1c). A seat with no
  current session does. If a never-used seat gets none, a reserved one stays unread and is not drawn
  on, and `igor budget` says that nothing has read it.
- **The shape of a `rejected` event** (task 1.5), reported by contributors as an event with
  `status: "rejected"` and `utilization: 1`, on a run that exits non-zero (#57, #15), and never
  captured. The parser reads the reported shape. Wherever no stream observation of a refusal is
  recorded, including where the stream carries no event the parser can read, *A refusal no stream
  row records comes from the envelope* has the refusal recorded from the run's envelope.
- **Whether a seat's reading counts its owner's own use** from other devices (task 1.7). The
  provider's usage limits are per subscription, and the reserve line is designed on the reading
  being the whole seat's. No capture yet shows that the reading counts the owner's use. Until one
  does, the line treats the reading as the whole seat's. If task 1.7 finds that it does not count
  the owner's use, the line cannot see that use, and the reserve's design goes back to review.

## What the implementation settled where the spec left a choice

Each line states what the code does. None changes a requirement.

### Reading a run

- A run's envelope is the final result object it prints. A run counts as ended in error unless
  its envelope carries `is_error: false`. A run with no envelope ended in error.
- A `rejected` event from a run that Igor stopped counts as a refusal, as it does from a run that
  ended by itself.
- Triage's model call records no reading. Its output form carries none (task 11.1).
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
- The gate does not act on `isUsingOverage` (tasks 4.2 and 5.3 are not built).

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
