Builds on: seat-files (adamstallard/igor#171)

## Why

An Igor stopped on a condition stays up, takes no new item, and looks like a healthy Igor with an
empty queue to anyone who does not read the execution log.

## What Changes

- No open condition makes `igor serve` exit. Each cycle's report names the open conditions on that
  Igor's role, App credential and seats, and on any broken seat file that could turn out, once
  fixed, to serve its role. A new command, `igor conditions`, lists every open condition. It takes
  no role, and reads Igor's logs on GitHub with the `gh` login of the person who runs it. A seat's
  line in `igor budget` names each condition on it and says what clears it. A start that finds a
  fault in its setup exits with status 78, and one that an outage or a refused App credential ended
  exits with status 1. The shipped systemd unit stays down after a 78, and restarts after a 1 or a
  crash. The shipped compose file restarts every exit, so under it a start that fails waits 60
  seconds before it exits, to keep the restarts slow.
