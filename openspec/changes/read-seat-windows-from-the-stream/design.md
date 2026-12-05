## Open Questions

### Facts waiting on a measurement

Each fact below is measured by the task named. Until then, the software does what its fallback
says.

- **Whether fullness can fall within one instance of a window** (task 1.3). The gate already
  follows the newer of two readings of one instance, even a lower one. The one exception is a
  refusal's 100%, which holds until its reset (*A reading bounds its window from below until the
  window resets*). So the answer changes no rule. Issue #69 asks how old a reading may be before
  the reserve line stops trusting it. Task 1.6 closes it once task 1.3 finds no lower later
  reading.
- **What `isUsingOverage: true` means** beside `overageStatus` and `overageDisabledReason`
  (task 1.4). No capture holds a true value. Until one does, the overage rule and the probe's
  overage exclusion are not built, so a seat spending extra usage is treated like any other.
  *A seat spending extra usage has no headroom* still rests on this fact, which the owner question
  below is about.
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
  captured. The parser
  reads the reported shape. Where a refusal's stream carries no event it can read, the refusal
  is recorded from the run's envelope: *A refusal the stream reports is not recorded twice*
  requires that wherever no stream observation of the refusal is recorded.
- **Whether the probe still gets an event with #174's shared arguments**, `--plugin-dir` among
  them, and at what cost (task 6.0a). If it gets none, a reserved seat that no run reads stays
  unread and is not drawn on, and `igor budget` says that its probe returned nothing.
- **Whether the stream ever reports one model's weekly window** (task 1.5). No capture holds one.
  The per-model scenarios of *A worker run's rate-limit event is recorded as a reading of the seat
  that paid* are built, and fire only once the stream reports such a window. The first owner
  question below is about a refusal of one.
- **Whether triage's `--output-format json` envelope carries the reading as `rate_limit_info`**
  (task 11.1). Until it is known, a triage call yields no reading. Its only observation from
  triage is the row that #75's code records for a refused triage call.

### For the owner

- **A seat probe before workers run as their own user.** Until #175's code runs workers as a
  separate Unix user, a worker runs as the Igor's own user, so it can write the probe's directories and plant a `.claude`,
  `CLAUDE.md` or `.mcp.json` between the directory check and the spawn, which would load into a
  process holding a seat token. Should the probe wait for #175, or run before it with that risk
  accepted?

- **A refusal of one model's weekly window.** Once the stream's `rejected` event is read (task
  1.5), such a refusal is recorded from the stream as a week reading carrying that model. The gate
  ignores readings that carry a model, so it chooses the refused seat again. Today the refusal is
  recorded from the run's final result message instead, as a refusal of the whole week. Should it
  hold the whole seat, hold it only for that model, or keep being recorded as a refusal of the
  whole week?
- **The overage rule rests on an unmeasured fact.** spec-check allows no requirement to rest on a
  fact until its measurement task is done, and *A seat spending extra usage has no headroom* rests
  on task 1.4. Should the requirement leave this change for a follow-up issue now, or stay, moving
  to an issue only if task 1.4 has no capture when the rest of the implementation is built?
