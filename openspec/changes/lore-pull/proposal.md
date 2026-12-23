# Lore pull

Builds on: probe-claim (adamstallard/igor#228)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: seat-files (adamstallard/igor#171)
Builds on: stopped-scope-visible (adamstallard/igor#82)

## Why

A merged change to the lore repository reaches a running Igor only after a person pulls it on
the server and, for a file read only at start, restarts the Igor
([#176](https://github.com/adamstallard/igor/issues/176)).

## What Changes

- Each `igor serve` process fetches its lore repository on a timer. At each cycle start it applies
  the newest commit it has fetched, where that commit passes the checks a starting
  `igor serve` makes on its configuration. No person pulls or restarts.
