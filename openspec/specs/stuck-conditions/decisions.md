# stuck-conditions: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: an Igor files an issue in the lore repository for each stop.**
  Facing: a stopped Igor that nobody notices, since nothing sends the stop to a person.
  Lost because: no Igor authors tracker items, so filing these issues would add that ability, teach `universalSkip` (the check that makes an Igor skip an item it must never work) about items an Igor wrote and grant `issues: write` in `templates/reconcile-on-merge.yml`, all three for this purpose alone, and it would put an operations alert in the tracker where reviewers choose their work, https://github.com/adamstallard/igor/pull/77
  Instead: nothing sends a stop to a person; the stop is stated where a person checking on an Igor already reads, in the cycle report, `igor budget` and `igor conditions`.
  Paths: src/serve.ts, src/handoff.ts
- **Rejected: a requirement that the systemd unit and the compose file this repository ships escalate a process that keeps refusing to start.**
  Facing: a process that refuses to start and that nobody notices.
  Lost because: a refusal is visible without escalation, since with the shipped unit's `Restart=on-failure` and `RestartPreventExitStatus=78` the unit of a process that refused to start shows `failed`, as task 1.6 of `stopped-scope-visible` measured, and `systemctl status` or any monitor watching for failed units reports that state with nothing Igor-specific to configure, https://github.com/adamstallard/igor/commit/624cde4ec1bc07be095a2748844ad39012ee60ad
  Instead: *The shipped systemd unit restarts a crash and leaves a refusal down*. Compose cannot leave a container down on one exit status, so there each attempt's reason is in `docker compose logs` for whoever checks.
  Paths: deploy/igor.service, deploy/docker-compose.yml

## Rationale
- **Rationale: An open condition never ends a running service.**
  Exiting on an open condition would gain nothing. A restarted process rebuilds every condition from the execution log on the state branch, so it starts with the same conditions open as the process that exited. If each process exited on them, none would live through a condition's cooldown, the wait before the condition's probe, so no probe would run and the condition would never clear. Nor would the restart loop alert anyone: a unit restarted 30 seconds after each exit never reaches systemd's start-rate limit, so the unit never shows failed and no alert on a failed unit fires.
  Evidence: conditions are rebuilt from `executions.ndjson`, with a probe after a cooldown, in `src/conditions.ts` on `main`, https://github.com/adamstallard/igor/blob/b4f8ac0/src/conditions.ts
  Evidence: systemd 252's default start-rate limit did not trip even at a 2-second restart delay, measured in a `debian:bookworm` container on 2026-10-18; task 1.6 of `stopped-scope-visible` records the measurement, in https://github.com/adamstallard/igor/commit/624cde4ec1bc07be095a2748844ad39012ee60ad
- **Rationale: A fix the process does not reread takes effect at a start.**
  A process reads its environment once, as it starts, so a fix there can reach it only through a start, and nothing in Igor updates the server's lore checkout, so a fix in the lore repository waits for a person to update it. Under compose, recreating the container is the documented way a fix in the service's `.env` reaches the process: `docker compose restart` does not apply a changed environment variable, and `docker compose up -d` recreates a container whose configuration changed, which the environment a service loads from `.env` is part of. Whether a restart by compose's restart policy also applies the fix is not established.
  Evidence: Docker documents that after `docker compose restart` changes to environment variables are not updated, https://docs.docker.com/reference/cli/docker/compose/restart/
  Evidence: Docker documents that `docker compose up` picks up a changed configuration by stopping and recreating the containers, https://docs.docker.com/reference/cli/docker/compose/up/
- **Rationale: A process that refuses to start exits with status 78.**
  78 is `EX_CONFIG` in `sysexits.h`, a configuration error, and a process refuses to start only on a setup that fails a check. No other exit collides with it: none of the exit codes Node.js documents for itself is 78, and a signal gives 128 plus its number, so a supervisor can tell a refusal from a crash by status alone.
  Evidence: `sysexits.h` defines 78 as `EX_CONFIG`, https://man.freebsd.org/cgi/man.cgi?query=sysexits
  Evidence: Node.js documents its exit codes, https://nodejs.org/api/process.html#exit-codes
- **Rationale: A start failed by an outage or a refused credential exits 1.**
  An outage ends by itself, and a person can replace a refused App key where it sits, and neither restarts the process. A process that exits 1 is started again by its supervisor, so a later start passes once the outage is over, or once a person has replaced the App's key file where it sits; after an exit 78 a person would also have to start the unit. An exit 78 would also turn a crash into a lasting outage. A running process stays up while the condition on its App credential is open. If it crashes and its supervisor restarts it, the start check finds the credential still refused, and an exit 78 there would leave down a unit that was serving before the crash.
  Evidence: with `Restart=on-failure` and `RestartPreventExitStatus=78`, the shipped unit's settings, a stand-in program's exit 78 left the unit `failed` and not restarted, and its exit 1 was restarted, measured on systemd 252 on 2026-10-18; task 1.6 of `stopped-scope-visible` records the measurement, in https://github.com/adamstallard/igor/commit/624cde4ec1bc07be095a2748844ad39012ee60ad
- **Rationale: The shipped systemd unit restarts a crash and leaves a refusal down.**
  With `Restart=on-failure` and `RestartPreventExitStatus=78`, a refusal stays down and failed with Igor's reason in the journal, a clean exit stays down and inactive, and an exit 1 is restarted; under `Restart=always` every one of them comes back, a clean exit included. `RestartSec=30s` retries an exit 1, such as the exit of a start at which GitHub refused the App's credential, every 30 seconds. At that pace the unit stays under systemd's start-rate limit, by default five starts in ten seconds; a unit that reached the limit would stop being restarted and show failed.
  Evidence: systemd documents the default start-rate limit, `DefaultStartLimitIntervalSec=10s` and `DefaultStartLimitBurst=5`, https://www.freedesktop.org/software/systemd/man/latest/systemd-system.conf.html
  Evidence: measured on systemd 252 in a `debian:bookworm` container on 2026-10-18, with a stand-in that exits with a chosen status and `RestartSec=2` in place of 30: under `Restart=always` exits 0, 1 and 78 were all restarted; under `Restart=on-failure` with `RestartPreventExitStatus=78`, exit 0 left the unit inactive, exit 1 was restarted, and exit 78 left it `failed` with `status=78/CONFIG` and the line the stand-in logged in the journal; task 1.6 of `stopped-scope-visible` records the measurement, in https://github.com/adamstallard/igor/commit/624cde4ec1bc07be095a2748844ad39012ee60ad
- **Rationale: Under the shipped compose file, a failed start waits before it exits.**
  Compose has no setting that leaves a container down on one chosen exit status, and `restart: on-failure:3` is no substitute: its count never resets while the container exists, so a container that had run for weeks stays down after its fourth crash. So the shipped compose file keeps `restart: unless-stopped` and Igor slows the loop itself, for a start check's exit 1 as well as a refusal: Docker's own delay before a restart starts at 100 milliseconds and doubles to at most one minute, so without Igor's wait the first restarts of a start failing on a refused App credential or a GitHub outage would come within seconds of each other, each one calling GitHub again and adding its lines to the log. Docker documents that `unless-stopped` also brings a container that was running back when the daemon restarts, so no setup is needed after a reboot. Docker documents that a restart policy takes effect only once a container has run for 10 seconds, which could be read as leaving a quick refusal down, with no wait needed. Measured under `on-failure:3`, a refusal that exited at once was restarted all the same.
  Evidence: Docker documents a delay before each restart that starts at 100 milliseconds and doubles, up to one minute, https://docs.docker.com/reference/cli/docker/container/run/
  Evidence: Docker's restart policies are `no`, `on-failure[:max-retries]`, `always` and `unless-stopped`, none of which names an exit status to skip, https://docs.docker.com/engine/containers/start-containers-automatically/
  Evidence: on Docker Engine 29.6.2 with Compose 5.3.1, `on-failure:3` left a container down after a fourth crash, runs of 12 and 150 seconds did not reset its count, under `on-failure:3` a refusal that exited at once was retried three times with every attempt in `docker compose logs`, and a container running under `on-failure:3` inside `docker:29-dind` came back, without spending a retry, after `docker restart` restarted the container that runs the daemon, measured on 2026-10-18; task 1.8 of `stopped-scope-visible` records the measurement, in https://github.com/adamstallard/igor/commit/624cde4ec1bc07be095a2748844ad39012ee60ad
- **Rationale: A failed start's wait doubles, up to 30 minutes.**
  The first wait is the 30 seconds the shipped systemd unit leaves between restarts. Doubling it keeps a setup nobody is fixing from filling the log, and the 30-minute cap bounds how long a setup that has been fixed waits for its next start. Igor sets the length of the wait from a count of failed starts in a row, kept in a file in the container's own filesystem. That file is on no volume, the trees volume the shipped compose file mounts at `/tmp` included. An operator recreates a container to apply a fix, and the new container should wait as after a first failed start, but a count on a volume would outlive the container. Any other container that mounts the volume would also share the count.
  Evidence: `deploy/docker-compose.yml` on `main` mounts the volume `igor-trees` at `/tmp`, https://github.com/adamstallard/igor/blob/b4f8ac0/deploy/docker-compose.yml#L16
- **Rationale: A seat's refused credential is a condition on that seat.**
  Nothing on the machine separates a revoked credential from a working one, so the record of runs
  the provider refused is the only account of a refused credential. A seat is a model-provider
  subscription that model calls are charged to, and it can go on reporting its usage normally
  while its credential is refused, so a usage report that succeeds does not clear the condition.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A credential refusal is the provider's verdict on a run that did not finish.**
  A run that exited non-zero did not finish. A run that exited zero may have published a pull
  request, so it counts as unfinished only where its envelope, the JSON result the worker prints
  as it exits, says it errored. A looser test, which also counts a zero exit whose envelope says
  nothing either way, suits deciding whether to save a run's envelope as a possible refusal,
  where a wrong call only saves one envelope too many. When the decision is whether to stop a seat, a wrong call takes a
  working seat out of use, and does so again each time a finished run repeats an old
  authentication error in its output.
  Evidence: a run that finished while repeating a stale 401 stopped a working seat, and the loose guard copied from the usage-limit check was wrong for this decision, bug-hunter findings 3 and 5 on adamstallard/igor#65
- **Rationale: Reporting tells a refused credential from an unreadable one, and clears nothing.**
  The two are fixed by different people in different places: a token this machine could not read
  is fixed on the machine, by whoever runs the Igor; a token the provider read and refused is
  fixed with the provider, by whoever owns the seat. A report that merges them sends somebody to
  check a path or a variable that is correct. Reading the report clears nothing, and nor does
  any command: the condition clears only as *A condition clears by not recurring, and a probe is
  what observes that* says. A command that cleared it on request would clear it for an operator
  who believes they fixed the credential and has not, and the seat would go straight back to
  failing items.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when its usage reading failed, bug-hunter finding 1 on adamstallard/igor#65
