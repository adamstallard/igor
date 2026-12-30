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

Where an item is deferred by a handoff on it and the Igor's own two-phase artifact for it is
open, a review that `two-phase-workflow` counts as actionable, submitted on that artifact after
the handoff, SHALL answer that handoff while it stays actionable, whatever *An item handed back is not re-worked until something answers* lists as answers. This
holds for every handoff that defers the item, whatever failure caused it.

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
  edits it, a person hands it to the Igor, or someone submits an actionable review on the
  artifact after the handoff

### Requirement: No verdict of triage holds a run on the Igor's open artifact

A verdict by which a role's triage turned an item down SHALL NOT hold back a revision, a phase two,
a consistency read or a late finish on the Igor's own open two-phase artifact for that item. This is an exception to
*An item triage turns down on an answer stays deferred* and *Only a new answer reopens a declined
item*. An unanswered handoff still holds such a run.

#### Scenario: An approval after a no starts phase two

- **WHEN** triage turned an item down on a "no", a person then had the Igor work the item by adding
  its label, that run opened a phase-one artifact, and a person with authority approves it
- **THEN** the item passes the deferral gate, though nobody has commented on it since the "no"
- **AND** phase two starts once the item passes the other gates a resumed item goes through

#### Scenario: A handoff from before the pull request still holds a due read

- **WHEN** an Igor handed an item back and nothing has answered, a person then named the item to
  `igor run --claim`, that run opened a phase-one artifact, and a consistency read of it falls due
- **THEN** the read waits until something answers the handoff, though a conflict on the same pull
  request would be resolved meanwhile

### Requirement: What answers the notice about a merged specification

Where the Igor's merged-spec notice defers an item, only what these requirements of
`two-phase-workflow` name SHALL lift the deferral: *A writer's reply of "build" starts the build of a spec merged unapproved*
and *A hand-over is the go for a spec merged unapproved*. A writer's edit to the item and any other
reply of a writer's do not, though *Only a writer answers a deferral* has them answer other deferrals.

#### Scenario: An edit to the item leaves the item waiting

- **WHEN** the Igor has posted its merged-spec notice on an item, and the item's body is edited
- **THEN** the item stays deferred

#### Scenario: A writer's other reply leaves the item waiting

- **WHEN** the Igor has posted its merged-spec notice on an item, and a person with write access
  replies "what would this cost" without mentioning the Igor
- **THEN** the item stays deferred, and triage does not read the reply

### Requirement: A mention's verdict does not hold back a resume

Triage can decide that a mention gets work on an item, and the mention can then wait, as for a seat or
for `conversation_share`. Meanwhile the Igor SHALL still bring its own open two-phase artifact for that
item up to date, resume it, and build its merged specification, as `two-phase-workflow` says. This is an exception to #257's *Discovery's copy of an item follows
the mention's verdict*, under which a cycle does nothing with the item that discovery returned.

#### Scenario: An approval is built while a mention waits for its share

- **WHEN** a mention asks for a change on the Igor's phase-one pull request, triage gives it that work,
  it waits because `conversation_share` is spent, and a person with authority then approves the pull
  request
- **THEN** phase two starts without waiting for the share

### Requirement: An own two-phase artifact with a review or a read waiting is not skipped as in flight

Whatever *Items with work already in flight are skipped* says, triage SHALL NOT skip an item
for work in flight where that work is the triaging Igor's own two-phase artifact and
`two-phase-workflow` has the Igor act on it: resume it for an actionable review or a consistency
read that is due, or reply to an approval. The item is then a candidate. Before the Igor
claims it for a resume, it SHALL pass the gates `two-phase-workflow` names; a reply takes no claim.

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
