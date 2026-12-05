## MODIFIED Requirements

### Requirement: The artifact carries every change the worker made, including removals

An artifact SHALL carry every change execution read out of the working tree — files added,
files modified, and files removed — whether the artifact is being opened, brought up to
date with its base, or committed onto by a revision or phase two. A removal SHALL NOT be dropped, and a change consisting only of removals
SHALL be published rather than refused.

The one exception is phase one of the two-phase workflow, and a revision made while the
artifact is at phase one, where the
artifact SHALL carry only changes under `openspec/changes/**` and changes to any capability's
decision record (`openspec/specs/<capability>/decisions.md`), and SHALL name each change it did
not carry, in the artifact's body or, for a revision, in the reply the Igor posts on the
artifact.

#### Scenario: A removal alongside edits

- **WHEN** a worker edits some files and removes others
- **THEN** the artifact carries both, and the removed files are gone from it
- **AND** nothing is refused

#### Scenario: A change that is only removals

- **WHEN** every change a worker made is a removal
- **THEN** the artifact is published
- **AND** the run is not refused for having produced no edits

#### Scenario: A rename leaves no duplicate

- **WHEN** a worker renames a file
- **THEN** the artifact carries the new path and no longer carries the old one

#### Scenario: A phase-one revision is confined too

- **WHEN** a revision of a phase-one artifact changes a file under `src/`
- **THEN** the revision does not carry that change, and its reply names it

#### Scenario: Phase one's exception is named, not silent

- **WHEN** a phase-one worker changes a file under `src/`
- **THEN** the artifact does not carry that change
- **AND** the artifact's body names it as not carried

### Requirement: Work finished before a claim is lost is offered, not discarded

Where a claim is found to be gone between the worker finishing and publication, execution SHALL
distinguish a stop from a loss. A stop SHALL publish nothing. A loss SHALL publish what exists
as a draft, request no reviewers, and leave a message naming what exists. The one exception
is a loss during a revision or phase two of the two-phase workflow: it SHALL commit what
exists onto the open artifact's branch, and SHALL leave the artifact's draft state as it is. It
SHALL still request no reviewers and leave the message naming what exists.

#### Scenario: A stop still publishes nothing

- **WHEN** the claim was stopped during execution
- **THEN** nothing is published
- **AND** the refusal names the stop

#### Scenario: A loss publishes a draft

- **WHEN** another party holds the item by the time the worker finishes
- **THEN** what the worker produced is published as a draft
- **AND** no reviewers are requested

#### Scenario: The new holder is told what exists

- **WHEN** work is published after a claim was lost
- **THEN** a message on the item names the artifact and says it is theirs to keep, continue, or
  discard

#### Scenario: A role that may not publish still may not

- **WHEN** a claim is lost and the role's allow list permits no pull request
- **THEN** nothing is published, and the refusal is recorded as it would be otherwise

#### Scenario: Losing a claim does not complete the item

- **WHEN** work is published after a claim was lost
- **THEN** the Igor releases only its own claim and does nothing else to the item, because the
  item is not the Igor's to finish

#### Scenario: A loss on a resumed two-phase artifact does not make it a draft

- **WHEN** a revision or phase two of the two-phase workflow loses its claim after its worker
  finished, and its artifact is open and is not a draft
- **THEN** what the worker produced is committed onto the artifact's branch, and the artifact is
  still not a draft
- **AND** no reviewers are requested, and a message on the item names what was committed

#### Scenario: A loss on a resumed two-phase artifact leaves a draft a draft

- **WHEN** a revision or phase two of the two-phase workflow loses its claim after its worker
  finished, and its artifact is open as a draft
- **THEN** what the worker produced is committed onto the artifact's branch, and the artifact is
  still a draft
