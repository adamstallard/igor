## Open Questions

### Facts waiting on a measurement

Each fact below is measured by the task named. Until then, the software does what its fallback
says.

- **Whether fullness can fall within one instance of a window** (task 1.3). The answer changes
  no rule: the gate follows the newer of two readings of one instance, even a lower one (*A newer
  reading of an instance replaces an older one*). That requirement has two exceptions. A reading
  at 100% shuts its window until that window resets, and so does a reading that reports extra
  usage, once task 1.4 lets that rule be built. Issue #69 asks how old a reading may be before
  the reserve line stops trusting it. Task 1.6 closes issue #69 once task 1.3 finds no lower
  later reading, since a reading whose window's fullness cannot fall is a lower bound however
  old it is.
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
- **What an event carries on a seat with no five-hour limit** (task 1.9). The provider says that
  Verified Ultra accounts have none. If the events of a seat on such an account carry no
  five-hour window, its session is never read. If a reserve applies to it, it is then never drawn on, and `igor budget` says
  that nothing has read its session.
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
