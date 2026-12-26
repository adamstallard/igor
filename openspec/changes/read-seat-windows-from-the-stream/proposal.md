# Read seat windows from the stream

Builds on: probe-claim (adamstallard/igor#228)

## Why

A worker run spends from the seat whose token it uses. The run's output stream carries a reading
of how full that seat's windows (usage limits) are, and Igor discards the reading. A seat's
reserve is a share of what remains of each window, and Igors leave that share to the seat's owner.
Today it is enforced as a bound on Igor's spend in dollars, which needs the window's capacity in dollars. With the reading,
the reserve can be a limit on the reading itself.

## What Changes

- Record each worker run's and each seat probe's `rate_limit_event` as a reading of its seat, and
  replace the dollar bound with a reserve line: a limit on the reading, which rises to 100% at the
  window's reset.
