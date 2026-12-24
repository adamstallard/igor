# lore-review: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: Reconciliation opens nothing to report a quiet proposal.**
  A comment on a pull request is posted through GitHub's issues endpoint, so the template might seem
  to need `issues: write`, which would also let the job open issues. It does not:
  `pull-requests: write` governs a comment on a pull request.
  Evidence: a workflow holding only `contents: write` and `pull-requests: write` posted the nudge on a private repository, measured with the template on 2026-10-12, [31a5ddad](https://github.com/adamstallard/igor/commit/31a5ddad)
- **Rationale: A nudge is recognized by its content, not its author.**
  Whoever runs reconciliation posts the nudge under their own account, the merge-triggered job or a
  person, so matching on one account would miss a nudge that another posted, and the proposal would get
  a second one. A nudge starts with a marker, a hidden line holding the day the proposal went quiet, and
  anyone who can comment can post a comment that starts with one. Reconciliation then takes that comment for its nudge: it
  posts none for that quiet spell, so the assignees miss one reminder, and its stale line gives the day
  the marker names. New activity starts another quiet spell, which gets a nudge of its own.
  Evidence: the merge-triggered job posted the nudge as `github-actions[bot]`, measured on 2026-10-12, [31a5ddad](https://github.com/adamstallard/igor/commit/31a5ddad)
  Evidence: a run by a person posts through `gh` with that person's own login, [src/gh.ts](../../../src/gh.ts)
- **Rationale: A nudge is not activity on the proposal.**
  A proposal nudged within the window looks active by its date. Reconciliation still finds it, with
  one read of the repository's comments. The read starts at the oldest `updated_at` among the open
  pull requests inside the window. A nudge moves its pull request's `updated_at` to the instant the
  nudge was posted, so the read may start at that very instant, and it has to include comments posted
  then.
  Evidence: `issues/comments?since=2026-09-21T10:19:47Z` on this repository returned the comment last updated at that instant, [comment 5758914255](https://github.com/adamstallard/igor/pull/81#issuecomment-5758914255)
  Evidence: a run started one minute after its nudge posted nothing and still reported the proposal as quiet, on a private repository with the template's permissions alone, measured on 2026-10-12, [31a5ddad](https://github.com/adamstallard/igor/commit/31a5ddad)
- **Rationale: A second nudge needs a new quiet spell.**
  The nudge moves the pull request's `updated_at`. If GitHub set it even a second after the comment's
  `created_at`, the nudge alone would count as later activity, and an unanswered proposal would be
  nudged once every window. GitHub sets the two equal, so requiring activity strictly later than the
  last nudge is enough.
  Evidence: a nudged pull request's `updated_at` equalled the nudge's `created_at` to the second, from both the pulls and the issues endpoints, measured on 2026-10-12, [31a5ddad](https://github.com/adamstallard/igor/commit/31a5ddad)
  Evidence: `updated_at` equals the last comment's `created_at` where that comment is the last activity, [#62](https://github.com/adamstallard/igor/issues/62)
