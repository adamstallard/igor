## ADDED Requirements

### Requirement: A phase-one artifact carries only its specification

While an artifact is at phase one of the two-phase workflow, on its first run and on each
revision, it SHALL carry only the changes `two-phase-workflow` has phase one publish. No rule
on what an artifact carries, nor one refusing a run over a path phase one does not carry, SHALL
change that. The one exception is the stops of #175 (`worker-user`) that `two-phase-workflow`'s
*Phase one keeps worker-user's stops on a path it drops* lists: they still stop the run as they
stop any run.

#### Scenario: A phase-one revision is confined too

- **WHEN** a revision of a phase-one artifact changes a file under `src/`
- **THEN** the revision does not carry that change

### Requirement: Phase one names each change it does not carry

The Igor SHALL name each change a phase-one artifact does not carry. On a first run,
`two-phase-workflow`'s *Phase one publishes a specification and nothing else* says where. On a revision that keeps its claim, the Igor SHALL name them
in its own reply on the artifact, and on a revision that lost its claim, in its own message on
the item instead.

#### Scenario: Phase one's exception is named, not silent

- **WHEN** a phase-one worker changes a file under `src/`
- **THEN** the artifact does not carry that change
- **AND** the artifact's body names it as not carried

#### Scenario: A revision's reply names what it dropped

- **WHEN** a phase-one revision's worker changes a file under `src/`
- **THEN** the Igor's reply on the artifact names that file as not carried

#### Scenario: A revision that lost its claim names what it dropped

- **WHEN** a phase-one revision loses its claim after its worker changed a file under `src/`
- **THEN** the Igor's message on the item names that file as not carried

### Requirement: A claim lost during a revision or phase two commits onto the open artifact

Where a revision or phase two loses its claim after its worker finished, with its artifact open,
execution SHALL push the worker's work onto its branch, even before its read; for a
phase-one revision, only what phase one may publish. It SHALL leave the title, draft state and
body as they are, except the opening line a phase two replaces: an exception to *Work finished
before a claim is lost is offered, not discarded*. It SHALL ask no reviewers. Its message on
the item SHALL name the commit.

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

#### Scenario: A lost claim during phase two edits only the body's opening line

- **WHEN** phase two's claim is lost after its worker finished
- **THEN** the worker's work is committed onto the branch, after the run record that
  `two-phase-workflow`'s *A phase two that loses its claim logs its record before its commit*
  requires, and a message names what was committed
- **AND** no review is requested, and the title, the draft state and the body below its opening
  line are unchanged

#### Scenario: A lost claim during a phase-one revision stays confined

- **WHEN** a phase-one revision's claim is lost after its worker changed one file under
  `openspec/changes/` and one under `src/`
- **THEN** the commit onto the branch carries the first file and not the second

#### Scenario: With no artifact open, the general rule for a loss applies

- **WHEN** phase two runs on a fresh `-build` branch after a merged specification, no pull
  request is open for it, and the run loses its claim after its worker finished
- **THEN** what exists is published as a draft with no reviewers, as *Work finished before a
  claim is lost is offered, not discarded* has it

### Requirement: A lost claim pushes nothing where #137 publishes nothing

Where a revision or phase two lost its claim, and #137's *A lost claim offers no partial merge and
no empty draft* says that such a run publishes nothing, the Igor SHALL push none of the worker's
work and log no run record: an exception to *A claim lost during a revision or phase two commits onto the open
artifact*.

#### Scenario: A phase two that lost its claim leaves an unmerged submodule's conflict in place

- **WHEN** phase two merged the base branch into its artifact's branch, the merge left a submodule
  unmerged, the submodule's directory is still in the working tree (deleting it would count as
  removing the submodule), and phase two's claim is lost after its worker finished
- **THEN** no commit is added to the artifact's branch, and no run record is logged
- **AND** the message on the item names the submodule, as #137 requires

### Requirement: The message a lost claim leaves on a two-phase item defers it

Wherever a requirement has the loop leave a message on the item because a two-phase run lost
its claim after its worker finished, that message SHALL defer the item as a handoff does, so
that the work waits for a person.

#### Scenario: Work committed after a lost claim is not put up for review by a later cycle

- **WHEN** phase two lost its claim to another party, its worker's code was committed onto the
  open artifact, and that party has since released the item
- **THEN** no later cycle requests review of the artifact or starts a run on it, until the
  message on the item is answered as `work-triage` has a handoff answered
