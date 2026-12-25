## ADDED Requirements

### Requirement: An open condition never ends a running service

`igor serve` SHALL NOT exit because a condition is open. It SHALL go on polling, and state in each
cycle's report, the summary it logs for the cycle, which scopes are stopped, the cure key of each
open condition, and what would cure that condition. Staying up SHALL change nothing about how a
condition clears: each clears as the requirement defining its kind says. Where a process
has stopped its workers because it cannot rewrite its serving record (#242), each cycle's report
SHALL be one line.

#### Scenario: A condition on the Igor's own credential leaves the service running

- **WHEN** a condition on the Igor's own GitHub App credential is open, and the process has not
  stopped its workers over a serving record it cannot rewrite
- **THEN** the service goes on polling
- **AND** each cycle's report names the cure key and what would cure it, even where GitHub also
  refused the write that would have recorded the condition in the execution log

#### Scenario: A process that cannot rewrite its serving record logs one line

- **WHEN** a process has stopped its workers because it cannot rewrite its serving record, a file
  on the state branch, where the execution log that conditions are rebuilt from is kept too
- **THEN** each cycle's report is only the one line that `role-process`'s *A stopped process logs
  why at each cycle* requires, and does not list the open conditions

#### Scenario: A stopped role leaves the service running

- **WHEN** a condition of a kind that clears by a probe stops the role this process serves
- **THEN** the service goes on running its cycles and takes no new item for the role, except
  that each time the condition's probe is due it lets one item through as the probe, as *A
  condition clears by not recurring, and a probe is what observes that* requires
- **AND** each cycle's report says that the role is stopped, and names the condition's cure
  key and what would cure the condition

#### Scenario: Every seat stopped leaves the service running

- **WHEN** a condition has stopped each seat the role this process serves could spend from
- **THEN** the service goes on polling, and each cycle's report names those cure keys and what
  would cure each

#### Scenario: A cure made while the service runs is picked up without a restart

- **WHEN** a condition stops a role because a tool its `commands` need is missing on the server,
  and a person installs the tool while the service runs
- **THEN** the service takes work again once its probe finds the fix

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

A *start check* is a check that a requirement says refuses a start of `igor serve` or of `igor
run`. It runs before the command's first cycle or, where the requirement making the check
says so, before the command's first model call. Where one fails, the process SHALL log the
reason and exit with status 78, which is a *refusal*, unless a requirement gives the failure
status 1, as *A start failed by an outage or a refused credential exits 1* does. Nothing else
SHALL exit with status 78.

#### Scenario: A bad setup still refuses to start

- **WHEN** `igor serve` or `igor run` starts for the first time on its host, so that no
  configuration of its has passed before, with a configuration that fails validation
- **THEN** it logs which check failed and exits with status 78 before its first cycle

#### Scenario: A crash is restarted

- **WHEN** a running `igor serve` ends on an uncaught error
- **THEN** its exit status is not 78, which the shipped supervisors restart

#### Scenario: A configuration error raised while running is not a refusal

- **WHEN** an error of a kind a startup check also raises, such as a configuration error, ends
  `igor serve` while it runs, raised by anything but a check that refuses a start
- **THEN** its exit status is not 78

### Requirement: A start failed by an outage or a refused credential exits 1

Where a start check fails because GitHub or the model provider did not answer, or because GitHub
refused the App's credential, the process SHALL log the reason and exit with status 1. Its
supervisor then starts it again, and a later start passes once the outage is over or a person
has replaced the credential. Such an exit is not a *refusal*: in this capability that word
means only a start's exit with status 78.

#### Scenario: A refused App credential at start exits 1

- **WHEN** GitHub refuses the App's credential as `igor serve` starts
- **THEN** the process logs that GitHub refused the credential and exits with status 1, not 78

#### Scenario: A start check GitHub did not answer is not a refusal

- **WHEN** `igor serve` starts while GitHub does not answer `surface-adapter`'s start check that
  the App can act on the lore repository
- **THEN** it exits with status 1, not 78

#### Scenario: A start check the model provider did not answer is not a refusal

- **WHEN** a check that refuses a start makes a model call, and the model provider does not
  answer it
- **THEN** the process exits with status 1, not 78

#### Scenario: A rate limit or a server error at a start check exits 1

- **WHEN** GitHub or the model provider answers a start check with a server error (a 5xx), a
  request timeout (a 408) or a rate limit (a 429, or from GitHub also a 403 whose message says
  "rate limit")
- **THEN** the process exits with status 1, not 78, because an answer of that kind counts as no
  answer

### Requirement: The shipped systemd unit restarts a crash and leaves a refusal down

The systemd unit this repository ships SHALL set `Restart=on-failure`, `RestartSec=30s`, and
`RestartPreventExitStatus=78` naming no other status, so that systemd restarts a crash or an exit
1 after 30 seconds, leaves a refusal down with the unit failed, and leaves a clean exit down with
the unit inactive.

#### Scenario: systemd does not restart a refusal

- **WHEN** `igor serve`, run by the shipped unit, exits with status 78
- **THEN** systemd does not restart it
- **AND** the unit shows as failed, and its journal holds the reason Igor logged

#### Scenario: systemd retries an exit 1 slowly

- **WHEN** `igor serve`, run by the shipped unit, exits with status 1 at each start because GitHub
  refuses the App's credential
- **THEN** systemd starts it again 30 seconds after each exit, and its start-rate limit does not
  stop the unit

#### Scenario: A clean exit is not restarted

- **WHEN** `igor serve`, run by the shipped unit, exits with status 0
- **THEN** systemd does not restart it, and the unit shows as inactive, not failed

### Requirement: Under the shipped compose file, a failed start waits before it exits

The shipped compose file SHALL set `restart: unless-stopped` and `IGOR_REFUSAL_WAIT=1` on each
Igor's service. A *failed start* is a refusal, an exit with status 1 under *A start failed by
an outage or a refused credential exits 1*, or an exit with status 1 that another requirement
says counts as a failed start, as #208 does. Having logged its reason, a failed start SHALL wait
30 seconds before it exits with its status, and SHALL wait only where `IGOR_REFUSAL_WAIT` is `1`.

#### Scenario: Compose retries a refusal slowly

- **WHEN** `igor serve`, run by the shipped compose file, refuses to start each time compose
  starts it
- **THEN** each attempt, the first and every later one, logs its reason and waits 30 seconds
  before it exits with status 78
- **AND** compose restarts it after each exit, and `docker compose logs` holds every attempt's
  reason

#### Scenario: Compose retries a start GitHub refused slowly

- **WHEN** `igor serve`, run by the shipped compose file, exits with status 1 at each start
  because GitHub refuses the App's credential
- **THEN** each attempt waits 30 seconds before it exits with status 1

#### Scenario: Under the shipped unit a refusal exits without waiting

- **WHEN** `igor serve`, run by the shipped unit, which does not set `IGOR_REFUSAL_WAIT`, refuses
  to start
- **THEN** the process exits with status 78 as soon as it has logged the reason

#### Scenario: An exit 1 that is not a failed start does not wait

- **WHEN** a process under the shipped compose file exits with status 1 at start because the
  serving record it watched disappeared
- **THEN** it exits without waiting

### Requirement: A crash does not wait before it exits

A process that an uncaught error ends SHALL exit without the wait of a failed start, whether or not
`IGOR_REFUSAL_WAIT` is set.

#### Scenario: A crash before the last start check does not wait

- **WHEN** a process under the shipped compose file has begun its first cycle, and an uncaught error
  ends it before the first model call, and so before #174's check that the pinned skills load, the
  one start check made after a cycle has begun
- **THEN** it exits without waiting

### Requirement: A stop signal ends a failed start's wait

A stop signal during a failed start's wait SHALL end the wait at once. The process SHALL then
exit with the status a serving process gives the same signal, not with the failed start's
status.

#### Scenario: A stop signal ends the wait

- **WHEN** a container under the shipped compose file is waiting after a refusal, and an operator
  runs `docker compose stop`
- **THEN** the process exits at once, without waiting out the 30 seconds, and its exit status is
  the one a running `igor serve` ends with when the same command stops it, not 78

### Requirement: Every open condition is listed, role given or not

`igor conditions` SHALL take an optional role, and SHALL list every open condition, whatever
scope it stops, whether or not a role is given. The role SHALL change only the identity the
command reads the execution log under, as `surface-adapter`'s *`igor conditions` acts as a role's
App only when given the role* says.

#### Scenario: A role-scoped stop is visible to somebody who did not know which role

- **WHEN** a condition stops one role of several, and a person runs `igor conditions` with no
  argument
- **THEN** the listing holds that condition, with its cure key, the role it stops, and what a
  person would fix to cure it

#### Scenario: Given a role, the command still lists every role's conditions

- **WHEN** one condition stops the role `backend` and another stops a second role, and `igor
  conditions backend` is run on the host of `backend`'s Igor by the user its service runs as,
  who has no `gh` login
- **THEN** the command lists both conditions

#### Scenario: A token the command cannot read does not hide its seat's condition

- **WHEN** the execution log holds an open `seat:<id>:credential`, and `igor conditions` runs on
  a machine that has no access to that seat's token
- **THEN** the listing holds the condition, and says that the command could not check whether the
  seat now has a different credential from the one the provider refused

### Requirement: The listing shows each condition once and changes nothing

The listing of `igor conditions` SHALL show a condition once, however many Igors recorded
occurrences of it. It SHALL say when no condition is open, distinctly from what it says when it
cannot read the execution log. Reading the listing SHALL change nothing.

#### Scenario: One cure met by several Igors reads as one condition

- **WHEN** five Igors have each recorded an occurrence of the same cure key
- **THEN** the listing shows one condition, with one recurrence count

#### Scenario: Reading changes nothing

- **WHEN** an operator reads the listing
- **THEN** every condition is in the state it was in, with the same recurrence count and the
  same cooldown

#### Scenario: Nothing open reads as nothing open

- **WHEN** no condition is open
- **THEN** the listing says so
- **AND** what it says is distinct from what it says when it cannot read the execution log

### Requirement: The listing shows each condition as its kind defines it

For each open condition, the listing of `igor conditions` SHALL show its cure key, the scope it
stops or that it stops nothing, what a person would fix to cure it, its recurrence count where
its kind keeps one, and the event that clears it. It SHALL show each as the requirement that
defines the condition's kind says.

#### Scenario: A condition that stops nothing says so

- **WHEN** a seat's `seat:<id>:decrypt` is open, a condition of the read-cleared kind; #171
  defines that kind in *A read-cleared condition opens on a failing read and clears on a passing
  one*, and no condition of that kind stops a scope
- **THEN** the listing shows the cure key, which names the seat, says the condition stops
  nothing, shows no probe time, and says a passing read clears it

#### Scenario: A condition that a probe item clears says so

- **WHEN** the condition `role:dev:commands`, which stops the role `dev`, is open because the
  role handed 3 items in a row back to a person over the same failing command
- **THEN** the listing shows a count of 3, and says that an item let through as a probe clears the
  condition if that command does not fail for the item

#### Scenario: A refused App credential says a minted token clears it

- **WHEN** a condition on the Igor's refused GitHub App credential is open
- **THEN** the listing shows no probe time, and says a token minted again clears it

#### Scenario: A sudoers condition says a passing check clears it

- **WHEN** the condition `instance:dev@host-a:sudoers` is open, for the role `dev` on the host
  `host-a`, of the kind #175 defines in *A sudoers condition clears only on a passing check at a
  cycle's start*
- **THEN** the listing shows its count and no probe time, and says a passing check at the start
  of a cycle on `host-a` clears it

### Requirement: The listing shows a probe's time as when its cooldown passes

For a condition that clears by a probe item, the listing of `igor conditions` SHALL show when
that probe can first run: the instant the condition's cooldown passes. It SHALL show that
instant unchanged while the probe is delayed past it. For a seat's refused credential it SHALL
instead show the probe time budget reporting shows, which #143's hourly seat probe can bring
forward.

#### Scenario: The listing says when the probe's cooldown passes

- **WHEN** an open condition that clears by a probe item is listed
- **THEN** the listing shows the instant the condition's cooldown passes
- **AND** it shows the same instant after the cooldown has passed while the probe is not yet
  due, as when a probe row, #228's record of an Igor taking a probe, still holds the condition's
  scope under #228's *A probe is due once its cooldown has passed and no probe row holds the
  scope*

#### Scenario: A seat's refused credential shows what budget reporting shows

- **WHEN** a seat's refused-credential condition is open
- **THEN** the listing shows the same count of refusals and the same probe time that budget
  reporting prints for it
