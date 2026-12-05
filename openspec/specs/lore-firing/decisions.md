# lore-firing: constraints, rejected alternatives and rationale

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
