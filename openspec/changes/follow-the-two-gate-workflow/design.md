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

- **Unmeasured: the error for a repository without draft pull requests** (task 1.4). The
  design assumes GitHub refuses the creation with a validation error whose message names
  draft pull requests. If the error cannot be told from other refusals, task 13.39 builds no
  special handling: a refused draft then fails the run as any failed publish does. Every
  first pull request of a two-phase role is a draft, so no two-phase role, whatever its
  `allow` lists, can then work a repository without drafts. Opening the pull request ready
  after a draft is refused for any reason is a choice pull request #189 puts to this
  project's owner; this change does not make that retry.

### Choices the owner has not made

Each choice names the answer this change's author recommends. Until the owner chooses, the
specs hold what each bullet says they hold.

- **What a resumed run writes without the worker's text.** Before a run pushes, it writes a
  record that holds the commit it is about to push, the kind of run, and the identifier of
  each review or mention it answers. The record holds nothing a worker wrote. A run can be
  resumed on a later cycle for two reasons: its consistency read (spec-check's read of the
  change against the other specs) had to wait for budget, or its process was killed. A
  resumed run of either kind cannot write what an unbroken run writes. It lacks the worker's
  summary for the pull request's body. It also lacks the worker's account for the Igor's
  reply on the pull request, which says what changed and names each path the phase-one
  filter kept out of the commit. The specs settle only a killed run's body: it opens with
  the line of task 14.8, which says the description may not cover the run's last push. They
  do not settle a killed run's reply, or anything for a run whose read waited for budget.
  - Recommended: the resumed run takes the worker's text from the run's transcript on the
    state branch. Body and reply are then complete. The cost is that the transcript is read
    back and published, so the open changes that redact or withhold what the state branch
    holds (#216, #217, #220) must each cover that use.
  - Otherwise every resumed run writes a reduced body and reply. No transcript is read back,
    but every run whose read waited for budget, which is common, publishes no summary.
- **A review that arrives while a run waits to be finished, where finishing adds a
  commit.** This concerns a killed run only. The specs have the later cycle finish such a
  run first and act afterwards on a review that arrived meanwhile. A review is current only
  while nothing but merges of the base has landed since it was submitted. At phase two (the
  implementation), finishing can add the commit that archives the OpenSpec change, and that
  commit makes a change request submitted meanwhile no longer current, so it starts no
  revision. The specs say what happens only where finishing adds no commit.
  - Recommended: the loop asks the review's author to review again and says why in the pull
    request's body, as it already does for an approval that the commit recording a
    consistency read made no longer current. The reviewer must repeat the request.
  - Or the finishing cycle skips the archive step where a review arrived meanwhile. The
    review stays current, and the revision's run archives. The pull request is unarchived
    for one more round.
  - Or the cycle acts on the review first, and the revision's run also does the steps the
    killed run left undone. This reverses the order the specs now have, and one run then
    answers for two.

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
- **Without `openspec`, spec-check's script records no read of a change that builds on
  another** (tasks 15.1 to 15.3). Measured on 2026-12-05 with `openspec` taken off the
  `PATH`, on this change, whose proposal has `Builds on:` lines. `spec_check.py check`, and
  `spec_check.py sign` on a staged edit, each print
  `error [stack] not run: install OpenSpec 1.16.1 or later (the openspec CLI is not on PATH)`;
  `sign` exits 1 and prints no value. Two further cases were taken from the script's source
  and not tried. Where the `openspec` it finds is older than 1.16.1, the message opens with the
  same `install OpenSpec 1.16.1 or later` and then gives the version found. For a change
  with no `Builds on:` line, `sign` prints a value that says
  `show, validate and archive not run`. The spec does not depend on either case: the loop
  treats a missing or too-old `openspec` as a script that cannot run, for every change.
