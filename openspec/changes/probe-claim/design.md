# Design

## Open Questions

Terms: a *condition* is a recurring fault that stops a scope, a role or a seat, from taking work. To
test it, an Igor bids for one item, the probe item, by appending a *probe row* to the execution log.
The probe row holds the scope until it ends. It ends by its *run row*, which the item's run
writes, by a *void row*, which an Igor appends to end it, or by a rarer end that *What ends a probe
row* lists. *Storage order* is the order of the log's rows, earlier day's file first. A row stamped
just before midnight can be accepted late into the earlier day's file, ahead of rows an Igor
has already read, and the log does not record when a row landed.

- **Can a row filed late change how a probe row ended?** One Igor may read the log before a late row
  lands, and another only after it. The rules now let the first Igor's reading depend on what it
  saw then, which the second Igor cannot find in the log:
  - *A run row or a void row ends a probe row, whichever is first* keeps a rarer end where a read
    showed that end before the run row or void row landed.
  - A late row can also mean the condition never opened at the row the probe row names. *A probe row
    whose occurrence row counts in no cooldown ends* then has the item's run row settle nothing if
    it lands after that is read. *A probe row a run or void row ended keeps that end* has the same
    run row open the condition if it landed before. Afterwards the log holds the same rows either
    way.

  1. The log alone decides. Where the log holds a run row or void row for the probe row, the first of
     them in storage order is its end, whatever an earlier read showed. Every Igor then reads the
     same end. The cost: an Igor may already have let another probe item start because of a rarer
     end that a run row then replaces, so two probe items' runs can both count.
  2. The Igor that first reads a rarer end writes it as a row, and the first end in storage order
     wins. This adds one kind of row, and a late row can still be filed ahead of it.

  *Recommended:* 1. *A condition is rebuilt from the execution log alone* already says that no
  state is kept apart from the log, so what an earlier read showed cannot decide, and 1 adds no row.
- **Does a clear hold if the old credential comes back?** A condition on a refused credential clears
  when the credential changes. An Igor finds this by comparing the current credential's hash with the
  one recorded in the log, and no row records the clear until a run carries the new hash. *A clear
  another way ends only its condition's probe rows* says that a probe row from before the clear stays
  ended for good. But if the old credential is restored before any run carries the new hash, an Igor
  that restarts finds no clear in the log, and reads the old probe row as still holding the scope.
  1. Allow that. The requirement would say that the probe row stays ended while the new credential is
     in place, and for good once a row carries its hash. If the old credential returns first, the
     probe row ends by its run row, a void row or a lapse, as any other does.
  2. The Igor that finds the new credential appends a row recording the clear. The clear then holds
     for every Igor, and each credential change costs one more write.

  *Recommended:* 1. With the old credential back, the fault it caused is likely back too, so holding
  the scope is right, and the hold lasts only until another Igor voids the row, about 20 minutes
  after its last keepalive.
