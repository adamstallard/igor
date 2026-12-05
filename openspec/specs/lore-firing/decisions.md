# lore-firing: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: The Igor sets an answer's authority from its author's access.**
  The Igor reads the commenter's permission with its own App installation token, so it needs no
  person's credential: GitHub serves its endpoint for a collaborator's permission to installation
  tokens under the Metadata read permission every App holds.
  Evidence: [GitHub's permissions required for GitHub Apps, Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps?apiVersion=2022-11-28#repository-permissions-for-metadata)
- **Rationale: A branch search that fails is named as not searched.**
  The Igor runs the skill's Python script in its own process. igor's container image installs
  Python for the scripts of the skills a worker loads, but a host set up by hand may lack it, and
  then a search must say the branch was not read rather than report it as empty.
  Evidence: [the image's Dockerfile in igor PR #192](https://github.com/adamstallard/igor/blob/deploy-image/Dockerfile)
