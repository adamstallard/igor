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
  special handling: a refused draft then fails the run as any failed publish does. A role whose
  `allow` lists `draft-pr` and not `pr` opens every first pull request as a draft, so in a
  repository without drafts each of its first runs then fails after a worker's whole run, and
  no condition stops the next. Opening the pull request ready
  after a draft is refused for any reason is a choice pull request #189 puts to this
  project's owner; this change does not make that retry.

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
- redaction before signing in that step: the loop redacts every text it puts in the held store, so a text
  signed before it is stored would change after its signature and no longer pass its check;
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
  signed span, that include the texts of tasks 14.9, 14.11 and 14.12, the HTML comment at the top
  of the body that holds the record's commit, a read's findings, the three other texts
  *Text a run wrote is shown in a body as text* names (a worker's reason for leaving a
  change open, an unfiled follow-up entry's title, and a discarded archive's task text), and #140's replies that tell a mention its answer waits, for one of its two shares (`conversation_share` or `requester_share`) or for a seat;
- the stuck-condition keys under which its check cannot run, and a stuck condition of
  #153's own that stops the role where #153's step cannot be run for a cause that needs
  a person, since otherwise each further item costs a worker's whole run before it is
  deferred;
- every model call it makes between the worker's end and the push, the signing of a
  commit included, passed to the budget gate as a call of the latest read, fix round or worker's run before it, so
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

## Each model step a run takes must send its completed report

A run's *completed report*, under #216's *A run is flagged when it met a category or lacks its
completed report*, is the whole report a worker writes to its outbox, marked as whole, holding
its flag. A run whose model step ends before the Igor has its step's report is flagged under
#216. #216's *Every model step of an execution counts as a worker run* (at daf99e66) has each
model step send such a report, save a step that runs a prompt fixed in Igor's code and is given
no text of the item. #150's read, fix round and archive step are each given the change, which
is text of the item, so each sends one, as does a step another change adds before a push, such
as #153's prose pass. #216's rule thus answers #153's question of which change specifies the
report of every model step after the worker (its proposal's question 4 at 140c50b8). The
read's prompt holds the read's brief and nothing else (*The read's run is a worker's run whose
prompt is the read's brief alone*), so no instruction of the role can ask the read for its
report. A change may cite only what is in force when it archives, and #216 archives after
#150, so #150 cannot name #216's rule as an exception to its own; #216 has to say how the
read's prompt asks for the report.

## A run's lifecycle

A two-phase run's record (*A run records what it still owes when it pushes its work*) is
written by more than one process: the run's own, a later cycle of the record's holder (the
host and process kind whose held store keeps the run's entry) that resumes or finishes it, and the run that starts it over. This table is where the requirements on that
record come from. A requirement states one cell, or the rule a column shares; none restates
another cell. The TLA+ model `model/RunLifecycle.tla` checks the table.

A run's *model step* is any model step (#174's term for one part of Igor's work done by a model)
that the loop makes for the run:
the worker, the consistency read, the fix round, the archive step, and each model step another
change in force adds before a push (#153's prose pass is one).

**States.** Before its push a run is in none of these four states (*Before the push*, below).

- **pushed:** the run's own process holds the claim, the worker's work is on the branch, and
  the record is open.
- **waiting:** the record is open and nobody holds the claim. A read is due, or steps are owed.
- **finishing:** a later cycle holds the claim and takes the owed steps from the held store.
- **closed:** the entry that closes the record is written. The run's entry has left the held
  store, and nothing more is done for the run.

**Events in pushed or finishing.**

| Event | Next state | Held store and its writes | Posted |
|---|---|---|---|
| last step done | closed, by the review-request entry | writes made, then the entry deleted | the review request, or a mention's reply |
| after the push, the write of a row the run adds to its record on the state branch, other than the closing entry, fails after its last try | waiting: the run ends and releases its claim, and a later cycle finishes it (the last sentence of *A state-branch write that lost a race is made again*) | kept | nothing beyond what was already posted |
| the closing entry's write fails | waiting | writes already made, never made again | nothing more |
| a write into the held store fails, such as a read's report | unchanged; the run goes on, and a read whose report was not stored still makes its commit | that text is missing from the store; the run's own process keeps it in memory and uses it in the body it writes, and a later cycle that writes the body puts a line in its place | an occurrence under `instance:<role>@<host>:state-dir` |
| kill | waiting | kept | nothing |
| a person's stop | waiting, until the stop gate lets the item through | kept | nothing |
| seat file removed | waiting, until the item passes the resume's gates and the budget gate admits, on a seat the role draws on, the step that #171 ended for the removed file | kept | #171's handoff, which defers nothing, whatever `work-triage` says of an item handed back |
| the closing entry of the drafts handoff, or of a follow-up file's handoff with no pull request open, fails after its last try | waiting, with nothing posted (*A handoff that closes a record is posted only after its closing entry*) | kept until closed | nothing until then |
| the drafts or follow-up file's handoff, no pull request open | closed, by the handoff's entry | writes made, then the entry deleted | the handoff, naming the pushed branch |
| the follow-up file's handoff, a pull request open | unchanged; the run goes on unarchived | kept until closed | the handoff |
| any other handoff while a read is due | waiting | kept | the handoff |
| lost claim | closed | unflagged: writes made and a draft opened where no pull request is; flagged: no write | the lost claim's message |

#216's rules decide every write and post of a flagged run, in every row. A run whose model step
ends before its completed report is flagged under #216, whatever ended it.

**Events in waiting.** What a later cycle that would resume or finish the run finds, and the
state the run moves to:

| The later cycle finds | Next state |
|---|---|
| the held store keeps the run's entry | finishing, where the item passes the resume's gates (*A resume for a read and a late request for review pass the item's gates*), a deferral that a follow-up file's handoff wrote not counting against the deferral gate (*A follow-up file's deferral holds back no step of the run*); else still waiting |
| the run owes only a handoff whose closing entry failed, as the held entry names | closed: the first cycle of the record's holder that finds it, where the item passes the resume's gates, writes the closing entry and posts the handoff, finishing no other step |
| the run owes only its closing entry, and the process of the record's holder is stopped for refused state-branch writes | closed, not by a later cycle that finds it but by that stopped process's test write (*The stop's test write is a write the process owes*) |
| the held store keeps nothing, or cannot be read | still waiting while a start-over runs: a new run of the record's kind, which passes every gate a new run passes, triage included; the entry that closes the start-over's record, whether its review-request entry, a handoff's or a lost claim's, closes the old record and each earlier record in its chain of start-overs |

**Before the push.**

| Event | What happens | Item |
|---|---|---|
| the transcript's write to the held store fails | nothing is pushed; a handoff saying the item will be tried again, and an occurrence under the state-directory key | not deferred |
| a step of the pre-publish function refuses the worker's description or reply, or cannot be run | no text stored, no record written, nothing pushed; the transcript and outcome written as a failed run's (*A run whose text its step refuses has failed before it published*) | deferred where its handoff was posted |
| a step refuses a text of the worker's second work, its work after a change in force starts it again | the first work is pushed with its passed texts, nothing of the second (*A refused text of a worker's second work leaves the first work to be published*) | as after the first work's push |
| the budget gate refuses a step's call though it admitted the run's worker, or a seat's limit cuts the call off | an earlier work that passed its step is pushed alone with no handoff; else nothing is pushed (*A step the gate still refuses costs the run and not the item*) | not deferred |
| the record's write is refused outright, with no retry | nothing is pushed; the handoff for a run that failed before it published | deferred where its handoff was posted, and the process's new runs stop until a test write lands |
| the record's write fails after its last try | nothing is pushed; a handoff saying the item will be tried again | not deferred |
| a kill after the record and before the push | nothing is pushed or posted; the first cycle of the record's holder that finds it open and naming a commit not on the branch closes it, and makes the run's held writes as a failed run's and deletes its entry (*A record whose commit was never pushed is closed by the next cycle*) | taken again as a candidate |
| the claim is found lost | no record is written and the run's ordinary push is not made; for a revision or phase two, the lost-claim rule commits and pushes the worker's change onto the open artifact's branch (`task-execution`'s *A claim lost during a revision or phase two commits onto the open artifact*), and otherwise an unflagged run's change is offered as a draft, as *Work finished before a claim is lost is offered, not discarded* has it, while a flagged run opens nothing | held by whoever took the claim, and deferred by the lost claim's message (`task-execution`'s rule for a two-phase lost claim) |
| seat file removed | nothing is pushed; #171's handoff | as #171 has it, which this change does not settle |

Where nothing is pushed and the run ends in its own process, that process writes what the held
store keeps of the run to the state branch, as a failed run's transcript goes there, under
#216's rules where the run is flagged, and deletes the run's entry where it has one. After a
kill between the record and the push, the next cycle does this, as that row of this table says.

**After closed.** Where the record closed with the item's branch pushed and no pull request
open, the item's next run that is a first run or a build starts a fresh branch from the base.

## Measured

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
