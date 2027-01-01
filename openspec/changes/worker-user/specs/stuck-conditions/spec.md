## ADDED Requirements

### Requirement: A failed worker spawn is a condition on its instance

Under `igor serve`, each *failed spawn* (`task-execution`'s *A refused sudo fails the run*) SHALL be
recorded under `instance:<role>@<host>:sudoers`, `<host>` being the system's host name. A role's
*instance* is its `igor serve` processes on one host; a condition on it SHALL stop new items only
for that instance, and the stop SHALL name the worker user's sudoers line and the host. Each run row
of an `igor serve` SHALL name its instance.

#### Scenario: A recurring spawn failure stops only its instance

- **WHEN** role `dev`'s `igor serve` on `host-a` has as many failed spawns in a row as the
  configured recurrence threshold
- **THEN** a condition opens on `instance:dev@host-a:sudoers`, `dev`'s `igor serve` on `host-a`
  takes no new item, every other role goes on taking items, and the stop names the host `host-a` and
  the sudoers line for `igor-worker-dev`
- **AND** `igor serve` does not exit
- **AND** an `igor run` of `dev` is not stopped by it

#### Scenario: An open condition is rebuilt after a restart

- **WHEN** an instance's sudoers condition is open and its `igor serve` restarts
- **THEN** while the sudoers line is still broken, the isolation check refuses the start with
  status 78, as any bad setup does, and no cycle runs until a person fixes the line and starts it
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

#### Scenario: Clean runs between two failures keep the count from growing

- **WHEN** an instance's spawn fails once, the instance then runs items whose workers start
  and answer, and a later spawn fails once more
- **THEN** the clean runs, each naming the instance, count as runs that did not meet the
  condition, so the two failures are not a recurrence in a row

### Requirement: A sudoers condition clears only on a passing check at a cycle's start

While its *sudoers condition*, the one on `instance:<role>@<host>:sudoers`, is open, an instance
SHALL check at the start of each cycle, before taking any item, that Igor's program starts as the
worker user. The condition SHALL clear only when that check passes, never by a probe item, an
exception to *A condition clears by not recurring, and a probe is what observes that*.

#### Scenario: A passing check clears the condition at a cycle's start

- **WHEN** an instance's sudoers condition is open, its sudoers line has been fixed, and the
  instance starts its next cycle
- **THEN** its check passes, and the condition clears before the instance takes an item, with no
  cooldown waited

### Requirement: A sudoers condition has no cooldown

A sudoers condition SHALL have no cooldown. This is an exception to *No recurrence count or cooldown
is fixed here*, whose cooldown grows with each recurrence, and to #228's *A row that starts a
cooldown is its occurrence row*, under which that row starts one.

#### Scenario: A refused check keeps the condition open

- **WHEN** an instance's sudoers condition has been open for longer than the cooldown other
  conditions wait, and the instance's check at a cycle's start is refused
- **THEN** the condition stays open, and the instance takes no new item and no probe item

### Requirement: A cycle-start check is logged only where it clears the condition

Where the check at a cycle's start clears a sudoers condition, the instance SHALL append a condition
row whose `kind` is `check`, naming the condition's key and recording the condition as not met.
Where that check is refused, the condition SHALL stay open, and the refusal SHALL NOT count as an
occurrence or be logged.

#### Scenario: A clearing check appends one row

- **WHEN** a cycle-start check clears the condition on role `dev`'s instance on `host-a`
- **THEN** the instance appends one condition row, whose `kind` is `check` and which names the key
  `instance:dev@host-a:sudoers`

#### Scenario: A refused cycle-start check appends nothing

- **WHEN** an instance's sudoers condition is open, and its check at a cycle's start is refused
- **THEN** the instance appends no row for the refused check
