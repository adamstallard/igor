## Why

An Igor stopped on a condition stays up, takes no new item, and looks like a healthy Igor with an
empty queue to anyone who does not read the execution log.

## What Changes

- No open condition makes `igor serve` exit, which no requirement said before, and each stop is
  stated where its reader looks: by `igor serve` in its cycle report, and by the commands `igor
  budget` and `igor conditions`. A start that fails a check on its setup exits with status 78.
  The shipped systemd unit leaves that exit down and restarts a crash. The shipped compose file
  restarts every exit, and a start that fails waits longer each time before it exits.
