## MODIFIED Requirements

### Requirement: The artifact carries every change the worker made, including removals

An artifact SHALL carry every change execution read out of the working tree — files added,
files modified, and files removed — whether the artifact is being opened, brought up to
date with its base, or committed onto by a revision or phase two. A removal SHALL NOT be dropped, and a change consisting only of removals
SHALL be published rather than refused.

The one exception is phase one of the two-phase workflow, its revisions included, where the
artifact SHALL carry only changes under `openspec/changes/**` and changes to any capability's
decision record (`openspec/specs/<capability>/decisions.md`), and SHALL name each change it did
not carry, in its body or, for a revision, in the hand-back reply the Igor posts on the artifact.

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
