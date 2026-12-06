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

### A choice still to make

- **When a probe run's row lands.** #228 bounds how long a probe row may live, from its
  append to the run row that ends it, and treats the row as no longer live (it *lapses*) 5
  minutes past that bound. A two-phase probe run (a drafts probe's first run, or a resume for
  a read that probes the spec-check key) goes on after its worker's push to the consistency
  read, a fix round, a second read and, at phase two, the archive step, each with its own time
  limit. If the run row lands only at the end, the probe row can lapse while the run is still
  going, and a second Igor may take a probe. One choice is to write the probe's run row at the
  worker's push. That ends the probe row early, but the push comes before the loop opens the
  pull request, so the row is written before a drafts probe learns whether its draft is
  refused. The other is to have #228 lengthen its bound for a two-phase probe. This change
  makes neither choice yet.

## What a change that adds a publishing step has to provide

No change in force gives a role's publishing a step that can refuse text, so the
requirements on stored text apply to no role yet. Pull request #153, which is open,
proposes one: a model step that writes and signs the description and the reply. For a run
finished by a later cycle to publish signed text, #153 has to provide these:

- a step that runs on the description and on the reply inside the function that task
  13.38 adds. `runItem` calls that function before it writes the record and pushes. #153
  also signs each commit and can refuse one, which changes what is pushed, so the step
  has to run once the signing of a commit is over, for each commit the worker's work is committed in, in turn (a run commits the work of each start of its worker): the stored texts then
  describe the commits that are pushed;
- redaction before signing in that step: a stored text that is redacted after it was
  signed, on its way to the state branch, no longer passes its check;
- for a mention's run on a two-phase artifact, the files #153 calls goals, in which the
  worker says what each text must cover, for the reply and for the description, as #153
  has a revision's worker write them;
- a statement that a later cycle runs its check of a text, `prose verify-post`, alone and
  with no model call, and a statement of which tree and index that check uses when no
  worker's tree exists;
- where that check fails on a later cycle, no return of the text to a model step, no record
  of the item as failed and no handoff, since this change then writes task 14.12's line and
  goes on to the review request;
- an exception, in its rule that the description is exactly one signed span and in its
  rule that a description is rewritten and signed again, for task 14.12's line, which is
  written unsigned where that span would be; and a statement that neither the read's commit,
  which holds a fix round's edits, nor the archive's commit causes a stored description
  to be rewritten;
- lists of the texts the loop writes without signing, and where each sits against the
  signed span, that include the texts of tasks 14.7 to 14.12, the HTML comment at the top
  of the body that holds the record's commit, a read's findings, the three other texts
  *Text a run wrote is shown in a body as text* names, and the two replies that tell a
  mention its answer waits;
- the stuck-condition keys under which its check cannot run, and a stuck condition of
  #153's own that stops the role where #153's step cannot be run for a cause that needs
  a person, since otherwise each further item costs a worker's whole run before it is
  deferred;
- every model call it makes between the worker's end and the push, the signing of a
  commit included, passed to the budget gate as a call of the worker's start that came before it, so
  that the gate admits it as *A step's calls are admitted with the worker's run* has it;
- where a provider refuses a call of its step for a limit, a record that the seat is at
  100% of a window, as the loop records one for a worker's run that a provider refuses
  for a limit, so that the gate stops admitting calls on that seat;
- a description and a reply for a first work, written and signed before a second start
  of the worker, where #189 is in force too;
- a statement that where #153's check before a model step finds a person's stop or a
  lost claim, the run takes the path of that stop or lost claim, and the step counts
  neither as refused nor as one that cannot be run.

Three other open pull requests touch the same function. #216's check that no line of a
more private answer is published is a second step that can refuse text, and has to provide
the same for its check. #189 can run the worker a second time after a failed check of its
own. Task 13.38 has `runItem` call the function for the worker's first work before the worker
is started again, so that the first work is still published where a text of the second
is refused; #189 has to start its second worker run only after `runItem` has made that call. Of the
worker runs, only the archive step writes `follow-up-issues.md`, which it leaves in the
worker's outbox, the directory the loop reads the worker's files from. Before a second worker
start, #189 empties the outbox and writes back only the revert declarations the first run
left there: the files in which the worker declares that it reverted a change on purpose.
#189's rule, as #189 now words it, runs its checks after the archive step, a worker run that
changes the tree, and on a failed check restores the tree, empties the outbox and starts the
worker once more, with the same instructions, to fix what failed. #189 restores the tree to what
the archive step left, so it keeps the tasks that step ticked, each with its `(issue: <title>)` pointer naming an entry
in `follow-up-issues.md`, while the emptied outbox has lost that file. The second run is
given the archive prompt again but finds every task already ticked, so nothing has that second
run write `follow-up-issues.md` again. So #189 has to write the file back too, or leave the archive step out of its checks;
otherwise every pointer matches no entry, and the loop discards the archive. Where #189 writes the file back, #175's list of what the outbox may hold when a
worker starts has to name it. #190 puts a marker and a table heading before the
evidence section it adds to a body. It removes either from an unsigned summary, and sends a
signed description that holds either back to be written again; both have to happen inside
the function.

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
