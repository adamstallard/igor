## Open Questions

Of the two questions below, task 4.3 measures the lapse bound's margin. No task in this change
answers the midnight-gap question, and task 4.5 files it as an issue for later work.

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
  lapse margin is refused*).
- **Whether, and by what path, the midnight gap can give a second probe.** Igor A gives up on its
  probe row's append, and the store accepts the row late, at midnight, into the earlier day's
  partition, ahead of Igor B's row, already read as deciding. A voids its late row, and a void ends
  the row it names once both have landed. Two paths to a second taker remain open. In the first, a
  third Igor, C, rereads between A's late row landing and its void. C sees A's row as deciding and
  takes nothing itself, but whether any reread in that window lets a second Igor take an item is
  part of this question. In the second, A's void fails to append, and no rule in force retries it.
  If neither path can happen, no second probe follows, and *Exactly one Igor takes a due probe,
  decided by the log after it writes* could promise exactly one taker at midnight too.
