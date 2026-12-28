# work-triage: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: A closed pull request brings its item back to triage.**
  Discovery brings an item back only when its `updatedAt` moves past the watermark, and closing a
  pull request moves its item's `updatedAt` only when the pull request says it closes the item.
  The close of a pull request that only mentions its item, as `Answers #n` does, would go unseen
  until something else touched the item.
  Evidence: closing an unmerged pull request saying `Closes #30` moved issue #30's `updatedAt` (measured 2026-12-05), [igor-throwaway-tests#30](https://github.com/adamstallard/igor-throwaway-tests/issues/30) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: closing an unmerged pull request saying `Answers #31` left issue #31's `updatedAt` unchanged (measured 2026-12-05), [igor-throwaway-tests#31](https://github.com/adamstallard/igor-throwaway-tests/issues/31) (igor-throwaway-tests is a private repository; its links open only for its collaborators)

- **Rationale: A search for closes starts just before the search mark.**
  GitHub may not show a change until some seconds after the time stamped on it, so a search that
  started exactly at the search mark could skip a close that shows up late. A close showed at most about 2
  seconds late, but in only ten trials in a quiet repository, so the margin is sized from the longest
  delay measured on any kind of change: 14 seconds, on a review. Ten times that, rounded up to 150 seconds,
  leaves room for delays longer than the few measured. The wide margin costs only that a search lists
  again some closes already handled.
  Evidence: a review's `updated_at` became visible 10 to 12 seconds after the review, stamped with the earlier `submitted_at` (measured 2026-12-05), [#252](https://github.com/adamstallard/igor/issues/252)
  Evidence: one GitHub App's approval of another App's pull request showed in `issues?since=` 14 seconds late, one sample accurate to about 1.5 seconds either way (measured 2026-12-12), [igor-throwaway-tests#51](https://github.com/adamstallard/igor-throwaway-tests/pull/51) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: ten unmerged closes each appeared in `pulls?state=closed&sort=updated` 0.69 to 2.07 seconds after their `closed_at`, with `updated_at` equal to `closed_at` every time, while GitHub's issue search, which the search for closes does not use, trailed by up to 6.90 seconds; ten trials in a quiet repository, polled about every 2 seconds against a `closed_at` truncated to the second, so each figure is an upper bound (measured 2026-12-05), [igor-throwaway-tests#36](https://github.com/adamstallard/igor-throwaway-tests/pull/36) to [#45](https://github.com/adamstallard/igor-throwaway-tests/pull/45) (igor-throwaway-tests is a private repository; its links open only for its collaborators)

- **Rationale: A hand-over needs no write access to answer a deferral.**
  A stranger can comment on a public repository but cannot add a label there, so a reply needs a
  check of write access and a hand-over does not. Someone with only the triage role can therefore
  restart work after a maintainer closed the Igor's pull request, which costs one run whose result
  is still reviewed.
  Evidence: in GitHub's table of repository roles, the row "Apply/dismiss labels" is allowed to the triage role and each role listed after it, and not to the read role (read 2026-12-28), [Repository roles for an organization](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
  Evidence: on a repository owned by a personal account, everyone who can add a label already has write access, since its only permission levels are the owner and collaborators, and collaborators can push (read 2026-12-28), [Permission levels for a personal account repository](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository)

- **Rationale: A run opens its pull request on a new branch.**
  The loop names an item's branch from the Igor's role and the item's number and title, so while the
  item keeps its title, every run on it asks for the same name. An earlier run's branch can still
  hold that name: closing a pull request leaves its branch in the repository, and a run can create
  its branch and then fail to open its pull request. GitHub refuses to create a branch that exists,
  so without this rule each later run on the item fails to publish, after its worker has been paid
  for, until somebody deletes the branch.
  Evidence: `branchFor` builds the name from the role, the item's number and a slug of its title, [src/execute.ts](../../../src/execute.ts)
  Evidence: GitHub deletes a head branch automatically only after its pull request is merged, [Managing the automatic deletion of branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-the-automatic-deletion-of-branches)
  Evidence: publishing on a branch left over from an earlier run fails every time with GitHub's `422 Reference already exists`, [release-a-claim-that-cannot-be-kept's design](../../changes/archive/2026-10-10-release-a-claim-that-cannot-be-kept/design.md)

- **Rationale: A close is considered each cycle until it is handled.**
  A search never finds a close from before its own start. The Igor finds such a close only when an
  update brings its item up. If the question then fails to post, the watermark passes the item, and
  nothing would bring the close back unless the record held it.
  Evidence: with only the closes a search found kept in the record, TLC finds such a close that is never asked about, [NoKeepFoundOnItem.cfg](../../changes/defer-a-closed-pull-request/model/negative/NoKeepFoundOnItem.cfg)

- **Rationale: One write saves a cycle's closes and watermark.**
  A process can die between two writes. Once a search mark or a watermark is past a close, only a
  record of the close brings its item back.
  Evidence: with the closes saved after the search mark, TLC finds a close that is never asked about after a crash between the two writes, [NoOneWriteCloses.cfg](../../changes/defer-a-closed-pull-request/model/negative/NoOneWriteCloses.cfg)
  Evidence: with the watermark saved first, TLC finds a close that is never asked about after a crash between those two writes, [NoOneWriteWatermark.cfg](../../changes/defer-a-closed-pull-request/model/negative/NoOneWriteWatermark.cfg)

- **Rationale: A save over a changed record drops no close.**
  A person can run `igor run` beside the serving process, so one process can save between another's
  read and its save. Suppose the first process saved a close with a search mark and a watermark past
  it. If the second then replaced only the closes, no record would hold that close, and no later
  search or discovery would reach it. Replacing the marks too would not be safe either: a cycle whose
  first read of the state branch got no answer would erase every close waiting there.
  Evidence: with the cycle's own closes saved, and each mark set to the later of its own and the stored one, TLC finds a close in no record that no later search or discovery reaches, [NoKeepOthersCloses.cfg](../../changes/defer-a-closed-pull-request/model/negative/NoKeepOthersCloses.cfg)
  Evidence: `readState` returns nothing for a read that failed, the same as for a file that is not there, so a cycle goes on as if the record were empty, [src/state.ts](../../../src/state.ts)
