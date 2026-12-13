## ADDED Requirements

### Requirement: A two-phase reply on the pull request defers nothing

Where a revision or phase two of the two-phase workflow (`two-phase-workflow`) leaves nothing to
publish and the Igor replies on its pull request, the Igor SHALL NOT make the record that keeps
a handed-back item from being worked again.

#### Scenario: A two-phase reply on the artifact defers nothing

- **WHEN** a revision of the Igor's two-phase artifact changes nothing, and the Igor replies on
  the artifact saying so
- **THEN** the item is not recorded as handed back

### Requirement: An actionable review answers a handoff

Where an item is deferred by a handoff on the item and the Igor's own two-phase artifact for it
is open, a review that `two-phase-workflow` counts as actionable, submitted on that artifact
after the handoff, SHALL count as an answer to that handoff for as long as it stays actionable,
so that the deferral no longer holds the item, whatever *An item handed back is not re-worked
until something answers* lists as answers.

#### Scenario: An actionable review answers a handoff

- **WHEN** an item was handed back with a message on the item while the Igor's own two-phase
  artifact for it is open, and a person then submits a review on that artifact that
  `two-phase-workflow` counts as actionable
- **THEN** the deferral no longer holds the item, although nobody replied on the item or
  edited it

#### Scenario: A review after a handoff lifts the deferral

- **WHEN** a run handed the item off with a message on the item, which deferred it, and a person
  with authority then approves the Igor's open phase-one artifact
- **THEN** the item passes the deferral gate though nobody replied on the item
- **AND** phase two starts once the item passes the other gates a resumed item goes through

#### Scenario: A review from before the handoff does not lift it

- **WHEN** phase two failed and handed the item off with a message on the item, having committed
  nothing and replied to nothing on the artifact, so that the approval that started it is still
  actionable
- **THEN** the item stays deferred until a person with write access replies on the item or
  edits it, or someone submits an actionable review on the artifact after the handoff

### Requirement: The question about a merged specification is answered only with write access

Where an item is deferred by the Igor's question whether to build a specification merged
without an approval (`two-phase-workflow`), *Only a writer answers a deferral* SHALL say whose reply lifts the deferral, and the reply's
words SHALL NOT be read. No edit SHALL lift it, whatever that requirement says of an edit,
with one exception: the hand-over that `two-phase-workflow`'s *A hand-over is the go for a
spec merged unapproved* counts.

#### Scenario: A comment with write access lifts the deferral

- **WHEN** the Igor has asked whether to build a merged specification, and a person with write
  access to the repository comments on the item
- **THEN** the item is no longer deferred

#### Scenario: A comment without write access leaves the question standing

- **WHEN** the Igor has asked whether to build a merged specification, and a person without
  write access comments on the item
- **THEN** the item stays deferred

#### Scenario: An edit to the item leaves the question standing

- **WHEN** the Igor has asked whether to build a merged specification, and the item's body is
  edited
- **THEN** the item stays deferred

### Requirement: An own two-phase artifact with a review or a read waiting is not skipped as in flight

Whatever *Items with work already in flight are skipped* says, triage SHALL NOT skip an item
for work in flight where that work is the triaging Igor's own two-phase artifact and
`two-phase-workflow` has the Igor resume it: for an actionable review, for a consistency read
that is due, or to finish or start over a run that ended with its record open. The item is then a candidate, and passes the gates `two-phase-workflow` names for
such a resume before it is claimed.

#### Scenario: An approved specification of one's own is a candidate

- **WHEN** an item's in-flight artifact is this Igor's own phase-one artifact and carries an
  actionable approval
- **THEN** it is not skipped, and is resumed for phase two

#### Scenario: A specification of one's own with changes requested is a candidate

- **WHEN** an item's in-flight artifact is this Igor's own phase-one artifact and carries an
  actionable change request
- **THEN** it is not skipped, and is resumed for a revision

#### Scenario: A specification awaiting review is still skipped

- **WHEN** an item's in-flight artifact is this Igor's own phase-one artifact and carries no
  actionable review
- **THEN** it is skipped, as work in flight

#### Scenario: A specification of one's own whose read is due is a candidate

- **WHEN** an item's only open artifact is this Igor's own two-phase pull request, and
  `two-phase-workflow` says a consistency read of it is due
- **THEN** the item is a candidate, for the read alone

#### Scenario: A specification of one's own whose run ended unfinished is a candidate

- **WHEN** an item's only open artifact is this Igor's own two-phase artifact, its pull request
  or the branch a run pushed before opening one, no read is due on it, and a run on that artifact waits for a later cycle to finish it under `two-phase-workflow`
- **THEN** the item is a candidate, only for the steps that run left undone: at phase two, the
  archive step and the new title; the body, a reply the run owed, opening the pull request where
  the run has not yet opened it, the review request, and the entry that closes the record
- **AND** where the run owes only a handoff whose closing entry failed, the item is a candidate
  for that closing entry and handoff alone, as `two-phase-workflow`'s *A handoff that closes a
  record is posted only after its closing entry* has it
- **AND** where the held store keeps nothing for that run, the item is a candidate for its
  start-over instead


#### Scenario: An approval after phase two published is still skipped

- **WHEN** an item's in-flight artifact is this Igor's own, phase two has published on it as
  `two-phase-workflow` defines that, and a person with authority approves it
- **THEN** it is skipped: no review is actionable for that phase but a change request, because
  nothing is left for the Igor to do after phase two but merge, which a person does

#### Scenario: An approval of a specification that holds other paths is not skipped

- **WHEN** an item's in-flight artifact is this Igor's own phase-one artifact, holds other
  paths as `two-phase-workflow` defines that, and carries an actionable approval
- **THEN** it is not skipped: the loop answers the approval or starts phase two, as
  `two-phase-workflow`'s *An approval of a specification that holds other paths is answered,
  not built* and the requirement after it say

#### Scenario: A change request past phase one is a candidate

- **WHEN** an item's in-flight artifact is this Igor's own, past phase one, and carries an
  actionable change request
- **THEN** it is not skipped, and is resumed for a revision of the implementation
