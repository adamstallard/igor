## Context

This change makes one Igor take a due probe: the Igor whose probe row the log, reread after that
row lands, shows deciding. The proposal and the `stuck-conditions` delta state what must be true;
the decision record, `openspec/specs/stuck-conditions/decisions.md`, holds why. This file holds
only what the design knowingly leaves unhandled.

## Known limits

- **A read of the log misses partitions past the 1,000th.** Two reads list the log's day
  partitions with `listPartitions` in `src/state.ts`: the reread an Igor makes a probe settle
  interval after its probe row lands, and the read a cooldown's probe items are judged from.
  `listPartitions` uses GitHub's contents API, which lists at most 1,000 entries in a directory,
  so a longer listing does not come back whole
  ([GitHub REST: get repository content](https://docs.github.com/en/rest/repos/contents#get-repository-content)).
  With one partition a day, the log passes 1,000 partitions about 2.7 years after its first row.
  From then on a read can miss the newest days while looking whole, and an Igor could take a probe
  item although another Igor's row decides who takes it. A change that keeps the read whole is
  due before then, and neither fix is chosen here. One adds a clause to *An Igor's reread after
  its probe row lands is fresh, in storage order*: a listing of 1,000 or more entries counts as
  unreadable, so the read fails outright, as lore-review refuses to propose from a listing of the
  store that came back cut short. The other pages the listing through the Git trees API, which
  keeps the reads working. Before this change archives, a GitHub issue is filed for this limit,
  as for any work that outlives a change.
