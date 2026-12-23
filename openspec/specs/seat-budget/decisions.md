# seat-budget: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A seat's line names each open condition on the seat.**
  An operator debugging a seat already reads the seat's line, where budget reporting distinguishes a credential that could not be read from one the provider refused. The line names each condition separately from the others, with what clears it, because a report that merged two reasons misreported one of them.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when the reading of that seat's usage failed, bug-hunter finding 1 on adamstallard/igor#65
  Evidence: in-force `stuck-conditions`, *Reporting tells a refused credential from an unreadable one, and clears nothing*, https://github.com/adamstallard/igor/blob/b4f8ac0/openspec/specs/stuck-conditions/spec.md
- **Rationale: Only a seat's conditions appear in budget reporting.**
  `igor budget` reports what each seat has left, by seat. A stop on a role, or on the Igor's own GitHub App credential, says nothing about any seat's capacity, so it goes in `igor conditions`, whose subject is every open condition.
  Evidence: `igor budget` is described as what each seat has left, https://github.com/adamstallard/igor/blob/b4f8ac0/src/cli.ts#L696
