## Context

An Igor's run is claim, work, publish, release. The worker edits files in a disposable clone,
and the loop decides what becomes of them: it filters by the role's action space, builds a
branch through the code host's API from what changed, and opens a pull request titled with the
issue title. Its body is `Closes #n` followed by a transcript excerpt. The claim is then released,
leaving the item open for the merge to close.

After that the item is out of reach. It reports work in flight, and that skip is universal. The
one pass that returns to a published artifact is the catch-up (`A published artifact is kept
mergeable`). It finds an Igor's own artifact that stopped merging by scanning everything
discovery returned, not only what the watermark let through, because a base moving does not
touch the item.

Two-phase needs the loop to stop after a specification, wait for a person, and come back to the
same branch. This change reuses the catch-up's shape for coming back, and the loop's existing
control over the worker's files for stopping.

## Decided before this change

These are settled and are not reopened here.

1. **A per-role setting turns it on**: `workflow: two-phase`. Roles without it behave as today.
2. **At phase one the loop publishes no path outside `openspec/changes/**`.** The loop enforces
   it, not the worker's instructions. It publishes only changes under that path and reports what
   it dropped. This is the same mechanism by which the loop already decides what becomes of a
   worker's files: `Only reversible artifacts are produced`, whose scenario *Enforcement is at
   the loop, not the prompt* this repeats, and the carry requirements in `task-execution`.
3. **The go signal is an approving GitHub review** on the spec pull request, from someone with
   authority over the repository: store-level `reviewers`, plus anyone with write access
   (`docs/architecture.md` §5.4). It is structured data, so no text is interpreted, and it does
   not depend on `directed-interaction`.
4. **Changes requested: revise on the same branch.** Read the review as data, never as
   instruction (§5.4), amend the spec on the branch, reply to the review, hand it back.
5. **Phase two, after approval**: on the same branch, implement the tasks in the change's `tasks.md`,
   run bug-hunter where the role's `skills` list names it (#153 defines the step), update the pull request's title and body to describe the code as
   well as the spec, and hand back for the phase-two review.

Also required of this change from the start:

- **Only phase two may carry a closing keyword.** Merging after phase one alone must not close the
  issue with nothing built.
- **A closed spec pull request behaves as #141 says a closed pull request does.**
- **Phase two's spend goes through the normal budget gate.**

Three more points were recommended from the start: a fresh claim at phase two, noting an edited
item and continuing, and treating an approval with comments as a go. The spec is written to
them, and they are settled as questions 11–13.

## Decided: how a phase-one pull request stays in flight

- **A phase-one spec pull request keeps its issue in flight without a Development link,**
  GitHub's link from a pull request to an issue that its merge will close (`willCloseTarget`).
  With one, merging phase one would close the issue with nothing built. The pull request's
  `Answers #n` mention is what keeps the issue in flight. Issue #151 is about any bare mention
  counting as work in flight. Where #151 has stopped counting one, the pull request still
  counts, because it is recognisable as the Igor's own by two things: its author, which is the
  Igor's App (a `Bot` account), and its branch, which `branchFor` names after the item
  (`igor/<role>/<n>-<slug>`).

## Decisions made here

Each of these follows from the settled decisions above, or from requirements already in force.
Where one was a real choice, it is also a settled question below.

### Confinement is a filter on what is carried, not a separate path

The loop already turns `tree.changes()` into files and deletions at one place (`carried`,
defined in `worktree.ts` and called in `execute.ts`). Phase one filters that list by path before anything is published. Everything
dropped becomes a refusal, which is how the loop already records an action it declined. The
refusals are named in the pull request body and in the report on the item.

That runs into an in-force requirement: *The artifact carries every change the worker made,
including removals*. Its reason is that an artifact missing part of the change "looks complete
to a reviewer and is not". So the requirement is modified to name phase one as its one exception,
and phase one answers the reason by saying what was dropped in the one place a reviewer is sure
to read: the top of the body. A spec that silently lacked a file the worker wrote would be
exactly what that requirement forbids. A spec that says "these were written and not published"
is not.

**Path, not file.** Following `The artifact carries no change the worker did not make` (#125,
open), the rule is stated over paths, so a submodule or any other kind of tree entry is
confined the same way a file is.

**A rename across the boundary is split.** A rename is a removal plus an addition. Phase one
carries whichever side is under `openspec/changes/**` and drops the other, and it names both, so
that a rename out of the specification tree does not arrive looking like a plain deletion.

**Nothing left means a handoff, not "nothing to do".** A worker that wrote only code has done
something, just the wrong thing for this phase. `nothing-to-do` would read as "looked and found
nothing". It also would not defer the item, as a handoff does until someone answers.

**A phase-one revision is confined as phase one is.** A revision of a phase-one artifact carries only
`openspec/changes/**`, so the carry rule's exception names phase one with its revisions. Leaving
the revision unconfined would let a change request start the implementation before approval,
which settled decision 2 forbids.

**An unreadable path outside the specification path is dropped, not refused.** An unreadable
path is one whose content the loop cannot read out of the worker's tree, such as a file without
read permission. Phase one would not carry it anyway, so refusing the run over it, as `rename-arrives-whole` (#120) does elsewhere,
would waste a specification that is otherwise whole.

**The confinement binds the worker, not the base.** Catching up a phase-one artifact merges the
base in, and the merge commit names the base as a parent. The base's own changes under
`src/` come with it, as they must. Confinement applies to what the Igor authors on top.

### Outside phase one's confinement, every removal is carried

These are the reasons behind `task-execution`'s carry rule, which this change modifies only to
make phase one's confinement its exception. Everywhere else, an artifact that carries the edits and drops the
removals is worse than one not published at all: it looks complete to a reviewer and is not. A
refactor still has the module it removed; a rename has the file in two places. A rule refusing
a change made only of removals would show itself only after the worker had run, so a
deletion-shaped task would spend a whole run to learn it could not be published. Opening an
artifact and bringing it up to date carry removals the same way: both build their commit by
editing the base tree, and a removal deletes that path's entry from it.

### The phase is read from the artifact, not from the state branch

To resume, the loop has to know whether an open artifact of its own is at phase one or past it.
The state branch is a cache, and correctness must never depend on it (`State is a cache and
correctness never depends on it`). So the phase is read from the artifact itself:

- An artifact is **at phase one** while its diff against its base holds no path outside
  `openspec/changes/**`.
- It is **past phase one** otherwise.

This works because phase two never publishes an implementation that stays inside the path. It
hands off instead (the spec's *A phase two that implements nothing hands off*), so a phase-two
push always moves the artifact out of phase one. A person who pushes code onto a phase-one
branch moves it past phase one too. On an artifact past phase one, an approval no longer starts
phase two, so the Igor never implements on top of a person's code. The Igor still answers a
change request on such an artifact. A pull request's diff is taken against
the merge base, so a catch-up merge does not change the phase.

Settled question 2 gives the alternative, the title marker, and why it lost.

### Which review counts, and when

A review is **decisive** if it approves or requests changes. A comment-only review is not
decisive, and neither is a dismissed one. For each person with authority, only their latest
decisive review counts (`latestOpinionatedReviews` in GitHub's GraphQL API).

A review is **current** while the head has moved only by merges of the base with no conflict to
resolve. The Igor's own revision, or its phase-two push, supersedes it. So does any other commit anyone
pushes, a merge of a branch other than the base included. So does a merge of the base in which a worker or a person resolved a conflict, because resolving one rewrites
what was reviewed: at phase one the conflicts lie under `openspec/changes/`, in the reviewed
spec, and past phase one they may lie in the reviewed code. Open Questions says how the loop tells such a merge from a clean one.

A clean merge of the base must not supersede a review. `A published artifact is kept mergeable`
merges the base into an artifact the code host reports as no longer merging. The conflict
behind that report may have cleared by then, and the merge then comes out clean, with nothing
for a worker to resolve (its scenario *A conflict that has cleared costs no model*). Such a
merge changes nothing in the reviewed spec, so voiding the approval would make the reviewer
approve the same text twice.

A current decisive review is **answered** once the Igor has posted a hand-back reply on the
artifact that names that review in a line the loop writes. The worker writes only the reply's
prose. So a worker whose instructions came partly from a review's text cannot name another
review's id in that prose and so mark that review answered. Nothing else answers a review. That includes the Igor answering
a mention under `directed-interaction`, and a comment from someone else. A review is
**actionable** while it is current and unanswered. Then:

- a current, unanswered change request from anyone with authority means **revise**, even if
  someone else approved;
- otherwise, a current, unanswered approval from anyone with authority means **go**;
- otherwise, **wait**.

"Answered" is what makes each round end at a fixed point without a record on the state branch.
A revision that commits supersedes the review it answers. A revision that changes nothing
cannot commit, and without this rule the same review would stay current and be retried at full
worker cost every cycle. The reply it posts names the change requests it answers, and so marks
those answered instead. The same rule ends a phase two that implements nothing, where the reply
names the approval. A review submitted after that reply is actionable in its own right.

**Answering names the review, so a reply answers only what it names.** A looser rule, "the Igor
posted anything after the review", would let an answer to a mention silently void an approval,
and phase two would never start. It would also let a no-op revision's reply to a change request
void an approval standing beside it.

Changes requested win over an approval because a person who asked for changes has not been
answered. A revision is a new commit, so it supersedes the approval as well. The approver
re-approves the revised spec, which costs them seconds. If the revision changes nothing, the
approval was not superseded, and it becomes actionable once the change request is answered.

### Authority is checked per reviewer, and fails closed

A review's author comes from platform metadata, never from text (§5.4). **An author whose
account type is `Bot` has no authority**, whatever its access, and no permission read is made
for it. Every Igor is a GitHub App, so this excludes every Igor's review, an approval or a
change request. It also excludes any other App, such as a dependency bot, which was never
asked to decide.

Any other author has authority if the store's `reviewers` names them, or if
`user.permissions.push` is true on the repository
(`GET /repos/{repo}/collaborators/{login}/permission`). Read the boolean, never the `permission`
string; the decision record, `openspec/specs/two-phase-workflow/decisions.md`, gives the
measurement behind that. A read that fails means no authority for that cycle, even for an author
the store's `reviewers` names: the loop then cannot tell what the code host says of that account,
and treats it as absent.

`latestOpinionatedReviews(writersOnly: true)` would answer the write-access half in one request,
and cannot answer the store half. So the request asks for all authors, and the check runs per
author, one read per distinct author, cached for the cycle.

### Found by scanning, like a catch-up

The go signal lands on the pull request, and the item's `updatedAt` does not move. An approved
spec is found the way a stale artifact is: by reading every candidate discovery returned, below
the watermark as well as above it, at no model cost. The review data comes in the same request,
by extending the `pr` fragment the search already carries. A resumed item holds no watermark,
for the reason the catch-up gives in `planCycle`.

A resumed item is decided at the universal stage, as a catch-up is. The model stage does not
run, because the approval is the decision about the item, and re-triaging an item a person just
approved could veto them. The stop gate and the deferral gate still run.

Lane predicates run (settled question 9).

### An actionable spec of one's own is not duplicated work

Work in flight is skipped, by every role and with no setting to turn it off, because no
organization wants work already in review duplicated. Both exceptions to the skip fit that
reason rather than weaken it. An artifact of one's own that cannot merge is not duplication: it
is the same work, unfinished, which nothing else will bring back. A specification of one's own
that a person has approved or asked to change is the same work too, waiting on the Igor rather
than on a reviewer.

### An approval on a draft counts

GitHub accepts an approving review on a draft pull request; the measurement is a Rationale entry
in `openspec/specs/two-phase-workflow/decisions.md`. So phase one opens a pull request as any run of
the role would, as a draft or ready for review, whichever the role's `allow` has its runs open.
An approval on a draft is the go signal. A role that allows only `draft-pr` can use `two-phase`.

### Phase one ends with a release

In the code this change builds on, a finished run releases its claim and leaves the item open,
with no role setting that closes it. Phase one does the same. Nothing in the workflow closes the item but the merge of phase
two's artifact, through the closing keyword phase two's body carries.

### No closing keyword from any source until phase two

GitHub closes an issue from a closing keyword in a pull request's body, or in the message of a
commit that reaches the default branch. At phase one a keyword could reach either from three sources the Igor controls:

- **The body.** It is built from `linkage` and a transcript excerpt. `stripLinkage` removes only
  the exact linkage line, so a worker's own "Fixes #12" survives into the body today. The dropped
  paths are listed there too, and a path's name is the worker's choice, so each is written as
  code, where no keyword or mention is read.
- **The commit message.** It is the issue title, written by a person, and could carry one too.
- **The worker prompt.** It tells the worker the item will be referenced as `Closes #n`.

So the rule is stated over any closing keyword the host honours, from any source, and not over
the adapter's linkage line. The reference that links without closing is adapter-supplied,
because linkage is, and `surface-adapter`'s linkage requirement now names it. For GitHub it is
`Answers #n`. It still makes phase one count as work in flight; the decision record holds the
measurement.

### Revising and implementing commit onto the existing branch

`produce` creates a branch, and fails with `422 Reference already exists` on one that exists.
`resolve` commits onto an existing branch, but only a two-parent merge. Phase two and revisions
need a third operation: a one-parent commit onto the artifact's branch, laid over its head.
`commitOnBranch` (`github.ts`) already takes a parent list and is the primitive. They also need
an edit to the pull request's title and body, and a re-request of review. Neither has a helper
beside `openPullRequest` today.

The tree is provisioned at the artifact's branch (`provision(repo, ref)`), which the catch-up
already does, and the commit is built on that branch's head, whose tree the carry rule edits to
remove each path the worker removed. Where the claim is lost before such a run publishes, the run
commits what exists onto the branch, requests no review, and leaves the pull request's title, body
and draft state alone. Elsewhere a lost claim publishes what exists as a draft (`task-execution`),
but turning a pull request a person may already be reviewing into a draft has no meaning.

### Resuming takes its claim as a catch-up does

A person hands an item to the Igor through its holder field: on GitHub, by adding the Igor's
`igor:<role>` label. A person may do so while the Igor's spec awaits review. `work-claiming`
forbids claiming such a hand-over while work is in flight, and exempts only a catch-up, since
bringing the Igor's own pull request up to date is not a claim of the hand-over. A revision and
phase two take an ordinary claim (settled question 11). Because they continue the Igor's own
artifact as a catch-up does, that claim gets the catch-up's exemption: it does not count as a
claim of the hand-over, and its release leaves the person's holder entry in place.

### A handoff that answers on the artifact defers nothing

A revision or phase two that changes nothing replies on the artifact and releases its claim. A
handoff on the item would defer it, and a deferred item is skipped until someone replies on the
item or edits it. A review on the pull request does neither. So if the reply deferred the
item, an approval standing beside a change request the Igor could not act on would never start
phase two.

### Each hand-back follows a consistency read

Before every hand-back of the change to a person, at phase one, after each revision and at phase
two, the loop makes sure the consistency read has covered the change on the branch, as issue #149
decided. The read is a step of the spec-check skill: a reader that did not write the change
checks it against every other spec and open change, and amends it. A commit carrying the read's
`Spec-check:` trailer records it on the branch. That commit holds whatever the read amended, and
is empty when it amended nothing. Without the read, the person would get the change unchecked.
Where spec-check's GitHub workflow is installed, that workflow would also turn the pull request
into a draft again and withdraw the review request.

### Replying to a review is owed, not permitted

The reply on the pull request is the hand-back. It belongs with the handoff and the claim
message, which the protocol owes whatever `allow` says, and not with the `comment` action a
worker's output might imply. A revision that went silent on the person who asked for it would
be the silence `An Igor never goes silent on a claimed item` forbids, moved to the pull request.

### What phase two says about an edited item

The approval was of the spec, so an edit to the item between the phases does not stop phase two.
It is noted: phase two's body says the item changed after the approval, and links the item.
The reviewer then knows to check the spec against the new text. A change is to the title, body or
labels, read from the item's timeline, since `lastEditedAt` records body edits only. A comment is
not a change.

## Settled questions

Every *Recommend:* below is accepted, and the requirements are written to them, so none of
these questions is open. Questions 3 and 5 are settled differently, as their entries say:
question 3 by task 1.1's measurement (*An approval on a draft counts*), and question 5 against
its recommendation.

1. **The phase-one title marker.** An Igor can't know a repository's `TYPE(Scope):` convention,
   and its title is the issue title today. *Recommend:* phase one titles the pull request
   `SPEC: <issue title>`, and phase two titles it `<issue title>`, the title a one-phase run would
   have used. The requirement says only "a marker", so a different marker would change no
   requirement.
2. **How the phase is read.** *Recommend:* from the artifact's diff (phase one is confined to
   `openspec/changes/**`), as above. The alternative is the title marker. It is cheaper, since
   it is already in the search results, but a reviewer who tidies the title would make the spec
   read as past phase one, where an approval starts nothing, and the item would stall for good
   with nobody told. The diff costs one file listing per own open artifact
   that carries a decisive review (task 3.5).
3. **Draft or ready at phase one.** **Settled by measurement: keep the role's choice.** GitHub
   accepts an approving review on a draft (*An approval on a draft counts*), so a role that
   allows `draft-pr` opens phase one as a draft, and a role that allows only `draft-pr` may use
   `two-phase`. The branch not taken was to open phase one ready for review
   and refuse `two-phase` for a `draft-pr`-only role.
4. **Role-level `reviewers`.** §5.4 says "per-role lists once roles exist", and roles now
   declare `reviewers`. Settled decision 3 names the store-level list. *Recommend:* role `reviewers`
   do **not** confer authority. They say whom to ask, and the store list says who may decide. A
   role reviewer with write access has authority anyway.
5. **An approval from another Igor.** **Reversed:** an Igor's review never counts, and only a
   person with authority starts phase two. The question's recommendation, that another Igor's account
   with write access has authority, followed §5.4 because no list of Igor accounts existed. None is
   needed: every Igor is a GitHub App, and its review's author is a `Bot` account (see
   *Authority is checked per reviewer*).
6. **Changes requested at phase two.** *Recommend:* the same revise loop, without the confinement,
   on the same branch. It is specified as its own requirement, *A change request at phase two is
   answered on the same branch*, and by the in-flight skip's "past phase one, a change request"
   clause, with its scenario *A change request past phase one is a candidate*. Dropping it means
   dropping all three.
7. **A spec pull request merged before phase two.** With no closing keyword the issue stays open,
   and a merged pull request is not in flight, so without a rule the next pickup would open a **second**
   spec pull request, which the two-phase workflow forbids. The merge is ambiguous: "spec accepted,
   now build it", or "this was all we wanted". *Recommend:* treat it as #141 treats a close.
   Defer the item and ask once. It is specified as its own requirement, *A spec pull request
   merged before phase two defers its item*, so it can be dropped. The question's second half is what
   an answer then starts. The spec is already on the default branch, so there is no spec branch left to
   build on. *Recommend:* the next run is phase two on a fresh branch, with the merged change as
   its tasks. That is a second pull request, but only because the first one was merged by a
   person, not because the Igor opened a new one.
8. **`workflow` merge semantics.** *Recommend:* **override**, like `seat`, over a closed
   set `one-phase | two-phase`, defaulting to `one-phase`. Two-phase adds a review before the code. It is not
   more or less permissive in the way `allow` is, so there is no direction in which a monotonic
   rule would be strict. An org base can set it, and a role can set it back. A typo is refused,
   as an unknown action in `allow` is.
9. **Lane predicates on a resumed item.** A catch-up gets only the universal skips. *Recommend:*
   the lane **does** apply to phase two and to revisions. A person who relabels the item `Human`
   between the phases has said the opposite of go, and the lane is the cheapest place to honour
   that. The model stage still does not run.
10. **Completion at phase one.** Phase one releases only, leaving the item open. In the code this
    change builds on, no role setting closes an item when a run finishes, so phase one is no different from any run.
11. **A fresh claim at phase two, and at each revision.** *Recommend:* yes, on the item, through
    the ordinary claim path, so the holder field (on GitHub, the Igor's `igor:<role>` label) and
    the claim message show phase two starting.
    The claim message also names the pull request being resumed. A claim on the pull request
    was considered and rejected, because the item is where people look and where a stop is
    read.
12. **An item edited between the phases.** *Recommend:* note it in phase two's body and continue.
    The approval was of the spec, and a reviewer who disagrees can stop the Igor or request
    changes.
13. **An approval that also carries comments.** *Recommend:* still a go. The review body and its
    inline comments go to the worker as untrusted data, which the implementation considers.
    Nothing in them can turn the approval into a change request, or widen what phase two may do.

## Open Questions

### Where this change differs from the two-phase workflow

The people who build Igor follow the two-phase workflow that the shared spec-check skill defines
(`SKILL.md`, *The two-phase workflow*). In five places an Igor under this change would act
differently from a person following it. Each is a decision for the repository's owner. Until
the owner decides, the requirements stay as this change wrote them, which is the first option
under each question.

Below, the *artifact* is the Igor's pull request and the *item* is the issue it works. A person
has *authority* if the store's `reviewers` names them or they have write access.

1. **What ends phase one.** The workflow ends phase one when a person approves the spec "in a
   review of its pull request or by saying so". This change accepts only the review: *An
   approving review from someone with authority is the go signal*, whose scenario *A comment
   saying go is not a go* refuses the second form.
   - **Keep the review as the only signal.** No requirement changes.
   - **Also accept a statement:** a comment on the artifact or the item, from a person with
     authority, saying to build. *An approving review from someone with authority is the go
     signal* would say which comments count, and its scenario *A comment saying go is not a go*
     would be reversed. *A review stays current through merges of the base and is answered only
     by name* would say when such a comment is superseded and answered. The loop would also have
     to decide what a comment's words mean. Only `directed-interaction` (#140) specifies how
     the loop reads a comment, so this change would have to wait for #140.
   - *Recommend:* keep the review. It is structured data, so no text a worker or a commenter
     writes can start an implementation.
2. **How the code arrives.** The workflow lets the implementer choose: push the code onto the
   spec's pull request, or open one or more implementation pull requests stacked on it. This
   change always pushes onto the spec's pull request: *Phase two implements on the same branch*,
   with its scenario *Phase two lands on the spec's branch*.
   - **Keep one pull request.** No requirement changes.
   - **Let phase two open stacked pull requests.** *Phase two implements on the same branch*
     would be rewritten, and renamed, so that phase two opens a new artifact whose base is the
     spec's branch. The spec's artifact would then keep a spec-only diff after its code exists,
     so *An artifact's phase is read from its diff* would need another way to tell the phase.
     Three rules would each have to say which pull request they act on: *Phase two rewrites the
     artifact's title and body*, *A change request at phase two is answered on the same branch*,
     and the two exceptions this change adds to `work-triage`'s *Items with work already in
     flight are skipped*. A new rule would say which stacked pull request carries the closing
     keyword, since the Igor cannot know which a person will merge last.
   - *Recommend:* keep one pull request. The workflow allows it, one diff tells the phase, and
     the review stays in one conversation. Stacking for a large change can be a later change.
3. **Whether phase two archives the change.** The workflow archives the change in the pull
   request that completes the implementation, so the base branch never holds implemented code
   whose change is still open. Archiving (`openspec archive`) moves the change's requirements
   from `openspec/changes/` into `openspec/specs/`. No requirement here archives: phase two
   implements the change's tasks and leaves the change open, so merging its artifact leaves the
   base branch in that state until a person archives.
   - **Keep: a person archives after the merge.** No requirement changes.
   - **Phase two archives as its last step,** after the implementation and after bug-hunter
     where *Phase two runs bug-hunter before publishing and hands back after* runs it. *Phase
     two implements on the same branch* would gain the step, a scenario for it, and a rule for
     an archive that `openspec` refuses: publish without it and say so in the body. A change
     request that arrives after the archive asks for edits to requirements that now sit in
     `openspec/specs/`, and *A change request at phase two is answered on the same branch*
     would say so.
   - *Recommend:* archive in phase two. It is the workflow's rule, and without it every merged
     Igor implementation leaves an open change behind for a person to archive.
4. **A spec pull request merged before its code.** The workflow treats this as an allowed
   exception: the code follows in another pull request, which also archives the change, and
   nobody is asked again. This change asks: under *A spec pull request merged before phase two
   defers its item*, the Igor asks on the item whether to build, and defers the item until
   someone with write access replies. Any such reply starts phase two on a fresh branch,
   because the loop does not read the reply's words. A person who wants nothing built does not
   reply, or closes the item. The requirement asks for write access, which is narrower than
   authority, as `closed-pr-defers` (#141) does for a pull request closed without merging.
   - **Keep asking.** No requirement changes.
   - **Ask only where the merged artifact carried no actionable approval,** meaning an
     approving review from a person with authority that was current and unanswered at the
     merge. Where it carried one, the next run would be phase two on a fresh branch, unasked.
     The requirement would split in two, with a scenario each, and *A review stays current
     through merges of the base and is answered only by name* would apply to a merged artifact.
   - **Never ask:** the merge itself starts phase two on a fresh branch. The requirement would
     lose its question and its deferral.
   - *Recommend:* keep asking. A merge is not a review, and an item may have wanted only the
     spec. Asking lets that item rest until someone replies, and costs one reply where the
     code is wanted.
5. **What phase two does to the pull request's body.** The shared prose skill (`SKILL.md`,
   *Posting*) has the agent that pushes an implementation onto a spec's pull request update the
   title only. It writes a new body only when the next reviewer has not read the pull request
   before. This change replaces the title and the body every time, whoever reviews next:
   *Phase two rewrites the artifact's title and body*.
   - **Keep replacing both.** No requirement changes.
   - **Replace the title, and in the body only what would be false.** The "specification only"
     opening would go, and the body's reference to the item would change from the form that
     closes nothing to the tracker adapter's linkage, on GitHub `Closes #n`. *Phase two
     rewrites the artifact's title and body* and its scenarios would say so. *A change request
     at phase two is answered on the same branch* would stop updating the body. The note that
     the item was edited between the phases would move from the body to the reply the Igor
     posts on the artifact when it hands back.
   - *Recommend:* keep replacing both. A phase-one body describes the run that wrote the spec:
     the paths that run changed outside `openspec/changes/` and did not publish, and an excerpt
     of its transcript. Neither tells a phase-two reviewer about the code, and the role's
     `reviewers`, whom phase two asks, are often not the person who approved the spec.

### Facts still to measure

- **Unmeasured: one review per author** (task 1.2). The design assumes `latestOpinionatedReviews`
  returns one decisive review per author and names the commit each was submitted against. If it
  does not, task 3.1 reads the reviews from REST instead and keeps each author's latest decisive
  one.
- **Unmeasured: `Answers #n` closes nothing on merge** (task 1.3). The event it creates was
  measured; the merge was not. If merging closes the issue, the adapter's non-closing reference
  becomes a plain mention of the issue's URL, and task 1.3 measures that form instead.
- **Unmeasured: the cost of review data in discovery** (task 3.4). Task 3.4 records the
  figures before and after, and the owner decides from them. The fallback reads reviews only for
  an Igor's own open artifacts, in a second request.
- **Unmeasured: telling a clean merge of the base from one with a resolved conflict** (task 3.5).
  The design assumes the loop can tell by merging the commit's two parents again in its own
  clone and comparing the result with the commit's tree. If it cannot, every merge of the base
  supersedes a review, and the reviewer approves again after each catch-up. That costs the
  reviewer time, and it never starts phase two on a spec nobody approved.

### Gaps the requirements leave

Each is a decision for the repository's owner. Until it is made, the requirements stay as
written.

- **A claim lost during phase two leaves nothing to resume the item.** *A resumed run commits
  onto the artifact's head* commits what exists. That moves the artifact past phase one and
  supersedes the approval, and an approval past phase one starts nothing. Only a person's change
  request, or a person finishing the code, moves the item on.
    - **Keep the requirement as written.** The item waits for a person, and the message on the
    item names what exists.
  - **Commit nothing where phase two loses its claim,** so the approval stays actionable and a
    later cycle runs phase two again. That requirement would keep its rule for revisions only,
    and the lost run's work would be discarded.
    - *Recommend:* keep the requirement. The partial work stays where the reviewer can see it.
- **How the consistency read runs.** *Each hand-back follows a consistency read* says the read
  covers the change and is committed. It does not say who runs it, what it spends, or what the
  Igor does when it cannot run.
    - **The worker runs it inside its own run,** within that run's spend. The worker signs the
    read with spec-check's script, which prints the `Spec-check:` value, and the loop puts that
    value on the commit it builds. The requirement would gain two rules, with a scenario each:
    the loop requests review only where that trailer covers the branch's head, and otherwise the
    Igor hands the item off saying so.
  - **The loop starts a separate run for the read,** through the budget gate, after the
    worker's. The requirement would say so, and each hand-back would cost one more run.
      - *Recommend:* the worker runs the read. `signed-publishing` (#153) works the same way: the
    worker signs, and the loop only verifies the signature and copies its value onto the commit.
- **A handoff on the item while the artifact is open.** A revision or phase two that changes
  nothing replies on the artifact and defers nothing. A run that hands off on the item for
  another reason, such as a catch-up conflict nobody could resolve, does defer the item. *A
  resumed item passes the stop gate and the deferral gate* sends a resumed item through the
  deferral gate, which a deferred item fails. So a later approval or change request is never
  acted on, and nobody is told. Either an actionable review on the Igor's own artifact lifts the
  deferral, or the rule stays and the handoff says that a reply on the item is needed.
  *Recommend:* an actionable review lifts the deferral.
- **A lane that excludes by age.** A role's `lane` can exclude items older than a number of
  days (`age` with `max_days`, in `role-config`), and *A resumed item passes the stop gate and
  the deferral gate* applies the lane to a resumed item. An item whose spec waited for review
  past that age is excluded when the approval arrives, and the approver is told nothing. Either
  a resumed item is exempt from the lane's `age` constraint, or the Igor replies on the artifact
  that the lane now excludes the item. *Recommend:* exempt a resumed item from `age`, and from
  no other lane constraint.
- **Decision records at phase one.** The spec-check skill keeps a capability's decision record
  at `openspec/specs/<capability>/decisions.md` and has a spec pull request edit it. That path
  is outside `openspec/changes/**`, so phase one drops the edit, and a person who pushes one
  moves the artifact past phase one, where an approval starts nothing. Either phase one's
  confinement and the phase reading also admit decision records, or records wait for phase two.
  *Recommend:* admit them, in *Phase one publishes a specification and nothing else*, *An
  artifact's phase is read from its diff* and `task-execution`'s carry rule.
- **Five requirements in force that this change contradicts without a delta,** in three places:
  - `work-claiming`'s *An item handed to an Igor waits for work already in flight* and *Giving
    a claim back never takes back a person's hand-over* exempt only a catch-up, where *Resuming
    is not a claim of a hand-over* also exempts a revision and phase two.
  - `task-execution`'s *Work finished before a claim is lost is offered, not discarded*
    publishes a loss as a draft, where *A resumed run commits onto the artifact's head* leaves
    the draft state alone.
  - `graceful-handoff`'s *An Igor never goes silent on a claimed item* and `work-triage`'s *An
    item handed back is not re-worked until something answers* put a handoff on the item and
    defer it, where a revision or phase two that changes nothing replies on the artifact and
    defers nothing.

  Stating each exception takes a MODIFIED delta. #242, #173, #216 and #141 each modify at least
  one of the five, so issue #204's archive order would need a place for this change before or
  after each of them. *Recommend:* add the five deltas and place the change in #204.
- **`signed-publishing` (#153) as a dependency.** *Phase two runs bug-hunter before publishing
  and hands back after* reads the role's `skills` key, which only #153 adds; in force, a role
  file naming `skills` is refused. Either this change declares `Builds on:` #153 and archives
  after it, where issue #204's order has it archive before #153, or the requirement moves to
  #153. *Recommend:* move it. #153 already has a requirement for when a role's skill steps run,
  phase two's included, so this change's requirement would add nothing beside it.
- **A merged spec's question.** *A spec pull request merged before phase two defers its item*
  leaves three points open. In force, anyone's reply or an edit lifts a deferral, and the
  requirement does not say what the item does then. "Once" cannot rest on the deferral record:
  that record is a cache, and after losing it the Igor would ask again. And the requirement
  does not say whether a `Bot` account with write access can give the reply. *Recommend:* a
  reply restarts the item only when its author is a person, not a `Bot` account, and has write
  access; any other reply leaves the item deferred; and before asking, the Igor looks among the
  item's comments for a question it already posted, and does not ask twice.
- **A role whose `workflow` changes while its artifact is open,** and a one-phase role's
  artifact that happens to hold only `openspec/changes/`. Neither has a stated treatment.
  *Recommend:* the phase rules apply to an artifact only while its role's `workflow`, after
  inheritance, is `two-phase`. Otherwise it is treated as a one-phase role's artifact: skipped
  as work in flight, and caught up when it cannot merge.
- **Whether a phase-one revision rewrites the body.** This change leaves the body alone and
  names dropped paths in the reply. `signed-publishing` (#153) and `review-evidence` (#190)
  rewrite the description on every revision. *Recommend:* follow #153 and #190, and keep the
  dropped paths of every run in the rewritten body.
- **A closed spec pull request is never resumed.** Only open pull requests are in flight, so
  the requirement of that name states what already holds. *Recommend:* keep it. It costs one
  scenario and stops an implementation loosening the rule.
- **The wording of what people read.** `tasks.md` describes four texts and does not carry them
  word for word: the question asked after a merged spec, the title marker, the body's opening,
  and the sentence a resumed run's claim message adds to name the artifact. *Recommend:* the
  owner writes the question, the change's author writes the other three, and the tasks carry
  all four in fenced blocks.

## Interactions with open work

- **#140 `directed-interaction`.** It is not needed for the go signal, which is a review and
  not a mention. They coexist without either depending on the other. A mention on a spec pull
  request can still ask a question, and is answered under `directed-interaction`'s rules. A
  mention can never be a go signal, and neither can any comment text: "LGTM, go ahead" in a
  comment starts nothing. An approving review whose body mentions an Igor is still a review,
  and it is the review that counts. Where #139's bug-hunter decisions are answered by mention
  at phase two, that is #140's "answer to a question the Igor asked", on the same pull request,
  and nothing here changes it.
- **#140, #143, #153 and #216 rewrite `role-config`'s key list and its Override list.** None of
  them includes `workflow`, which this change adds to both, so whichever archives last must keep it.
- **#120 `rename-arrives-whole`.** It refuses a run that leaves a path whose content the loop
  cannot read, a phase-one run included, and says the two changes' authors are to settle the
  phase-one case. This change drops such a path where it lies outside `openspec/changes/`, and
  names it. The two disagree on that case until one is amended.
- **#141 `closed-pr-defers`.** A closed spec pull request is an Igor's own pull request closed
  without merging, so #141's rule covers it with nothing added: defer, ask once, and restart
  only on an answer from someone with write access. This change adds only what #141 can't say
  about a phase it doesn't know exists: a closed spec pull request is never resumed. That already
  holds, because only open pull requests are in flight, and it is stated so no implementation
  loosens it. The merged-at-phase-one case (question 7) mirrors #141's rule.
- **#156 `one-claiming-surface`.** It makes every Igor a GitHub App and requires a person to
  approve every Igor pull request. The go signal relies on both: the `Bot` account type is how
  an Igor's review is excluded.
- **#146 `claim-window`.** Phase two and each revision take an ordinary claim through
  `takeClaim`, so *A claim that cannot be kept is given back, out loud* applies to them
  unchanged. Nothing here depends on #146 landing first.
- **#153 `signed-publishing`.** Phase two runs its bug-hunter step where the role's `skills`
  list names `bug-hunter`. This change specifies only where the step sits, after the
  implementation and before the commit and the title and body update. #153 owns how it runs,
  the trailers every commit carries and the signed replies, and issue #139 defers to it.
- **#125 `carry-only-what-happened`.** It states its rule over paths, and phase one's confinement
  is stated over paths too. They are independent filters on the same list. Confinement runs after #125's rule.
- **`budget-pacing`, #143.** Phase two and revisions are ordinary spends through the gate, and
  whatever that gate becomes, they go through it.

## Risks

- **Review data widens the discovery request.** `latestOpinionatedReviews` and `headRefOid` on
  every cross-referenced pull request add to the GraphQL cost of each page. Measure before and
  after on a real query (task 3.4).
- **A slow approval on a fast base.** Merges don't supersede a review, so this doesn't stall. A
  base that conflicts again every cycle is still bounded by the catch-up's own rule.
- **Repositories that dismiss stale approvals.** With that protection on, a catch-up merge
  dismisses the approval, and phase two waits for a new one. This is the safe direction.

- **A mention alone already makes an issue "in flight".** A non-closing mention of an issue in
  any open pull request's body creates the `CROSS_REFERENCED_EVENT` that `inFlightFrom` reads,
  and `inFlightFrom` returns the first open pull request it finds. So an issue that an unrelated
  open pull request merely discusses is skipped as work in flight. Observed on 2026-09-28: issue
  #139 reads as in flight because open PR #140 mentions it. Filed as #151. Counting only real
  links (`willCloseTarget`) would make phase one's `Answers #n` pull request invisible. So once
  #151 stops counting a bare mention, an Igor's own phase-one pull request is recognised by its
  author and branch instead (see *Decided: how a phase-one pull request stays in flight*). Until
  #151 lands, phase one relies on the mention event, so this change neither fixes nor worsens the
  problem; a spec pull request that discusses another issue still makes
  that issue skip.

## Roads not taken

- **A second pull request for phase two.** It would split the review conversation across two
  pull requests, and leave the first, a spec with nothing built, for someone to merge or close.
- **Recording the phase on the state branch.** It is a cache, and a lost cache would put a
  phase-two artifact back through phase one.
- **A mention as the go signal.** It is text, and it needs `directed-interaction`. The review is
  structured data a person already produces.
- **Confining phase one through the worker's instructions alone.** Instructions are the steerable
  channel. The loop enforces the action space so that it holds when the worker is steered.
- **`reviewDecision` as the signal.** It counts only reviewers that branch protection counts, so
  it can't include a store-level reviewer without write access. It also reports nothing on a
  repository without required reviews.
