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
so that the deferral no longer holds the item.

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
- **THEN** the item stays deferred until someone replies on the item, edits it, or submits an
  actionable review on the artifact after the handoff

### Requirement: The question about a merged specification is answered only with write access

Where an item is deferred by the Igor's question whether to build a specification merged
without an approval (`two-phase-workflow`), only a person with write access to the repository
SHALL lift the deferral: by commenting on the item after the question, or by then handing it to
the Igor through its holder field. The comment's words SHALL NOT be read, but a stop lifts
nothing. No other reply and no edit SHALL lift it, whatever *An item handed back is not
re-worked until something answers* says.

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

## MODIFIED Requirements

### Requirement: Items with work already in flight are skipped

Triage SHALL skip an item the adapter reports work in flight on, except where: someone with
write access mentioned the Igor on it, and it gets what `directed-interaction`'s *A mention
narrows what an Igor may do* allows; the artifact in flight is the Igor's own and cannot merge;
or it is the Igor's own two-phase artifact with an actionable review (at phase one an approval
or change request, later a change request) or a consistency read due. The rule is universal and
MUST NOT be configurable; only its detection is adapter-supplied.

#### Scenario: Item with an open linked artifact skipped

- **WHEN** an item already has work in flight against it
- **THEN** triage skips it
- **AND** the reason recorded identifies work in flight

#### Scenario: Rediscovery after completion does not duplicate work

- **WHEN** an Igor has completed an item, unassigned itself, and the item is rediscovered
- **THEN** the open artifact is detected and the item is skipped
- **AND** no second artifact is produced

#### Scenario: Rule not overridable by configuration

- **WHEN** a role or org base attempts to disable the in-flight skip
- **THEN** validation fails, because duplicating work in review is never an organizational preference

#### Scenario: An Igor's own artifact that cannot merge is a candidate

- **WHEN** an item's in-flight artifact was produced by this Igor and no longer merges
- **THEN** it is not skipped

#### Scenario: A healthy artifact of one's own is still skipped

- **WHEN** an item's in-flight artifact was produced by this Igor and merges cleanly
- **THEN** it is skipped, as before

#### Scenario: Somebody else's conflicting artifact is not adopted

- **WHEN** an item's in-flight artifact was produced by another party and cannot merge
- **THEN** it is skipped, because it is theirs

#### Scenario: A writer's mention on the Igor's own pull request passes

- **WHEN** someone with write access mentions the Igor on its own healthy open pull request,
  choosing an option the Igor offered in that pull request's description
- **THEN** the pull request is not skipped, and the Igor acts on the option

#### Scenario: A mention on an item with an open pull request is answered

- **WHEN** someone with write access asks the Igor "can you look at this?" on an issue that has
  an open pull request
- **THEN** the Igor answers the mention
- **AND** it neither claims nor works the item, because the issue has work in flight and
  `directed-interaction` then allows only an answer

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

#### Scenario: An approval past phase one is still skipped

- **WHEN** an item's in-flight artifact is this Igor's own and changes paths outside
  `openspec/changes/`, as it does once phase two has published, and carries an actionable
  approval
- **THEN** it is skipped, because nothing is left for the Igor to do after phase two but merge,
  which a person does

#### Scenario: A change request past phase one is a candidate

- **WHEN** an item's in-flight artifact is this Igor's own, past phase one, and carries an
  actionable change request
- **THEN** it is not skipped, and is resumed for a revision of the implementation
