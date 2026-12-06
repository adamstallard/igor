## Open Questions

Task 4.3 measures the lapse bound's margin, the one question below.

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

## Decisions

- **A second probe at midnight is judged, not prevented.** *Exactly one Igor takes a due probe,
  decided by the log after it writes* allows a second taker where, at midnight, a row accepted
  late lands ahead of a row already read as deciding. Which path could give one is unproven: Igor
  A's row, which A gave up on, lands ahead of Igor B's, but A takes no item; a third Igor that
  rereads before A's void lands sees A's row deciding, not its own; and A's void may fail to
  append, leaving A's row to hold the scope until it lapses. The change does not need the answer.
  *A cooldown's probe items are judged once no probe row can still land* stops new bids once a run
  row of the cooldown has met the condition or counted as clearing, and holds the judgement a probe
  settle interval past that row. Every bid begun before it has then landed or been given up, so
  any second probe item is judged with the first, and a given-up row that lands later takes no
  item and reopens nothing. `ProbeClaimJudge.tla` checks this, written for any number of bids and
  checked for three: each bid's row may land anywhere in storage order, which allows more than one
  probe item. `JudgedTogether` holds there, and fails in `NoWaitJudge.cfg`, which judges without
  waiting.
