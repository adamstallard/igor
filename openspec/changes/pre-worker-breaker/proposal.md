# Three failed runs in a row hand the item back

## Why

A run that fails before its worker starts gives its item back and is tried again on the next cycle. A
failure that always recurs repeats for ever, with a claim and a post on the item each time.

## What Changes

- At the third failed run in a row on one item, the Igor hands the item back to people and stops
  retrying it. Three failed runs in a row before any worker starts, on whatever items, also pause the
  role.
