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
- **Rationale: A person with write access can have an Igor file an issue.**
  This entry covers the rule that no copied `@` notifies anybody, which keeps the people a
  request names from being pinged by an issue they did not ask for. Each copied `@` is followed
  by U+200B, a zero-width space, rather than wrapped in a code span, which a backtick or blank
  line in the copied words would end early. `&#64;name`
  still mentions, since GitHub decodes the entity first. The accepted cost is that the hidden
  character copies with the text, so a literal search for `@name` misses the issue.
  Evidence: on 2026-12-05 in adamstallard/igor-throwaway-tests, `&#64;name` rendered a mention link and recorded a `mentioned` event, [issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23); `@`, U+200B and the name rendered as plain text with no `mentioned` event, [issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830); that form, posted by the igor-generalist App, notified nobody, whereas the App's plain `@` on issue 27 notified within about 20 seconds, [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28)
