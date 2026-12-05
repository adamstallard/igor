# lore-firing: constraints, rejected alternatives and rationale

## Rejected

- **Rejected: Skills declaring scripts safe for a worker to run, with a read-only lore snapshot.**
  Facing: a worker running the inquisitor skill needs lore and questions-branch search.
  Lost because: a worker's Bash runs only its role's `commands`, and the Igor already holds the
  lore checkout and the run's scope, so a snapshot would hand the worker what igor otherwise keeps
  from it, [`allowedTools` built from `role.commands` in `src/execute.ts`](../../../src/execute.ts).
  Instead: the Igor runs every search for its worker over `igor lore-search`.
  Paths: src/execute.ts
- **Rejected: A salt or keyed hash for the question hashes in a handback record.**
  Facing: a reader of the state branch could learn a short, predictable question by hashing
  likely questions.
  Lost because: such a hash reveals only a question the handback comment already shows, to an audience no wider by visibility: the comment sits on an item of a repository a role works,
  the hash on the lore repository's state branch, and `visibility-guard` never works a private
  repository through a public lore store, [igor PR #220's *A private repository is never worked through a public lore store*](https://github.com/adamstallard/igor/pull/220).
  Instead: the record keeps each question's plain hash.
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
