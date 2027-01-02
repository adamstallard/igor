# stuck-conditions: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: under *The listing shows each condition as its kind defines it* and *The listing shows a probe's time as when its cooldown passes*, keep a scenario for each way a condition clears: a read, a probe item, a check at each cycle and a seat probe. A reviewer checking this spec against the others will find that such a scenario restates what clears its condition, cites an open change, repeats that change's rule, or copies it wrongly. Correct a wrong copy, and keep the scenario.**
  Because: the same code can describe one way of clearing correctly and another wrongly, so a scenario on one kind does not catch a fault on another.
  Evidence: `describeCondition` on #171's branch, given an open `seat:<id>:decrypt`, does not say that a read clears it, and given a `role:<name>:commands` whose cooldown has passed, no longer gives the time at which it passed, run on 2027-01-01, measurement (h) in https://github.com/adamstallard/igor/pull/82#issuecomment-8277879738
  Holds while: no consistency read finds a new kind of finding in it, meaning a finding about these scenarios that is none of the four above. Such a finding calls for judging again whether they are worth their cost.
  Paths: openspec/specs/stuck-conditions/spec.md

## Rejected
- **Rejected: an Igor files an issue in the lore repository for each stop.**
  Facing: a stopped Igor that nobody notices, since nothing sends the stop to a person.
  Lost because: filing these issues would need two things that nothing else needs: an Igor that creates an item nobody asked for, since the items an Igor creates now are work a person asked for in chat, https://github.com/adamstallard/igor/blob/841e0e0b/openspec/specs/work-claiming/spec.md#L615-L626; and a new case in `universalSkip`, the check that makes an Igor skip an item it must never work, to keep Igors from claiming these issues as work, https://github.com/adamstallard/igor/pull/77
  Instead: nothing sends a stop to a person; the stop is stated where a person checking on an Igor already reads, in the cycle report, `igor budget` and `igor conditions`.
  Paths: src/serve.ts, src/handoff.ts
- **Rejected: a requirement that the systemd unit and the compose file this repository ships escalate a process that keeps refusing to start.**
  Facing: a process that refuses to start and that nobody notices.
  Lost because: a refusal is visible without escalation, since with the shipped unit's `Restart=on-failure` and `RestartPreventExitStatus=78` the unit of a process that refused to start shows `failed`, and `systemctl status` or any monitor watching for failed units reports that state with nothing Igor-specific to configure, measurement (i) in https://github.com/adamstallard/igor/pull/82#issuecomment-8278806513
  Instead: *The shipped systemd unit restarts a crash and leaves a refusal down*. Compose cannot leave a container down on one exit status, so there each attempt's reason is in `docker compose logs` for whoever checks.
  Paths: deploy/igor.service, deploy/docker-compose.yml
- **Rejected: a conditional probe-row append, refused if the state branch moved since the read that decided.**
  Facing: a probe-row write stamped just before midnight, which the store accepts into the earlier day's partition after its Igor gave up on it, is filed ahead of a row already read as deciding, and may give a second probe by a path not yet established.
  Lost because: every write to the state branch by any role moves its one ref, and two concurrent writes to different paths conflict on that ref, so on a busy fleet a probe append would be refused for unrelated writes and each retry would need a new reread, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139).
  Instead: the first unended probe row in storage order decides on a reread after the probe settle interval, and the change tolerates the second probe that a row filed late at midnight might cause, at the cost of one extra worker run; revisit this if the log ever shows a double probe, two probe rows of one cooldown that each led to a run although neither had lapsed.
  Paths: src/conditions.ts, src/wiring.ts, src/state.ts

## Rationale
- **Rationale: An open condition never ends a running service.**
  Exiting on an open condition would gain nothing. A restarted process rebuilds every condition from the execution log on the state branch, so it starts with the same conditions open as the process that exited. Each such process would exit again at once, even after the condition's cooldown, the wait before its probe, so no probe would run and the condition would never clear. Nor would the restart loop alert anyone: a unit restarted 60 seconds after each exit never reaches systemd's start-rate limit, so the unit never shows failed and no alert on a failed unit fires.
  Evidence: conditions are rebuilt from `executions.ndjson`, with a probe after a cooldown, in `src/conditions.ts` on `main`, https://github.com/adamstallard/igor/blob/b4f8ac0/src/conditions.ts
  Evidence: on systemd 257 in a `debian:13` container, a unit whose program exited 1 at once was restarted every 60 seconds and never showed failed, measured on 2027-01-01; measurement (i) in https://github.com/adamstallard/igor/pull/82#issuecomment-8278806513
- **Rationale: A fix the process does not reread takes effect at a start.**
  A process reads its environment once, as it starts, so a fix there can reach it only through a start. Under compose, recreating the container is the documented way a fix in the service's `.env` reaches the process: `docker compose restart` does not apply a changed environment variable, and `docker compose up -d` recreates a container whose configuration changed, and the environment a service loads from `.env` is part of that configuration. A restart by compose's restart policy does not apply the fix either: it starts the same container again, with the environment that container was created with.
  Evidence: Docker documents that after `docker compose restart` changes to environment variables are not updated, https://docs.docker.com/reference/cli/docker/compose/restart/
  Evidence: Docker documents that `docker compose up` picks up a changed configuration by stopping and recreating the containers, https://docs.docker.com/reference/cli/docker/compose/up/
  Evidence: on Docker Engine 29.10.2 with Compose 5.8.1, in Docker Desktop's Linux VM on macOS and not on a Linux host, under a copy of the shipped compose file that runs a stand-in image in place of Igor, `.env`, a second `env_file` and two `environment:` values were changed while a container ran. The container kept its old environment through a restart by `unless-stopped`, through `docker compose restart`, and through `docker compose stop` then `start`. `docker compose up -d` recreated it with the new values, and did so when `.env` alone had changed, measured on 2026-12-23; measurement (c) in https://github.com/adamstallard/igor/pull/82#issuecomment-8277879738
- **Rationale: A process that refuses to start exits with status 78.**
  78 is `EX_CONFIG` in `sysexits.h`, a configuration error, and a process refuses to start only on a setup that fails a check. No other exit collides with it: none of the exit codes Node.js documents for itself is 78, and a signal gives 128 plus its number, so a supervisor can tell a refusal from a crash by status alone.
  Evidence: `sysexits.h` defines 78 as `EX_CONFIG`, https://man.freebsd.org/cgi/man.cgi?query=sysexits
  Evidence: Node.js documents its exit codes, https://nodejs.org/api/process.html#exit-codes
- **Rationale: A start failed by an outage or a refused credential exits 1.**
  An outage ends by itself, and a person can replace a refused App key where it sits, and neither restarts the process. A process that exits 1 is started again by its supervisor, so a later start passes once the outage is over, or once a person has replaced the App's key file where it sits; after an exit 78 a person would also have to start the unit. An exit 78 would also turn a crash into a lasting outage. A running process stays up while the condition on its App credential is open. If it crashes and its supervisor restarts it, the start check finds the credential still refused, and an exit 78 there would leave down a unit that was serving before the crash.
  Evidence: under the unit's settings, a stand-in program's exit 78 left the unit `failed` and not restarted, and its exit 1 was restarted, measured on systemd 257 on 2027-01-01; measurement (i) in https://github.com/adamstallard/igor/pull/82#issuecomment-8278806513
- **Rationale: The shipped systemd unit restarts a crash and leaves a refusal down.**
  With `Restart=on-failure` and `RestartPreventExitStatus=78`, a refusal stays down and failed with Igor's reason in the journal, a clean exit stays down and inactive, and an exit 1 is restarted; under `Restart=always` every one of them comes back, a clean exit included. `RestartSec=60s` retries an exit 1, such as the exit of a start at which GitHub refused the App's credential, every 60 seconds. At that pace the unit stays under systemd's start-rate limit, by default five starts in ten seconds; a unit that reached the limit would stop being restarted and show failed.
  A start that GitHub rate-limited exits 1 too, and GitHub asks such a client to wait at least one minute before it retries, so a shorter pace would break that rule. Where GitHub asks for longer, in a header or because a secondary limit goes on, 60 seconds is still too short, and the restarts go on through the limit. `RestartSec` is one fixed delay, so to wait longer Igor would itself have to wait before it exits, as it does under compose. That is not worth building: a start that fails ends before its first cycle, so each retry sends only the start checks' requests.
  Evidence: GitHub's guidance is to wait as long as `retry-after` says, or until `x-ratelimit-reset` where `x-ratelimit-remaining` is 0, and otherwise at least one minute, growing exponentially while a secondary limit goes on, and it says that an integration that goes on making requests while it is rate-limited may be banned, read on 2027-01-01, https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api
  Evidence: systemd documents the default start-rate limit, `DefaultStartLimitIntervalSec=10s` and `DefaultStartLimitBurst=5`, https://www.freedesktop.org/software/systemd/man/latest/systemd-system.conf.html
  Evidence: systemd documents that `Restart=always` restarts a service however it exits, and `Restart=on-failure` only after an unclean exit, https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html
  Evidence: measured on systemd 257 in a `debian:13` container on 2027-01-01, with the unit's three settings, `RestartSec=60s` included: exit 0 left the unit inactive, exit 1 was restarted every 60 seconds, and exit 78 left it `failed`; measurement (i) in https://github.com/adamstallard/igor/pull/82#issuecomment-8278806513
- **Rationale: Under the shipped compose file, a failed start waits before it exits.**
  Compose has no setting that leaves a container down on one chosen exit status, and `restart: on-failure:3` is no substitute: its count never resets while the container exists, so a container that had run for weeks stays down after its fourth crash. So the shipped compose file keeps `restart: unless-stopped` and Igor slows the loop itself, for a start check's exit 1 as well as a refusal.
  Docker's own delay does not slow every failing start. It starts at 0.1 seconds and doubles to at most one minute, but it goes back to 0.1 seconds after any run of 10 seconds or more, so a start check that takes that long to fail would be retried at once, for as long as the fault lasts. A start that waits 60 seconds always runs past those 10 seconds, so its restarts come about 60 seconds apart, the pace `RestartSec=60s` sets under systemd and the least that GitHub asks of a rate-limited client.
  The alternative, a wait that doubles with each failed start in a row from 60 seconds to at most 30 minutes, would need a count kept across restarts and would delay recovery. Its starts would come 1, 3, 7, 15, 31 and 61 minutes after the first, so an outage of 32 minutes would keep Igor down for 61. The doubling would save little. With the fixed wait, a day of retries 60 seconds apart is 1,440 starts, which add about a quarter of a megabyte to Docker's log. The one start check that calls a model, #174's check that the pinned skills load, costs $0.0005 to $0.0015 a call, so a setup that fails it all day spends $0.72 to $2.16. Of the two work items whose cost is recorded, one cost $1.19 and the other $11.18, so a whole day of failed checks costs about as much as one work item.
  Evidence: Docker's restart policies are `no`, `on-failure[:max-retries]`, `always` and `unless-stopped`, none of which names an exit status to skip, https://docs.docker.com/engine/containers/start-containers-automatically/
  Evidence: the two work items whose cost is recorded cost $1.19 and $11.18, https://github.com/adamstallard/igor/blob/841e0e0b/src/conditions.ts#L40-L41
  Evidence: on Docker Engine 29.10.2, `on-failure:3` left a container down after its fourth failed start, whether it exited at once or ran 12 or 150 seconds first, measured on 2027-01-01, measurement (g) in https://github.com/adamstallard/igor/pull/82#issuecomment-8277879738
  Evidence: on Docker Engine 29.10.2 with Compose 5.8.1, in Docker Desktop's Linux VM on macOS and not on a Linux host, under a copy of the shipped compose file that runs a stand-in image in place of Igor, `unless-stopped` restarted exits 0, 1 and 78 alike; the delay before the restart of a container that exited at once was 0.1 seconds at the first restart, doubled to 51.2 seconds at the tenth and was 60 seconds from the eleventh on; a container that exited after running 5 seconds got the same delays, and one that exited after running 12 seconds was restarted within 0.11 seconds at 34 of 35 restarts; measured on 2026-12-23, measurements (a) and (b) in https://github.com/adamstallard/igor/pull/82#issuecomment-8277879738
  Evidence: Docker's restart manager sets the delay back to 100 milliseconds when the container ran for 10 seconds or more, whatever its exit status and policy, and otherwise doubles it up to one minute, https://github.com/moby/moby/blob/master/daemon/internal/restartmanager/restartmanager.go
  Evidence: on Docker Engine 29.10.2 in Docker Desktop's Linux VM on macOS, under `unless-stopped`, 2,880 copies of the 117-byte line `igor serve` prints for an unknown configuration key took 546,737 bytes in a `json-file` log, about 190 bytes for the one line that a failed start logs, so 1,440 starts take about 273,000, measured on 2026-12-24, measurement (e) in https://github.com/adamstallard/igor/pull/82#issuecomment-8277879738
  Evidence: on the same engine, a container that exited 78 after running 60 seconds was restarted 0.082 to 0.121 seconds later at each of 4 restarts, measured on 2027-01-01, measurement (j) in https://github.com/adamstallard/igor/pull/82#issuecomment-8278806513
  Evidence: GitHub reports that about 43% of its API requests failed between 18:46 and 20:09 UTC on 2026-03-03, 83 minutes; a wait doubling from 60 seconds to 30 minutes, first started as that outage began, would start Igor at 61 minutes and next at 91, https://blog.github.com/news-insights/company-news/github-availability-report-march-2026/
  Evidence: the call of #174's start check costs about $0.0005 to $0.0015 on haiku, as #174's decision record says, https://github.com/adamstallard/igor/blob/bf838b78bd18a68a7adeeb9a3097364ce9070df3/openspec/specs/pinned-skills/decisions.md#L74
- **Rationale: A seat's refused credential is a condition on that seat.**
  Neither `claude -p '/usage'` nor `claude auth status` separates a revoked credential from a working
  one, so Igor goes by the runs and seat probes whose credential the provider refused, and nothing
  those two commands report overrules them.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A seat probe counts toward its seat's credential condition, and clears it when it gets an event.**
  A seat probe that gets a `rate_limit_event` shows that the provider accepted the seat's token,
  so it is the provider's verdict on the credential and clears the condition with no item let
  through to confirm it. A probe refused for authentication is the same verdict the other way, so
  it counts as a refused run does, but only while the condition does not yet stop the seat. Once it does,
  only a probe item's run is judged, under *In a stopped scope, only probe runs settle its
  condition*. Before the condition opens, a probe that gets an event sets the count back to zero. If it did not, refusals far
  apart, with successful probes between them, could stop a seat whose token works.
  Evidence: a probe on only a seat's `setup-token` got a `rate_limit_event` while its `init` line reported `apiKeySource` as `none`, so the event is the one sign that the token answered, measured on Claude Code 2.1.303 on 2026-10-18, [the measurement](https://github.com/adamstallard/igor/blob/6ce1c6e1a5bbe7434bcb7dcf4d84999471c34aa7/openspec/changes/read-seat-windows-from-the-stream/design.md)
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
  check a path or a variable that is correct. Reading the report clears nothing, and no command
  clears the condition. A command that cleared it on request would clear it for an operator who
  believes they fixed the credential and has not, and the seat would go straight back to failing
  items.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when its usage reading failed, bug-hunter finding 1 on adamstallard/igor#65
- **Rationale: Exactly one Igor takes a due probe, decided by the log after it writes.**
  An Igor that takes the item on the read that found the probe due races every other Igor that
  read the log before either probe row landed, and both take an item. A reread made as soon as the
  Igor's own row lands can miss a row still in flight that lands ahead of it at midnight, so the
  reread waits the probe settle interval. A rule that let the newest unended row decide would
  fail: a stale reread, missing rows that landed after the Igor's own, shows that Igor its own row
  as the newest, while another Igor, reading the whole log, sees its own later row as the newest,
  and both take an item. An Igor whose append failed takes no item, because its row may never have
  landed, and another Igor's row may have decided meanwhile.
  Evidence: two Igors racing for one probe both took an item, in a test that failed on `main` and that the reviewing agent could not refute, candidate 4 of [adamstallard/igor#226](https://github.com/adamstallard/igor/issues/226)
  Evidence: TLC finds a violation of `ExactlyOneProbe` in the change's model with each of these rules turned off, in the configurations `NoReread.cfg`, `NoSettle.cfg`, `NoOldestDecides.cfg` and `NoFailedTakesNone.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
  Evidence: `ProbeClaim.tla` takes a probe row's cooldown from the occurrence row the probe row names, where each run row carries an identifier of its own, and its configurations with `MaxRounds` above 0 let a probe meet the condition again. So `ExactlyOneProbe`, `HeldOnlyByItsProbe` and `DueProbed` are checked in cooldowns after the first as well. With every rule on, that model never lands a probe row of an earlier cooldown after a later occurrence in storage order, and never has two meeting run rows of one cooldown; `ProbeClaimMember.tla` checks membership where such a probe row does land. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both models
- **Rationale: An Igor that bid for a probe and takes no item voids its row.**
  A row nobody works would hold the scope until it lapses. One such row is the loser's: the
  winner's run row names the winner's probe row and ends only that one, so after a run that
  neither meets nor clears the condition, the loser's row holds the scope and no next probe comes
  until that row lapses. Another is a row whose append its Igor was told failed, but which landed.
  A void names its row by identifier, not by item, because two Igors that cover the same work pick
  the same item, and a void by item from the loser would end the winner's probe and let another
  Igor probe beside it.
  Evidence: TLC finds a violation in the change's model with each of these rules turned off: of `HeldOnlyByItsProbe` in `NoVoidLoser.cfg` and `NoVoidFailed.cfg`, of `DueProbed` in `NoVoidLoserLiveness.cfg`, and of `ExactlyOneProbe` in `NoVoidById.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
- **Rationale: An Igor that took a probe item and ends with no run row voids its row.**
  A probe row ends with a run row naming it. An Igor can take a probe item and stop with no run row: the comment announcing its claim fails to post, its worker cannot start, or another condition stops the item's scope before the worker runs. The Igor's probe row is then one nobody works. It holds the scope until it lapses, which is when another Igor finds the newest stamp on the row or its keepalive rows over 20 minutes old and voids the row. The requirement names
  each of these cases, so that a rewrite of the probe keeps the void in all of them.
  Evidence: TLC finds a violation of `HeldOnlyByItsProbe` in the change's model with this rule turned off, in `NoVoidAbandoned.cfg`, and none with it on in `ProbeClaim.cfg` and `ProbeClaimRounds.cfg`, each of which lets one probe item end with no run row. `ProbeClaimLiveness.cfg` and `ProbeClaimLivenessLosses.cfg` also let one end so, with the rule on, and check only `DueProbed`, so their passes show the void keeps the probe from stalling. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all
  Evidence: for the case where no worker ran, the code at commit 7d969cd6 already voided the probe row, [`serve.ts` at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/serve.ts#L183)
- **Rationale: A run row settles only as its probe row's end.**
  A probe row can be ended several ways, and a run row naming it can land after another end: after a void row, should a worker run though its Igor voided the row, which no requirement has it do; after a lapse, the void row another Igor appended on reading the row as stale; after a judgement that omitted the row; or after a clear other than by a probe run. In each case
  the cooldown may already have been judged without that run, and weighing it would make the
  verdict depend on when each reader read. One rule covers every case: a probe row has one end, and only a run row that is that end settles for it.
  The log alone decides that end. Where the log holds the probe row's run row or a void row, the first of them in storage order is the end, even where an earlier read showed another: a judgement that omitted the row, or its occurrence row counting in no cooldown. The log does not say when a row landed, so an end that depended on an earlier read would differ between the Igor that made that read and one that restarted. The cost of that is that a row landing later can replace the end an Igor has acted on: a second probe item may already have started when the first one's run row lands and counts. A run row naming a row the judgement omitted changes no verdict, since the first judgement row gives it. A list of exceptions, one per way a run row can come too late, goes wrong with each new end; settling only by the end also has a cost: a recurrence a late run saw goes unrecorded until the next probe sees
  it.
  Evidence: in `ProbeClaimJudge.tla`, TLC finds a violation of `JudgedTogether` where every run row naming a probe row is weighed, in `negative/NoFirstEndJudge.cfg`: the cooldown is judged as clearing once a lapse or a void row has ended a probe row, and that row's run row then lands meeting the condition. With the rule, `JudgedTogether` holds in `ProbeClaimJudgeLapse.cfg`, which lets one row lapse and one item void its row and then run. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
- **Rationale: A probe row names its bid, and a void row the probe row it ends.**
  A run row that met the condition is a new occurrence, and starts a new cooldown. At midnight a
  meeting run row can be accepted late into the earlier day's file, ahead in storage order of a
  probe row whose bid read the earlier occurrence as current. Taking a probe row's cooldown from
  where it sits after the last occurrence would put that row in the new cooldown: the earlier
  cooldown would be judged without it, and its run would count in a cooldown it was never a probe
  of. Naming the occurrence its bid read ties the row to its own cooldown whatever its storage
  order, and the judgement row lists the probe rows of its own cooldown only.
  Evidence: in `ProbeClaimMember.tla`, a meeting run row of occurrence 0's probe items starts occurrence 1, and rows land anywhere in storage order. `JudgedWithOwnCooldown` says a reader that finds a cooldown ready to judge judges it from the probe rows naming its occurrence. Where membership comes from the occurrence a row names, in `ProbeClaimMember.cfg`, the property holds by definition, so its passing is no evidence for the rule. The evidence is that TLC finds a violation where membership comes from storage order, in `negative/NoOccurrenceMember.cfg`: a meeting run row lands ahead of another probe item's row of the same occurrence, and the reader judges that occurrence's cooldown without it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
- **Rationale: Every row of a probe item's run names its probe rows.**
  A probe run can write several rows, one at each step. Every row of the run names its probe
  rows, and each later row is a run row that is not its probe rows' end, so it settles nothing
  under *A run row settles only as its probe row's end*. While the condition stops the scope, a
  later row naming no probe row would count as nothing anyway. The naming matters for a later row
  filed after a clearing judgement row: the condition is then closed, and a meeting row naming no
  probe row would count toward it by the rules for a closed condition. The run the judgement had
  weighed would then count a second time, through a row of a step it took after its run row. A row naming its probe rows counts as nothing, before or after
  the clear. A resume that `follow-the-two-gate-workflow` (#150) makes a probe
  item runs over several steps and relies on its later rows counting as nothing to count as at
  most one recurrence.
  Evidence: a later row of a run did count again at commit 7d969cd6, where every row that observed the scope and met the condition counted toward the condition, even two rows of one run, [`conditionOf` in src/conditions.ts at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
- **Rationale: A probe row holds its scope until the reader reads its end.**
  A stopped scope never has two probe items of one cooldown under way at once, save once the
  taking Igor's row lapses, or if a probe row filed late at midnight should let a second be taken. Items of two cooldowns run at once in only three cases.
  The first is that lapse: the ended row holds nothing while its item still runs, so the meeting run row of a
  probe item taken after it can start the next cooldown, whose probe item may then run beside the lapsed row's item.
  That overlap is the cost of not holding a scope without end for a row nobody keeps alive.
  The second, a clear other than by a probe run, is given at the end of this entry. The third is a probe row whose occurrence row comes to count in no cooldown, under *A probe row whose occurrence row counts in no cooldown ends*: the probe row ends while its item runs. By then some later row may have opened the condition, and the cooldown it started may have passed, so a new probe item may run beside the old one. That lasts until the old item's Igor rereads the log, within a keepalive interval, and finds its run under way in a stopped scope, which the stop ends; no model checks that bound. If the old item's run row lands before that reread, it is its probe row's end and counts. Those are the overlaps of ended rows. The rest of this entry says first why every unended row holds the scope and then, from "The hold exists" on, why a clear without a probe ends a row. A probe row that has not ended may still have its probe item running:
  where two probe items of one cooldown run, one's meeting run row can start the next
  cooldown while the other is still running. If that occurrence released the scope, a probe item
  of the new cooldown could be taken while the earlier one runs, and two would run in the stopped
  scope at once. A reader cannot tell such a row from one whose void row is merely in flight, so
  every unended row holds the scope until it ends by any of the ends the requirement *What ends a probe row* lists. For a row whose void row is merely in flight, its Igor's keepalives keep the row alive until that void row lands or the Igor gives up appending it, and once the Igor has given it up, another Igor voids the row when it reads it as stale; the wait until then is the cost of the hold. A row whose Igor died holds the scope no longer than the lapse rule allows. The hold exists to keep a stopped scope stopped, so a clear other
  than by a probe run, as by a new discriminator, ends the row: no stopped scope is left to keep,
  and the row's hold would stop claims the clear has already let through. The clear ends only the
  probe rows of the condition that cleared (*A clear without a probe ends only its condition's probe
  rows*): an item probing several keys still probes the others, whose scopes stay stopped, so
  its rows go on holding those scopes, and its run row goes on settling those keys: under *A run row settles only as its probe row's end*, a run row counts in a probe row's cooldown where it is that probe row's first end, and under *A clear without a probe ends only its condition's probe rows* the clear is the end only of its own condition's probe rows. If those rows stopped holding,
  another Igor's probe of an open key would run beside the item; the evidence for that is the
  `ProbeClaimKeys.tla` Evidence line below. A probe row the clear ended stays ended if the
  condition reopens. A condition reopens only by rows carrying the new discriminator, and those rows record the clear, so the reopened condition's probe is not held back by a run that no longer
  probes it; that run is then a run under way in the stopped scope, which its Igor ends
  as a handoff within a keepalive interval, under *A stop ends the runs under way in its scope as handoffs*, so it may run beside the new cooldown's probe item for that
  long, the second of the three overlaps named above. A probe row that lands after the clear is ended too, though it never held,
  because a reader cannot tell it from a row that landed before the clear, which stays ended:
  landing time is not in the log, and a write accepted late at midnight can be filed ahead of
  rows already there. The evidence that a clear without a probe must end a probe row, and that
  the row must stay ended, is the Evidence line below that begins "in `ProbeClaimMember.tla`, a condition
  has stopped its scope".
  Evidence: in `ProbeClaimMember.tla`, the model lets two probe items of one cooldown be taken, and one's meeting run row starts the next cooldown while the other still runs. `NoOverlapAcrossCooldowns` says no probe item of the new cooldown runs at the same time as one of the earlier cooldown. TLC finds no violation with the hold, every unended probe row holding the scope, in `ProbeClaimMember.cfg`, but that pass shows little: in that model an item runs exactly while its probe row is unended, so the hold is nearly the property itself. The evidence is that TLC finds a violation without it, in `negative/NoKeyWideMember.cfg`, where an item of the new cooldown is taken while the earlier one runs. That shows the take rule alone, under which an Igor takes an item only while no run row of its cooldown has met the condition or counted as clearing, does not stop the overlap. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both and requires the second to fail
  Evidence: in `ProbeClaimMember.tla`, a condition has stopped its scope for a cooldown, and a clear without a probe comes while a probe item of that cooldown runs. The model writes that clear as no row, leaving out the row carrying the new discriminator, and the condition then reopens for a new cooldown. The clear ends that item's probe row for good, and under the spec its run's rows then count by the rules for a closed condition, so those rows may reopen the condition at its threshold. Once the condition has reopened, the run is ended and its rows count as nothing. The model lets them settle nothing, and its `Reopen` step stands for the reopening, whatever causes it, so the properties below would come out the same under either treatment of those rows, and are no evidence for the spec's. The model also lets the earlier item run on without end, where the spec ends it within a keepalive interval of the reopening; the properties below hold either way. A bid whose append was under way at the clear may land its probe row after the clear. In the model that bid then takes no item, and its void row need never land. In `ProbeClaimMemberClear.cfg`, TLC finds no violation of `NoOverlapAcrossCooldowns` or of `JudgedWithOwnCooldown`; `NoOverlapAcrossCooldowns` leaves out the item whose row the clear ended, just as it leaves out the item of a lapsed row. That pass shows little. Once the clear happens, `NoOverlapAcrossCooldowns` holds by construction: the clear ends the probe row of every taken item of the earlier cooldown while the item runs on, the invariant leaves those items out, and no bid of that cooldown takes an item after it. `JudgedWithOwnCooldown` holds by definition in every path, since a probe row's cooldown is the one it names. In `ProbeClaimMemberLivenessClear.cfg`, TLC also finds that `ReopenedProbed` holds: the reopened condition's bid takes its item or is given up, although the earlier item may run on without end and a row that landed after the clear may wait without end for its void row. The evidence that a clear must end the probe row is the negative: TLC finds `ReopenedProbed` violated in `negative/NoClearStaysEndedMember.cfg`, where a row the clear ended holds the scope again once the condition reopens, whether that row is a running item's or landed after the clear, since the reopened probe waits on a run that no longer probes it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs these three configurations and requires the last to fail
  Evidence: in `ProbeClaimKeys.tla`, an item probes two conditions, and one clears without a probe, writing no row, while the other stays open. `PerConditionClear` says that an item probing both conditions, while it runs, keeps its probe row for the open condition, for its run row to end, and that its row for the cleared condition stays ended. That the run row then counts in the open condition's cooldown follows from *A run row settles only as its probe row's end* and *A clear without a probe ends only its condition's probe rows*; the model has no cooldowns. TLC finds no violation of `PerConditionClear`, or of `OnePerKey`, in `ProbeClaimKeysClear.cfg`, but that pass shows little, since in that model `PerConditionClear` holds by construction: the clear removes only the cleared condition's rows, and an Igor appends rows only before it takes its item. The evidence is that TLC finds `OnePerKey` violated where the clear ends every probe row of the item, in `negative/NoPerConditionKeys.cfg`: the open condition's probe falls due while the item still probes it, and another Igor takes that key beside it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both and requires the second to fail
  Evidence: `ProbeClaim.tla`'s `NoKeyWide.cfg` turns the hold off and lets no live row lapse and no row be filed late (`MaxLiveLapses` and `MaxLate` are 0), so it never runs two items of one cooldown. There TLC finds a violation of `OneProbePerKey`, which despite its name says no Igor takes a probe item while a probe row of an earlier cooldown is unended. That property restates the hold, so the violation shows only that the take rule does not already give it: a losing Igor's void row is still on its way when the winner's meeting run row lands, and another Igor takes a probe item of the new cooldown while the loser's row is unended. No two items run there, but the trace shows the reader taking that item seeing the loser's unended row just as it would a running one, so only the hold stops it. With the hold on, `ProbeClaimRounds.cfg` and `ProbeClaimRoundsLate.cfg` find none. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all and requires the first to fail
- **Rationale: A condition's probe items are judged together.**
  Two probe items of one cooldown can both settle. A row can lapse while its item runs and another
  item be taken, and the first item's run row, filed late at midnight ahead of the void row that made the lapse, is
  then still its probe row's end. A probe row filed late at midnight, earlier in storage order than
  a row already read as deciding, might also let a second item be taken, though no path to that
  is shown. The two items' run rows land in either order. One alternative lets the newest run row
  decide, as `conditionOf` did at commit 7d969cd6. It clears the condition when a clearing row lands while the
  other probe row is still open, or after a row whose run met the condition, the condition
  recurring in it. The condition's scope would then resume work while the condition is still
  present.
  Evidence: TLC finds a violation of `JudgedTogether` in `ProbeClaimJudge.tla`, the model of the probe items of one cooldown, with the newest row deciding, in `NoJudgeTogetherJudge.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail. `JudgedTogether` has two clauses; its first says the condition is never cleared while a probe row the judgement counts is open or once a run met it, and its second is described under *A probe row that the judgement row leaves out has ended*. With the probe items judged together, a judgement is made only once every probe row it counts has ended, so the first clause holds by definition for open rows, and `ProbeClaimJudge.cfg` passing is no evidence for open rows. For a probe run that met the condition, the first clause is not true by definition: it would fail if a meeting probe run row that is its probe row's end landed after a clearing judgement, and `ProbeClaimJudge.cfg` passing shows that none does
  Evidence: at commit 7d969cd6 `conditionOf` walked back from the newest row. It skipped rows that did not observe the scope, counted each observing row that met the condition and stopped at the first that did not, so the unbroken run of newest rows that met the condition decided, [`conditionOf` in src/conditions.ts at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
- **Rationale: In a stopped scope, only probe runs settle its condition.**
  The alternative lets any row observing the scope settle the condition, as `conditionOf` did at commit 7d969cd6, and it leaves cases open. Under *A stop ends the runs under way in its scope as handoffs*, three kinds of row that are not a probe's can still land
  while the condition stops the scope, and each would need rules of its own. One is a row a run writes before it reads the stop, its
  append possibly already on its way. Another is the run row a run writes once the stop ends it;
  *A run row marked as ended by a stop counts as nothing* counts that row as nothing. The third is a `check` row that is no probe. Counting such a row would need rules for which
  cooldown it counts in, whether it enters a verdict, and which side of a clear it falls; each such
  rule leaves a case open, since the row can land at any time, even after a judging read. Counting
  it as nothing needs none. The cost is a recurrence missed where such a row met the condition,
  and a clear missed where such a row observed the scope without the condition; the next probe
  observes either again. One row is excepted. The change in pull request #143 adds a check of a
  seat's token; the check takes no item. A row recording that check, landing while the condition
  stops the scope, clears the condition at once, as a clear without a probe, where it records the
  event that #143's requirement says clears the condition; in every other case, as where the
  token was refused, it counts as nothing. The rule names the event, not a row kind, so #143
  chooses the kind of row that records its check. Letting such a row, refused or accepting,
  enter the verdict as a probe run row does was weighed and rejected. Judging waits only for
  probe rows to end, and such a check writes no probe row, so its row can land after the probe
  settle interval, between two judging reads, and two judgements of one cooldown then disagree.
  Evidence: in `ProbeClaimJudge.tla`, with the row of such a check counting in the verdict while no judgement row has landed, and after that where the first judgement row lists that row, TLC finds `JudgementsAgree` violated in `negative/NoCheckOutsideJudge.cfg`: one judging read is made before a meeting check row lands and one after. With such rows entering no verdict, every property holds in `ProbeClaimJudgeCheck.cfg`, by construction. No model checks a race between a clear without a probe and a judgement, where the clear lands between two judging reads or after a judgement row. `ProbeClaimJudge.tla` leaves out the clear that a successful check causes, and counts that check's row as nothing. `ProbeClaimMember.tla` models a clear without a probe but has no judgement rows. #143's checks run on a schedule, so they make that race routine, where a new discriminator, which comes only when a credential changes, made it rare. The change accepts the race unmodelled, on this reasoning: a clear without a probe ends every probe row of the condition and closes it. A judgement row later in storage order than the clear judges a cooldown that has already ended, and changes nothing. A judgement row earlier in storage order is followed by the clear. Either way every reader of the whole log reaches the same state. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
  Evidence: `conditionOf` at commit 7d969cd6 let any row observing the scope settle the condition, a probe's or not: it counted rows back from the newest while they met the condition, and stopped at the first that did not, [`conditionOf` in src/conditions.ts at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
  Evidence: in `ProbeClaimJudge.tla`, TLC finds `JudgedTogether` violated where a meeting residue row, a run's row whose append was on its way as the stop landed, enters the verdict, in `negative/NoResidueCountsJudge.cfg`: the cooldown is judged as clearing, and then such a row lands meeting the condition. With `ResidueCounts` FALSE, as this rule requires, every property holds in `ProbeClaimJudgeResidue.cfg`, where one such row lands at any time and two judging attempts may read either side of it. That pass holds by construction, since the verdict then reads no residue row, so it is no evidence for the rule; the evidence is the negative configuration failing. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
- **Rationale: A stop ends the runs under way in its scope as handoffs.**
  A run under way when its scope stops goes on observing the condition and writes rows into a
  cooldown it is no probe of. Each rule tried for placing those rows
  left a case open: counting one in the cooldown it lands in let it start the next cooldown while
  that cooldown's probe was still judged clearing, and splitting the log at the condition's clear
  row let a row filed late at midnight undo a cooldown or stop a closed condition again. Ending the
  run at the stop leaves only rows it wrote before reading the stop, which count as nothing. Rows
  filed late between the row that stops the scope and the row that clears it count as nothing too, so they can neither undo a cooldown
  started there nor stop a closed condition again. What late filing still reaches is a row filed
  ahead of the row that opened the condition, whose cost the Rationale of *A probe row whose
  occurrence row counts in no cooldown ends* gives, and a late row carrying a new discriminator or a
  row that another requirement names as clearing the condition, either of which clears it at its
  place in storage order. Rows a reader had counted inside
  the stop may then fall after the clear and count by the rules for a closed condition. A clearing judgement row filed late into the earlier day also clears the condition ahead of rows a reader had counted inside the stop, which then count by the rules for a closed condition. Apart from those late-filing costs, the cost of ending runs is a wasted worker run, accepted. A run so ended is an ordinary handoff. `graceful-handoff` and `work-claiming` already say what an Igor does with a run that cannot go on, and both cover a run that the Igor, not a person, finds cannot go on; an Igor finds a condition's stop by reading the log, so their rules apply with no exception. The item of a run so ended does not wait for a reply to its handoff: `work-triage` suppresses no item handed back for a cause that lies with the Igor, such as an unset seat token, and a condition stopping the Igor's role or seat is such a cause. The ended run's row records the run's spend, as `seat-budget` requires of every run, and is marked as ended by a stop. Ending such a run with no run row and by rules of its own, in place of the handoff, was weighed and rejected: its spend would be in no record, and rules of its own must settle again what the handoff rules settle, such as what becomes of a pull request the run had opened and of an item a person assigned to the Igor. Posting the handoff and giving the claim back publish none of the run's work, so the reread made before a publishing write, which the next sentence describes, does not gate them. Ending a run under way requires a
  reread of the log once per keepalive interval while a run is under way, and a reread just before
  each write that publishes the run's work, so a stop that lands after the last periodic reread and before a write still stops that write. A write made
  before the stop is read stays made. A probe item of the stopping condition goes on, since its run
  is what observes the cure. A condition that takes no probe ends no run: it clears on its own
  signal, not on a run, so a run under way there places no row in any cooldown.
  `ProbeClaimJudge.tla` models the rows a run that a stop ends leaves: those written before its Igor read the stop, and the run row written once the stop ends it. Counting those rows as nothing, the model passes every configuration that must pass; it fails where such a row counts.
    Evidence: `work-triage` exempts from its wait a handoff whose cause is a fact about the Igor, [*An item handed back is not re-worked until something answers* in work-triage](../work-triage/spec.md)
  Evidence: a model that places such rows by the condition's clear row, counting rows filed before it in their cooldown and rows after it by the base rules, has TLC find in three steps a clear row filed late at midnight undoing a cooldown already started, and a condition read as closed stopped again by a meeting row filed late ahead of its clear row, [`ProbeClaimClear.tla` at 41d6d044](https://github.com/adamstallard/igor/blob/41d6d044096c6311e066e7e4af3a639530d08db4/openspec/changes/probe-claim/model/ProbeClaimClear.tla)
- **Rationale: A condition clears by not recurring, and a probe is what observes that.**
  The item in work when a condition opened may itself be what fails. Used as the probe, it could keep
  the condition open though every other item would run, so another item is the probe wherever an Igor
  could take one. Where it could take no other, barring that item too would leave the scope stopped
  after its fault is cured, until new work arrives. So the Igor probes with it. The cost is small: a
  probe that fails only makes the next cooldown longer. Each Igor judges by the items of its own
  cycle, so one Igor may bid with that item while another bids with a different one. The bid lets
  only one of them through.
  Evidence: where the gate always declines the item in work when the condition opened, a role that has only that item never probes: the tests of *The only item an Igor could take may be the probe* in [test/probe-cycle.test.ts](../../../test/probe-cycle.test.ts) fail on [`gate` in src/wiring.ts at commit 756bc6d1](https://github.com/adamstallard/igor/blob/756bc6d19487042d6d7412d5da83cdc3f3892900/src/wiring.ts#L205-L208)
- **Rationale: A run row marked as ended by a stop counts as nothing.**
  A run can be stopped before it tests anything, and its row then shows no fault. If that counted as
  the fault being gone, a person's stop of a probe item would let the scope take items again with the
  fault still there. A run that did test something before it was stopped counts as nothing too, so
  that no rule has to tell a run that tested something from one that did not. A
  worker killed part-way may have seen only part of what it would have seen, which is no ground to
  judge a cooldown on. The cost is that what such a run saw is
  missed until the next run or probe.
  Evidence: in `ProbeClaimJudge.tla`, the run row of a probe item's run that a stop ended lands before or after a lapse row naming its probe row, after a void row naming it, and in any order against the other item's rows. Counting as nothing, it never settles and starts no cooldown, and the condition clears only by a run that ran to its end, in `ProbeClaimJudgeStopped.cfg`; counting as what the run observed, TLC finds, in a trace of two steps, that it settles, in `negative/NoStoppedCountsNothingJudge.cfg`. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
  Evidence: on `main` at 841e0e0b, a person's stop of the probe item clears the condition on a seat's refused credential and with it the count of refusals, so the next refused run is only the first of three and does not stop the seat again, shown by the failing test in https://github.com/adamstallard/igor/issues/282
- **Rationale: A run the model never answered counts as nothing.**
  Such a run shows only that the model did not answer: a refused credential, had there been one,
  would be on its row. Counted as a run without the condition, it would set the count of refusals
  back to zero each time the network failed, so a seat whose credential is refused might never stop.
  As a probe, it would let a stopped seat take items again with the credential still refused. The cost
  falls on a seat whose credential has been fixed: it stays stopped until the model answers a probe.
  Evidence: on `main` at 841e0e0b, a run killed on a time limit before the model answers, or whose worker gives up on a network error, clears the condition as its probe, and between a second refusal and a third it sets the count back to zero, so the seat does not stop. The tests in [test/stopped-probe.test.ts](../../../test/stopped-probe.test.ts) cover each ending in both places
  Evidence: `claude` 2.1.358, unable to reach the provider, reported a cost of 0, `terminal_reason: "api_error"` and an empty `modelUsage`, and printed an assistant message whose model is `<synthetic>`, so counting assistant messages alone would read that run as answered
- **Rationale: A clear no row records lasts as long as its discriminator.**
  An Igor finds a clear by a new discriminator, such as a changed credential's hash, by comparing the
  scope's current one with the one in the log. Until a row carries the new one, no row records the
  clear, so an Igor that restarts after the old credential is put back cannot know there was one.
  Reading the condition as the log shows it gives every Igor the same reading. With the old
  credential back, the fault it caused is likely back too, and the old probe row holds the scope only
  until it ends or lapses. Writing a row for each clear was weighed and rejected: it costs a write at
  every credential change, for a case that needs the old credential put back. Only the run row of a refused run carries a credential's hash, so runs that succeed on the new credential record no clear, and if the old credential comes back after those runs, every Igor reads the condition as open again. The scope then waits at most a cooldown and one probe item, the same cost as when a credential is first refused.
  Evidence: in `ProbeClaimMember.tla`, a clear ends the probe rows of two running items and is undone before any row records it. Where those rows stay ended, TLC finds `NoOverlapAcrossCooldowns` violated in `negative/NoRestoreHoldsMember.cfg`: one item's meeting run row starts the next cooldown, and the next cooldown's probe item runs beside the old item still running. Where they hold the scope again, as specified, TLC finds no violation in `ProbeClaimMemberRestore.cfg`. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the first to fail
- **Rationale: A probe row whose occurrence row counts in no cooldown ends.**
  A row filed late at midnight can be filed ahead of rows already read. Where it lands ahead of the
  row that opened a condition, observing the scope without the condition, the condition no longer
  opens at that row, and a probe row naming that row as its occurrence belongs to no cooldown. Left
  unended, it would hold the scope with nothing to judge it until its run or void row landed or it
  lapsed. Ending it
  frees the scope at once, as a clear without a probe does. A
  probe row keeps its cooldown where another meeting row of that cooldown, filed late ahead of
  the row it names, becomes the occurrence row: it counts in the cooldown that row starts.
  The late filing itself is an accepted cost: a row filed late at midnight can undo a stop, or move
  which row opened the condition. Where a late row means the condition no longer opens at a probe row's occurrence row, the probe row's run row is still its end, whether it landed before or after the late row, since the log does not say which came first. A run row that met the condition then opens the condition, outright and whatever the recurrence threshold, at its own place in storage order, starting a new cooldown: the run did observe the condition. Where an earlier row, such as another such run row, has already opened the condition, it counts as nothing, so one fault starts one cooldown. The late filing needs a write accepted late into the earlier day's file, which happens only at
  midnight, and a late row can move any count `conditionOf` makes, since it rereads its count from the
  log as it stands. Three fixes were weighed and rejected, as *An Igor's reread after its probe
  row lands is fresh, in storage order* records: taking storage order from commit order needs a read of the state
  branch's history on every read; having a writer append only to the newest day file fails where
  it lists the directory just before another writer starts the next day's file; and an append
  conditional on the branch's head is the conditional append this file's Rejected entry gives up.
  Evidence: `ProbeClaimMember.tla` models a late row that leaves the occurrence its probe rows name in no cooldown, as one step, without the late row itself. Where an end read before a run row landed stands for the Igor that read it, TLC finds `ReadersAgree` violated in `negative/NoLogDecidesMember.cfg`: that Igor and one that reads the log afterwards take different ends. With the log alone deciding, `ReadersAgree` holds in `ProbeClaimMemberUndo.cfg` by construction, so that pass is no evidence. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
  Evidence: `ProbeClaimClear.tla` models a design rejected under *A stop ends the runs under way in its scope as handoffs*, which split the log at a condition's clear row. It reaches the same state another way, a probe row naming a row that counts in no cooldown: a probe row names a row that started the next cooldown, and a clear row filed late ahead of that occurrence row leaves the occurrence row in no cooldown. Without the rule that such a probe row ends, in `negative/NoOrphanEndClear.cfg`, TLC finds that probe row still unended; with it, in `ProbeClaimClear.cfg`, the property that such a probe row has ended holds, but the property restates the rule, so that pass is no evidence. Both configurations last ran on 2026-12-13. They and the model exist only at commit 41d6d044, not in this change's `model/` directory, and `tla-probe-claim.yml` runs neither, so the result is checked by running them from that commit, [`ProbeClaimClear.tla` at 41d6d044](https://github.com/adamstallard/igor/blob/41d6d044096c6311e066e7e4af3a639530d08db4/openspec/changes/probe-claim/model/ProbeClaimClear.tla)
- **Rationale: The App-credential condition does not clear by a probe item.**
  The Igor-scoped condition on a refused GitHub App credential clears when the Igor's own check
  finds the App accepted again, and writes a `check` row saying so; no probe item could observe
  that cure, since an Igor whose App is refused can do nothing on GitHub. Were it a condition that
  clears by a probe item, that `check` row would be no probe and count as nothing, so the condition
  could never clear.
  Evidence: the App credential check appends a `check` row with `met: false` when GitHub accepts the App again, [`appCredential` in src/wiring.ts at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/wiring.ts#L185-L207)
- **Rationale: A probe row that the judgement row leaves out has ended.**
  A probe row can land late, at midnight, ahead of rows already read, and a late row that takes a
  probe item adds a run to the cooldown. Judging as soon as the probe items' rows in the log have
  ended would let that run land after the judgement and reopen it: a clearing judgement would stand
  beside a run that met the condition. Two guards keep that from happening, each designed for its
  own part of the danger. The take rule, the reread's check in *Exactly one Igor takes a due probe,
  decided by the log after it writes*, stops new takers: no bid takes an item once a run row that
  met the condition or counted as clearing is in the log. The wait makes the judging read safe
  against rows still landing: the judging Igor reads a probe settle interval or more after it first
  read that run row, and *A judging read is made after the probe settle interval and is fresh* has
  that read show every row landed before it. The model shows either guard alone keeping the
  judgement right, but the wait alone does so only under the model's assumption that no bid is in
  flight once the interval has passed. The spec does not ensure that: an append has a deadline, but
  nothing bounds the time between the read a bid begins on and the start of its append, so a bid
  begun on a read made before the run row can append after the interval. The take rule is what
  keeps that bid from taking an item. A given-up bid takes no item by *A probe-row append that failed takes no
  item*, a rule that `ProbeClaimJudge.tla` assumes and does not check. Whether a second probe item can be taken at midnight, while the first one's probe row is
  unended, is unproven. Three paths to a second taker were looked at, and none is shown to give one. Igor
  A's row, which A gave up on, lands ahead of Igor B's, already read as deciding, but A takes no
  item. A third Igor that rereads before A's void lands sees A's row deciding, not its own. And A's
  void may fail to append, which gives no second item but holds the scope until A's row lapses.
  Since the judgement waits for every bid, a second probe item, if one can happen, is judged with
  the first.
  Evidence: in `ProbeClaimJudge.tla`, `JudgedTogether` requires, reading only the log, that once the cooldown is judged no run row names a probe row the judgement does not count, and the log still gives the judgement's verdict. Each of three bids either lands anywhere in storage order and takes an item, or is given up and may land late at any time. TLC finds `JudgedTogether` holds with every rule on, in `ProbeClaimJudge.cfg`; with this wait off, in `ProbeClaimJudgeNoWait.cfg`, where the reread of *Exactly one Igor takes a due probe, decided by the log after it writes* still takes no item after a meeting or clearing run row; and with that reread rule off, in `ProbeClaimJudgeNoTake.cfg`, where the wait stays. It fails only with both off, in `negative/NoWaitJudge.cfg`: a bid's row lands after the judgement and takes an item. So the model shows that one of the two is needed, not this wait in particular: with the take rule on, a fresh judging read made before the wait already counts every probe item. The change keeps both, as a guard against a fault in either. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs all four, and requires the last to fail
- **Rationale: A judging read is made after the probe settle interval and is fresh.**
  A judgement counts the probe rows its read shows. A read that missed a landed probe row whose item
  still runs would judge the cooldown without it, and that item's run row would land after the
  judgement. So the judging read meets the same freshness rule as a bidder's reread, and judges
  nothing where that reread would fail. It is made at least a probe settle interval, by the judging
  Igor's own clock, after its first read that showed a meeting or clearing run row of the cooldown.
  The wait is timed from that read, not from a row's stamp, because no row's time orders rows. The
  entry for *A probe row that the judgement row leaves out has ended* gives the wait's
  role.
  Evidence: in `ProbeClaimJudge.tla`, TLC finds a violation of `JudgedTogether` where the judging read may miss rows that landed before it, in `negative/NoFreshReadJudge.cfg`: the read misses a probe row whose item still runs, and that item's run row names a probe row the judgement does not count. With the read fresh and made once the wait has passed, `JudgedTogether` holds, in `ProbeClaimJudge.cfg`. The model shows that the freshness part is needed. It does not show that the wait is needed: with the take rule on, a fresh read made before the wait judges right too (`ProbeClaimJudgeNoWait.cfg`). No model shows the wait needed; it is kept as a guard against a fault in the take rule, the role given it in the entry for *A probe row that the judgement row leaves out has ended*. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs these three Judge configurations, and requires `NoFreshReadJudge.cfg` to fail
- **Rationale: A cooldown's judgement is a row in the execution log.**
  *A condition is rebuilt from the execution log alone* leaves no other place to keep a judgement.
  Without a row, every reader judges afresh, and a given-up probe row that lands after the
  judgement, ahead in storage order, looks like an open probe item until its void lands, or until
  it lapses if the void fails: the judgement is reopened for every reader in that window. Storage
  order cannot tell that row from a probe row that landed before the judgement, since it can land
  ahead, and timestamps never order rows. A judgement row that names the condition key, the
  occurrence row that started the cooldown and the probe rows it judged tells the two apart: any probe row of the cooldown the judgement row does not list landed after the judging read, when no
  bid could still take an item. A judgement row's append can fail, be given up or land late, so the
  next reader that finds none judges again, and two rows can land. They agree on the
  verdict, since each is read once every probe row has ended and a run row that lands later is filed after its probe row's end and settles nothing; they may list different probe rows, so taking the first in
  storage order makes every reader pick the same one. The exception is a lapsed probe row whose run row
  is filed late at midnight ahead of the void row that lapsed it. Landing between two judging reads, it
  can make two judgement rows disagree, and if the later one is itself filed late ahead of the first,
  readers that acted on the first verdict then read the other. That is accepted: it needs a lapse, two
  judgements and two late filings at one midnight, and the next probe corrects a wrong verdict.
  Evidence: in `ProbeClaimJudge.tla`, each of two judging attempts' rows lands at once, lands late anywhere in storage order, or never lands, and another attempt may start while the log shows no judgement row, and every attempt may be lost. Reading only the log, TLC finds that `JudgedTogether`, `JudgementsAgree` (every judgement row gives the same verdict) and `NeverReopened` (a reader that finds the cooldown judged finds it judged, with the same verdict, at every later step) hold in `ProbeClaimJudge.cfg`, and that `NeverReopened` fails where no judgement row is written, in `NoJudgeRowJudge.cfg`. With a judgement row, the passing `NeverReopened` is little evidence: a judgement row once in the log stays, so only its verdict part, which `JudgementsAgree` also checks, could fail. The evidence for the judgement row is `NoJudgeRowJudge.cfg` failing and `JudgementsAgree` holding. The model assumes, without checking, that an unlisted probe row holds no scope, and does not check that a lost judgement row is written again, which is liveness. In `NoJudgeRowJudge.cfg`, after the cooldown reads as judged, a given-up probe row lands late, open until its void lands, and the next reader finds the cooldown not judged. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
  Evidence: where a run row may land ahead of the void row that lapsed its probe row, TLC finds `NeverReopened` violated with two judging attempts, in `negative/NoOnTimeRunJudge.cfg`, which shows the accepted cost above. With one attempt it holds in `ProbeClaimJudgeLateRun.cfg`: a run row that lands after the judgement changes no verdict. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the first to fail
- **Rationale: An occurrence row carries an identifier, and a cooldown has one occurrence row.**
  A probe row ties itself to its cooldown by naming an occurrence row, so the occurrence row needs
  something unique to be named by. The row's other fields do not single it out: a `SpendRecord`
  holds `at`, `kind`, `seat`, `role`, `costUsd`, `cures`, `denials`, `tokenFingerprint`,
  `workerless`, `item`, `key`, `met`, `discriminator` and `void`, and two rows can match on all of
  them. If two probe items of one cooldown run at midnight, both can meet the condition. Counting each as a recurrence would lengthen the next cooldown
  twice where the condition came back once, and would split the next cooldown's probe rows between
  two occurrence rows. Timestamps never order rows, so this requirement picks the occurrence row
  by storage order, and counts probe rows naming either in its cooldown so that membership does
  not depend on which one a reader picked, which can change when a row accepted late at midnight
  moves ahead. No model checks the rule for two meeting run rows: `ProbeClaim.tla` never has two
  of one cooldown, and `ProbeClaimMember.tla` assumes, rather than checks, that a probe row naming
  either of the two meeting run rows counts in the cooldown the first in storage order starts, as the headers of those model files explain.
  Evidence: the `SpendRecord` interface at commit 7d969cd6, in [src/budget.ts](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/budget.ts#L243-L277), had no identifier field
- **Rationale: A probe's append deadline and probe settle interval are fixed in code.**
  The deadline is 30 seconds, about twelve times the slowest append measured: 2.01 seconds for
  the contents GET and PUT, plus the GET of the branch ref that comes first, which was not timed:
  a read, two requests, took at most 0.48 seconds, so one request takes no longer. A probe row's append makes no retry, so the slower appends measured with a
  retry do not set the deadline. The probe settle interval is the longer of twice the deadline and the
  deadline plus 5 minutes, so 5 minutes 30 seconds. The factor of two is a chosen margin against
  error in the measured deadline, not a fitted value; at this deadline the 5 minutes set the
  interval. The 5 minutes cover clock skew at midnight, the most two Igors' clocks may differ,
  which the clock check keeps by holding each within 2.5 minutes of GitHub: a host whose clock
  runs behind can begin a row up to 5 minutes after another Igor's row landed in the new day's
  file, yet stamp it before midnight and file it ahead of that row; it lands within one deadline
  of beginning, so it has landed once the deadline plus 5 minutes have passed since that other row
  landed. Both values are the same for every role: per-role values could leave one Igor's settle
  interval short of another's deadline plus that skew. The measurement covers one host and one small repository at one time of day; a deadline
  twelve times the slowest measured append is meant to absorb what it does not cover.
  Evidence: on 2026-12-06 UTC, in `adamstallard/igor-throwaway-tests` on branches since deleted, so the result is checked by repeating these steps, one host running `gh` made each step as Igor's code makes it: 30 appends one after another took 1.18 to 2.01 seconds each, median 1.34, timing the GET for content and sha and the PUT that `appendRecord` makes, and not the GET of the branch ref it makes first; 20 appends made two at once to one file, took 1.11 to 3.33 seconds each, retries included, median 1.93, with 10 retries in all, each append retrying after a refused PUT as #242's retry of state writes does (a probe row's append is never retried); 30 reads, each a directory listing then the partition, took 0.35 to 0.48 seconds; for scale beside the appends, 5 shallow clones and checkouts as `CloneProvider.provision` makes them took 0.39 to 0.54 seconds for that repository and 0.59 to 0.66 seconds for `adamstallard/igor`; 5 publications as `createBranchWithFiles` and `openPullRequest` make them for one changed file, a blob, tree, commit and branch then a draft pull request, took 2.93 to 3.59 seconds, about 0.7 seconds a request, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
- **Rationale: An Igor keeps its probe row alive until the row ends.**
  A probe row nobody ends must stop holding the scope, and one whose Igor still works it must not.
  A fixed age cannot do both: it must outlast the longest a probe item can live, which grows with
  every key an item bids on and every step another change adds around the worker, such as
  signing, a second worker run or a round of checks, and a dead Igor's row then holds the scope
  that long. A keepalive row every 5 minutes, with another Igor voiding the row once its newest stamp is
  over 20 minutes old, leaves no sum to keep up as changes add keys or steps, and a dead Igor's
  row holds the scope for 20 minutes and the time until another Igor next reads the log, not for hours. The 20-minute bound is safe for a live row: a keepalive is tried
  again within its interval, each try within the 30-second append deadline, so the stamps of a
  live row are at most 10 minutes apart and the newest lands within 30 seconds of its stamp; with
  5 minutes of clock skew a reader sees it at most 15 minutes 30 seconds old, 4 minutes 30
  seconds under the bound. The cost is one append per 5 minutes per probe row while its Igor
  works it. The keepalive stops once the row's run row or void row lands, or its Igor gives that
  append up as failed, so a row whose end was lost lapses rather than being kept alive by a process that has
  finished with it. A row whose keepalives fail, or are withheld while its Igor's clock is off,
  lapses while its run goes on, and another probe item may then be taken in its
  cooldown: a second run costs one worker run,
  while holding the scope for a row past its keepalives could stop it without end. Keepalives start at the probe row's append, not
  once the run starts, so an item that bids on several keys keeps its first key's row while it
  bids on the later ones.
  Evidence: the slowest measured append took 3.33 seconds with a retry, as [the measurement in this record's entry on the append deadline](decisions.md) records, so a keepalive and its retries fit many times in a 5-minute interval
  Evidence: in `ProbeClaim.tla`, TLC finds a violation of `OnlyOneProbe`, at most one Igor taking a probe item, where a working Igor's row lapses as it would without keepalives, in `negative/NoKeepalive.cfg`, and none with every live row kept, in `ProbeClaim.cfg`. Where a live row does lapse, the Igors whose rows did not still take at most one item between them, in `ProbeClaimLiveLapse.cfg`, which checks two Igors on the same work with a lost append, a late append and a rerun round, and leaves out a third Igor and a stale reread. A due probe is still taken with a live lapse, in `ProbeClaimLivenessLiveLapse.cfg`, which leaves out a crash and a probe item ended with no run row. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all, and requires the negative one to fail
- **Rationale: An Igor's reread after its probe row lands is fresh, in storage order.**
  Every Igor appends through GitHub's contents API and reads the log's partitions back through it,
  listing them from the tree of the commit that an uncached read of the branch's ref names. A read that
  missed a row another client had landed would leave an older probe row out of storage order, so
  two Igors could each see their own row as deciding. The reread comes a probe settle interval
  after the reader's own row lands. That interval is at least the append deadline plus 5 minutes,
  and a row that could land ahead of the reader's begins at most 5 minutes after it and lands
  within the deadline, so every such row has landed. Every measured read, made 0.49 to 5 seconds
  after the write, showed it, so a read made 5 minutes after leaves a wide margin. The measurement
  covers one host, one small repository and one file, and no read earlier than half a second after
  the write returned. The reread starts at the reader's yesterday because a row goes to its
  writer's clock's day, and hosts' clocks differ by minutes, so a row landing now is dated no
  earlier than that. That holds while no host's clock is off by a day; the clock check binds only Igors that
  bid or judge, and a run row from a host a day off could land in a partition read from cache, which the
  reread would then miss. That is an accepted gap, not handled here. The partitions are listed through the Git trees API, because the contents
  API lists at most 1,000 entries in a directory, and with one partition a day the log passes that
  about 2.7 years after its first row; a list cut short there would leave out the newest days while
  the read looked whole. The tree is the one that the branch's ref, read uncached, names. That ref
  read is fresh, as the measurement below shows, and a commit's tree never changes once made, so
  the list is as fresh as the ref read.
  Storage order comes from the day files rather than the state branch's commit history. Commit
  order would close the midnight gap, but every reader of the log, spend attribution and
  condition rebuilds included, reads it through `readLog`'s day files, so all of them would change
  to close a gap the probe tolerates. Each append is a read of the day's file and a rewrite of it
  with the row added, conditional on that file's content alone. A write that races it on the
  branch's ref can refuse it too, but the append asks nothing about any other day's file, so
  nothing orders two days' files but the commits that wrote them; taking that order would mean reading the branch's
  commit history on every read. A rule that a writer appends only to the newest day file there is
  does not close the gap either: a writer that lists the directory just before midnight and sees
  only the earlier day's file can still append there after another writer has started the next
  day's file and a reader has read it, since the append's compare-and-swap is on the earlier
  file's content, which has not changed. Making the append conditional on the branch's head is the
  conditional append this file's Rejected entry gives up, on #179's 409 measurement.
  Evidence: in `ProbeClaim.tla`, with storage order taken as commit order, so that a row's place is fixed when its commit lands and `LateFile` never happens, TLC finds no violation of `ExactlyOneProbe` without the probe settle interval, in `ProbeClaimCommitOrder.cfg`; without that definition it finds one, in `negative/NoSettle.cfg`, where a row filed late lets a second Igor take a probe item. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
  Evidence: the contents API lists at most 1,000 files in a directory and points larger ones to the Git trees API, [GitHub REST: get repository content](https://docs.github.com/en/rest/repos/contents#get-repository-content)
  Evidence: on 2026-12-05, in `adamstallard/igor-throwaway-tests` on a branch since deleted, so the result is checked by repeating these steps, two clients (a user's token and the `igor-generalist` App's) took turns as writer over 60 trials; each write was `appendRecord`'s own append, a GET for content and sha then a PUT with that sha; the other client then read by three methods: (1) the file through the contents API at the branch ref, (2) a directory listing, compared with the PUT's blob sha, and (3) `git/ref/heads/<branch>`, compared with the commit the PUT made, first 0.49 to 0.89 seconds after the PUT returned and again at 1 and 5 seconds; every read showed the write, 0 misses in 180 reads per method, and no append was lost, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
  Evidence: taking storage order from commit order would change every reader of the log, since each read the day files through one function at commit 7d969cd6 too, [`readLog` in src/state.ts at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/state.ts#L188-L215)
- **Rationale: A due probe is eventually taken.**
  Every Igor in the scope may bid, and the first unended probe row in storage order decides which
  Igor takes the probe. The alternative is one designated prober, such as the lowest-named role: a seat's scope spans roles, and nothing in
  Igor's specs or code tells one role's process whether another role's is alive, so a dead
  designee would hold every probe while other Igors kept running. Under the rule chosen, any
  running Igor that finds the probe due bids, and a dead Igor's row holds the scope only until it
  lapses, so the probe is taken while some Igor runs; TLC checks this as `DueProbed`.
  Evidence: in `ProbeClaim.tla`, TLC finds that `DueProbed` holds in `ProbeClaimLiveness.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs
  Evidence: no role spans hosts, and a dead host stops its roles until it returns or someone starts them elsewhere, so a designee on it stays dead until a person acts, [adamstallard/igor#241](https://github.com/adamstallard/igor/issues/241)
- **Rationale: A condition is rebuilt from the execution log alone.**
  State kept apart from the log can disagree with it, and a reader then has no way to tell
  which is right. A lock file per condition, created only if absent, would decide a
  probe in one step, but it is such state. Creating it only if absent would also need a
  conditional write to the state branch, and GitHub refuses such a write whenever another role's
  write moved the branch first, as happens on a busy fleet.
  Evidence: two concurrent writes to different paths on one branch conflict on the branch ref, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139)
- **Rationale: A stale probe row lapses by a void row, not by its age.**
  A probe row nobody ends must stop holding its scope, and every Igor must agree on when it
  stopped. A row's age is read by each reader's own clock, from stamps that do not say when their
  rows landed, so two readers can disagree about it, and a row landing late can change what one
  of them already acted on. A void row is in the log, and its place in storage order is the same
  for every reader. So the lapse is the end that *A run row or a void row ends a probe row, whichever is first*
  already defines, and a keepalive or run row that lands after it changes nothing, whatever its
  stamp and however late it lands. A reader's clock decides only when that reader appends the
  void row. For a live row that is never: its newest stamp is at most 15 minutes 30 seconds old
  to a reader whose clock is within the skew, as the entry on keeping a probe row alive shows,
  and the clock check keeps an Igor whose clock is more than 2.5 minutes off GitHub's from voiding another Igor's row: two Igors each within 2.5 minutes of GitHub's clock are within 5 minutes of each other. There are three
  costs. A dead Igor's row holds its scope for the 20 minutes and then until another Igor reads
  the log and its void row lands. A live row voided in error, by an Igor whose clock moved since
  its last check, costs one worker run, since its run row then settles nothing and another probe
  item is taken. And at midnight a run row filed late into the earlier day's file can land ahead
  of the void row that lapsed its probe row; it is then that probe row's end and settles, beside
  the probe item taken after the lapse, and *A condition's probe items are judged together*
  judges the two together. No model checks that the two are judged together where the run row lands ahead of the void row; `ProbeClaimJudgeLateRun.cfg` lets it land there and checks only that a judgement already made stands.
  Evidence: in `ProbeClaimStamp.tla`, where an append its Igor gave up lands at any later minute and a run row's append has no deadline, a reader that acted on a probe row's end never finds the row holding the scope again (`NoRevive`) and never finds its run row settling afterwards (`NoLateSettle`), in `ProbeClaimStamp.cfg`; and while a row's keepalives land, at most 10 minutes apart, a reader whose clock runs 5 minutes ahead never voids it (`LiveRowKept`), in `ProbeClaimStampLive.cfg`. The model's step is one minute, so it leaves out the 30-second append deadline. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both
  Evidence: in the same model, with a probe row ending by its stamps, TLC finds `NoRevive` and `NoLateSettle` violated in a store where a row can land after its stamp. In that design a reader reads a row as lapsed once its newest stamp is over 20 minutes old by the reader's clock, and a 14-minute gap between two of its stamps makes the lapse final. `NoRevive` fails in `negative/NoVoidRowLateKeepaliveStamp.cfg`: a probe row is stamped at minute 0; a keepalive stamped at minute 13 is given up; at minute 16 a reader whose clock runs 5 minutes ahead, and so shows minute 21, reads the row as lapsed and acts; the keepalive then lands, and stamps 0 and 13 leave no 14-minute gap and a newest stamp that reader finds 8 minutes old. `NoLateSettle` fails in `negative/NoVoidRowLateRunStamp.cfg`: after the same steps up to the reader's act, a run row stamped at minute 13, whose append has no deadline, lands and settles. `NoRevive` fails again in `negative/NoVoidRowCancelsStamp.cfg`, where every append has a deadline and its Igor appends a cancel row for each one it gives up: the cancel row for the keepalive stamped at minute 13 is lost, and the keepalive lands after the reader acted. Ending a row by its stamps keeps both properties only in a store that lands every row as it is stamped or never, in `ProbeClaimStampOnTime.cfg`, and the state branch is no such store. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs all four, and requires the three negative ones to fail
  Evidence: in `ProbeClaim.tla`, TLC finds a violation of `ExactlyOneProbe` where a keepalive landing after the lapse revives the row, in `negative/NoStaysEnded.cfg`: a row lapses while its Igor rereads, a second Igor's row decides and it takes the item, the first row is revived, and the first Igor's reread then shows its row deciding, so both take an item. With the rule, the property holds in `ProbeClaimLiveLapse.cfg`. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
  Evidence: at commit 7d969cd6 each reader worked out whether a row had lapsed by subtracting the row's stamp from the reader's clock, so two readers whose clocks differed disagreed on a row near its bound, [`probeRunning` in src/conditions.ts at commit 7d969cd6](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
- **Rationale: An item that would probe several conditions bids for them one at a time.**
  Igors that bid for every key at once and judge their rows only once all have landed can each
  win one key, void every row, and do the same at the next probe without end, so no probe is
  ever taken. Bidding in key order, appending the next key's row only once its row for the previous key decides,
  lets some Igor win every key it bids for, as processes taking locks in one fixed order do.
  Evidence: TLC finds a violation of `DueProbed` in the change's model of several keys, `ProbeClaimKeys.tla`, with ordered bidding turned off, in `NoOrderedKeys.cfg`, and finds no violation of `DueProbed` or `OnePerKey` with it on, in `ProbeClaimKeys.cfg` and `ProbeClaimKeysWide.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs
- **Rationale: Every open condition is listed.**
  The rejected alternative is an optional role that has the command read the logs as that role's GitHub App, so that a server's service user, who has no `gh` login, could run it. That role would change only who reads the logs and never which conditions are listed, so `igor conditions backend` would look like a filter to `backend`'s conditions and still list every role's. Without it, a service user can list no conditions, just as it cannot run `igor budget`, which reads the same execution log and takes no role either. Little is lost: under *Each cycle's report names this Igor's open conditions*, each Igor's own log names the conditions on its role, its App credential and its seats.
  Evidence: `igor budget` is defined with no role argument and reads the execution log, https://github.com/adamstallard/igor/blob/236c85aec967fc3538e6747c2119ac35545f7de9/src/cli.ts#L694-L709
