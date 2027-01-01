## ADDED Requirements

### Requirement: An open condition never ends a running service

`igor serve` SHALL NOT exit because a condition is open. It SHALL go on polling.

#### Scenario: A condition on the Igor's own credential leaves the service running

- **WHEN** a condition on the Igor's own GitHub App credential is open
- **THEN** the service goes on polling

#### Scenario: A stopped role leaves the service running

- **WHEN** a condition of a kind that clears by a probe stops the role this process serves
- **THEN** the service goes on running its cycles, and the only new items it takes for the role are
  the condition's probes

#### Scenario: Every seat under a condition leaves the service running

- **WHEN** an open condition keeps out of use each seat the role this process serves could spend
  from
- **THEN** the service goes on polling

### Requirement: Each cycle's report names this Igor's open conditions

Each cycle's report, the summary `igor serve` logs for the cycle, SHALL name every open condition on
the role the process serves, on the Igor's own App credential, and on each seat the role can spend
from. It SHALL name one on the App credential even where the execution log lacks it. For each it
SHALL give, as *The listing shows each condition as its kind defines it* does, the cure key, what
the condition stops or keeps out of use, or that it does neither, and what would cure it.

#### Scenario: A stop is named at each cycle

- **WHEN** a cycle runs while a condition stops the role this process serves, or conditions keep
  out of use each seat the role could spend from
- **THEN** the cycle's report names the cure key of each, says what it stops or keeps out of use,
  and says what would cure it

#### Scenario: A refused App credential is named even where it could not be recorded

- **WHEN** GitHub refuses the Igor's App credential, and so also refuses the write that would have
  recorded the condition in the execution log
- **THEN** each cycle's report names the condition's cure key and what would cure it

#### Scenario: A seat out of use is named while the role works on another

- **WHEN** `seat:bob:decrypt` is open, and the role this process serves works on its other seat
- **THEN** each cycle's report names `seat:bob:decrypt`, says that it keeps `bob` out of use, and
  says what would cure it

#### Scenario: Another role's condition is left to the listing

- **WHEN** a condition stops another role, and none is open on this Igor's role, App credential or
  seats
- **THEN** the cycle's report names no condition, and `igor conditions` lists the other role's

### Requirement: A fix the process does not reread takes effect at a start

A fix to a value `igor serve` reads only as it starts SHALL leave the running process unchanged.
A fix in the process's environment SHALL take effect at the first start whose environment holds
it. A fix to a file of the lore repository that the process reads only at start SHALL take
effect at the first start after a person has updated the server's checkout of that repository.

#### Scenario: A fix in the lore repository while the service runs

- **WHEN** a person merges a fix to the lore repository, in a file the process reads only at
  start, while the service runs
- **THEN** the running process keeps the configuration it read at start
- **AND** the fix takes effect when the process next starts after a person has updated the
  server's lore checkout

#### Scenario: A fix in the environment file waits for a restart

- **WHEN** the operator fixes the App's key path in the unit's environment file while the
  service runs
- **THEN** the running process keeps the value it read at start
- **AND** the fix takes effect when the operator restarts the unit

#### Scenario: Recreating the container applies a fix in compose's environment

- **WHEN** the operator fixes the App's key path in the `.env` that the shipped compose file
  loads into the service's environment with `env_file:`, and then runs `docker compose up -d`
- **THEN** compose recreates the container, because its configuration changed, and the process
  that starts in the new container reads the fixed value from its environment

### Requirement: A process that refuses to start exits with status 78

A *start check* is a check whose failure ends a start of `igor serve` or `igor run`, validation of
the configuration and role files included. It runs before the command's first cycle or, where the
requirement making the check says so, before its first model call. Where one fails, the process SHALL
log the reason and exit with status 78, a *refusal*, unless a requirement says that the
failure exits with status 1. Nothing else SHALL exit with status 78.

#### Scenario: A bad setup still refuses to start

- **WHEN** `igor serve` or `igor run` starts for the first time on its host, so that no
  configuration of its has passed before, with a configuration that fails validation
- **THEN** it logs which check failed and exits with status 78 before its first cycle

#### Scenario: A crash is restarted

- **WHEN** a running `igor serve` ends on an uncaught error, even one of a kind a start check also
  raises, such as a configuration error
- **THEN** its exit status is not 78, so the shipped supervisors restart it

### Requirement: A start failed by an outage or a refused credential exits 1

Where a start check fails because GitHub or the model provider did not answer, or because GitHub
refused the App's credential, the process SHALL log the reason and exit with status 1, so that its
supervisor starts it again. A server error (a 5xx), a request timeout (a 408) or a rate limit SHALL
count as no answer. GitHub refuses the credential where it does not accept the App's key or will not
mint it a token.

#### Scenario: A refused App credential at start exits 1

- **WHEN** GitHub refuses the App's credential as `igor serve` starts
- **THEN** the process logs that GitHub refused the credential and exits with status 1, not 78

#### Scenario: A start check GitHub did not answer is not a refusal

- **WHEN** `igor serve` starts while GitHub does not answer `surface-adapter`'s start check that
  the App can act on the lore repository
- **THEN** it exits with status 1, not 78

#### Scenario: A rate limit or a server error at a start check exits 1

- **WHEN** GitHub answers a start check with a 5xx, a 408, a 429, or a 403 that it marks as a rate
  limit, by a `retry-after` header, by `x-ratelimit-remaining: 0` or in its message
- **THEN** the process exits with status 1, not 78

#### Scenario: A fault in the App's setup that GitHub reports is a refusal

- **WHEN** GitHub accepts the App's key as `igor serve` starts, and answers that the App is not
  installed on a repository its role works, or lacks a permission it needs
- **THEN** the process exits with status 78

### Requirement: The shipped systemd unit restarts a crash and leaves a refusal down

The systemd unit this repository ships SHALL set `Restart=on-failure`, `RestartSec=60s`, and
`RestartPreventExitStatus=78` naming no other status, so that systemd restarts a crash or an exit
1 after 60 seconds, leaves a refusal down with the unit failed, and leaves a clean exit down with
the unit inactive.

#### Scenario: systemd does not restart a refusal

- **WHEN** `igor serve`, run by the shipped unit, exits with status 78
- **THEN** systemd does not restart it
- **AND** the unit shows as failed, and its journal holds the reason Igor logged

#### Scenario: systemd retries an exit 1 slowly

- **WHEN** `igor serve`, run by the shipped unit, exits with status 1 at each start because GitHub
  refuses the App's credential
- **THEN** systemd starts it again 60 seconds after each exit, and its start-rate limit does not
  stop the unit

#### Scenario: A clean exit is not restarted

- **WHEN** `igor serve`, run by the shipped unit, exits with status 0
- **THEN** systemd does not restart it, and the unit shows as inactive, not failed

### Requirement: Under the shipped compose file, a failed start waits before it exits

The shipped compose file SHALL set `restart: unless-stopped` and `IGOR_REFUSAL_WAIT=1` on each
Igor's service. A *failed start* is an exit that a start check makes, with status 78 or 1. Where
`IGOR_REFUSAL_WAIT` is `1`, a failed start SHALL log its reason and then wait 60 seconds before it
exits. An exit on an uncaught error SHALL NOT wait.

#### Scenario: Compose retries a refusal slowly

- **WHEN** `igor serve`, run by the shipped compose file, refuses to start each time compose
  starts it
- **THEN** each attempt, the first and every later one, logs its reason and waits 60 seconds
  before it exits with status 78
- **AND** compose restarts it after each exit, and `docker compose logs` holds every attempt's
  reason

#### Scenario: Compose retries a start GitHub refused slowly

- **WHEN** `igor serve`, run by the shipped compose file, exits with status 1 at each start
  because GitHub refuses the App's credential
- **THEN** each attempt waits 60 seconds before it exits with status 1

#### Scenario: Under the shipped unit a refusal exits without waiting

- **WHEN** `igor serve`, run by the shipped unit, which does not set `IGOR_REFUSAL_WAIT`, refuses
  to start
- **THEN** the process exits with status 78 as soon as it has logged the reason

#### Scenario: A crash does not wait

- **WHEN** a process under the shipped compose file has begun its first cycle, and an uncaught
  error ends it
- **THEN** it exits without waiting

### Requirement: A stop signal ends a failed start's wait

A stop signal during a failed start's wait SHALL end the wait at once. The process SHALL then
exit with the status a serving process gives the same signal, not with the failed start's
status.

#### Scenario: A stop signal ends the wait

- **WHEN** a container under the shipped compose file is waiting after a refusal, and an operator
  runs `docker compose stop`
- **THEN** the process exits at once, without waiting out the 60 seconds, and its exit status is
  the one a running `igor serve` ends with when the same command stops it, not 78

### Requirement: Every open condition is listed, role given or not

`igor conditions` SHALL take an optional role, and SHALL list every open condition, whatever scope
it stops, whether or not a role is given. The role SHALL NOT change which conditions are listed. It
sets the identity the command reads the execution log under, as `surface-adapter`'s *`igor
conditions` acts as a role's App only when given the role* says.

#### Scenario: A role-scoped stop is visible to somebody who did not know which role

- **WHEN** a condition stops one role of several, and a person runs `igor conditions` with no
  argument
- **THEN** the listing holds that condition, with its cure key, the role it stops, and what a
  person would fix to cure it

#### Scenario: Given a role, the command still lists every role's conditions

- **WHEN** one condition stops the role `backend` and another stops a second role, and a user with
  no `gh` login runs `igor conditions backend` on the host of `backend`'s Igor, with that Igor's App
  credentials in the command's environment
- **THEN** the command lists both conditions

### Requirement: The listing holds a refused credential this machine lacks

Where a seat's refused-credential condition is open in the execution log, and the machine running
`igor conditions` cannot read that seat's token or resolves a different one, the listing SHALL hold
the condition and say which of the two it is.

#### Scenario: A seat's refused credential is listed whatever this machine resolves

- **WHEN** the execution log holds an open `seat:<id>:credential`, and `igor conditions` runs on a
  machine that cannot read that seat's token, or that resolves a different one for it
- **THEN** the listing holds the condition, and says either that this machine could not check the
  credential, or that it resolves a credential other than the refused one, and that the condition
  is closed for an Igor that uses this other credential

### Requirement: The cycle report and the budget follow the credential this machine resolves

A condition on a seat's refused credential is closed for an Igor that uses another credential for the
seat. The cycle report and budget reporting SHALL leave it out where the machine resolves a
different credential. Where the machine cannot read the
seat's token, they SHALL name the condition and say that this machine could not check the credential.

#### Scenario: A refused credential this machine cannot read is still named

- **WHEN** `seat:bob:credential` is open, and the machine that runs `igor serve` and `igor budget`
  cannot read `bob`'s token
- **THEN** the cycle report and `bob`'s line in `igor budget` each name `seat:bob:credential` and
  say that this machine could not check the credential

#### Scenario: A refused credential this machine has replaced is left out

- **WHEN** `seat:bob:credential` is open, and the machine that runs `igor serve` and `igor budget`
  resolves for `bob` a credential other than the refused one
- **THEN** neither the cycle report nor `igor budget` names `seat:bob:credential`

### Requirement: The reports of open conditions share one read

The cycle report, the listing of `igor conditions` and budget reporting SHALL take the open
conditions from one shared read of the execution log. The cycle report alone adds one that the log
lacks: a condition on the Igor's App credential, which the running process knows of itself. Where
the read fails, each SHALL say that it could not tell which conditions are open, and SHALL NOT say
that none is. Making a report SHALL change no condition.

#### Scenario: Nothing open reads as nothing open

- **WHEN** the execution log can be read, and no condition is open
- **THEN** the listing says that none is open

#### Scenario: A log that cannot be read is not reported as nothing open

- **WHEN** GitHub does not answer the read of the execution log
- **THEN** the cycle report, the listing and `igor budget` each say that they could not tell which
  conditions are open

#### Scenario: Reading changes nothing

- **WHEN** an operator reads the listing
- **THEN** every condition is in the state it was in, with the same recurrence count and the
  same cooldown

### Requirement: The listing shows each condition as its kind defines it

For each open condition, the listing of `igor conditions` SHALL show its cure key, what it stops or
keeps out of use, or that it does neither, what a person would fix to cure it, its recurrence count
where its kind keeps one, and the event that clears it. It SHALL show each as the requirement that
defines the condition's kind says.

#### Scenario: A read-cleared condition says which seat it keeps out of use

- **WHEN** `seat:bob:decrypt` is open, a read-cleared condition under #171's *A failed decryption
  opens `seat:<id>:decrypt` on the seat*
- **THEN** the listing says that the condition keeps `bob` out of use for every Igor and stops no
  role by itself, and that a lore read that decrypts the seat's file, or finds it removed,
  clears it
- **AND** it shows no probe time

#### Scenario: A condition that stops nothing says so

- **WHEN** `seats:filename` is open, a read-cleared condition under #171's *A malformed seat file's
  condition quotes nothing from it*
- **THEN** the listing says that the condition stops no role and keeps no seat out of use, and that
  a lore read that finds a seat id in the name of every seat file clears it

#### Scenario: A condition that a probe item clears says so

- **WHEN** the condition `role:dev:commands`, which stops the role `dev`, is open because the
  role's last 3 runs were each refused a command that its `commands` does not allow
- **THEN** the listing shows a count of 3, and says that an item let through as a probe clears the
  condition if the model answers its run and the run is refused no command

#### Scenario: A refused App credential says a minted token clears it

- **WHEN** a condition on the Igor's refused GitHub App credential is open
- **THEN** the listing shows no probe time, and says a token minted again clears it

### Requirement: The listing shows a probe's time as when its cooldown passes

For a seat's refused credential, the listing of `igor conditions` SHALL show the time of its next
test, as #143's *An open credential condition's next test may be a seat probe* defines it. For any
other condition that clears by a probe item, it SHALL show the instant the condition's cooldown
passes, when that probe can first run, unchanged until the condition clears or a new cooldown
starts.

#### Scenario: The listing says when the probe's cooldown passes

- **WHEN** an open `role:dev:commands`, which a probe item clears, is listed
- **THEN** the listing shows the instant the condition's cooldown passes
- **AND** it shows the same instant once the cooldown has passed, while the probe is still to run,
  is running, or has run without hitting the fault again and is not yet judged

#### Scenario: A seat's refused credential shows what budget reporting shows

- **WHEN** a seat's refused-credential condition is open, its cooldown has not passed, and this
  machine resolves the credential that was refused
- **THEN** the listing shows the same count of refusals and the same time of its next test that
  budget reporting prints for it

### Requirement: The listing says when it cannot tell a next test's time

The time of a seat's next test depends on the usage readings in the capacity log. Where `igor conditions` cannot read that
log, the listing SHALL hold the seat's refused-credential condition, and SHALL say that it could not
tell the time of its next test.

#### Scenario: A capacity log that cannot be read leaves the time unknown

- **WHEN** a seat's refused-credential condition is open, and `igor conditions` can read the
  execution log but not the capacity log
- **THEN** the listing holds the condition, and says that it could not tell the time of its next test
