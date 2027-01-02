## ADDED Requirements

### Requirement: A seat's line names each open condition on it

On the line of each seat it shows, budget reporting SHALL name each open condition on that seat by
its cure key, and say beside the key whether the condition stops the seat and what clears the
condition. `igor budget` and `igor conditions` SHALL say the same of what clears a condition, as
*The listing shows each condition as its kind defines it* in `stuck-conditions` has it.

#### Scenario: A refused credential is named as stopping its seat

- **WHEN** `seat:bob:credential` is already open, its cooldown has not passed, and an operator runs
  `igor budget`
- **THEN** `bob`'s line names `seat:bob:credential`, says that it stops the seat, and says what
  clears it

#### Scenario: A condition whose probe is due is named as not stopping its seat

- **WHEN** `seat:bob:credential` is already open, its cooldown has passed with no probe under way,
  so that its probe is due, and an operator runs `igor budget`
- **THEN** `bob`'s line names `seat:bob:credential`, says that it does not stop
  the seat now, since the seat has to take the probe, and says what clears it

#### Scenario: A seat Igor cannot decrypt says that a read clears its condition

- **WHEN** `seat:bob:decrypt` is already open, and an operator runs `igor budget`
- **THEN** beside `seat:bob:decrypt`, `bob`'s line says that the condition clears when a running
  `igor serve`, not this command, reads `bob`'s file and decrypts it, or finds the file removed

### Requirement: A stop on a role or an App is not in the budget

Budget reporting SHALL NOT show a condition on a role or on an Igor's GitHub App credential.

#### Scenario: A stop on a role or on the App credential is not in the budget

- **WHEN** a condition stops a role, or an Igor's own GitHub App credential
- **THEN** budget reporting is unchanged by it
