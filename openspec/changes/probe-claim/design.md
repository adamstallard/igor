## Open Questions

Of the four questions below, task 4.2 measures the contents API's reads and task 4.3 the lapse
bound's margin. The midnight-gap and key-order questions are argued, not measured, and task 4.5
files them as an issue.

- **Whether GitHub's contents API returns every write another client had landed.** The probe
  settle interval assumes it; task 4.2 measures it, and reports to Adam before task 2.1 ships
  where it does not hold.
- **Whether the probe's lapse bound, `SWEEP_AFTER_MS`, still exceeds a live row's longest life
  by 5 minutes.** *Every Igor in a scope judges a probe row's lapse alike, from the log* requires
  that margin, the clock skew it assumes between hosts. A probe row lapses once it is older than
  `SWEEP_AFTER_MS`, the worker's run ceiling plus an hour. The row's age counts from when it was
  written, but the run ceiling counts from the worker's start, so the extra hour must absorb
  everything between the two. The row of an Igor that goes on to run ends only with its run row,
  appended after the run is published. So `SWEEP_AFTER_MS` has to cover one probe settle
  interval for each condition's key the item probes, `work-claiming`'s claim settle interval,
  the tree's provisioning, the run up to its ceiling, publication and the run row's append. The
  claim settle interval is configured per role with no upper bound, so a configuration alone can
  break the margin. With two keys, and provisioning and publication taking a few minutes, the
  margin holds only while two probe settle intervals plus the claim settle interval stay well
  under 55 minutes. Task 4.3 measures the parts and states the largest claim settle interval the
  bound allows, once task 4.1 has set the probe row's append deadline, from which the probe
  settle interval follows. Igor refuses a role whose claim settle interval exceeds that largest
  value, and names the value in the refusal (*A role whose claim settle interval would break the
  lapse margin is refused*).
- **By what path the midnight gap can give a second probe.** The gap exists: a write the store
  accepts after its Igor gave up on it can land, at midnight, ahead of a row already read as
  deciding. That Igor voids the row, and a void ends the row it names once both have landed.
  Two paths remain open. In the first, another Igor's deciding read falls between the late row
  landing and its void. In the second, the void's append fails, and no rule in force retries it.
  If neither path can happen, no second probe follows, and *Exactly one Igor takes a due probe,
  decided by the log after it writes* could promise exactly one taker at midnight too.
- **Whether bidding for several keys in one order always lets some Igor win every key it bids
  for.** Igors bidding in one key order should behave as processes taking locks in one fixed
  order do, so that some Igor wins every key it bids for. The model has one condition, so a
  model with several would be needed to check it.
