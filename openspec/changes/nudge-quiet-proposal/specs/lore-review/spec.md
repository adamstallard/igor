## ADDED Requirements

### Requirement: A quiet proposal is told so on its own pull request

Where reconciliation finds an open proposal that has gone quiet past the window, it SHALL post a
comment on that pull request saying so, called its *nudge*. It SHALL do so whether the destination's
merge-triggered job or a person runs it, because the assignees are owed the same notice either way.
The window is measured from the instant of the proposal's last activity, not from the start of that
day.

#### Scenario: Quiet proposal reached from the merge-triggered job

- **WHEN** reconciliation runs in the destination's merge-triggered job and finds an open
  proposal quiet past the window
- **THEN** a comment saying so appears on that pull request
- **AND** no issue or other item is opened anywhere

#### Scenario: Quiet proposal reached from a terminal

- **WHEN** a person runs reconciliation and it finds the same quiet proposal
- **THEN** the comment is posted just as the job would have posted it
- **AND** the stale line is still printed to stdout

#### Scenario: Activity late in a day counts from its instant

- **WHEN** a proposal's last activity was late in a day, and less than the window has passed since
  that instant
- **THEN** no comment is posted, though the window has passed since the start of that day

### Requirement: Reconciliation opens nothing to report a quiet proposal

The comment is the only thing reconciliation adds on GitHub to report a quiet proposal: it MUST NOT
open an issue, a discussion or any other item of its own for that. The destination's merge-triggered
template SHALL grant the permission commenting on a pull request needs, and SHALL NOT grant any
further permission that would let the job open items.

#### Scenario: The template opens nothing

- **WHEN** the template's permissions are read
- **THEN** they allow commenting on a pull request
- **AND** grant nothing that would let the job open an issue

### Requirement: The nudge mentions nobody

The comment MUST NOT @mention anyone, as a proposal's pull request body MUST NOT. The assignees need
no mention, because assignment already subscribes them to the pull request and its comments.

#### Scenario: Nobody is mentioned

- **WHEN** the comment addresses the proposal's assignees
- **THEN** it names them as plain text and contains no @mention

### Requirement: A quiet proposal with no assignees is still nudged

Where a quiet proposal has no assignees at all, the comment SHALL still be posted, and the run SHALL
say in its output that nobody was notified, because an empty list of assignees does not say so
plainly.

#### Scenario: Nobody is assigned

- **WHEN** a quiet proposal has no assignees
- **THEN** the comment is posted anyway
- **AND** the run states that nobody was notified

### Requirement: The nudge leaves the stdout report as it is

The line that reconciliation prints to stdout for a quiet proposal, its *stale line*, SHALL read
exactly as it would had no comment been posted, because stdout serves whoever ran the command and
the comment serves the assignees.

#### Scenario: The stale line is printed beside the nudge

- **WHEN** reconciliation posts a comment on a quiet proposal
- **THEN** stdout still carries the proposal's stale line, worded as it is where no comment is posted

### Requirement: One nudge per quiet spell, and the comment is the record

A quiet spell starts at the proposal's last activity. Reconciliation SHALL comment at most once per
quiet spell, though it runs on every merge and whenever a person invokes it, because people come to
ignore an announcement that repeats. *Runs that overlap may each nudge* and *A deleted nudge counts
as never posted* are the exceptions. Whether it has already commented SHALL be read back from the
pull request's own comments, not from a note kept anywhere else.

#### Scenario: Many runs, one comment

- **WHEN** five merges land in a day and the job reconciles on each
- **THEN** the quiet proposal carries one nudge, not five

#### Scenario: A local sweep adds nothing to what the job said

- **WHEN** a person reconciles after the merge-triggered job has already nudged a proposal
- **THEN** no second comment is posted

### Requirement: A deleted nudge counts as never posted

Where somebody deletes a nudge, reconciliation SHALL treat it as never posted, because no comment
shows it. Posting that nudge had moved the pull request's last update, so the proposal then counts as
quiet from when the nudge was posted, and reconciliation nudges again once the window has passed from
that time.

#### Scenario: The nudge was deleted

- **WHEN** somebody deletes the nudge from the pull request, and the window passes, counted from when
  that nudge was posted, with no further activity
- **THEN** a later run posts a nudge

### Requirement: Runs that overlap may each nudge

Where two runs each read a quiet proposal's comments before either has posted, each MAY post a
nudge, because preventing that would take a lock kept outside the comments. No later run SHALL nudge
the proposal again for that quiet spell.

#### Scenario: Two overlapping runs each nudged

- **WHEN** a job's run and a person's run have each nudged a proposal, neither having seen the
  other's comment, and nothing else has happened on it
- **THEN** no later run posts another nudge
- **AND** the proposal is still reported from the day it went quiet, not from the day of either nudge

### Requirement: A nudge is recognized by its content, not its author

Reconciliation SHALL recognize its own nudge by the content of the comment's body, such as a marker
it put there, rather than by who authored it, because the merge-triggered job comments as the job's
actor and a person's local invocation comments as that person.

#### Scenario: A person's run posted the nudge

- **WHEN** the nudge on a quiet proposal was posted by a person's local invocation, and so is
  authored by that person rather than by the job's actor
- **THEN** a later run recognizes it as the nudge already posted
- **AND** posts no second one

### Requirement: A nudge is not activity on the proposal

Posting a nudge moves the pull request's activity timestamp, but reconciliation SHALL NOT count a
nudge as activity on the proposal. The report SHALL go on treating the proposal as quiet, and SHALL
state when it went quiet, never when it was nudged. While a nudge is still on the pull request, no
quiet spell SHALL be measured from it.

#### Scenario: A nudge does not make a proposal look active

- **WHEN** the only activity on a proposal since it went quiet is reconciliation's own nudge
- **THEN** the run still reports it as quiet
- **AND** states the date it went quiet, not the date of the nudge

### Requirement: A second nudge needs a new quiet spell

A second nudge SHALL follow only where the pull request has been active at an instant strictly later
than the last nudge's, and has then gone quiet past the window again. Apart from a nudge, activity is
anything that moves the time GitHub gives for the pull request's last update, such as a bot's label,
because GitHub's list of pull requests does not say who acted.

#### Scenario: Answered, then quiet again

- **WHEN** an assignee replies to the nudge, and the proposal then goes quiet past the window
  again
- **THEN** a second nudge is posted

#### Scenario: Ignored forever

- **WHEN** nobody responds to a nudge for a year
- **THEN** no further comment is ever posted
- **AND** the proposal continues to be reported to stdout on every run

### Requirement: The nudge distinguishes approving, rejecting and deferring

The comment SHALL state all three ways the proposal can end and SHALL distinguish them: merging
approves every candidate still present; deleting a candidate's file and then merging rejects that
candidate; closing without merging defers, rejecting nothing and leaving every candidate eligible
to be proposed again. It MUST NOT present the three as interchangeable ways of clearing the pull
request.

#### Scenario: All three endings are stated

- **WHEN** a nudge is posted
- **THEN** it states that merging approves, that deleting a candidate's file and then merging
  rejects it, and that closing without merging defers

#### Scenario: Deferring is stated as reversible

- **WHEN** the nudge describes closing without merging
- **THEN** it states that nothing is rejected and the candidates may be proposed again

### Requirement: The nudge says that rejecting is the one remembered

The comment SHALL say that, of the three endings, rejecting is the one that is remembered: a
rejected candidate is not proposed again unless its record in `rejected/` is deleted.

#### Scenario: Rejecting is marked as remembered

- **WHEN** the nudge describes deleting a candidate's file and merging
- **THEN** it states that the rejection is remembered, so the candidate is not proposed again
- **AND** that deleting its record in `rejected/` is what undoes that

### Requirement: The nudge stands on its own

The comment SHALL say when the proposal went quiet and how long it had been quiet when the comment
was posted, so it is readable by somebody who did not see the run that posted it. It SHALL name the
store-level `reviewers` as who else can act where the assignees cannot, or say that none are
configured.

#### Scenario: The comment stands on its own

- **WHEN** somebody reads the nudge months later
- **THEN** it says when the proposal went quiet and how long it had been quiet when the nudge was
  posted
- **AND** names the store reviewers, or says that none are configured

### Requirement: A nudge that cannot be posted fails the run

Reconciliation SHALL finish the promotions and rejections it owes whether or not it can comment.
Where a nudge cannot be posted, it SHALL report the failure with GitHub's own message, and SHALL exit
non-zero, because people look at a failed run and not at the log of one that succeeded. Where what is
missing is the permission to comment on a pull request, the report SHALL name that permission.

#### Scenario: The job's token may not comment

- **WHEN** the job's token may read pull requests but not write to them
- **THEN** the merged entries are still promoted and the deleted candidates still recorded as
  rejected
- **AND** the run names the missing permission and exits non-zero

#### Scenario: GitHub refuses the comment for another reason

- **WHEN** GitHub refuses the comment because of a rate limit
- **THEN** the report gives GitHub's own message

### Requirement: The template commits what a failed run wrote

The destination's merge-triggered template SHALL commit the promotions and rejections that
reconciliation wrote even where reconciliation then failed, because the runner's files are discarded
when the job ends.

#### Scenario: A nudge fails in the job

- **WHEN** the job's reconciliation writes a promotion and then fails because a nudge could not be
  posted
- **THEN** the job still commits the promotion

### Requirement: A run that cannot read a proposal's comments fails

Where reconciliation cannot read a quiet proposal's comments, it SHALL post no nudge on that
proposal and SHALL exit non-zero, naming what it could not read. It SHALL print no stale line for
that proposal, because without the comments it cannot tell whether a nudge moved the proposal's last
update, and so when the proposal went quiet. This is an exception to the rule in *Reconciliation
happens on invocation, not on a timer* that every quiet pull request is reported.

#### Scenario: One quiet proposal's comments cannot be read

- **WHEN** a proposal is quiet past the window, and reading its comments fails
- **THEN** no nudge is posted and no stale line is printed for it
- **AND** the run names the proposal by its URL and exits non-zero

### Requirement: A run that cannot read the recent comments fails

A proposal that was nudged within the window looks active, since the nudge moved its last update.
Where any open pull request was active within the window, reconciliation SHALL look for such
proposals by reading the repository's recent comments. Where that read fails, it SHALL say that a
recently nudged proposal may be missing from its stale lines, and SHALL exit non-zero.

#### Scenario: The recent comments cannot be read

- **WHEN** an open pull request was active within the window, and reading the repository's recent
  comments fails
- **THEN** the run says that a recently nudged proposal may be missing from its stale lines, and exits
  non-zero

### Requirement: A nudge that was not posted is tried again

Where a nudge could not be posted, nothing SHALL record it as delivered, so each later invocation
tries again, and posts it once the cause is cured.

#### Scenario: The next run tries again

- **WHEN** the permission is granted after a run failed to nudge
- **THEN** the next run posts the nudge

## MODIFIED Requirements

### Requirement: Rejection is deliberate and deferral is passive

Deleting a candidate's file and then merging SHALL count as rejecting that candidate. A rejected
candidate SHALL be recorded in the store's `rejected/` directory, and MUST NOT be re-proposed unless
that record is deleted. Closing a pull request without merging SHALL count as deferring: nothing is
rejected and those candidates may be proposed again.

#### Scenario: Deleted file is rejected

- **WHEN** a reviewer deletes a candidate's file and merges
- **THEN** that candidate is recorded as rejected
- **AND** it is not proposed again

#### Scenario: A rejection's record is deleted

- **WHEN** a rejected candidate's record is no longer in `rejected/` on the destination's default
  branch, and a later run would otherwise propose that candidate
- **THEN** the rejection does not stop it, and Igor may propose the candidate

#### Scenario: Closed without merging defers

- **WHEN** a pull request is closed without being merged
- **THEN** none of its candidates are recorded as rejected
- **AND** they remain eligible to propose again

### Requirement: The pull request body states the review contract

Each pull request body SHALL explain how to review: deleting a file rejects that entry, and the
rejection is remembered, so the entry is not proposed again unless its record in `rejected/` is
deleted; editing a file amends it; merging accepts everything still present; and closing without
merging defers without rejecting anything. It SHALL also carry each candidate's claim,
conditions, and every provenance link, so the derivation can be checked without leaving the
page.

#### Scenario: Contract is present

- **WHEN** a pull request is opened
- **THEN** its body states that deletion rejects and is remembered until the record in
  `rejected/` is deleted, editing amends, merging accepts, and closing without merging defers

#### Scenario: Derivation is checkable in place

- **WHEN** a candidate was derived from six comments
- **THEN** its section lists all six links with their authors and dates
