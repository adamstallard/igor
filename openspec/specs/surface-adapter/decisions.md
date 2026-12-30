# surface-adapter: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A tracker adapter reads whether a party may write to a repository.**
  The permission endpoint's `permission` string reports `admin` for an admin and `write` for a
  maintainer, so comparing it to `"write"` would exclude admins, who have the most authority.
  The adapter therefore reads `user.permissions.push`, which is true for an admin.
  The adapter asks with a GitHub App's installation token, and GitHub fills in the field for such a
  token too: `true` for a collaborator whose access is write and no higher, `false` for a
  non-collaborator.
  Evidence: measured against the live collaborator permission endpoint, [c8a9ac8](https://github.com/adamstallard/igor/commit/c8a9ac8)
  Evidence: two reads of the collaborator permission endpoint with the igor-generalist App's installation token: on 2026-12-19 a collaborator on adamstallard/shared-skills with only write access came back with `permission: write`, `role_name: write` and `user.permissions.push: true`, and on 2026-12-13 the non-collaborator `octocat` on adamstallard/igor-throwaway-tests came back with every entry of `user.permissions` false, [152e387](https://github.com/adamstallard/igor/commit/152e3871)
