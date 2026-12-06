## Open Questions

Task 4.3 measures the lapse bound's margin, the first question below. The reviewer decides the
second.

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
- **Whether judging needs both of its guards.** Two rules keep a probe item from being taken
  after the cooldown is judged. *A cooldown's probe items are judged once no probe row can still
  land* holds the judgement a probe settle interval past the first meeting or clearing run row.
  *Exactly one Igor takes a due probe, decided by the log after it writes* has a bid's reread take
  no item where it shows such a run row. Under the second rule alone, a probe item can be taken
  only by a reread that came before that run row landed. A reread comes after its Igor's own probe
  row lands, so the item's probe row is already in the log, and judging once every probe row in the log has ended counts the item. In
  `ProbeClaimJudge.tla`, `JudgedTogether` holds with either rule turned off alone
  (`ProbeClaimJudgeNoWait.cfg`, `ProbeClaimJudgeNoTake.cfg`), and fails only with both off
  (`negative/NoWaitJudge.cfg`). The reviewer decides whether to cut one. Keeping both protects
  against a fault in either, and the change keeps both until the reviewer decides.
