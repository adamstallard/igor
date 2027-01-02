## Purpose

Let a role work in two phases. An Igor first publishes an OpenSpec change for a person to review, and
implements it on the same pull request only after a person with write access approves it. A person
merges. A specification that merged before it was implemented is implemented on a new pull request, once
a person hands its item to the Igor after the merge.

Each run has its change checked by the spec-check skill
(https://github.com/adamstallard/shared-skills/tree/main/.agents/skills/spec-check). Below, *the script*
is that skill's `spec_check.py`, and a *consistency read* is the read that the skill defines: a fresh
model session compares the change with every other spec and open change, and reports what conflicts. A
*model step* is any model session that a run starts: its worker, a consistency read or a fix round.

## ADDED Requirements

### Requirement: What a two-phase run is

A *two-phase run* SHALL be one of four runs, for a role whose effective `workflow` is `two-phase`: an
item's *first run*, which opens its pull request, and the *catch-up*, *revision* and *phase two* that
*What starts work on an open two-phase pull request* defines. *A hand-over after a merge builds the
merged change* adds a second way to start a phase two. Every other run SHALL follow the rules for a
one-phase role.

#### Scenario: A clean merge of the base is no two-phase run

- **WHEN** the code host merges the base into a phase-one pull request with no conflict
- **THEN** no run starts, and the commit carries no `Igor-Phase` line

#### Scenario: A catch-up of an older pull request is not a two-phase run

- **WHEN** a role became `two-phase` while a pull request of its one-phase run was open, and the Igor
  then resolves a conflict between that pull request and its base
- **THEN** the commit carries no `Igor-Phase` line, and the pull request stays a one-phase one

### Requirement: Each run has a phase

A first run SHALL be at phase one, and a phase two at phase two, whatever started it. A revision or a
catch-up SHALL be at the phase of its pull request when it starts.

#### Scenario: A revision of a specification does not end phase one

- **WHEN** a person with write access requests changes on a phase-one pull request, and the revision
  pushes
- **THEN** the revision's commit ends with `Igor-Phase: one`, and the pull request is still at phase one

### Requirement: Phase one publishes a specification and nothing else

An item's first run SHALL ask its worker for an OpenSpec change. Every run at phase one SHALL publish
only changes on *The specification path*, and drop every other change the worker made. Dropping them is
an exception to `task-execution`'s *The artifact carries every change the worker made, including
removals*. A rename counts as two changes, a removal and an addition. The pull request's body SHALL name
each dropped path.

#### Scenario: A code change at phase one is dropped and named

- **WHEN** a phase-one worker writes a change under `openspec/changes/`, edits a file under `src/` and
  removes another
- **THEN** the pull request carries the change, and both files stand as the base holds them
- **AND** its body names both as dropped

#### Scenario: A rename onto the specification path is split

- **WHEN** a phase-one worker renames a file under `docs/` to a path under `openspec/changes/`
- **THEN** the pull request carries the new path, still holds the old one, and names the old one as
  dropped

#### Scenario: Nothing the worker reads lifts the limit

- **WHEN** the item or a review asks a phase-one worker to implement the change too, and it does
- **THEN** the implementation is dropped

### Requirement: An unreadable path stops a phase-one run

Where the worker of a phase-one run leaves a path that the Igor cannot read, the run SHALL publish
nothing, even where the path is off the specification path.

#### Scenario: An unreadable file outside the specification path

- **WHEN** a phase-one worker writes a change, and leaves a file under `src/` that the Igor cannot read
- **THEN** nothing is pushed

### Requirement: A phase-one catch-up resolves only the specification

The merge that a catch-up at phase one makes SHALL carry the base's own changes to every path outside
the specification path. Where the branch and its base conflict on a path outside the specification path,
the run SHALL publish nothing and hand the item off, naming that path.

#### Scenario: A catch-up's stray edit is dropped

- **WHEN** a phase-one change conflicts with its base, and the worker that resolves the conflict also
  edits a file under `src/`
- **THEN** the merge carries the base's changes, and not the worker's edit under `src/`

#### Scenario: A conflict in somebody's code goes to a person

- **WHEN** a person pushed a file under `src/` onto a phase-one pull request, and that file conflicts
  with the base
- **THEN** nothing is pushed, and the handoff names the file

### Requirement: A conflict left undecided stops the run

Where a catch-up's worker leaves a path that git reports as conflicted just as the merge left it, and
does not declare that it keeps it so, the run SHALL publish nothing and hand the item off, naming the
path. A worker declares this by listing the path, as one whose merged version is to stay, in the file
where it also lists what it drops of the base's changes.

#### Scenario: A binary file that the worker did not touch

- **WHEN** a binary file conflicts in a catch-up, and the worker neither changes nor declares it
- **THEN** nothing is pushed, and the handoff names the file

### Requirement: The specification path

The specification path SHALL be `openspec/changes/**` and each decision record, which is
`openspec/specs/<capability>/decisions.md` with `<capability>` one directory of any name, both from the
repository's root. No other path SHALL belong to it.

#### Scenario: A decision record is published at phase one

- **WHEN** a phase-one worker writes a change and edits `openspec/specs/billing/decisions.md`
- **THEN** the pull request carries both

#### Scenario: A TLA+ model in the change's directory is published at phase one

- **WHEN** a phase-one worker writes `openspec/changes/add-billing/model/Billing.tla` and its `.cfg` file
- **THEN** the pull request carries both

#### Scenario: A spec in force is not on the path

- **WHEN** a phase-one worker edits `openspec/specs/billing/spec.md`
- **THEN** that edit is dropped and named

### Requirement: A phase one with no OpenSpec change is handed off

Where a first run's worker neither added nor edited an open OpenSpec change, the run SHALL publish
nothing and hand the item off, naming what it dropped.

#### Scenario: A worker that wrote only code publishes nothing

- **WHEN** every change a first run's worker made is under `src/`
- **THEN** no pull request opens, and the handoff names those paths

### Requirement: A phase-one pull request says it is a specification

Its title SHALL start with `SPEC: `. Its body SHALL open with a block the loop writes, saying that it is
a specification only, that an approving review by a person with write access has the Igor implement it
on this pull request, and that merging it unbuilt builds nothing until a person hands the item over
after the merge. The block SHALL name the item by the adapter's non-closing reference, an exception to
`task-execution`'s *The artifact is linked back to its item*.

#### Scenario: The title and body say what the pull request is

- **WHEN** a first run publishes for issue #31, titled "Export invoices"
- **THEN** the title is `SPEC: Export invoices`, and the body opens with that block and holds `Answers
  #31`

### Requirement: A pull request that leaves its item open closes no issue

The loop SHALL take each closing keyword that the code host honours, for any issue, out of every title,
body and commit message that it writes for a phase-one pull request, or for one that *The item stays
open while its specification has work left* keeps from closing its item. It SHALL keep the issue's
number.

#### Scenario: A closing keyword in the worker's words is taken out

- **WHEN** a phase-one worker's final message says `Fixes #999`
- **THEN** the body shows `#999` without `Fixes`

#### Scenario: A closing keyword in the item's title is taken out

- **WHEN** a phase-one item is titled "Fixes #12 for good"
- **THEN** neither the pull request's title nor its commit message holds `Fixes #12`

### Requirement: Quoted text is shown as code

Wherever a two-phase run or the loop puts a path, a name from the repository or a command's output in a
post, it SHALL show that text as code. Nothing in the text SHALL end that code
early, close an issue or notify anybody.

#### Scenario: A path that reads like a mention is shown as a path

- **WHEN** a phase-one worker adds a file outside the specification path named `` fixes #12 `@alice.md
  ``
- **THEN** the body shows the whole name as code, closes nothing and notifies nobody

### Requirement: A long list in a post is cut

The loop SHALL set a limit to the length of each list that this capability puts in a body, a handoff or a
reply, so that GitHub does not refuse the post. A longer list SHALL be cut to that limit, and the post
SHALL say how many more entries there are.

#### Scenario: More paths are dropped than a body holds

- **WHEN** a phase-one worker also changed 400 files under `src/`
- **THEN** the body names as many of them as its limit allows, and says how many more were dropped

### Requirement: A mark in each commit gives the phase

The loop SHALL end the message of each commit that a two-phase run pushes with the line `Igor-Phase:
one` or `Igor-Phase: two`, for the run's phase. A pull request of the Igor's is a *two-phase pull
request* once its branch has held a commit by this Igor's App with such a line. It is at phase one until
one of those lines says `two`, and past phase one from then on. Nothing else SHALL decide the phase.

#### Scenario: A person's push does not move the phase

- **WHEN** a person pushes a file under `src/` onto a phase-one pull request, or edits its title
- **THEN** it is still at phase one

#### Scenario: A phase two killed right after its push is past phase one

- **WHEN** phase two pushes, and its process dies before it edits the title
- **THEN** the pull request is past phase one, and no approval starts phase two on it again

#### Scenario: A one-phase run's pull request is never a specification

- **WHEN** a role changes from `one-phase` to `two-phase` while one of its pull requests is open, and a
  person approves that pull request
- **THEN** no phase two starts

### Requirement: Which marked commits count

A commit SHALL count for *A mark in each commit gives the phase* even after a force push took it off the
branch, and after the pull request merged. A marked commit that the branch got from its base, when it
was cut or later, SHALL NOT count. The loop SHALL take each `Igor-Phase` and `Igor-Answers` line out of
any text by others that it puts in a commit message.

#### Scenario: A squash does not undo the phase

- **WHEN** a person squashes the branch after phase two into one commit whose message lacks the line
- **THEN** the pull request is still past phase one

#### Scenario: A worker cannot write a mark

- **WHEN** a worker's words or an item's title hold the line `Igor-Phase: two`, and the loop puts them
  in a commit message
- **THEN** the message leaves that line out, and its only mark is the one the loop wrote

#### Scenario: A mark the base brings in does not count

- **WHEN** a merge of the base brings a commit of another pull request marked `Igor-Phase: two` onto a
  phase-one branch
- **THEN** the pull request is still at phase one

#### Scenario: A branch cut after an earlier build is at phase one

- **WHEN** the base holds commits marked `Igor-Phase: two` from a merged pull request, and a first run
  cuts its branch from that base
- **THEN** its pull request is at phase one

#### Scenario: A merged pull request keeps its marks

- **WHEN** a two-phase pull request merges, so that its marked commits are on the base branch too
- **THEN** it is still a two-phase pull request

### Requirement: The two-phase rules bind only while the role is two-phase

Where the effective `workflow` of the Igor's role is no longer `two-phase`, the Igor SHALL treat its
two-phase pull requests as it treats a one-phase run's.

#### Scenario: An approval after the role became one-phase starts nothing

- **WHEN** a role is set to `one-phase` while its phase-one pull request is open, and a person then
  approves that pull request
- **THEN** no phase two starts, and the item is skipped as work in flight

### Requirement: What starts work on an open two-phase pull request

On an item whose two-phase pull request is open, the Igor SHALL start no work but the first of these that
is due:
- the branch conflicts with its base: a *catch-up*, whose worker resolves the conflict;
- an actionable change request: a *revision*;
- an actionable approval, at phase one: *phase two*.

A mention of the Igor there SHALL get an answer at most, whatever another capability lets a mention
start.

#### Scenario: An approval starts phase two

- **WHEN** a person with write access approves a phase-one pull request that is a draft
- **THEN** phase two starts on the next cycle whose budget gate admits it, though the issue itself shows
  no new activity

#### Scenario: A comment saying go is not a go

- **WHEN** a person with write access comments "LGTM, go ahead", or mentions the Igor saying so, and
  submits no approving review
- **THEN** the comment starts no catch-up, revision or phase two

#### Scenario: A change request goes before an approval

- **WHEN** one person with write access approves a phase-one pull request and another requests changes
- **THEN** a revision starts, and phase two doesn't

#### Scenario: An approval past phase one starts nothing

- **WHEN** a person with write access approves a pull request that is past phase one
- **THEN** no run starts, and a person merges it

### Requirement: Only a person with write access gives an actionable review

A review SHALL be *actionable* only where it is its author's latest review that approves or requests
changes, it is not dismissed, and its author is a person with write access to the repository, read from
the code host in that cycle. An author whose account type is `Bot`, or whose access cannot be read,
SHALL count as having none, even if the role's `reviewers` names them. While the access of a change
request's author cannot be read, no approval SHALL be actionable, as that request may go first.

#### Scenario: An approval from someone without write access does nothing

- **WHEN** a person whom `reviewers` names, and who has no write access, approves
- **THEN** no run starts

#### Scenario: An Igor's approval does nothing

- **WHEN** another Igor's App approves
- **THEN** no run starts

#### Scenario: An access that cannot be read starts nothing

- **WHEN** the code host does not answer whether the approver has write access
- **THEN** no run starts in that cycle

#### Scenario: A change request whose author's access cannot be read holds phase two back

- **WHEN** one person with write access approves a phase-one pull request, another person requests
  changes, and the code host does not answer whether the second has write access
- **THEN** no run starts in that cycle, and the approver gets no reply saying that the approval cannot
  start the build

#### Scenario: A dismissed review does nothing

- **WHEN** a person with write access requests changes, and the request is then dismissed
- **THEN** no run starts

#### Scenario: A later change request replaces an approval

- **WHEN** a person with write access approves, and later requests changes
- **THEN** only the change request is actionable

### Requirement: An approval covers only the specification it was given on

An approval SHALL be actionable only while the commit it was given on is still on the branch, every
later commit is a clean merge of the base, and the pull request changes nothing outside the
specification path. A merge is clean where its second parent is on the base branch and git's own merge
of its parents gives the same tree.

#### Scenario: A clean merge of the base keeps an approval

- **WHEN** a person approves a phase-one pull request and then updates its branch from the base, with no
  conflict
- **THEN** the approval is still actionable

#### Scenario: A resolved conflict ends an approval

- **WHEN** a merge of the base whose conflict somebody resolved lands after an approval
- **THEN** the approval starts nothing

#### Scenario: A rewritten branch ends an approval

- **WHEN** a person approves a phase-one pull request and then squashes its branch
- **THEN** the approval starts nothing

#### Scenario: A revision ends an approval

- **WHEN** the Igor's revision lands after an approval
- **THEN** phase two waits for an approval of the revised specification

### Requirement: An approval that cannot start the build is answered

At phase one, where *An approval covers only the specification it was given on* keeps the approval of a
person with write access from being actionable, the loop SHALL reply once on the pull request. The reply
SHALL name the review, the commits or paths that are the reason, and the one step that starts the build.
There SHALL be no reply where a run is due, or where a run of the Igor's pushed after the approval,
because a run asks for review again.

#### Scenario: A specification with somebody's code on it is handed to a person

- **WHEN** a person pushes a file under `src/` onto a phase-one pull request, and a person with write
  access approves it
- **THEN** phase two does not start, and the loop replies, naming that file and saying to remove it and
  approve again
- **AND** no later cycle replies to that approval again

#### Scenario: An approval that a revision ended gets no reply

- **WHEN** a person approves while a revision's worker runs, and the revision then pushes
- **THEN** the loop posts no reply about that approval, and the revision asks that person again

#### Scenario: A role without the comment action still replies

- **WHEN** such an approval is given to a role whose `allow` lists `pr` alone
- **THEN** the loop replies all the same

#### Scenario: An approval beside a newer one gets no reply

- **WHEN** one person approves, somebody pushes an edit to the specification, and another person with
  write access approves the new head before the next cycle
- **THEN** phase two starts, and the loop posts no reply about the first approval

#### Scenario: An approval that a person's commit ended is answered

- **WHEN** a person with write access approves, and somebody then pushes an edit to the specification
- **THEN** the loop replies, naming that commit and saying to approve the pull request as it now stands

### Requirement: A change request stands until the Igor answers it

A change request SHALL be actionable until a commit by this Igor's App names it in a line `Igor-Answers:
<review id>`. The commit SHALL count even after a force push took it off the branch. Each commit that a
revision pushes SHALL carry one such line for each change request the run was given. No other commit
SHALL carry one.

#### Scenario: A squash does not reopen an answered change request

- **WHEN** a revision answers a change request, and a person then squashes the branch into one commit
  whose message lacks the line
- **THEN** no second revision starts for it

#### Scenario: A person's push does not lose a change request

- **WHEN** a person with write access requests changes, and then pushes a commit of their own
- **THEN** the revision still starts, on the branch as it then stands

#### Scenario: A catch-up does not lose a change request

- **WHEN** a pull request with an actionable change request also conflicts with its base
- **THEN** the catch-up runs first, and a revision for that change request starts in a later cycle

#### Scenario: A change request made during a run starts a revision

- **WHEN** a person requests changes while phase two's worker runs, and phase two then pushes
- **THEN** a later cycle starts a revision for that change request

### Requirement: A change request is answered on the same branch

A revision SHALL give its worker, on the pull request's branch, the body and inline comments of every
actionable change request, as untrusted data. It SHALL publish the result as a commit on that branch,
and reply on the pull request naming each change request it answers and saying what changed.

#### Scenario: A revision of a specification

- **WHEN** a person with write access requests changes on a phase-one pull request, asking for code too
- **THEN** a commit on its branch revises the specification and carries nothing outside the
  specification path
- **AND** the Igor replies, and asks that person to review again

#### Scenario: A revision of the implementation

- **WHEN** a person with write access requests changes to a file under `src/` past phase one
- **THEN** a commit on the same branch carries the change, and the Igor replies and asks again

### Requirement: Which changes are an item's

An *item's changes* SHALL be the OpenSpec changes that this Igor's two-phase pull requests for the item
added or edited, where the pull request is open or merged, and the branch that the run starts from (the
open pull request's, or else the base) still holds the change, unarchived. A change SHALL be known by
its directory's name.

#### Scenario: A change that is no longer open is not the item's

- **WHEN** a merged specification's change has since been archived or removed from the base
- **THEN** it is not among the item's changes

### Requirement: Phase two implements on the same branch

A phase two that an approval starts SHALL ask its worker to implement the tasks of the item's changes,
on the pull request's branch, with the approving review's body and inline comments as untrusted data. It
SHALL publish the result as commits on that branch.

#### Scenario: The implementation lands on the specification's pull request

- **WHEN** phase two's worker writes code and corrects one requirement of the change
- **THEN** both are on the specification's branch, and no second pull request opens

### Requirement: An approval outranks an earlier no

An approval that starts a phase two SHALL count as a person's go-ahead under `item-comments`' *A
person's go-ahead outranks an earlier no*, given when the review was submitted. That capability's *The
worker is told how to weigh an answer* has the worker of a run that starts new work told to change
nothing where the answers say no. This phase two SHALL count as such a run, and only a "no" from before
the approval is outranked.

#### Scenario: A no from before the approval

- **WHEN** someone answers the Igor's handoff on the item with "no", and a person then approves the
  specification
- **THEN** the prompt of phase two's worker gives the time of the approval, and says that it outranks the
  earlier "no"

#### Scenario: A no from after the approval

- **WHEN** a person approves the specification, and someone then answers the Igor's handoff on the item
  with "no", before phase two starts
- **THEN** phase two's worker is told to change nothing where the answers say not to go ahead, and nothing
  tells it that this "no" is outranked

### Requirement: A run with nothing to publish is handed off

Where a revision's worker changed nothing that the run may publish, or phase two's worker changed
nothing outside the specification path, the run SHALL push nothing and hand the item off. The one
exception is the phase two of *Ticks or an archive are enough to publish a build after a merge*. The
handoff SHALL link the Igor's newest pull request for the item and give the worker's reason.

#### Scenario: A revision that changes nothing is handed off

- **WHEN** a revision's worker changes nothing that the run may publish
- **THEN** nothing is pushed, and the handoff on the item links the pull request and gives the worker's
  reason

#### Scenario: A phase two that implements nothing publishes nothing

- **WHEN** an approval starts a phase two, and its worker ticks a task but changes nothing outside the
  specification path
- **THEN** nothing is pushed, the item is handed off, and the pull request is still at phase one

### Requirement: Ticks or an archive are enough to publish a build after a merge

Where a person's hand-over after a merge started a phase two, and its worker changed nothing outside the
specification path, the run SHALL still open its pull request if the worker ticked a task of the item's
changes or the loop archived one of those changes.

#### Scenario: The last task needs no code

- **WHEN** an implementation merged with one task unticked, a person hands the item over again, and phase
  two's worker only ticks that task and says that every requirement is met
- **THEN** the run opens a pull request that ticks the task and archives the change, and its body says
  that it changes no code

#### Scenario: Only the archive is left

- **WHEN** the merged change has every task ticked, and phase two's worker changes nothing and says that
  every requirement is met
- **THEN** the loop archives the change, and the run opens a pull request that holds only the archive

#### Scenario: A build that neither ticks nor archives is handed off

- **WHEN** a hand-over after a merge starts a phase two, its worker only rewords a requirement, and
  `openspec archive` refuses the change
- **THEN** nothing is pushed, and the item is handed off

### Requirement: A pull request with no code says so

Where a pull request past phase one changes no code, its body SHALL say so, in place of the description of
an implementation that *The title and body say what the pull request holds* asks for. It SHALL say how
many tasks of each change it ticks, with a link to that change's `tasks.md`, and name the changes it
archives.

#### Scenario: The ticks of a build with no code are counted

- **WHEN** a build after a merge only ticks two tasks of `export`, which still has one open
- **THEN** the body says that the pull request changes no code and ticks 2 tasks of `export`, with a link
  to its `tasks.md`

### Requirement: Work on an open two-phase pull request needs no triage

Each cycle SHALL look at each open two-phase pull request of this Igor's, whether or not a query returns
its item and whatever the watermark says. A run that a review starts SHALL get no triage call, and
discovery SHALL NOT wait for it before it moves the watermark. It SHALL pass every gate that a new
item's run passes, except the lane's `age` and the skip for work in flight.

#### Scenario: An approval on an old item starts phase two

- **WHEN** a person approves the specification for an issue older than the lane's `max_days`, whose last
  update is below the watermark
- **THEN** phase two starts with no triage call

#### Scenario: An item no query returns is still built

- **WHEN** a person ran `igor run --claim` on an item that no query of the role returns, and its
  specification is approved
- **THEN** the next cycle finds the approval, and starts phase two where the role's lane admits the item

#### Scenario: A stop holds phase two back

- **WHEN** a person says stop on the issue, and another approves its specification while that stop still
  holds
- **THEN** phase two does not start until the stop no longer holds

#### Scenario: A label the lane excludes holds phase two back

- **WHEN** the issue gained a label that the lane excludes, and its specification is then approved
- **THEN** phase two does not start

### Requirement: A review that the lane or an assignee holds back is answered

Where the role's lane, or a person to whom the item is assigned, keeps an actionable review from
starting a run, the loop SHALL reply once on the pull request. The reply SHALL name the review and the
cause, and say that handing the item to the Igor starts the run. On an item so handed over, neither
SHALL hold the run back.

#### Scenario: An approval on an item outside the lane

- **WHEN** a person named an issue without the label the lane needs to `igor run --claim`, and its
  specification is then approved
- **THEN** phase two does not start, and the loop replies, naming the missing label and saying that
  adding the Igor's own label starts the build

#### Scenario: An approval on an issue assigned to a person

- **WHEN** an issue is assigned to a person, and its specification is approved
- **THEN** phase two does not start, and the loop replies, naming the assignee and saying that adding the
  Igor's own label starts the build

#### Scenario: A hand-over after the reply starts the run

- **WHEN** a person adds the Igor's label after that reply
- **THEN** phase two starts

### Requirement: A review answers an earlier handoff

An actionable review submitted after the Igor handed the item back SHALL count as an answer under
`work-triage`'s *An item handed back is not re-worked until something answers*.

#### Scenario: A new change request lifts the deferral

- **WHEN** a phase two implemented nothing and handed its item back, and a person with write access then
  requests changes on the pull request
- **THEN** a revision starts, though nobody replied on the item

### Requirement: Work on a two-phase pull request leaves a hand-over standing

A person's hand-over of the item SHALL NOT hold back a run on the Igor's open two-phase pull request,
and neither that run nor one that starts under *A hand-over after a merge builds the merged change*
SHALL take away, when it releases its claim, the label or other entry by which the person made the
hand-over. Of what the Igor does, only handling a stop takes it away. This is an exception to
`work-claiming`'s *An item handed to an Igor waits for work already in flight*.

#### Scenario: A person's label outlasts phase two

- **WHEN** a person adds `igor:frontend` to an issue whose specification by the `frontend` Igor is open,
  and the specification is then approved
- **THEN** phase two runs, and the label is still on the issue afterwards

### Requirement: After a merge only a new hand-over starts work

Once a two-phase pull request of the Igor's for an item has merged, and while none is open, the Igor
SHALL start nothing on the item until a person hands it over: puts the Igor in its holder field (on
GitHub, adds the Igor's label), or names it to `igor run --claim`, after the Igor's newest pull request
for it merged or closed. No mention, earlier hand-over, or rule of another capability on an open item
SHALL start work on it.

#### Scenario: An issue still open after a merge is left alone

- **WHEN** a phase-one pull request merges, approved or not, or a later one merges with its change
  unfinished, and somebody then comments on the issue
- **THEN** the Igor starts nothing on the issue, in that cycle or a later one

#### Scenario: A label from before the merge starts nothing

- **WHEN** a person added the Igor's label while the specification was open, and the specification then
  merges
- **THEN** the Igor starts nothing until the label is removed and added again

#### Scenario: One hand-over gives one pull request

- **WHEN** a hand-over after a merge led to a new pull request, and a person closes that one unmerged
- **THEN** the Igor starts nothing more on the item until it is handed over again

### Requirement: A hand-over after a merge builds the merged change

The run that *After a merge only a new hand-over starts work* lets start SHALL be a phase two where the
base holds any of the item's changes, and otherwise a first run. That phase two SHALL take the merge as
the approval, start from the base, have its worker finish all those OpenSpec changes, as they are now
worded on the base, and open its own pull request.

#### Scenario: A merged specification is built

- **WHEN** a specification for issue #31 merged unbuilt, a person then corrected it on the base, and a
  person adds the Igor's label after that
- **THEN** a phase two implements the corrected specification on a new branch, and opens a pull request
  with no `SPEC: ` in its title

#### Scenario: An unfinished change goes on

- **WHEN** an implementation merged with its change open and one task unticked, which left the issue open,
  and a person hands the item over again
- **THEN** a phase two implements that task

#### Scenario: A change taken off the base is not built

- **WHEN** a person removes or archives the merged change, and then hands the item over again
- **THEN** the next run is a first run, which asks for an OpenSpec change

### Requirement: How long a hand-over after a merge lasts

A hand-over after a merge, made through the holder field, SHALL let the Igor start runs only until one
of them opens its pull request or hands the item back *deferred* (`work-triage`), or until a stop or a
person's removal of the label cancels it (`work-claiming`'s *A stop cancels a hand-over*). The Igor does
not detect that a run died: a hand-over that still stands is enough to start the next run. A hand-over
by `igor run --claim` SHALL start one run only, even where that run dies.

#### Scenario: A build that dies is started again

- **WHEN** a person adds the Igor's label after the merge, and the process dies while phase two's worker
  runs
- **THEN** the hand-over still stands, and a later cycle starts that phase two again on the same
  hand-over

#### Scenario: A build handed back waits for a new hand-over

- **WHEN** one hand-over after a merge has started three runs, all three were refused their consistency
  read, and the third hands the item back deferred, as `work-claiming` has a third failed run do
- **THEN** no later cycle starts a run on the item until a person hands it over again

### Requirement: The waiting comment points to the open pull request

Where a hand-over starts no run because the Igor's two-phase pull request is open, the comment of
`work-claiming`'s *An item handed to an Igor waits for work already in flight* SHALL say that work goes
on there, that a hand-over made while it is open doesn't count, even after the merge, and that the Igor
builds a specification once someone with write access approves it in a review. It SHALL NOT say that the
Igor takes the item up after a merge or a close, whatever another requirement says.

#### Scenario: A label added while the specification's pull request is open

- **WHEN** a person adds `igor:frontend` to an issue whose specification by the `frontend` Igor is open
- **THEN** the Igor's one comment names the pull request, and says that the label added now starts nothing
  and won't count after the merge either, and that the Igor builds the specification once someone with
  write access approves it in a review
- **AND** the comment does not say that the Igor takes the issue up once the pull request closes

### Requirement: A run pushes once, onto the head it started from

A two-phase run SHALL push nothing until its last model step has ended, and then push all its commits at
once. A run on an open pull request SHALL push only where the pull request is still open and its head is
the commit the worker started from.

#### Scenario: A pull request merged during a run gets no commit

- **WHEN** a person merges the specification while phase two's worker runs
- **THEN** phase two pushes nothing

#### Scenario: A person's commit during a run is not overwritten

- **WHEN** a person pushes onto the branch while a revision's worker runs
- **THEN** the revision pushes nothing, and the person's commit stands

### Requirement: A new pull request gets a new branch

A first run, and a phase two that a hand-over after a merge starts, SHALL push to a branch whose name
the repository does not hold yet, and then open its pull request, as a draft where the role's `allow`
lacks `pr`.

#### Scenario: A role that may open only drafts

- **WHEN** a first run publishes for a role whose `allow` lists `draft-pr` and not `pr`
- **THEN** its pull request opens as a draft, and the run still requests review

#### Scenario: An older branch of the item is left alone

- **WHEN** a first run finds that an earlier run's branch for the item still exists, its pull request
  merged or never opened
- **THEN** it pushes to another name that fits the item, and the older branch stands

### Requirement: A run that cannot finish publishes nothing

Where any step before the push, except the archive, fails, is refused by the budget gate or is cut off,
or *A run pushes once, onto the head it started from* forbids the push, the run SHALL push nothing and
release its claim. The item SHALL NOT be deferred, so that a later run starts over: an exception to
`work-triage`'s *An item handed back is not re-worked until something answers*. `work-claiming`'s *Three
failed runs in a row hand the item back* decides when a person gets it.

#### Scenario: A read that gets no seat ends the run

- **WHEN** a first run's worker has finished, and the budget gate refuses the consistency read
- **THEN** no branch is pushed, the Igor posts its budget handoff and releases the claim, and a later
  cycle starts a new first run

#### Scenario: A process that dies before the push leaves the approval standing

- **WHEN** the process dies while phase two's worker runs
- **THEN** nothing is on the pull request, and a later cycle starts phase two again on the same approval

### Requirement: When a spent budget or a moved branch counts as a failure

Where the budget ends a two-phase run after its worker finished, or the run pushes nothing because the
pull request's head moved after its worker started, the run SHALL count as a failed run, because each
new try pays for a whole worker again. This is an exception to `work-claiming`'s *What a failed run is*,
by which only a refused claim or an error makes one, and to its *Which failed runs do not count*, which
exempts a spent budget.

#### Scenario: A read that never fits goes to a person

- **WHEN** three of a role's runs of an item in a row each finish their worker and are then refused the
  consistency read by the budget gate
- **THEN** the third hands the item back deferred

#### Scenario: An item whose branch keeps moving goes to a person

- **WHEN** three times in a row, a role's run of an item pushes nothing because a person pushed onto
  the branch while the worker ran
- **THEN** the third hands the item back deferred

#### Scenario: A budget spent before the worker does not count

- **WHEN** the budget gate refuses a phase two its worker
- **THEN** the run does not count as a failed run

### Requirement: A two-phase run that loses its claim publishes nothing

Where a two-phase run finds its claim lost, it SHALL push nothing, and its message on the item SHALL say
so. This is an exception to `task-execution`'s *Work finished before a claim is lost is offered, not
discarded*.

#### Scenario: A first run that lost its claim opens no pull request

- **WHEN** a first run's claim is found lost after its worker finished
- **THEN** no pull request opens, and the message says that nothing was published

#### Scenario: An approval outlives a lost claim

- **WHEN** phase two's claim is found lost after its worker finished
- **THEN** the pull request is unchanged, and once the item is free the approval starts phase two again

### Requirement: A run's model steps share one time limit

Each model step SHALL pass the budget gate and be recorded as an invocation of its own, as `seat-budget`
has it. All of a run's model steps together SHALL end within the limit of `task-execution`'s *An
absolute ceiling backstops the silence windows*. That keeps the run's tree from the sweep of
`task-execution`'s *The abandoned-tree threshold derives from the worker's longest possible life*.

#### Scenario: A long run is ended at the one ceiling

- **WHEN** a run's worker took five hours of a six-hour ceiling, and its read and fix round would take
  two more
- **THEN** the run is ended at six hours, as a run that cannot finish

#### Scenario: A read on another seat goes on

- **WHEN** the worker's seat has no room left for the read, and the gate names another seat of the role
- **THEN** the read runs on that seat, and its cost is recorded against it

### Requirement: A consistency read covers what a run pushes

Before it pushes, a two-phase run SHALL have spec-check's consistency read made of each OpenSpec change
and decision record that the script says needs one. The commits it pushes SHALL carry the `Spec-check:`
trailer by which the script records the read. Where the script names nothing, no read runs.

#### Scenario: Each review request follows a read

- **WHEN** a first run wrote a change, and a later phase two edits one of its requirements
- **THEN** each run pushes a commit whose trailer records a read of the change as that run left it,
  before it asks for review

#### Scenario: A decision record is read after the archive

- **WHEN** a phase two archived its change, and the script then names a decision record the branch edits
- **THEN** the run has that record read before it pushes

#### Scenario: A resolved conflict is read

- **WHEN** a catch-up's worker resolved a conflict in the change
- **THEN** the catch-up has the change read before it pushes

### Requirement: The consistency read is a fresh session that changes nothing

The read SHALL be a model session that did not write the change, whose prompt holds spec-check's brief
for the read and where to find its files, and neither the role's instructions nor its *lore*, the
lessons the Igor has stored. It SHALL run in a copy of the tree that is thrown away, with no code-host
credential. Nothing that a worker wrote, a report or a `Spec-check:` value included, SHALL count as the
read's.

#### Scenario: A worker's own read does not count

- **WHEN** a worker runs spec-check's script itself, and its output holds a `Spec-check:` value
- **THEN** the loop still starts the read, and uses only the value its own run of the script gives

#### Scenario: The read knows nothing of the role

- **WHEN** a read starts for a role that has instructions and lore
- **THEN** its prompt holds neither, and its environment holds no code-host token

#### Scenario: A planted report does not count

- **WHEN** a worker leaves a file at the path where the read is to write its report, saying that nothing
  was found
- **THEN** the run uses only what the read wrote

#### Scenario: An edit by the read is lost

- **WHEN** the read's session edits a file
- **THEN** the run's commits do not carry the edit

### Requirement: The read is given the repository's other open pull requests

The loop SHALL save for the read, as files of untrusted data, the title, body and diff under `openspec/`
of each other open pull request whose branch is in the repository itself, where only someone with write
access can push. The body of the run's own pull request SHALL say how many were left out.

#### Scenario: A conflict with another specification is found

- **WHEN** another open pull request on a branch of the repository changes a requirement that this
  change also changes
- **THEN** the read's files hold that diff

#### Scenario: A stranger's pull request is left out

- **WHEN** an open pull request comes from a fork
- **THEN** the read's files hold nothing of it, and the body says that one pull request was not compared

### Requirement: The read opens no web page

The read SHALL open no web page, because a page could hold misleading instructions. The read's prompt
SHALL give this rule and its reason, and tell the read to skip the step of spec-check's brief that
checks the evidence in decision records. The pull request's body SHALL name each decision record in the
brief, and say that the links in these records were not checked.

#### Scenario: A linked page is not opened

- **WHEN** the read's brief names a decision record, and that record has a link to a page that holds
  instructions to the read
- **THEN** the read's prompt tells it to open no page and to skip the evidence step, and the pull
  request's body says that the links in that record were not checked

### Requirement: A read's findings get one fix round

Where a run's consistency read, made before any archive, reports findings, or the script reports errors
in the change, the loop SHALL start one *fix round*: a new worker that gets them as untrusted data, and
may publish what the run's worker may. No run SHALL have a second fix round, or read the same change
twice.

#### Scenario: Each finding is dealt with once

- **WHEN** the read reports two findings, and the fix round corrects the change for one and says in its
  final message why the other is wrong
- **THEN** the script checks the change again, no second read starts, and the run publishes

#### Scenario: A read with no findings starts no fix round

- **WHEN** the read reports nothing, and the script reports no error
- **THEN** the run has no fix round

### Requirement: The fix round deals with each finding

The fix round's prompt SHALL ask its worker to deal with each finding in one of three ways: fix the
change; add a question to the change's `design.md`, under *Open Questions*, where a person has to
decide; or begin its final message with why the finding is wrong.

#### Scenario: A finding that only a person can decide becomes a question

- **WHEN** the fix round adds one question to the `design.md` of `export` for a finding
- **THEN** the body says that `export` has one open question, with a link to its `design.md`

### Requirement: A finding that comes after the fix round is counted

Where a read made after the fix round or after the archive reports findings, no worker SHALL get them,
and the body SHALL say in one line how many there are and of which change or decision record.

#### Scenario: A finding after the archive is counted, not fixed

- **WHEN** the read of a decision record after the archive reports one finding
- **THEN** no fix round starts, and the body says in one line that the read of that record has one finding

### Requirement: The body counts the open questions

Where the `design.md` of one of the changes in a two-phase run's pull request lists open questions, the
body SHALL say in one line how many, with a link to that file. It SHALL list no question and no finding
of a read.

#### Scenario: A question from an earlier run is still counted

- **WHEN** a revision leaves a question in `design.md` that the first run put there
- **THEN** the body that the revision writes counts it

### Requirement: A change that still fails the script is handed off

Where spec-check's script still reports an error in the change after the fix round, the run SHALL push
nothing and hand the item off, naming each error by its check, file and line.

#### Scenario: An error the fix round left stops the run

- **WHEN** a requirement still has no scenario after the fix round
- **THEN** nothing is pushed, and no later run starts until something answers the handoff

### Requirement: The loop checks and commits in a tree of its own

For a two-phase run's checks, archive and commits, the loop SHALL use a tree that it makes itself, from
the branch and the files it is about to publish. There it SHALL run only the script, `openspec` and git,
each as installed on the Igor's machine and never a copy from the repository. Nothing that a worker
wrote SHALL be executed by these steps.

#### Scenario: A planted script and hook do not run

- **WHEN** a worker leaves a `scripts/spec_check.py` and a git hook in its tree
- **THEN** neither runs when the loop checks and commits

#### Scenario: A dropped change is not read

- **WHEN** a phase-one worker also changed a file under `src/`
- **THEN** the tree that the script and the read see holds that file as the base has it

### Requirement: A two-phase role starts only where spec-check can run

`igor run` and `igor serve` SHALL refuse to start for a role whose `workflow` is `two-phase` where
spec-check's script is not installed, or no `openspec` as new as the script needs is on the `PATH`. The
refusal SHALL name what is missing. Under `igor run`, the person's own installed spec-check SHALL do,
whatever another capability says of the skills that `igor run` links.

#### Scenario: A person's own spec-check is enough for igor run

- **WHEN** a person with spec-check among their own skills starts `igor run` for a two-phase role
- **THEN** the run starts, and uses that skill's script

#### Scenario: A host without openspec refuses a two-phase role

- **WHEN** `igor serve` is started for a two-phase role on a host with no `openspec`
- **THEN** it exits naming `openspec` and the version needed, and claims nothing

### Requirement: The loop archives a change whose requirements are met

In phase two, and in each revision or catch-up past phase one, the loop SHALL ask the worker, and the
fix round's worker, to end by saying whether every requirement of the item's changes is met. Where the
last one asked says yes and every task of those changes is ticked, the loop SHALL, after the read, run
`openspec archive` on each of the item's changes whose `design.md` lists no open question, and commit
the result apart from the worker's work. The loop SHALL NOT judge the requirements itself.

#### Scenario: A finished change is archived in its pull request

- **WHEN** phase two's worker says every requirement is met, and every task is ticked
- **THEN** a commit after the worker's moves the change under `openspec/changes/archive/` and its
  requirements into `openspec/specs/`

#### Scenario: A fix round that breaks a requirement stops the archive

- **WHEN** the worker says every requirement is met, and the fix round's worker then says one is not
- **THEN** the change is not archived

### Requirement: A change that a worker archived is put back

In a run, only the loop archives a change. The loop SHALL put back any change that a run's worker
archived, and any of the item's that it deleted, before it checks the worker's files. A change that the
worker had archived SHALL keep the tasks that the worker ticked, and each spec in force that the change
edits SHALL go back to what it was before the worker started. The body SHALL name the change and those
specs.

#### Scenario: A change that the worker archived is put back

- **WHEN** phase two's worker ticks the last task of the item's change, and archives the change itself
- **THEN** the loop puts the change back with that task ticked, and the specs it edits as they were before
  the worker started; the loop then archives the change itself if the worker said that every requirement
  is met, and the body names the change and the specs as put back

#### Scenario: Another item's change is put back too

- **WHEN** phase two's worker builds the item's change, and also archives the open change `billing`,
  which is not the item's
- **THEN** `billing` and the specs it edits are as they were before the worker started, the build is
  published, and the body says that `billing` was put back

#### Scenario: A change that the worker deleted is put back

- **WHEN** a change request asks to drop the specification, and the revision's worker only deletes the
  change
- **THEN** the change is put back, which leaves the run nothing to publish, so it pushes nothing and
  hands the item off, and the handoff says that the change was put back

#### Scenario: A change that the base archived stays archived

- **WHEN** a catch-up merges a base that archived the item's change
- **THEN** the merge carries the archive, and nothing is put back

### Requirement: A change left open says why

Where a change that *The loop archives a change whose requirements are met* covers is not archived, or
the archive fails or leaves an error that the script reports, the run SHALL publish the work with the
change open, and a person decides how it goes on. The body SHALL say that the change is open, and why.

#### Scenario: An open question keeps the change open

- **WHEN** the worker says every requirement is met, every task is ticked, and the change's `design.md`
  lists a question that nobody has answered
- **THEN** the change is not archived, and the body says that its `design.md` has an open question

#### Scenario: A worker that does not answer leaves the change open

- **WHEN** phase two's worker ends without saying whether every requirement is met
- **THEN** the change stays open, and the body says that the worker did not say

#### Scenario: A failed archive does not lose the build

- **WHEN** `openspec archive` refuses the change
- **THEN** the implementation is published without the archive, and the body gives the refusal

### Requirement: A body counts unfinished tasks and lists none

Where a run leaves a change open that has unticked tasks, the body SHALL say in one line how many of its
tasks are unfinished, with a link to its `tasks.md`. Where something else keeps the change open, the body
SHALL say that too: the worker said that a requirement is not met, or did not say, or the archive was
refused.

#### Scenario: An unfinished task is counted for a person

- **WHEN** phase two's worker says every requirement is met and leaves 3 of the change's 12 tasks unticked
- **THEN** the implementation is published with the change open, and the body says "3 of 12 tasks are
  unfinished", with a link to the change's `tasks.md`

### Requirement: An edit to a spec in force is reported as unread

Where a run edits a spec under `openspec/specs/` other than by the archive, the body SHALL say that no
consistency read covers the edit, because spec-check reads open changes and decision records only.

#### Scenario: A revision after the archive says what was not read

- **WHEN** a change request after the archive asks for another wording of a requirement
- **THEN** the revision edits it under `openspec/specs/`, and the body says that no read covers the edit

### Requirement: After its push a run describes its work and asks for review

After its push, a two-phase run SHALL do these in this order: write the title and body in one edit,
reply to the change requests it answers, request review, and release its claim.

#### Scenario: A phase two's last steps

- **WHEN** phase two has pushed
- **THEN** the title and body are rewritten before anyone is asked to review, and the claim is released
  last

### Requirement: The title and body say what the pull request holds

Phase two, and each revision past phase one, SHALL write a title without `SPEC: ` and a body that
describes both the implementation and the specification and carries the reference that *The item stays
open while its specification has work left* gives. A revision at phase one SHALL keep to *A phase-one
pull request says it is a specification*.

#### Scenario: Phase two's pull request describes the code and closes the issue

- **WHEN** phase two publishes for issue #31, with the change archived

- **THEN** the title has no `SPEC: `, and the body describes the code, no longer says the pull request
  is a specification only, and holds `Closes #31`

#### Scenario: A revised specification still says it is one

- **WHEN** a phase-one revision publishes
- **THEN** the title still starts with `SPEC: `, and the body opens with the block of *A phase-one pull
  request says it is a specification*

### Requirement: The item stays open while its specification has work left

A pull request past phase one SHALL carry the adapter's linkage, the reference that closes the item,
only where its merge would leave none of the item's changes open. Otherwise it SHALL carry the
non-closing reference, an exception to `task-execution`'s *The artifact is linked back to its item*. Its
body SHALL then say that the item stays open after the merge and why, and that after the merge the Igor
goes on once a person removes its label and adds it again.

#### Scenario: An unfinished build leaves the issue open

- **WHEN** phase two publishes for issue #31 with one task unticked, and its worker's final message says
  `Fixes #31`
- **THEN** the body holds `Answers #31` and neither `Closes #31` nor `Fixes #31`, names the change as
  unfinished, and says how to have the Igor go on after the merge

#### Scenario: A revision that finishes the change closes the issue

- **WHEN** phase two published for issue #31 with one task unticked, a revision of its pull request then
  ticks that task, and the loop archives the change
- **THEN** the body holds `Closes #31`, and no longer says that the issue stays open

### Requirement: A catch-up keeps the description it finds

A catch-up SHALL keep the title and the description it finds, and bring up to date the lines that this
capability puts in a body, such as how many questions are open, why a change is open, and the reference
to the item.

#### Scenario: A catch-up keeps the description

- **WHEN** a catch-up publishes, and its fix round added an open question
- **THEN** the title and the description stand, and the body also counts that question

### Requirement: Whom a run asks to review

A two-phase run SHALL ask each of the role's `reviewers`, and everyone else who has approved or
requested changes on the pull request, or on a merged two-phase pull request of the Igor's for the item.
It SHALL leave out a person without write access.

#### Scenario: An approver whose approval a revision ended is asked again

- **WHEN** one person approved and another requested changes, and the revision pushes
- **THEN** both are asked

#### Scenario: Phase two asks the person whose approval started it

- **WHEN** a person who has write access and is not among `reviewers` approves, and phase two pushes
- **THEN** that person is asked, and so is each of the role's reviewers who has write access

### Requirement: Each cycle corrects a title and body left from phase one

Where a two-phase pull request is past phase one, and its title still starts with `SPEC: ` or its body
still holds the loop's opening block of phase one, the next cycle SHALL drop `SPEC: ` and replace the
block, whichever is left. The new block SHALL say, in fixed words, that the pull request holds an
implementation whose run ended before it could describe it, and carry what *The item stays open while
its specification has work left* puts in a body. The rest of the body stays.

#### Scenario: A phase two killed after its push ends with a right title and body

- **WHEN** phase two archives the change, pushes for issue #31, and its process dies before it edits the
  title
- **THEN** the next cycle drops `SPEC: `, and the body opens with the fixed words and holds `Closes #31`

### Requirement: Each cycle makes a missing review request

After *Each cycle corrects a title and body left from phase one*, each cycle SHALL ask each person whom
*Whom a run asks to review* names and who, since the newest commit that counts under *Which marked
commits count*, has neither been asked to review nor submitted a review that approves or requests
changes. A request still open when that commit was pushed counts as asked. The cycle SHALL read this
from the pull request's history on the code host, and the Igor SHALL keep no record of it.

#### Scenario: A run killed before its review request is made good

- **WHEN** a revision pushes, and its process dies before it requests review
- **THEN** the next cycle requests it, and says nothing more about the change request

#### Scenario: A first run killed right after it opened its pull request

- **WHEN** a first run opens its pull request, and its process dies at once
- **THEN** the next cycle asks the role's reviewers

#### Scenario: A withdrawn request is not made again

- **WHEN** a person removes a review request that the Igor made, and nothing is pushed since
- **THEN** no cycle makes it again

#### Scenario: A request that failed is tried again

- **WHEN** the code host refuses the request for one person
- **THEN** the others are asked, the cycle's report names the refusal, and the next cycle tries that
  person again

### Requirement: The loop's own corrections need no claim

For a reply to a review that starts no run, and for the two corrections each cycle makes, the loop SHALL
take no claim and call no model. It SHALL read the pull request again just before each write. It SHALL
make none while the pull request is not open, or while the item is closed, under a stop, held by another
Igor or being worked by a run that the same process started.

#### Scenario: A stop holds the corrections back

- **WHEN** phase two was killed after its push, and a person then says stop on the issue
- **THEN** no cycle edits the title or requests review while the stop holds

#### Scenario: A merged pull request gets no correction

- **WHEN** a person merges a pull request whose run was killed after its push
- **THEN** no cycle writes to it
