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
  outside the signed part of the body, that include the text of task 14.9, a read's findings, the three
  other texts *Text a run wrote is shown in a body as text* names (a worker's reason for
  leaving a change open, an unfiled follow-up entry's title, and a discarded archive's task
  text), #140's replies telling a mention that its answer waits on one of #140's two shares
  (`conversation_share` or `requester_share`) or on a seat;
- the stuck-condition keys under which its check cannot run, and a stuck condition of
  #153's own that stops the role where #153's step cannot be run for a cause that needs
  a person, since otherwise each further item costs a worker's whole run before it is
  deferred;
- every model call it makes between the worker's end and the push, the signing of a
  commit included, passed to the budget gate as a call of the latest model run before it (the read, fix round,
  archive step or worker's run, whichever came last), so that the gate admits it with that run as
  *A step's calls are admitted with the worker's run* has it;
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
its flag. A run whose model step ends on its own before the Igor has its step's report is
flagged under #216. A step cut off from outside, by a seat's limit, a person's stop, the loss of
the claim, a removed seat file or the death of the Igor's process, sends no completed report, and is the
one exception to the rule above: the run is not flagged for the missing report, under #216's *A
two-phase step cut off from outside flags nothing for its missing report* (at a9a4644c) and this
change's *A step cut off from outside flags nothing*. The run keeps nothing that step wrote,
including that step's entries in the run's log. #188's
rule that every run writes its action log, and #216's rule that a flagged run's log keeps the
commands' names without their output, must each allow a two-phase run to discard its log: all
of it for a flagged run or a killed process, discarded together with its held store (the texts
the run keeps in its process's memory until it may write them), and a step's entries for a step
cut off from outside; issue #204, which orders the open changes for archiving, records that #188 and #216 must each
change their rule before either of them archives. #216's *Every model step of an execution counts as a worker run* (at a9a4644c) has each
model step send a completed report, save a step that runs a prompt fixed in Igor's code and is given
no text of the item. This change's read, fix round and archive step are each given the change, which
is text of the item, so once #216 archives each sends one, as does a step another change adds before a push, such
as #153's prose pass. #216's rule thus answers #153's question of which change specifies the
report of every model step after the worker (its proposal's question 4 at 140c50b8). The
read's prompt holds the read's brief and nothing else (*The read's run is a worker's run whose
prompt is the read's brief alone*), so no instruction of the role can ask the read for its
report. A change may cite only what is in force when it archives, and #216 archives after
#150, so #150 cannot name #216's rule as an exception to #150's *The read's run is a worker's
run whose prompt is the read's brief alone*. #216's task 8.1 instead has #216 add to that
requirement Igor's fixed instruction to send the report (at ef97cc9a). Until #216
archives, #150 sets the same flag for its own runs in its own words (*A two-phase run is flagged
by any of its model steps*), and says what a flagged run writes (*A flagged run writes that its
texts were withheld*).

## A run finishes in the process that started it

A two-phase run's *model step* is any model step (#174's term for one part of Igor's work done
by a model) that the loop makes for the run: the worker, the consistency read, the fix round, the
archive step, and each model step another change in force adds before a push (#153's prose pass
is one).

**Every step of a run runs in the process that claimed its item** (*A two-phase run ends in the
process that started it*). Where a step cannot be taken there, the run ends without publishing:
it pushes nothing, defers nothing and releases its claim in silence, posting only a handoff
that `seat-budget`, `stuck-conditions` or #171 requires for the cause it ended on. Any Igor serving the role may then take the item for
a new run, which passes the gates of its kind (a new run's for a first run or a build, a resumed
item's for a revision or phase two) and starts on the open pull request's head, or on a fresh
branch where none is open (*A run that ends without publishing is started over*). Where a first run, or
a build (phase two on a fresh `-build` branch), ends so, the watermark of the item's source
stays below the item, so a later cycle finds it again.

Reason: a start-over costs one worker run; cross-cycle finishing required a lifecycle across
processes that kept generating contradictions. Rejected: finishing a run in a later cycle from a
record on the state branch and a held store in the state directory. It needed a record whose
holder could be named across hosts, takeovers and `igor run`, a closing entry for every way a run
ends, a stop for refused state-branch writes, a condition for a state directory that cannot be
written, and rules for each step a later cycle could take or skip. Each review round of those
rules found new cases where two of them disagreed.

**A process that dies holding a claim.** Its run ends with the process. Nothing of the run is
on the code host unless the process died after its push. A first run may then have died before
its pull request opened, which leaves a branch the next first run leaves alone and does not
build on. Any run may have died after its pull request was open and before its review request,
which the late finish below covers. The claim
stays on the item until `role-process`'s *A process that takes over adopts or gives back every
claim of its role* (#242) adopts it: the adopting process catches up an item whose pull request
is open and gives the claim back, and triages any other item again, so the run is started over.
This change may cite #242's rule because #242 archives before it in issue #204's order.

**What a run holds.** A run keeps the texts a flagged run withholds in its held store,
the memory of its own process, written to no file (*The held store lives only in the run's
process*). Under `igor serve` each worker runs as a user of its own (#175), so no worker can read it. Under `igor run` a worker runs as the Igor's own user and may read the process's memory, for example through `/proc`; this is a known limit of `igor run`, of the same kind as one #216's design accepts for its lore checkout, where such a worker can read entries outside its role's scope. The run writes and
publishes what it holds only after its last model step, just before its push, or at an earlier
end, and where a step flagged the run, writes only that each text was withheld (*A flagged run writes that its texts were withheld*).

**The push comes after the read** (*The worker's work is pushed after its read*). The run commits
the worker's work in its tree, makes every read that is due with its fix round and, at phase
two, the archive step, and pushes everything in one push. A run that ends without publishing
leaves nothing on the host: it pushes nothing, and a run files follow-up issues only after a
push. Four other ends, listed next, push but never reach a review request, and are not ends without publishing: an unflagged lost claim pushes the
work and leaves a message on the item, and an error the read found in the change, a draft the code
host refused and, where no pull request is open, a follow-up file the loop refused each push and
hand off.

**The run record.** Before its push a run logs a run record in the execution log, naming the
commit, whether the run is a phase two, the reviews it answers, whom to ask, the follow-up
issues it will file and the texts it will publish. A run whose record cannot be written pushes
nothing (*A run logs its record before its push, and a failed write publishes nothing*). After
the push the run files the follow-up issues and pushes the commit linking them, then opens the
pull request or rewrites its title and body, posts its reply and requests review, and marks the
record done. A process killed after its push, before those writes, leaves the push and the
record. A later cycle, taking no claim, makes from that record each listed write the run left:
the title, body and reply it holds, and for a phase two the follow-up issues and their link
commit, the linkage (the tracker's closing reference to the item) and the entry recording that
phase two has published (*A later cycle finishes the writes a run left after its push*). A
done record gets no late finish, so a person's later edit stands. The late finish asks the
record's reviewers only where the head is still the record's commit or its link commit (*A
late request asks only for the head its record names*); where a base merge moved the head, the
head waits, unasked, until a run next works on the artifact. With no review pending, only a
person's review or mention starts that run. Phase two has published once the branch holds a
commit a phase two's record names as its push. Only an approval at phase one starts a phase
two, so no phase two starts again on a head that carries its
code, and a change request on such a head gets the revision a phase-two artifact gets (*A
change request at phase two is answered on the same branch*).

Because the record is written before the push, a run killed after its push is finished from its
record and never run again. A phase two that loses its claim logs its record before its commit too,
whether it then pushes onto its open artifact or opens a draft, naming nobody to ask, since the message the lost claim leaves on the item defers it to a
person (*A phase two that
loses its claim logs its record before its commit*). A re-run of phase two on its own commits would need four rules this
change does without: a line marking phase two's commits with the review they answer, so that
the next rule could find them; an approval kept current through those commits, so that phase
two could start again at all; a phase two answering a change request on them, since a phase-one
revision would describe only the specification; and an empty commit recording the answer of a
phase two that added nothing, so that the archive step read the current answer. So that no
push goes without a record, the record's write must land: where it fails, the run pushes nothing.

Each follow-up issue a record lists is filed exactly once, after the push, so a run that ends
without publishing files none. Before filing, any run looks through the item's run records for
the title of the follow-up file's entry and reuses an issue an earlier run filed. A merged artifact's late finish
still files its follow-up issues; a closed one gets nothing more. A late finish still failing a
day after its first failure hands off and marks the record done. A run whose texts
draw on a source more private than the state branch's readers writes its record without them;
where it is killed after its push, its item is started over. A
flagged run's hold is a run record too, naming no commit. The records give each hold, and, with
what each branch holds, each artifact's phase, so a cycle that cannot read them acts on no
two-phase item (*A cycle that cannot read the run records acts on no two-phase item*) rather
than guess either.

**Cost is recorded per step.** Each model step's cost is recorded as the step ends, in a row
with its own seat and time, so a kill loses only the step under way (*A two-phase run records
each model step's cost as the step ends*).

**A refused step waits in its process for up to an hour** (*A step refused for a seat waits in
its process up to an hour*). Where only a reserve or `budget_share` refuses
the seat, a fix round and the read after it are admitted on the seat of the read before the fix
round, and the archive step, the read after the archive and a model call of a step that another
change puts before the push each on the seat of the model run just before it. The
refusals left for them include a seat that #242 passes over because a worker running now spends
from it, a seat at 100% of a window, a seat with no usage figures, and a removed seat file; the
list is not complete, since an open condition on a seat can refuse them too.
The first read goes to the gate as a new run, so a reserve reached, a spent `budget_share` and,
for a mention's run, #140's two bounds can refuse it as well. Each of these refusals clears
without a person acting, except a removed seat file, which clears so only where another seat
the role draws on is left. A run that waits holds a worker slot and its tree, and the slot does nothing else
meanwhile. A session window is five hours, so a seat refused at an unknown point of its window
comes back within the next five hours; an hour waits out the resets that fall in its first
fifth, while it keeps the slot's idle time well under the six-hour `ABSOLUTE_CEILING_MS` of
`src/execute.ts`. Where every seat the role draws on names a reset past
the hour, as a weekly limit does, the run ends at once rather than wait for nothing. A wait that
outlasts the hour costs a start-over, one worker run, which is accepted.

**The tree is kept from the sweep** (*A two-phase run keeps its tree from the sweep*). The sweep
deletes a working tree older than `SWEEP_AFTER_MS`, seven hours (`src/sweep.ts`: the six-hour ceiling plus one hour), measured
from the newest of the tree root's birth, modification and change times. That threshold allows
one worker's longest life. A two-phase run can run several model steps and wait an hour on one
tree, which can outlive that threshold, so the run renews the tree's modification time before each model step
after its worker and every 30 minutes while it waits.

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
