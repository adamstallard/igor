# seat-budget: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: keep one scenario for each kind of condition that a report could word wrongly, under *A seat's line names each open condition on the seat*, *The listing shows each condition as its kind defines it* and *The listing shows a probe's time as when its cooldown passes*. Keep it even where it restates what clears the kind or what the kind stops, cites an open change that defines the kind, or is repeated by that change.**
  Because: a report can say correctly what clears one kind of condition and whether it stops anything, and say both wrongly for another kind, so a scenario on one kind does not catch a fault on another.
  Evidence: `renderBudget` on `main`, given a `seat:<id>:credential` condition, says correctly that it stops the seat and that a probe clears it, and given a `seat:<id>:decrypt` condition, which stops nothing and clears on a passing read, says the same two things, both false for that kind, run on 2026-12-24, https://github.com/adamstallard/igor/blob/b4f8ac0/src/budget.ts#L1405-L1416 with the output under *Measurements of 2026-12-24* in the description of https://github.com/adamstallard/igor/pull/82; `describeCondition` on `main` says that a minted token clears a refused App credential, but does not say that a passing read clears `seat:<id>:decrypt` or that a passing check clears a sudoers condition, and once a probe's cooldown has passed, its text no longer gives the time at which the cooldown passed, run on 2026-12-24, https://github.com/adamstallard/igor/blob/b4f8ac0/src/conditions.ts#L315-L326 with the output in the same place; budget reporting once showed a stopped seat as having an unreadable credential, bug-hunter finding 1 on https://github.com/adamstallard/igor/pull/65
  Holds while: no read finds a new kind of finding in it, where a read is spec-check's consistency read of a change, and the kinds already known are the three the title lists: a restated rule, a cited open change and a repeated rule.
  Paths: openspec/specs/stuck-conditions/spec.md, openspec/specs/seat-budget/spec.md

## Rationale
- **Rationale: A seat's line names each open condition on the seat.**
  An operator debugging a seat already reads the seat's line, where budget reporting distinguishes a credential that could not be read from one the provider refused. The line names each condition separately from the others, with what clears it, because a report that merged two reasons misreported one of them.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when the reading of that seat's usage failed, bug-hunter finding 1 on adamstallard/igor#65
  Evidence: in-force `stuck-conditions`, *Reporting tells a refused credential from an unreadable one, and clears nothing*, https://github.com/adamstallard/igor/blob/b4f8ac0/openspec/specs/stuck-conditions/spec.md
- **Rationale: Only a seat's conditions appear in budget reporting.**
  `igor budget` reports what each seat has left, by seat. A stop on a role, or on the Igor's own GitHub App credential, says nothing about any seat's capacity, so it goes in `igor conditions`, whose subject is every open condition.
  Evidence: `igor budget` is described as what each seat has left, https://github.com/adamstallard/igor/blob/b4f8ac0/src/cli.ts#L696
