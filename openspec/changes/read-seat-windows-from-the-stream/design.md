## Open Questions

### Facts waiting on a measurement

Each fact below is measured by the task named. Until then, the software does what its fallback
says.

- **Whether fullness can fall within one instance of a window** (task 1.3). The gate already
  follows the newer of two readings of one instance, even a lower one. The one exception is a
  refusal's 100%, which holds until its reset (*A newer reading of an instance replaces an older
  one*). So the answer changes no rule. Issue #69 asks how old a reading may be before
  the reserve line stops trusting it. Task 1.6 closes it once task 1.3 finds no lower later
  reading.
- **What `isUsingOverage: true` means** beside `overageStatus` and `overageDisabledReason`
  (task 1.4). No capture holds a true value. Until one does, the overage rule and the probe's
  overage exclusion are not built, so a seat spending extra usage is treated like any other. If
  there is still no capture when the rest of this change's implementation is built, whoever does
  task 1.4 moves *A seat spending extra usage has no headroom* out of this change into a follow-up
  issue.
- **When an ordinary worker run's events arrive** (task 1.1b). A worker's overshoot is how far
  past the reserve line it can carry a seat between readings: the item the gate admits, plus what
  its previous run spent after that run's last event. Both captured runs carried one event, right
  after the first call, so nearly all of a run's spend went unseen, and the overshoot is about two
  runs. If an ordinary run carries a later event, less goes unseen and the overshoot is nearer one
  run. No rule changes; the overshoot figure in seat-budget's decision record is corrected.
- **Whether a never-used seat, with no current instance, gets an event** (task 1.1c). If it does
  not, a never-used reserved seat stays unread and is not drawn on, and `igor budget` says that
  nothing has read it.
- **The shape of a `rejected` event** (task 1.5), reported by contributors as an event with
  `status: "rejected"` and `utilization: 1`, on a run that exits non-zero (#57, #15), and never
  captured. The parser reads the reported shape. Wherever no stream observation of a refusal is
  recorded, including where the stream carries no event the parser can read, *A refusal no stream
  row records comes from the envelope* has the refusal recorded from the run's envelope.
- **Whether the probe still gets an event with #174's shared arguments**, `--plugin-dir` among
  them, and at what cost (task 6.0a). If it gets none, a reserved seat that no run reads stays
  unread and is not drawn on, and `igor budget` says that its probe returned nothing.
- **Whether the stream ever reports one model's weekly window** (task 1.5). No capture holds one.
  This change builds the per-model scenarios of *A worker run's rate-limit event is recorded as a
  reading of the seat that paid*, and they fire only once the stream reports such a window. A
  refusal of one model's weekly window stops all work on the seat until its reset, as *The line
  is checked against the newest unreset reading, a refusal included* says.
- **Whether triage's `--output-format json` envelope carries the reading as `rate_limit_info`**
  (task 11.1). Until it is known, a triage call yields no reading. Its only observation from
  triage is the row that #75's code records for a refused triage call.
- **Whether a seat's reading counts its owner's own use** from other devices (task 1.7). The
  provider's usage limits are per subscription, and the reserve line is designed on the reading
  being the whole seat's. No capture yet shows that the reading counts the owner's use. Until one
  does, the line treats the reading as the whole seat's. If task 1.7 finds that it does not count
  the owner's use, the line cannot see that use, and the reserve's design goes back to review.

### Rules waiting on a person's answer

A seat's *crossing* is the moment its reserve line, which rises toward the reset, passes the
seat's newest reading.

- **Should a seat that was probed shortly before its crossing, with no event, be held for the
  five-hour back-off?** The scenario *A seat probed just before its crossing waits for the hour*
  keeps such a seat from being drawn on until the hourly limit and the five-hour back-off allow
  its crossing probe. Where the probe that gets no event is the crossing probe itself, the gate
  decides on the old reading at once, and work may start (*A crossing probe that reads nothing
  leaves the old reading*). The same probe result holds one seat for up to five hours and the
  other for no time. The options are to keep both rules, or to let a probe made within the hour
  before the crossing count as the crossing probe.
- **Does a seat spending extra usage reopen when a newer reading reports none?** The requirement
  and task 4.2 disagree. *A seat spending extra usage has no headroom* shuts the window while the
  seat's newest unexpired reading reports extra usage, so a newer reading of the same instance
  that reports none reopens it. Task 4.2 treats the row like a row at 100%, which keeps the
  window shut until it resets whatever a newer reading says. One of the two has to change.
- **Can a post-reset probe tell the schedule of a seat its owner also uses?** *A post-reset
  probe's reading names the length and schedule* assumes the probe is the window's first use
  after the reset: a window that starts at first use then reports a reset one length after the
  probe. Where the owner or a worker run used the seat earlier, the window started at that use,
  so its reset does not move with the probe's delay, and that is the sign the requirement reads
  as a fixed schedule. The options are to accept a wrong schedule on such a seat, or to count a
  probe's reading only where no use of the seat since the reset is recorded.
