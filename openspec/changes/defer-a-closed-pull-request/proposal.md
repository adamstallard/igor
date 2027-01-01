# Defer a closed pull request

Builds on: item-comments (adamstallard/igor#290)

## Why

A reviewer closing an Igor's pull request without merging is ordinary, yet the next cycle claims
the item again, runs the worker, and fails to publish, because the closed pull request's branch
still holds the name the new one needs. And today any comment lifts a deferral, the hold on an
item an Igor handed back, so on a public repository anyone can restart work the Igor set down.

## What Changes

- In `work-triage`, an Igor defers an item whose pull request it opened was closed unmerged, and
  asks why. A reply or an edit from someone with write access sends any deferred item back through
  triage. While a verdict by which triage turned the item down stands, only a reply from someone
  with write access does so. Triage isn't shown what anyone without write access said after the
  Igor's handoff, or after its question about a close. A person who can add the Igor's label can
  hand the item over, which starts work without triage. A bot that adds the label can't restart a
  deferred item. Once a pull request of the Igor's for the item is merged, nothing from before the
  merge defers the item for that Igor's role.
- Also in `work-triage`, a run whose branch name is taken, whether by a closed pull request's branch
  or by one a failed run left, creates its branch with the lowest free number added to that name.
- In `work-claiming`, a hand-over made before the close does not restart the item.
- In `graceful-handoff`, where an Igor hands an item back and leaves it on hold, its message says how
  to restart it. After a run started by a person adding the Igor's label, that is to add the label
  again. After a run started with `igor run --claim` that published nothing, it is to run that command
  again. After any other run, it is a reply from someone with write access.
- In `surface-adapter`, a tracker adapter reads whether an account has write access to a repository,
  from the tracker's own permission record.
