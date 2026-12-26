# Exactly one Igor takes a due probe

## Why

When a recurring fault stops a scope, such as a role or a seat, the scope lets one work item
through after a cooldown to test whether the fault is gone: the probe. The requirement in force,
*A condition clears by not recurring, and a probe is what observes that*, says that after a
cooldown "the affected scope SHALL take exactly one item". Before taking that item, an Igor
appends a probe row to the execution log, which every Igor reads. Two Igors working in one scope
can each read in the log that a probe is due before the other's probe row is there, and each
then takes an item for the probe.

## What Changes

- An Igor takes the item for a due probe only where its probe row decides: it appends the row,
  waits a fixed time long enough for any probe row appended ahead of its own to show, reads the
  log again, and takes the item only if its row is the oldest probe row of the cooldown that
  nothing has ended. An Igor whose row does not decide takes no item.
