## Open Questions

- **Should a start that GitHub rate-limited be retried more slowly than every 30 seconds?** Such a
  start is retried 30 seconds later, under systemd and compose alike, for as long as the limit
  lasts. [GitHub's
  guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api)
  is to wait as long as `retry-after` says, or until `x-ratelimit-reset` where
  `x-ratelimit-remaining` is 0, and otherwise at least one minute, and longer each time if the
  request goes on failing. It says that an integration that goes on making requests while it is
  rate-limited may be banned.
  The choices:
  1. 30 seconds, as the requirements have it.
  2. 60 seconds, recommended. It meets the one-minute minimum, though not a longer wait that the
     headers or a request that goes on failing call for. It changes `RestartSec` in the unit, the wait in
     Igor's code, and the requirements and scenarios that name 30 seconds. Under systemd, a restart
     after a crash then takes 30 seconds longer too.
  3. The time GitHub gives, which the process would wait out before it exits, under systemd too.
- **How should a failed start wait under compose?** Docker adds a delay of its own before it restarts
  a container. The delay starts at 0.1 seconds, doubles at each restart up to one minute, and goes
  back to 0.1 seconds after any run of 10 seconds or more. The choices:
  1. Wait 30 seconds each time, as the requirements have it. Every run then passes 10 seconds, so
     Docker's delay stays at 0.1 seconds and a start is retried about every 30 seconds.
  2. Wait 30 seconds at the first failed start in a row, doubling to 30 minutes. It retries least
     often, needs a count kept across restarts, and can keep Igor down for up to 30 minutes after a
     fault is over.
  3. Add no wait, recommended: it needs no code, and a fault that lasts is retried half as often as
     under choice 1. Docker's delay alone then slows a start that fails fast: about ten retries in
     the first two minutes, then one a minute. Its costs: under compose those first retries come
     sooner than the minute GitHub asks for, whatever the first question's answer, and a
     start that takes 10 seconds or more to fail is retried at once. *Under the shipped compose file, a failed start
     waits before it exits* loses its wait, *A stop signal ends a failed start's wait* goes, and
     #208's *A start whose read fails locally waits as a failed start* goes with them.
