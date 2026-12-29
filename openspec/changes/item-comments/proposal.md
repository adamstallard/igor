# Give an Igor its item's comments

## Why

An Igor that hands an item back asks for a reply, but neither triage nor the worker is shown any
comment. Any reply makes the item a candidate for work again. So a reply of "no" can restart the
work, and "yes, but keep the old API" restarts it without that condition.

## What Changes

- Triage and the worker get the comments on the item, marked as untrusted and cut to a limit, with
  the answers to the Igor marked. Where triage reads such an answer and turns the item down,
  the Igor leaves the item alone until somebody answers again.
