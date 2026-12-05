# work-triage: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: A closed pull request brings its item back to triage.**
  Discovery brings an item back only when its `updatedAt` moves past the watermark, and closing a
  pull request moves its item's `updatedAt` only when the pull request says it closes the item.
  The close of a pull request that only mentions its item, as `Answers #n` does, would go unseen
  until something else touched the item.
  Evidence: closing an unmerged pull request saying `Closes #30` moved issue #30's `updatedAt` (measured 2026-12-05), [igor-throwaway-tests#30](https://github.com/adamstallard/igor-throwaway-tests/issues/30)
  Evidence: closing an unmerged pull request saying `Answers #31` left issue #31's `updatedAt` unchanged (measured 2026-12-05), [igor-throwaway-tests#31](https://github.com/adamstallard/igor-throwaway-tests/issues/31)

- **Rationale: A restarted item does not publish onto a closed pull request's branch.**
  The loop names an item's branch the same way on every run, and a closed pull request leaves its
  branch in the repository. Without this rule a restarted run fails to publish every cycle.
  Evidence: GitHub's API refuses to create a reference that already exists, answering 422, [Create a reference](https://docs.github.com/en/rest/git/refs#create-a-reference)
