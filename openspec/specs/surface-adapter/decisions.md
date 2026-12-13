# surface-adapter: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A tracker adapter reads whether a party may write to a repository.**
  The permission endpoint's `permission` string reports `admin` for an admin and `write` for a
  maintainer, so comparing it to `"write"` would exclude admins, who have the most authority.
  The adapter therefore reads `user.permissions.push`, which is true for an admin.
  Evidence: measured against the live collaborator permission endpoint, [c8a9ac8](https://github.com/adamstallard/igor/commit/c8a9ac8)
  Evidence: on 2026-12-05 an App installation token read `permission: admin` from that endpoint for an admin, which shows an installation token can call the endpoint; `user.permissions.push` was not recorded then, [igor-throwaway-tests#29](https://github.com/adamstallard/igor-throwaway-tests/issues/29) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
- **Rationale: A mention is found by reading the repositories, not by search.**
  GitHub's `mentions:` search qualifier takes a user, and an App's bot account is not one: a
  search for `mentions:<slug>[bot]` finds nothing. Whether `mentions:<slug>` finds people's
  mentions of an App with no user of that name was not measured; reading the repositories
  does not depend on it.
  Evidence: on 2026-10-04 `mentions:dependabot[bot]` and `mentions:github-actions[bot]` returned 0 results, against 3.9 million for `mentions:dependabot`, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4); the qualifier is defined for a user, [GitHub's search documentation](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests#search-by-a-user-thats-mentioned-within-an-issue-or-pull-request)
- **Rationale: A tracker adapter opens an issue.**
  The adapter writes U+200B after each `@` in an issue it opens, so that a name the issue quotes
  notifies nobody, and does so inside code too, since a backtick or blank line in quoted words
  could end a code span early. An `@` inside a URL or right after a letter, digit, `.`, `-` or `_`
  stays as written, so a reader can copy the URL or an address such as `git@github.com`; GitHub
  read neither as a mention. A package scope such as `@types/node` gets U+200B too, since it has the
  shape of a team mention, `@org/team`; `mention-work`'s design.md lists what would let it stay
  as written.
  Evidence: on 2026-12-13 in adamstallard/igor-throwaway-tests, the igor-generalist App opened issue 53 with `@`, U+200B and a name in its body, which recorded no `mentioned` event and notified nobody, and issue 54 with the bare name, which recorded a `mentioned` event and notified that account with reason `mention` about 20 seconds later (igor-throwaway-tests is a private repository; its links open only for its collaborators), [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53), [issue 54](https://github.com/adamstallard/igor-throwaway-tests/issues/54)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 55 of igor-throwaway-tests naming an account only in `https://example.com/@<name>/post` and in `build@<name>`, which recorded no `mentioned` event and notified nobody, [issue 55](https://github.com/adamstallard/igor-throwaway-tests/issues/55)
  Evidence: GitHub mentions a team written `@org/team`, [GitHub's basic writing and formatting syntax](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#mentioning-people-and-teams)
