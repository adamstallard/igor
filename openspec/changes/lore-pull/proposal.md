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

This change cites or changes requirements of `probe-claim`, `seat-files`, `one-process-per-role`,
`stopped-scope-visible` and `follow-the-two-gate-workflow`. Each other line
above names a change that one of those five builds on. spec-check, the tool that checks this
change, requires those listed too.


## Why

A merged change to the lore repository reaches a running Igor only after a person pulls it on
the server and, for a file read only at start, restarts the Igor
([#176](https://github.com/adamstallard/igor/issues/176)).

## What Changes

- Each `igor serve` process fetches its lore repository on a timer. At each cycle start it applies
  the newest commit it has fetched, where that commit passes the checks a starting
  `igor serve` makes on its configuration. No person pulls or restarts.
