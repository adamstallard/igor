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

## What a change that adds a publishing step has to provide

No change in force gives a role's publishing a step that can refuse text, so the
requirements on text that such a step passed apply to no role yet. Pull request #153, which is open,
proposes one: a model step that writes and signs the description and the reply. For a run
to publish signed text, #153 has to provide these:

- a step that runs on the description and on the reply inside the pre-publish function that
  task 13.38 adds, which `runItem` calls before it pushes. #153 also signs each commit and can
  refuse one, which changes what is pushed. So for each commit the run makes from a start of
  its worker, in turn, the step runs after that commit is signed, and the passed texts then
  describe the commits that are pushed;
- redaction before signing in that step: a text redacted after its signature would change
  and no longer pass its check;
- for a mention's run on a two-phase artifact, the files #153 calls goals, in which the
  worker says what each text must cover, for the reply and for the description, as #153
  has a revision's worker write them;
- lists of the texts the loop writes without signing, saying whether each sits inside or
  outside the signed part of the body. The lists include the text of task 14.9, what a late finish
  writes (tasks 14.23 to 14.26), the handoff of task 14.28, the reply of task 14.30, a read's findings, the three
  other texts *Text a run wrote is shown in a body as text* names (a worker's reason for
  leaving a change open, an unfiled follow-up entry's title, and a discarded archive's task
  text), #140's replies telling a mention that its answer waits on one of #140's two shares
  (`conversation_share` or `requester_share`) or on a seat;
- the stuck-condition keys under which its check cannot run, and a stuck condition of
  #153's own that stops the role where #153's step cannot be run for a cause that needs
  a person, since otherwise each further item costs a worker's whole run before it is
  deferred;
- every model call it makes between the worker's end and the push, the signing of a
  commit included, passed to the budget gate as a call that follows the latest model run before it (the read, fix
  round, archive step or worker's run, whichever came last). Where no seat has headroom, the gate
  can then admit the call on that model run's seat, under this change's *A call admitted with the
  run before it may spend into the reserve*;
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

- **GitHub shows whether a pull request ever held a commit, and does not count what its branch gets
  after a merge** (task 13.25). Read from public pull requests on 2026-12-24: a force push
  leaves a `HeadRefForcePushedEvent` whose `beforeCommit` is the head it replaced
  ([cli/cli#15337](https://github.com/cli/cli/pull/15337) has three). So whether a replaced head holds a commit can still be asked: GitHub's comparison of that
  head with its parent answers `ahead` by 1, though the head is on no branch
  ([850c8d1c...df86c3ef](https://github.com/cli/cli/compare/850c8d1c6f400eb0a37e24e90ab64100b6cb12e7...df86c3ef0770cf34d3fb11753589ab024025945b)).
  After [ninetails-io/gnucash-mcp#169](https://github.com/ninetails-io/gnucash-mcp/pull/169) merged,
  its branch `develop` went on 399 commits, and the pull request's own head stayed the commit
  that was merged.
- **A commit that reaches the branch after the merge does not move the merged pull request's head, and an open pull
  request shows a new head within two seconds** (task 1.4). Measured on 2026-12-25 with 20 pull requests in the private
  repository `adamstallard/igor-throwaway-tests` (#58 to #77), by reading `headRefOid`, the commit list
  and the force-push events through GraphQL. Twelve of the 20 were merged. The other eight, and the two used
  for the pushes sent during a merge, first served for the ten pushes and ten force pushes while open.
  - *A push after a merge, ten tries.* In six, the push began once the merge was answered, and ended 1.1
    to 1.3 seconds later: two each of a merge commit, a squash and a rebase. In two, a push that had
    already connected to GitHub waited for the merge and then sent its commit. In two, the push sent
    its commit while GitHub was still working on the merge, and one of these pushes ended before the
    merge was answered. GitHub accepted every push and moved the branch. The pull request's head and
    commit list stayed at the merged commit in all 20 reads of each try, from the
    first, taken as soon as both the merge and the push had ended, to the last, five minutes later.
  - *A push that lands before the merge, two tries.* The push and the merge request were sent at nearly the
    same time, and the push won. GitHub refused the merge with a 409, `Head branch is out of date`, and a second merge
    request merged the pushed commit, which the pull request then gave as its head.
  - *A push to an open pull request, ten tries.* The new head and commit showed within 1.6 seconds of the
    end of `git push`.
  - *A force push to an open pull request, ten tries.* The new head showed within 1.7 seconds. The
    `HeadRefForcePushedEvent` naming the replaced commit was there by the first read made after that, at
    most 2.1 seconds after the push. In five of the tries the replaced commit had been pushed only a moment earlier, so GitHub
    had perhaps not yet shown it as the head; the event named it all the same. GitHub's comparison still knew each replaced commit.
  - *Deleting the branch* of each of the 20, afterwards, changed no head, commit list or event.

- **A review's `commit { oid }` names the commit it was submitted against** (task 1.2). Measured on
  2026-12-05 on a pull request in a private repository: the review's `commit { oid }` was the branch's head
  when the review was submitted.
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
