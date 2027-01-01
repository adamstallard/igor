# A provenance item names its source

## Why

`igor propose` keeps lore drawn from private places out of a public lore repository. It learns where
an entry came from by parsing each link, and it lets through every entry whose link it cannot parse.

## What Changes

- A provenance item with a link also records its `source`, and `igor propose` checks that `source`,
  refusing an entry for a public lore repository unless every source it cites is known to be public.
