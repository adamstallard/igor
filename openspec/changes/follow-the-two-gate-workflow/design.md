## Open Questions

### Facts still to measure

- **Unmeasured: one review per author** (task 1.2). The design assumes that
  `latestOpinionatedReviews` returns one decisive review per author, and that the field omits
  comment-only and dismissed reviews. If it does not, task 3.1 reads the reviews from REST
  instead and keeps each author's latest decisive one. Task 1.2 also checks `commit { oid }`,
  and that fact alone is measured, under *Measured* below.
- **Unmeasured: the cost of review data in discovery** (task 3.4). Task 3.4 records the
  figures before and after, and the owner decides from them. The fallback reads reviews only for
  an Igor's own open artifacts, in a second request.

## Measured

- **An App's installation token may mark a draft pull request ready** (task 7.5). On
  2026-12-05 the `igor-generalist` App ran GraphQL's `markPullRequestReadyForReview` on draft
  pull request [igor-throwaway-tests#26](https://github.com/adamstallard/igor-throwaway-tests/pull/26),
  and the timeline shows a `ReadyForReviewEvent` by that App. A person had opened that draft,
  not the App, so the App needed only its write access to the repository. The design takes
  it that the App may mark a draft it opened itself ready too, which was not tried.
- **A review's `commit { oid }` names the commit it was submitted against** (task 1.2). Measured
  on 2026-12-05 on [igor-throwaway-tests#34](https://github.com/adamstallard/igor-throwaway-tests/pull/34).
  The same test does not show that `latestOpinionatedReviews` leaves out a comment-only review:
  after a comment-only review by the pull request's author, the field's `totalCount` was 0, but
  `latestReviews` was empty as well, so the review may be missing because it is the author's
  own and not because it is comment-only. Nothing was measured about one review per author or about dismissed reviews.
