## MODIFIED Requirements

### Requirement: Items with work already in flight are skipped

Triage SHALL skip any item the adapter reports as having work already in flight, unless the
in-flight artifact is the Igor's own and cannot merge, or is the Igor's own two-phase artifact
carrying an actionable review: at phase one an approval or a change request, and
past phase one a change request. This rule is universal and MUST NOT be configurable; only its
detection is adapter-supplied.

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

### Requirement: An item handed back is not re-worked until something answers

Where an Igor has handed an item back rather than producing something, that outcome SHALL be
recorded, and the item SHALL NOT be worked again while nothing has answered it. An answer is a
reply from anyone other than the Igor, or an edit to the item itself. The item SHALL NOT be
suppressed where the cause was a fact about the Igor rather than the item, such as a seat whose
token is unset, a command its allowlist refuses, a capacity never observed, or an exhausted budget.

The two-phase workflow (`two-phase-workflow`) makes three exceptions:

- Where a revision or phase two leaves nothing to publish, the Igor replies on its pull
  request, and the Igor SHALL NOT record the item as handed back.
- A review that `two-phase-workflow` counts as actionable, on the Igor's own open pull request
  and submitted after the handoff, SHALL count as an answer.
- Where the Igor has asked on an item whether to build its merged specification, a reply SHALL
  count as an answer only where a person with write access wrote it and `work-claiming` does
  not read it as a stop. A `Bot` account's reply never counts. An edit
  to the item SHALL NOT count as one.

#### Scenario: A handed-back item does not return unanswered

- **WHEN** an item was handed back and nothing has been said on it since, and the item itself
  is unchanged
- **THEN** it is not worked again

#### Scenario: The Igor's own handoff does not make an item fresh

- **WHEN** the only activity since the handoff is the Igor's own message
- **THEN** that alone does not make the item workable again

#### Scenario: A reply lifts the suppression

- **WHEN** anyone other than the Igor comments on a handed-back item
- **THEN** it is worked again

#### Scenario: An edit lifts the suppression

- **WHEN** a handed-back item is retitled, rewritten, relabelled, or its holder changes
- **THEN** it is worked again, whether or not anyone commented

#### Scenario: Running out of budget is not a decision about the item

- **WHEN** an item was handed back because the budget was exhausted
- **THEN** it is not suppressed, because nothing about the item produced that outcome

#### Scenario: A seat that could not be read is no more a decision about the item

- **WHEN** an item was handed back because the worker could not start, its seat's token unset
- **THEN** it is not suppressed, on the same grounds: the Igor's configuration produced that
  outcome, and the next item would meet it identically

#### Scenario: The record is a cache, not a source of truth

- **WHEN** the record is missing or unreadable
- **THEN** the item is worked again rather than the cycle failing

#### Scenario: A two-phase reply on the artifact defers nothing

- **WHEN** a revision of the Igor's two-phase artifact changes nothing, and the Igor replies on
  the artifact saying so
- **THEN** the item is not recorded as handed back

#### Scenario: An actionable review answers a handoff

- **WHEN** an item was handed back with a message on the item while the Igor's own two-phase
  artifact for it is open, and a person whose review `two-phase-workflow` counts then submits a
  review on that artifact that it counts as actionable
- **THEN** the item is worked again, although nobody replied on the item or edited it

#### Scenario: A question about a merged specification is answered only by a writer

- **WHEN** the Igor has asked on an item whether to build its merged specification, and someone
  without write access, or a `Bot` account, replies
- **THEN** the item is not worked again
