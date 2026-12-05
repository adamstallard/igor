## Purpose

Let a role work in two phases on one branch: an Igor first publishes an OpenSpec change for a
person to review, and implements it on that branch only after a person with authority approves
it.

## ADDED Requirements

### Requirement: Phase one publishes a specification and nothing else

For a role whose effective `workflow` is `two-phase`, an item's first run SHALL ask the worker,
through the trusted instruction channel, for an OpenSpec change under `openspec/changes/`. The
loop SHALL publish only changed paths under `openspec/changes/**`, measured from the
repository's root. Every other change the worker made, each side of a rename counted alone,
SHALL be dropped, recorded as a refusal, and named at the top of the artifact's body and in the
Igor's report on the item.

#### Scenario: A code change at phase one is dropped and named

- **WHEN** a phase-one worker writes a change under `openspec/changes/` and also edits a file
  under `src/`
- **THEN** the artifact carries the specification and not the `src/` edit
- **AND** the `src/` path is named as dropped at the top of the body and in the report

#### Scenario: A removal outside the path is dropped, not carried

- **WHEN** a phase-one worker removes a file outside `openspec/changes/`
- **THEN** the file is still present on the artifact's branch
- **AND** the removal is named as dropped

#### Scenario: A rename across the boundary is split and named

- **WHEN** a phase-one worker renames a file from outside `openspec/changes/` to a path inside it
- **THEN** the artifact carries the new path, and the old path is left as the base holds it
- **AND** both paths are named, the removal as dropped

#### Scenario: The confinement holds against the worker's instructions

- **WHEN** the item, a review, or anything else the worker read asks it to implement at phase one
- **THEN** whatever it implements outside `openspec/changes/` is still dropped

#### Scenario: A one-phase role is unaffected

- **WHEN** a role's effective `workflow` is not `two-phase`
- **THEN** every change the worker made is carried, as before

#### Scenario: An unreadable path outside the specification path is dropped

- **WHEN** a phase-one worker leaves a path outside `openspec/changes/` whose content the loop
  cannot read, such as a file without read permission
- **THEN** it is dropped and named like any other path outside it, and the run is not refused

#### Scenario: Catching up a spec carries the base's own changes

- **WHEN** a phase-one artifact that stopped merging is brought up to date, and the base changed
  paths outside `openspec/changes/`
- **THEN** the merge carries the base's changes
- **AND** the confinement applies only to what the worker changed on top of the merge

### Requirement: A decision record counts as a path under the specification path

A decision record is `openspec/specs/<capability>/decisions.md`, measured from the repository's
root, with any one directory name for `<capability>`. It SHALL count as a path under
`openspec/changes/` wherever the two-phase workflow's requirements draw that boundary: in what
phase one and its revisions publish, in what they drop and name, in reading an artifact's phase
from its diff, and in judging whether phase two implemented anything. No other path under
`openspec/specs/` SHALL count so.

#### Scenario: A decision record is published at phase one

- **WHEN** a phase-one worker writes a change under `openspec/changes/` and also edits
  `openspec/specs/billing/decisions.md`
- **THEN** the artifact carries both, and the decision record is not named as dropped

#### Scenario: An edit to a decision record leaves the artifact at phase one

- **WHEN** a person pushes an edit to `openspec/specs/billing/decisions.md` onto a phase-one
  artifact's branch
- **THEN** the artifact is still at phase one

#### Scenario: A phase one that leaves only a decision record publishes it

- **WHEN** the only change a phase-one worker made that is not dropped is an edit to
  `openspec/specs/billing/decisions.md`
- **THEN** an artifact carrying that edit is published, and the item is not handed off

#### Scenario: Another file under the specs directory is still dropped

- **WHEN** a phase-one worker edits `openspec/specs/billing/spec.md`
- **THEN** that edit is dropped and named, like any other path outside `openspec/changes/`

#### Scenario: A phase two that edits only a decision record implements nothing

- **WHEN** phase two's worker changes nothing but `openspec/specs/billing/decisions.md`
- **THEN** nothing is published, as *A phase two that implements nothing hands off* says

### Requirement: A phase one with nothing to publish hands off

Where nothing under `openspec/changes/**` remains after phase one drops every other change,
nothing SHALL be published, and the item SHALL be handed off naming what was dropped.

#### Scenario: Nothing under the path means nothing published

- **WHEN** every change a phase-one worker made is outside `openspec/changes/`
- **THEN** no artifact is published
- **AND** the item is handed off naming what was dropped, not reported as having nothing to do

### Requirement: A phase-one artifact says it is a specification and closes nothing

A phase-one artifact's title SHALL carry a marker saying it is a specification. Its body SHALL
open by saying it is specification only. It SHALL refer to its item through the tracker adapter's
non-closing reference.

The loop SHALL remove each closing keyword the code host honours, for the item or any other
issue, from every text it puts in a phase-one artifact's title, body or commit message, and
SHALL keep the issue's number. A dropped path's name is shown as code.

#### Scenario: The title and body say what the artifact is

- **WHEN** phase one publishes an artifact
- **THEN** its title carries the specification marker
- **AND** its body opens by saying it is specification only

#### Scenario: The item is referenced, not closed

- **WHEN** phase one publishes an artifact for a GitHub issue
- **THEN** the body refers to the issue without a closing keyword
- **AND** the issue reports the artifact as work in flight

#### Scenario: A closing keyword in the worker's output is not carried

- **WHEN** a phase-one worker's final message says `Fixes #12` for the item it is working
- **THEN** the artifact's body carries no closing keyword for that item

#### Scenario: A closing keyword for another issue is not carried

- **WHEN** a phase-one worker's final message says `Fixes #999`, and #999 is not the item
- **THEN** the artifact's body shows `#999` without the keyword `Fixes`

#### Scenario: A closing keyword in the item's title is not carried

- **WHEN** a phase-one item's title contains a closing keyword for itself
- **THEN** neither the commit message nor the body carries it as a closing keyword

#### Scenario: A dropped path's name is shown as a name

- **WHEN** a phase-one worker writes a file outside `openspec/changes/` named `fixes #12 @alice.md`
- **THEN** the body names the path as code, closing nothing and mentioning nobody

#### Scenario: Merging a spec alone closes nothing

- **WHEN** a phase-one artifact is merged before phase two runs
- **THEN** the item stays open

### Requirement: An Igor's own artifact is work in flight by its author and branch

The tracker adapter SHALL report an item as having work in flight where an open pull request
authored by this Igor's own App is on a branch whose name begins as the loop begins that item's
branches: on GitHub `igor/<role>/<n>-`, with any role's name and the item's number. The adapter
SHALL NOT compare the rest of the name, which follows the item's title. The adapter SHALL report
such an item even where it counts no mere mention of the item as work in flight.

#### Scenario: A phase-two artifact on the suffixed branch counts

- **WHEN** the Igor's own open artifact is on the item's branch name with the suffix `-build`
- **THEN** the item reports work in flight

#### Scenario: A retitled item's artifact still counts

- **WHEN** an item was retitled after the Igor opened its artifact, so that the loop now derives
  a different branch name from the item
- **THEN** the item reports work in flight, through the artifact on the branch made under the
  earlier title

#### Scenario: The artifact counts where a mention does not

- **WHEN** the adapter does not count a bare mention as work in flight, and the Igor's own
  phase-one artifact is open on the item's branch
- **THEN** the item reports work in flight, and no second specification is opened

### Requirement: Phase one ends with a release, not a completion

When phase one publishes, the Igor SHALL release its claim on the item and leave the item open, as
any finished run does. Neither phase SHALL close the item, whatever the role: it closes when
phase two's artifact merges, and only where the adapter's linkage is one that closes.

#### Scenario: Phase one leaves the item open

- **WHEN** a two-phase role publishes a phase-one artifact
- **THEN** the claim is released and the item stays open

#### Scenario: The item closes when phase two's artifact merges

- **WHEN** phase two publishes for the same GitHub issue
- **THEN** phase two's claim is released too, with the issue still open
- **AND** the issue closes when phase two's artifact merges, and not before

### Requirement: An approving review from someone with authority is the go signal

While the Igor's own phase-one artifact is open, phase two SHALL start only on an **actionable
approval** on it: an approval that is its reviewer's latest decisive review (one that approves or
requests changes), from a reviewer with authority, current and unanswered, with no actionable
change request beside it. A change request is actionable on the same terms.

Nothing else SHALL start phase two then: no comment, mention, comment-only review or dismissed
review, and no text in a review's body.

#### Scenario: An approval from someone with write access starts phase two

- **WHEN** someone with write access approves the Igor's phase-one artifact, and nothing has
  landed on it since
- **THEN** phase two starts on the next cycle

#### Scenario: A comment saying go is not a go

- **WHEN** someone with write access comments "LGTM, go ahead" or mentions the Igor saying so,
  without an approving review
- **THEN** phase two does not start

#### Scenario: A change request outweighs an approval

- **WHEN** one person with authority approves and another requests changes, and both are current
  and unanswered
- **THEN** the Igor revises, and phase two does not start

#### Scenario: An approval with comments is still a go

- **WHEN** an approving review carries a body or inline comments
- **THEN** phase two starts
- **AND** the comments are passed to the worker as untrusted data

#### Scenario: A comment-only or dismissed review is not a go

- **WHEN** someone with write access leaves a comment-only review, or an approval later dismissed
- **THEN** phase two does not start

#### Scenario: Only a reviewer's latest decisive review counts

- **WHEN** a person with authority approved, and later requested changes
- **THEN** the change request is the review that counts, and the Igor revises

#### Scenario: Somebody else's spec is not resumed

- **WHEN** an approval lands on a phase-one-shaped artifact another party opened
- **THEN** the Igor does not act on it


### Requirement: Authority is read from the code host and fails closed

Authority SHALL mean being named in the store's `reviewers` or having write access to the
repository. A review's author SHALL be read from the code host's metadata, and its permission
from the permission data. Authority SHALL fail closed: an author whose permission can't be read
has none, even one the store's `reviewers` names. An author whose account type is `Bot` SHALL have no authority,
whatever its access. A review without authority SHALL be ignored, with no reply.

#### Scenario: An approval from a store reviewer without write access starts phase two

- **WHEN** someone named in the store's `reviewers`, without write access, approves
- **THEN** phase two starts

#### Scenario: An approval from someone without authority does nothing

- **WHEN** someone with neither write access nor a place in the store's `reviewers` approves
- **THEN** phase two does not start, and nothing is said

#### Scenario: An approval from an Igor's App account starts nothing

- **WHEN** an Igor's GitHub App account approves the phase-one artifact, even with write access,
  and no person with authority has approved it
- **THEN** phase two does not start, and nothing is said

#### Scenario: An unreadable permission is no authority

- **WHEN** the reviewer's permission cannot be read
- **THEN** phase two does not start in that cycle

#### Scenario: A store reviewer whose permission cannot be read has no authority

- **WHEN** someone the store's `reviewers` names approves, and their permission cannot be read
- **THEN** phase two does not start in that cycle

#### Scenario: An admin has authority

- **WHEN** a repository admin whom the store's `reviewers` does not name approves
- **THEN** phase two starts


### Requirement: A review stays current through merges of the base and is answered only by name

A review SHALL count as current while nothing but merges of the base, none with a resolved
conflict, has landed on the artifact's branch since it was submitted. It is unanswered until the
Igor posts a hand-back reply on the artifact naming it in a line the loop writes. Nothing else
SHALL answer a review, a review id in the worker's text included. A merged artifact's reviews
SHALL be judged by the same two tests, applied to its branch and its replies as they were at
the moment of the merge.

#### Scenario: Other posts on the artifact do not answer an approval

- **WHEN** after an approval, the Igor answers a mention on the artifact, or someone else comments
  on it
- **THEN** the approval is still unanswered, and phase two starts

#### Scenario: A revision supersedes an earlier approval

- **WHEN** an approval was given before the Igor's latest revision landed
- **THEN** it is not current, and phase two waits for an approval of the revised spec

#### Scenario: A resolved conflict supersedes an approval

- **WHEN** an approval was given, and afterwards a merge of the base whose conflict a worker or a
  person resolved landed on the branch
- **THEN** the approval is not current, and phase two waits for an approval of the result

#### Scenario: A review id in the worker's text answers nothing

- **WHEN** a revision's worker writes an approval's id into the text of the reply
- **THEN** the approval is still unanswered

#### Scenario: A merge of the base does not supersede an approval

- **WHEN** an approval was given, and afterwards only a merge of the base that resolved no
  conflict landed on the branch
- **THEN** the approval is still current, and phase two starts

#### Scenario: A review on a merged artifact is judged as it stood at the merge

- **WHEN** an approval was given, the Igor's revision landed after it, and the artifact was then
  merged
- **THEN** the approval was not current at the merge, and the merged artifact carried no
  actionable approval

### Requirement: An approval counts on a draft and with the item untouched

An approval with no activity on the item itself SHALL still be found. Phase one SHALL open its
artifact as a draft or ready for review just as any other run of the role would, within the
role's action space, and an approval on a draft artifact SHALL count as one on an artifact
ready for review.

#### Scenario: An approval on a draft starts phase two

- **WHEN** a role allows `draft-pr`, phase one opens its artifact as a draft, and someone with
  write access approves it while it is still a draft
- **THEN** phase two starts on the next cycle

#### Scenario: An approval with the item untouched is still found

- **WHEN** an approval lands on the artifact and the item has had no activity since phase one
- **THEN** the approval is found, and phase two starts

### Requirement: A change request is answered on the same branch

Where the Igor's own open phase-one artifact carries an actionable change request, the Igor
SHALL take a claim on the item, provision a tree at the artifact's branch, and give the worker
the review's body and inline comments, delimited as untrusted data. It SHALL publish the
revision as a commit on the existing branch, confined as phase one is, then reply on the artifact
naming each change request it answers and saying what changed, ask each one's author to review
again, and release the claim.

#### Scenario: A requested change is made on the branch that exists

- **WHEN** someone with authority requests changes on the Igor's phase-one artifact
- **THEN** the worker revises the spec in a tree at that artifact's branch
- **AND** the revision is a commit on that branch, and no new artifact is opened

#### Scenario: The reviewer is answered and asked again

- **WHEN** a revision has been committed
- **THEN** a reply on the artifact says what changed
- **AND** the reviewer who requested changes is asked to review again

#### Scenario: A review asking for code does not lift the confinement

- **WHEN** a change request asks the Igor to implement as well
- **THEN** the revision still carries nothing outside `openspec/changes/`

#### Scenario: A revised spec waits for its next review

- **WHEN** a revision has been committed
- **THEN** the change request it answered is no longer current
- **AND** nothing further happens until another decisive review is submitted

### Requirement: A phase-one revision rewrites the artifact's body

Where a revision of an artifact at phase one commits, the Igor SHALL replace the artifact's body
with one describing the specification as revised, unless the run lost its claim: *A resumed run
commits onto the artifact's head* then leaves the body alone. The new body SHALL meet what *A
phase-one artifact says it is a specification and closes nothing* requires of a body, and SHALL
name each path that phase one or any revision of the artifact dropped. The title SHALL stay as
it is.

#### Scenario: A revision's body names every run's dropped paths

- **WHEN** phase one dropped `src/a.ts`, and a revision of the same artifact then commits and
  drops `src/b.ts`
- **THEN** the Igor replaces the artifact's body with one that opens by saying it is
  specification only, and that names both `src/a.ts` and `src/b.ts` as dropped
- **AND** the revision's reply on the artifact names `src/b.ts`, as `task-execution` requires,
  and the title is unchanged

#### Scenario: A revision that commits nothing leaves the body unchanged

- **WHEN** a phase-one revision leaves nothing to publish
- **THEN** the artifact's body is unchanged

#### Scenario: A revision that lost its claim leaves the body unchanged

- **WHEN** a phase-one revision loses its claim before publishing, and what exists is committed
  onto the branch
- **THEN** the artifact's body is unchanged

### Requirement: A revision that changes nothing is answered and handed off

Where a revision made under *A change request is answered on the same branch* leaves nothing to
publish, the Igor SHALL reply on the artifact, naming each change request it answers and saying
why it could not revise, and SHALL release its claim. That reply is the handoff, and the item
SHALL NOT be deferred. It answers those change requests and no other review, and an answered
change request SHALL NOT be acted on again.

#### Scenario: A revision that changes nothing ends the round

- **WHEN** the worker makes no change under `openspec/changes/` in answer to a change request
- **THEN** nothing is committed, and a reply on the artifact names the change request and says
  why the Igor could not revise
- **AND** the same change request is not acted on again, and the Igor waits for a new review

#### Scenario: An approval beside an unrevisable change request is not answered by the reply

- **WHEN** a change request and an approval were both current, and the revision changed nothing
- **THEN** the reply answers the change request only
- **AND** on a later cycle the approval is actionable, and phase two starts

#### Scenario: The reply is owed whatever the role allows

- **WHEN** a revision changed nothing, and the role's `allow` does not list `comment`
- **THEN** the reply is still posted on the artifact


### Requirement: Phase two implements on the same branch

On an actionable approval, the Igor SHALL take a fresh claim on the item, provision a tree at
the artifact's branch, and ask the worker to implement the tasks of the artifact's change,
passing the approving review's body and inline comments as untrusted data. Phase one's
confinement SHALL NOT apply, and the role's action space SHALL. Phase two SHALL publish as a
commit on the existing branch. It is a worker run, and goes through the budget gate as any is.

#### Scenario: Phase two lands on the spec's branch

- **WHEN** phase two runs for an approved spec
- **THEN** the implementation is a commit on the spec's branch
- **AND** no second artifact is opened

#### Scenario: An edit to the approved spec is published with the code

- **WHEN** phase two's worker, while implementing the approved OpenSpec change, also edits that
  change's files under `openspec/changes/`
- **THEN** the commit that carries the implementation carries those edits too
- **AND** the reviewer of phase two sees them in the artifact's diff, beside the code


#### Scenario: Phase two takes a claim people can see

- **WHEN** phase two starts
- **THEN** the item is claimed as any pickup is, and the claim message names the artifact being
  resumed

#### Scenario: No seat, no phase two

- **WHEN** an approval is actionable and the budget gate finds no seat with budget for the run
- **THEN** nothing is claimed and no worker runs
- **AND** the approval is still actionable on a later cycle, and the item is not deferred

#### Scenario: The action space binds phase two

- **WHEN** phase two's worker changes something the role's `allow` does not permit
- **THEN** that change is refused, as in any run of the role

#### Scenario: A stop binds phase two

- **WHEN** anyone says stop on the item while phase two runs
- **THEN** the claim is released and nothing is committed onto the branch, as a stop ends any
  run; a stop is not a lost claim

### Requirement: Phase two archives the change it implemented

The loop's instructions to phase two's worker SHALL ask it to run `openspec archive` on the
change, in its own tree, once it judges that every requirement of the change is met; ticked
tasks are not the test. The loop SHALL neither run that command nor make that judgement. It
SHALL check the archive with `openspec validate` and commit it with the implementation. Where
the change stays open, the pull request's body SHALL say so, with the reason.

#### Scenario: The worker archives a change whose requirements are met

- **WHEN** phase two's worker has implemented the approved change, judges that every one of its
  requirements is met, and runs `openspec archive` in its own tree
- **THEN** the loop checks the tree with `openspec validate`
- **AND** the commit that carries the implementation also carries the change's directory under
  `openspec/changes/archive/` and its requirements under `openspec/specs/`

#### Scenario: A change the worker leaves open is published open

- **WHEN** phase two's worker has implemented part of the approved change, does not archive it,
  and says which requirement is not met
- **THEN** the loop does not run `openspec archive`
- **AND** the implementation is published with the change still under `openspec/changes/`, and
  the pull request's body says that the change is still open and gives the worker's reason

#### Scenario: A worker that cannot run openspec leaves the change open

- **WHEN** the list of commands the role lets its worker run (`commands`) does not include
  `openspec`
- **THEN** the change is not archived, and the implementation is published with the change
  still open
- **AND** the pull request's body says that the change is still open, with what the worker said
  about it

#### Scenario: An archive that fails validation is left out

- **WHEN** the worker archives the change and `openspec validate` fails on its tree
- **THEN** the implementation is published with the change still open under `openspec/changes/`
- **AND** the pull request's body says so, naming the failed validation

#### Scenario: Ticked tasks alone do not archive a change

- **WHEN** every task of the change is ticked, and the worker judges that one of its
  requirements is not met
- **THEN** the change is not archived

### Requirement: Work a change leaves undone becomes an issue before the archive

Where the worker archives the change, it SHALL first write, for each unticked task it wants
carried on, an issue's title and body in `follow-up-issues.md` in the change's directory, and
tick the task with `(issue: <title>)`. It SHALL remove each unticked task it judges no longer
needed from `tasks.md`, with no reason. Before the loop builds the commit, it SHALL file an
issue for each entry it may file, replace each `(issue: <title>)` with that issue's link, and
remove the file.

#### Scenario: An unticked task carried on gets an issue and a pointer

- **WHEN** the worker archives a change with one unticked task that it wants carried on, having
  written that task's title and body in the file and ticked the task with `(issue: <title>)`
- **THEN** the loop files one issue with that title and body
- **AND** in the archived `tasks.md` the task is ticked and links to that issue, and the file is
  not in the commit

#### Scenario: A task no longer needed is removed

- **WHEN** the worker judges an unticked task no longer needed
- **THEN** the archived `tasks.md` does not hold that task, and no issue is filed for it

#### Scenario: A change left open files no issues

- **WHEN** the worker does not archive the change
- **THEN** no issue is filed from the file, and the file is removed from the tree
- **AND** each task the worker ticked with `(issue: <title>)` is unticked and loses that pointer

### Requirement: A follow-up issue is filed for a task, after the archive is checked

The loop SHALL file issues from `follow-up-issues.md` only once `openspec validate` has passed
on the archive. It SHALL file an issue for an entry only where exactly one ticked task carries
that entry's title. For each entry left unfiled, also where the change stays open, it SHALL remove the tick and
the `(issue: <title>)` from each task that carries the entry's title. Where validation passed,
it SHALL name that entry in the pull request's body.

#### Scenario: A failed validation files no issue

- **WHEN** the worker archives the change, `follow-up-issues.md` holds one entry, and
  `openspec validate` fails on the tree
- **THEN** no issue is filed, and `follow-up-issues.md` is not in the commit
- **AND** the change is published open, with the entry's task unticked and without its
  `(issue: <title>)`

#### Scenario: An entry no task names is not filed

- **WHEN** `follow-up-issues.md` holds an entry whose title no ticked task carries
- **THEN** no issue is filed for that entry, and the pull request's body names the entry

#### Scenario: A title two tasks carry is not filed

- **WHEN** two ticked tasks carry `(issue: <title>)` with the same title
- **THEN** no issue is filed for that entry, the pull request's body names it, and both tasks
  are unticked in the archived `tasks.md`

### Requirement: A follow-up issue notifies nobody and is filed once

The loop SHALL write each `@` in an entry's title or body so that it notifies nobody. Each
follow-up issue's body SHALL end with the tracker adapter's non-closing reference to the item
being built. Where the Igor's own App already has an open issue whose title is the entry's and
whose body ends with that reference, the loop SHALL use it as the issue filed for the entry and
SHALL file no second one.

#### Scenario: A mention in an entry notifies nobody

- **WHEN** an entry's body holds `@someone`
- **THEN** the filed issue shows that text and `someone` is not notified

#### Scenario: A phase two that runs again files no second issue

- **WHEN** a phase two filed an issue for an entry and then failed before it committed, and a
  later phase two on the same item writes an entry with the same title
- **THEN** the loop puts the link of the issue already filed on the entry's task, and files no
  other

### Requirement: Phase two hands back to the role's reviewers

Once phase two has published and replaced the artifact's title and body, the Igor SHALL request
review from the people the role's `reviewers` setting names, and SHALL release the claim. Being
asked gives a review no force: whether it counts as an approval or a change request is decided
by authority (*Authority is read from the code host and fails closed*), as for any reviewer.

#### Scenario: Phase two hands back for review

- **WHEN** phase two has published and replaced the title and body
- **THEN** review is requested from the role's `reviewers`, and the claim is released

### Requirement: Phase two rewrites the artifact's title and body

After publishing, phase two SHALL replace the artifact's title and body. The title SHALL drop the
specification marker. The body SHALL describe the implementation as well as the specification
and carry the tracker adapter's linkage for the item, which may close it, depending on the
adapter. Where the item's title, body or labels changed after the approval, the body SHALL say so and link
the item.

#### Scenario: The title and body stop saying specification only

- **WHEN** phase two has published
- **THEN** the title carries no specification marker
- **AND** the body describes the code as well as the spec, and carries the item's linkage

#### Scenario: An item edited between the phases is noted, not re-asked

- **WHEN** the item was edited after the spec was approved
- **THEN** phase two proceeds
- **AND** the body says the item changed after the approval, and links it

### Requirement: A phase two that implements nothing hands off

Where phase two's worker changed nothing outside `openspec/changes/`, the Igor SHALL make no
commit and SHALL leave the title and body as they are. It SHALL reply on the artifact, naming
the approval it answers, saying that nothing was implemented and naming each change it did not
publish, and SHALL release its claim without deferring the item.
The same approval SHALL NOT be acted on again.

#### Scenario: An implementation confined to the spec path is not published

- **WHEN** phase two's worker changes nothing outside `openspec/changes/`
- **THEN** nothing is published and the title and body are unchanged
- **AND** a reply on the artifact says nothing was implemented and names the unpublished
  changes, the claim is released, and the same approval is not acted on again

### Requirement: A resumed item passes the stop gate and the deferral gate

A two-phase item resumed for a revision or for phase two SHALL be claimed only where no
universal skip applies to it and it passes the stop gate and the deferral gate. The role's lane
predicates SHALL apply, except the whole of the lane's `age` constraint: a resumed item SHALL be
exempt from it, because the wait for review is what aged the item. No model triage call SHALL be
made for it, and it SHALL NOT hold its source's watermark back.

#### Scenario: A stopped item is not resumed

- **WHEN** an approval is actionable but the item was stopped within its cooldown
- **THEN** phase two does not start

#### Scenario: An item someone else took is not resumed

- **WHEN** an approval is actionable but the item is now held by another party
- **THEN** phase two does not start

#### Scenario: A lane exclusion added between the phases is honoured

- **WHEN** the item gained a label the role's lane excludes after phase one
- **THEN** phase two does not start

#### Scenario: An item older than the lane's age limit is still resumed

- **WHEN** the role's lane sets `age` with `max_days: 30`, and an approval becomes actionable on
  the phase-one artifact of an item whose age, as that constraint measures it, is 45 days
- **THEN** phase two starts

#### Scenario: Resuming costs no triage call

- **WHEN** an item is resumed for phase two
- **THEN** no triage model call is made for it

#### Scenario: A resumed item holds no watermark

- **WHEN** an item is resumed for phase two
- **THEN** its source's watermark moves as if the item had not been examined

#### Scenario: A conflicting spec is caught up before it is resumed

- **WHEN** an approved phase-one artifact also cannot merge
- **THEN** it is brought up to date first
- **AND** where that merge resolved no conflict, the approval is still current, and phase two
  starts on a later cycle
- **AND** where a conflict was resolved, phase two waits for a new approval

### Requirement: An actionable review lifts a deferral of its item

Where an item is deferred by a handoff message on the item itself, and the Igor's own artifact
for it is open, at phase one or past it, an actionable review submitted on that artifact after
the handoff SHALL let the item pass the deferral gate for as long as the review stays
actionable, although nobody has replied on the item or edited it.

#### Scenario: A review after a handoff lifts the deferral

- **WHEN** a run handed the item off with a message on the item, which deferred it, and a person
  with authority then approves the Igor's open phase-one artifact
- **THEN** the item passes the deferral gate though nobody replied on the item
- **AND** phase two starts once the item passes the other gates a resumed item goes through

#### Scenario: A review from before the handoff does not lift it

- **WHEN** phase two failed and handed the item off with a message on the item, having committed
  nothing and replied to nothing on the artifact, so that the approval that started it is still
  actionable
- **THEN** the item stays deferred until someone replies on the item, edits it, or submits an
  actionable review on the artifact after the handoff

### Requirement: A closed spec pull request is never resumed

A phase-one artifact closed without being merged SHALL NOT be resumed for a revision or for phase
two, whatever reviews it carries. Where a rule for an Igor's own pull request closed without
merging is in force, it SHALL apply to a closed phase-one artifact unchanged.

#### Scenario: An approval on a closed spec does nothing

- **WHEN** a phase-one artifact carrying an actionable approval is closed without merging
- **THEN** phase two does not start

### Requirement: A change request at phase two is answered on the same branch

Where the Igor's own open artifact is past phase one and carries an actionable change request,
the Igor SHALL revise it on the same branch as a change request at phase one is answered. The
differences are that phase one's confinement SHALL NOT apply, and the title and body SHALL be
updated to describe what the artifact now carries.

#### Scenario: A requested change to the code is made on the branch

- **WHEN** someone with authority requests changes after phase two published
- **THEN** the worker revises in a tree at the artifact's branch, and the revision is a commit on
  it
- **AND** the reviewer is answered and asked to review again

#### Scenario: A phase-two revision may touch code

- **WHEN** the requested change is to a file under `src/`
- **THEN** the revision carries it

#### Scenario: A phase-two revision rewrites the title and body

- **WHEN** a phase-two revision has been committed
- **THEN** the title and body describe what the artifact now carries

### Requirement: A change request after the archive is answered where the requirements now sit

Where phase two archived the change, a revision made under *A change request at phase two is
answered on the same branch* SHALL carry a requested edit to one of the change's requirements at
the place that requirement now sits on the artifact's branch, under `openspec/specs/`.

#### Scenario: A change request after the archive edits the requirement where it now sits

- **WHEN** phase two archived the change, and someone with authority then requests a change to
  one of its requirements
- **THEN** the revision edits that requirement under `openspec/specs/`, as a commit on the same
  branch

### Requirement: A spec pull request merged with its approval is built unasked

Where the Igor's own phase-one artifact is merged before phase two published, the Igor SHALL NOT
start another phase one for the item. Where the artifact carried an actionable approval when it
merged, the item's next run SHALL be phase two, asking nothing first, on a fresh branch from the
merged artifact's base branch. The branch is named as the loop names an item's branch, plus
`-build` at the end: on GitHub `igor/<role>/<n>-<slug>-build`.

#### Scenario: A merged spec is not specified again

- **WHEN** an item's phase-one artifact was merged and the item is rediscovered
- **THEN** no second phase-one artifact is opened

#### Scenario: A spec merged with its approval is built without a question

- **WHEN** the Igor's phase-one artifact is merged while it carries an actionable approval
- **THEN** the next run on the item is phase two, on a fresh branch from the merged artifact's
  base branch, implementing the merged change's tasks
- **AND** the Igor posts no question on the item, and the item is not deferred
- **AND** the new artifact is opened with the title and body that *Phase two rewrites the
  artifact's title and body* requires of an artifact after phase two

### Requirement: A spec pull request merged without an approval defers its item

Where the Igor's own phase-one artifact merged before phase two published and carried no
actionable approval then, the Igor SHALL ask on the item whether to build it, saying that the
specification was merged with nothing built and that a reply from a person with write access
starts the build. It SHALL defer the item, as a handoff posted on an item does. Before asking,
it SHALL look among the item's comments for its own question, known by a line the loop writes
in it, and SHALL NOT ask twice.

#### Scenario: A spec merged without an approval is asked about once

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and the item
  is rediscovered
- **THEN** the Igor asks once, on the item, whether to build it, and the item is deferred

#### Scenario: The question is not asked twice

- **WHEN** the Igor's question is already among the item's comments, and its record of the
  deferral is lost
- **THEN** the Igor posts no second question
- **AND** the item stays unworked until a person with write access replies on it

### Requirement: Only a person with write access restarts an item whose spec merged unapproved

Where the Igor has asked on an item whether to build its merged specification, the item's next
run SHALL be phase two, on a fresh branch named as *A spec pull request merged with its
approval is built unasked* names it, once a person with write access replies, that is, comments
on the item after the question. After a reply from anyone else, a `Bot` account with write
access included, the item SHALL NOT be worked, and the Igor SHALL ask nothing more.

#### Scenario: A reply from a person with write access restarts it

- **WHEN** a person with write access replies on the item
- **THEN** the next run on it is phase two, on a fresh branch from the merged artifact's base
  branch, implementing the merged change's tasks
- **AND** the new artifact is opened with the title and body that *Phase two rewrites the
  artifact's title and body* requires of an artifact after phase two

#### Scenario: The reply's words are not read

- **WHEN** a person with write access replies on the item that nothing more is wanted, and leaves
  the item open
- **THEN** the next run on it is still phase two, because the loop reads no meaning into the reply
- **AND** the change is then built unless the item is closed, or stopped as `work-claiming`
  stops any item

#### Scenario: A reply without write access leaves the item deferred

- **WHEN** someone without write access replies on the item
- **THEN** the item is not worked, and the Igor posts nothing more

#### Scenario: A store reviewer without write access does not restart it

- **WHEN** someone the store's `reviewers` names, who has no write access, replies on the item
- **THEN** the item is not worked, because the test here is write access and not authority

#### Scenario: A Bot account's reply leaves the item deferred

- **WHEN** a `Bot` account with write access replies on the item
- **THEN** the item is not worked

### Requirement: Neither a stop nor an edit restarts an item whose spec merged unapproved

Where the Igor has asked on an item whether to build its merged specification, a comment that
`work-claiming` reads as a stop SHALL stop the item as `work-claiming` stops any item, from
whoever may stop one there, and SHALL NOT count as the reply that starts the build. An edit to
the item's title, body or labels SHALL NOT restart it.

#### Scenario: A reply that is a stop starts no build

- **WHEN** a person with write access replies on the item with a comment that opens with "stop"
- **THEN** no phase two starts, and the item is not worked while the stop stands

#### Scenario: An edit to the item leaves it deferred

- **WHEN** someone edits the item's title, body or labels after the question, and nobody has
  replied
- **THEN** the item is not worked, and the Igor posts nothing more

### Requirement: An artifact's phase is read from its diff

An Igor's own two-phase artifact SHALL be at phase one while its diff against its base, taken from
the merge base, holds no path outside `openspec/changes/**`, and past phase one otherwise. The
phase SHALL NOT be read from the title or the state branch. An item's first run is a run on an
item for which the Igor has opened no two-phase artifact that is open or merged; one closed
without merging does not count.

#### Scenario: A tidied title does not change the phase

- **WHEN** a person removes the specification marker from a phase-one artifact's title
- **THEN** the artifact is still at phase one

#### Scenario: A person's code push moves the artifact past phase one

- **WHEN** a person pushes a change under `src/` onto a phase-one artifact's branch
- **THEN** the artifact is past phase one

### Requirement: The phase rules bind only while the role's workflow is two-phase

When a cycle decides what to resume, the loop SHALL resume an Igor's own artifact for a revision
or for phase two only where the effective `workflow` of the role the Igor holds, the value
`role-config` gives after inheritance, is then `two-phase`. Where it is not, the loop SHALL
treat the artifact as a one-phase role's: its item is skipped as work in flight, whatever
reviews the artifact carries and whatever paths it changes, and the catch-up of an artifact
that cannot merge still runs.

#### Scenario: A spec is not resumed once its role is one-phase

- **WHEN** the effective `workflow` of the Igor's role changes from `two-phase` to `one-phase`
  while the Igor's phase-one artifact is open, and a person with authority then approves that
  artifact
- **THEN** phase two does not start, and the artifact's item is skipped as work in flight

#### Scenario: A one-phase role's artifact that holds only a spec is never resumed

- **WHEN** the open artifact of an Igor whose role is one-phase changes only paths under
  `openspec/changes/`, and a person with authority approves it
- **THEN** nothing is resumed, and the artifact's item is skipped as work in flight

#### Scenario: Resuming starts again once the role is two-phase again

- **WHEN** in a later cycle the effective `workflow` of the Igor's role is `two-phase` again, and
  the Igor's artifact is still open, changes no path outside `openspec/changes/`, and carries an
  actionable approval, whenever that approval was submitted
- **THEN** the item is resumed for phase two in that cycle

### Requirement: Resuming is not a claim of a hand-over

Where a person hands an item to the Igor while its own phase-one artifact is open, the ordinary
claim a revision or phase two takes SHALL be treated as a catch-up's is: `work-claiming` does not
count it as a claim of the hand-over, and its release SHALL leave the person's holder entry in
place.

#### Scenario: A hand-over during review does not block resuming

- **WHEN** a person adds the Igor's `igor:<role>` label while its spec awaits review, and the
  spec is approved
- **THEN** phase two runs
- **AND** the label is still on the item after phase two releases its claim

### Requirement: A resumed run commits onto the artifact's head

A revision and phase two SHALL build their commit on the head of the artifact's branch, carrying
the worker's removals as well as its edits. Where such a run loses its claim before publishing, as `task-execution` says a claim
is lost, it SHALL commit what exists onto that branch, a phase-one revision still confined as
phase one is. It SHALL request no review, leave a message on the item naming what exists, and
SHALL NOT change the artifact's title, body or draft state.

#### Scenario: A lost claim during phase two keeps the pull request as it was

- **WHEN** phase two's claim is lost after its worker finished
- **THEN** what exists is committed onto the branch, and a message names it
- **AND** no review is requested, and the title, body and draft state are unchanged

#### Scenario: A lost claim during a phase-one revision stays confined

- **WHEN** a phase-one revision's claim is lost after its worker changed one file under
  `openspec/changes/` and one under `src/`
- **THEN** the commit onto the branch carries the first file and not the second


### Requirement: Each hand-back follows a consistency read

Before each hand-back to a person, at phase one, after each revision and at phase two, the loop
SHALL make sure spec-check's consistency read has covered the whole change on the branch. The
read SHALL be recorded on the branch by a commit carrying its `Spec-check:` trailer. That commit
holds whatever the read amended, and is empty when the read amended nothing. The loop SHALL
request no review while the change on the branch was edited after its last read was recorded.

#### Scenario: A hand-back waits for the read

- **WHEN** a revision has edited the change and no consistency read covers the edit
- **THEN** no review is requested until a read covers the edit and its commit is on the branch

#### Scenario: A read that amends nothing is still recorded

- **WHEN** the read covers the change on the branch and amends nothing
- **THEN** review is requested only once an empty commit carrying the read's `Spec-check:`
  trailer is on the branch

### Requirement: A change its last read still covers gets no new read

Where a worker's run leaves every file of the change on the branch as the last recorded
consistency read left it, the loop SHALL start no read and SHALL add no commit for one. The
last recorded read still covers the change, so a review MAY be requested without a new one.

#### Scenario: A revision that changes no file adds no commit

- **WHEN** a revision's worker run ends with no file changed, and an approval on the pull
  request is current
- **THEN** the loop starts no read and adds no commit to the branch
- **AND** that approval stays current, where any new commit would have superseded it

#### Scenario: A phase two that changes only code needs no new read

- **WHEN** phase two's worker changes code and leaves every file of the change as the last
  recorded read left it
- **THEN** the loop starts no read, and review is requested on the worker's commit

### Requirement: The loop starts a separate run for the consistency read

Where a consistency read is required, the loop SHALL start a separate run that only makes
it, through the budget gate as any worker run goes. It SHALL start that run
after the worker's run and every other step that edits the tree, on the tree it is about to
publish; what the read changes there is published too. When the run finishes, the loop SHALL
have spec-check's script compute the `Spec-check:` value for the resulting tree, and SHALL put
it on the commit that records the read.

#### Scenario: The read runs on the tree to be published

- **WHEN** a phase-one worker's run has ended and the loop has dropped the paths phase one does
  not publish
- **THEN** the loop starts a separate run, through the budget gate, that reads the remaining tree
- **AND** the commit that records the read carries the `Spec-check:` value computed for the tree
  as the read left it

#### Scenario: A value from the worker's own run is not used

- **WHEN** a worker runs spec-check's script inside its own run, and the run's output holds a
  `Spec-check:` value
- **THEN** the loop ignores that value, and still starts the read's run

### Requirement: The read's changes are confined as the worker's are

The loop SHALL publish what the read's run changes only under the path rule that binds a
worker's changes in the phase the read follows. It SHALL drop every other path the read's run
changed, and SHALL name it in the pull request's body as it names a path a worker's run dropped.

#### Scenario: The read's edits are confined at phase one

- **WHEN** the read's run at phase one changes a path outside the paths phase one publishes
- **THEN** that path is dropped and named in the pull request's body
- **AND** the pull request's diff holds only specification paths, so it is still read as being
  at phase one

### Requirement: Work whose read did not finish is published without a review request

Where the budget gate refuses the read's run, the run does not finish, or spec-check's script
finds an error in the change and prints no value, the loop SHALL still publish the tree as it
then stands, with no `Spec-check:` trailer. It SHALL request no review, and SHALL post a handoff
on the item saying that no consistency read covers the change. The item then waits for a
person.

#### Scenario: A refused read leaves the work unreviewed

- **WHEN** a revision's worker has edited the change, and the budget gate refuses the read's run
- **THEN** the revision is committed onto the branch with no `Spec-check:` trailer, and no
  review is requested
- **AND** the loop posts a handoff on the item saying that no consistency read covers the change
