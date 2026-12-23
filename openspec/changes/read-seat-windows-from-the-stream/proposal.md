# Read seat windows from the stream

Builds on: probe-claim (adamstallard/igor#228)

## Why

Every worker run's output stream carries a reading of how full the windows (usage limits) of the
seat whose token it used are, and Igor discards it. A seat's reserve, the share of each window
held back for its owner, is enforced today as a bound on Igor's spend in dollars, which needs the
window's capacity in dollars. With the reading, the reserve can be a limit on the reading itself.

## What Changes

- Record each worker run's and each seat probe's `rate_limit_event` as a reading of its seat, and
  replace the dollar bound with a reserve line: a limit on the reading, which rises to 100% at the
  window's reset.
