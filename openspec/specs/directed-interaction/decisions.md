# directed-interaction: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: Authority to instruct is write access on the artifact.**
  A bot account's mention is ignored by the account's type, not by its permission read. The
  collaborator record reports an installed App's bot account as having no write access, yet the
  App writes through its installation, so the record says nothing about what the App can do.
  Evidence: on 2026-10-04 the collaborator permission endpoint on this repository returned `permission: none` and `push: false` for `dependabot[bot]` and `github-actions[bot]`, two installed Apps, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4)
- **Rationale: An answer to a question the Igor asked may be acted on.**
  A reply chooses an option in a comment that mentions the Igor, not by ticking a checkbox in the
  description. Who ticked a box shows only in GraphQL's edit history, while the mentions source
  lists comments over REST, where each one names the author whose write access the Igor checks.
  Evidence: GitHub reports who edited a description only through GraphQL's `userContentEdits`, [GitHub's GraphQL reference](https://docs.github.com/en/graphql/reference/interfaces#comment)
