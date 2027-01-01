## ADDED Requirements

### Requirement: A seat's line says what clears each open condition on it

On the line of each seat it shows, budget reporting SHALL say what clears each open condition on
that seat, beside the condition's cure key. It SHALL say it as the listing of `igor conditions` does
under `stuck-conditions`' *The listing shows each condition as its kind defines it*.

#### Scenario: A seat Igor cannot decrypt says that a read clears its condition

- **WHEN** `seat:bob:decrypt` is open, and an operator runs `igor budget`
- **THEN** beside `seat:bob:decrypt`, `bob`'s line says that the condition clears when a running
  `igor serve`, not this command, reads `bob`'s file and decrypts it, or finds the file removed
