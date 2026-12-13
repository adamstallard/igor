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
