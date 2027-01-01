## Why

An Igor stopped on a condition stays up, takes no new item, and looks like a healthy Igor with an
empty queue to anyone who does not read the execution log.

## What Changes

- No open condition makes `igor serve` exit. Each cycle's report names every open condition, a new
  command, `igor conditions`, lists them, and a seat's line in `igor budget` says what clears each
  condition on it. A start that fails a check on its setup exits with status 78. After that exit the shipped
  systemd unit stays down; after a crash it restarts. The shipped compose file restarts every exit,
  so under it a start that fails waits 30 seconds before it exits.
