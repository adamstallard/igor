# The worker runs as a separate user

Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)

## Why

A worker can read every credential the Igor holds, by writing a test and running it through an
allowed command such as `npm test`. Claude Code's path checks don't reach code that such a command
runs, and anyone who can file an issue can ask for it (#163).

## What Changes

- Under `igor serve`, the worker runs as a Unix user of its own that can read no credential of the
  Igor's, shares no directory with the Igor, and hands its changes back through a pipe. Each run starts with an empty home.
- Igor stops reading `claude -p /usage`; #163 assigns that removal to this change. It also stops tracking
  a limit on one model, which only that read reported.
