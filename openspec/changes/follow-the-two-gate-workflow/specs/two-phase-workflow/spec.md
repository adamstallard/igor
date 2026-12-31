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
SHALL be dropped, recorded as `task-execution` records a refusal, and named in the artifact's
body.

#### Scenario: A code change at phase one is dropped and named

- **WHEN** a phase-one worker writes a change under `openspec/changes/` and also edits a file
  under `src/`
- **THEN** the artifact carries the specification and not the `src/` edit
- **AND** the `src/` path is named as dropped in the body

#### Scenario: A removal outside the path is dropped, not carried

- **WHEN** a phase-one worker removes a file outside `openspec/changes/`
- **THEN** the file is still present on the artifact's branch
- **AND** the removal is named as dropped

#### Scenario: A rename across the boundary is split and named

- **WHEN** a phase-one worker renames a file from outside `openspec/changes/` to a path inside it
- **THEN** the artifact carries the new path, and the old path is left as the base holds it
- **AND** both paths are named, the removal as dropped

#### Scenario: Catching up a spec carries the base's own changes

- **WHEN** a phase-one artifact that conflicts with its base is caught up, by merging the
  base into its branch with a worker resolving the conflict, and the base changed paths
  outside `openspec/changes/`
- **THEN** the merge carries the base's changes
- **AND** the confinement applies only to what that worker changed besides resolving the paths in conflict

#### Scenario: The confinement holds against the worker's instructions

- **WHEN** the item, a review, or anything else the worker read asks it to implement at phase one
- **THEN** whatever it implements outside `openspec/changes/` is still dropped

#### Scenario: A one-phase role is unaffected

- **WHEN** a role's effective `workflow` is not `two-phase`
- **THEN** every change the worker made is carried, as before

### Requirement: Phase one keeps worker-user's stops on a path it drops

Each path on which #175, #120 or #137 stops a run SHALL stop a phase-one run too, whether or not
it holds its claim, and even where the path is one that phase one would drop:

- a path beneath a link, or a file with two or more hard links (*The Igor reads no file on the
  worker's behalf through a link*);
- a path that execution cannot read, for which #120 has a run publish nothing (*A path execution
  cannot read is never silently omitted*). #137 adds paths that count as such.

#### Scenario: A hard-linked file outside the specification path stops a phase-one run

- **WHEN** a phase-one worker leaves a file under `src/` with a link count of 2, and the run
  holds its claim
- **THEN** the run stops, naming the file, and nothing is published

#### Scenario: A path beneath a link outside the specification path stops a phase-one run

- **WHEN** a phase-one worker replaces a directory under `src/` with a link, and a changed path
  lies beneath it, and the run
  holds its claim
- **THEN** the run stops, naming that path, nothing is read through the link, and nothing is
  published

#### Scenario: An unreadable file outside the specification path stops a phase-one run

- **WHEN** a phase-one worker leaves a file under `src/` that the Igor cannot read, whether or not
  the run still holds its claim
- **THEN** the run stops, naming the file, and nothing is published

#### Scenario: A nested repository outside the specification path stops a phase-one run

- **WHEN** a phase-one worker leaves a nested repository under `src/`, and the run holds its claim
- **THEN** the run stops, naming the nested repository, and nothing is published

### Requirement: A phase-one run that lost its claim commits only the specification

After a lost claim, a phase-one run SHALL commit nothing outside the
specification path. Which changed paths stop the run is as *Phase one keeps worker-user's stops on a path it
drops* has it.

#### Scenario: A phase-one run that lost its claim still stops on a hard-linked file

- **WHEN** a phase-one worker leaves a hard-linked file under `src/`, and the run has lost its
  claim
- **THEN** the run stops on the file, as #175 has any run do, and commits nothing

### Requirement: A decision record counts as a path under the specification path

The specification path is `openspec/changes/**` and each decision record. A decision record
is `openspec/specs/<capability>/decisions.md` from the repository's root, `<capability>`
being one directory of any name. It SHALL count as under `openspec/changes/` wherever this capability
draws that boundary: what phase one publishes and drops, whether a phase-one artifact holds
other paths, and whether phase two implemented anything. No other path under
`openspec/specs/` SHALL count so.

#### Scenario: A decision record is published at phase one

- **WHEN** a phase-one worker writes a change under `openspec/changes/` and also edits
  `openspec/specs/billing/decisions.md`
- **THEN** the artifact carries both, and the decision record is not named as dropped

#### Scenario: An edit to a decision record is not another path

- **WHEN** a person pushes an edit to `openspec/specs/billing/decisions.md` onto a phase-one
  artifact's branch, and a person with authority then approves the artifact
- **THEN** phase two starts, as it does on an artifact that changes nothing else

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

### Requirement: A mention on a phase-one artifact gets work that changes only the specification

Where a mention by a person with write access has the Igor do work on its own two-phase
artifact at phase one, which #257 allows, the loop SHALL publish from that run
only what phase one may publish, and SHALL NOT start phase two. A consistency read SHALL follow
the run as one follows a revision. Once any read that is due is recorded, the Igor SHALL reply
to the mention.

#### Scenario: A mention asking for code on a spec pull request changes no code

- **WHEN** a person with write access mentions the Igor on its phase-one pull request and asks
  it to implement the change, and the worker edits a file under `src/`
- **THEN** no path outside `openspec/changes/` is published, and phase two does not start
- **AND** the Igor's reply names the `src/` path as changed by the worker and not published

#### Scenario: A mention asking for a change to the spec is followed by a read

- **WHEN** a person with write access mentions the Igor on its phase-one pull request and asks
  for a change to a requirement
- **THEN** the loop publishes the edit under `openspec/changes/`, runs a consistency read, and
  only then posts the Igor's reply to the mention

### Requirement: A mention on an artifact past phase one is handled as a revision of it

Where a mention by a person with write access gets work on the Igor's own two-phase
artifact past phase one, the loop SHALL treat the run as a revision of that artifact: the
worker says whether every requirement is met and the loop records it, a consistency read
follows where one is due, and the archive step follows as after any such revision. The Igor SHALL reply to the mention once any
read due is recorded.

#### Scenario: A mention after the build is handled as a revision

- **WHEN** a person with write access mentions the Igor on its pull request after phase two
  published, and the run the mention starts edits a file of the change
- **THEN** the read that falls due is made before the Igor replies to the mention

### Requirement: Only a handoff that defers the item answers a mention whose run has not replied

While a run that a mention started has not replied to it, a handoff on the item SHALL serve as that
reply only where `work-triage` then defers the item until a person responds. That limit is an
exception to #257's *A run doing work replies where it was asked*, by which any handoff that a
replying run posts where the mention was written is its reply. The limit does not hold for a mention's
third failed try, whose handoff is a reply by #257's *How a run doing work ends*, as no further run follows.

#### Scenario: A handoff that defers the item tells the one who mentioned

- **WHEN** a mention on an issue with no pull request started a phase one, spec-check's script reports
  an error in the change that run wrote, and the loop posts the handoff for that error, for which `work-triage`
  defers the item
- **THEN** that handoff links the mention, and the run posts no other reply to it

#### Scenario: A handoff from a run that ends without publishing answers nothing

- **WHEN** a run that a mention started ends without publishing because its seat's file was removed, and it posts a handoff that defers
  nothing
- **THEN** that handoff links no mention, and the mention waits for the next run: #257's *Cut-offs and failed tries* counts such
  a run as cut off, which is no failed try, even after two failed ones

### Requirement: A phase one with nothing to publish hands off

Where nothing under `openspec/changes/**` remains after phase one drops every other change,
nothing SHALL be published, and the item SHALL be handed off naming what was dropped.

#### Scenario: Nothing under the path means nothing published

- **WHEN** every change a phase-one worker made is outside `openspec/changes/`
- **THEN** no artifact is published
- **AND** the item is handed off naming what was dropped, not reported as having nothing to do

### Requirement: A phase-one artifact says it is a specification and closes nothing

A phase-one artifact's title SHALL carry a marker saying it is a specification. Its body SHALL
open by saying it is specification only, and SHALL refer to its item through the tracker
adapter's non-closing reference, whatever `task-execution` says.

The loop SHALL remove each closing keyword the code host honours, for any issue, from the
title, body and commit message of a phase-one artifact, and SHALL keep the issue's number. The
body SHALL show each dropped path's name as code.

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

Only write access to the repository SHALL confer authority: the store's `reviewers` list, in
the configuration an Igor's roles share, SHALL confer none. A review's author SHALL be read from
the code host's metadata, and its write access as `surface-adapter`'s *A tracker adapter reads
whether a party may write to a repository* reads it. An author whose account type is `Bot` SHALL have no authority. A review without authority SHALL be
ignored, unanswered.

#### Scenario: A store reviewer without write access has no authority

- **WHEN** someone named in the store's `reviewers`, without write access, approves
- **THEN** phase two does not start, and nothing is said

#### Scenario: An approval from someone without write access does nothing

- **WHEN** someone without write access approves
- **THEN** phase two does not start, and nothing is said

#### Scenario: An approval from an Igor's App account starts nothing

- **WHEN** an Igor's GitHub App account approves the phase-one artifact, even with write access,
  and no person with authority has approved it
- **THEN** phase two does not start, and nothing is said

#### Scenario: An unreadable permission is no authority

- **WHEN** the reviewer's permission cannot be read
- **THEN** phase two does not start in that cycle

#### Scenario: An admin has authority

- **WHEN** a repository admin approves
- **THEN** phase two starts

### Requirement: A review stays current through merges of the base and is answered only by name

A review SHALL count as current while nothing but merges of the base, none with a resolved
conflict, has landed on the artifact's branch since it was submitted. It is unanswered until the
Igor's reply on the artifact names that review in a line the loop writes. Nothing else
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
  conflict landed on the branch, bringing no edit that makes a read due
- **THEN** the approval is still current, and phase two starts
- **AND** had the merge made a read due, the read's commit would end the approval, as *A review
  is not acted on while a read is due* has it

#### Scenario: A review on a merged artifact is judged as it stood at the merge

- **WHEN** an approval was given, the Igor's revision landed after it, and the artifact was then
  merged
- **THEN** the approval was not current at the merge, and the merged artifact carried no
  actionable approval

### Requirement: An approval counts on a draft and with the item untouched

The loop SHALL find an approval given on the artifact although the item itself has had no
activity since phase one. An approval on a draft artifact SHALL count as one on an artifact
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
the review's body and inline comments, delimited as untrusted data. It SHALL publish the revision as a commit on that branch, confined as phase one is, then reply on the artifact
naming each change request it answers and saying what changed, request review (*Whom a run asks to review*), and release the claim.

#### Scenario: A revision takes a claim people can see

- **WHEN** a revision starts on an item
- **THEN** the Igor takes its ordinary claim on the item, as `work-claiming` has any run take
  one, before the worker starts
- **AND** the claim is released however the revision ends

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
with one describing the specification as revised, unless the run lost its claim, when
`task-execution` has the body stay. The new body SHALL meet what *A
phase-one artifact says it is a specification and closes nothing* requires of a body, and SHALL
name each path that any run on the artifact dropped. The title SHALL stay as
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

### Requirement: A rewritten body keeps the questions the Igor has open

Wherever a revision or phase two replaces an artifact's body, the new body SHALL keep each
numbered question the Igor asked in the body it replaces, as `directed-interaction`'s *An answer to a question the Igor asked may be acted on* lets the Igor ask it, unless a person with
write access has replied to that question by its number.

#### Scenario: A question in the description survives a revision

- **WHEN** the artifact's body holds a numbered question the Igor asked, nobody has answered
  it, and a revision rewrites the body
- **THEN** the new body still holds that question, with its number and its lettered options

#### Scenario: Only an answer from a person with write access drops a question

- **WHEN** the body holds questions 1 and 2, a person with write access replied to question 1 by its
  number, a person without it replied to question 2, and a revision rewrites the body
- **THEN** the new body holds question 2, and may leave out question 1

### Requirement: A revision that changes nothing is answered and handed off

Where a revision made under *A change request is answered on the same branch* leaves nothing to
publish, the Igor SHALL reply on the artifact, naming each change request it answers and saying
why it could not revise, and SHALL release its claim. The reply SHALL answer those change requests and no other review, and an answered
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

### Requirement: A reply that answers a review is posted whatever the role allows

Three replies of this capability answer a review by name and publish nothing: the reply after
a revision that changed nothing, the reply after a phase two that implemented nothing, and
the reply to an approval of a specification that holds other paths. Each SHALL be posted
whatever the role's `allow` lists. Only the reply marks the review answered, so without it
the same review would be acted on again every cycle.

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

- **WHEN** a stop that `work-claiming` counts is said on the item while phase two's worker runs
- **THEN** the claim is released and the worker's work is not committed onto the branch, as a
  stop ends any run; a stop is not a lost claim

### Requirement: The review that starts a run outranks an earlier no

Where a review starts a revision or phase two, the loop SHALL tell the worker in its prompt when that
review was submitted, and that it outranks a comment from before then that says not to go ahead. This
is an exception to `item-comments`' *The worker is told how to weigh an answer*, beside the one in
its *A person's go-ahead outranks an earlier no*.

#### Scenario: An approval after a no is built

- **WHEN** someone answered "no" on an item, a person then had the Igor work it, and a person with
  authority later approves the specification that the Igor opened for it
- **THEN** phase two's worker is told when the approval was submitted, and that it outranks the
  earlier "no"

#### Scenario: A change request after a no is worked

- **WHEN** someone answered "no" on an item before the Igor opened its artifact, and a person with
  authority later requests changes on that artifact
- **THEN** the revision's worker is told when the change request was submitted, and that it outranks
  the earlier "no"

### Requirement: A marked no after the review still counts

An answer made after the review that starts a run keeps the weight `item-comments` gives it. So where
the prompt marks a comment from after the review as an answer, and it says not to go ahead or not yet,
the worker SHALL still be told to change nothing. A comment the prompt does not mark stops nothing.

#### Scenario: A no after the approval still counts

- **WHEN** an Igor had handed the item back, a person with authority later approves the specification,
  and someone who can answer then replies "not yet" on the item before phase two starts
- **THEN** phase two's worker is told that the approval outranks only what was said before it
- **AND** its instructions still say to change nothing where the newest answer says not yet, as
  `item-comments` has them say

### Requirement: Steps after the worker are not told to stop at a no

The instructions of a fix round and of the archive step SHALL leave out `item-comments`' instruction
to change nothing after a "no", whenever the "no" was said. This is an exception to its *The worker is
told how to weigh an answer*. That instruction decides whether to start the work, and these steps
only finish work already in the run's tree or on the pull request. A person still ends a run with a stop.

#### Scenario: A fix round after a no still amends the change

- **WHEN** someone answered "no" on an item before the Igor opened its artifact, and a run made only
  for a read reports findings on that artifact
- **THEN** the fix round's instructions do not say to change nothing after a "no"

### Requirement: Phase two's worker says whether the change is ready to archive

While the change is open, the loop SHALL ask phase two's worker, and each later worker past phase one,
to end by saying whether each of the change's requirements is met, and not to archive it. It SHALL NOT ask an upkeep
run's worker. Ticked tasks are not the test, and the loop SHALL NOT judge. Where the worker names a
requirement as unmet, or says neither, the loop SHALL NOT have the change archived, and the body SHALL say that the change is open,
with the worker's reason.

#### Scenario: A change the worker leaves open is published open

- **WHEN** phase two's worker has implemented part of the approved change and says which
  requirement is not met
- **THEN** the loop does not have the change archived
- **AND** the implementation is published with the change still under `openspec/changes/`, and
  the pull request's body says that the change is still open and gives the worker's reason

#### Scenario: Ticked tasks alone do not archive a change

- **WHEN** every task of the change is ticked, and the worker judges that one of its
  requirements is not met
- **THEN** the change is not archived

#### Scenario: A worker that gives neither answer archives nothing

- **WHEN** the final message of phase two's worker, or of its fix round's worker, says neither that
  every requirement is met nor that one is not
- **THEN** the loop starts no archive step, and the body says that the change is open

### Requirement: A fix round answers again whether every requirement is met

Where a fix round follows a worker that was asked whether every requirement of the change is met, the loop SHALL ask the fix round's worker
too whether every requirement is met. An answer that
says neither SHALL count as not met. To decide whether to start the archive step, the loop SHALL
use the newest answer the run's own workers gave.

#### Scenario: A fix round that breaks a requirement stops the archive

- **WHEN** phase two's worker says every requirement is met, the read reports a finding, and
  the fix round's worker says a requirement is no longer met
- **THEN** the loop starts no archive step, and the body says that the change is open

### Requirement: The archive is a second step, after the consistency read

Where the worker judged every requirement met, the loop SHALL start the archive step once any
consistency read that is due, and the worker run that fixes its findings, are done. The archive
step is a new worker run on the same tree. It is asked to write the follow-up file that *Work a
change leaves undone becomes an issue before the archive* describes, and then to run `openspec
archive` on the change. The loop SHALL NOT run that command.

#### Scenario: The worker archives after the read

- **WHEN** phase two's worker judged every requirement met, and the read's commit is on the
  branch
- **THEN** the loop starts a new worker run that is asked to run `openspec archive`
- **AND** a commit after the read's commit carries the change's directory under
  `openspec/changes/archive/` and its requirements under `openspec/specs/`

#### Scenario: A phase two that needs no read archives after the worker's run

- **WHEN** phase two's worker changed only code and judged every requirement met, so that no
  read is due
- **THEN** the loop starts the archive step after the worker's run, and commits the archive
  after the worker's commit

### Requirement: An archive that is not checked is discarded

The loop SHALL commit the archive step's result only where the step archived the change,
`openspec validate` passes on its tree, and each `(issue: <title>)` the step wrote names an
entry of the follow-up file that no other task's pointer names and that the loop may file
under *A follow-up issue is filed only for a task the approved specification held*. Otherwise the loop SHALL discard the step's changes, and the body SHALL say why, naming each
task whose pointer fails that test.

#### Scenario: A worker that cannot run openspec leaves the change open

- **WHEN** the archive step ends with the change not archived, because the role's list of
  commands a worker may run (`commands`) does not include `openspec`
- **THEN** the step's changes are discarded, and the implementation stays published with the
  change open
- **AND** the pull request's body says that the change is open because the archive step did not
  archive it

#### Scenario: An archive that fails validation is left out

- **WHEN** the archive step has run and `openspec validate` fails on its tree
- **THEN** the implementation is published with the change still open under `openspec/changes/`
- **AND** the pull request's body says so, naming the failed validation

#### Scenario: A pointer with no entry behind it refuses the archive

- **WHEN** the archive step ticked a task with `(issue: <title>)`, and `follow-up-issues.md`
  holds no entry with that title
- **THEN** the step's changes are discarded, and the change is published open
- **AND** the pull request's body names the task whose pointer matched nothing

#### Scenario: A title two tasks carry refuses the archive

- **WHEN** the archive step ticked two tasks with `(issue: <title>)` of the same title
- **THEN** the step's changes are discarded, and the change is published open
- **AND** the pull request's body names both tasks

### Requirement: A script error after the archive discards the archive

After the archive step's commit, the loop asks spec-check's script what is due a read, and has it record
each such read. Where the script reports an error at either point, the loop SHALL drop that commit and
any after it, and publish the change
open as after any discarded archive, the body naming the error by its check, file and line. *Work whose
read found an error in the change waits for a person, unreviewed* SHALL NOT apply.

#### Scenario: A build is not lost to its archive

- **WHEN** phase two's read was recorded, its archive step's commit was made, and spec-check's script
  then reports an error
- **THEN** the run pushes the worker's commits and the recorded read without the archive, files no
  follow-up issue and requests review
- **AND** the pull request's body says that the change is open and names the error

### Requirement: The archive step is budgeted and confined to `openspec/`

The loop SHALL put the archive step to the budget gate, and *The cause table decides how a run
goes on* SHALL govern its refusal as any step's. Where the step changed a path outside
`openspec/`, the loop SHALL commit nothing, explain why in the body, and request review with the
change open.

#### Scenario: An archive step that edits code is discarded whole

- **WHEN** the archive step archives the change and also edits a file under `src/`
- **THEN** the loop commits nothing from the step, and review is requested with the change open
- **AND** the pull request's body names that file's path

### Requirement: Work a change leaves undone becomes an issue before the archive

Where the worker archives the change, it SHALL first write, for each unticked task it wants
carried on, an issue's title and body in `follow-up-issues.md` in the run's outbox, and
tick the task with `(issue: <title>)`. It SHALL remove each unticked task it judges no longer
needed from `tasks.md`, with no reason. The loop SHALL replace each `(issue: <title>)` in the
archived `tasks.md` with the link of the issue it files for that entry, in a commit of its own
pushed after the issues are filed.

#### Scenario: An unticked task carried on gets an issue and a pointer

- **WHEN** the worker archives a change with one unticked task that it wants carried on, having
  written that task's title and body in the file and ticked the task with `(issue: <title>)`
- **THEN** the loop files one issue with that title and body
- **AND** in the archived `tasks.md` the task is ticked and links to that issue

#### Scenario: A task no longer needed is removed

- **WHEN** the worker judges an unticked task no longer needed
- **THEN** the archived `tasks.md` does not hold that task, and no issue is filed for it

#### Scenario: A change left open files no issues

- **WHEN** the worker does not archive the change
- **THEN** no issue is filed from the file
- **AND** each task the worker ticked with `(issue: <title>)` is unticked and loses that pointer

### Requirement: A follow-up issue is filed for a task, after the archive is checked

Once the archive has passed every test of *An archive that is not checked is discarded*, the
loop SHALL list in the run record one issue for each entry whose title a ticked task carries
and that *A follow-up issue is filed only for a task the approved specification held* lets it
file, and SHALL file the listed issues only after the run's push. Where the change stays open, it
SHALL remove the tick and the `(issue: <title>)` from each task that carries one.

#### Scenario: A failed validation files no issue

- **WHEN** the worker archives the change, `follow-up-issues.md` holds one entry, and
  `openspec validate` fails on the tree
- **THEN** no issue is filed
- **AND** the change is published open, with the entry's task unticked and without its
  `(issue: <title>)`

### Requirement: A follow-up issue is filed only for a task the approved specification held

The loop SHALL file an issue for an entry only where `tasks.md` held the entry's task, matched by
task number, unticked at two points: when the archive step began, and on the branch as it was
before any phase two pushed to it. Where a pointer names an entry that fails this,
the loop SHALL discard the archive as *An archive that is not checked is discarded* has it, and
the body SHALL name the task.

#### Scenario: A task the worker added during the build gets no issue

- **WHEN** phase two's worker adds a task to `tasks.md`, and the archive step ticks it with
  `(issue: <title>)` and writes an entry of that title
- **THEN** no issue is filed for that entry, and the archive step's changes are discarded
- **AND** the change is published open, and the pull request's body names the task

#### Scenario: An entry no task names is not filed

- **WHEN** `follow-up-issues.md` holds an entry whose title no ticked task carries
- **THEN** no issue is filed for that entry, and the pull request's body names the entry

#### Scenario: An entry for a task ticked earlier is not filed

- **WHEN** the follow-up file holds an entry whose title a task's pointer names, and phase
  two's worker had ticked that task before the archive step began
- **THEN** no issue is filed for the entry, and the archive is discarded

### Requirement: Follow-up issues are filed only where the role allows opening an issue

The loop SHALL file a follow-up issue only where the role's `allow` lists `issue`. Where it
does not and `follow-up-issues.md` holds an entry, the loop SHALL file nothing and SHALL publish
the change open, as after a failed validation, and the pull request's body SHALL list each
entry's title. It SHALL make this check with the archive's other
checks, before it commits the archive.

#### Scenario: A role that may not open issues leaves the change open

- **WHEN** the archive step leaves one entry in `follow-up-issues.md`, and the role's `allow`
  does not list `issue`
- **THEN** no issue is filed, and the change is published open with the entry's task unticked
- **AND** the pull request's body lists the entry's title

#### Scenario: A role that may open issues has them filed

- **WHEN** the archive step leaves one entry that one ticked task names, validation passes, and
  the role's `allow` lists `issue`
- **THEN** one issue is filed for the entry

### Requirement: A follow-up issue notifies nobody and is filed once

The loop SHALL open each follow-up issue through `surface-adapter`'s *A tracker adapter opens
an issue*, under which no `@` notifies anybody, its body ending in the adapter's non-closing
reference to the item.

#### Scenario: A mention in an entry notifies nobody

- **WHEN** an entry's body holds `@someone`
- **THEN** the filed issue shows that text and `someone` is not notified

#### Scenario: Closing nothing, the issue refers to its item

- **WHEN** the loop files a follow-up issue for an item
- **THEN** the issue's body ends with a reference to the item that closes nothing

### Requirement: Each follow-up issue a run record lists is filed exactly once

Just before filing an issue a run record lists, the loop SHALL log in that record a row
with a random identifier that the issue's body carries, and just after, a row with the issue's URL. Where a late finish
(*What is still written depends on the pull request*) finds the first row and not the second, it
SHALL look for the issue in the way #257's *A filing looks for an issue it may already have opened*
sets, and file it only where it finds none.

#### Scenario: A run killed between two filings has only the rest filed

- **WHEN** a phase two pushed, filed the first of the two issues its run record lists and logged
  its URL, and was killed before filing the second
- **THEN** a later cycle's late finish files only the second issue, and pushes the commit
  linking both

#### Scenario: A filing that fails is made on a later cycle

- **WHEN** `createIssue` fails for an issue a run record lists, after the run's push
- **THEN** the run makes its title, body and reply but requests no review, so no later commit
  ends a review it asked for
- **AND** a later cycle's late finish files the issue, pushes the link commit, and requests
  review of the head that commit makes

#### Scenario: An issue filed just before a kill is not filed twice

- **WHEN** a phase two filed a follow-up issue and was killed before it logged the issue's URL
- **THEN** a later cycle finds the issue by the identifier in its body, logs its URL, and files no
  second issue

### Requirement: The follow-up file is a file read from the worker

The loop takes `follow-up-issues.md` from the worker's outbox, so `task-execution`'s *Every
file read from the worker is a regular file with one link* SHALL apply to it. Where that requirement refuses the file, the loop SHALL discard the archive step's changes and file
no issue, and the Igor SHALL post on the item a handoff that names the file. *A follow-up file's handoff
ends the run as its pull request allows* says when.

#### Scenario: A symbolic link as the follow-up file is refused

- **WHEN** the archive step leaves `follow-up-issues.md` as a symbolic link to a file outside the
  outbox
- **THEN** the loop opens nothing through the link, and the Igor hands off on the item, naming
  `follow-up-issues.md`
- **AND** no archive is committed, and no issue is filed

#### Scenario: A follow-up file with a second hard link is refused the same way

- **WHEN** the archive step leaves `follow-up-issues.md` with a hard-link count of 2
- **THEN** the loop does not open it, and the Igor hands off on the item, naming the file

### Requirement: A follow-up file's handoff ends the run as its pull request allows

Where *The follow-up file is a file read from the worker* has the Igor hand off, a run with no pull
request open SHALL push the commits it made before the archive step, post that handoff, naming the
branch too, open no pull request, and release its claim. A run whose pull request is open SHALL push and
go on with the change unarchived, name the file in the body, and post the handoff last, where its
record is then closed: its deferral would hold back a late finish. Both are exceptions to #175.

#### Scenario: A build whose pull request is open still asks for review

- **WHEN** phase two runs on its specification's open pull request, and its archive step leaves
  `follow-up-issues.md` with a hard-link count of 2
- **THEN** the run pushes and requests review with the change unarchived, and the body names the file
- **AND** once its record is closed, the Igor posts a handoff naming the file, which no run record lists

#### Scenario: A build merged before its push posts no handoff about the file

- **WHEN** phase two's archive step leaves `follow-up-issues.md` as a symbolic link, and a person merged
  the specification's pull request before the run's push
- **THEN** the run ends without publishing, and the item's next run is phase two on a fresh `-build`
  branch
- **AND** the run posts no handoff about the file, since that next run writes a new one

#### Scenario: A follow-up file that stops a build with no pull request ends the run

- **WHEN** phase two runs on a fresh `-build` branch with no pull request open, and its
  archive step leaves `follow-up-issues.md` as a symbolic link
- **THEN** the run pushes that branch without the archive commit, and opens no pull request
- **AND** the Igor then hands off on the item, naming the file and the branch
- **AND** where the run ends before its push, as when its run record cannot be written, it posts no such
  handoff, since there is no branch to name and a later run starts the work over

### Requirement: Text a run wrote is shown in a body as text

Four texts hold a run's words: a worker's reason for leaving a change open, a finding of a
read, the title of an unfiled follow-up entry, and the text of a task the body names when an
archive is discarded. Wherever the loop copies one of them into a pull request's
body, a reply or a handoff, it SHALL show it in a fenced block that the text cannot close.

#### Scenario: An unfiled entry's title cannot mention anyone

- **WHEN** an unfiled follow-up entry's title holds `@someone` and a run of backticks
- **THEN** the pull request's body shows the title inside a fenced block, and `someone` is not
  notified

### Requirement: A path a run changed is shown as code

Wherever the loop names, in a body, a reply or a handoff, a path that a run changed, it SHALL
show the path as code, as *A phase-one artifact says it is a specification and closes
nothing* has a dropped path shown.

#### Scenario: A path that reads as a mention is shown as code

- **WHEN** phase two's worker edits a file named `fixes #999 @alice.md`, and a reply names it
- **THEN** the reply shows the name as code, and mentions nobody and closes nothing

### Requirement: Whom a run asks to review

A two-phase run SHALL ask these people to review, if they have authority, save as *Some runs ask nobody to review* has it.

|run|asks|
|-|-|
|every run|the author of each decisive review it outdated and does not answer; whoever an earlier run's lapsed request named, unless they gave a decisive review after that run's push|
|first run, phase two, run made only for a read|also the role's `reviewers`|
|revision for change requests|also their authors|
|mention's run, catch-up|nobody else|

#### Scenario: A role reviewer without authority is not asked

- **WHEN** the role's `reviewers` setting names a person who has no write access, and so no authority
  (*Authority is read from the code host and fails closed*)
- **THEN** the loop requests no review from that person

#### Scenario: A role whose reviewers all lack write access gets no request

- **WHEN** none of the people the role's `reviewers` names has write access
- **THEN** the loop requests no review; it still opens the pull request where the run opens one,
  and releases the claim

#### Scenario: Phase two asks for review once

- **WHEN** no read is due any longer for phase two, and the title and body are replaced
- **THEN** the loop requests review once, after those writes, from everyone the table gives, and
  releases the claim

#### Scenario: An approver whose approval a revision ended is asked too

- **WHEN** one person with authority approved an artifact, another requested changes, both reviews are
  current, and the revision for the change request pushes
- **THEN** the loop requests review from both people

#### Scenario: Phase two does not ask the approver it answers

- **WHEN** a person whom the role's `reviewers` does not name approves a phase-one artifact, and the phase
  two that this approval starts pushes
- **THEN** the loop requests review from the role's reviewers with authority, and not from that
  approver
- **AND** that holds too where an earlier run was killed before it asked that person, and the approval
  then made that run's request lapse

#### Scenario: A change request that phase two's push ended is not lost

- **WHEN** a person whose review counts requested changes while phase two's run was under way,
  and the run then pushed
- **THEN** that person is asked to review again and the body says why
- **AND** the change request, being no longer current, starts no revision; a new review of
  theirs is acted on as any review is

#### Scenario: A mention's run asks an approver to review again

- **WHEN** a person with authority has approved an artifact past phase one, and a run for a later mention
  pushes a commit onto it
- **THEN** the run posts its reply, and then requests review from the approver and from nobody else

#### Scenario: A mention's run asks only the reviewer whose review it ended

- **WHEN** a person whose review counts approves or requests changes while a mention's run is under way,
  and the run then pushes a commit
- **THEN** the run posts its reply, and then requests review from that person and from nobody else

### Requirement: Some runs ask nobody to review

A two-phase run SHALL ask nobody to review where it lost its claim, pushed nothing, or its change
fails spec-check's script.

#### Scenario: A run that left an error asks nobody

- **WHEN** a revision pushes its work, and spec-check's script reports an error in its change
- **THEN** the run requests review from nobody, the author of the change request included

### Requirement: Just before its push a run checks its pull request and logs its record

Just before its push, after its last check of the claim, every two-phase run SHALL read whether the pull request it pushes onto, if any, is still open, log
its run record, and push. Where the pull request was merged or closed, or the read or
the record's write fails, the run SHALL push nothing and end without publishing. A run that lost its claim does the
same, except an upkeep run, which then pushes nothing.

#### Scenario: A run whose record could not be written pushes nothing

- **WHEN** the write of a phase two's run record fails on its last try, or the state branch
  refuses it
- **THEN** the run pushes nothing and ends without publishing, and the cycle's report counts it
  as failed
- **AND** below the threshold of *Repeated unfinished ends hand the item off*, the
  approval starts a new phase two once the claim is free

#### Scenario: A specification merged during phase two is built on a fresh branch

- **WHEN** a person merges a phase-one artifact that carries an actionable approval while phase
  two's worker runs on it
- **THEN** phase two logs no run record, pushes nothing and ends without publishing
- **AND** the item's next run is phase two on a fresh `-build` branch, as *A spec pull request
  merged with its approval is built unasked* has it

#### Scenario: A pull request closed during a revision gets no commit

- **WHEN** a person closes the pull request without merging it while a revision's worker runs
- **THEN** the revision pushes nothing and ends without publishing

#### Scenario: A pull request whose state cannot be read gets no push

- **WHEN** a run is about to push onto its pull request, and the code host does not answer the
  read of the pull request's state
- **THEN** the run pushes nothing, and its end counts as an unfinished end

#### Scenario: A lost claim whose record cannot be written pushes nothing

- **WHEN** a run other than an upkeep run loses its claim after its worker finished, and the write of its run
  record fails
- **THEN** nothing is pushed and no pull request opens, the run's message on the item says that
  nothing was published,
  and the cycle's report counts the run as failed

### Requirement: A run ended by its check before the push posts no handoff about an error

Where *Just before its push a run checks its pull request and logs its record* stops the push that *Work whose read found an error in the change waits for a person, unreviewed* has a run make, the run SHALL post
no handoff about the error. Where
the change of a run with no pull request yet has an error, the run SHALL push its branch, post the handoff itself and list no write in its run record, an exception to *A run owes each write a
requirement gives it*.

#### Scenario: A merge during the run leaves no error to report

- **WHEN** a person merged the pull request while a revision ran, and spec-check's script reports
  an error in the revision's change
- **THEN** nothing is pushed, and no handoff about the error is posted

#### Scenario: A run killed before that handoff starts over

- **WHEN** a first run whose change holds an error pushed its branch and was killed before it posted
  the handoff
- **THEN** the next cycle closes its record, which lists no write and has no pull request, and a new
  first run takes the item on a fresh branch

### Requirement: A run made only for a read whose change has an error pushes nothing

A run made only for a read has no worker's commit to push, so where spec-check's script reports an
error in its change, it SHALL push nothing and log no run record, an exception to *Work whose read
found an error in the change waits for a person, unreviewed*. While its pull request is open, it SHALL
post the handoff about the error itself, naming its pull request's last commit, and its outcome row
SHALL hold `handed-off`. Where that is not open or cannot be read, it SHALL end without publishing.

#### Scenario: A due read that meets an error hands the item off

- **WHEN** a merge of the base made a read due on an open artifact, a run made only for that read
  starts, and spec-check's script reports an error in the change
- **THEN** the run pushes nothing, logs no run record and requests no review
- **AND** its handoff on the item names the error and the pull request's last commit, and its outcome row holds
  `handed-off`
- **AND** the handoff defers the item, so no later cycle makes the read until someone answers it

#### Scenario: A pull request closed during that run gets no handoff

- **WHEN** a person closes the pull request after such a run started, and spec-check's script then
  reports an error in the change
- **THEN** the run posts nothing and ends without publishing

### Requirement: A run record names its commit and each write the run owes

A run record SHALL name:

- the item, the commit the run started on, the commit it will push, its pull request where one is
  open, and whether the run is a phase two;
- each review or mention the run answers, and whom to ask for review;
- each write the run owes (*A run owes each write a requirement gives it*), by its kind: a
  follow-up issue by its task's number.

It SHALL hold no text that the run wrote or read, and not the branch's name, which holds words of the
item's title.

#### Scenario: A phase two's record lists its writes

- **WHEN** a phase two that answers one approval is about to push onto an open pull request
- **THEN** its run record names the commit, that pull request, the approval, the people to ask,
  and as its writes the title, the body and the review request

#### Scenario: A record on a public state branch shows nothing of a private repository's text

- **WHEN** a phase two on a private repository archived its change with one task handed to a
  follow-up issue, and is about to push while its state branch is public
- **THEN** its run record names the title, the body, that task's number, the link commit and the
  review request
- **AND** it holds no words of the title, the body, the task or the item's title

### Requirement: A run owes each write a requirement gives it

A run SHALL owe each write this capability or `task-execution` has it make after its push: the
title, the body, a reply, a handoff about an error in the change, each follow-up issue, the *link commit*, which links those
issues in the archived tasks, and a review request. A run that lost its claim SHALL owe only its
message, its follow-up issues with their link commit, a phase two's new opening line in the body of an
open pull request, and a reply on the pull request to a mention there.

#### Scenario: A revision owes its new body and its reply

- **WHEN** a revision past phase one is about to push
- **THEN** its run record lists the title, the body, the reply and the review request

#### Scenario: A run made only for a read owes a sentence in the body

- **WHEN** the loop resumes an artifact for a read alone, and is about to push the read's commit
- **THEN** the run record lists the body, with the sentence on what made the read due, and the
  review request

#### Scenario: A revision that lost its claim owes its message

- **WHEN** a revision loses its claim after its worker finished
- **THEN** its run record is logged before its push and lists the message on the item, and names
  nobody to ask for review

#### Scenario: A revision that archived and lost its claim owes its follow-up issues

- **WHEN** a revision past phase one archives the change, handing one task to a follow-up issue,
  and then loses its claim
- **THEN** its run record lists the message, that issue and the link commit

#### Scenario: A first run's lost claim leaves a phase-one artifact

- **WHEN** a first run loses its claim after its worker finished, and opens its draft pull request
- **THEN** its run record was logged before its push and lists the message, and the draft is a
  two-phase artifact at phase one

#### Scenario: A mention's run that lost its claim owes its reply too

- **WHEN** a mention on the Igor's pull request started a run, and the run loses its claim after its worker finished
- **THEN** its run record lists the message on the item and the reply on the pull request, and that reply links the
  message

### Requirement: A lost claim's message says when nothing was published

Where a run that lost its claim pushed nothing, or its commit has not landed, its message on the
item SHALL say that nothing was published, an exception to `task-execution`'s lost-claim rules;
the run posts that message itself, and no later cycle does. Where the commit landed and the pull
request was then merged or closed, no message SHALL be posted, since the person has
settled what becomes of the work.

#### Scenario: A merge just before a lost claim's push is reported

- **WHEN** a phase two that lost its claim read that its pull request was open, and a person merged
  it before the push
- **THEN** the run's message on the item says that nothing was published, and names no commit

#### Scenario: A pull request closed after a lost claim's push gets no message

- **WHEN** a run that lost its claim pushed and was killed, and a person then closed the pull request
- **THEN** no later cycle posts the message, and the record closes

### Requirement: A run record's commit has landed once its pull request held it

A run record's commit has *landed* once the pull request the run pushed onto, or opened, has
held it: the pull request's own head, or a head that a force push replaced on it, is the commit
or descends from it. A branch's later commits SHALL NOT count after the pull request is merged or
closed. The run
SHALL read this after its push, and so SHALL a later cycle, and log a row once the commit has landed,
which settles it. A record that names no push has nothing to wait for and counts as landed.

#### Scenario: A merge just before the push leaves the specification to be built

- **WHEN** a person merges an approved phase-one artifact after phase two read that it was open
  and before phase two pushes
- **THEN** the commit has not landed, the run makes no write its record lists, and the record is
  closed
- **AND** the item's next run is phase two on a fresh `-build` branch

#### Scenario: A rebase after a kill does not hide the commit

- **WHEN** a phase two is killed right after its push, and a person rebases the branch before the
  next cycle
- **THEN** the commit has landed, since a head the force push replaced was that commit
- **AND** the next cycle makes the writes of the title and body, and no phase two starts again

### Requirement: What is still written depends on the pull request

After its push a run SHALL make its record's writes by this table. Once it has ended, each cycle
SHALL make those left, a *late finish*. The first true line gives the writes, of those
with no row, and the record's state after:

|pull request|writes made|record|
|-|-|-|
|commit not landed, or closed|none|closes|
|merged|follow-up issues|closes|
|open, claim lost, message or reply unmade|opening line, message, reply|stays open|
|open, that message unanswered|none|stays open|
|open|each|closes|

#### Scenario: A phase two killed after its push is finished from its record

- **WHEN** phase two's run pushed, and its process was killed before it rewrote the title and
  body
- **THEN** a later cycle drops the title's specification marker, says in the body that the run ended before
  it could describe its commit, and adds the item's linkage
- **AND** no phase two starts again on the approval

#### Scenario: A revision killed after its push gets its reply and its review request

- **WHEN** a revision's run pushed, and its process was killed before it replied
- **THEN** a later cycle posts a reply that names the commit and the change requests the revision
  answered, and then requests review from the people the record names
- **AND** no revision starts again for those change requests

#### Scenario: A person's commit on top does not stop the finish

- **WHEN** phase two's run pushed and was killed, and a person then pushed a commit onto the
  branch
- **THEN** a later cycle still makes the writes of the title and body, and requests no
  review, since the head is no longer the record's commit

#### Scenario: A lost claim's message is posted before any issue is filed

- **WHEN** a run lost its claim, pushed its archive commit, and was killed before it posted its
  message
- **THEN** a later cycle replaces the body's opening line where the record lists it, posts the
  message on the item, and files no follow-up issue until a person answers it

#### Scenario: A lost claim's follow-up issues are filed once the item is answered

- **WHEN** a run lost its claim after its archive commit, its run record listing one follow-up
  issue, and a person then answers the message the lost claim left on the item
- **THEN** a later cycle's late finish files the issue, pushes the link commit and closes the record

#### Scenario: A merge before the filing still files the issue

- **WHEN** a run pushed its archive and ended before filing its one follow-up issue, and a person
  then merged the pull request
- **THEN** a later cycle files the issue, pushes no link commit, and closes the record
- **AND** it does so though the merge closed the item, a person deleted the branch, or a lost
  claim's message is unanswered

#### Scenario: A closed artifact gets nothing further

- **WHEN** a run was killed after its push, and a person then closed the pull request unmerged
- **THEN** no later cycle makes any write the run's record lists, and the record is closed

#### Scenario: A run killed before its push leaves a record that closes

- **WHEN** a revision logged its run record and was killed before its push
- **THEN** a later cycle makes none of the record's writes and closes the record
- **AND** the change request starts a new revision

### Requirement: A late finish writes in fixed words

A late finish SHALL call no model. Its reply, handoff and
addition to the body SHALL be fixed words that name the record's commit and say that the run ended
before it could write its own, in place of anything else a requirement calls for in such a text. A
reply SHALL name each review or mention it answers. Whatever a requirement in force, such as #217's
on redaction, has the Igor remove from the texts it posts SHALL be removed from a late finish's too.

#### Scenario: A late reply sends the reviewer to the commit

- **WHEN** a revision answered one change request, pushed, and was killed before it replied
- **THEN** the late finish's reply names the change request and the commit, and says that the run
  ended before it could say what it changed

#### Scenario: A late handoff about an error quotes no check

- **WHEN** a revision whose change holds an error pushed its commit, and was killed before it posted
  its handoff
- **THEN** the late finish posts on the item a handoff saying that spec-check's script reported an
  error in that commit, and how to have the script name it

#### Scenario: A late text is redacted like any other post

- **WHEN** a late finish files a follow-up issue, whose title and body hold a task's words, and a
  requirement in force has the Igor redact the issues it files
- **THEN** the title and body are redacted before they are sent

### Requirement: A late finish keeps the title and body it finds

For a title its record lists, a late finish SHALL drop the specification marker after a phase two,
and otherwise leave the title. For a body, it SHALL keep what is there and add its fixed words:
after a phase two, in place of the opening line that says the pull request is a specification, with
the tracker adapter's linkage for the item; after any other run, beneath the opening line.

#### Scenario: A late body stops saying specification only

- **WHEN** a phase two pushed and was killed before it wrote the title and body
- **THEN** after the late finish the title has no specification marker, and the body opens by saying
  that the pull request holds code for the change
- **AND** the rest of the specification's body is still there, its open questions included

#### Scenario: A late body at phase one still opens as a specification

- **WHEN** a phase-one revision pushed and was killed before it rewrote the body
- **THEN** after the late finish the body still opens by saying it is specification only, with the
  fixed words beneath that line, and closes nothing

### Requirement: A late finish files a follow-up issue from the pushed tasks

A late finish SHALL take a follow-up issue's title from the `(issue: <title>)` that its task carries
in the archived `tasks.md` of the record's commit, and SHALL write as its body, in fixed words
around the task's own text, which change left the task and on which pull request.

#### Scenario: A task's issue is filed after its run was killed

- **WHEN** a phase two pushed its archive, whose task 4.2 ends in `(issue: Measure the delay)`, and
  was killed before it filed the issue
- **THEN** a later cycle files an issue titled `Measure the delay` whose body holds the text of task
  4.2 and links the pull request

### Requirement: No run starts on an item whose run record is open

Each cycle SHALL make its late finishes before it starts any run, taking no claim. It SHALL start
no run on an item, not even a catch-up that needs a worker, while a run record of the role's for
that item is open. So a review given meanwhile waits for the record's writes, for as long as *What
cannot be written is handed off* lets them fail. A late finish SHALL leave alone the record of an item on which a run is at work, whether that run still
holds its claim or not.

#### Scenario: A change request waits for the last run's follow-up issue

- **WHEN** a phase two's follow-up issue could not be filed, and a person then requests changes
- **THEN** no revision starts while the record is open, and the late finish keeps trying the issue
- **AND** once the issue is filed and linked, or handed off after a day, the revision starts

#### Scenario: A cycle does not repeat the writes of a run still going

- **WHEN** a run that lost its claim is about to post its message, and a cycle of the same process
  finds its record open and the item unclaimed
- **THEN** the cycle makes none of that record's writes

#### Scenario: A cycle leaves alone the record of an `igor run` still going

- **WHEN** a first run under `igor run` lost its claim, has logged its record and not yet opened its pull request, and a
  serving process of the same role begins a cycle
- **THEN** that cycle does not close the record as one whose run never opened a pull request, because the run is at work on the item

#### Scenario: A killed first run's own claim does not keep its record open

- **WHEN** a first run of a serving process logged its record and was killed before it opened its pull request, and the
  process that takes over finds its claim still standing
- **THEN** that process's first cycle closes the record, as a run with no pull request has no write left to make, and the item is worked
  again once that process has adopted the claim or given it back

### Requirement: `igor run --claim` refuses an item that is owed a write

`igor run --claim` SHALL refuse an item, before it claims it, in three cases: it cannot read the item's run records or the at-work file, a run
of the Igor's is at work on the item, or an earlier run still has a write to make there by *What is still written depends on
the pull request*, now or once a lost claim's message is answered. It SHALL say which case holds, and in the third name each
write. This is an exception to #141's *`igor run --claim` works a deferred item*.

#### Scenario: A named item still owed an issue is refused

- **WHEN** a phase two lost its claim after its archive commit, its run record still lists one follow-up issue,
  nobody has answered its message, and a person names the item to `igor run --claim`
- **THEN** the run claims nothing, and says that the follow-up issue is still to be filed

#### Scenario: A named item that a run is still working on is refused

- **WHEN** a run of a serving process has logged its run record and not yet pushed, and a person names its item to
  `igor run --claim`
- **THEN** the named run claims nothing, says that a run is at work on the item, and leaves the record open

#### Scenario: A named item whose records cannot be read is refused

- **WHEN** a person names an item to `igor run --claim`, and the execution log cannot be read
- **THEN** the run claims nothing, and says that it cannot tell whether an earlier run still owes a write

### Requirement: A refusal for a run at work says when the item frees

Where `igor run --claim` refuses an item because a run is at work on it, it SHALL say when that run last wrote its work entry, what the run then
started, when the entry grows too old, and how a person who knows that the run has ended can free the item sooner, by deleting the entry.

#### Scenario: The refusal says what frees the item after a crash

- **WHEN** an `igor run` was killed during its worker, and a person names its item to `igor run --claim` an hour later
- **THEN** the refusal says when that run started its worker and when the item frees itself, and that a person who knows the run has
  ended can delete its work entry, and says where the entry is

### Requirement: `igor run --claim` closes a record that owes nothing

Once a run of `igor run --claim` has claimed an item whose run record is open, it SHALL close that record and go ahead,
even where a lost claim's message is unanswered, which otherwise keeps the record open. By then no write is left to make, since
*`igor run --claim` refuses an item that is owed a write*.

#### Scenario: A named item that waits only for an answer is worked

- **WHEN** a run lost its claim and posted its message, its run record lists no other write, nobody has answered,
  a read is due on the item's artifact, and a person names the item to `igor run --claim`
- **THEN** the run claims the item, closes that record and makes the read
- **AND** the run's claim does not count as an answer to the message

### Requirement: A run record is finished whatever its role's workflow becomes

Each cycle SHALL make the late finish of each open run record of its role, whatever the role's
`workflow` then is.

#### Scenario: A role turned one-phase still finishes a killed phase two

- **WHEN** a phase two was killed after its push, and its role's `workflow` is then set to `one-phase`
- **THEN** a later cycle makes the writes the record lists and closes it
- **AND** a catch-up the pull request needs runs only after that

### Requirement: Each write a run record lists is made once

Just after each write, the loop SHALL log a row for it in the run record, and once the record
closes, a row saying so. Before a late finish makes a write that has no row, it SHALL look for that
write on the code host and, where it is there, log its row and not make it again. The loop SHALL
make no write of a closed record, so a person's edit of the title or body after that stands.

#### Scenario: A message posted just before a kill is not posted twice

- **WHEN** a run that lost its claim posts its message and is killed before it logs the row
- **THEN** a later cycle finds the message on the item, logs its row, and posts no second one

#### Scenario: A person's edit after the run is not overwritten

- **WHEN** a phase two made every write its record lists and closed the record, and a person
  then edits the pull request's title
- **THEN** no later cycle rewrites the title

### Requirement: The review request is a record's last write

The loop SHALL request review only once the record's other writes are made. Where by then a read is due, a
review is actionable, or the artifact's head is neither the record's commit nor the one commit on it that links the filed
follow-up issues, the request SHALL lapse: it is never made, and *Whom a run asks to review* has a later run ask the people whom the
request named, save those who have given a decisive review since the record's commit was pushed.

#### Scenario: A run killed after its push gets its review requested later

- **WHEN** a revision's run pushed and replied, and its process was killed before it requested review
- **THEN** a later cycle requests review from each person with authority the run's record names
  who was not asked, taking no claim and starting no worker

#### Scenario: A head a base merge moved is asked for by the next run

- **WHEN** a run was killed after its push and before its review request, and a person then
  merged the base into the branch
- **THEN** no later cycle requests review for the run's commit, and the record closes
- **AND** the next run on the artifact, even one a mention started, asks the people the lapsed request named
  to review the head that run pushes

#### Scenario: A change request given after the push replaces the review request

- **WHEN** a revision's run is killed after its push and before its review request, and a person
  whose review counts then requests changes on the pushed head
- **THEN** no later cycle requests review for the run's commit, and the record closes
- **AND** the change request starts a revision, which requests review for the head it pushes

### Requirement: A review request asks each person not yet asked

The loop SHALL ask each person whom *Whom a run asks to review* gives, except one who since the run's push
was asked, was logged as refused by the code host, or reviewed the artifact's present head. Where a person's
permission cannot be read, the request to that person SHALL count as not yet made.

#### Scenario: A reviewer whose permission could not be read is asked later

- **WHEN** the permission lookup failed for every role reviewer when a first run's read was
  recorded, and it succeeds on the next cycle
- **THEN** on that cycle the loop requests review from each role reviewer with authority
- **AND** no worker run and no read is started for that request

#### Scenario: A run that asked nobody leaves nobody to ask later

- **WHEN** a run that a mention started on a phase-one artifact has recorded its read, and its
  run record names nobody to ask, since its commits ended no review and no earlier request lapsed
- **THEN** a later cycle requests review from nobody

#### Scenario: A reviewer already asked is not asked again

- **WHEN** a role reviewer with authority was asked for review after the run's push, and has
  since removed that request
- **THEN** a later cycle makes no further request of that reviewer

### Requirement: What cannot be written is handed off

Where a write that *What is still written depends on the pull request* gives a late finish has
failed for 24 hours, the late finish SHALL make the writes it can and then post one handoff on the artifact,
naming each kind of write left, and close the record. The item SHALL NOT start over for those writes. Where the handoff too has
failed for 24 hours, the cycle's report SHALL name the writes left, and the record closes.



#### Scenario: A filing that fails for a day stops

- **WHEN** a late finish's `createIssue` call has failed on every cycle for 24 hours
- **THEN** the loop posts one handoff on the pull request, naming the issue, the link
  commit and the review request, closes the record, and tries no more

#### Scenario: A locked pull request does not hold its item for good

- **WHEN** a person locks the pull request, so that a late finish's reply and then its handoff each
  fail for 24 hours
- **THEN** the cycle's report names the writes left, the record closes, and a review may start a run

#### Scenario: A process killed before it logs the handoff does not post it twice

- **WHEN** a process posts that handoff and is killed before it logs the row for it
- **THEN** a later cycle finds the handoff on the pull request, logs its row and closes the record

### Requirement: Work pushed for a mention is done for it

Once the commit of a run that a mention started has landed on a pull request, the mention SHALL be
owed only its reply, which a late finish makes where the run did not. It SHALL no longer count as waiting
under #140's and #257's rules, and no later run SHALL start for it. The reply SHALL make it answered. Where
that run's record closes without one, it SHALL be unanswerable, unless a stop ended it. A lost claim's
message SHALL be the reply to a mention on the item.

#### Scenario: A reply that fails once is posted later

- **WHEN** a mention's run pushed its commit, and GitHub does not answer its request to post the reply
- **THEN** the mention is not yet unanswerable, and the next cycle's late finish posts the reply, which answers the mention

#### Scenario: A reply that fails for a day ends the mention

- **WHEN** a mention's run pushed its commit, and its reply has failed for 24 hours
- **THEN** the late finish posts the handoff that names the reply as left and closes the record
- **AND** the mention is unanswerable, and no later cycle starts a run for it

#### Scenario: A mention's work is not repeated after a lost claim

- **WHEN** a mention's run on the Igor's pull request lost its claim, and pushed its commit
- **THEN** it posts its message on the item, then replies on the pull request with a link to that message, and no later
  run starts for the mention

#### Scenario: A merge before the reply ends the mention

- **WHEN** a mention's run was killed after its push and before its reply, and a person merges the pull request before the
  next cycle
- **THEN** the late finish makes no reply, closes the record once any follow-up issues are filed, and the mention is unanswerable

### Requirement: Work pushed for a mention is an exception to the rules on its reply

*Work pushed for a mention is done for it* SHALL be an exception to #257's *How a run doing work ends* and
to #140's *A run a mention starts ends with a reply*, by which a reply that fails once marks its mention
unanswerable. Where no commit landed, those rules SHALL still decide.

#### Scenario: A mention's run that pushed nothing leaves the mention waiting

- **WHEN** a mention's run is killed after it logged its run record and before its push
- **THEN** the record closes with no reply, and the mention waits for a new run, as #257's table has it for a
  run cut off

### Requirement: Neither a deferral nor a claim holds back a late reply

Where a late finish owes a mention a reply that is a comment of its own, neither the deferral gate nor a claim on
the item SHALL hold that reply back, an exception to *A resume for a read and a late finish pass the item's
gates*. A reply that links a lost claim's message SHALL still
wait until the message is posted. The record's other writes SHALL wait as that requirement has them.

#### Scenario: A lost claim's reply is posted before anybody answers its message

- **WHEN** a mention's run on the Igor's pull request lost its claim, pushed its commit, posted its message on the item, which defers the
  item, and was killed before its reply
- **THEN** the next cycle's late finish posts the reply on the pull request, though nobody has answered the message and
  another party now holds the item
- **AND** it files no follow-up issue until somebody has

### Requirement: A stop ends a mention still owed its reply

Where a person says stop on the item or its pull request after a mention's run pushed, and before a reply that
is a comment of its own is posted, no run and no late finish SHALL post that reply, even once the stop no longer
holds the item. The mention SHALL count as answered, as #257 has it for a run that a person stops. The record's
other writes SHALL stay owed.

#### Scenario: A stop between the push and the reply

- **WHEN** a mention's run was killed after its push and before its reply, a person then says stop on the item, and the
  stop's cooldown ends
- **THEN** a late finish makes the record's other writes and closes the record, and posts no reply to the mention
- **AND** no run starts for the mention

### Requirement: A person the code host refuses to ask is listed as refused

Where the code host answers a request for a person's review with a refusal, the loop SHALL
list that person as refused in a row of the run record, naming the record's commit; whichever of the run and a late finish made the request adds the row. No answer, a 5xx, a 408, a 429 or a rate-limit 403 is not a refusal.

#### Scenario: A server error leaves the reviewer to be asked again

- **WHEN** a run's review request for a person with authority gets a 502 from the code host
- **THEN** no row lists that person as refused, so a later request for that commit may still
  ask them

#### Scenario: A reviewer the code host refused is not asked again

- **WHEN** a run's review request for a person with authority was refused by the code host
- **THEN** a row of the run's record lists that person as refused, and no later cycle asks them
  for that commit

#### Scenario: A reviewer refused on a later cycle is listed by a row of its own

- **WHEN** a later cycle asks a person the record names, and the code host refuses the request
- **THEN** the loop writes a row naming the record's commit that lists the person as
  refused, and no cycle after it asks them for that commit

### Requirement: Phase two rewrites the artifact's title and body

After its push, phase two SHALL replace the artifact's title and body. The title SHALL drop the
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

Where nothing outside `openspec/changes/` differs between the worker's tree and the head this
phase two started on, so a person's pushed files count for nothing, the Igor SHALL make no
commit, leave the title and body as they are, and before its reply log a run record naming that
head, no push and nobody to ask. It SHALL reply on the artifact naming the review it answers,
saying nothing was implemented and naming each path the worker edited, release its claim, and
not act on that review again. 

#### Scenario: An implementation confined to the spec path is not published

- **WHEN** phase two's worker changes nothing outside `openspec/changes/`
- **THEN** nothing is published and the title and body are unchanged
- **AND** a reply on the artifact says nothing was implemented and names the unpublished
  changes, the claim is released, and the same approval is not acted on again

#### Scenario: Files a person pushed are not implemented

- **WHEN** a person pushed a change under `src/` onto a phase-one artifact, the loop answered a
  first approval with its reply naming that path, a later approval starts phase two, and its
  worker changes nothing outside `openspec/changes/`
- **THEN** the phase two hands off as implementing nothing, and its run record names the head
  it started on, no push and nobody to ask, and lists the reply, so a late finish can post one
- **AND** the artifact is still at phase one

### Requirement: A phase two that implements nothing replies only once its record is logged

*A phase two that implements nothing hands off* requires a run record before the reply. Where that
record cannot be written, the run SHALL post no reply and end without publishing.

#### Scenario: A phase two that implements nothing and cannot log its record posts nothing

- **WHEN** a phase two's worker changes nothing outside `openspec/changes/`, and the write of
  its run record fails on its last try
- **THEN** the run ends without publishing: no reply is posted on the artifact, the claim is released, and
  the cycle's report counts the run as failed
- **AND** the end is one of those *Repeated unfinished ends hand the item off* counts

### Requirement: Unreviewed phase-two work stops the body promising a build

Where a phase two pushes work it asks no review for onto its open artifact, after a lost claim or
an error spec-check's script reported in the change, it SHALL replace the body's opening line, which promises a
build on approval, with one saying that the pull request holds code from a run that stopped
early, and that an approval starts no further work.  Where the old line is gone, the new
one SHALL open the body.

#### Scenario: The body stops saying that an approval starts the build

- **WHEN** phase two lost its claim after its worker finished, and its commit is on the branch
- **THEN** the body opens with the new line and no longer holds the old one, and the rest of the
  body is unchanged

#### Scenario: An error in the change stops the promise too

- **WHEN** phase two pushed its worker's commit with no recorded read, because spec-check's script reported
  an error in the change
- **THEN** the body opens with the new line, and the handoff on the item names the error

### Requirement: A phase two that lost its claim with nothing built commits nothing

Where a phase two that implemented nothing (*A phase two that implements nothing hands off*) has
lost its claim, the Igor SHALL push nothing, log no run record and post no reply on the artifact,
an exception to `task-execution`'s *A claim lost during a revision or phase two commits onto the
open artifact*. The lost claim's message on the item SHALL say that nothing was implemented.

#### Scenario: An approval outlives a phase two that built nothing and lost its claim

- **WHEN** a phase two loses its claim after its worker changed nothing outside
  `openspec/changes/`
- **THEN** the branch is unchanged, the artifact is still at phase one, and the approval is
  unanswered
- **AND** once a person answers the message on the item, the approval starts a new phase two

### Requirement: A phase two on a head that holds its archive archives nothing

Where phase two runs on a head that already holds its change under
`openspec/changes/archive/`, as where a person archived the change on the branch, the loop SHALL start
no archive step, and the body SHALL say that the change is archived, giving the worker's reason
where it named a requirement as unmet, so that a reviewer sees it before approving the build.

#### Scenario: A phase two on a head a person archived archives nothing

- **WHEN** a person ran `openspec archive` on the change and pushed it onto the phase-one
  artifact, the Igor answered the first
  approval with the reply that lists its other paths, and a second approval then starts phase two on
  the head
- **THEN** the loop starts no archive step and makes no archive commit
- **AND** the body says that the change is archived

### Requirement: A phase two on a fresh branch that implements nothing hands off on the item

Where phase two runs on a fresh branch after a merged specification and implements nothing, no
pull request is open to reply on. The Igor SHALL then open none, SHALL post a handoff on the
item saying that nothing was implemented, and SHALL release its claim. That handoff defers the
item as any handoff on an item does, whatever started the phase two.

#### Scenario: A phase two that implements nothing does not start again

- **WHEN** phase two runs on a fresh branch after a merged specification, and its worker changes
  nothing outside `openspec/changes/`
- **THEN** no pull request is opened, and the Igor posts a handoff on the item
- **AND** no later cycle starts phase two again until the handoff is answered as `work-triage`
  has any handoff answered

### Requirement: A resumed item passes the stop gate and the deferral gate

A two-phase item resumed for a revision or for phase two SHALL be claimed only where no
universal skip applies to it and it passes the stop gate and the deferral gate. The role's lane
predicates SHALL apply, except the lane's `age` constraint in every part, because the wait for
review is what aged the item.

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

#### Scenario: A conflicting spec is caught up before it is resumed

- **WHEN** an approved phase-one artifact also cannot merge
- **THEN** it is brought up to date first
- **AND** where that merge resolved no conflict and brought no edit that makes a read due, the
  approval is still current, and phase two starts on a later cycle; a read due would end it, as
  *A review is not acted on while a read is due* has it
- **AND** where a conflict was resolved, the approver is asked again, and phase two waits for the
  new approval

### Requirement: A resumed item gets no triage call

No model triage call SHALL be made for an item resumed for a revision or for phase two, because a
person has already asked for the work. This holds too where a phase two's process died before its
pull request opened and another process takes over the claim the dead process left, an exception to
`role-process`'s *A process that takes over adopts or gives back every claim of its role* (#242),
which triages such an item again.

#### Scenario: Resuming costs no triage call

- **WHEN** an item is resumed for phase two
- **THEN** no triage model call is made for it

#### Scenario: A build whose process died is not triaged again

- **WHEN** phase two runs on a fresh `-build` branch, its process dies before the pull request
  opens, and another process takes over the role
- **THEN** that process makes no triage model call for the item
- **AND** where the item still passes the gates and the lane, phase two starts again under a fresh claim message

### Requirement: A resumed item does not hold its source's watermark back

An item resumed for a revision or for phase two SHALL NOT hold back its source's watermark, the
mark up to which discovery has read that source, whatever `work-discovery` says of an item chosen
and not taken. This holds for a build on a fresh branch too, even one that ended without publishing. The next cycle
looks at its item anyway, by `work-triage`'s *Every cycle looks at each waiting item*.

#### Scenario: A resumed item holds no watermark

- **WHEN** an item is resumed for phase two on its open pull request
- **THEN** its source's watermark moves as if the item had not been examined

#### Scenario: A build that ended without publishing holds no watermark

- **WHEN** a build on a fresh branch ends without publishing and hands nothing off
- **THEN** the watermark of the item's source moves past the item, and the next cycle still considers the item

### Requirement: A closed spec pull request is never resumed

A phase-one artifact closed without being merged SHALL NOT be resumed for a revision or for phase
two, whatever reviews it carries. `work-triage`'s *A pull request closed without merging defers
its item, and asks why* SHALL apply to it unchanged.

#### Scenario: An approval on a closed spec does nothing

- **WHEN** a phase-one artifact carrying an actionable approval is closed without merging
- **THEN** phase two does not start

### Requirement: A closed build is not started again unanswered

A build's pull request is the phase-two artifact on a `-build` branch that follows a merged
specification. One closed without merging SHALL NOT be resumed,
and `work-triage`'s *A pull request closed without merging defers its item, and asks why* SHALL
apply to it unchanged.

#### Scenario: A closed build is not started again unanswered

- **WHEN** the Igor's phase-two pull request on a `-build` branch was closed without merging,
  and the merged specification carried an actionable approval
- **THEN** no later cycle starts phase two for the item until a hand-over, or a writer's reply or edit,
  made after the close answers the deferral, as `work-triage`'s *A pull request closed without merging
  defers its item, and asks why* has it
- **AND** a person can still have the Igor work the item by naming it to `igor run --claim`, though the
  run's claim does not answer the deferral, as `work-triage`'s *`igor run --claim` works a deferred
  item* has it

### Requirement: The answer to a closed build starts a new phase two

A writer's reply or edit that answers the deferral of a closed build SHALL send the item through
triage, an exception to *A resumed item gets no triage call*, since the writer may want nothing
built. A hand-over made after the close SHALL start work without triage. The run that starts by triage, by
hand-over or by `igor run --claim` SHALL be a new phase two.

#### Scenario: The answer to a closed build is triaged

- **WHEN** a writer's reply or edit answers the deferral of a closed build
- **THEN** the item goes through triage, and where triage takes it, its next run is phase two on a new
  branch
- **AND** where triage declines it, nothing is built

#### Scenario: A hand-over after a closed build starts the next one

- **WHEN** a build's pull request was closed without merging, and a person, with or without write
  access, then hands the item to the Igor by `work-claiming`'s rules
- **THEN** no triage call is made for the item, and its next run is phase two on a new branch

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

### Requirement: The Igor finds a merged specification's item on the tracker

A *merged specification* is the Igor's own phase-one artifact that was merged. Each cycle under a
`two-phase` role, the search of `work-triage`'s *The Igor finds its waiting items on the tracker*
SHALL also find each open item whose newest pull request from a run of the Igor's role is a merged
specification.  The Igor SHALL keep no record that a merged specification waits.

#### Scenario: An approved specification is built though nobody touches the issue

- **WHEN** the Igor's phase-one artifact says `Answers #31` and is merged while it carries an
  actionable approval, and nothing else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and phase two starts on it as *A resumed item passes the
  stop gate and the deferral gate* allows

#### Scenario: A specification merged unapproved gets its notice though nobody touches the issue

- **WHEN** the Igor's phase-one artifact says `Answers #31` and is merged carrying no actionable
  approval, and nothing else moves #31's `updatedAt`
- **THEN** the next cycle considers #31, and the Igor posts on #31 the notice of *A spec pull request merged without an approval defers its item*

#### Scenario: A merge from while the Igor was stopped is found

- **WHEN** the Igor's phase-one artifact is merged while the Igor is not running
- **THEN** the first cycle after it starts again considers the artifact's item, however long the Igor
  was stopped

#### Scenario: An implementation's merge brings nothing back

- **WHEN** an open item's newest pull request from the Igor's role was merged, and is past phase one
  or was opened by a one-phase run
- **THEN** no cycle considers the item for that merge

#### Scenario: A built specification is no longer considered

- **WHEN** the build of a merged specification has opened its pull request
- **THEN** no later cycle considers the item for the specification's merge

#### Scenario: An approved build that found no seat is tried again

- **WHEN** a cycle finds an approved specification merged, and the budget gate names no seat for the
  role
- **THEN** each later cycle considers the item again, until its build has opened a pull request

#### Scenario: An answer found in a cycle with no seat still starts the build

- **WHEN** a person with write access replies "build" to the merged-spec notice, and the budget gate
  names no seat for the role in the cycle that finds the reply
- **THEN** each later cycle considers the item again, until its build has opened a pull request

#### Scenario: A notice that could not be posted is posted later

- **WHEN** a cycle finds a specification merged unapproved, and posting its notice fails
- **THEN** the next cycle considers the item again and posts the notice

#### Scenario: A stop delays the build and does not lose it

- **WHEN** an approved specification is merged while a stop directed at the Igor holds on its item
- **THEN** no phase two starts while the stop holds
- **AND** the first cycle after the stop no longer holds considers the item, though nothing has
  touched it since

#### Scenario: An item another party holds is built once it is given up

- **WHEN** an approved specification is merged while another party holds its item, and that party
  later gives the item up with nothing built
- **THEN** no phase two starts while the item is held
- **AND** the first cycle after the party gives the item up starts phase two

#### Scenario: An item the lane excludes is built once the lane admits it

- **WHEN** an approved specification is merged, and its item carries a label that the role's lane
  excludes
- **THEN** no phase two starts
- **AND** once the label is taken off, or the role's file no longer excludes it, the next cycle
  starts phase two

#### Scenario: An item closed after its specification merged is built once it is reopened

- **WHEN** a person closes the item of an approved merged specification before its build starts, and
  somebody later opens the item again
- **THEN** no cycle considers the item while it is closed, and phase two starts once it is open again

#### Scenario: A specification merged while the role was one-phase is built later

- **WHEN** a role's `workflow` is set to `one-phase` while its phase-one artifact is open, the
  artifact is merged with an actionable approval, a cycle runs, and the role is then set back to
  `two-phase`
- **THEN** no phase two starts while the role is `one-phase`
- **AND** the next cycle after that starts phase two, though nothing has changed the item

### Requirement: A merged specification's item is a waiting item

An item that *The Igor finds a merged specification's item on the tracker* finds SHALL count as a waiting item, though the scenario
*An item with a newer pull request is no longer waiting* of `work-triage` has a merged pull request end the wait.
It SHALL be a candidate in every cycle, whatever a watermark says.

#### Scenario: A comment after the merge brings the item back

- **WHEN** a specification merged without an approval is the newest pull request of an open item, none of the
  role's sources returns the item, the merged-spec notice is on it, and a person with write access replies "build"
- **THEN** the next cycle considers the item, and phase two starts, as *A writer's reply of "build" starts the build of a spec merged unapproved* has it

### Requirement: What could not be read about a merged specification starts nothing

Where a cycle could not read something that decides whether to build a merged specification or to
post its notice, the cycle SHALL do neither, and the next cycle
considers the item again. What decides it is the item with its comments and hand-overs, the merged pull request with its reviews, whether a
person who replied has write access, whether a run is at work on the item, and the run records. Only the run records tell a merged
specification from a merged implementation.

#### Scenario: An unreadable log loses no merge

- **WHEN** an approved specification is merged, the next cycle's read of the execution log fails, and
  nothing touches the item afterwards
- **THEN** that cycle builds nothing and posts no notice
- **AND** the first later cycle that reads the log considers the item, and phase two starts on it

#### Scenario: A failed read of an approved merge loses no build

- **WHEN** the first cycle after an approved specification merged fails to read the merged pull
  request
- **THEN** that cycle posts no notice on the item, and the next one considers it again

#### Scenario: Comments that could not be read hold the merged-spec notice back

- **WHEN** the Igor has yet to post its merged-spec notice on an item, and the read of the item's
  comments fails
- **THEN** the Igor posts no notice and starts no build that cycle
- **AND** the next cycle considers the item again

#### Scenario: A reply whose author's access could not be read starts no build yet

- **WHEN** a person with write access replies "build" to the notice, the read of that person's access
  fails, and nothing touches the item afterwards
- **THEN** no build starts that cycle
- **AND** each later cycle reads the reply and the person's access again, and the first whose read
  shows write access starts phase two

### Requirement: A spec pull request merged with its approval is built unasked

Where the Igor's own phase-one artifact is merged before phase two published, the Igor SHALL NOT
start another phase one for the item. Where the artifact carried an actionable approval when it
merged, the item's next run SHALL be phase two, with no notice first, on a fresh branch from the
merged artifact's base branch. The branch is named as the loop names an item's branch, plus
`-build` at the end: on GitHub `igor/<role>/<n>-<slug>-build`.

#### Scenario: A merged spec is not specified again

- **WHEN** an item's phase-one artifact was merged and the item is rediscovered
- **THEN** no second phase-one artifact is opened

#### Scenario: A spec merged with its approval is built without a notice

- **WHEN** the Igor's phase-one artifact is merged while it carries an actionable approval
- **THEN** the next run on the item is phase two, on a fresh branch from the merged artifact's
  base branch, implementing the merged change's tasks
- **AND** the Igor posts no notice on the item, and the item is not deferred
- **AND** the new artifact is opened with the title and body that *Phase two rewrites the
  artifact's title and body* requires of an artifact after phase two

#### Scenario: A second build after a closed one opens on a numbered branch

- **WHEN** the Igor's `-build` pull request was closed without merging, its branch is still in
  the repository, and the item may be worked again
- **THEN** the next phase two opens its pull request from that branch's name with `-2` added, as
  `work-triage`'s *A run opens its pull request on a new branch* has it

### Requirement: A branch pushed with no pull request takes a free name

Where a first run or a build is to push a new branch and open no pull request from it, and the
repository already holds a branch of that name, the loop SHALL number the new branch's name as
`work-triage`'s *A run opens its pull request on a new branch* does for a run that opens one. It
SHALL leave the older branch as it is.

#### Scenario: A first run with an error in its change pushes past a taken name

- **WHEN** spec-check's script reports an error in the change of a first run, and the repository
  already holds a branch of the name the run would push
- **THEN** the run pushes its commit to that name with `-2` added, and the older branch still points
  at the commit it had
- **AND** the handoff about the error names the numbered branch

### Requirement: A spec pull request merged without an approval defers its item

Where the Igor's own phase-one artifact merged before phase two published and carried no actionable
approval at its merge, the Igor SHALL comment once on the item. This *merged-spec notice* SHALL say
that nothing is built, and that a reply of "build" from a person with write access starts the build.
The item SHALL wait for that reply, or for a hand-over or `igor run --claim` made after the merge.
The loop SHALL tell from the item, not a stored record, whether the notice is there and answered.

#### Scenario: A spec merged without an approval gets one notice

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and the item
  is rediscovered
- **THEN** the Igor posts its notice once, on the item, and the item is deferred

#### Scenario: The notice is not posted twice

- **WHEN** the Igor's notice is already among the item's comments, and its record of the deferral is
  lost
- **THEN** the Igor posts no second notice
- **AND** the item stays unworked until a person with write access replies "build" on it, or a person
  hands it to the Igor or names it to `igor run --claim`

### Requirement: A reply of "build" answers the newest notice before it

Each merged-spec notice SHALL hold a hidden line that names the merged specification's pull request. The Igor SHALL count a notice as posted only for the specification it names. A reply of
"build" SHALL count only for the specification that the newest of the Igor's notices before the reply names.

#### Scenario: A reply after two notices builds the later specification

- **GIVEN** the Igor posted a notice about an item's first specification, nobody replied, and a hand-over had that
  specification built and merged
- **AND** a later specification for the item merged unapproved, and the Igor posted a notice about it too
- **WHEN** a person with write access replies "build"
- **THEN** the next run on the item is phase two of the later specification, and the reply starts nothing for the first

#### Scenario: A reply to an earlier notice does not build a later specification

- **WHEN** a person with write access replied "build" to a notice, that build merged, and a later
  specification for the item merges unapproved
- **THEN** the Igor posts a notice about the later specification, and the earlier reply does not start a build of it

### Requirement: The merged-spec notice takes no claim and can be held back

The Igor SHALL post its merged-spec notice without a claim, so two cycles may each post it, and
SHALL read the item just before. It SHALL hold the notice back while a stop directed at
the Igor holds on the item, and while somebody else holds the item or has an open pull request for it.
It SHALL do so too while the budget gate names no seat, as *The question about a closed pull
request waits for a seat* of `work-triage` does for its question. The role's lane SHALL NOT hold the notice back.

#### Scenario: A run beside the serving process may post the notice as well

- **WHEN** a person runs `igor run` for a role while a process serves it, and both read the item of a
  specification merged unapproved before either posts the notice
- **THEN** both may post it, and no later cycle posts one about that merge again

#### Scenario: A hand-over made after the search leaves no notice to post

- **WHEN** a cycle's search returned the item of a specification merged unapproved, and a person
  hands the item to the Igor before the Igor reads it
- **THEN** the Igor posts no notice

#### Scenario: No notice while a stop holds

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and a stop
  directed at the Igor holds on the item
- **THEN** the Igor posts no notice on the item, and starts no run on it
- **AND** once the stop no longer holds, it posts its notice, unless a person has handed the item over since the
  merge

#### Scenario: No notice on an item somebody else holds

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and the issue
  carries another Igor's `igor:` label, or is assigned to a person and carries no `igor:` label
- **THEN** the Igor posts no notice on the item

#### Scenario: No notice beside somebody else's pull request

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and somebody
  else has a pull request open for the item
- **THEN** the Igor posts no notice while that pull request is open
- **AND** it posts one after that pull request is closed without merging, if the item is still open

#### Scenario: No notice in a cycle with no seat for the role

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and the budget
  gate names no seat for the role
- **THEN** no notice is posted that cycle, and the item is not worked

### Requirement: The merged-spec notice waits while a condition stops the role

In a cycle where an open condition stops the role (`stuck-conditions`), the Igor SHALL NOT post its merged-spec
notice, because while the condition is open it could not act on a reply of "build". `work-triage`'s *The question waits while a condition stops the role*
says the same of the question about a closed pull request.

#### Scenario: A stopped role posts no notice

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and an open condition
  stops the role
- **THEN** no notice is posted that cycle, and a later cycle posts it once the condition is closed

### Requirement: A hand-over is the go for a spec merged unapproved

Where the Igor's own phase-one artifact merged carrying no actionable approval, and a person,
with or without write access, then hands the item to the Igor through its holder field (on
GitHub, by adding the Igor's label), the item's next run SHALL be phase two, on a fresh branch
named as *A spec pull request merged with its approval is built unasked* names it. An Igor yet
to post its merged-spec notice SHALL NOT post it. A hand-over from before the merge SHALL start nothing
after it.

#### Scenario: A hand-over is the go for a spec merged unapproved

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and a
  person, with or without write access, adds the Igor's label to the item after the merge and
  before the Igor has posted its notice
- **THEN** the Igor posts no notice and the item is not deferred
- **AND** the next run on the item is phase two on a fresh branch from the merged artifact's
  base branch, named with the suffix `-build`

#### Scenario: A hand-over starts the build after the notice too

- **WHEN** the Igor has posted its merged-spec notice on an item, and a person
  then hands the item to the Igor through its holder field
- **THEN** the next run on the item is phase two, even where the person has no write access, as
  `work-triage`'s *A hand-over needs no write access to answer a deferral* has it

#### Scenario: A hand-over from before the merge starts nothing

- **WHEN** a person added the Igor's label to an item before its phase-one artifact was
  written, the artifact is merged carrying no actionable approval, and nobody removes the label
  and adds it again after the merge
- **THEN** the Igor posts its notice once, and the item is deferred

### Requirement: `igor run --claim` is the go for a spec merged unapproved

Where the Igor's own phase-one artifact merged carrying no actionable approval, and a person then
names the item to `igor run --claim`, that run SHALL be phase two, as after a hand-over. Its claim
SHALL NOT answer the merged-spec notice, as `work-triage`'s *`igor run --claim` works a deferred
item* has it. A pull request that the run opens SHALL answer the notice. While the run is at work, the Igor SHALL NOT
post the notice, as in *No question while the Igor's own run is at work*.

#### Scenario: A named item is built though nobody has answered the notice

- **WHEN** the Igor has posted its merged-spec notice on an item, nobody has replied, and a
  person
  names the item to `igor run --claim`
- **THEN** the Igor claims the item, and the run is phase two, on a fresh branch as after a reply

#### Scenario: A stopped run leaves the notice unanswered

- **WHEN** the Igor has posted its merged-spec notice on an item, a person names the item to
  `igor run --claim`, and somebody comments "stop" before the run publishes
- **THEN** once the stop is lifted, no phase two starts until a reply of "build", a hand-over or another
  run of `igor run --claim` calls for it

#### Scenario: A named run that opens no pull request leaves the notice to post

- **WHEN** a specification merged with no actionable approval, the Igor has not posted its merged-spec
  notice, a person names the item to `igor run --claim`, and that run ends without publishing
- **THEN** no cycle posts the notice before the run has ended, and once it has, a cycle posts the notice
- **AND** no cycle starts phase two because of that run

### Requirement: A writer's reply of "build" starts the build of a spec merged unapproved

A comment that says "build", in the text it has when a cycle reads it, SHALL make the item's next run
phase two where it was made after the merged-spec notice, no build of the specification has opened its
pull request, and its author has write access and is no `Bot` account. The branch is the one *A spec
pull request merged with its approval is built unasked* names. Any other comment SHALL start nothing
and get no triage call, unless it answers a later handoff on the item or mentions the Igor.

#### Scenario: A reply of "build" from a person with write access starts the build

- **WHEN** the merged-spec notice is on an item, and a person with write access then replies "build"
- **THEN** the next run on the item is phase two, on a fresh branch from the merged artifact's base
  branch, implementing the merged change's tasks
- **AND** the new artifact is opened with the title and body that *Phase two rewrites the
  artifact's title and body* requires of an artifact after phase two

#### Scenario: Any other reply leaves the item waiting

- **WHEN** the merged-spec notice is on an item, and a person with write access then replies "yes, go
  on"
- **THEN** the item is not worked, no triage call is made on it, and the Igor posts
  no second notice

#### Scenario: A reply of "build" counts after another reply

- **WHEN** a person with write access replies "not yet" to the merged-spec notice, and later
  that person or another with write access replies "build", however long after
- **THEN** the next run on the item is phase two

#### Scenario: A reply of "build" without write access leaves the item deferred

- **WHEN** someone without write access replies "build" to the merged-spec notice
- **THEN** the item is not worked, and the Igor posts nothing more

#### Scenario: A Bot account's reply of "build" leaves the item deferred

- **WHEN** a `Bot` account with write access replies "build" to the merged-spec notice
- **THEN** the item is not worked

#### Scenario: A comment edited to say "build" counts

- **WHEN** a person with write access replies "not yet" after the notice, and later edits that comment
  to say "build"
- **THEN** the next cycle reads the comment as saying "build", and phase two starts

### Requirement: Which reply says "build"

A comment says "build" where that is its first word, in any letter case. Emphasis marks, code marks and
quotation marks around the word, and punctuation after it, SHALL make no difference. A comment SHALL NOT say
"build" where the word is struck through or comes further on, as it does after a mention.
"Building", "rebuild" and "build-time" SHALL NOT count, nor SHALL a comment whose first line is quoted
by `>`.

#### Scenario: Marks around the word do not matter

- **WHEN** a person with write access replies `**"Build"**, please` on the item
- **THEN** the reply says "build"

#### Scenario: The word further on does not count

- **WHEN** a person with write access replies "Don't build this yet" on the item
- **THEN** the reply does not say "build", and the item keeps waiting

#### Scenario: A longer word does not count

- **WHEN** a person with write access replies "Building this can wait" on the item
- **THEN** the reply does not say "build", and the item keeps waiting

#### Scenario: A "build" beneath a quoted line does not count

- **WHEN** a person with write access quotes the notice with `>` and writes "build" beneath the quote
- **THEN** the reply does not say "build", and the item keeps waiting

### Requirement: No mention resumes an item after a merge that holds it

While *A spec pull request merged without an approval defers its item* or *An item whose implementation merged starts again
only on a new hand-over* keeps an item from being worked, `work-triage`'s deferral gate SHALL hold back a mention's work on that
item, even work that triage gave the mention before the merge and that has not started. By #257's *A mention's candidate meets the deferral gate after its
verdict*, the mention gets only an answer, or a new issue filed.

#### Scenario: A mention does not start the build of a specification merged unapproved

- **WHEN** the merged-spec notice is on an item, and a person with write access then comments "@igor-frontend build"
- **THEN** the mention gets only an answer, and no phase two starts
- **AND** the same holds where the comment came after the merge and before the notice

#### Scenario: A mention starts nothing after the implementation merged

- **WHEN** an open item's implementation merged, nobody has handed the item over since, and a person with write access comments
  "@igor-backend fix the second case too" on it
- **THEN** the mention gets only an answer, and no run works the item

#### Scenario: Work given to a mention before the merge does not start after it

- **WHEN** triage gave a mention a pickup of an item, the mention waits for a seat, and the item's implementation merges meanwhile
- **THEN** once a seat returns, the check of #257's *A waiting mention's item is checked again before its run* finds that the gate
  holds the item, so the mention gets only an answer and stops waiting

#### Scenario: A mention on a merged implementation can still have an issue filed

- **WHEN** an open item's implementation merged, nobody has handed the item over since, and a person with write access mentions
  the Igor on it, asking for an issue about a flaky test
- **THEN** triage can choose to file it, and the Igor then files the issue and replies with its link

#### Scenario: After a hand-over a mention can get work again

- **WHEN** an open item's implementation merged, a person then hands the item over, and a person with write access mentions the
  Igor on the item after that
- **THEN** the merge is no longer a reason for the gate to hold back the mention's work, and #257's rules alone say what the mention gets

### Requirement: A mention held after a merge is told how to start work

While *No mention resumes an item after a merge that holds it* holds back work on an item, any answer that the Igor posts to a
mention on it SHALL name each way to start work on the item: a hand-over, `igor run --claim` and, for a specification, a reply of "build" to the merged-spec notice.

#### Scenario: An answer after a merged specification says to reply "build"

- **WHEN** the Igor answers "@igor-frontend build" on an item whose specification merged with no actionable approval
- **THEN** the answer says that each of these starts the build: a reply that starts with "build", below the merged-spec notice;
  a hand-over, by adding the Igor's label, after removing it where it is already there; and `igor run --claim`

#### Scenario: An answer after a merged implementation offers no "build"

- **WHEN** the Igor answers "@igor-backend fix the second case too" on an open item whose implementation merged, and nobody has
  handed the item over since
- **THEN** the answer says that each of these starts work again: a hand-over, by adding the Igor's label, after removing it where
  it is already there; and `igor run --claim`
- **AND** the answer doesn't speak of a reply of "build"

### Requirement: Neither a stop nor an edit restarts an item whose spec merged unapproved

Where the Igor has posted its merged-spec notice on an item, a comment that `work-claiming` reads as
a stop SHALL stop the item as `work-claiming` has it, and SHALL NOT count as a
reply of "build", even where it opens with that word. An edit to the item's title or body SHALL NOT start the build,
whatever it says. A label edit SHALL start the build only where the edit is the hand-over that *A
hand-over is the go for a spec merged unapproved* counts.

#### Scenario: A reply that is a stop starts no build

- **WHEN** a person with write access replies on the item with a comment that opens with "stop"
- **THEN** no phase two starts, and the item is not worked while the stop stands

#### Scenario: An edit to the item leaves it deferred

- **WHEN** someone edits the item's title or body after the notice, or changes a label
  that is not the hand-over to the Igor, and nobody has replied
- **THEN** the item is not worked, and the Igor posts nothing more

### Requirement: An artifact is at phase one until phase two has published on it

Phase two has published on an artifact once a commit that a phase two's run record names as its
push has landed on it (*A run record's commit has landed once its pull request held it*). An Igor's own two-phase artifact SHALL be at
phase one until then, and past phase one (a phase-two artifact) from then. The phase SHALL NOT
be read from the title, the body, the changed paths or the
workers' answers.

#### Scenario: A tidied title does not change the phase

- **WHEN** a person removes the specification marker from a phase-one artifact's title
- **THEN** the artifact is still at phase one

#### Scenario: A person's code push leaves the artifact at phase one

- **WHEN** a person pushes a change under `src/` onto a phase-one artifact's branch
- **THEN** the artifact is still at phase one, and holds another path

#### Scenario: A rewritten branch keeps the phase

- **WHEN** a phase two pushed, and a person then rebased the branch so that it no longer holds the
  commit the run record names
- **THEN** the artifact is still past phase one

#### Scenario: A phase two killed after its push leaves a phase-two artifact

- **WHEN** phase two pushed its commits, and its process was killed before it rewrote the title
  and body
- **THEN** the artifact is past phase one, and no phase two starts on it again

### Requirement: A specification that holds other paths is still a specification

A phase-one artifact holds other paths where a path outside the specification path is
among the changes made on its branch since the branch left its base. Every requirement for a phase-one artifact
SHALL apply to it, including those for its merge, whether it was approved or not. Only an approval of it while it is open is treated differently, by
the next requirement.

#### Scenario: A change request on a specification with a README fix writes no code

- **WHEN** a person has pushed a change to `README.md` onto the Igor's phase-one artifact, and
  a person with authority requests changes
- **THEN** the revision publishes only paths under the specification path

#### Scenario: A merged specification with a README fix is a merged specification

- **WHEN** a phase-one artifact that holds a change to `README.md` is merged carrying no
  actionable approval
- **THEN** the Igor posts its merged-spec notice on the item, as for any specification merged
  unapproved

#### Scenario: Merged with its approval, it is built

- **WHEN** a phase-one artifact that holds a change to `README.md` is merged while it carries
  an actionable approval the loop has not answered
- **THEN** the item's next run is phase two, since a person merged the other path with it

### Requirement: An approval of a specification that holds other paths is answered, not built

Where an Igor's own open phase-one artifact holds other paths and carries an actionable
approval, the loop SHALL start no phase two on that approval, unless it has already made the
reply this requirement describes. It SHALL post one reply that lists every changed path
outside the specification path and names the review it answers, which marks that approval
answered. It SHALL take no claim for it.

#### Scenario: An approval after a person's README fix gets a reply, not silence

- **WHEN** a person pushes a change to `README.md` onto the Igor's phase-one artifact, and a
  person with authority then approves the artifact
- **THEN** the loop replies on the artifact, listing `README.md`, and starts no phase two

#### Scenario: The same approval gets no second reply

- **WHEN** the loop has answered an approval with that reply, and a later cycle finds no newer
  review on the artifact
- **THEN** the loop posts nothing more, since the approval is answered and no longer actionable

### Requirement: After that reply, the next approval starts phase two

Where the loop has posted that reply on an artifact, an actionable approval submitted after
the reply SHALL start phase two on the artifact as it stands, with the other paths still on
it. The reply SHALL say that a new approval starts the build, whether the other paths are
removed first or left.

#### Scenario: A second approval starts the build with the path still there

- **WHEN** a person with authority approves the artifact after the loop's reply, and
  `README.md` is still among its changed paths
- **THEN** phase two starts on the artifact as it stands

#### Scenario: Removing the path and approving again starts the build

- **WHEN** a person removes `README.md` from the branch after the loop's reply, and a person
  with authority then approves the artifact
- **THEN** phase two starts

### Requirement: An item's first run is one with no artifact of the Igor's open or merged

An item's first run SHALL be a run on an item for which the Igor has no two-phase artifact that
is open or merged. An artifact closed without merging SHALL NOT count.

#### Scenario: A closed specification does not end the first run

- **WHEN** the Igor's only pull request for an item was a phase-one artifact closed without
  merging
- **THEN** a run on that item is still a first run

### Requirement: A first run starts a fresh branch where a pushed branch has no pull request

Where a run of the Igor pushed a branch for an item and no pull request was ever opened from it,
the item's next run that is a first run or a build SHALL start a fresh branch from the item's base.
The cycle report SHALL name the old branch, which the Igor SHALL NOT delete.

#### Scenario: A run killed before its pull request opened leaves its branch behind

- **WHEN** a first run pushed its branch and its process was killed before the pull request
  opened, and a later cycle takes the item
- **THEN** the killed run's record closes, since no pull request holds its commit
- **AND** the new first run works on a fresh branch from the base, the old branch is left as it
  is, and that cycle's report names the old branch, which the loop finds on the code host by the item's
  number in the branch's name
- **AND** where the new branch would have the old one's name, it is numbered as `work-triage`'s *A
  run opens its pull request on a new branch* has it

#### Scenario: A refused pull request leaves its branch behind

- **WHEN** a first run pushed its branch, the code host refused to open its pull
  request, whether as ready or as a draft, the failure's handoff deferred the item, and a later cycle takes the item once a person
  answered
- **THEN** the new first run works on a fresh branch from the base, and the old branch is left
  as it is

### Requirement: An item whose implementation merged starts again only on a new hand-over

Once an Igor's phase-two artifact for an item has merged, the Igor SHALL start no further
two-phase run on that item, though the item stays open or is opened again, until anyone
who may set the item's holder field names the Igor there after that merge; write access is not
asked. That hand-over SHALL start a new first run, and every requirement of this capability
SHALL then ignore the artifacts the Igor opened for the item before it.

#### Scenario: An item reopened after its implementation merged starts nothing

- **WHEN** an item's phase-two artifact has merged, and a person reopens the item
- **THEN** the Igor starts no phase one and no phase two on it

#### Scenario: A label from before the merge starts nothing

- **WHEN** a person added the Igor's label before the item's phase-two artifact merged, and
  the item is still open with that label
- **THEN** the Igor starts no run on the item

#### Scenario: A label added after the merge starts a new specification

- **WHEN** an item's phase-two artifact has merged, and a person then adds the Igor's label to
  the item
- **THEN** the item's next run is a first run, which asks the worker for a new OpenSpec change
- **AND** the pull request that merged earlier, or both where the specification merged apart
  from its implementation, is read as neither this run's phase-one nor its phase-two artifact

### Requirement: `igor run --claim` starts anew after a merged implementation

`igor run --claim` on an item whose phase-two artifact has merged SHALL start a new first run, as a hand-over does,
except where *`igor run --claim` refuses an item that is owed a write* applies. It is an exception to *An item whose
implementation merged starts again only on a new hand-over*. For every requirement of this capability, the run SHALL ignore the artifacts the Igor
opened for the item earlier. Once it has opened a pull request, later runs SHALL go on from that and ignore them too.

#### Scenario: A named item starts a new specification

- **WHEN** an item's phase-two artifact has merged, nobody has handed the item over since, and a person names it to
  `igor run --claim`
- **THEN** the run is a first run, which asks the worker for a new OpenSpec change
- **AND** an approval of the pull request it opens starts phase two on that pull request

#### Scenario: A named run that opens no pull request starts nothing later

- **WHEN** such a named run ends without opening a pull request, and nobody hands the item over
- **THEN** no cycle starts a run on the item

#### Scenario: A merged implementation still owed an issue is not started anew

- **WHEN** an item's phase-two artifact has merged, its run record still lists one follow-up issue to be filed, and a person
  names the item to `igor run --claim`
- **THEN** the run claims nothing and names that follow-up issue, as
  *`igor run --claim` refuses an item that is owed a write* has it

### Requirement: No triage and no old label restarts a merged implementation

An item whose phase-two artifact has merged SHALL start again only as *An item whose implementation merged starts
again only on a new hand-over* and *`igor run --claim` starts anew after a merged implementation* say. This is an exception to
`work-triage`'s *A merged pull request ends earlier deferrals* and *A bot's hand-over answers no deferral*.

#### Scenario: A bot's label from before the merge starts nothing

- **WHEN** a bot added the Igor's label before the item's phase-two artifact merged, and the item is
  still open with that label
- **THEN** the Igor starts no run on the item

### Requirement: A left claim after a merged implementation is given back

Where a process that takes over a role finds a left claim on an item whose phase-two artifact has merged, and nobody has
handed the item over since the merge, it SHALL give the claim back with a comment and make no triage call for the item. This is
an exception to #242's *A process that takes over adopts or gives back every claim of its role*, which triages such an item again.

#### Scenario: The claim of a killed named run is given back

- **WHEN** a named run on an item whose implementation merged is killed before it opens a pull request, nobody has handed
  the item over since the merge, another process takes over the role, and the killed run no longer counts as at work
- **THEN** that process gives the claim back with a comment, makes no triage call for the item and starts no run on it

### Requirement: The consistency read is spec-check's read of a change against everything else

The consistency read SHALL be the read that the spec-check skill defines: a fresh model run
reads a change against every spec, every other open change and each open pull request it is
given, and reports what conflicts. It SHALL edit nothing. Where the skill's brief has the run
fetch a pull request or an issue, the run SHALL use the files the loop gives it instead, and
SHALL report no finding about one that is not among them.

#### Scenario: The read reports and edits nothing

- **WHEN** the read's run ends
- **THEN** it has reported its findings, and the tree is as it was when the run began

### Requirement: A two-phase artifact is the Igor's own pull request on a two-phase role's item

The loop SHALL treat as an Igor's own two-phase artifact each pull request that the Igor's own
App authored on a branch whose name `surface-adapter` matches to an item, where a run record's commit has landed on
it (*A run record's commit has landed once its pull request held it*), for as long as the `workflow` in effect
for the role the Igor holds is `two-phase`. To no other pull request SHALL it apply a requirement
of this capability that speaks of a two-phase artifact.

#### Scenario: Another author's pull request is not a two-phase artifact

- **WHEN** a person opens a pull request that holds only an OpenSpec change and refers to an
  item of a two-phase role
- **THEN** the loop reads no phase from that pull request and resumes nothing on it

#### Scenario: A one-phase run's pull request stays one-phase after the role changes

- **WHEN** a one-phase run's pull request is open, its role's effective `workflow` changes to
  `two-phase`, and a person with authority approves the pull request
- **THEN** no phase two starts on it, and its item is skipped as work in flight

#### Scenario: A pull request whose run was killed after opening it is recognised by its commit

- **WHEN** a first run logged its record, pushed and opened its pull request, and its process was
  killed before any further write
- **THEN** the next cycle finds that pull request among the Igor's own for the item, since it holds the
  record's commit, and makes the writes the record lists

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

### Requirement: A resumed run commits onto the artifact's head

A revision and phase two SHALL build their commit on the head of the artifact's branch, carrying
the worker's removals as well as its edits.

#### Scenario: A resumed run carries a removal

- **WHEN** phase two's worker deletes a file that the artifact's branch holds
- **THEN** phase two's commit sits on the branch's head and removes that file

### Requirement: Each review request follows a consistency read

Before each review request, that is each time the Igor asks a person to review, the loop SHALL make sure spec-check's consistency read has covered
the change on the branch. The read SHALL be recorded by a commit of its own carrying its `Spec-check:`
trailer. The loop SHALL request no review while a read is due, as *A change its last read still covers
gets no new read* defines it.

#### Scenario: A review request waits for the read

- **WHEN** a revision has edited the change and no consistency read covers the edit
- **THEN** no review is requested until a read covers the edit and its commit is on the branch

#### Scenario: A read that finds nothing is still recorded

- **WHEN** the read covers the change on the branch and reports no finding
- **THEN** review is requested only once an empty commit carrying the read's `Spec-check:`
  trailer is on the branch

#### Scenario: Phase one and phase two each get a read

- **WHEN** phase one's worker has written a change, and later phase two's worker edits one of
  that change's requirements
- **THEN** a read is recorded on the branch before review of phase one is requested, and
  another before review of phase two is requested

### Requirement: The body names each cited issue the read was not given

The body of the change's own pull request SHALL name each issue the change cites that the
loop could not give the read's run, because the issue is in another repository or its fetch
failed.

#### Scenario: A cited issue in another repository is named

- **WHEN** the change cites an issue of another repository
- **THEN** the read's run is given no file for it, and the pull request's body names the issue

#### Scenario: A cited issue whose fetch failed is named

- **WHEN** the change cites an issue of its own repository, and the loop's fetch of that issue
  fails
- **THEN** the read's run is given no file for it, and the pull request's body names the issue

### Requirement: A catch-up that resolved a conflict asks again

Where a catch-up of an Igor's own two-phase artifact had a worker resolve a conflict, the loop SHALL
treat it as a two-phase run. It SHALL make any read that is then due, and only then push and request
review. A catch-up that needed no worker is no two-phase run.

#### Scenario: An approver is asked again after a resolved conflict

- **WHEN** an approved phase-one artifact cannot merge, and a catch-up's worker resolves the
  conflict
- **THEN** the catch-up pushes the merge and requests review from the approver, and the body says that
  the merge ended their approval
- **AND** phase two starts only on a new approval

#### Scenario: A resolved merge that makes a read due is read first

- **WHEN** a catch-up's worker resolves a conflict, and the merged tree makes a read due
- **THEN** the catch-up records that read before it pushes and asks
- **AND** where the budget still refuses the read after the hour the run waits, nothing is pushed, the approval
  still stands, and a later cycle catches the artifact up again

#### Scenario: A one-phase role's catch-up asks nobody

- **WHEN** a role is `one-phase`, and a catch-up's worker resolves a conflict on its pull request
- **THEN** the catch-up makes no read and requests no review, as for any role without `workflow`

### Requirement: A phase-one catch-up carries the resolution of each conflicting path

At phase one, a catch-up SHALL carry its worker's resolution of each path the merge left in conflict,
whatever the path, because that resolution is part of the merge. This is an exception to *Phase one
publishes a specification and nothing else*, which still drops every other change the worker made.

#### Scenario: A conflict in a file a person pushed is resolved

- **WHEN** a person changed `README.md` on a phase-one artifact's branch, the base changed the same lines,
  and a catch-up's worker resolves the conflict and also edits a file under `src/`
- **THEN** the push carries the resolved `README.md` and not the edit under `src/`

### Requirement: An upkeep run archives nothing and reports in the body

An upkeep run SHALL start no archive step, and neither its worker nor its fix round SHALL be asked
whether every requirement is met. No review or mention asked for the run, so it posts no reply. In place of
a reply, the pull request's body SHALL name each path the run dropped at phase one and, where the run was
made only for a read, SHALL say what made the read due. Where the run edited a requirement after the
archive, the body SHALL say that no consistency read covers the edit.

#### Scenario: A catch-up archives nothing

- **WHEN** a catch-up's worker resolves a conflict on an artifact past phase one whose change is open
- **THEN** no archive step follows, and the change stays open

#### Scenario: A run made only for a read archives nothing

- **WHEN** a base merge makes a read due past phase one while the change is open, and the read's fix round
  amends the change
- **THEN** that fix round is not asked whether every requirement is met, and no archive step follows

#### Scenario: A phase-one catch-up names what it dropped

- **WHEN** a phase-one catch-up's worker also changes a file under `src/` that was not in conflict
- **THEN** the push does not carry that change, and the body names the file as not carried

#### Scenario: The body says that a requirement edited by a catch-up went unread

- **WHEN** a catch-up's worker resolves a conflict in a requirement under `openspec/specs/` after the archive
- **THEN** the body says that no consistency read covers that edit

#### Scenario: With no approval to end, the body says only why the read ran

- **WHEN** a merge of the base makes a read due on an artifact that carries no current approval or change
  request, and the read is recorded
- **THEN** the loop requests review from the role's reviewers with authority, and the body
  says what made the read due

### Requirement: A catch-up whose change holds an error says so in its handoff

Where spec-check's script reports an error in a catch-up's change, *Work whose read found an error in the
change waits for a person, unreviewed* SHALL apply in place of the review request. The body then stays as
it is, so the handoff SHALL also say that the merge was pushed, and name each person whose review the merge
ended and each path the catch-up dropped.

#### Scenario: A catch-up whose change holds an error hands off

- **WHEN** a catch-up's worker resolves a conflict on an approved artifact, and spec-check's script then
  reports an error in the change
- **THEN** the merge is pushed, and nobody is asked for review
- **AND** the Igor's handoff on the item names the error, and says that the merge ended the approver's review

### Requirement: An upkeep run that lost its claim pushes nothing

Where an upkeep run loses its claim, it SHALL log no run record and push nothing: a push could end a
review, and a run without its claim may ask nobody for a new one. Its message SHALL say that nothing was
published and SHALL NOT defer the item. These are exceptions to `task-execution`'s *Work finished before
a claim is lost is offered, not discarded* and *The message a lost claim leaves on a two-phase item defers
it*.

#### Scenario: An approval outlives a catch-up's lost claim

- **WHEN** a catch-up's worker has resolved the conflict of an approved phase-one artifact, and the
  run's claim is then found lost
- **THEN** nothing is pushed, the message on the item says that nothing was published, and the approval
  still stands
- **AND** once the item is free, a later cycle catches the artifact up again, though nobody has answered that
  message

#### Scenario: A read whose run lost its claim is made again

- **WHEN** a run made only for a read finds its claim lost after the read
- **THEN** nothing is pushed, and once the item is free a later cycle runs the read again

### Requirement: The body says which reviews a run's push ended

Where a run asks a person to review again because its push ended their review, the pull request's body
SHALL say that the push ended it, and whether by the run's work, a merge or a read. Where a late finish's
link commit ended a review, the late finish SHALL NOT edit the body to say so, because a late finish adds only fixed words to a body, and none of them tells of an ended review.

#### Scenario: A review submitted during a revision is not lost

- **WHEN** a person whose review counts, and who is not one of the role's reviewers, approves or
  requests changes while a revision's read runs
- **THEN** the run requests review from that person and from the authors of the change requests it
  answers, and the body says that the run's commits landed after that person's review

#### Scenario: A review that a link commit ended leaves the body as it is

- **WHEN** a person whose review counts reviews the head a phase two pushed, before a late finish
  pushes the commit linking the follow-up issues
- **THEN** the late finish asks that person to review again
- **AND** the body says nothing of it

#### Scenario: A person whose change request a read ended is asked again

- **WHEN** a merge of the base makes a read due on an artifact that carries a change
  request no revision has answered, from a person with authority, and the read is recorded
- **THEN** the loop requests review from that person and from the role's reviewers with authority, and the
  body says that the read's commit ended that person's review

#### Scenario: An approver whose approval a read ended is asked again

- **WHEN** a person merges the base into an approved phase-one artifact's branch with no
  conflict, the merge carries an edit to a decision record that the artifact's change also
  edits, and a later cycle records the read that falls due
- **THEN** the loop requests review from the approver and from the role's reviewers, asking only those
  with authority
- **AND** the body says that the decision record's edit made a read due, and that the read's
  commit ended the earlier approval

### Requirement: A two-phase run holds back its texts until its last model step

A two-phase run SHALL keep in memory each model step's transcript and citations, its reads'
reports, the paths it left out, the questions its steps recorded, any step output excerpt and its command log. It SHALL write them to the
state branch only after its last model step and before its push, or at a lost claim, a handoff
ending it, a stop or an end without publishing, as far as a change in force that withholds texts
allows.

#### Scenario: The fix round runs before the first worker's transcript is written

- **WHEN** a first run's worker ends, its read finds an error, and its fix round starts
- **THEN** no transcript of the first worker, no path the run left out, and no report of the
  read has been written to the state branch

#### Scenario: A run makes its held writes before its push

- **WHEN** a revision's last model step ends
- **THEN** the run writes its worker's transcript and its read's report to the state branch
  before its push, and names in its reply each path it left out

### Requirement: A step cut off from outside leaves nothing it wrote

Where a cause of *The cause table decides how a run goes on* ends a step under way, the run SHALL
keep and publish nothing that step wrote, its command-log entries included, whatever a change in
force has the Igor log, as #188's *The action log covers every model step of the run* has it log each tool
call. A step ended by the
Igor's own silence or length limit is not cut off from outside.

#### Scenario: A read a seat's limit cuts off leaves nothing

- **WHEN** a seat's limit cuts a first run's read off before the read has written its whole
  report
- **THEN** nothing the read wrote is kept, and the run waits for a seat to make the read again

### Requirement: A cycle that cannot read the run records acts on no two-phase item

Each cycle SHALL read the execution log's run records and the role's *at-work file* before it acts on a two-phase item, since
the records, read with the commits each pull request has held, give each artifact's phase, and the file says on which items a run is at work. Where
either read fails, the cycle SHALL start no run, read or late finish on any
two-phase item, and post nothing on one.

#### Scenario: An unreadable log stops two-phase work for the cycle

- **WHEN** a cycle's read of the execution log fails
- **THEN** the cycle starts no run, read or late finish on a two-phase item, and
  posts nothing on one
- **AND** a later cycle that reads the log acts as the records say

#### Scenario: An unreadable at-work file stops two-phase work too

- **WHEN** a cycle reads the execution log, but its read of the at-work file fails
- **THEN** the cycle starts no run, read or late finish on a two-phase item, and
  posts nothing on one, a merged-spec notice included

### Requirement: A two-phase run records each model step's cost as the step ends

Each model step of a two-phase run SHALL be recorded as it ends, in an execution-log row of its
own kind carrying the role, the step's seat, end time and cost, which `seat-budget`
charges to that seat, in the seat's usage window that was open when the step ended. Code counting runs or conditions SHALL skip
these rows, and every reader of spend SHALL count them, whatever `stuck-conditions` says of rows
that are not runs. The run's outcome, with no cost, SHALL be written as the run ends.

#### Scenario: A read on another seat is charged to that seat

- **WHEN** a first run's worker runs on one seat, and its read on another
- **THEN** each step's row names its own seat and time, and each seat's spend counts only its
  own step's cost

#### Scenario: A killed run's finished steps still count

- **WHEN** the process is killed during a run's fix round, after its worker and read ended
- **THEN** the rows of the worker and the read are already written, and the gate counts their
  cost

### Requirement: A run enters itself before it claims its item

Before a run of a two-phase role claims its item, for a catch-up too, it SHALL write a *work entry* for the item in the role's
*at-work file*, which is on the state branch. Where the run cannot write it, it SHALL NOT start: an `igor run` says so, and in a cycle the item, or the mention that asked for the run, waits for a later cycle.

#### Scenario: A run whose first entry cannot be written claims nothing

- **WHEN** a cycle is about to start a first run, and the write of its work entry fails on its last try
- **THEN** no label is set and no claim message is posted, and the source's watermark stays below the item

#### Scenario: A catch-up enters itself first

- **WHEN** a cycle is about to bring a two-phase pull request up to date with its base
- **THEN** it writes a work entry for the item before it claims it

#### Scenario: A run on an old one-phase pull request enters itself too

- **WHEN** a role's `workflow` changed to `two-phase` while a one-phase pull request was open, and a mention there gets a run
- **THEN** that run writes a work entry before it claims the item, though it logs no run record

### Requirement: A work entry says whose it is and what the run does

A work entry SHALL carry a random id of the run, whether `igor serve` or `igor run` started it, when the run began, when the entry was written, and
what the run starts next.

#### Scenario: An entry names a waiting run

- **WHEN** a serving process's run began at 09:00, and starts to wait for a seat at 11:00
- **THEN** its entry carries the run's id, `igor serve`, both times, and that the run waits for a seat

### Requirement: Two runs cannot both enter an item

An item SHALL have one work entry at most. A run SHALL write its first only where the at-work file, as it last read it, shows no run at work on the item, and the write SHALL
name the version it read (#242's *A state write names the version its content came from*). Where that write is refused, or meets no answer, the run SHALL read the file again
and decide again: it goes on where the entry is its own, writes again where still no run is at work, and otherwise does not start.

#### Scenario: Two processes that both saw no run at work

- **WHEN** a serving process and `igor run --claim` both read that no run is at work on an item, and the serving process's entry lands first
- **THEN** the state branch refuses the other's write, and that run reads the file again, finds the serving process's run at work and
  claims nothing

#### Scenario: A first entry whose answer was lost is recognized

- **WHEN** a run's first work entry lands, and the answer to the write is lost
- **THEN** the run reads the file again, finds its own id there, and goes on to claim the item

### Requirement: A run renews its entry as each step starts

As each model step, each wait for a seat and each round of the repository's checks starts, and just before it logs its run record, or its push where it logs no record, a run SHALL
write its work entry anew, with the time and what it starts. Where that write fails, or the entry is no longer the run's own, that step,
wait or round SHALL NOT start, nothing is pushed, and the run ends without publishing.

#### Scenario: A step whose entry cannot be written does not start

- **WHEN** a phase two's worker has finished, and the write of the entry for its read fails on its last try
- **THEN** no read starts, nothing is pushed, and the run ends without publishing

#### Scenario: A wait for a seat renews the entry

- **WHEN** a run's worker ran for five hours, and the run then starts to wait for a seat for its read
- **THEN** the run writes its entry anew before the wait, so the entry's age counts from the start of the wait

### Requirement: A run that another has replaced leaves the claim alone

Where a run at work finds that another run's work entry has taken the place of its own, it SHALL push nothing, leave the claim as it is, label included, and post nothing,
a lost claim's message included. This is an exception to *A run that ends without publishing is started over*, because the claim now belongs to the
run that replaced it.

#### Scenario: A run whose host slept publishes nothing over its successor

- **WHEN** the host of an `igor run` slept until the run's entry was too old, another run entered the item, and the host wakes
- **THEN** the run that slept finds the other's entry before its next step or its push, pushes nothing, and leaves the label on the item

### Requirement: A run is at work until its entry goes or grows too old

A run SHALL count as at work on an item, whoever set the label there, from its first work entry until its entry is gone or is older than the threshold
of `task-execution`'s *The abandoned-tree threshold derives from the worker's longest possible life*. That threshold is
longer than any step, wait or round of checks may last. As its last act, after it has released its claim and recorded its outcome, a run SHALL remove its entry.

#### Scenario: A long run stays at work through all its steps

- **WHEN** a run's worker and its read together have lasted longer than that threshold, and its fix round has just started
- **THEN** the run counts as at work, and `igor run --claim` on the item is refused

#### Scenario: A run on an item a person labelled counts too

- **WHEN** a person handed an item over by its label, and a serving process's run is at work on it
- **THEN** `igor run --claim` on the item claims nothing and says that a run is at work there

#### Scenario: A crashed named run frees its item in time

- **WHEN** a run of `igor run` is killed during its worker, and the threshold has passed since its entry
- **THEN** no run counts as at work on the item, and the next run may enter it

#### Scenario: A finished run lets go of the claim before its entry

- **WHEN** a revision has pushed and made its writes
- **THEN** it releases its claim, writes its outcome row, and removes its entry last, so no other run enters while the label is still its own

### Requirement: What asks whether a run is at work asks the at-work file

For an item of a two-phase role, every rule, of any capability, that asks whether a run of the role is at work SHALL go by the item's work
entry, whichever process the run is in. This is an exception to #242's *An item a worker holds is passed over, and a stop on it reaches that
worker*, #140's *An answer-only run is told whether work on its item is under way* and #141's *A crashed run does not silence the question*.

#### Scenario: No notice beside a named run

- **WHEN** a run of `igor run --claim` is at work on the item of a specification merged unapproved, and a person, not the Igor, set the item's label
- **THEN** no cycle posts the merged-spec notice on the item

#### Scenario: A cycle passes over an item a named run works

- **WHEN** a cycle's discovery returns an item on which an `igor run` is at work
- **THEN** the cycle makes no triage call for the item and does not claim it

#### Scenario: A mention beside a named run gets only an answer

- **WHEN** an `igor run` is at work on an item, and a mention on it asks for a change
- **THEN** the mention gets the answer that #257 gives while one of the process's own workers has the item, and starts no work
- **AND** the worker that answers is told that a run is at work there, and when it began

#### Scenario: A stop beside a named run is answered by that run

- **WHEN** an `igor run` is at work on an item, and a person says stop there
- **THEN** that run ends at its next check for a stop and posts the stop receipt, and no cycle posts a second one or takes the label off

#### Scenario: A stop after a named run crashed waits for its entry

- **WHEN** an `igor run` crashed an hour ago on an item that a person had handed over by its label, and someone says stop there
- **THEN** no cycle starts work on the item, and the first cycle after the entry is too old takes that label off and posts the stop receipt

### Requirement: A process that takes over clears its predecessor's entries

After it takes over its role (#242), a process SHALL remove from the at-work file each entry of a run that `igor serve` started, since no two
processes serve a role at once. It SHALL leave each entry of `igor run`.

#### Scenario: A takeover works a crashed run's item at once

- **WHEN** a serving process is killed during a run, and another process takes over the role
- **THEN** it removes that run's entry, writes one of its own and works the item again, with no wait for the entry to grow too old

### Requirement: A left claim is taken up only under a work entry

A process that takes over SHALL adopt a left claim, or give one back, only under a work entry of its own, so it leaves a claim standing while
another run is at work on the item. This is an exception to #242's *A process that takes over adopts or gives back every claim of its role*,
which has the process check every such claim before it makes a new one.

#### Scenario: A takeover leaves a named run's claim alone

- **WHEN** a process takes over a role while an `igor run` is at work on an item that carries the Igor's own label
- **THEN** it neither adopts that claim nor gives it back until that run no longer counts as at work

### Requirement: A run's outcome row names its first step's seat, and a condition row its own step's

A two-phase run's outcome row SHALL name the seat of the run's first worker step, or, for a run
with no worker, of its first model step. A condition row the run writes about a seat SHALL name
the seat that the step which met the condition ran on, and SHALL count as an occurrence of the
seat's stuck-condition key. The outcome row SHALL NOT carry that occurrence, and each step's cost
row SHALL name its own seat.

#### Scenario: A read on another seat leaves the outcome on the worker's seat

- **WHEN** a first run's worker runs on one seat and its read on another, and the run publishes
- **THEN** the run's outcome row names the worker's seat, and the read's cost row names its own

#### Scenario: A read's credential failure is recorded on the read's seat

- **WHEN** a first run's worker runs on seat A, and its read fails on seat B because B's
  credential is refused
- **THEN** the row recording that occurrence names seat B, as `stuck-conditions` has a failure
  recorded for the seat it ran on

### Requirement: A two-phase run that is a probe names its probe row

Where a two-phase run is a stuck condition's probe, a resume included, the Igor SHALL first write
a probe row for its item, as #228 has it for any probe. Each condition row the run writes, and
its outcome row, SHALL name every probe row so written (one for each condition probed). No other
row the run writes SHALL name one, because #228 would take that row as the probe's result. This
is an exception to #228's *Every row of a probe item's run names its probe rows*.

#### Scenario: A probe whose read meets the condition has met it

- **WHEN** the probe for a condition on seat B runs its worker on B, and its read is refused
  B's credential
- **THEN** the run's condition row carries B's key, is the probe's result (what #228
  calls the probe row's run row), and meets the condition, which stays open
- **AND** neither the worker's cost row nor any other row the run wrote before its condition
  row counts as the probe's result

#### Scenario: A resume that meets its condition twice counts once

- **WHEN** a resume is the probe of a condition, and two of its steps each write a condition row
  that carries the condition's key
- **THEN** both rows name the probe row, the first of them ends the probe, and the condition recurs
  once

### Requirement: An answering run's step rows count as its spend

Where #257 counts a run as answering a mention, each of its step rows SHALL carry the answering
mark and the requester, and spend
counted for that run SHALL include them as well as its outcome row. An answer-only run is not
affected: its spend is still counted from its run row alone, as #140's *An answer-only run's run
row says how it ended* has it.

#### Scenario: A mention's run counts its read toward the requester's bound

- **WHEN** a run answering a mention on the Igor's own open artifact runs its worker and then its
  read
- **THEN** both step rows carry the answering mark and the requester, and the requester's spend
  counts both

### Requirement: The held store lives only in the run's process

A run's held store SHALL be the memory of the process running it, and the store SHALL write
nothing to a file, so that under `igor serve`, where each worker runs as a user of its own, no worker can
read it. Under `igor run` a worker runs as the Igor's own user and, where #175 does not make
the process non-dumpable, may read that memory, a known limit of `igor run`. The store SHALL end with the run, and
with the process where the process dies first.

#### Scenario: A worker cannot read another run's held transcript

- **WHEN** under `igor serve` a worker runs while another run of the same process holds a
  transcript
- **THEN** the worker cannot read that transcript, as the store writes no file and the worker
  runs as another user

#### Scenario: A killed process leaves nothing held

- **WHEN** the process is killed during a run's fix round
- **THEN** nothing the run held reaches the state branch or the code host, and the item's
  start-over begins with a new worker

### Requirement: A two-phase run ends in the process that started it

Every step of a two-phase run, from its worker to its review request or reply, SHALL run in the
process that claimed the item, and no later cycle SHALL resume it or take up its steps. Where a
step before the push cannot be taken in that process, the run SHALL end without publishing (*A
run that ends without publishing is started over*); one after the push ends the run there,
leaving its other writes to a late finish. A resume for a read and a late finish go on
with no earlier run.

#### Scenario: A killed process leaves no run for a later cycle

- **WHEN** the process is killed while a revision's read runs
- **THEN** no later cycle takes up that read, and the change request starts a new revision
  once the claim is free

#### Scenario: A phase two killed after its push is not run again

- **WHEN** phase two's run pushed, and its process was killed before it rewrote the title and
  body
- **THEN** no later cycle takes up that run's steps or starts phase two again, and a late finish
  makes, from the run's record, the writes the run left

### Requirement: The cause table decides how a run goes on

Where a cause below refuses or ends a model step between the worker's commit and the push, its
row SHALL decide how the run goes on; the topmost row that holds wins.

|Cause|Wait|Post|End|
|-|-|-|-|
|process dies|no|nothing|unpublished|
|claim lost|no|message|lost-claim rules|
|person's stop|no|receipt|stopped|
|condition's stop|no|handoff|unpublished|
|seat file removed|1 hour|handoff at end|unpublished|
|needs a person|no|handoff|unpublished|
|clears by itself|1 hour|nothing|unpublished|

#### Scenario: A process that dies leaves the item to a new run

- **WHEN** the process of a revision is killed while its read runs
- **THEN** nothing is posted and nothing of the revision is published, and once the claim is free
  the change request starts a new revision

#### Scenario: A claim lost during the step takes the lost-claim path

- **WHEN** a step that another change adds is checking the text of a run's description, and the
  run's claim is found lost
- **THEN** the run goes on as its rule for a lost claim has it, with that rule's message,
  and the handoff and the deferral of *A run whose text its step refuses has failed
  before it published* do not happen

#### Scenario: A stop during the read pushes nothing and asks nobody

- **WHEN** a stop is said on the item while the read's run is going
- **THEN** the read's run is ended, nothing of the run is pushed, and no review is requested

#### Scenario: A condition that stops the role ends a run between its steps

- **WHEN** a stuck condition stops the role, one that clears when a trial run (its probe) succeeds,
  while another run of the role waits for a seat for its read
- **THEN** the run stops waiting once its Igor reads the stop, posts the handoff #228 requires, and
  ends without publishing

#### Scenario: A read with every seat under a condition ends as the role's stop ends it

- **WHEN** a run's worker has committed, and the gate refuses the read because every seat the role
  draws on is passed over for an open condition that clears by a probe
- **THEN** those conditions stop the role, so the run ends without publishing, with no wait, and
  posts the one handoff of a condition's stop

#### Scenario: A read whose seat file is removed runs on another seat

- **WHEN** a revision's read is ended because its seat's file was removed
- **THEN** any changes the read itself made are discarded, the worker's commit is kept, and no
  handoff is posted while the run waits
- **AND** within the hour's wait the run reads again on another seat the role draws on, or, where
  it gets none, ends without publishing, posts its handoff, releases its claim and defers nothing

#### Scenario: A read whose run fails on its seat ends as a worker's run would

- **WHEN** the gate admits a read on a seat, and the read's run is refused for that seat's
  credential
- **THEN** the Igor does what `stuck-conditions` requires for a worker's run refused that
  way, and the run ends without publishing

#### Scenario: An archive step that needs a person ends the run at once

- **WHEN** phase two's read is recorded, and the archive step is refused its seat's credential
- **THEN** the run ends without publishing, with no wait, and the Igor posts the handoff
  `stuck-conditions` requires for a worker's run refused that way, where it requires one

#### Scenario: A refused read posts nothing

- **WHEN** a revision's worker has committed, and the budget gate refuses the read's run
- **THEN** no review is requested, and nothing is posted on the pull request or on the item
- **AND** the item is not deferred

### Requirement: The cause of a step's end names what its run posts

For the cause table's words (*The cause table decides how a run goes on*), the run SHALL post:

- *message*: the lost-claim rules' own;
- *receipt*: `work-claiming`'s, for a stop;
- *handoff*, only as the run ends, deferring nothing: #228's for a condition's stop; the run's own for a
  removed seat file, saying how the item is taken up again; and for a
  cause that needs a
  person, the one `seat-budget` or `stuck-conditions` requires for a worker so refused or failed,
  if any.

#### Scenario: A read that waits while its role is stopped gets no handoff of its own

- **WHEN** a merge of the base made a read due on an artifact, and open stuck conditions on the
  role's seats then stop the role from taking items
- **THEN** no cycle tries that read except as a probe, as `stuck-conditions`' *While a
  condition stops the role, a resume is tried only as its probe* has it
- **AND** on a cycle where that read is not the probe, the loop does not put it to the budget
  gate, so there is no refusal and nothing is posted on its item

### Requirement: A cause clears by itself while one seat needs no person

A step's cause SHALL count as *clears by itself* where a bound on answering mentions refused it, a seat's limit
cut it off, or at least one seat the role draws on is held back only by what ends without a
person: a window, a reserve, the role's `budget_share`, a reading the Igor has yet to take, or
another worker's run. It SHALL count as *needs a person* where every
seat needs one, or where the step fails on
its seat, as on a refused credential.

#### Scenario: Seats that are only spent keep the wait silent

- **WHEN** the gate refuses a read, and every seat the role draws on is spent until its usage
  window resets
- **THEN** no handoff is posted, because the reset ends the wait without a person

#### Scenario: One spent seat among seats passed over keeps the wait silent

- **WHEN** the gate refuses a read, one seat the role draws on lacks only headroom, and every
  other is passed over for an open stuck condition
- **THEN** no handoff is posted, and the run waits for the gate to admit the read on the seat
  that lacked only headroom

#### Scenario: A seat whose usage the Igor has yet to read keeps the wait silent

- **WHEN** the gate refuses a read because the one seat the role draws on has no
  unexpired reading of its usage, so that #143 passes it over until the Igor has read
  that usage again
- **THEN** no handoff is posted, because the Igor's own next reading ends the wait

### Requirement: A run waits for a seat in its process for up to an hour

Where *The cause table decides how a run goes on* gives a run an hour, the run SHALL keep its
claim and tree and retry the gate for up to an hour from the run's first refusal. It SHALL end
without publishing after that hour, or at once where, going by their stated resets
and reserve lines, none of the role's seats can come back within that hour without a person. That a
probe of #143's might show room sooner SHALL NOT count.

#### Scenario: A seat that resets within the hour runs the read

- **WHEN** the gate refuses a first run's read because the role's one seat is at 100% of its
  session window, which resets 40 minutes later
- **THEN** the run waits holding its claim, runs the read once the gate admits it, and
  publishes

#### Scenario: A reset further off ends the run at once

- **WHEN** the gate refuses the read because the role's one seat is at 100% of its weekly
  window, which resets in three days
- **THEN** the run ends without publishing, with no wait

#### Scenario: A waiting run reserves no seat

- **WHEN** a run waits after the gate refused its read
- **THEN** no particular seat is held for it, and each time it asks the gate again the gate chooses a seat
  under the same admission rules as for that call's first ask

#### Scenario: A run whose seat another worker took waits like any refused run

- **WHEN** a run's fix round is refused because another of the role's workers started on the
  seat the run's read used
- **THEN** the refusal is one that clears without a person, and the run asks the gate again
  within the same hour

#### Scenario: An archive step the budget refuses waits

- **WHEN** phase two's read is recorded, and the budget gate refuses the archive step for a seat
  at 100% of a window that resets within the hour
- **THEN** the run waits holding its claim, and runs the archive step once the gate admits it

#### Scenario: A removed seat file with no other seat ends the run at once

- **WHEN** phase two's archive step is ended because the file of the role's only seat was removed
- **THEN** the run ends without publishing, with no wait, and posts its handoff

#### Scenario: A second refusal does not start a new hour

- **WHEN** a run waited 40 minutes for a seat for its read, and the gate later refuses its archive
  step for a window that resets in 30 minutes
- **THEN** the run ends without publishing at once, since only 20 minutes of its hour are left

### Requirement: A stop publishes nothing, a lost claim offers earlier commits

Where a step ends for a person's stop, the run SHALL push nothing and write to the state branch
the texts it still holds in memory (its held store). Where it ends for a lost claim, the run SHALL go on as the lost-claim rules of this
capability and `task-execution` have it, with the commits made before that step.

#### Scenario: A claim lost during the fix round keeps the worker's commit

- **WHEN** a first run's claim is found lost while its fix round runs
- **THEN** the fix round's edits are discarded, and the run offers the worker's commit as a draft

### Requirement: A fix round refused or cut off discards its read

Where the gate refuses a fix round, or a cause of *The cause table decides how a run goes on* cuts
it off, the run SHALL discard the fix round's edits and the read it answers. If the run gets a seat within its wait, it SHALL make that read
again, and that read MAY have a fix round of its own.

#### Scenario: A fix round cut off leaves no half-made edit

- **WHEN** the read has reported findings, and a seat's limit cuts the fix round off after it
  edited one file
- **THEN** that edit and the read are discarded, and the run's tree holds only what the worker committed

### Requirement: The read of the log before the push can end the run

After it logs its run record and just before its push, a two-phase run SHALL read the log as #228's
*A run rechecks the stop just before each write that publishes its work* has it. Where the read shows
a stop or fails, the run SHALL push nothing and end as a condition's stop ends it in *The cause table
decides how a run goes on*. A run that lost its claim
SHALL instead post its message, saying that nothing was published.

#### Scenario: A log that cannot be read stops the push

- **WHEN** a revision has logged its run record, and the read of the log just before its push fails
- **THEN** the run pushes nothing, releases its claim, and posts #228's handoff, which says that it
  could not read the log
- **AND** a later cycle that reads the log closes the record, and the change request starts a new
  revision

#### Scenario: A lost claim's work is not pushed while the role is stopped

- **WHEN** a first run lost its claim, and the read of the log just before its push shows a condition
  stopping its role
- **THEN** no branch is pushed and no draft opens, and the run's message on the item says that nothing
  was published

### Requirement: After the push, a condition's stop waits for a late finish

Where #228's stop reaches a two-phase run after its push, or the run cannot read the log when #228 has
it do so before a later write, the run SHALL post #228's handoff and make no other write. A late finish SHALL make the writes its run record still lists once the condition
has cleared and the log can be read, and none before.

#### Scenario: A role stopped after a phase two's push gets its title later

- **WHEN** a condition that clears by a probe stops the role after a phase two pushed and before it
  rewrote the title and body
- **THEN** the run posts a handoff and ends, and the first cycle after the condition clears
  makes the writes of the title and body

### Requirement: A waiting run ends when its process is asked to stop

Where a process is asked to stop while a two-phase run of it waits for a seat, the run SHALL end
without publishing at once, an exception to #242's *The cycle repeats without supervision*,
under which a stopping process completes or hands off each item it holds.

#### Scenario: A shutdown does not wait out the hour

- **WHEN** a run waits for a seat for its read, and its process is asked to stop
- **THEN** the run ends without publishing, posting only the handoff the cause of its wait
  requires, and the process exits without waiting for a seat

### Requirement: A waiting run takes a seat ahead of new claims

While a two-phase run waits for a seat for a read, a fix round or another step, its role's
process SHALL start no other item's run, new, resumed or adopted, on a seat that would admit the
waiting step. A new or resumed item held back so SHALL stay unclaimed; an adopted one stays claimed, as
#242 has it. #242's `work-discovery` SHALL count a held-back new item as not taken for want of a
free seat, keeping the watermark below it.

#### Scenario: A freed seat goes to the waiting read

- **WHEN** a run's read waits for a seat, and another worker of the role ends and frees a seat
  that would admit the read
- **THEN** the read runs on that seat, and no new item's worker starts on it first

#### Scenario: The watermark does not pass a new item held back

- **WHEN** a waiting read holds back a new item, and the cycle ends with that item not started
- **THEN** the item is unclaimed, and a later cycle considers it again

### Requirement: What counts as a two-phase run

A *two-phase run* is a run of a two-phase role that is a first run, a build, a revision or a phase
two, a mention's run that does work on a two-phase artifact, a run made only for a read, or a catch-up that *A
catch-up that resolved a conflict asks again* names. The last two are *upkeep runs*. A run on a pull request that is no two-phase artifact SHALL be no
two-phase run and SHALL log no run record, whatever its role's `workflow` is.

#### Scenario: A mention on an old one-phase pull request logs no record

- **WHEN** a role's `workflow` changes to `two-phase` while a one-phase run's pull request is open, and a
  mention there gets a run
- **THEN** that run logs no run record, and the pull request stays a one-phase one

### Requirement: A model step is any model run the loop makes for a run

Wherever this capability says a run's *model step*, it SHALL mean a model step, as #174 defines
the term, that the loop makes for the run: the worker, the consistency read, the fix round, the
archive step, and each model step another change in force adds before a push.

#### Scenario: A fix round is one of the run's model steps

- **WHEN** a run's fix round is ended because its seat's file was removed
- **THEN** the run goes on as the cause table's row for a removed seat file has it

### Requirement: The rules name each end without publishing

A two-phase run *ends without publishing* only where a requirement of this capability says so in
those words, or where *The cause table decides how a run goes on* gives its end as *unpublished*. Any other
run that publishes nothing, such as one with nothing to publish or one stopped under *Phase one keeps
worker-user's stops on a path it drops*, SHALL end as its own rule says, with the handoff that
rule requires.

#### Scenario: A run that a path stops still hands off

- **WHEN** a phase-one run holds its claim, and its worker leaves a path that execution cannot read
- **THEN** nothing is published, and the item is handed off as #120 requires, since no rule calls that an
  end without publishing

### Requirement: A run that ends without publishing is started over

A two-phase run that ends without publishing SHALL push nothing, release its claim, and post and
defer nothing but a lost claim's message and what *The cause table decides how a run goes on* or
*Repeated unfinished ends hand the item off* gives. Any Igor serving the role MAY then take the item for a new run, on a fresh branch where no
pull request is open. A process that dies holding the claim leaves it to #242's *A process that
takes over adopts or gives back every claim of its role*.

#### Scenario: A first run whose read waited past the hour is started over

- **WHEN** a first run's read is refused for the whole hour the run waits
- **THEN** the run pushes nothing and releases its claim with no message, and a later cycle of
  any process serving the role takes the item for a new first run

#### Scenario: A revision whose process died is started over

- **WHEN** a revision's process was killed after its read was recorded and before its push
- **THEN** nothing of the revision is on the pull request, and once the claim is free the
  change request starts a new revision on the artifact's head, with its own read

### Requirement: A replaced or cut-off process keeps its runs' claims

Where a run ends because its process stops its workers under #242's *A replaced or cut-off process
keeps its workers' claims*, the run SHALL push nothing, leave its claim, label included, and its work entry in place, and post nothing, though *A
run that ends without publishing is started over* has other runs release theirs.

#### Scenario: A run waiting for a seat in a replaced process keeps its claim

- **WHEN** a run waits for a seat for its read, and its process stops its workers because another
  process wrote the serving record
- **THEN** the run pushes nothing, its item keeps the role's label and its work entry, and nothing is posted on it

### Requirement: An item whose first run ended without publishing holds its watermark back

Where a first run ends without publishing and hands nothing off, the role's process SHALL keep the watermark of
the item's source from passing the item until a later cycle takes it up as a candidate, as
`work-discovery` has for an item a cycle chose and did not take, whether or not
`work-discovery` lists such an end among its causes. A waiting item holds no watermark back even then, as
`work-triage`'s *A waiting item holds no watermark back* has it.

#### Scenario: An item whose read waited past the hour is offered again

- **WHEN** a first run ends without publishing, and the source's watermark would pass its item
  at the cycle's end
- **THEN** the watermark stays below the item, and the next cycle finds it again

### Requirement: A two-phase run keeps its tree from the sweep

Before each model step after its worker, and at least every 30 minutes while it waits, a
two-phase run SHALL renew its tree's modification time. The sweep of `task-execution`'s *The
abandoned-tree threshold derives from the worker's longest possible life*, whose threshold allows
a tree one worker's longest life, as a result deletes no tree a run in a live process still holds,
whatever that requirement says of the longest a tree is in use.

#### Scenario: A long run's tree outlives the threshold

- **WHEN** a phase-two run's worker ran for five hours, and its read, fix round and archive
  step for three more
- **THEN** a sweep by another process of the role leaves the run's tree in place

### Requirement: An unanswered state-branch write is made again

#242's *A state write refused because the branch moved is retried* allows five tries. Where a write that a run or a
later cycle makes to the state branch under this capability meets no answer, a timeout, a server error or a
rate limit, it SHALL be made again too, and count toward those five. This is an exception to #242's
requirement, by which a write that fails for any reason but a moved branch or file fails at once.

#### Scenario: A write met by a server error is made again

- **WHEN** the write of a run's run record gets a server error from the code host
- **THEN** the run reads the branch again, and makes the write again where the branch does
  not already hold it

#### Scenario: Refused and unanswered tries count together

- **WHEN** the write of a run's run record is refused twice because the state branch moved, and then gets a
  server error three times
- **THEN** the write has failed, and no sixth try is made

#### Scenario: A write refused for a missing permission is not made again

- **WHEN** the write of a run's run record is refused because the Igor's App may not write to the branch
- **THEN** the write has failed, and no further try is made

### Requirement: A write is not made twice, and a long rate limit ends its tries

Before a write is made again under *An unanswered state-branch write is made again*, the branch SHALL be read, and the write SHALL
count as landed where the branch already holds what it would store. Where a rate limit
names a wait of over a minute, no further try SHALL be made, and the write has failed as
after its last try.

#### Scenario: An unanswered write that landed is not written a second time

- **WHEN** the code host gives no answer to the write of a run's run record, and the
  branch, read again, holds that record
- **THEN** the run makes no second write and goes on to its push

#### Scenario: A rate limit of ten minutes ends the tries

- **WHEN** the write of a run's run record meets a rate limit that names a wait of
  ten minutes
- **THEN** no further try is made, the write has failed, and the run pushes nothing

### Requirement: The steps that follow a mention's run are answering too

Where #257 counts a mention's run as answering, every model call the loop makes for that run,
from its consistency read until the run ends, SHALL count as
answering that mention for
`directed-interaction`'s two bounds on what answering mentions may spend,
`conversation_share` and `requester_share`.

#### Scenario: A read after a mention's run is refused once the requester's bound is spent

- **WHEN** a mention's run committed its edit, and answering for that requester has spent what
  `requester_share` allows before the read's run starts
- **THEN** the read waits in the run's process without a reply, as a read refused for a seat
  does, since the bound is a cause that ends without a person; where the bound is still
  spent after the hour the run ends without publishing

#### Scenario: A pickup's read is not bounded by the shares

- **WHEN** a mention asks the Igor to work an open issue that has no work in flight (a pickup, which #257 does not count as
  answering), and answering for that requester has spent what `requester_share` allows
- **THEN** the read after that run's worker is put to the budget gate as any run's read, and
  neither share refuses it

### Requirement: A read that a mention's bounds admit is admitted with its fix round

`conversation_share` and `requester_share` SHALL NOT refuse the fix round of a read they
admitted for a mention's run, the read that follows that fix round, the archive step, the read
after the archive, or a model call of a step
that a change in force puts before the push, whatever
`directed-interaction` says of the most that answering may spend. Their spend SHALL still count
against both shares.

#### Scenario: A fix round follows its read though the requester's bound is then spent

- **WHEN** `requester_share` admits the read of a mention's run, the read reports findings,
  and that read's spend uses up what the bound allows
- **THEN** the fix round and the read after it run all the same, and their spend counts
  against the bound
- **AND** the read is kept, and the run goes on to its archive step, where it has one, and to
  its push

#### Scenario: A step before the read's commit is not refused by the requester's bound

- **WHEN** a change in force puts a step before the push of a read's commit, `requester_share`
  admitted the read of a mention's run, and the read's spend used up what the bound allows
- **THEN** the step's call runs all the same, and the run pushes the read's commit

### Requirement: Text that must pass a step is passed before the push and stored

Where a change in force gives a role's publishing a step that can refuse text before it is
published, a run SHALL pass its description and reply through that step before its push, and
SHALL keep the passed texts in its held store with its transcript, under every rule for a
transcript, and publish them, not the transcript's words.

#### Scenario: The run publishes the passed texts

- **WHEN** the role's publishing has such a step, and the step passed a run's description and
  reply
- **THEN** the run publishes those texts as the body's description and the reply

#### Scenario: A role with no such step publishes the transcript's words

- **WHEN** the role's publishing has no step that a worker's words must pass
- **THEN** the run takes the description and the reply from the transcript

### Requirement: A run whose text its step refuses has failed before it published

Where such a step refuses a run's description or its reply and allows no further try, or cannot
be run, the run SHALL push nothing and write its outcome and its transcript as any failed run
does. Where that run's handoff was posted on the item, the Igor SHALL defer the item until the
handoff is answered, by what `work-triage` counts as an answer, whatever `work-triage` says of a failure caused by the Igor's own setup. The rules for a
run that *ends without publishing* do not apply.

#### Scenario: A step that cannot be run stops the push

- **WHEN** a revision's worker has finished, and the role's step cannot be run
- **THEN** the run pushes nothing, the item gets the handoff of a run that fails before it
  publishes, and the item is deferred until that handoff is answered

#### Scenario: A reply the step refuses stops the push

- **WHEN** a revision's worker has finished, and the role's step refuses the reply with no
  further try allowed
- **THEN** the run pushes nothing, its transcript is written as the run ends, the item gets
  the handoff of a run that fails before it publishes, and the item is deferred until
  that handoff is answered

### Requirement: A refused text of a worker's second work leaves the first work to be published

Where a change in force has one run start its worker again after the worker's first work is
committed, the run SHALL put the first work's texts through the step before the worker
starts again, and SHALL NOT start it again where the step refuses one. Where the step then
refuses a text of the later work, or cannot be run for it, the run SHALL push the first
work with its passed texts and nothing of the later work, whatever *A run whose text
its step refuses has failed before it published* says.

#### Scenario: A refused reply of the second work leaves the first work published

- **WHEN** a run's worker ran twice, the step passed the first work's description and reply,
  and it refuses the second work's reply with no further try allowed
- **THEN** the run pushes the first work's commit alone, with its passed texts

#### Scenario: A refused text of the first work stops the second start

- **WHEN** the step refuses the first work's description with no further try allowed
- **THEN** the worker is not started again, and the run has failed before it published

### Requirement: A step the gate still refuses costs the run and not the item

Where a cause of *The cause table decides how a run goes on* refuses or ends a call of a step that
passes the run's texts, the step SHALL count neither as refusing a text nor as one that cannot be
run. Where an earlier work of the run passed its step, and
the table's cause is *seat file removed*, *needs a person* or *clears by itself*, the run SHALL
push that earlier work alone and post no handoff, an exception to the table.

#### Scenario: A seat at its limit during the step defers nothing

- **WHEN** a worker's run has ended, and the gate refuses the step's call for the hour the run
  waits because the seat is at 100% of a window
- **THEN** the run pushes nothing, nothing is deferred, and a cycle after the window resets takes
  the item

#### Scenario: A gate refusal during the second work's step leaves the first work published

- **WHEN** a run's worker ran twice, the step passed the first work's texts, and the gate
  refuses a call of the step for the second work, for the hour the run waits, because the seat
  is at 100% of a window
- **THEN** the run pushes the first work's commit with its passed texts and nothing of
  the second work, and posts no handoff on the item

### Requirement: The worker's work is pushed after its read

The loop SHALL commit the worker's work in the run's tree and SHALL push it only once the run's
last read that is due is recorded, with the read's commit and any archive commit, in one push.

#### Scenario: The pull request opens only once its read is recorded

- **WHEN** phase one's worker has finished and no read has run
- **THEN** the loop has pushed nothing, and pushes the branch and opens the pull request only
  once the read is recorded

### Requirement: A run's pull request opens after its push

A run that opens a pull request SHALL open it right after its push, before any write its run
record lists. It SHALL open it as a draft where the role's `allow` lacks `pr` or another
rule in force makes it a draft, as a lost claim does, and otherwise ready for review. It SHALL then request review as *Whom a run asks to review* and *The review request is a record's last
write* have it.

#### Scenario: A recorded read opens the pull request ready

- **WHEN** a first run's read is recorded, and the role's `allow` lists `pr`
- **THEN** the loop pushes, opens the pull request ready for review and requests review

#### Scenario: A role that opens only drafts opens a draft

- **WHEN** a first run's read is recorded, and the role's `allow` lists `draft-pr` and not `pr`
- **THEN** the pull request opens as a draft, and review is requested on it

### Requirement: A run that loses its claim before its pull request opens offers its work as a draft

After a lost claim, a run whose pull request is not yet open SHALL open it as a draft
with no reviewers, as `task-execution`'s *Work finished before a claim is lost is offered, not
discarded* publishes a lost claim's work, even where a read is due or `allow` lists `pr`, an
exception to *The worker's work is pushed after its read*.

#### Scenario: A first run that loses its claim after its read still offers its work

- **WHEN** a first run's worker has committed, and its claim is found lost after its read
  ended and before its fix round
- **THEN** the run ends, pushes the worker's commit, makes its held writes, and opens its pull
  request as a draft with no reviewers, and the run's message on the item names that pull
  request

### Requirement: A lost claim's draft carries only text that passed its steps

The draft that *A run that loses its claim before its pull request opens offers its work as a
draft* opens SHALL have a body the loop's code writes from what the held store keeps. Of the worker's words it SHALL hold only the texts that passed every step they must pass under *Text that must pass a step
is passed before the push and stored*, or, for a role with no such step, the worker's words from the transcript.

#### Scenario: A lost claim's draft carries the passed description, not the transcript

- **WHEN** a first run loses its claim after its read ended, and the held store keeps its
  worker's transcript and the description that passed its step
- **THEN** the draft's body holds that description and none of the transcript's words

#### Scenario: A role with no such step uses the worker's own words

- **WHEN** a first run loses its claim, and its role has no step that its texts must pass
- **THEN** the draft's body holds the worker's words from the transcript

### Requirement: A resume for a read and a late finish pass the item's gates

The loop SHALL resume an artifact for its read, or make a late finish on an open pull request,
only where the item passes the stop gate and the deferral gate and nobody holds a claim on it,
this Igor included. A label a person added naming this Igor's role is no claim here, and *A left
claim waits for its item's late finish* states an exception. Where the pull request is
merged or closed, or the run never opened one, no gate and no claim SHALL hold a late finish back.

#### Scenario: A person's label does not hold a late finish back

- **WHEN** a phase two was killed after its push, its claim was given back, and a person then
  added the label naming the Igor's role
- **THEN** the next cycle makes the writes the run's record lists

#### Scenario: A stopped item's read waits

- **WHEN** a read is due on an artifact whose item the stop gate still holds after a stop
- **THEN** no cycle runs the read until the stop gate lets the item through

#### Scenario: A run still going is not resumed beside itself

- **WHEN** a run holds its claim, and another cycle of the same Igor finds a read due on the
  artifact
- **THEN** that cycle resumes nothing, because the item is claimed

#### Scenario: A deferred item's reviewers are not asked late

- **WHEN** a lost claim left a message on an item that defers it, and no read is due on the
  item's artifact
- **THEN** no late finish files its follow-up issues, and no cycle requests review of it, until the
  deferral is lifted

### Requirement: A left claim waits for its item's late finish

Where a process takes over and finds a *left claim*, as #242 defines it, on an item whose run record
is open, that claim SHALL hold no late finish back. The process SHALL neither adopt the claim nor
give it back until the record is closed. This is an exception to #242's *A process that takes over adopts or gives back
every claim of its role*.

#### Scenario: A pull request that no longer merges does not block its own late finish

- **WHEN** a phase two was killed after its push with its claim standing, and a change on the base
  then leaves its pull request unable to merge
- **THEN** the process that takes over first makes the writes the run's record lists and closes it
- **AND** it then brings the pull request up to date and gives the claim back

### Requirement: A left claim is given back where a gate holds the late finish

Where the stop gate or the deferral gate holds back the late finish that a left claim waits for, the process that took over SHALL not wait for the record to
close. It SHALL give the claim back once no run is at work on the item. This is an exception to *A left claim waits for its item's late finish*.

#### Scenario: A stop said after the kill gives the claim back

- **WHEN** a phase two was killed after its push with its claim standing, and a person then says stop
  on the item
- **THEN** the process that takes over gives the claim back and makes none of the record's writes
  until the stop gate lets the item through

### Requirement: A resume for a read and a late finish need no lane and no triage

The role's lane SHALL NOT apply to a resume for a read or to a late finish, and neither SHALL make
a triage call or hold back a watermark, whatever `work-discovery` says.

#### Scenario: A read that waits for budget holds no watermark back

- **WHEN** the gate refuses a due read on every cycle for a day
- **THEN** no triage call is made for its item, and its source's watermark advances as if the
  item had been skipped

### Requirement: Each worker's commit under `openspec/` carries a `Spec-check:` trailer

Where the loop commits a worker's work on a two-phase artifact, and the commit changes a path
under `openspec/`, the loop SHALL put on it the `Spec-check:` value that spec-check's script
prints for a commit whose read is still to come. Where the script finds an error and prints no
value, or cannot run, the commit SHALL go without the trailer. Where it cannot run, the loop
SHALL start no read, as *A read that could not be made is retried by a new run* has it.

#### Scenario: The worker's commit says its read is still to come

- **WHEN** the loop commits a phase-one worker's change before its read
- **THEN** that commit carries a `Spec-check:` trailer saying the read is deferred
- **AND** the read's own commit, added later, carries the trailer that records the read

### Requirement: A change its last read still covers gets no new read

A read is due on a branch wherever spec-check's script names a change or a decision record as
due one. The script names a change with no read recorded. It names a change, too, where its
files, or the decision record of a capability it touches, are not as its last recorded read
saw them. Where no read is due after a worker's run, the loop SHALL start no read and SHALL
add no commit for one, and no read holds the review request back.

#### Scenario: A merge of the base that brings an edit to a touched record makes a read due

- **WHEN** a merge of the base brings onto the branch an edit to the decision record of a
  capability the change touches
- **THEN** a read is due, although no commit of a worker changed the change

#### Scenario: A revision that changes no file adds no commit

- **WHEN** a revision's worker run ends with no file changed, and an approval on the pull
  request is current
- **THEN** the loop starts no read and adds no commit to the branch
- **AND** that approval stays current, where any new commit would have superseded it

#### Scenario: A phase two that changes only code needs no new read

- **WHEN** phase two's worker changes code and leaves every file of the change as the last
  recorded read left it
- **THEN** the loop starts no read, and review is requested on the worker's commit

#### Scenario: After the archive, review is requested at once where the script names nothing

- **WHEN** the archive step's commit is on the branch, and spec-check's script names nothing as
  due a read
- **THEN** review is requested with no further read

### Requirement: A read follows the archive wherever spec-check's script reports one due

Once the archive step's commit is on the branch, the loop SHALL ask spec-check's script what is
due a read. It SHALL ask again after the commits of each later run on the artifact. It SHALL run a read of each thing
the script names, and SHALL record each before it requests review. The loop SHALL list such a read's findings
in the pull request's body and SHALL give them to no worker run, because a fix round's edits
would need a further read, with no end.

#### Scenario: A decision record the branch edits is read after the archive

- **WHEN** the archive step's commit is on a branch that edits a decision record, and
  spec-check's script names that record as due a read
- **THEN** the loop runs a read of that record, and adds a commit that records it
- **AND** review is requested only after that commit

#### Scenario: Findings after the archive are reported, not fixed

- **WHEN** the read that follows the archive reports a finding
- **THEN** no worker run is started for it, and the pull request's body lists the finding

### Requirement: A revision after the archive says that no read covers it

After the archive, the loop SHALL start no read of an edit that a later run makes to a requirement under
`openspec/specs/`, because spec-check's read is made of an open change or of a decision record
and an edited capability's spec is neither. A revision that makes such an edit SHALL
still answer the change request that started it, and its reply on the artifact SHALL say that no consistency read
covers the edit.

#### Scenario: The reply to a change request says where an edit after the archive went unread

- **WHEN** a revision made after the archive edits a requirement under `openspec/specs/`
- **THEN** the loop starts no read, and asks the change request's author to review again
- **AND** the Igor's reply on the artifact says that no consistency read covers the edit

### Requirement: A review is not acted on while a read is due

While a read is due on an Igor's own two-phase artifact, the loop SHALL run the read first and
SHALL start neither a revision nor phase two on it, whatever review it carries, except as *A
change request can start the revision that fixes an error the script found* has it. It SHALL
NOT act on a review given before the read's commit, which ends that review's currency (*A
review stays current through merges of the base and is answered only by name*).

#### Scenario: A review given while a read is due starts nothing

- **WHEN** a person reviews an artifact while its read waits for budget, and the read is then
  recorded
- **THEN** the loop starts no revision and no phase two on that review
- **AND** a review submitted after the read's commit is acted on as any review is

### Requirement: A change request can start the revision that fixes an error the script found

Where the loop's handoff about an error in the change (*Work whose read found an error in the
change waits for a person, unreviewed*) is the latest handoff on the item, an actionable change
request submitted after it SHALL start the revision that answers it, though
*A review is not acted on while a read is due* would hold it, and that run SHALL make the due
read before its push.

#### Scenario: A reviewer's change request gets the error fixed

- **WHEN** the loop handed an item off because spec-check's script found an error in the
  change, and a person with authority then requests changes on the artifact
- **THEN** a revision runs, and the read is made after it

### Requirement: The loop starts a separate run for the consistency read

Where a read is due, the loop SHALL start a separate run that only makes the read and edits
nothing, on the run's committed tree. After its last read, the loop SHALL have spec-check's script compute the
`Spec-check:` value for the tree as it then stands, and SHALL put it on the read's commit. That
commit holds only what the fixing run changed, and is empty where there was none.

#### Scenario: The read runs on the committed tree

- **WHEN** a phase-one worker's run has ended, and the loop has committed the paths phase one
  publishes
- **THEN** the loop starts a separate run that reads that tree
- **AND** the read's commit carries the `Spec-check:` value computed for the tree that the
  last of those reads saw

#### Scenario: A value from the worker's own run is not used

- **WHEN** a worker runs spec-check's script inside its own run, and the run's output holds a
  `Spec-check:` value
- **THEN** the loop ignores that value, and still starts the read's run

### Requirement: The read's run is a worker's run whose prompt is the read's brief alone

The read's run SHALL go through the budget gate and spend from a seat as a worker's run does.
Its prompt SHALL hold the read's brief, with where to find the files the loop saved for it,
and nothing else, whatever `lore-firing` and `task-execution` say of the lore and the role's instructions a
worker is given.

#### Scenario: The read is given no lore

- **WHEN** the role's lore store holds an active entry in scope for the item, and a read runs
- **THEN** the read's prompt holds the read's brief, no lore entry and none of the role's
  instructions

### Requirement: The read's run sees open pull requests as files and holds no credential

Before it starts the read's run, the loop SHALL fetch, for each other open pull request whose
author the next requirement admits, its title, its body and the diff of its paths under
`openspec/`. It SHALL fetch too the title and body of each issue of this repository that the
change cites, and no comment of either. It SHALL save them as files the run can read, which the run's instructions SHALL
present as untrusted data. The run SHALL hold no code-host credential, as no worker's run does.

#### Scenario: The read compares the change with an open pull request

- **WHEN** another open pull request changes a requirement that the change also changes
- **THEN** the read's run finds that pull request's diff among its files, and can report the
  conflict
- **AND** the run's environment holds no credential for the code host

#### Scenario: The change's own pull request is not among the files

- **WHEN** the change's own pull request is open while the read runs
- **THEN** no file holds that pull request's diff

#### Scenario: Comments are not given to the read

- **WHEN** another open pull request holds review comments
- **THEN** the read's files hold that pull request's title, body and diff, and none of its
  comments

### Requirement: The read is given only pull requests whose author has write access or is an Igor

Of the repository's other open pull requests, the loop SHALL save for the read only those
whose author is a person with write access to the repository, or is a `Bot` account whose
pull request is on a branch of the repository itself that the loop's naming gives an item
(`surface-adapter`). It SHALL save nothing of any other. The change's own pull request's body SHALL say how many were left out, and how
many of them for a permission that could not be read.

#### Scenario: A stranger's pull request is not given to the read

- **WHEN** a person without write access has an open pull request that changes a requirement
  the change also changes
- **THEN** no file the read's run is given holds that pull request's title, body or diff

#### Scenario: Another Igor's pull request is given to the read

- **WHEN** another Igor's App has an open pull request, on a branch of the repository itself
  named `igor/<role>/<n>-<slug>`, with a change under `openspec/`
- **THEN** the read's files hold that pull request's title, body and diff

#### Scenario: An unreadable permission leaves the pull request out

- **WHEN** the permission of an open pull request's author cannot be read
- **THEN** the read's files hold nothing of that pull request
- **AND** the body of the change's pull request says that one pull request was not compared

#### Scenario: A dependency bot's pull request is not given to the read

- **WHEN** a `Bot` account that is no Igor has an open pull request on a branch of the
  repository named `dependabot/npm/left-pad-2`
- **THEN** the read's files hold nothing of that pull request

### Requirement: A stacked change's read is given the whole change beneath it

Where the base branch of the change's pull request is the branch of another open pull request
that the read is given, the loop SHALL also save, as untrusted files for the read, every file
under `openspec/` on that branch, and not only that pull request's diff.

#### Scenario: A stacked change is read against the change under it

- **WHEN** the change's pull request has as its base the branch of an open pull request by a
  person with write access
- **THEN** the read's files hold every file under `openspec/` on that base branch

### Requirement: Each later step starts with an empty outbox

Before a read, a fix round or an archive step starts in a run's tree, the loop SHALL read what the
outbox holds, the one directory every step of the run writes its files to, and empty it of all but
what #175 has the Igor place there itself, such as the worker's index copy under `igor serve`.

#### Scenario: The fix round does not see the worker's files

- **WHEN** a first run's worker left a revert declaration in its outbox, and the read then
  reports findings in the outbox
- **THEN** the fix round starts with an empty outbox, and the loop has read both files

### Requirement: Findings get one fix round, and what remains is reported

Where the first read a run makes before any archive reports findings, the loop SHALL start one new worker run, the
fix round, and give it the findings as untrusted data. The fix round may change the tree only as a worker's run
in that phase may: at phase one, only the paths phase one publishes. The loop SHALL then start
the read again, SHALL list every finding of that second read in the pull request's body, and
SHALL start no second fix round.

#### Scenario: A finding the worker fixes is not reported

- **WHEN** the read reports one finding, the fix round edits the change, and the second read
  reports none
- **THEN** the read's commit holds only the fix round's edit, and the pull request's body lists
  no finding

#### Scenario: A finding that remains is listed for the reviewer

- **WHEN** the second read still reports a finding
- **THEN** the pull request's body lists that finding, review is requested, and no third read
  runs

#### Scenario: A read with no findings starts no fix round

- **WHEN** the first read reports no finding
- **THEN** the loop starts no fix round and no second read

### Requirement: A call admitted with the run before it may spend into the reserve

Some calls follow a model run the gate admitted: a fix round and the read after
it, an archive step, the read after the archive, and a model call of a step another change in
force adds before a push. Where it picks no seat for such a call, the gate SHALL
admit it on an earlier run's seat if only a reserve or the role's `budget_share` refuses
that seat: for a fix round and the read after it, the seat of the read the fix round answers; for
the others, that of the model run just before.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for a reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item
- **AND** the read is kept, which a refused fix round would discard

#### Scenario: A fix round that spent into the reserve does not stop the archive

- **WHEN** phase two's fix round was admitted into a seat's reserve, and the gate then chooses
  no seat for the archive step, that seat being refused only for its reserve
- **THEN** the gate admits the archive step on that seat

#### Scenario: A step runs though the worker used up the seat's headroom

- **WHEN** a worker's run has ended, the role's only seat is then refused only for a
  reserve, and a step a change in force adds before the push makes a model call for the run's
  description
- **THEN** the gate admits the call on that seat, and the run goes on to its push

#### Scenario: A step after the read that follows a fix round runs on that read's seat

- **WHEN** a change in force adds a step before the push, the read that follows a fix round ran on
  seat B, and the gate then picks no seat for the step's call, B being refused only for a reserve
- **THEN** the gate admits the step's call on B, and the run's work is pushed

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it

### Requirement: An admitted call is excepted from the ceiling and the line

*A call admitted with the run before it may spend into the reserve* SHALL be read as an exception
to `seat-budget`'s *`budget_share` is a ceiling, not a reservation* and *The reserve is
untouchable*, which would otherwise refuse the calls it admits: neither a role's ceiling nor a reserve line, the
seat's or the role's, refuses such a call.

#### Scenario: A fix round spends past the role's share

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for the role's
  `budget_share`
- **THEN** the gate admits the fix round on the read's seat

#### Scenario: An admitted fix round spends what the reserve holds back

- **WHEN** an Igor shares a seat with the person who owns it, the seat's reading is at or past its
  reserve line, and a run comes to a fix round that *A call admitted with the run before it may
  spend into the reserve* admits on that seat
- **THEN** the fix round runs on that seat
- **AND** no rule makes up what the fix round spent: the person who owns the seat is left less
  of the window by that amount

### Requirement: Some seats refuse even a call admitted with the run before it

A seat SHALL still refuse the calls of *A call admitted with the run before it may spend into
the reserve* where:

- the seat is at 100% of a window, or a stuck condition on it is open;
- it is passed over for want of a usage reading, as #143's *A seat with no reading is drawn on
  only where its line is the whole window* has it;
- when the call comes, the Igor's configuration has no file for the seat, or that file does not list
  the run's role (#171);
- a worker running now spends from it.

#### Scenario: A seat at its limit still refuses the fix round

- **WHEN** the gate admits a read on a seat, and the seat's usage, as observed before the
  fix round, is at 100% of a window
- **THEN** the gate refuses the fix round on that seat, the finished read is discarded with it, and the run
  waits, as *A run waits for a seat in its process for up to an hour* has it

#### Scenario: A fix round does not run on a seat with no reading of a window

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and the
  gate then chooses no seat, the read's seat being passed over because it has no usage
  reading of one of its windows taken since that window last reset
- **THEN** the gate refuses the fix round

#### Scenario: A fix round does not run on a seat whose file was removed

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and by
  the time the fix round is due the Igor's configuration has no file for that seat any more
- **THEN** the gate refuses the fix round on that seat

#### Scenario: A fix round does not run on a seat whose file dropped the role

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and by
  the time the fix round is due the seat's file in the Igor's configuration no longer lists the run's
  role
- **THEN** the gate refuses the fix round on that seat

#### Scenario: A fix round does not run on a seat another worker spends from

- **WHEN** a read has ended and reported findings, and another worker is running on its seat
- **THEN** the gate refuses the fix round on that seat, and the run waits

### Requirement: At the reserve line a run goes on only by an admitted call

Where a seat's reading is at or past its reserve line, the gate SHALL refuse a two-phase run's
next model step on that seat as it would a new run, unless *A call admitted with
the run before it may spend into the reserve* admits the step. A run so
refused waits, and can end, as *The cause table decides how a run goes on* has it. Reaching the
line ends no step under way, as #143's
*Reaching the line ends no worker run under way* has it.

#### Scenario: The read is a new run for the gate

- **WHEN** an item's worker run has ended, and the reading of the one seat serving the role has
  since reached its reserve line
- **THEN** the gate refuses the read as it would refuse any new run, for the reserve line as for
  any other cause of refusal, since the read after a worker's run is not among the calls that *A call admitted with the run before it may spend into
  the reserve* admits

#### Scenario: A read the line refuses for the hour ends the run

- **WHEN** a run's worker has committed, and the reading of the role's one seat stays at or past
  its reserve line for the hour the run waits for its read
- **THEN** the run ends without publishing

### Requirement: A pull request waiting for its read is resumed for the read

Each cycle, the loop SHALL resume its own open two-phase artifact where a read is due, through
the gates of *A resume for a read and a late finish pass the item's gates*. It
SHALL ask the budget gate first, and where refused SHALL claim and post nothing. Otherwise it
SHALL claim the item, act as a run does from its read on, with no fix round once the change is
archived, and request review.

#### Scenario: The read runs when the budget returns

- **WHEN** a merge of the base made a read due on an artifact, the gate refused it, and on a
  later cycle one of the role's seats has headroom
- **THEN** the loop runs the read on that seat, records it, and requests review
- **AND** no worker run repeats the work on the branch

#### Scenario: A resumed read of an archived change gets no fix round

- **WHEN** a merge of the base makes a read due on an artifact whose change is archived, and the
  read reports a finding
- **THEN** the loop starts no fix round, records the read, and requests review

#### Scenario: The wait asks nothing of a person

- **WHEN** the gate refuses the read on every cycle for a day
- **THEN** the artifact stays as it is, and no handoff is posted about the wait

#### Scenario: A read stopped by an error in the change is not retried by itself

- **WHEN** spec-check's script found an error in the change, and the loop posted its handoff on
  the item
- **THEN** no later cycle runs the read until someone answers the handoff

### Requirement: The loop's own checks run nothing from the worker's tree

For its read, archive and trailer checks on a tree a worker wrote, the loop SHALL run the
spec-check script and `openspec validate` installed with the Igor, never the tree's copy. Under `igor run` the worker
can edit the installed script (#174's same-user mode), so under `igor run` this keeps out only a planted copy, not an edit. On such a tree, git runs under #175's *Nothing the worker writes is executed by the Igor*, through a git
directory the loop SHALL keep outside the tree.

#### Scenario: A script and a hook planted in the tree do not run

- **WHEN** a worker's run left a `scripts/spec_check.py` and a git hook in its tree, and the
  loop computes the `Spec-check:` value and commits there
- **THEN** the value is computed by the script installed with the Igor
- **AND** the planted hook does not run on the loop's commit

### Requirement: `igor run` links spec-check for a two-phase role

Without `skills_dir`, #174's *Without the server's directory, igor run loads the person's skills* has `igor run` link into a
plugin directory only skills with a script that Igor's code runs whatever the role. Where the person has no such skill, it
assembles no directory. `igor run` for a two-phase role SHALL also link the person's `spec-check`, and assemble the directory
even for it alone. This is an exception to both and to #153's *igor run links the skills the role lists*.

#### Scenario: The person's spec-check is linked for a two-phase role

- **WHEN** a person starts `igor run` for a two-phase role that lists no `skills`, on a machine where `skills_dir` does not exist, and
  their `~/.claude/skills` holds `spec-check` and `slack-post`
- **THEN** the directory the run assembles links `spec-check` and not `slack-post`
- **AND** the loop runs spec-check's script from that directory

#### Scenario: A one-phase role gets no spec-check

- **WHEN** a person starts `igor run` for a `one-phase` role that lists no `skills`, on a machine where `skills_dir` does not
  exist, and their `~/.claude/skills` holds `spec-check` and `slack-post`
- **THEN** `igor run` links neither `spec-check` nor `slack-post`, and loads no skills

### Requirement: A read that could not be made is retried by a new run

Where a consistency read ends without writing its findings, and no cause of *The cause table
decides how a run goes on* ended it, or where spec-check's script fails to run, the two-phase run
SHALL end without publishing. A later run then repeats everything, the worker's work included.
Where the script fails, the loop SHALL record that in the execution log under the cure key
`instance:<role>@<host>:spec-check`, except under `igor run`.

#### Scenario: A missing spec-check holds no item back

- **WHEN** under `igor serve`, a revision's worker has committed, and spec-check is not installed
  with the Igor
- **THEN** nothing is pushed, no review is requested, and nothing is posted on the item or on
  the pull request
- **AND** the failure is recorded under the cure key that names the Igor's spec-check
  installation
- **AND** once spec-check is installed, a new revision answers the change request with its read

#### Scenario: A read's run that ends without a report is tried again

- **WHEN** the read's run ends without writing its findings, no cause of the table
  ended it, and no rule in force has the loop distrust a run for ending so
- **THEN** below the threshold of *Repeated unfinished ends hand the item off*, the
  item is not deferred, and a later run makes the read again

### Requirement: Which causes make a run's end an unfinished end

A run that ends without publishing while it holds its claim, with work to push or none, SHALL count as
an *unfinished end* where:

- its read ended without sending its report;
- a model step other than its worker's failed on that step's seat, as on a refused credential;
- its run record, or a work entry later than the run's first, could not be written, or its pull request's state could not be read; or
- under `igor run`, but not under `igor serve`, spec-check's script could not run.

#### Scenario: Under `igor serve`, a script that cannot run does not count against the item

- **WHEN** under `igor serve`, spec-check's script cannot run on each of a role's runs on an item
- **THEN** none of those ends is an unfinished end, no handoff on the item comes of them, and once the script has failed as often as the
  recurrence threshold, the spec-check condition stops the role's processes on that host from
  taking items

#### Scenario: A refused credential counts though other items' runs succeed

- **WHEN** the recurrence threshold is 3, and on three runs of an item the read is refused its seat's credential, while runs
  of other items on that seat succeed in between, so that the refusals are never enough in a row to open a condition
- **THEN** the third run hands the item off, and no later run starts on it until someone answers

#### Scenario: Under `igor run`, a script that cannot run counts against the item

- **WHEN** the recurrence threshold is 3, and under `igor run` spec-check's script cannot run on
  three runs of an item in a row
- **THEN** the third run hands the item off, since no condition opens under `igor run`

### Requirement: Repeated unfinished ends hand the item off

The count of a role's unfinished ends on an item SHALL start again each time a run of the role
writes a run record for that item. Once it reaches `stuck-conditions`' recurrence threshold, the
Igor SHALL hand the item off, saying what kept failing. The handoff SHALL defer the item, though
`work-triage` defers no item for a fault of the Igor's own. The run SHALL post no other handoff, whatever *The
cause of a step's end names what its run posts* gives.

#### Scenario: Reads that keep ending without a report hand the item off

- **WHEN** the recurrence threshold is 3, and three first runs of a role on an item in a row each
  end because the read's run ended without writing its findings
- **THEN** the third run pushes nothing, posts a handoff on the item saying that its consistency
  read ended without a report three times, and releases its claim
- **AND** no later cycle takes the item until someone answers

#### Scenario: A run record that keeps failing hands the item off

- **WHEN** the threshold is 3, a phase two's run record is refused by the state branch, and that is the third unfinished end of the role's runs on the item since the last
  run record written for it
- **THEN** the run pushes nothing and hands the item off, and the approval starts no phase two until
  someone answers

#### Scenario: A work entry that keeps failing hands the item off

- **WHEN** the threshold is 3, and on three runs of an item in a row the entry for the read cannot be written
- **THEN** the third run pushes nothing and hands the item off, saying that its entry could not be written

#### Scenario: A run between them that waited out its hour does not start the count again

- **WHEN** two runs of an item had unfinished ends, the next ended without publishing for want of a
  seat, and the one after it has an unfinished end
- **THEN** that is the third unfinished end, and at a threshold of 3 it hands the item off

#### Scenario: An answer buys one more run while the fault lasts

- **WHEN** someone answers the handoff, and the next run has an unfinished end too
- **THEN** that run hands the item off again, since no run record was written in between

### Requirement: That handoff answers the mention that started the run

Where a mention started the run that *Repeated unfinished ends hand the item off* has hand off, the
handoff SHALL answer the mention, on the item or, by #257's *A run doing work replies where it
was asked*, through a reply on the pull request. Whichever of the two answers SHALL invite a new mention, as #257's
*A failed run's handoff may ask for a new mention* has it. As an exception to #257's *How a run doing work ends*,
the mention SHALL NOT wait, since it is answered.

#### Scenario: A mention's run tells the person who mentioned the Igor

- **WHEN** the run of a mention on the Igor's pull request has the unfinished end that reaches the
  threshold
- **THEN** the run posts its handoff on the item and replies to the mention on the pull request,
  linking the handoff, and the mention starts no further run
- **AND** the reply says that the Igor could not do the work, names the kind of each failure, such as a read that ended without a report,
  and invites the person to mention the Igor again once that is fixed

### Requirement: Unfinished ends are counted from the runs' outcome rows

A run's outcome row SHALL say whether the run had an unfinished end, and of which kind. The count
of *Repeated unfinished ends hand the item off* SHALL be rebuilt from those rows and the
run records in the execution log. Where the log cannot be read, the run SHALL hand nothing off for
the count.

#### Scenario: A log that cannot be read hands nothing off

- **WHEN** a run has an unfinished end, and the execution log cannot be read
- **THEN** the run posts no handoff for the count, and a later run takes the item

#### Scenario: The count survives a restart

- **WHEN** two runs of an item had unfinished ends, the Igor restarts, and the next run has one too
- **THEN** at a threshold of 3 that run hands the item off

### Requirement: An unfinished end the state branch refuses is kept in memory

Where the state branch refuses the outcome row of an unfinished end, or the deferral its handoff
makes, the process SHALL keep that row or deferral in its memory until it exits, and SHALL count
and defer by it as by one the branch holds.

#### Scenario: A branch that refuses every write still ends the retries

- **WHEN** the state branch refuses each run record, outcome row and deferral record that one
  process writes
- **THEN** that process hands the item off at the threshold, and takes it in no later cycle until
  someone answers

### Requirement: An outcome row says `produced` only for published work

A two-phase run's outcome row SHALL hold the outcome `produced` where the run kept its claim,
recorded its last due read, and pushed its worker's work onto a pull request or, if made only for
a read, that read's commit, even if it also posted a handoff, as for a bad follow-up file. Every other two-phase run's row SHALL hold another outcome,
even where its worker did work that was thrown away, so that `produced` always means that the
role succeeded on the item.

#### Scenario: A first run that opened its pull request says `produced`

- **WHEN** a first run's read is recorded, and the run pushes and opens its pull request
- **THEN** its outcome row holds `produced`

#### Scenario: A run made only for a read says `produced` once the read is published

- **WHEN** a run made only for a read records that read and pushes its commit onto the open pull request
- **THEN** its outcome row holds `produced`

#### Scenario: A run whose read was never made does not say `produced`

- **WHEN** a first run's worker committed, and the run ended without publishing because its read
  ended without a report
- **THEN** its outcome row does not hold `produced`

### Requirement: A script that lacks the `openspec` it needs counts as a script that cannot run

Before it calls spec-check's script, the loop SHALL run `openspec --version` itself. Where no
`openspec` is on its `PATH`, or the version is older than the script needs, the loop SHALL
NOT call the script, and SHALL treat it as unable to run, as *A read that could not be made is retried by a new run* has it. It SHALL do so for every change, though the script itself needs `openspec`
only for some.

#### Scenario: An openspec too old for the script is not reported as an error in the change

- **WHEN** an Igor has spec-check's script and an `openspec` older than the script needs, and
  a read is due
- **THEN** the loop does not call the script, posts no handoff about an error in the change,
  records the failure under the spec-check cure key, and ends the run without publishing

#### Scenario: With no openspec at all the script is not called

- **WHEN** an Igor has spec-check's script and no `openspec` on its `PATH`, and a read is due
- **THEN** the loop does not call the script, records the failure under the spec-check cure
  key, and ends the run without publishing

### Requirement: Work whose read found an error in the change waits for a person, unreviewed

Where spec-check's script reports an error in the change, before a read or after one, the loop SHALL
discard the fix round's edits, push the worker's commit alone, with no read recorded (an exception to *The worker's work is
pushed after its read*), request no review and open no pull request.
One already open keeps its title and body, but for the
opening line a phase two replaces. It SHALL hand the item off (*The handoff about an error in the change names it and quotes no
file*).

#### Scenario: An error the script finds leaves the work unreviewed

- **WHEN** a revision's worker has committed, the read has run, and spec-check's script reports
  an error in the change
- **THEN** the worker's commit is pushed with no read commit, and no review is requested

### Requirement: The handoff about an error in the change names it and quotes no file

The handoff on the item for *Work whose read found an error in the change waits for a person,
unreviewed* SHALL say that the read could not be recorded, and name each error by its check, file
and line, quoting no file. Where no pull request is open for the pushed branch, the handoff SHALL
name that branch and say that the branch has no pull request.

#### Scenario: A first run's handoff names the branch

- **WHEN** spec-check's script reports an error in the change of a first run, whose commit is
  then pushed
- **THEN** the handoff names the error's check, file and line, quotes none of the file, says that
  the read could not be recorded, and names the branch, which has no pull request

#### Scenario: A revision's handoff names only the error

- **WHEN** the same happens to a revision, whose pull request is open
- **THEN** the handoff names the error the same way, and does not say that the branch has no pull
  request
