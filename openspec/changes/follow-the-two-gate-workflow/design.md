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

- **Whether a failed record write stops the role.** Held in the specs for now: each item is
  deferred by itself, so every further item costs a whole worker run before it is deferred,
  and no stuck condition can open, since conditions are rebuilt from the log that cannot be
  written. The other options: the first record write that fails for a reason other than a
  lost race stops the role's new runs, in the process's memory, until a state-branch write
  lands, and the cycle's report says so; or the cycle's report says that record writes are failing, and nothing stops.
- **Which failed writes need a person.** Held in the specs for now: any failed write of the
  record defers the item until its handoff is answered, a write that lost four races or got
  no answer from the code host included. The other option: a write that got no answer is
  tried again as a lost race is, and a write that failed only in those two ways discards
  the run and leaves the item a candidate, so that only a write the state branch refuses for another reason, such as a
  permission, defers it.
- **`igor run` and a deferral kept in memory.** Every `igor run` is a new process, so while
  the deferral record cannot be written each invocation runs the item's worker again. Held
  in the specs for now: that is accepted. The other options: under `igor run` the deferral is
  found from the handoff comment on the item; or `igor run` takes no item of a two-phase
  role while the state branch refuses its writes.
- **An item whose run failed at its publishing step.** The next section says what such a
  step is. Where it refuses a text, or cannot be run, the run pushes nothing. A step that
  cannot be run is a fault of the Igor's setup, so `work-triage` leaves the item a
  candidate and its worker runs again each cycle. Held in the specs for now: nothing
  prevents that, in either case. The other options:
  defer the item as after a failed record write; or have the change that adds the step
  open a stuck condition where its step cannot run.
- **A second worker run whose text the publishing step refuses.** Pull request #189 has the
  loop run the worker a second time after a failed check, and keeps the first run's work
  where the second run cannot be published. Held in the specs for now: a refused
  text of the last run pushes neither run's work. The other option: the step also runs on
  the first run's texts, and a refused text of the second run falls back to the first
  run's commit and texts.
- **A second wait for one mention.** `directed-interaction` posts each of its two waiting
  replies once for a mention. A mention that waited before its run started therefore gets
  no word when its read waits later. Held in the specs for now: that second wait is silent.
  The other options: count only replies posted since the run's push; or post again
  whenever the stated hour has passed, which gives a second word only for a seat.
- **A fix round that a seat refuses after its read.** For `conversation_share` and
  `requester_share`, one admission covers a read, its fix round and the read after it.
  For a seat it does not. Held in the specs for
  now: a seat can admit the read and refuse the fix round, and the read is then discarded
  and made again. The other options: the gate admits the three together on the seat too;
  or the loop keeps the read's findings and resumes at the fix round.

## What a change that adds a publishing step has to provide

No change in force gives a role's publishing a step that can refuse text, so the
requirements on stored text apply to no role yet. Pull request #153, which is open,
proposes one: a model step that writes and signs the description and the reply. For a run
finished by a later cycle to publish signed text, #153 has to provide these:

- a step that runs on the description and on the reply inside the function that task
  13.38 adds. `runItem` calls that function before it writes the record and pushes. #153
  also signs each commit and can refuse one, which changes what is pushed, so the step
  has to run once that is over for every commit of the run: the stored texts then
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
- the stuck-condition keys under which its check cannot run.

Three other open pull requests touch the same function. #216's check that no line of a
more private answer is published is a second step that can refuse text, and has to provide
the same for its check. #189 can run the worker a second time after a failed check of its
own; that second run has to end before the function returns, so that the texts stored are
those of the last run whose changes are pushed. #190 puts a marker and a table heading before the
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
