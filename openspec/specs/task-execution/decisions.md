# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A flagged two-phase run's reply names no path left out of its commit.**
  A flag exists to keep a run's sensitive material unpublished, and in a two-phase run it can
  come as late as the fix round, after the first worker and the consistency read. #150 therefore
  holds the run's publishing steps, the reply that names the paths left out of its commit among
  them, until the run ends, so that the flag, once known, decides each of them. Giving a flagged
  run's reply the number of left-out paths, not their names, still tells its reader the commit
  is incomplete. #150's `two-phase-workflow` record argues the hold itself, and why a run whose
  held store keeps nothing starts over instead of resuming. A flagged run under `igor run` keeps
  nothing there, by `graceful-handoff`'s *Under igor run a flagged run keeps nothing in #150's
  held store*, so it starts over.
  Evidence: #150 at 9be5a113 wrote a run's transcript to the state branch before the run ended, before its fix round could flag it, https://github.com/adamstallard/igor/blob/9be5a113ef1fb0abdcd6362e85bfddef4dc2089d/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md#L1656
