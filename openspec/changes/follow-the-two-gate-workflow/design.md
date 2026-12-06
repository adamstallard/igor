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

Each of these is open. Where the specs hold one option until the owner chooses, the bullet
says which.

- **A run that cannot write its record.** Held in the specs for now: the run pushes
  nothing, and the Igor posts its handoff on the item as after any run that fails before it
  publishes. `work-triage` then defers the item, so the worker does not run again until a
  person answers the handoff. The other options: post the handoff and keep the item a
  candidate, which runs the worker again each cycle; or release it in silence and retry.
- **How a later cycle's texts pass a step such as pull request #153's signing.** #153 has a
  model step write the description and the reply from goals files that the worker leaves
  in its outbox. Those files do not outlive the run, so a later cycle, which has the
  transcript alone, has nothing for that step to write from. The options: the run writes
  and signs both texts before its push and stores them, and a later cycle only verifies
  them; the later cycle runs the writing step again from the transcript; or a run finished
  later always gets task 14.12's lines, which say that the text could not be published.
  The specs hold none of the three: they state only that the words pass the same steps.
- **A mention's read that waits for the requester's share.** Held in the specs for now: the
  wait is silent. `directed-interaction` tells a mention that waits for a share that it
  waits. Pull request #143, which is open, would have a share free only when a window
  resets, which can take a week. The options: stay silent; post `directed-interaction`'s
  line; or reply first and read later.
- **A finish under a stuck condition, where the words must pass a model step.** Held in the
  specs for now: the finish skips the step and writes task 14.12's lines. A finish under a
  condition on the instance skips its archive step in the same way (`stuck-conditions`, *A
  finish leaves out what an open condition says is broken*). The other option is that the
  finish waits for the condition to clear.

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
