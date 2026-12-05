# Defer a closed pull request

Builds on: directed-interaction (adamstallard/igor#140)

## Why

A reviewer closing an Igor's pull request without merging is ordinary, yet the next cycle claims
the item again, runs the worker, and fails to publish, because the closed pull request's branch
still holds the name the new one needs. And today any comment lifts a deferral, the hold on an
item an Igor handed back, so on a public repository anyone can restart work the Igor set down.

## What Changes

- `work-triage` gains *A pull request closed without merging defers its item, and asks why* and
  *Only a writer answers a deferral*. Its *An item handed back is not re-worked until something
  answers* then accepts as an answer only a reply or an edit that *Only a writer answers a
  deferral* accepts.
