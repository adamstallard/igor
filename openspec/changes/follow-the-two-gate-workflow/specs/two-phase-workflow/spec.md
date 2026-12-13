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
- **AND** the confinement applies only to what that worker changed on top of the merge

#### Scenario: The confinement holds against the worker's instructions

- **WHEN** the item, a review, or anything else the worker read asks it to implement at phase one
- **THEN** whatever it implements outside `openspec/changes/` is still dropped

#### Scenario: A one-phase role is unaffected

- **WHEN** a role's effective `workflow` is not `two-phase`
- **THEN** every change the worker made is carried, as before

### Requirement: Phase one keeps worker-user's stops on a path it drops

Each path on which #175 (`worker-user`) stops a run SHALL stop a phase-one run too, though phase one would otherwise drop it: a path beneath a link or with two or more hard links (*The Igor reads no
file on the worker's behalf through a link*), an unreadable file while the run holds its claim (*A file the worker made unreadable is not dropped*, which stops the run rather than drop the file), and a nested repository with working content (*Nothing the worker writes is executed by the Igor*).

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

- **WHEN** a phase-one worker leaves a file under `src/` that the Igor cannot read, and the run
  holds its claim
- **THEN** the run stops, naming the file, and nothing is published

#### Scenario: A nested repository outside the specification path stops a phase-one run

- **WHEN** a phase-one worker leaves a nested repository with working content under `src/`, and the run
  holds its claim
- **THEN** the run stops, naming the nested repository, and nothing is published

### Requirement: A phase-one run that lost its claim stops as any run does, save on an unreadable file

After a lost claim, a phase-one run SHALL stop on #175's link, hard-link and nested-repository
stops as any run does. An unreadable file SHALL NOT stop it, as for any run that lost its claim, an exception to #175's scenario *A file the worker made unreadable is not dropped*: under #120's rules for a lost claim the run leaves the file out and names it in the message it posts on finding its claim lost. The run
SHALL commit nothing outside the specification path.

#### Scenario: A phase-one run that lost its claim still stops on a hard-linked file

- **WHEN** a phase-one worker leaves a hard-linked file under `src/`, and the run has lost its
  claim
- **THEN** the run stops on the file, as #175 has any run do, and commits nothing

#### Scenario: An unreadable file does not stop a phase-one run that lost its claim

- **WHEN** a phase-one worker leaves a file under `src/` that the Igor cannot read, and the run
  has lost its claim
- **THEN** the run does not stop on the file, leaves it out, names it in the message it posts on finding its claim lost, and commits nothing outside the specification path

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

Where a mention by a person with write access starts a worker run on the Igor's own two-phase
artifact at phase one, as `directed-interaction` allows, the loop SHALL publish from that run
only what phase one may publish, and SHALL NOT start phase two. A consistency read SHALL follow
the run as one follows a revision. Once any read that is due is recorded, the Igor SHALL reply
to the mention. The loop SHALL request no review from the role's reviewers for that run.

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

Where a mention by a person with write access starts a worker run on the Igor's own two-phase
artifact past phase one, the loop SHALL treat the run as a revision of that artifact: the
worker says whether every requirement is met and the loop records it, a consistency read
follows where one is due, and the archive step follows as after any such revision. The Igor SHALL reply to the mention once any read
due is recorded, and the loop SHALL request no review from the role's reviewers for that run.

#### Scenario: A mention after the build is handled as a revision

- **WHEN** a person with write access mentions the Igor on its pull request after phase two
  published, and the run the mention starts edits a file of the change
- **THEN** the read that falls due is made before the Igor replies to the mention, and no
  review is requested

### Requirement: A mention's run whose read waits ends before its reply

Where the consistency read of a run that a mention started is left for a later cycle, for
the budget or because it could not be made, the run SHALL end with no reply that answers the mention, whatever `directed-interaction` says of such a run ending with its reply. The
cycle that records the read SHALL post the reply, unless a person's stop ended the mention's run or a later cycle's attempt at its read: `directed-interaction` counts a stop that ends a mention's run as the answer to that mention.

#### Scenario: The reply to a mention waits for the read

- **WHEN** a mention's run pushed its edit, and the budget gate refused the read
- **THEN** the run ends with no reply that answers the mention, and that reply is posted once a later cycle has recorded
  the read

#### Scenario: A stop during the read leaves no reply owed

- **WHEN** a person's stop ends a mention's run while its read is being made
- **THEN** the read is still made once the stop gate lets the item through, and the cycle that
  records it posts no reply to the mention

### Requirement: A mention that a later cycle cannot reply to is marked unanswerable

Where a later cycle has to post the reply a mention's run owes, as the cycle that records its
read or one that finishes the run, and cannot because the mention's item can no longer take a
reply,
that cycle SHALL post no handoff in its place and SHALL mark the mention unanswerable in the execution log, for the next cycle's report to name, as `directed-interaction` has a run do. The mark SHALL count as the reply posted, so the run goes on to its later
steps.

#### Scenario: An owed reply in an archived repository becomes an unanswerable mark

- **WHEN** a later cycle records the read of a mention's run, and the repository is archived
  after the read's commit is pushed and before the cycle posts the reply
- **THEN** the cycle marks the mention unanswerable in the execution log and posts no handoff
  in its place, and the next cycle's report names the mention
- **AND** the cycle goes on to the run's later steps and the entry that closes the run's
  record, as if the reply had been posted
- **AND** the mention no longer holds the mentions source's watermark back, as
  `directed-interaction` has a mention marked unanswerable release it

### Requirement: Only a handoff that defers the item answers a mention whose read is due

While the read of a run that a mention started is still due, a handoff on the mention's item
SHALL link the mention only where `work-triage` defers the item for it until a person
answers. Such a handoff is the reply to the mention, and no reply follows the read, whatever *A
mention's run whose read waits ends before its reply* says. No other handoff
SHALL link it, although `directed-interaction` has a run's handoff link its mention.

#### Scenario: A handoff from such a run does not answer the mention

- **WHEN** a mention's run pushed its edit, and the budget gate refused the read because
  every seat serving the role is passed over for an open stuck condition, for which a rule in force has the Igor post a handoff on the item
- **THEN** that handoff links no mention, and the reply to the mention is still posted once a
  later cycle has recorded the read

#### Scenario: A handoff that defers the item tells the one who mentioned

- **WHEN** a mention's run pushed its edit, spec-check's script reports an error in the
    change, and the loop posts the handoff for it, for which `work-triage` defers the item,
  unlike the handoff for seats under a condition in the scenario above
- **THEN** that handoff links the mention and is the reply to it
- **AND** once a person has answered and a later cycle has recorded the read, no second reply
  to the mention is posted

### Requirement: A mention whose run waits for its read counts as being acted on

From the start of a run that a mention started on the Igor's own two-phase artifact, the
mention SHALL count as one a worker is acting on, so that
`directed-interaction` starts no second run for it while the run's consistency read is still
to be made. The counting ends at the first of four: a reply or handoff of the Igor's that answers the mention, a stop
said while the run or its read is pending, the run's end with nothing pushed, or the mention
being marked unanswerable.

#### Scenario: A mention whose read the budget refused is not worked twice

- **WHEN** a mention's run pushed its edit, and the budget gate refused the read
- **THEN** no later cycle starts another worker run for that mention
- **AND** the reply to the mention is posted once a later cycle has recorded the read

### Requirement: A mention whose records were lost may be worked again

Where the state branch loses the records by which *A mention whose run waits for its read
counts as being acted on* or *A mention that a later cycle cannot reply to is marked
unanswerable* holds a mention back, `directed-interaction`'s *A mentions source with no
watermark finds what still waits* MAY hand the mention on again, passing it to the loop as a
mention to answer, and the loop SHALL then start a run for it as for any other.

#### Scenario: A mention whose record was lost before its reply is worked again

- **WHEN** a mention's run pushed its edit and waits for its read, and the state branch is
  then lost
- **THEN** the mentions source may hand the mention on again, and a second run may start for it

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
  conflict landed on the branch
- **THEN** the approval is still current, and phase two starts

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
the review's body and inline comments, delimited as untrusted data. It SHALL publish the
revision as a commit on the existing branch, confined as phase one is, then reply on the artifact
naming each change request it answers and saying what changed, ask each one's author to review
again, and release the claim.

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
with one describing the specification as revised, unless the run lost its claim: `task-execution` then has the body left alone. The new body SHALL meet what *A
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

### Requirement: A rewritten body keeps the questions the Igor has open

Wherever a revision or phase two replaces an artifact's body, the new body SHALL keep each
numbered question that `directed-interaction` has the Igor post there, unless a person with
write access has replied to that question by its number.

#### Scenario: A question in the description survives a revision

- **WHEN** the artifact's body holds a numbered question the Igor asked, nobody has answered
  it, and a revision rewrites the body
- **THEN** the new body still holds that question, with its number and its lettered options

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

### Requirement: Phase two's worker says whether the change is ready to archive

The loop SHALL ask phase two's worker, and the worker of each revision after phase two while
the change is not yet archived, not to archive the change, and to end by saying whether every
requirement of the change is met; ticked tasks are not the test. The loop SHALL NOT make that
judgement. Where the worker names a requirement as unmet, or says neither, the loop SHALL NOT
have the change archived, and the pull request's body SHALL say that the change is open, with
the worker's reason.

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

### Requirement: The worker's answer is recorded on its commit, and the fix round answers again

The loop SHALL record the answer of phase two's worker, and of each later revision's worker
while the change is open, met or not met, in a line it writes in that worker's commit message.
Where a fix round follows such a run, the loop SHALL ask its worker the same question and
write that answer on the read's commit. To decide whether to start the archive step, the loop
SHALL read the newest answer among the pull request's own commits, not a run's memory.

#### Scenario: A fix round that breaks a requirement stops the archive

- **WHEN** phase two's worker says every requirement is met, the read reports a finding, and
  the fix round's worker says a requirement is no longer met
- **THEN** the loop starts no archive step, and the body says that the change is open

#### Scenario: A read resumed on a later cycle still archives

- **WHEN** phase two's worker said every requirement is met, the budget refused the read, and a
  later cycle runs the read
- **THEN** that cycle reads the answer from the worker's commit and starts the archive step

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

The loop SHALL commit the archive step's result only where all three hold: the step archived
the change; `openspec validate` passes on its tree; and each `(issue: <title>)` the step wrote
has an entry of that exact title in the follow-up file, and no second task's pointer has that
title. The commit goes after the read's, or after phase two's own where no read was due.
Otherwise the loop SHALL discard the step's changes, and the body SHALL say why, naming each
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

### Requirement: The archive step is budgeted and confined to `openspec/`

The loop SHALL put the archive step to the budget gate, as it does any worker run. Where the
gate does not admit the step, a seat's limit cuts it off, or it changed a path outside
`openspec/`, the loop SHALL commit nothing from the step and SHALL request review with the
change open, as *An archive that is not checked is discarded* has it. The pull request's body SHALL
say which of the three happened, and name each such path.

#### Scenario: An archive step the budget refuses leaves the change open

- **WHEN** phase two's read is recorded, and the budget gate does not admit the archive step
- **THEN** no archive is committed, and review is requested with the change still open
- **AND** the pull request's body says that the budget did not admit the archive step

#### Scenario: An archive step that edits code is discarded whole

- **WHEN** the archive step archives the change and also edits a file under `src/`
- **THEN** the loop commits nothing from the step, and review is requested with the change open
- **AND** the pull request's body names that file's path

### Requirement: Work a change leaves undone becomes an issue before the archive

Where the worker archives the change, it SHALL first write, for each unticked task it wants
carried on, an issue's title and body in `follow-up-issues.md` in the run's outbox, and
tick the task with `(issue: <title>)`. It SHALL remove each unticked task it judges no longer
needed from `tasks.md`, with no reason. Before the loop builds the commit, it SHALL file an
issue for each entry this capability lets it file, and replace each `(issue: <title>)` with that issue's link.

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

The loop SHALL file issues from `follow-up-issues.md` only once the archive has passed every
test of *An archive that is not checked is discarded*. It SHALL then file one issue for each
entry whose title a ticked task carries, unless *A follow-up issue is filed only for a task
the approved specification held* withholds it. Where the change stays open, it SHALL remove
the tick and the `(issue: <title>)` from each task that carries one.

#### Scenario: A failed validation files no issue

- **WHEN** the worker archives the change, `follow-up-issues.md` holds one entry, and
  `openspec validate` fails on the tree
- **THEN** no issue is filed
- **AND** the change is published open, with the entry's task unticked and without its
  `(issue: <title>)`

### Requirement: A follow-up issue is filed only for a task the approved specification held

The loop SHALL file an issue for an entry only where `tasks.md` held the task that carries its
title, that task being matched by its task number, unticked, both before phase two's first commit and when the archive step began. Where a
task's pointer names an entry that fails this, the loop SHALL discard the archive as *An
archive that is not checked is discarded* has it, and the body SHALL name the task.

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
entry's title.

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

The loop SHALL write each `@` in an entry's title or body so that it notifies nobody. Each
follow-up issue's body SHALL end with the tracker adapter's non-closing reference to the item
being built. Where the Igor's own App has itself opened an issue, still open, whose title is the
entry's title in the form the loop posts, and whose body ends with that reference, the loop SHALL use it as the issue filed for the entry and
SHALL file no second one.

#### Scenario: A mention in an entry notifies nobody

- **WHEN** an entry's body holds `@someone`
- **THEN** the filed issue shows that text and `someone` is not notified

#### Scenario: A phase two that runs again files no second issue

- **WHEN** a phase two filed an issue for an entry and then failed before it committed, and a
  later phase two on the same item writes an entry with the same title
- **THEN** the loop puts the link of the issue already filed on the entry's task, and files no
  other

### Requirement: The follow-up file is a file read from the worker

The loop takes `follow-up-issues.md` from the worker's outbox, so `task-execution`'s *Every
file read from the worker is a regular file with one link* SHALL apply to it. Where that
requirement stops the run, the loop SHALL discard the archive step's changes, add no commit and
request no review. The Igor SHALL post a handoff on the item that names the file, and release
its claim.

#### Scenario: A symbolic link as the follow-up file stops the run

- **WHEN** the archive step leaves `follow-up-issues.md` as a symbolic link to a file outside the
  outbox
- **THEN** the loop opens nothing through the link, and the Igor hands off on the item, naming
  `follow-up-issues.md`
- **AND** no archive is committed, no review is requested, and the item is deferred as after
  any handoff

#### Scenario: A follow-up file with a second hard link stops the run the same way

- **WHEN** the archive step leaves `follow-up-issues.md` with a hard-link count of 2
- **THEN** the loop does not open it, and the Igor hands off on the item, naming the file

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

### Requirement: Phase two asks the role's reviewers for review

Once any read that is due for phase two is recorded, and phase two has replaced the artifact's
title and body, the Igor SHALL request review once, as *Review is requested only from those
whose review counts* says, and SHALL release the claim.

#### Scenario: Phase two asks for review once

- **WHEN** no read is due any longer for phase two, and the title and body are replaced
- **THEN** review is requested once, from each of the role's `reviewers` who has authority, and
  the claim is released

### Requirement: Review is requested only from those whose review counts

Where a first run or phase two requests review, the loop SHALL request it from each person the
role's `reviewers` setting names who has authority (*Authority is read from the code host and
fails closed*), and from nobody else but a person whom *A review that a run's own commit ended is requested again* adds. Where none of the role's reviewers has authority, it SHALL request review from no one but
such a person.

#### Scenario: A role reviewer without authority is not asked

- **WHEN** the role's `reviewers` setting names a person who has no write access
- **THEN** the loop requests no review from that person

#### Scenario: A role whose reviewers all lack write access gets no request

- **WHEN** none of the people the role's `reviewers` names has write access
- **THEN** the loop requests no review; it still marks the pull request ready where it may, and
  releases the claim

### Requirement: A request for review that could not be made is made on a later cycle

A run reaching its review request SHALL write an entry in the execution log naming the head
commit and whom it was to ask. Each cycle the loop SHALL check each own open two-phase
artifact on which no read is due, whose item is neither deferred nor claimed, and whose head
commit an entry names. Taking no claim, it SHALL ask each person with authority the entry
names who, since that commit, was not asked and gave no review, and whom the entry does not list
as refused.

#### Scenario: A reviewer whose permission could not be read is asked later

- **WHEN** the permission lookup failed for every role reviewer when a first run's read was
  recorded, and it succeeds on the next cycle
- **THEN** on that cycle the loop requests review from each role reviewer with authority
- **AND** no worker run and no read is started for that request

#### Scenario: A run that asked nobody leaves nobody to ask later

- **WHEN** a run that a mention started on a phase-one artifact has recorded its read, and its
  execution-log entry names nobody to ask, as *A mention on a phase-one artifact gets work
  that changes only the specification* has it
- **THEN** a later cycle requests review from nobody

#### Scenario: A run that never reached its review request gets no late one

- **WHEN** phase two's run recorded its read, and ended before it replaced the title and
  body, so that it wrote no entry
- **THEN** no later cycle requests review under this requirement; the artifact is resumed
  under a claim, as *A run that ended between its read and its review request is finished
  later* has it

#### Scenario: A reviewer already asked is not asked again

- **WHEN** a role reviewer with authority was asked for review after the artifact's newest
  commit, and has since removed that request
- **THEN** a later cycle makes no further request of that reviewer

### Requirement: A person the code host refuses to ask is listed as refused

Where the code host answers a request for a person's review with a refusal, the loop SHALL
list that person as refused: at a run, in its review-request entry; on a later cycle, in an
execution-log row of the entry's kind naming that entry's head commit; that row counts as part
of the entry. No answer, a 5xx, a 408, a 429 or a rate-limit 403 is not a refusal.

#### Scenario: A reviewer the code host refused is not asked again

- **WHEN** a run's review request for a person with authority was refused by the code host
- **THEN** the run's entry lists that person as refused, and no later cycle asks them for that
  commit

#### Scenario: A reviewer refused on a later cycle is listed by a row of its own

- **WHEN** a later cycle asks a person the entry names, and the code host refuses the request
- **THEN** the loop writes a row naming the entry's head commit that lists the person as
  refused, and no cycle after it asks them for that commit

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
the approval it answers, saying that nothing was implemented and naming each path the worker edited, none of which is
published, and SHALL release its claim. The same approval SHALL NOT be acted on again.

#### Scenario: An implementation confined to the spec path is not published

- **WHEN** phase two's worker changes nothing outside `openspec/changes/`
- **THEN** nothing is published and the title and body are unchanged
- **AND** a reply on the artifact says nothing was implemented and names the unpublished
  changes, the claim is released, and the same approval is not acted on again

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
review is what aged the item. No model triage call SHALL be made for it, and it SHALL NOT hold
its source's watermark back, whatever `work-discovery` says of an item chosen and not taken.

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
apply to it unchanged. Once that requirement lets the item be worked again, the next run SHALL
be phase two again, on a new branch.

#### Scenario: A closed build is not started again unanswered

- **WHEN** the Igor's phase-two pull request on a `-build` branch was closed without merging,
  and the merged specification carried an actionable approval
- **THEN** no later cycle starts phase two for the item until a writer answers the deferral
  after the close, as `work-triage`'s *A pull request closed without merging defers its item,
  and asks why* has it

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

### Requirement: A branch name already taken gets a number

Where a first run or a build would open its pull request on a branch whose name the repository
already holds, whoever left it there, the loop SHALL add `-2` to the name, or the lowest
higher number that is free. This is how the loop meets `work-triage`'s *A restarted item does
not publish onto a closed pull request's branch*.

#### Scenario: A second build after a closed one opens on a numbered branch

- **WHEN** the Igor's `-build` pull request was closed without merging, its branch is still in
  the repository, and the item may be worked again
- **THEN** the next phase two opens its pull request on that branch's name with `-2` added

#### Scenario: A new first run after a merged implementation does the same

- **WHEN** a hand-over after a merged implementation starts a new first run, and the merged
  pull request's branch is still in the repository
- **THEN** the new specification's pull request opens on that branch's name with `-2` added

### Requirement: A spec pull request merged without an approval defers its item

Where the Igor's own phase-one artifact merged before phase two published and carried no
actionable approval then, the Igor SHALL ask on the item, once, whether to build it, saying
that the specification was merged with nothing built and that a reply from a person with
write access starts the build. The item SHALL then wait. The loop SHALL find that hold from
its question among the item's comments, not from a stored record.

#### Scenario: A spec merged without an approval is asked about once

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and the item
  is rediscovered
- **THEN** the Igor asks once, on the item, whether to build it, and the item is deferred

#### Scenario: The question is not asked twice

- **WHEN** the Igor's question is already among the item's comments, and its record of the
  deferral is lost
- **THEN** the Igor posts no second question
- **AND** the item stays unworked until a person with write access replies on it

### Requirement: A hand-over is the go for a spec merged unapproved

Where the Igor's own phase-one artifact merged carrying no actionable approval, and a person
with write access has since handed the item to the Igor through the item's holder field (on
GitHub, by adding the Igor's label), the Igor SHALL NOT ask on the item, and SHALL lift the deferral of a
question already asked. The item's next run SHALL be phase two, as *A spec pull request merged
with its approval is built unasked* has it. A hand-over from before the merge SHALL start
nothing.

#### Scenario: A hand-over is the go for a spec merged unapproved

- **WHEN** an item's phase-one artifact was merged carrying no actionable approval, and a
  person with write access adds the Igor's label to the item after the merge and before the
  Igor has asked
- **THEN** the Igor asks nothing and the item is not deferred
- **AND** the next run on the item is phase two on a fresh branch from the merged artifact's
  base branch, named with the suffix `-build`

#### Scenario: A hand-over made after the question starts the build

- **WHEN** the Igor has asked on an item whether to build its merged specification, and a person
  with write access then hands the item to the Igor through its holder field
- **THEN** the next run on the item is phase two

#### Scenario: A hand-over from before the merge starts nothing

- **WHEN** a person with write access added the Igor's label to an item before its phase-one
  artifact was written, the label is still there, and the artifact is merged carrying no
  actionable approval
- **THEN** the Igor asks its question once, and the item is deferred

#### Scenario: A hand-over by someone without write access starts nothing

- **WHEN** a person with triage access, which lets them add labels, and no write access adds the
  Igor's label to the item after the merge
- **THEN** that hand-over starts no build, and the Igor asks its question once, as where nobody
  handed the item over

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

#### Scenario: A Bot account's reply leaves the item deferred

- **WHEN** a `Bot` account with write access replies on the item
- **THEN** the item is not worked

### Requirement: Neither a stop nor an edit restarts an item whose spec merged unapproved

Where the Igor has asked on an item whether to build its merged specification, a comment that
`work-claiming` reads as a stop SHALL stop the item as `work-claiming` stops any item, from
whoever may stop one there, and SHALL NOT count as the reply that starts the build. An edit to
the item's title or body SHALL NOT restart it. An edit to its labels SHALL restart it only where
it is the hand-over that *A hand-over is the go for a spec merged unapproved* counts.

#### Scenario: A reply that is a stop starts no build

- **WHEN** a person with write access replies on the item with a comment that opens with "stop"
- **THEN** no phase two starts, and the item is not worked while the stop stands

#### Scenario: An edit to the item leaves it deferred

- **WHEN** someone edits the item's title or body after the question, or changes a label
  that is not the hand-over to the Igor, and nobody has replied
- **THEN** the item is not worked, and the Igor posts nothing more

### Requirement: An artifact is at phase one until phase two has published on it

Phase two has published on an artifact once one of the pull request's own commits, those on
its branch and not on its base, carries the worker's answer the loop records. An Igor's own
two-phase artifact SHALL be at phase one until then, whatever paths it changes, and past
phase one from then; a phase-two artifact is one past phase one. The phase SHALL NOT be read
from the title, from the artifact's changed paths, or from the Igor's own records, which are
a cache.

#### Scenario: A tidied title does not change the phase

- **WHEN** a person removes the specification marker from a phase-one artifact's title
- **THEN** the artifact is still at phase one

#### Scenario: The branch sets the phase where the Igor's own record disagrees

- **WHEN** the Igor's record of an artifact, on the branch where it keeps its own state, says
  the artifact is past phase one, and no commit on the artifact's branch carries a recorded
  answer
- **THEN** the artifact is at phase one

#### Scenario: A person's code push leaves the artifact at phase one

- **WHEN** a person pushes a change under `src/` onto a phase-one artifact's branch
- **THEN** the artifact is still at phase one, and holds another path

### Requirement: A specification that holds other paths is still a specification

A phase-one artifact holds other paths where the changes on its branch since the branch left
its base include a path outside the specification path. Every requirement for a phase-one artifact
SHALL apply to it: a change request gets a revision confined to the specification, a mention
gets work that changes only the specification, and its merge is the merge of a phase-one
artifact, approved or not. Only an approval of it while it is open is treated differently, by
the next requirement.

#### Scenario: A change request on a specification with a README fix writes no code

- **WHEN** a person has pushed a change to `README.md` onto the Igor's phase-one artifact, and
  a person with authority requests changes
- **THEN** the revision publishes only paths under the specification path

#### Scenario: A merged specification with a README fix is a merged specification

- **WHEN** a phase-one artifact that holds a change to `README.md` is merged carrying no
  actionable approval
- **THEN** the Igor asks on the item whether to build, as for any specification merged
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

An item's first run SHALL be a run on an item for which the Igor has opened no two-phase
artifact that is open or merged. One closed without merging SHALL NOT count, nor one opened
before a hand-over that followed the merge of the item's phase-two artifact.

#### Scenario: A closed specification does not end the first run

- **WHEN** the Igor's only pull request for an item was a phase-one artifact closed without
  merging
- **THEN** a run on that item is still a first run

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
App authored on a branch whose name `surface-adapter` matches to an item, for as long as the
`workflow` in effect for the role the Igor holds is `two-phase`. To no other pull request SHALL
it apply a requirement of this capability that speaks of a two-phase artifact.

#### Scenario: Another author's pull request is not a two-phase artifact

- **WHEN** a person opens a pull request that holds only an OpenSpec change and refers to an
  item of a two-phase role
- **THEN** the loop reads no phase from that pull request and resumes nothing on it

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

### Requirement: A resumed run claims the item and publishes on the same pull request

A revision and phase two SHALL take their claim on the item and not on the pull request,
because the item is where people look and where a stop is read. While the specification's pull
request is open, phase two SHALL open no second pull request.

#### Scenario: Phase two claims the item, not the pull request

- **WHEN** phase two starts on an approved artifact
- **THEN** the claim message is on the item and names the pull request being resumed, and no
  second pull request is opened

### Requirement: A resumed run commits onto the artifact's head

A revision and phase two SHALL build their commit on the head of the artifact's branch, carrying
the worker's removals as well as its edits.

#### Scenario: A resumed run carries a removal

- **WHEN** phase two's worker deletes a file that the artifact's branch holds
- **THEN** phase two's commit sits on the branch's head and removes that file

### Requirement: Each review request follows a consistency read

Before each review request, that is each time the Igor asks a person to review, at phase one, after each
revision and at phase two, the loop SHALL make sure spec-check's consistency read has covered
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

### Requirement: A read resumed with no run to go on from ends with a review request

Where a cycle resumes an artifact for a read and the artifact has no record, or its newest record is
closed or names a commit that is not on its branch, the cycle SHALL NOT go on as a run,
whatever *A pull request waiting for its read is resumed for the read* says. It
SHALL post no reply and take no step a run owes, and SHALL end as *A read that no run caused
is followed by a new review request* has it.

#### Scenario: A read made due by a merge, after a run that never pushed, answers nothing

- **WHEN** a revision's run was killed after its record and before its push, and a merge of
  the base then makes a read due on the artifact
- **THEN** the cycle that records the read posts no reply to the change request, and
  requests review as *A read that no run caused is followed by a new review request* has it

### Requirement: A run records what it still owes when it pushes its work

After its last check that it holds the claim and before it pushes its worker's work onto a
two-phase artifact, a run SHALL write in the execution log the commit it is about to push, its
kind (first run, revision, phase two or mention's run), the identifier of each review it
answers or mention it owes a reply, and, unless its transcript is withheld, each path it left out of the commit. The record SHALL hold none of the worker's prose and no person's
name: the transcript holds those.

#### Scenario: A revision's record names the change request it answers

- **WHEN** a revision's run pushes its worker's work
- **THEN** its record says that the run is a revision and holds the identifier of the change
  request it answers and the paths the run left out of its commit, and no login and no
  prose of the worker's

### Requirement: The review-request entry closes a run's record

Once a run has done its last step, it SHALL write the entry that *A request for review that
could not be made is made on a later cycle* describes, also where it asks nobody, and that
entry SHALL close the run's record. The last step is the review request; for a mention's run
it is the reply, or a request that follows the reply. A merge of the base SHALL write no
record. A run that loses its claim SHALL write none, and SHALL close one it has written.

#### Scenario: A run that asks nobody still closes its record

- **WHEN** a mention's run posts its reply, which is its last step, and requests no review
- **THEN** it writes the entry, naming nobody, and no later cycle finishes anything for it

#### Scenario: A run that loses its claim after writing its record closes the record

- **WHEN** a run has written its record and pushed, and then finds its claim lost
- **THEN** it closes the record, so no later cycle finishes that run, and the item waits for
  a person as `task-execution` has it

#### Scenario: A merge of the base leaves no record

- **WHEN** a cycle merges the base into the artifact's branch to keep it mergeable, with or
  without a worker resolving a conflict
- **THEN** no record is written, so no later cycle finishes anything for that merge

#### Scenario: A commit after a lost claim leaves no record

- **WHEN** a claim is lost during phase two and the loop commits what exists onto the artifact
- **THEN** no record is written, so no later cycle finishes anything for that commit, and the
  item waits for a person as `task-execution` has it

### Requirement: A review that a run's own commit ended is requested again

A commit that is not a clean merge of the base ends each review submitted before it. After a
run's push, the run or a later cycle may add a read's commit or the archive's. Where a
person whose review counts submitted a review since the push and such a commit ended it, the
run's review request SHALL also go to that person, and the body SHALL say that the commit
landed after their review. A mention's run, which requests no other review, SHALL make this request after
its reply.

#### Scenario: A change request overtaken by the archive is not lost

- **WHEN** a person whose review counts requested changes while a phase-two run waited to be
  finished, and the finishing cycle archived the change
- **THEN** that person is asked to review again and the body says why
- **AND** the change request, being no longer current, starts no revision; a new review of
  theirs is acted on as any review is

#### Scenario: A review submitted before the read's commit is not lost

- **WHEN** a person whose review counts, and who is not one of the role's reviewers, submits
  a review after a revision's push and before the commit that records the run's read
- **THEN** the run's review request goes to that person as well, and the body says that the
  read's commit landed after their review

#### Scenario: A mention's run asks only the reviewer whose review it ended

- **WHEN** such a review is submitted between a mention's run's push and its read's commit
- **THEN** the run requests review from that person and from nobody else

### Requirement: A resumed run takes the worker's text from the run's transcript

Before it writes its record, a run SHALL write its worker's transcript to the state branch
(`task-execution`, *Transcripts and outcomes are captured to the state branch*), and the
record SHALL name the state-branch commit holding it, or none where none is written. A cycle
that resumes the run for a read still due, or finishes it, SHALL take the worker's words for
the body and reply from that transcript and the paths left out of the commit from the
record, and write both as an unbroken run does.

#### Scenario: A run whose read waited for budget still writes the whole body and reply

- **WHEN** a revision's read was refused by the budget gate, and a later cycle resumes the
  run, records the read and goes on
- **THEN** the body holds the worker's summary and the read's findings, and the reply says
  what changed and names each path left out of the commit, as the unbroken run would have
  written them: the worker's words come from the transcript, and the paths from the record

#### Scenario: The text is published as the state branch holds it

- **WHEN** the transcript on the state branch holds a value in a redacted form, or withholds
  part of what the worker wrote
- **THEN** the cycle publishes the text in that form, and nothing the state branch does not
  hold

### Requirement: Without the transcript, a resumed run says that it was cut short

A cycle cannot read a run's transcript where the record names no commit for it, the commit
cannot be fetched, or it holds none or only a line saying the transcript was withheld. Such a
cycle SHALL put, ahead of all else a reader sees in a body that lacks the pushed commit the
record names, one line saying that the run ended before it finished the description, and add
no summary of the worker's. A reply it owes SHALL say that the run ended before it reported
what changed.

#### Scenario: A transcript that cannot be read leaves a reduced reply

- **WHEN** a revision's run was killed before its reply, and the later cycle cannot read the
  run's transcript
- **THEN** the reply names each change request it answers, says that the run ended before it
  reported what changed, and points to the commits on the pull request

#### Scenario: A withheld transcript counts as none

- **WHEN** the state-branch commit the record names holds, at the transcript's path, only a
  line saying that the transcript was withheld
- **THEN** the cycle takes no summary from it, writes the line for a run cut short, and its
  reply names no path left out of the commit: where a run's content is withheld from the
  state branch its paths are too, so the record of such a run holds none

#### Scenario: A mention gets the same reduced reply

- **WHEN** a mention's run was killed before its reply, and the later cycle cannot read the
  run's transcript
- **THEN** the reply to the mention says that the run ended before it reported what changed,
  and points to the commits

### Requirement: A run that cannot write its transcript or its record does not push

A run SHALL NOT push its worker's work where the write of that worker's transcript or of its
record to the state branch has failed. A transcript that a rule in force keeps off the state
branch is not a failed write. A run whose write failed has failed before it published, and
the Igor SHALL post the handoff it posts for such a run.

#### Scenario: A state branch that refuses the record stops the push

- **WHEN** a revision's worker has finished, and the state branch refuses the write of the
  run's record for want of a permission
- **THEN** the run pushes nothing, the Igor posts on the item the handoff it posts for a run
  that fails before it publishes, and the item is deferred until that handoff is
  answered
- **AND** no work is on the branch that a record does not cover

### Requirement: An item whose run could not write its record is deferred

Where the write, before its push, of a run's transcript or record failed at once under
*A state-branch write that lost a race is made again*, and the run's handoff was posted, the Igor SHALL defer the item as a handed-back
item is deferred, until that handoff is answered by what `work-triage` counts as an
answer. This holds whatever `work-triage` says of a failure caused by the Igor's own
setup. Without a posted handoff the item SHALL stay a candidate.

#### Scenario: A handoff that could not be posted defers nothing

- **WHEN** the state branch refuses a run's record for want of a permission, and the post
  of the handoff fails too
- **THEN** the item is not deferred, and a later cycle takes it as a candidate

### Requirement: A record write that failed after its last try defers nothing

Where the write of a run's transcript or record failed only after its last try, the run
SHALL push nothing and the Igor SHALL post the handoff it posts where the item will be
tried again. The Igor SHALL NOT defer the item, whatever `work-triage` says of an item handed
back. For a mention's run, that handoff SHALL link no mention, whatever `directed-interaction`
says of a mention's run that ends with its reply.

#### Scenario: Four lost races cost the run and not the item

- **WHEN** the write of a run's record is refused on each of its four tries because other
  writers moved the state branch
- **THEN** the run pushes nothing, the Igor posts the handoff, which says the item will be
  tried again, the item is not deferred, and a later cycle takes it again

#### Scenario: A mention whose run lost its record's write is answered by a later cycle

- **WHEN** a mention's run has its record's write refused on each of its four tries because
  other writers moved the state branch
- **THEN** the handoff links no mention and says the item will be tried again, and a later
  cycle runs for the mention and answers it

### Requirement: A refused state-branch write stops the role's new runs

Where the state branch refused a write this capability makes, for a reason that *A
state-branch write that lost a race is made again* does not retry, the process making it
SHALL make one write each cycle to test the branch, and until one lands SHALL start no first
run, phase two, revision, mention's run or worker resolving a catch-up's conflict. It SHALL
keep this stop in memory, so a restart drops it, and SHALL log, each cycle, that the role is
stopped in that process, why, and what lifts it.

#### Scenario: The second item does not cost a worker run

- **WHEN** the state branch refuses a run's record for want of a permission, and the role
  has another item it would take
- **THEN** the process starts no run on that item, and the summary it logs for the cycle
  says that the role is stopped because the state branch refuses writes, and that the
  stop lifts when the process's test write lands

#### Scenario: A finish goes on under the stop and a revision does not

- **WHEN** a role is stopped in that way, one of its pull requests has a run to finish that
  owes more than the entry that closes its record, and
  another has a change request that would start a revision
- **THEN** the process finishes the first run, and starts no worker on the second

#### Scenario: A test write that lands lifts the stop

- **WHEN** a role is stopped in that way, and the test write the process makes on a later
  cycle lands
- **THEN** the role takes items again from that cycle on

### Requirement: The stop's test write is a write the process owes

The test write of *A refused state-branch write stops the role's new runs* SHALL be the
entry that closes the record of a run that owes nothing else, the oldest where there are
several, else the write to the state
branch of a deferral the process holds in memory, else a log row of its own that records the stop. A finishing resume
that owes nothing but that closing entry SHALL NOT start while the stop stands, since the
test write makes the entry.

#### Scenario: An owed closing entry is the test write

- **WHEN** a role is stopped in that way, and a run's record still lacks only its closing
  entry
- **THEN** the process starts no finishing resume for that run, and makes the closing entry
  as its test write

### Requirement: A role stopped by a refused write is paused for its mentions

Under `directed-interaction`'s *A mention waiting while its role is paused is told so*, the
stop of *A refused state-branch write stops the role's new runs* SHALL give as its cause
that the state branch refuses writes, and that an answer follows the fix.

#### Scenario: A mention during the stop is told the state branch refuses writes

- **WHEN** a role is stopped in that way, and a person with write access mentions the Igor
  on one of its pull requests
- **THEN** the reply that the role is paused gives as its cause that the state branch is
  refusing writes, and says that the Igor answers once that is fixed

### Requirement: An item the stop kept from starting holds its watermark back

While the stop of *A refused state-branch write stops the role's new runs* stands, the process SHALL make no model call for triage, and SHALL
leave each candidate that reaches the model stage untriaged with the stop as the reason,
which holds its source's watermark as `work-triage` has it. An item that triage chose
but had not started when the stop was set SHALL hold its watermark as an item that a
cycle chose and did not take holds it, whether or not `work-discovery` lists that
cause.

#### Scenario: Candidates under the stop cost no triage call

- **WHEN** a role is stopped, and a source has two candidates the role has not seen
- **THEN** no model call is made about either, and the source's watermark stays at or
  before them

#### Scenario: The watermark does not pass an item the stop held back

- **WHEN** a role is stopped, triage chose an item the cycle did not start, and the state
  branch then takes writes again
- **THEN** the source's watermark stays at or before that item, and a later cycle takes it

### Requirement: An item whose handoff could not be posted holds its watermark back

Where a run pushed nothing because the write of its transcript or record failed, at once or
after its last try, and its handoff could not be posted, the watermark of the item's source SHALL NOT pass
the item until a later cycle takes it up as a candidate, as `work-discovery` has for an item a
cycle chose and did not take, whether or not `work-discovery` lists such a failure among its
causes.

#### Scenario: An item whose handoff could not be posted is offered again

- **WHEN** a run's record was refused for want of a permission, the post of its handoff
  failed too, and the state branch later takes writes again
- **THEN** the source's watermark has not passed that item, and a later cycle takes it

#### Scenario: An item whose run lost its races and could not post its handoff keeps its place

- **WHEN** a run's record write failed after its last try, and the post of its handoff
  got no answer from the code host
- **THEN** the cycle does not move the source's watermark past that item

### Requirement: A resumed item whose handoff could not be posted holds its watermark back too

*An item whose handoff could not be posted holds its watermark back* SHALL hold the watermark
for an item resumed for a revision or phase two as for any other, though *A resumed item
passes the stop gate and the deferral gate* has a resumed item hold no watermark back.

#### Scenario: A revision whose record and handoff both failed keeps its place

- **WHEN** a revision's record write failed after its last try, and the post of its handoff
  failed too
- **THEN** the cycle does not move the source's watermark past that item

### Requirement: A deferral that cannot be written is kept in memory

Where the record of an item's deferral under *An item whose run could not write its record
is deferred* cannot be written to the state branch, the process that ran the item SHALL keep
that deferral record in memory, SHALL act on it as on a written one whatever `work-triage`
says of a record that is missing, and SHALL write it on the first later cycle in which a
write to the state branch lands. Nothing here keeps another process, or a
single cycle started by hand, from running the item once more.

#### Scenario: The deferral survives a state branch that still refuses writes

- **WHEN** the state branch refuses a run's record for want of a permission, the handoff is
  posted, and the write that
  would record the item as handed back is refused too
- **THEN** that process keeps the deferral record in memory, and does not take the item
  again until the handoff is answered

#### Scenario: A deferral kept in memory is written once the branch takes writes

- **WHEN** a process holds such a deferral record in memory, and a later write of its to the state
  branch lands
- **THEN** it writes the deferral record in that cycle, so that a restart no longer loses it

### Requirement: A state-branch write that lost a race is made again

A write a run or a later cycle makes to the state branch under this capability, refused
because the branch or file moved, or met by no answer, a timeout, a server
error or a rate limit, SHALL be made again on what the branch then holds, at most three more
times, and fails when the last fares the same. A write refused for another reason fails at
once. Where a failed write closes or adds to a written record, the cycle SHALL end,
releasing its claim, and a later cycle SHALL finish the run.

#### Scenario: A write that lost a race is made again

- **WHEN** the write of a run's record is refused because another process moved the state
  branch first
- **THEN** the run writes the record again on what the branch then holds, and pushes its
  work once that write lands

#### Scenario: A write refused on its last try has failed

- **WHEN** the write of a run's record is refused because the state branch moved, and each
  of the three further tries is refused for the same reason
- **THEN** the write has failed, and the run pushes nothing

#### Scenario: A write met by a server error is made again

- **WHEN** the write of a run's record gets a server error from the code host
- **THEN** the run reads the branch again, and makes the write again where the branch does
  not already hold it

#### Scenario: A closing entry whose write fails leaves the run to a later cycle

- **WHEN** a run has pushed and requested review, and the write of the entry that closes
  its record is refused for want of a permission
- **THEN** the cycle ends and releases its claim, the process starts no new worker's run
  until a test write of its lands, and a later cycle finishes the run

#### Scenario: An entry that closes a record is written again too

- **WHEN** the write of the entry that closes a run's record is refused because another
  process moved the state branch first
- **THEN** the cycle writes the entry again on what the branch then holds

### Requirement: A write is not made twice, and a long rate limit ends its tries

Before a write is made again under *A state-branch write that lost a race is made again*, the branch SHALL be read, and the write SHALL
count as landed where the branch already holds what it would store. Where a rate limit
names a wait of over a minute, no further try SHALL be made, and the write has failed as
after its last try.

#### Scenario: An unanswered write that landed is not written a second time

- **WHEN** the code host gives no answer to the write of a run's record, and the branch,
  read again, holds that record
- **THEN** the run makes no second write and goes on to its push

#### Scenario: A rate limit of ten minutes ends the tries

- **WHEN** the write of a run's record meets a rate limit that names a wait of ten minutes
- **THEN** no further try is made, the run pushes nothing, the Igor posts the handoff that
  says the item will be tried again, and nothing is deferred

### Requirement: A read's report is written to the state branch

Before a consistency read's commit, the loop SHALL write the read's report to the state
branch: the findings, each cited issue the read was not given, and how many pull requests
were left out and why. A rule in force that redacts a transcript, or keeps one off the
state branch, SHALL apply to the report too. The read's commit SHALL name the state-branch commit that holds the report, or none
where no report was written. A failed write SHALL NOT stop the read's
commit.

#### Scenario: A report that a rule keeps off the state branch is named by no commit

- **WHEN** a rule in force keeps a run's transcript off the state branch, and the read's run
  has ended
- **THEN** the loop writes no report to the state branch, and the read's commit names none
- **AND** where a later cycle finishes the run, its body says that the read's findings are
  not shown

#### Scenario: A report is redacted as a transcript is

- **WHEN** a rule in force redacts a value from a run's transcript on its way to the state
  branch, and the read's findings quote that value
- **THEN** the report on the state branch holds the value in its redacted form, and so does
  a body a later cycle builds from the report

#### Scenario: A report whose write fails does not stop the read

- **WHEN** the read's run has ended, and the write of its report to the state branch fails
- **THEN** the loop makes the read's commit, which names no report, and the run goes on

### Requirement: A cycle that resumes or finishes a run takes each read's findings from its report

A cycle that resumes or finishes a run SHALL write what the body says of each read since the
record's commit from that read's report, except for a read it made itself, and SHALL say in
the body which reads it could not show. A body that opens with the line for a run cut short
SHALL hold both as well.

#### Scenario: A run killed between its read and its body still shows the findings

- **WHEN** a run was killed after the commit that records its read and before its last body
- **THEN** the later cycle makes no read, takes the findings, the issues not given and the
  counts from the read's report on the state branch, and writes them into the body as the
  unbroken run would have

#### Scenario: A body that opens with the line for a run cut short still shows the findings

- **WHEN** a later cycle finishes a run whose transcript it cannot read, and the report of
  the run's read can be read
- **THEN** the body opens with the line for a run cut short, and holds the read's findings
  from the report beneath it

#### Scenario: A resuming cycle shows an earlier read's findings from its report

- **WHEN** a phase-two run recorded its first read and was refused its read after the
  archive, and a later cycle resumes it for that read
- **THEN** the body holds the first read's findings from its report, and the second read's
  from the cycle that made it

#### Scenario: A report that cannot be read is said to be missing

- **WHEN** the read's commit names no report, or the later cycle cannot fetch the
  state-branch commit it names

- **THEN** the body says that a consistency read ran, and that its findings and what it was
  not given are not shown

### Requirement: The steps that follow a mention's run are answering too

Every model call the loop makes for a mention's run, where `directed-interaction` counts that
run as answering, from its consistency read until the entry that closes its record, SHALL count as
answering that mention for
`directed-interaction`'s two bounds on what answering mentions may spend,
`conversation_share` and `requester_share`.

#### Scenario: A read after a mention's run is refused once the requester's bound is spent

- **WHEN** a mention's run pushed its edit, and answering for that requester has spent what
  `requester_share` allows before the read's run starts
- **THEN** the read's run is not started in that cycle

#### Scenario: A pickup's read is not bounded by the shares

- **WHEN** a mention asks the Igor to work an open issue that has no work in flight (a pickup, which `directed-interaction` does not count as
  answering; here the run is a first run), and answering for that requester has spent what `requester_share` allows
- **THEN** the read after that run's push is put to the budget gate as any run's read, and
  neither share refuses it

### Requirement: A mention whose read waits for a share is told that it waits

Where `conversation_share` or `requester_share` refuses the read of a mention's run, in
that run or on a cycle that would resume it, the Igor SHALL give the mention the reply
`directed-interaction` gives one that waits for that share, under the same conditions, save
that only a reply posted since the run's push counts as already given. It SHALL run the
read once the share allows it. That reply leaves the mention unanswered.

#### Scenario: A mention whose read the requester's bound refuses is told that it waits

- **WHEN** a mention's run pushed its edit, and `requester_share` is spent for that requester
  before the read's run starts
- **THEN** the Igor releases its claim and replies, linking the mention, that the answer
  waits for the share, unless such a reply, posted since the run's push, already links it
- **AND** a later cycle runs the read once the share allows it, and then posts the reply
  that answers the mention

#### Scenario: A mention is told of a share's refusal met on a resume

- **WHEN** a mention's run ended with its read refused for spent seats, and on a later
  cycle `requester_share` refuses the read before the resume claims the item
- **THEN** the Igor claims nothing and replies, linking the mention, that the answer waits
  for the share, unless a reply about the share, posted since the run's push, already links it

### Requirement: A share that refuses a mention's archive step does not make it wait

Where `conversation_share` or `requester_share` refuses the archive step of a mention's
run, the run SHALL go on with the change unarchived, and the Igor SHALL post no reply that
tells the mention anything waits for that share.

#### Scenario: A refused archive step after a mention's run does not wait

- **WHEN** a mention's run on an artifact past phase one has its read recorded, and one of
  the two shares refuses its archive step
- **THEN** the run goes on with the change unarchived, and no reply says that anything waits

### Requirement: A read that a mention's bounds admit is admitted with its fix round

`conversation_share` and `requester_share` SHALL NOT refuse the fix round of a read they
admitted for a mention's run, the read that follows that fix round, or the call of a step
that a change in force puts before the push of a commit such a read or fix round makes, whatever
`directed-interaction` says of the most that answering may spend. Their spend SHALL still count
against both shares.

#### Scenario: A fix round follows its read though the requester's bound is then spent

- **WHEN** `requester_share` admits the read of a mention's run, the read reports findings,
  and that read's spend uses up what the bound allows
- **THEN** the fix round and the read after it run all the same, and their spend counts
  against the bound
- **AND** the read is kept: no later cycle makes it again

#### Scenario: A step before the read's commit is not refused by the requester's bound

- **WHEN** a change in force puts a step before the push of a read's commit, `requester_share`
  admitted the read of a mention's run, and the read's spend used up what the bound allows
- **THEN** the step's call runs all the same, and the read's commit is pushed

### Requirement: A read that a seat admits is admitted with its fix round

Where the budget gate admits a consistency read on a seat, it SHALL choose a seat for that
read's fix round, and for the read after it, as for any call. Where it chooses none, and
the read's seat is refused only for a reserve or for the role's `budget_share`, it SHALL
admit them on the read's seat, as `seat-budget`'s *A call admitted with the run before it
may spend into the reserve* has it. A seat another rule passes over or stops, such as one
at 100% of a window, SHALL still refuse them.

#### Scenario: A fix round follows its read though the seat's headroom is then spent

- **WHEN** the gate admits a read on a seat, the read reports findings, and the gate then
  chooses no seat, the read's seat being refused only for a reserve
- **THEN** the fix round and the read after it run on that seat all the same
- **AND** the read is not discarded and made again on a later cycle

#### Scenario: A seat at its limit still refuses the fix round

- **WHEN** the gate admits a read on a seat, and the seat's usage, as observed before the
  fix round, is at 100% of a window
- **THEN** the gate refuses the fix round on that seat, and the attempt is discarded and
  made again on a later cycle, as *A read the budget does not admit waits, with nothing
  posted* has it

### Requirement: A mention whose read waits for a seat is told when one returns

Where the read of a mention's run is refused for want of a seat, as `directed-interaction`'s
*A mention waiting for a seat is told when one returns* defines that, in the run or on a later
cycle, the Igor SHALL give the mention that requirement's reply under its
conditions, though only a reply since the run's push counts as already given. That reply
does not answer the mention.

#### Scenario: A mention whose read waits for a seat is told the hour

- **WHEN** a mention's run pushed its edit, and the budget gate refuses the read because
  every seat of the role is spent
- **THEN** the Igor replies, linking the mention, with the hour a seat is back, unless such a reply, posted since the run's push, already links it
- **AND** the mention still counts as one a worker is acting on, and its answer is posted
  once a later cycle has recorded the read

#### Scenario: A mention told that it waited before its run is told again after the push

- **WHEN** a mention got the reply with the hour a seat is back before its run started, the
  run then pushed its edit, and the budget gate refuses the read because every seat is spent
- **THEN** the Igor replies again, linking the mention, with the hour a seat is back, and
  posts no further such reply before another push

### Requirement: A mention whose read a seat and a share both refuse gets one reply

Where *A mention whose read waits for a seat is told when one returns* applies and
`requester_share` or `conversation_share` refuses the read too, the Igor SHALL give the seat
reply where `directed-interaction` gives one, and the share's reply only where `directed-interaction`
gives no seat reply because it has no hour to give, as for a spent `budget_share`, whatever *A mention whose read
waits for a share is told that it waits* says. Neither reply answers the mention.

#### Scenario: A seat and a share that both refuse give the seat's reply

- **WHEN** a mention's run pushed its edit, every seat of the role is spent, and
  `requester_share` is spent for that requester too
- **THEN** the Igor's reply gives the hour a seat is back, and no reply about the share is
  posted in that cycle

#### Scenario: A spent budget share and a spent requester share give the share's reply

- **WHEN** a mention's run pushed its edit, the role has spent its `budget_share`, which
  `directed-interaction` counts as want of a seat but gives no seat reply for, and `requester_share` is spent for that
  requester too
- **THEN** the Igor gives the reply for the requester's share, so the mention is told it waits

### Requirement: Text that must pass a step is passed before the push and stored

Where a change in force gives a role's publishing a step that can refuse text before it is
published, a run SHALL pass its description and reply through that step before it writes
its record, and SHALL store the passed texts on the state branch with its transcript, under
every rule for a transcript there. A cycle that resumes or finishes the run SHALL
publish the stored texts, not the transcript's words, after the check the same change gives
for a stored text, and SHALL run no such step.

#### Scenario: A later cycle publishes the stored texts and runs no step

- **WHEN** the role's publishing has such a step, and a run stored its passed description
  and reply and was killed after its push
- **THEN** the cycle that finishes the run checks the stored texts and publishes them as the
  body's description and the reply, and makes no model call for them

#### Scenario: A role with no such step publishes the transcript's words

- **WHEN** the role's publishing has no step that a worker's words must pass
- **THEN** a later cycle takes the description and the reply from the transcript, as *A
  resumed run takes the worker's text from the run's transcript* has it

### Requirement: A run whose text its step refuses has failed before it published

Where such a step refuses a run's description or its reply and allows no further try, or
cannot be run, the run SHALL store neither text, SHALL NOT write the record of *A run
records what it still owes when it pushes its work*, and SHALL push nothing. It SHALL write its
transcript and its outcome as any failed run does. Where its handoff was posted, the Igor
SHALL defer the item as *An item whose run could not write its record is deferred* has it.

#### Scenario: A step that cannot be run stops the push

- **WHEN** a revision's worker has finished, and the role's step cannot be run
- **THEN** the run pushes nothing, the item gets the handoff of a run that fails before it
  publishes, and the item is deferred until that handoff is answered

#### Scenario: A reply the step refuses stops the push

- **WHEN** a revision's worker has finished, and the role's step refuses the reply with no
  further try allowed
- **THEN** the run stores neither text, writes no record of what it owes and pushes
  nothing, its transcript is written as a failed run's is, the item gets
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
- **THEN** the run stores the first work's texts, writes its record and pushes the first
  work's commit alone

#### Scenario: A refused text of the first work stops the second start

- **WHEN** the step refuses the first work's description with no further try allowed
- **THEN** the worker is not started again, and the run has failed before it published

### Requirement: A step's calls are admitted with the worker's run

Where the budget gate admitted a worker's run, and a step that a change in force puts
between that worker's end and the push of its commit then makes a model call, the gate SHALL
admit the call as *A read that a seat admits is admitted with its fix round* has a fix round
admitted, with the seat the worker's latest start ran on in place of the read's seat. The
read's run, a fix round and an archive step count as workers here.

#### Scenario: A step runs though the worker used up the seat's headroom

- **WHEN** a worker's run has ended, the role's only seat is then refused only for a
  reserve, and the role's step makes a model call for the run's description
- **THEN** the gate admits the call on that seat, and the run goes on to its push

#### Scenario: A step after the read that follows a fix round runs on that read's seat

- **WHEN** a change in force puts a step before the push of a read's commit, the read made
  after a fix round has ended on a seat, and the gate then chooses no seat, that seat being
  refused only for a reserve
- **THEN** the gate admits the step's call on that seat, and the read's commit is pushed

### Requirement: A step the gate still refuses costs the run and not the item

Where the budget gate still refuses a step's call between a worker's end and its commit's
push, or a seat's limit cuts the call off, the step SHALL count neither as refusing a
text nor as one that cannot be run. Where an earlier work of the run passed its
step, the run SHALL push that work alone and post no handoff. Otherwise it SHALL push
nothing and end as if the gate had refused the worker before the step, with no deferral;
after a read or fix round, as a refusal of that read or fix round.

#### Scenario: A seat at its limit during the step defers nothing

- **WHEN** a worker's run has ended, and the gate refuses the step's call because the seat
  is at 100% of a window
- **THEN** the run pushes nothing, its handoff states when the seat is back, nothing is
  deferred, and a cycle after the window resets takes the item

#### Scenario: A gate refusal during the second work's step leaves the first work published

- **WHEN** a run's worker ran twice, the step passed the first work's texts, and the gate
  refuses a call of the step for the second work because the seat is at 100% of a window
- **THEN** the run pushes the first work's commit with its passed texts and nothing of
  the second work, and posts no handoff on the item

#### Scenario: A refused call after a read ends as a refused read does

- **WHEN** a change in force puts a step before the push of a read's commit, the read made
  after a fix round has ended, and the gate refuses a call of that step because the seat is
  at 100% of a window
- **THEN** the read and its pending commit are discarded and nothing is posted, as *A read
  the budget does not admit waits, with nothing posted* has it for a refused read

### Requirement: A step that a stop or a lost claim ends has not refused the text

Where a person's stop or the loss of the run's claim ends such a step before it has passed
or refused a text, the step SHALL count neither as one that refused the text nor as one that cannot be
run, and the run SHALL go on as the rule for that stop or that lost claim has it.

#### Scenario: A claim lost during the step takes the lost-claim path

- **WHEN** a run's step is passing its description, and the run's claim is found lost
- **THEN** the run goes on as its rule for a lost claim has it, with that rule's message,
  and the handoff and the deferral of *A run whose text its step refuses has failed
  before it published* do not happen

### Requirement: With a step that can refuse text, the stored-text rules alone decide description and reply

Where a role's publishing has a step that can refuse text, *Without the transcript, a
resumed run says that it was cut short* SHALL NOT apply to the description or to the reply.
*Text that must pass a step is passed before the push and stored* and *A stored text that is
missing or fails its check is replaced by a line* decide them, whether or not the transcript
can be read.

#### Scenario: An unreadable transcript does not add the cut-short line for a role with a step

- **WHEN** a role's publishing has such a step, and a later cycle can read neither the
  run's transcript nor its stored texts
- **THEN** the body carries the line saying that the description could not be published,
  and not the line for a run cut short

### Requirement: A stored text that is missing or fails its check is replaced by a line

Where a role's publishing has a step that can refuse text, and a cycle that resumes or
finishes a run finds no stored text, one that a rule in force kept off the state branch, or one that
fails its check, it SHALL
write in that text's place a line saying that the text could not be published, SHALL NOT
publish the transcript's words there, and SHALL go on. Where an open stuck condition says
that something the check needs is broken, such a cycle SHALL NOT try the check and SHALL
write that line.

#### Scenario: A stored text that a rule kept off the state branch is replaced by the line

- **WHEN** a role's publishing has such a step, a rule in force kept a run's content off the
  state branch, and a later cycle finishes the run
- **THEN** the cycle writes the line in place of the description and of the reply, and
  publishes none of the transcript's words

#### Scenario: A body whose text passed its check is kept when the reply's text does not

- **WHEN** a later cycle wrote the body from its stored text, and the stored reply then
  fails its check
- **THEN** the cycle leaves the body, posts the line as its reply, goes on to its review
  request, and closes the record

#### Scenario: A finish under a condition that says the check is broken writes the line

- **WHEN** a cycle finishes a run while a stuck condition on the instance is open, and the
  condition says that a tool the check of a stored text runs is broken
- **THEN** the cycle does not try the check, writes the line in place of each stored text,
  and goes on to its review request

### Requirement: A run's last body says which push it covers

The last body a run writes, after its read where one is due, SHALL carry as its first line,
in an HTML comment, the commit its record names. The body a first run opens its pull request
with SHALL carry none. A cycle that resumes or finishes a run SHALL count the body as
written only where it carries that commit, SHALL carry it in any body it writes, and SHALL
take no archive step once the body is written. A resuming cycle whose own read ran SHALL
write the body again.

#### Scenario: A read made due after the last body gets its findings into the body

- **WHEN** a run wrote its last body and was killed before its review request, and a merge
  of the base then makes a read due
- **THEN** the cycle that resumes the run for that read takes no archive step, and writes
  the body again so that it holds that read's findings

#### Scenario: The opening body of a first run does not count as its last

- **WHEN** a first run opened its pull request, and was killed after its read was recorded
  and before it wrote the read's findings into the body
- **THEN** the body carries no commit of a record, and the later cycle treats the body as not
  yet written

#### Scenario: A change left unarchived by its run is not archived by the finish

- **WHEN** the budget gate refused a phase-two run's archive step, the run wrote its last
  body, which says that the change is still open, and it was killed before its review request
- **THEN** the later cycle takes no archive step, so the body stays true, and requests review
  with the change unarchived

#### Scenario: A mention's run that commits writes a last body too

- **WHEN** a mention's run commits onto the artifact
- **THEN** it rewrites the body as a revision that commits does, and that body carries the
  record's commit

### Requirement: A run that ended between its read and its review request is finished later

Before it acts on any review of it, the loop SHALL resume an open two-phase pull request of
the Igor's own on which no read is due and whose newest record of *A run records what it still
owes when it pushes its work* is open and names a commit on its branch. It SHALL claim the
item as a worker's run does and repeat no worker's work. It SHALL take each step of a run of
the record's kind that the artifact does not show as done, finding by the record's
identifiers whom to ask and what to answer.

#### Scenario: A record whose commit was never pushed finishes nothing

- **WHEN** a run was killed after it wrote its record and before its push, so that the commit
  the record names is not on the artifact's branch
- **THEN** no cycle finishes that run, nothing is posted for it, and the item is taken again
  as it would be had the run never started

#### Scenario: A phase-one run killed after its read is finished by a later cycle

- **WHEN** phase one's run recorded its read and its process was killed before it marked the
  pull request ready
- **THEN** a later cycle claims the item, marks the pull request ready where the role's `allow`
  lists `pr`, requests review from the role's reviewers with authority, and writes the
  review-request entry
- **AND** it starts no worker run and no read

#### Scenario: At phase two the archive step and the new body come first

- **WHEN** phase two's run was killed after its read was recorded and before the archive
  step, and the worker's recorded answer is that every requirement is met
- **THEN** the later cycle runs the archive step, replaces the title and body as phase two
  does, with the worker's summary taken from the run's transcript, and then requests review

#### Scenario: A revision that was cut short still answers its change request

- **WHEN** a revision's run was killed after its read was recorded and before its reply
- **THEN** the later cycle looks up each change request by the identifier in the record,
  posts the reply that names them, and asks each one's author to review again

#### Scenario: A reply already posted is not posted twice

- **WHEN** a revision's run was killed after it posted its reply and before its review request
- **THEN** the later cycle finds that reply on the artifact, posts none, and asks the change
  request's author to review again

#### Scenario: A mention's run that was cut short gets its reply and no reviewers' request

- **WHEN** a mention's run was killed after its read was recorded and before its reply
- **THEN** the later cycle replies to the mention the record identifies, unless the item
  shows a handoff that already answered it or a stop that `directed-interaction` counts as
  dealing with it, and requests no review from the role's reviewers

#### Scenario: Without the transcript, the body opens by saying that the run was cut short

- **WHEN** a run of any kind was killed before its last body, so that the body does not carry
  the commit the run's record names, and the later cycle cannot read the run's transcript
- **THEN** the later cycle puts first among the body's visible lines a line that says the run that last pushed
  ended before it finished this description, so the description may not cover that push
- **AND** at phase two that line stands above the body the cycle rebuilds, which holds no
  summary of the worker's; for the other kinds it stands above the body as it was

#### Scenario: A body the run had already written is left as it is

- **WHEN** a run was killed after its last body and before its review request
- **THEN** the later cycle finds in the body the commit the record names, and changes nothing
  in the body
- **AND** it carries no line of *Where the code host offers no draft, the pull request opens
  ready and unreviewed*

#### Scenario: A run whose push made no read due is finished the same way

- **WHEN** a revision's worker changed only code, so that its push made no read due, and its
  process was killed before the review request
- **THEN** a later cycle claims the item and does what the run had left to do, with no read
  between

#### Scenario: A review that arrived meanwhile waits for the finish

- **WHEN** an artifact has an open record and no read due, a person with authority has
  requested changes on it since the run was killed, and the finish archives nothing, so that
  it adds no commit and the review stays current
- **THEN** the cycle finishes the killed run first, and the change request starts its
  revision on a later cycle

#### Scenario: A review that the finish's commit ended is asked for again

- **WHEN** a phase-two run was killed before its archive step, a person whose review counts
  has requested changes since the run's push, and the later cycle's archive step adds a commit
- **THEN** the cycle requests review from that person as well as from those the run was to
  ask, and the body says that the archive's commit landed after their review

#### Scenario: A commit that no open record covers starts nothing

- **WHEN** the newest commit on the artifact is a person's push, or the merge of the base
  that keeps the artifact mergeable, and every record of a run on it is closed
- **THEN** no cycle resumes the artifact under this requirement

#### Scenario: A pull request opened before the role was two-phase is left alone

- **WHEN** an own open pull request has no such record, because the run that opened it wrote
  none
- **THEN** no cycle resumes it under this requirement

### Requirement: The worker's work is pushed before its read

Before the read, the loop SHALL commit and push the worker's work, and SHALL request no review
with that push. Where the push opens the pull request, the loop SHALL open it as a draft where the code
host offers one, whatever the role's `allow` lists. Once no read is due for the run, because its
read is recorded or its push made none due, the loop SHALL mark a draft it opened ready where
`allow` lists `pr`, and review SHALL be requested (*Review is requested only from those whose
review counts*).

#### Scenario: The pull request exists before its first read

- **WHEN** phase one's worker has finished and no read has run
- **THEN** the loop opens the pull request as a draft, with the worker's commit, and requests no
  review until the read is recorded

#### Scenario: A recorded read marks the pull request ready

- **WHEN** a first run's read is recorded, and the role's `allow` lists `pr`
- **THEN** the loop marks the pull request ready for review and requests review

#### Scenario: A role that opens only drafts keeps its draft

- **WHEN** a first run's read is recorded, and the role's `allow` lists `draft-pr` and not `pr`
- **THEN** the pull request stays a draft, and review is requested on it

### Requirement: Where the code host offers no draft, the pull request opens ready and unreviewed

Where the code host refuses a draft because the repository offers none, and the role's
`allow` lists `pr`, the loop SHALL open the pull request ready, with a line saying that its consistency read has not run placed first in its body, ahead of
the notice that it is specification only where there is one, and SHALL request no review
while a read is due. The cycle that requests review SHALL first remove that line.

#### Scenario: A repository without drafts gets a ready pull request that nobody is asked to review yet

- **WHEN** phase one's worker has finished, the role's `allow` lists `pr`, and the code host
  refuses a draft because the repository offers none
- **THEN** the loop opens the pull request ready, its body opening with the line that says its
  consistency read has not run, and requests no review
- **AND** once the read is recorded, the loop removes that line and requests review

### Requirement: A role that may open only drafts hands off where the host offers none

Where the code host refuses a draft because the repository offers none, and the role's
`allow` lists `draft-pr` and not `pr`, the loop SHALL open no pull request, and the Igor SHALL
hand off on the item, saying that the repository offers no draft pull requests and naming the
pushed branch. The loop SHALL record the handoff under the cure key `role:<role>:drafts`, and the repository with it.

#### Scenario: A role that may open only drafts hands off where there are none

- **WHEN** the role's `allow` lists `draft-pr` and not `pr`, and the code host refuses a draft
  because the repository offers none
- **THEN** no pull request is opened, and the Igor hands off on the item, saying that the
  repository offers no draft pull requests and naming the branch it pushed
- **AND** the handoff is recorded under the cure key that names the role, together with the
  repository's name

### Requirement: A stop or a lost claim after the worker's push ends the run where it stands

Where a stop is said, or the claim is lost, after the loop pushed a worker's work and before
the review request, the loop SHALL end the read, the fix round or the archive step then running,
SHALL discard that step's changes, SHALL add no commit and SHALL request no review. The commit
already pushed SHALL stay on the branch. After a lost claim, execution SHALL leave the message
on the item that `task-execution` has a lost claim leave, naming that commit.

#### Scenario: A stop during the read leaves the pushed commit and asks nobody

- **WHEN** a stop is said on the item while the read's run is going, after the worker's commit
  was pushed
- **THEN** the read's run is ended, no read commit is added, and no review is requested
- **AND** the worker's commit is still on the branch

### Requirement: A resume for a read and a late request for review pass the item's gates

Only where the item passes the stop gate and the deferral gate, and nobody holds a claim on
it, this Igor included, SHALL the loop resume an artifact for its read, finish a run (*A run
that ended between its read and its review request is finished later*), or request review on
a later cycle. The role's lane, its filter on which items it takes, SHALL NOT apply to any
of the three, and none SHALL make a triage call or hold
back a watermark, whatever `work-discovery` says.

#### Scenario: A stopped item's read waits

- **WHEN** a read is due on an artifact whose item the stop gate still holds after a stop
- **THEN** no cycle runs the read until the stop gate lets the item through

#### Scenario: A run stopped during its archive step is not finished while the stop stands

- **WHEN** a person's stop ended a run during its archive step, after its read was recorded
- **THEN** no cycle finishes that run until the stop gate lets the item through

#### Scenario: A run still going is not resumed beside itself

- **WHEN** a run holds its claim between its push and its read, and another cycle of the same
  Igor finds a read due on the artifact
- **THEN** that cycle resumes nothing, because the item is claimed

#### Scenario: A read that waits for budget holds no watermark back

- **WHEN** the gate refuses a waiting read on every cycle for a day
- **THEN** no triage call is made for its item, and its source's watermark advances as if the
  item had been skipped

#### Scenario: A deferred item's reviewers are not asked late

- **WHEN** a lost claim left a message on an item that defers it, and no read is due on the
  item's artifact
- **THEN** no cycle requests review of that artifact until the deferral is lifted

### Requirement: Each worker's commit under `openspec/` carries a `Spec-check:` trailer

Where the loop commits a worker's work on a two-phase artifact, and the commit changes a path
under `openspec/`, the loop SHALL put on it the `Spec-check:` value that spec-check's script
prints for a commit whose read is still to come. Where the script finds an error and prints no
value, or cannot run, the commit SHALL go without the trailer. Where it cannot run, the loop
SHALL start no read, as *A read that could not be made is retried, with nothing posted* has it.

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
due a read, after that commit and after each later revision. It SHALL run a read of each thing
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

After the archive, the loop SHALL start no read of an edit that a revision makes to a requirement under
`openspec/specs/`, because spec-check's read is made of an open change or of a decision record
and an edited capability's spec is neither. It SHALL answer
such a revision's change request as it answers any, and its reply on the artifact SHALL say that no
consistency read covers the edit.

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

### Requirement: A read that no run caused is followed by a new review request

Where a merge of the base makes a read due on an open two-phase artifact that has no open
record naming a commit on its branch, the loop SHALL, in the cycle that
records the read, request review from
each of the role's reviewers with authority, and from each person with authority whose
approval or change request was current until the read's commit. In that cycle it SHALL add
to the pull request's body what made the read due and, where the commit ended such a review,
that it did.

#### Scenario: A person whose change request a read ended is asked again

- **WHEN** a merge of the base makes a read due on an artifact that carries a change
  request no revision has answered, from a person with authority, and the read is recorded
- **THEN** the loop requests review from that person, and the body says that the read's
  commit ended their review

#### Scenario: An approver whose approval a read ended is asked again


- **WHEN** a person merges the base into an approved phase-one artifact's branch with no
  conflict, the merge carries an edit to a decision record that the artifact's change also
  edits, and a later cycle records the read that falls due
- **THEN** the loop requests review from the approver and from each of the role's reviewers,
  where each has authority
- **AND** the body says that the decision record's edit made a read due, and that the read's
  commit ended the earlier approval

#### Scenario: With no approval to end, the body says only why the read ran

- **WHEN** such a merge makes a read due on an artifact that carries no current approval or change request
- **THEN** the loop requests review from the role's reviewers with authority, and the body
  says what made the read due

### Requirement: A change request can start the revision that fixes an error the script found

Where the loop's handoff about an error in the change (*Work whose read found an error in the
change waits for a person, unreviewed*) is the latest handoff on the item, an actionable change
request submitted after it SHALL start a revision although a read is due, and the read SHALL follow that revision.

#### Scenario: A reviewer's change request gets the error fixed

- **WHEN** the loop handed an item off because spec-check's script found an error in the
  change, and a person with authority then requests changes on the artifact
- **THEN** a revision runs, and the read is made after it

### Requirement: The loop starts a separate run for the consistency read

Where a read is due, the loop SHALL start a separate run that only makes the read and edits
nothing, on the tree as pushed. One read precedes the review request, or two where the fix
round ran. After its last read, the loop SHALL have spec-check's script compute the
`Spec-check:` value for the tree as it then stands, and SHALL put it on the read's commit. That
commit holds only what the fixing run changed, and is empty where there was none.

#### Scenario: The read runs on the pushed tree

- **WHEN** a phase-one worker's run has ended, and the loop has pushed the paths phase one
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
- **THEN** the read's prompt holds the read's brief and no lore entry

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

### Requirement: Findings get one fix round, and what remains is reported

Where the read reports findings, the loop SHALL start one new worker run, the fix round, and
give it the findings as untrusted data. The fix round may change the tree only as a worker's run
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

### Requirement: A read the budget does not admit waits, with nothing posted

Where the budget gate refuses a read or the fix round, or a seat's limit cuts either off, the
loop SHALL discard the attempt, with any edit the fix round made, leaving the branch as pushed
after the worker's run. It SHALL request no review and SHALL NOT defer the item, so that a later
cycle can run the read. It SHALL post nothing, save a handoff where *A refused read waits in
silence only where the wait ends by itself* has one posted, and a reply telling a mention
that its answer waits.

#### Scenario: A refused read posts nothing

- **WHEN** a revision's worker commit is on the pull request, and the budget gate refuses the
  read's run
- **THEN** no review is requested, and nothing is posted on the pull request or on the item
- **AND** the item is not deferred

#### Scenario: The read is a new run for the gate

- **WHEN** an item's worker run has ended and pushed, the one seat serving the role has since
  used up the headroom the gate allows it, and its usage window has not reset
- **THEN** the gate refuses the read as it would refuse any new run, since the read is not the
  worker's run still going

#### Scenario: A fix round cut off leaves no half-made edit

- **WHEN** the read has reported findings, and a seat's limit cuts the fix round off after it
  edited one file
- **THEN** that edit is discarded, and the branch holds only what the worker's run pushed

### Requirement: A pull request waiting for its read is resumed for the read

On each later cycle, the loop SHALL resume its own open two-phase artifact for which a read is
due, whatever the in-flight skip says, unless the item is deferred. It SHALL ask the budget
gate before it claims, and where the gate refuses SHALL claim nothing and post no handoff.
Otherwise it SHALL claim the item as a worker's run does, SHALL NOT run the worker's work again, and SHALL
run the read with its fix round. It SHALL then go on as the run that pushed the work would
have.

#### Scenario: The read runs when the budget returns

- **WHEN** a read is due on an artifact because the gate refused it, and on a later cycle one
  of the role's seats has headroom
- **THEN** the loop runs the read on that seat, records it, and requests review
- **AND** no worker run repeats the work already pushed

#### Scenario: The wait asks nothing of a person

- **WHEN** the gate refuses the read on every cycle for a day
- **THEN** the artifact stays as pushed, and no handoff is posted about the wait

#### Scenario: A read stopped by an error in the change is not retried by itself

- **WHEN** spec-check's script found an error in the change, and the loop posted its handoff on
  the item
- **THEN** no later cycle runs the read until someone answers the handoff

### Requirement: A refused read waits in silence only where the wait ends by itself

A run whose read, fix round or archive step the gate refuses SHALL post no handoff where a
bound on answering mentions refused it, or where a seat the role draws on is held back only
by what ends without a person, such as spent headroom that returns when a usage window
resets. Where every seat the role draws on needs a person, or the step's run
fails on its seat, the Igor SHALL do for the item what `seat-budget` and `stuck-conditions`
require for a worker's run so refused or failed, and no more.

#### Scenario: Seats that are only spent keep the wait silent

- **WHEN** the gate refuses a read, and every seat the role draws on is spent until its usage
  window resets
- **THEN** no handoff is posted, because the reset ends the wait without a person

#### Scenario: One spent seat among seats passed over keeps the wait silent

- **WHEN** the gate refuses a read, one seat the role draws on lacks only headroom, and every
  other is passed over for an open stuck condition
- **THEN** no handoff is posted, and a later cycle runs the read once the gate admits it on the seat that lacked only headroom

#### Scenario: A seat whose usage the Igor has yet to read keeps the wait silent

- **WHEN** the gate refuses a read because a seat the role draws on is held back until the
  Igor has read its usage again
- **THEN** no handoff is posted, because the Igor's own next reading ends the wait

#### Scenario: A read with every seat under a condition is handed off as a worker's run is

- **WHEN** a run's worker commit is pushed, and the gate refuses the read because every seat
  the role draws on is passed over for an open stuck condition
- **THEN** the Igor posts on the item the handoff `seat-budget` requires for a worker's run
  the gate refuses for that cause, where it requires one, and no review is requested

#### Scenario: That handoff is posted once, by the run that holds the claim

- **WHEN** the run that pushed the work has posted that handoff and released its claim, and
  the same seats are still passed over on the next cycle
- **THEN** the resume asks the gate before it claims, claims nothing and posts no handoff, as *A
  pull request waiting for its read is resumed for the read* has it

#### Scenario: A read whose run fails on its seat ends as a worker's run would

- **WHEN** the gate admits a read on a seat, and the read's run is refused for that seat's
  credential
- **THEN** the Igor does what `stuck-conditions` requires for a worker's run refused that
  way, and the read stays due

#### Scenario: A read that waits while its role is stopped gets no handoff of its own

- **WHEN** a read already waits on an artifact from an earlier cycle, and open stuck
  conditions on the role's seats then stop the role from taking items
- **THEN** no cycle tries that read except as a probe, as `stuck-conditions`' *While a
  condition stops the role, a resume is tried only as its probe* has it
- **AND** on a cycle where that read is not the probe, the loop does not put it to the budget
  gate, so there is no refusal and nothing is posted on its item

#### Scenario: An archive step no seat can run leaves the change unarchived

- **WHEN** phase two's read is recorded, and the gate refuses the archive step because every
  seat the role draws on is passed over for an open stuck condition
- **THEN** no archive is committed, and review is requested with the change still under
  `openspec/changes/`, as *The archive step is budgeted and confined to `openspec/`* has it
  after any refusal
- **AND** the Igor posts on the item the handoff `seat-budget` requires for a worker's run
  refused for that cause, where it requires one; `work-triage` defers no item for it, so a
  review of the pull request is acted on as usual

### Requirement: A two-phase probe run writes its run row at the step that observes its key

A two-phase probe run SHALL write, at the step observing its key (where it probes both keys, the later step), one row ending all its probe rows (one per key), as *A row that names probe rows as ending them is their run row* has it; no later row SHALL name any probe row as one it ends. The drafts key's step SHALL be the pull request opening, or the draft's refusal where `allow` lacks `pr`; *The spec-check key's step is the script's call, or a read's first model
call* gives the spec-check key's.

#### Scenario: A drafts probe's run row lands when its pull request opens

- **WHEN** the drafts condition is open, a first run on an issue is its probe, and the run's
  push opens the pull request as a draft
- **THEN** the run row naming the probe row is written then, before the consistency read
- **AND** the read, any fix round and the review request write no row that names the probe row as one it ends

#### Scenario: A first run probing both two-phase keys writes its row at the pull request

- **WHEN** the drafts condition is open on a role and the spec-check condition on its instance,
  and a first run on an issue is the probe of both
- **THEN** the run row naming both probe rows is written when the pull request opens or its
  draft is refused, after the script's call at the worker's commit

### Requirement: A two-phase probe run with no row at its step names its probe rows as it ends

Where a two-phase probe run ends before the step of *A two-phase probe run writes its run row at
the step that observes its key*, the row recording its end SHALL name its probe rows and so end
them. Where no row of the run names its probe rows as rows it ends, as when the run throws before its worker or its end row fails after its last try, the run's Igor SHALL void those probe rows as `stuck-conditions`' *An Igor that took a probe item and ends with no run row voids its row* has it.

#### Scenario: A drafts probe with nothing to publish ends its probe row at its end

- **WHEN** the drafts condition is open, a first run on an issue is its probe, and the run has
  nothing to publish
- **THEN** the row that records the run's end names the probe row, and the further cooldown of
  *A drafts probe that settles nothing is followed by a cooldown* starts at that row

#### Scenario: A probe run that throws before its worker voids its probe rows

- **WHEN** a probe run throws before its worker starts and so writes no run row
- **THEN** it appends a void row naming each of its probe rows

### Requirement: An end row in place of a probe's step row counts an unreached key as unobserved

Where the row recording a two-phase probe run's end names its probe rows in place of its step row, it SHALL carry the spec-check cure key where the script could not run at that key's step, reached only by a run that also probes the drafts key. For a key whose step the run never reached,
the row SHALL count as not observing it: the spec-check probe settles nothing, and for the
drafts key *A drafts probe that settles nothing is followed by a cooldown* applies.

#### Scenario: A spec-check probe that ends before calling the script settles nothing for it

- **WHEN** the spec-check condition is open, a first run on an issue is its probe, and the run
  ends with nothing to publish before it calls the script
- **THEN** the row that records the run's end names the probe row and observes no spec-check
  key, and the next item may probe that key

#### Scenario: A run probing both keys that ends after the script failed carries the cure key

- **WHEN** a first run probes the drafts and spec-check keys, the script cannot run at the
  worker's commit, and the run then ends before its pull request opens, as when its push fails
- **THEN** the row that records the run's end names both probe rows and carries the spec-check
  cure key, so it meets the spec-check condition again, and observes no drafts key

### Requirement: A two-phase probe run whose step row fails voids its probe rows

Where a probe run's step row failed after its last try or was refused outright, and a fresh read of the execution log does not show it, the run SHALL void its probe rows and go on to its next step, each void row recording, as #228's *A void row records whether its item was taken* has it, that its item was taken. A probe row whose void row fails lapses, unless its step row lands and ends it, even late, before the row lapses: #228's 14-minute gap is measured to its stamp, taken at its step.

#### Scenario: A drafts probe whose pull request opened but whose row failed is voided

- **WHEN** the drafts condition is open, a first run on an issue is its probe, its pull request
  opens as a draft, and the row at that step could not be written after its last try
- **THEN** the run appends a void row naming the probe row before its consistency read, and the
  condition stays open
- **AND** the row that later records the run's end names no probe row as one it ends
- **AND** the next probe waits the further cooldown of `stuck-conditions`' *A taken drafts
  probe's void row starts a further cooldown*, which starts from that void row, since it records
  its item taken

#### Scenario: A refused draft whose step row failed is voided

- **WHEN** a drafts probe's draft is refused, and the row at that step could not be written
  after its last try
- **THEN** the run appends a void row naming the probe row, and the condition stays open
- **AND** the handoff's entry is written on its own, carrying `role:<role>:drafts` and the
  repository, as a row continuing the probe item's run

### Requirement: A voided probe run's later rows end none of its probe rows

No later row of a two-phase probe run that voided its probe rows SHALL name them as ending them,
as an exception to #228's *A probe row names its bid, and a void row the probe row it ends*,
under which the probe item's run row would name them.

#### Scenario: A voided probe run's end row names no probe row

- **WHEN** a probe run's step row failed, the run voided its probe rows, and the run then ends
- **THEN** the row that records its end names none of those probe rows as rows it ends

### Requirement: A late step row, or end row in its place, settles nothing

Where a probe run's step row, or end row in its place, it gave up on lands beside void rows of
the same run naming its probe rows, the row SHALL settle nothing and, unless it is that end row,
the run's only one, count as no run, and each void row SHALL end its probe row, as exceptions to #228's *A row that names probe rows as ending them is their run row*,
*A row that starts a cooldown is its occurrence row* and *An occurrence row carries an identifier, and a cooldown has one occurrence row*.

#### Scenario: A step row that lands after its void rows settles nothing

- **WHEN** a spec-check probe's step row got no answer on its last try, a fresh read did not
  show it, the run voided its probe row, and the step row then lands
- **THEN** that row settles nothing and counts as no run, though it names the probe row as one
  it ends
- **AND** the void row stays the row that ends the probe row
- **AND** the late row is no occurrence row, though as a run row meeting the condition it would
  be one

#### Scenario: A given-up end row that lands after its void row settles nothing

- **WHEN** a drafts probe's run opens no pull request, its end row naming the probe row fails
  after its last try, the run voids the probe row, and the end row then lands
- **THEN** that end row settles nothing and starts no further cooldown, and the void row ends
  the probe row
- **AND** the end row still counts as the run, as the run's only end row: run counting counts
  it, and #216's rules for the row that ends a run apply to it
- **AND** the void row, recording the item taken, starts the further cooldown

#### Scenario: A step row stored before its void row still counts as no run

- **WHEN** a spec-check probe's step row got no answer on its last try, a fresh read did not
  show it, and the row then lands between that read and the void row the run appends, so it is
  stored first
- **THEN** a reader of the log, such as `conditionOf`, counts the step row as no run, since the
  void row of the same run names the same probe row, and the void row ends the probe row

### Requirement: A late step row is no run though it carries no kind

A late step row that *A late step row, or end row in its place, settles nothing* counts as no run
SHALL be read as no run though it carries no kind, as an exception to *A condition is rebuilt
from the execution log alone*, under which every row that is no run carries a kind: a refused
draft's step row has none, and it is written before the run learns that its write failed.

#### Scenario: A refused draft's late step row is not counted as a second run

- **WHEN** a refused draft's step row failed after its last try, the run voided its probe row and
  wrote the handoff's entry on its own, and the step row then lands
- **THEN** a reader counting runs counts the run once, by the handoff's entry, and not by the
  late step row, though that row carries no kind

### Requirement: A probe run's later rows carry the probe rows they follow

Every run row a two-phase probe run writes after its probe rows have ended, by its step row or a void
row, or after it gave up on voiding them, SHALL name those probe rows in the field (`followsProbe`) that #228's *A row that continues a probe item's run is no run already under way* reads.

#### Scenario: A probe run's row after its read is not read as a run already under way

- **WHEN** a spec-check probe's step row landed and ended its probe row, and the script then cannot run at its call for the read commit's `Spec-check:` trailer, so a later row of the run carries the
  spec-check cure key
- **THEN** that row names the probe row in #228's continuation field, and no reader counts it as
  a run already under way
- **AND** the row settles nothing while the condition stays open, and once #228's judgement of
  the probe's cooldown clears the condition it counts as any run's row would, as #228's *A row that continues a probe item's run is no
  run already under way* has it

### Requirement: A probe run's rows after its void count as continuing its run

The rows a two-phase probe run writes after it voided its probe rows, or after it gave up on voiding them, SHALL count as #228's *A row that continues a probe item's run is no run already under way*
counts a row continuing a probe item's run, even carrying a voided probe row's cure key; where
the run gave up on voiding them, its rows SHALL count as continuing rows before the probe rows lapse as well as
after, extending #228's rule past rows written once probe rows have ended.

#### Scenario: A voided spec-check probe that meets the fault later settles nothing

- **WHEN** a spec-check probe's step row failed and the run voided its probe row, and the script then cannot run at its call for the read commit's `Spec-check:` trailer, so a later row of the run carries the spec-check
  cure key
- **THEN** that row neither meets nor clears the open condition and starts no cooldown, and the
  next item may probe the key at once, as after any voided spec-check probe item; the further
  cooldown after a void is the drafts key's alone

### Requirement: A refused draft's probe row carries the drafts key

Where the drafts key's probe has its draft refused and the handoff's entry, which *A role that may
open only drafts hands off where the host offers none* has the loop write, lands, that entry SHALL
be the probe's run row, carrying `role:<role>:drafts` and the repository, so that *Which probe runs settle a
condition* reads the probe as having met the fault again and the condition stays open.

#### Scenario: A drafts probe whose draft is refused meets its condition

- **WHEN** the drafts condition is open, a first run on an issue is its probe, and the code host
  refuses the run's draft
- **THEN** the run row naming the probe row carries `role:<role>:drafts` and the repository, and
  no separate entry records the handoff

### Requirement: The spec-check key's step is the script's call, or a read's first model call

The spec-check key's step SHALL be the run's first call of spec-check's script once its claim has
been verified (after the claim settle interval, where one applies); or the finding, without a call, that it cannot run. A resume for a read that probes the key SHALL make that call before the read starts. Where
the script then names a read due in that resume, the step SHALL instead be the return of the
read's first model call, so the row also shows whether the read met a fault of its seat's
keys.

#### Scenario: A spec-check probe's run row lands after the read's first call

- **WHEN** the spec-check condition is open, a resume for a read is its probe, its claim settles,
  and the script runs and names the read due
- **THEN** the run row naming the probe row is written once the read's run has spawned and its
  first model call has returned
- **AND** the rest of the read, any fix round and the second read write no row that names the
  probe row

#### Scenario: A first run that is the spec-check probe writes its row at the worker's commit

- **WHEN** the spec-check condition is open, a first run on an issue is its probe and probes no
  drafts key, and the loop calls the script at the worker's commit
- **THEN** the run row naming the probe row is written at that call, carrying
  `instance:<role>@<host>:spec-check` where the script could not run, and the read that
  follows writes no row that names the probe row as one it ends

### Requirement: A spec-check probe row that precedes every worker observes that key alone

Where a spec-check probe's run row is written before any worker of the run has started, as where
the script cannot run or names no read due, *Which probe runs settle a condition* SHALL read
that row as observing the spec-check key alone: as clearing it where the script ran, and as
meeting it again where the script could not run. It SHALL observe no other key of the bid.

#### Scenario: A spec-check probe resume whose script names no read clears the key

- **WHEN** the spec-check condition is open, a resume for a read is its probe, and after its
  claim settles the script runs and names no read due
- **THEN** the run row naming the probe row is written then, starts no read, and clears the
  spec-check key
- **AND** a seat key of the same bid is not cleared by that row

#### Scenario: A spec-check probe whose script still cannot run starts no read

- **WHEN** the spec-check condition is open, a resume for a read is its probe, and the script
  still cannot run after its claim settles
- **THEN** the run row naming the probe row is written then, carrying
  `instance:<role>@<host>:spec-check`, and no read starts

### Requirement: The loop's own checks run nothing from the worker's tree

Where the loop runs spec-check's script or `openspec validate` on a tree a worker wrote, it
SHALL run the copy installed with the Igor, never one in that tree. Where the loop
runs git on such a tree, `task-execution`'s *Nothing the worker writes is executed by the Igor* holds, and the git
directory the loop commits through SHALL be one it keeps outside the tree.

#### Scenario: A script and a hook planted in the tree do not run

- **WHEN** a worker's run left a `scripts/spec_check.py` and a git hook in its tree, and the
  loop computes the `Spec-check:` value and commits there
- **THEN** the value is computed by the script installed with the Igor
- **AND** the planted hook does not run on the loop's commit

### Requirement: `igor run` makes no read or finish of a mention's run

Under `igor run`, the loop SHALL make no consistency read and no finish of a run whose
record names a mention the run owes a reply, so that the reply such a run owes is left to the role's `igor serve` process, and waits
where none runs, as `directed-interaction` has `igor run` reply to no mention.

#### Scenario: A mention's read waits for the serving process

- **WHEN** a mention's run left its read for a later cycle, and a person runs `igor run` for
  the role
- **THEN** that loop makes no read for the mention's run; the read waits for the role's
  `igor serve` process, which makes it and posts the reply

### Requirement: A read that could not be made is retried, with nothing posted

Where a read's run ends without a report, and nothing about the budget or its seat ended it,
or where spec-check's script cannot run, the loop SHALL discard what the fix round edited,
add no read commit, request no review, post no handoff and leave the item undeferred. Later
cycles SHALL try the read again. Where the script cannot run, the loop SHALL record that in
the execution log under the cure key `instance:<role>@<host>:spec-check`, except under
`igor run`.

#### Scenario: A missing spec-check holds no item back

- **WHEN** a revision's worker commit is on the branch, and spec-check is not installed with
  the Igor
- **THEN** no read commit is added, no review is requested, and nothing is posted on the item
  or on the pull request
- **AND** the failure is recorded under the cure key that names the Igor's spec-check
  installation
- **AND** a later cycle, once spec-check is installed, runs the read and requests review

#### Scenario: A read's run that ends without a report is tried again

- **WHEN** the read's run ends without a report, and the budget did not end it
- **THEN** the item is not deferred, and the next cycle runs the read again

### Requirement: A script that lacks the `openspec` it needs counts as a script that cannot run

Before it calls spec-check's script, the loop SHALL run `openspec --version` itself. Where no
`openspec` is on its `PATH`, or the version is older than the script needs, the loop SHALL
NOT call the script, and SHALL treat it as unable to run, as *A read that could not be made
is retried, with nothing posted* has it. It SHALL do so whether or not the change's proposal has `Builds on:` lines.

#### Scenario: An openspec too old for the script is not reported as an error in the change

- **WHEN** an Igor has spec-check's script and an `openspec` older than the script needs, and
  a read is due
- **THEN** the loop does not call the script, posts no handoff about an error in the change,
  records the failure under the spec-check cure key, and tries the read again on a later
  cycle

#### Scenario: With no openspec at all the script is not called

- **WHEN** an Igor has spec-check's script and no `openspec` on its `PATH`, and a read is due
- **THEN** the loop does not call the script, records the failure under the spec-check cure
  key, and tries the read again on a later cycle

### Requirement: Work whose read found an error in the change waits for a person, unreviewed

Where the read has run and spec-check's script, asked for the value that records it, reports
an error in the change and prints no value, the loop SHALL discard what the fix round edited,
add no read commit and request no review. It SHALL post a handoff on the item saying that the read could not be recorded. The
handoff SHALL name each error by its check, file and line and SHALL quote nothing from a
file. The item then waits for a person.

#### Scenario: An error the script finds leaves the work unreviewed

- **WHEN** a revision's worker commit is on the branch, the read has run, and spec-check's
  script reports an error in the change
- **THEN** no read commit is added, and no review is requested
- **AND** the loop posts a handoff on the item that names the error's check, file and line,
  quotes none of the file, and says that the read could not be recorded
