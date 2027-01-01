# Unreadable deferral record

## Why

`deferred.json` records the items an Igor handed back, so that the Igor leaves them alone until somebody
answers. Without the record, the Igor works each of those items once more and hands it back again. Where
the record is missing, nothing can avoid that cost, so the cycle goes on. Where the record exists and
cannot be read, failing the cycle avoids it: GitHub's errors are mostly brief, so a later cycle can read
the record. Going on would work the items again, and the next handoff would replace the record with one
new entry.

## What Changes

- A cycle fails when it cannot read the record of deferrals, and a handoff never writes over a record
  it cannot read. Only a missing record reads as empty.
