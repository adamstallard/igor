# two-phase-workflow: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An approval counts on a draft and with the item untouched.**
  GitHub accepts an approving review on a draft pull request, so phase one can open its pull request as a draft
  wherever the role's `allow` has its runs open drafts, and a role that allows only `draft-pr` can use the workflow. This entry is evidence for the
  draft half of the requirement only.
  Evidence: on 2026-10-04, in `adamstallard/igor-throwaway-tests`, the App `igor-generalist` opened draft pull request #10; a person's `POST /pulls/10/reviews` with `event=APPROVE` returned `state: APPROVED`, and read back as the App, REST gave one review by a `User` with state `APPROVED` while GraphQL gave `isDraft: true` and `reviewDecision: APPROVED`, [adamstallard/igor-throwaway-tests#10](https://github.com/adamstallard/igor-throwaway-tests/pull/10)
- **Rationale: Authority is read from the code host and fails closed.**
  Write access is read from the permission endpoint's `user.permissions.push` boolean, never from
  its `permission` string, which reports `admin` for an admin and `write` for a maintainer, so
  comparing it to `"write"` would exclude the people with the most authority.
  Evidence: measured for `directed-interaction` against the live `GET /repos/{repo}/collaborators/{login}/permission` endpoint, whose response carried `permission`, a `user.permissions` map of `{admin, maintain, push, triage, pull}` and `user.role_name`, with the string reading `admin` for an admin and `write` for a maintainer, [openspec/changes/directed-interaction/proposal.md](../../changes/directed-interaction/proposal.md)
- **Rationale: A phase-one artifact says it is a specification and closes nothing.**
  A non-closing mention of an issue in an open pull request's body creates the
  `CROSS_REFERENCED_EVENT` that `inFlightFrom` reads (the adapter function that decides whether
  an issue has work in flight), so a phase-one pull request that refers to
  its issue without closing it still keeps the issue in flight. That such a reference closes
  nothing on merge is unmeasured (task 1.3), and this entry does not cover it.
  Evidence: on 2026-09-28, issue #139 carried a `CROSS_REFERENCED_EVENT` from pull request #140, which only mentions it, [adamstallard/igor#139](https://github.com/adamstallard/igor/issues/139)
- **Rationale: Phase two archives the change it implemented.**
  An Igor does the author's part of the two-phase workflow that the people who build Igor
  follow, which the spec-check skill defines. That workflow archives a change in the pull
  request that completes its implementation, to keep implemented code whose change is still
  open off the base branch. Without the archive, every implementation an Igor wrote would merge
  with its change still open, for a person to archive afterwards.
  Evidence: the workflow's own rule, in the spec-check skill's `SKILL.md` under *The two-phase workflow*, [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#the-two-phase-workflow)
