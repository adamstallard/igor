## Open Questions

- **Is 30 seconds between retries of a failed start long enough for GitHub's rate limits?** A start
  that fails because GitHub rate-limited it is retried 30 seconds later, under systemd and compose
  alike, for as long as the limit lasts. [GitHub's
  guidance](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api)
  is to wait as long as the answer's `retry-after` or `x-ratelimit-reset` header says, or at least
  one minute where it has neither, and says that an integration that goes on making requests may be
  banned. The choices:
  1. 30 seconds, as the requirements have it.
  2. 60 seconds, which meets the one-minute minimum and ignores the headers. It changes `RestartSec`
     in the unit, the wait in Igor's code, and the requirements and scenarios that name 30 seconds.
     Under systemd, a restart after a crash then takes 30 seconds longer too.
  3. The time GitHub gives, which the process would wait out before it exits. A rate-limited start would then
     wait under systemd too, where the requirements have no start wait.
