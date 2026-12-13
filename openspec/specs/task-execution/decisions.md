# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A flagged two-phase run's reply names no path left out of its commit.**
  A flag exists to keep a run's sensitive material unpublished, and in a two-phase run it can
  come as late as the fix round, after the first worker and the consistency read. #150 therefore
  holds the run's first worker's transcript, its left-out paths, the read's report and the
  opening of its pull request until the run ends, so that the flag, once known, decides each of
  them. Naming the left-out paths in the run's reply is one of those writes, and a path can name
  sensitive material as a transcript can, so a flagged run's reply gives only their number.
  #150's `two-phase-workflow` record argues the hold itself, including why a run whose held store
  keeps nothing, such as a flagged run under `igor run`, starts over instead of resuming.
  Evidence: #150 at 9be5a113 wrote a run's transcript to the state branch before the run ended, before its fix round could flag it, https://github.com/adamstallard/igor/blob/9be5a113ef1fb0abdcd6362e85bfddef4dc2089d/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md#L1656
