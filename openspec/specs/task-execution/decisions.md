# task-execution: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: The rule that a flagged run gives only a count of its paths stays in its own requirement, *A flagged run gives only a count of its paths*, which names each rule it overrides with the words "an exception to". The overridden rules in force, *A limit does not destroy what the worker already produced*, *A change is not published under a name that is not text* and *A base change is undone only where the resolution says so*, get no `MODIFIED` copy that adds the exception, though consistency reads will keep reporting that they still name paths unconditionally in their own spec. #150's two-phase rule, which the requirement also overrides, is not in force yet.**
  Because: archiving a change replaces a rule with the whole copy that change carries, which can lack an exception another change's copy added, while no archive replaces a requirement no other change copies.
  Evidence: open changes have carried whole copies of one requirement that leave out what other changes add to it: [signed-publishing at 140c50b8](https://github.com/adamstallard/igor/blob/140c50b88199beb3b7b1e88b7942f60e779c29ce/openspec/changes/signed-publishing/specs/role-config/spec.md#L83) leaves out `conversation_share` and `requester_share`, which directed-interaction adds, and lore-search's own copy [at a9a4644c](https://github.com/adamstallard/igor/blob/a9a4644c586cd66fc48ccd0a5822ac1ca6849251/openspec/changes/lore-search/specs/role-config/spec.md#L5) carried `conversation_share` without `requester_share`
  Holds while: consistency reads report nothing about the exception but the three overridden rules still naming paths unconditionally.
  Paths: openspec/specs/task-execution/spec.md

## Rationale
- **Rationale: A flagged run gives only a count of its paths.**
  A path any of a flagged run's workers chose can hold the words of the sensitive question that flagged it, so each outcome, handoff, reply or body that would name one gives a count instead.
  A flag exists to keep a run's sensitive material unpublished, and in a two-phase run it can
  come as late as the fix round, after the first worker and the consistency read. #150 therefore
  holds the run's publishing steps, among them the reply on the pull request and the pull
  request's body that name the paths left out of its commit, until the run ends, so that the flag, once known, decides whether and in what form each is published. Giving a flagged
  run's reply and body the number of left-out paths, not their names, still tells their reader
  the commit is incomplete. #150's `two-phase-workflow` record argues the hold itself, including why a run that
  cannot finish in the process that started it publishes none of these steps and starts over.
  Evidence: #150 at 9be5a113 wrote a run's transcript to the state branch before the run ended, before its fix round could flag it, https://github.com/adamstallard/igor/blob/9be5a113ef1fb0abdcd6362e85bfddef4dc2089d/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md#L1656
  Evidence: #150's record at d67454be argues the hold and the start-over, https://github.com/adamstallard/igor/blob/d67454be1b79a8b0a297145bcf08f2eab5a795ec/openspec/specs/two-phase-workflow/decisions.md#L74
