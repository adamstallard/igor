# lore-firing: constraints, rejected alternatives and rationale

## Rejected

- **Rejected: A salt or keyed hash for the question hashes in a handback record.**
  Facing: a reader of the state branch could learn a short, predictable question by hashing
  likely questions.
  Lost because: no hash sits on a branch less private, by visibility level, than its question's
  repository: a question about a repository more private than the lore repository keeps its hash on
  the host, and `visibility-guard`, the capability #220 adds, which must archive before this change,
  never works a private repository through a public lore store,
  [igor PR #220's *A private repository is never worked through a public lore store*](https://github.com/adamstallard/igor/pull/220).
  Instead: the record keeps each question's plain hash, and accepts that a private lore
  repository's readers can see hashes of questions about private repositories they cannot read,
    the trade-off every visibility comparison in igor makes by comparing levels, not readers.
  Paths: src/handoff.ts

## Rationale

- **Rationale: The Igor sets an answer's authority from its author's access.**
  The Igor reads the commenter's permission with its own App installation token, so it needs no
  person's credential: GitHub serves its endpoint for a collaborator's permission to installation
  tokens under the Metadata read permission every App holds.
  Evidence: [GitHub's permissions required for GitHub Apps, Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps?apiVersion=2022-11-28#repository-permissions-for-metadata)
- **Rationale: A branch search that fails is named as not searched.**
  The Igor runs the inquisitor skill's Python script `branch-search` in the Igor's own process,
  not the worker's, and the deployment guide's
  prerequisites list Node but not Python, so a host set up by the guide may lack it. A search
  must then say the branch was not read rather than report it as empty.
  Evidence: [the deployment guide's prerequisites](../../../docs/deployment.md)
- **Rationale: An Igor runs its worker's lore searches.**
  The inquisitor skill's scripts search with credentials, and a worker holds none but its seat's
  token, a model-provider credential that reads no repository, while its Bash runs only its role's `commands`. So the Igor runs the scripts with its own
  credentials and hands the worker their results.
  Evidence: [`allowedTools` built from `role.commands` in `src/execute.ts`](../../../src/execute.ts)
  Evidence: [task-execution's *The worker is given an explicit environment holding no credential but its seat's*](../task-execution/spec.md)
- **Rationale: A Linear item takes its work repository's visibility as a destination and stays private as a source.**
    What a run may see is bounded by where its output is published. A Linear item's run publishes
  its pull request, and the comments on it, in its work repository, so what the run is shown or
  given, what its handback asks and what its line check compares with take that repository's
  visibility; the handback asks no more than the run may see. The item's own words count as
  private, since a Linear workspace is closed to non-members, so a file holding them goes to no
  public branch.
  Evidence: [lore-firing's *The item's repository is where its work runs*](spec.md)
  Evidence: decision 16 of [igor #247](https://github.com/adamstallard/igor/issues/247), settled on 2026-12-05 by the orchestrating session, the agent session that coordinates the repository's open changes for its owner
