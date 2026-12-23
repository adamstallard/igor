## ADDED Requirements

### Requirement: An open condition never ends a running service

`igor serve` SHALL NOT exit because a condition is open. It SHALL go on polling, and state in each
cycle's report, the summary it logs for the cycle, which scopes are stopped, the cure key of each
open condition, and what would cure that condition. Staying up SHALL change nothing about how a
condition clears: each clears as the requirement defining its kind says.

#### Scenario: A condition on the Igor's own credential leaves the service running

- **WHEN** a condition naming the Igor's own credential is open
- **THEN** the service goes on polling
- **AND** each cycle's report names the cure key and what would cure it

#### Scenario: A stopped role leaves the service running

- **WHEN** a condition of a kind that clears by a probe stops the role this process serves
- **THEN** the service goes on running its cycles and takes no new item for the role, except
  that each time the condition's probe is due it lets one item through as the probe, as *A
  condition clears by not recurring, and a probe is what observes that* requires
- **AND** each cycle's report names the cure key and what would cure it

#### Scenario: Every seat stopped leaves the service running

- **WHEN** a condition has stopped each seat the role this process serves could spend from
- **THEN** the service goes on polling, and each cycle's report names those cure keys and what
  would cure each

#### Scenario: A cure made while the service runs is picked up without a restart

- **WHEN** a condition stops a role because a tool its `commands` need is missing on the server,
  and a person installs the tool while the service runs
- **THEN** the service takes work again once its probe finds the fix

#### Scenario: A process that cannot rewrite its serving record still stops

- **WHEN** a condition on the Igor's own credential is open, and GitHub's refusal of that
  credential fails the process's writes of its serving record for the time after which
  `role-process`'s *A serving process that cannot rewrite its record stops its workers* has the
  process stop its workers and exit
- **THEN** the process stops its workers and exits as that requirement says
- **AND** this requirement does not forbid that exit, whose cause is the unwritten record and
  not the open condition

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

A *start check* is a check that a requirement says refuses a start, run before `igor serve`'s
first cycle or, where that requirement says so, before its first model call. A failing start
check SHALL log the reason and exit with status 78, a *refusal*, unless a requirement gives the
failure status 1, as *A start failed by an outage or a refused credential exits 1* does. Nothing
else SHALL exit with status 78.

#### Scenario: A bad setup still refuses to start

- **WHEN** a process starts for the first time with a configuration that fails validation
- **THEN** it logs which check failed and exits with status 78 before its first cycle

#### Scenario: A crash is restarted

- **WHEN** a running `igor serve` ends on an uncaught error
- **THEN** its exit status is not 78, which the shipped supervisors restart

#### Scenario: A configuration error raised while running is not a refusal

- **WHEN** an error of a kind a startup check also raises, such as a configuration error, ends
  `igor serve` while it runs, raised by anything but a check that refuses a start
- **THEN** its exit status is not 78

#### Scenario: A configuration refused at a cycle is not a refusal

- **WHEN** a running process rereads a file it read at start, and the reread fails a check that
  refuses a start
- **THEN** the process does not exit, and the failure is handled as the requirement making the
  reread says

#### Scenario: A start that falls back to a configuration that passed is not a refusal

- **WHEN** a process restarts after its configuration came to fail validation, and a requirement
  has it start instead on a configuration that passed before
- **THEN** it does not exit with status 78, and starts on that configuration

#### Scenario: A check that runs before the first model call is still a refusal

- **WHEN** the check of *Igor confirms its skills load before its first model call*, a
  requirement of the open change #174 (`pinned-skills`), fails before the first model call,
  after the first cycle has begun
- **THEN** the process exits with status 78

#### Scenario: A start another requirement ends with status 1 is not a refusal

- **WHEN** the serving record disappears while a starting process watches it, the one case in
  which `role-process`'s *A starting process refuses to start beside a live process of its role*
  has the process exit with status 1
- **THEN** the process exits with status 1, not 78, and the exit is not a refusal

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
Igor's service. With it set, a *failed start* SHALL log its reason, wait as *A failed start's
wait doubles, up to 30 minutes* says, then exit with its status. A failed start is a refusal, or
an exit to which *A start failed by an outage or a refused credential exits 1* gives status 1.
A crash SHALL NOT wait.

#### Scenario: Compose retries a refusal more slowly each time

- **WHEN** `igor serve`, run by the shipped compose file, refuses to start each time compose
  starts it
- **THEN** each attempt logs its reason, and waits longer than the one before it, before it
  exits with status 78
- **AND** compose restarts it after each exit, and `docker compose logs` holds every attempt's
  reason

#### Scenario: Compose retries a start GitHub refused slowly

- **WHEN** `igor serve`, run by the shipped compose file, exits with status 1 at each start
  because GitHub refuses the App's credential
- **THEN** each attempt waits longer than the one before it, at most 30 minutes, before it exits
  with status 1

#### Scenario: A crash during a start check's window does not wait

- **WHEN** a process under the shipped compose file has begun its first cycle, has not yet run
  #174's check, and ends on an uncaught error
- **THEN** it exits without waiting

#### Scenario: A takeover GitHub does not answer waits

- **WHEN** `igor serve`, run by the shipped compose file, exits with status 1 at start because
  GitHub does not answer the write by which, under #242, a starting process takes over its
  role's serving record, which is a start check GitHub did not answer
- **THEN** it waits as a refusal does before it exits

#### Scenario: Under the shipped unit a refusal exits without waiting

- **WHEN** `igor serve`, run by the shipped unit, which does not set `IGOR_REFUSAL_WAIT`, refuses
  to start
- **THEN** the process exits with status 78 as soon as it has logged the reason

#### Scenario: An exit 1 that is not a failed start does not wait

- **WHEN** a process under the shipped compose file exits with status 1 at start because the
  serving record it watched disappeared
- **THEN** it exits without waiting

### Requirement: A failed start's wait doubles, up to 30 minutes

Under the shipped compose file, a failed start's wait SHALL last 30 seconds at the first failed
start in a row and twice as long at each further one, up to 30 minutes. The count of failed
starts in a row SHALL be kept when the container restarts and lost when it is recreated. A
start that passes every start check SHALL reset the count. A stop signal SHALL end the wait at
once.

#### Scenario: A first refusal waits 30 seconds

- **WHEN** a container under the shipped compose file refuses a start, after a start that passed
- **THEN** the process waits 30 seconds after logging its reason, then exits with status 78

#### Scenario: The wait doubles until it reaches 30 minutes

- **WHEN** a container under the shipped compose file refuses its second, its third and its
  seventh start in a row
- **THEN** the process waits 60 seconds at the second, 120 seconds at the third, and 30 minutes
  at the seventh, where doubling alone would give 32

#### Scenario: A start that passes resets the wait

- **WHEN** a container under the shipped compose file has refused three starts in a row, and
  the next start passes every check
- **THEN** a later refusal of that container waits as long as a first refusal does

#### Scenario: The count of failed starts is kept off every volume

- **WHEN** a container under the shipped compose file has refused twice in a row, and the
  operator removes it and creates it again, its volumes kept
- **THEN** the new container's first refusal waits as long as a first refusal does

#### Scenario: A stop signal ends the wait

- **WHEN** a container under the shipped compose file is waiting after a refusal, and an operator
  runs `docker compose stop`
- **THEN** the process stops at once, without waiting out the interval, and exits as it does on
  a stop signal at any other time
- **AND** the refusal still counts as a failed start in a row

### Requirement: Every open condition is listed, role given or not

`igor conditions` SHALL take an optional role, and SHALL list every open condition, whatever
scope it stops, whether or not a role is given. Given no role, it SHALL read the execution log
with the person's own `gh` login. Given a role, it SHALL read the execution log as that role's
GitHub App, with the credentials `igor run` uses for that role.

#### Scenario: A role-scoped stop is visible to somebody who did not know which role

- **WHEN** a condition stops one role of several, and a person runs `igor conditions` with no
  argument
- **THEN** the listing holds that condition, with its cure key, the role it stops, and what a
  person would fix to cure it

#### Scenario: Given a role, the command still lists every role's conditions

- **WHEN** one condition stops the role `backend` and another stops a second role, and `igor
  conditions backend` is run on the host of `backend`'s Igor by the user its service runs as,
  who has no `gh` login
- **THEN** the command reads the execution log as `backend`'s GitHub App, needing no `gh` login,
  and lists both conditions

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

#### Scenario: A refused App credential says a minted token clears it

- **WHEN** a condition on the Igor's refused GitHub App credential is open
- **THEN** the listing shows no probe time, and says a token minted again clears it

#### Scenario: A sudoers condition says a passing check clears it

- **WHEN** the condition `instance:dev@host-a:sudoers` is open, for the role `dev` on the host
  `host-a`, of the kind #175 defines in *A sudoers condition clears only on a passing check at a
  cycle's start*
- **THEN** the listing shows its count and no probe time, and says a passing check at the start
  of a cycle on `host-a` clears it

#### Scenario: A seat's refused credential shows what budget reporting shows

- **WHEN** a seat's refused-credential condition is open
- **THEN** the listing shows the same count and probe time that budget reporting prints for it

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
