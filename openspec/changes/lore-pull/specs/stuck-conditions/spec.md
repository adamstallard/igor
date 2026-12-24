## ADDED Requirements

### Requirement: The drafts condition's cure asks for no restart

The report of the drafts condition, and the reply the Igor gives to a mention it holds back while
that condition is open, as `stuck-conditions` defines both, SHALL NOT tell the person to update the Igor's
copy of the repository holding its roles, nor to restart the Igor, because the Igor reads the
role's file again at each cycle start.

#### Scenario: The report names the cures and no restart

- **WHEN** the drafts condition is open
- **THEN** its report names the cures and asks for no restart

#### Scenario: The paused reply asks for no restart

- **WHEN** the Igor holds back a mention while the drafts condition is open
- **THEN** its reply asks neither for a restart nor for an update of the Igor's copy of the
  roles


## MODIFIED Requirements

### Requirement: A fix the process does not reread takes effect at a start

A fix to a value `igor serve` reads only as it starts SHALL leave the running process unchanged.
A fix in the process's environment SHALL take effect at the first start whose environment holds
it. A fix to a file of the lore repository SHALL reach the running process with no restart, as
`lore-pull`'s *A cycle start applies what passes and refuses what fails* says, except a raised
`workers`, which waits as `lore-pull`'s *A raised `workers` adds slots only at the next start* says.

#### Scenario: A fix in the lore repository while the service runs

- **WHEN** a person merges a fix to the lore repository while the service runs
- **THEN** the process fetches it within one poll interval and applies it at its next cycle
  start, with no restart and with no person updating the server's lore checkout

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

## REMOVED Requirements

### Requirement: The drafts condition's cure says to restart the Igor

**Reason**: The Igor reads a role's file again at each cycle start, so a cure needs no restart.

**Migration**: *The drafts condition's cure asks for no restart* replaces it.
