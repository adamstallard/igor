# Exactly one Igor takes a due probe

## Why

The in-force *A condition clears by not recurring, and a probe is what observes that* says that
after a cooldown "the affected scope SHALL take exactly one item". It does not hold with two
Igors in one scope, such as two roles on one seat. Both can read the log as
due before either one's probe row lands, and both then take an item. A bug-hunter run proved it
with a test that failed on `main`, and the run's reviewing agent could not refute the finding
([#226](https://github.com/adamstallard/igor/issues/226), candidate 4). Each time, a second item
is claimed and a worker spent against a fault that is probably still there.

## What Changes

- An Igor takes a due probe item only when a read of the log, made a probe settle interval after its
  own probe row landed, shows its row as the oldest unended probe row since the last occurrence. The
  probe settle interval is a wait fixed in code, long enough for any probe row that could land ahead
  of the Igor's own to have landed.

## Capabilities

### Modified Capabilities

- `stuck-conditions`: adds twenty-one requirements on who takes a due probe, how its probe items are
  judged and how the log's rows name the occurrence they belong to, and modifies *A condition is
  rebuilt from the execution log alone* and *A condition clears by not recurring, and a probe is
  what observes that*, which promised exactly one probe item. These two now allow one exception: the
  log is one file per UTC day, and a probe row stamped just before midnight but accepted late into
  the earlier day's file may let a second probe item be taken in the same cooldown. No path to a
  second item is yet shown; the change permits one rather than forbid it, since nothing in how the
  store orders rows can stop a row being filed late into the earlier day.
- `role-config`: makes the probe's append deadline and probe settle interval, fixed in code, the
  exception to its rule that every interval is configurable.
- `work-claiming`: names its settle interval the claim settle interval, apart from the probe
  settle interval.

## Impact

- **Code:** `probeRunning` and `conditionOf` in `src/conditions.ts`; `probe` in `src/wiring.ts`
  and its callers in `src/serve.ts` and `src/cli.ts`; `appendRecord` and `readLog` in
  `src/state.ts`, for the append deadline and a read of every partition from yesterday on that
  bypasses the cache.
- **Other changes:** this change cites only requirements already in force. It modifies four:
  `work-claiming`'s *A claim is verified after a settle interval*, which #242 also modifies;
  `role-config`'s *Timing values are configurable with stated defaults*, which #143 and #242
  also modify; and `stuck-conditions`' *A condition is rebuilt from the execution log alone* and
  *A condition clears by not recurring, and a probe is what observes that*, which #175 and #171
  also modify. #143, #242, #175 and #171 archive later, so their copies of those requirements must
  restate this change's text, #242's copy of *A claim is verified after a settle interval*
  included, though #242 rewords that requirement too, so the two are merged by hand (task 4.4).
  [#204](https://github.com/adamstallard/igor/issues/204), which states the whole archive
  order, lists this change next, just after #101 (already archived), so that this change is not
  queued behind changes it has nothing to do with.
