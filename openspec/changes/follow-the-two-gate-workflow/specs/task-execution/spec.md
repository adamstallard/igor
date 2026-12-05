## ADDED Requirements

### Requirement: A phase-one artifact carries only its specification

While an artifact is at phase one of the two-phase workflow, on its first run and on each
revision, it SHALL carry only the changes `two-phase-workflow` has phase one publish, whatever
*The artifact carries every change the worker made, including removals* requires of other
artifacts. A first run SHALL name each change not carried in the artifact's body, a revision
in the Igor's reply on the artifact, and a revision that lost its claim in its message on the
item.

#### Scenario: A phase-one revision is confined too

- **WHEN** a revision of a phase-one artifact changes a file under `src/`
- **THEN** the revision does not carry that change, and its reply names it

#### Scenario: Phase one's exception is named, not silent

- **WHEN** a phase-one worker changes a file under `src/`
- **THEN** the artifact does not carry that change
- **AND** the artifact's body names it as not carried

#### Scenario: A revision that lost its claim names what it dropped

- **WHEN** a phase-one revision loses its claim after its worker changed a file under `src/`
- **THEN** the Igor's message on the item names that file as not carried

### Requirement: A claim lost during a revision or phase two commits onto the open artifact

Where a revision or phase two of the two-phase workflow loses its claim after its worker
finished, execution SHALL commit what the worker produced onto the open artifact's branch; for
a phase-one revision, only what phase one may publish. It SHALL leave the artifact's title,
body and draft state as they are, whatever *Work finished before a claim is lost is offered, not
discarded* says of a draft. It SHALL request no reviewers, and SHALL leave a message on the item
naming what was committed.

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

#### Scenario: A lost claim during phase two keeps the pull request as it was

- **WHEN** phase two's claim is lost after its worker finished
- **THEN** what exists is committed onto the branch, and a message names it
- **AND** no review is requested, and the title, body and draft state are unchanged

#### Scenario: A lost claim during a phase-one revision stays confined

- **WHEN** a phase-one revision's claim is lost after its worker changed one file under
  `openspec/changes/` and one under `src/`
- **THEN** the commit onto the branch carries the first file and not the second
