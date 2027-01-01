# Lore pull

Builds on: probe-claim (adamstallard/igor#228)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: rename-arrives-whole (adamstallard/igor#120)
Builds on: redact-state-branch (adamstallard/igor#217)
Builds on: worker-user (adamstallard/igor#175)
Builds on: pinned-skills (adamstallard/igor#174)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: seat-files (adamstallard/igor#171)
Builds on: one-process-per-role (adamstallard/igor#242)
Builds on: stopped-scope-visible (adamstallard/igor#82)
Builds on: visibility-guard (adamstallard/igor#220)
Builds on: provenance-names-its-source (adamstallard/igor#100)
Builds on: directed-interaction (adamstallard/igor#140)
Builds on: mention-work (adamstallard/igor#257)
Builds on: defer-a-closed-pull-request (adamstallard/igor#141)
Builds on: follow-the-two-gate-workflow (adamstallard/igor#150)


## Why

A merged change to the lore repository reaches a running Igor only after a person pulls it on
the server and, for a file read only at start, restarts the Igor
([#176](https://github.com/adamstallard/igor/issues/176)).

## What Changes

- Each `igor serve` process fetches its lore repository on a timer. At each cycle start it applies
  the newest commit it has fetched, where that commit passes the checks a starting
  `igor serve` makes on its configuration. No person pulls or restarts.
- `destination` in `igor.config.yaml` must be the root of the repository that holds
  `igor.config.yaml`. With any other path, the configuration fails to load.
- A running Igor whose role loses its last seat file keeps running and takes no work, because a removal
  applies as soon as it is fetched, even from a commit that fails the startup checks. Running on is
  safe: the Igor uses the last configuration that passed those checks, less the removed seats, and
  having fewer seats cannot make it spend wrongly.

## A rule this change deliberately does not add

This change adds no rule on whether an item waits for a person's answer after a removed seat ended a
step of its run. `work-triage`'s *An item handed back is not re-worked until something answers* already
lets an item be worked again without an answer where the handoff's cause was a fact about the Igor, as a
removed seat is. A run that loses its seat in a step after its worker can go on with another seat, and
may then fail for a reason of the item's, such as a text that a check refused. The item then rightly
waits for an answer.
