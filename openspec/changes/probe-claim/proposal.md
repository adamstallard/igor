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
  of the Igor's own to have landed. The probe row's append has a deadline fixed in code.
- From appending its probe row until the row ends, an Igor appends a keepalive row naming it every
  5 minutes, and a probe row lapses 20 minutes after the newest stamp in it or its keepalives, so a dead Igor's row stops
  holding the scope within 20 minutes however long a live probe item runs.
- The reread lists the log's day partitions in full, however many there are.
- A stop by a condition that clears by a probe item ends every run under way in its scope but
  that condition's probe item, unpublished: the run rereads the log once per keepalive interval
  and just before each write outside the log, and its item is taken again later as a new run.
  While the condition stops the scope, only probe items' run rows count toward it, save the
  exceptions the spec lists.

## Capabilities

### Modified Capabilities

- `stuck-conditions`: adds thirty-three requirements on who takes a due probe, how its probe items are
  judged, how the log's rows name the occurrence they belong to and what a stop does to the runs
  under way in its scope, and modifies *A condition is
  rebuilt from the execution log alone* and *A condition clears by not recurring, and a probe is
  what observes that*; each promised exactly one probe item. These two now allow two exceptions,
  each letting a second probe item be taken in one cooldown. The log is one file per UTC day, and a
  probe row stamped just before midnight but accepted late into the earlier day's file may let
  one through; no path to it is yet shown, but nothing in how the store orders rows can stop a
  row being filed late into the earlier day. And a probe row whose keepalives all fail for 20
  minutes lapses while its run goes on. The change permits a second item in both cases rather
  than forbid it, since a second item costs one worker run, and preventing either costs more: a
  conditional append at midnight, and, against a lapse, a dead Igor's row holding the scope for good. At midnight both items are judged together; a row that lapsed while its run
  went on ends for good, and its run settles nothing.
- `role-config`: makes the probe's append deadline, probe settle interval, keepalive interval
  and probe lapse bound, fixed in code, the exception to its rule that every interval is
  configurable.
- `work-claiming`: names its settle interval the claim settle interval, apart from the probe
  settle interval.

## Impact

- **Code:** `probeRunning` and `conditionOf` in `src/conditions.ts`, with the probe lapse bound
  and keepalive interval as new constants in that file beside the tree sweep's `SWEEP_AFTER_MS`, which keeps its value;
  the run path in `src/loop.ts` and `src/execute.ts`, which keeps the keepalive going and ends a
  run its scope's stop reaches, and the code path of every write a run makes outside the
  execution log, which rechecks the stop first; `probe` in `src/wiring.ts`
  and its callers in `src/serve.ts` and `src/cli.ts`; in `src/state.ts`,
  `appendRecord` for the probe row's append deadline, `readLog` for an uncached read of every
  partition from the reader's yesterday on, and `listPartitions` for a list of partitions taken
  through the Git trees API.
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
