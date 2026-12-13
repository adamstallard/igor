# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A flagged two-phase run names no changed path it left out of its commit.**
  A flag exists to keep a run's sensitive material unpublished, and in a two-phase run it can
  come as late as the fix round, after the first worker and the consistency read. #150 therefore
  holds the run's publishing steps, among them the reply on the pull request and the pull
  request's body that name the paths left out of its commit, until the run ends, so that the flag, once known, decides whether and in what form each is published. Giving a flagged
  run's reply and body the number of left-out paths, not their names, still tells their reader
  the commit is incomplete. #150's `two-phase-workflow` record argues the hold itself, including why a run that
  cannot finish in the process that started it publishes none of these steps and starts over.
  Evidence: #150 at 9be5a113 wrote a run's transcript to the state branch before the run ended, before its fix round could flag it, https://github.com/adamstallard/igor/blob/9be5a113ef1fb0abdcd6362e85bfddef4dc2089d/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md#L1656
  Evidence: #150's record at d67454be argues the hold and the start-over, https://github.com/adamstallard/igor/blob/d67454be1b79a8b0a297145bcf08f2eab5a795ec/openspec/specs/two-phase-workflow/decisions.md#L74
