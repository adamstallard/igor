## ADDED Requirements

### Requirement: A failed worker spawn is a condition on its instance

Under `igor serve`, each refused check that `task-execution` counts as a failed spawn SHALL be
recorded under `instance:<role>@<host>:sudoers`, `<host>` being the system's host name. A role's
*instance* is its `igor serve` processes on one host; a condition on it SHALL stop new items only
for that instance. Each run row of an `igor serve` SHALL name its instance, and a clean run sets its
count of refused checks to zero. The stop SHALL name the worker user's sudoers line and the host.

#### Scenario: A recurring spawn failure stops only its instance

- **WHEN** role `dev`'s `igor serve` on `host-a` has its check before a spawn refused as many times
  in a row as #101's recurrence threshold
- **THEN** a condition opens on `instance:dev@host-a:sudoers`, `dev`'s `igor serve` on `host-a`
  takes no new item, every other role goes on taking items, and the stop names the host `host-a` and
  the sudoers line for `igor-worker-dev`
- **AND** `igor serve` does not exit
- **AND** an `igor run` of `dev` is not stopped by it

#### Scenario: An open condition is rebuilt after a restart

- **WHEN** the condition on an instance is open and its `igor serve` restarts
- **THEN** while the sudoers line is still broken, the start check's
  `sudo -n -u igor-worker-<role> true` refuses the start with status 78, and no cycle runs
- **AND** once the line is fixed and the process starts, the condition, rebuilt from the
  execution log as every condition is, clears at the first cycle's check, before the instance
  takes an item

#### Scenario: One host's broken sudoers line stops only that host

- **WHEN** failed spawns on `host-a`, whose sudoers line is broken, are recorded under
  `instance:dev@host-a:sudoers`, and role `dev`'s `igor serve` is then stopped there and started on
  `host-b`, whose line works
- **THEN** on `host-b` it takes items, even while the condition on `host-a`'s instance is open
- **AND** `host-b`'s clean runs and passing checks neither end `host-a`'s count nor clear that
  condition

#### Scenario: An igor run's rows leave the count alone

- **WHEN** an `igor run` of role `dev` runs items between two failed spawns of `dev`'s
  `igor serve`
- **THEN** its run rows name no instance, so they neither count as failures nor end the
  instance's recurrence in a row

#### Scenario: A first spawn failure stops nothing

- **WHEN** an instance's check before a spawn of its worker is refused once
- **THEN** the failure is recorded under the instance's cure key, and the instance goes on taking
  items

#### Scenario: A refused check counts as a spawn failure does

- **WHEN** an instance's check before a later `claude -p` in its worker's tree is refused
- **THEN** the run fails, and the refusal is recorded under the instance's cure key

#### Scenario: A worker that exits non-zero is not a spawn failure

- **WHEN** an instance's worker starts and later exits with a non-zero status
- **THEN** nothing is recorded under the instance's cure key

#### Scenario: Clean runs between two failures keep the count from growing

- **WHEN** an instance's spawn fails once, the instance then runs items with clean spawns, and a
  later spawn fails once more
- **THEN** the clean runs, each naming the instance, count as runs that did not meet the
  condition, so the two failures are not a recurrence in a row

### Requirement: A sudoers condition clears only on a passing check at a cycle's start

While the condition on an instance is open, the instance SHALL run its `sudo -n -u <worker user>
true` check at the start of each cycle, before taking any item. The condition SHALL clear only when
that check passes, never by a probe item, an exception to *A condition clears by not recurring, and
a probe is what observes that*.

#### Scenario: A passing check clears the condition at a cycle's start

- **WHEN** the condition on an instance is open, its sudoers line has been fixed, and the
  instance starts its next cycle
- **THEN** its check passes, and the condition clears before the instance takes an item, with no
  cooldown waited

### Requirement: A sudoers condition has no cooldown

A condition on an instance SHALL have no cooldown, whatever row opens it. This is an exception to
*No recurrence count or cooldown is fixed here*, whose cooldown grows with each recurrence, and to
#228's *A row that starts a cooldown is its occurrence row*, under which that row starts one.

#### Scenario: A refused check keeps the condition open

- **WHEN** the condition on an instance has been open for longer than the cooldown other
  conditions wait, and the instance's check at a cycle's start is refused
- **THEN** the condition stays open, and the instance takes no new item and no probe item

### Requirement: A cycle-start check is logged only where it clears the condition

Where the check at a cycle's start clears the condition on an instance, the instance SHALL append a
condition row whose `kind` is `check`, naming the condition's key, recording the condition as not
met, and carrying an identifier of its own, which #228 requires of every `check` row. A refused
check there SHALL keep the condition open, SHALL NOT count
as an occurrence and SHALL append nothing.

#### Scenario: A clearing check appends one row

- **WHEN** a cycle-start check clears the condition on role `dev`'s instance on `host-a`
- **THEN** the instance appends one condition row, whose `kind` is `check` and which names the key
  `instance:dev@host-a:sudoers`

#### Scenario: A refused cycle-start check appends nothing

- **WHEN** the condition on an instance is open, and its check at a cycle's start is refused
- **THEN** no row is appended to the execution log
