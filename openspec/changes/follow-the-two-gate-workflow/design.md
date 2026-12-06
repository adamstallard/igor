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
specs say nothing on the first, third and fourth, and on the second they require findings in
a body that the finishing cycle has no way to supply.

- **A transcript or record that cannot be written before the push.** A run writes its
  worker's transcript and then its record to the state branch before it pushes. The specs do
  not say what the run does where either write fails.
  - Recommended: the run does not push, and ends as a run whose publish failed does. The
    next cycle takes the item again. The cost: a state branch that cannot be written then holds
    up publishing, and under the rules in force today a failed write to the state branch
    never does that.
  - Otherwise the run pushes without a record. A kill later in that same run then leaves
    pushed work that no cycle finishes: no reply and no review request.
- **The read's findings where a run is killed after its read and before its body.** The
  cycle that finishes such a run makes no read, and the worker's transcript holds nothing of
  the read. The body it writes therefore lacks the read's findings and the counts of pull
  requests and issues the read was not given, which the specs require in a body.
  - Recommended: the read's run writes its report to the state branch before the commit that
    records the read, and the finishing cycle takes the findings from there, as it takes the
    worker's words from the transcript.
  - Or the finishing cycle runs the read again, which costs a model call for a read already
    recorded.
  - Or the body says that the read's findings are not shown.
- **Whose share a read spends after a mention's run.** The change `directed-interaction`
  bounds what answering mentions may spend, for the role and for one requester. The read,
  the fix round and the archive step that follow a mention's run are runs of their own for
  the budget gate, and the specs do not say whether they count against those bounds, or what
  the requester is told where a bound is reached between the push and the read.
  - Recommended: they count, since the mention started them, and a read that waits for the
    bound waits in silence as a read that waits for a seat does.
  - Otherwise they spend as a worker's run on the item does, outside both bounds.
- **A role that signs what it publishes.** Under pull request #153, a role whose `skills`
  setting lists `prose` may publish only text that a signing pass has signed. Words read back from a transcript are
  unsigned, and a cycle that resumes or finishes a run has no model step to sign them.
  - Recommended: such a cycle runs #153's signing steps on the words from the transcript.
    Each step is a model call the budget gate may refuse, so the finish gains places to
    wait, and where signing fails the body and reply fall back to the lines for a run cut
    short.
  - Or a role that lists `prose` always gets those lines on a resumed run, and never the
    worker's words.
  - Or #153 is changed to count words read back from a transcript among the words the
    code quotes, which its signing pass leaves unsigned.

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
