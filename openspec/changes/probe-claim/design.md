## Open Questions

Task 4.3 measures the lapse bound's margin, the first question below. The second is for the owner to
decide.

- **Whether the probe's lapse bound, `SWEEP_AFTER_MS`, still exceeds a live row's longest life by 5
  minutes.** *Every Igor in a scope judges a probe row's lapse alike, from the log* requires that
  5-minute margin, which is the clock skew that requirement assumes between hosts. A probe row
  lapses once it is older than `SWEEP_AFTER_MS`, the worker's run ceiling plus an hour. The row's
  age counts from when it was written, but the run ceiling counts from the worker's start, so the
  extra hour must absorb everything between the two. The row of an Igor that goes on to run ends
  only with its run row, appended after the run is published. So `SWEEP_AFTER_MS` has to cover, for
  each condition key the Igor's probe item probes, that key's probe row's append up to the append
  deadline, one probe settle interval and the read that follows; then `work-claiming`'s claim settle
  interval, the tree's provisioning, the run up to its ceiling, publication and the run row's
  append. The claim settle interval is configured per role, so without the upper bound below a
  configuration alone could break the margin. With two keys, as when an item probes both a role's
  condition and a seat's, and provisioning and publication taking a few minutes, the margin holds
  only while two append deadlines, two probe settle intervals and the claim settle interval stay
  well under 55 minutes. Task 4.3 measures the parts and states the largest claim settle interval
  the bound allows, once task 4.1 has set the probe row's append deadline; the probe settle interval
  follows from that deadline. Igor refuses a role whose claim settle interval exceeds that largest
  value, and names the value in the refusal (*A role whose claim settle interval would break the
  lapse margin is refused*). If the measured parts leave no claim settle interval that keeps the
  margin, a probe row cannot lapse at `SWEEP_AFTER_MS`, and the probe needs a lapse rule of its own
  before this change archives; task 4.4's entry for #242 already says so.

- **Whether an unended probe row of an earlier cooldown still holds the scope once a later
  occurrence has landed.** *A probe row ends with its run, its own void row or its lapse* says a
  probe row holds the scope for its key until it ends, which reads as key-wide: the earlier
  cooldown's open probe row would keep holding the scope. `ProbeClaim.tla` reads it per cooldown:
  `Due` and `Deciding` look only at the current cooldown's probe rows, and its properties are
  checked that way. The two differ only where an earlier cooldown's probe row is still open when the
  next occurrence lands, such as a probe row whose run row is still in flight when another probe
  item's meeting run row of the same cooldown lands first. Under the per-cooldown reading the new
  cooldown can be probed and judged before that run row lands; under the key-wide reading it cannot.
  The owner picks one; the requirement is then stated that way and the model made to match.
