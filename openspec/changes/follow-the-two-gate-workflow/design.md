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

- **How the hold after a failed record write is kept.** `work-triage` in force defers a
  handed-back item only where the failure was the item's. Where the cause is the Igor's
  own setup, it leaves the item a candidate, since deferring that item would not spare the
  next one. A state branch that refuses writes is such a cause, and the deferral record is
  itself a file on that branch. Held in the specs for now: the item is held back whatever
  the cause, and the process keeps the deferral record in memory when the state branch
  refuses that write too. Memory is lost at a restart and is not shared, so a restarted
  process, or another process of the role, can run the item one more time before it
  holds the item as well. The other options: accept that the worker runs again on every
  cycle; or find the hold from the handoff comment on the item, as the loop already finds
  its own question on a merged specification by a fixed line in its comment.
- **A run whose text a publishing step refuses before the push.** The section below says
  what such a step is. Held in the specs for now: the run pushes nothing and has failed
  before it published. The other options: the run pushes all the same and writes task
  14.12's line for the refused text, as a later cycle does; or it pushes nothing where the
  description is refused, and pushes with that line where the reply is.
- **A fix round refused after its read was admitted.** This concerns a mention's run. Its
  requester's `requester_share` of a usage window can admit the consistency read and then
  refuse the fix round. The loop then discards the read with the fix round, and a later
  cycle makes the read again against the same share. Where the read alone uses up that
  share of each window, the mention is never answered. Held in the specs for now: nothing
  prevents it. The other option: a read that is admitted is admitted with its fix round.

## What a change that adds a publishing step has to provide

No change in force gives a role's publishing a step that can refuse text, so the
requirements on stored text apply to no role yet. Pull request #153, which is open,
proposes one: a model step that writes and signs the description and the reply. For a run
finished by a later cycle to publish signed text, #153 has to provide these:

- a step that runs on the description and on the reply inside the function task 13.38
  adds, which `runItem` calls before it writes the record and pushes, so that both texts
  are stored before the record;
- redaction before signing in that step: a stored text that is redacted after it was
  signed, on its way to the state branch, no longer passes its check;
- for a mention's run on a two-phase artifact, the files #153 calls goals, in which the
  worker says what each text must cover, for the reply and for the description, as #153
  has a revision's worker write them;
- a check of a stored text that makes no model call, which a later cycle runs before it
  publishes the text;
- where that check fails on a later cycle, no return of the text to a model step, no record
  of the item as failed and no handoff, since this change then writes task 14.12's line and
  goes on to the review request;
- an exception, in its rule that the description is exactly one signed span and in its
  rule that a description is rewritten and signed again, for task 14.12's line, which is
  written unsigned where that span would be;
- lists of the texts the loop writes without signing that include the texts of tasks 14.7
  to 14.12, the HTML comment at the top of the body that holds the record's commit, a
  read's findings, and the three other texts *Text a run wrote is shown in a body as text*
  names;
- the stuck-condition keys under which its check cannot run.

Three other open pull requests touch the same function. #216's check that no line of a
more private answer is published is a second step that can refuse text, and has to provide
the same for its check. #189 can run the worker a second time after a failed check of its
own; that second run has to end before the function returns, so that the texts stored are
those of the last run whose changes are pushed. #190 refuses a description that holds the
marker it puts before its evidence section; that test has to run inside the function.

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
