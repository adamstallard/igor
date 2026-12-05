# work-triage: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: A closed pull request brings its item back to triage.**
  Discovery brings an item back only when its `updatedAt` moves past the watermark, and closing a
  pull request moves its item's `updatedAt` only when the pull request says it closes the item.
  The close of a pull request that only mentions its item, as `Answers #n` does, would go unseen
  until something else touched the item. The search for closes reaches 120 seconds back past its
  last recorded time, because GitHub can show a change only seconds after the time stamped on it,
  so a search that starts at the newest time it has seen can skip a change that shows up late.
  The delay was measured on a review, whose `updated_at` showed the earlier `submitted_at` but
  appeared 10 to 12 seconds later; a close's delay has not been measured, and the 120 seconds
  leave ten times the review's.
  Evidence: closing an unmerged pull request saying `Closes #30` moved issue #30's `updatedAt` (measured 2026-12-05), [igor-throwaway-tests#30](https://github.com/adamstallard/igor-throwaway-tests/issues/30)
  Evidence: closing an unmerged pull request saying `Answers #31` left issue #31's `updatedAt` unchanged (measured 2026-12-05), [igor-throwaway-tests#31](https://github.com/adamstallard/igor-throwaway-tests/issues/31)
  Evidence: a review's `updated_at` became visible 10 to 12 seconds after the review, stamped with the earlier `submitted_at` (measured 2026-12-05), [igor-throwaway-tests#35](https://github.com/adamstallard/igor-throwaway-tests/pull/35), filed as [#252](https://github.com/adamstallard/igor/issues/252)

- **Rationale: A restarted item does not publish onto a closed pull request's branch.**
  The loop names an item's branch from the Igor's role and the item's number and title, so a
  restarted run whose item keeps its title asks for the closed pull request's branch name, and
  closing a pull request leaves its branch in the repository. Without this rule such a run fails
  to publish in every cycle, because GitHub refuses to create a branch that exists.
  Evidence: `branchFor` builds the name from the role, the item's number and a slug of its title, [src/execute.ts](../../../src/execute.ts)
  Evidence: GitHub deletes a head branch automatically only after its pull request is merged, [Managing the automatic deletion of branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-the-automatic-deletion-of-branches)
  Evidence: GitHub's API refuses to create a reference that already exists, answering 422, [Create a reference](https://docs.github.com/en/rest/git/refs#create-a-reference)
