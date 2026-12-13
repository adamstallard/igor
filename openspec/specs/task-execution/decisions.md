# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A two-phase run publishes nothing until it ends unflagged.**
  A flag exists to keep a run's sensitive material unpublished, and a flag can come from any
  worker run, including a two-phase run's fix round, after its first worker and its consistency
  read. #150 as proposed writes the first worker's transcript, the paths left out of its commit
  and the read's report to the state branch, and opens the pull request, as soon as the first
  worker and the read finish, so that a run cut short can resume from them. All of that is out
  before a flag in the fix round, so only holding those writes until the run ends unflagged keeps
  the guarantee whole. Without them on the state branch there is nothing to resume from, so a
  run cut short starts over.
  Evidence: #150 as proposed writes a run's transcript to the state branch before the run ends, so that a resumed run can read it, https://github.com/adamstallard/igor/blob/9be5a113ef1fb0abdcd6362e85bfddef4dc2089d/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md#L1656
