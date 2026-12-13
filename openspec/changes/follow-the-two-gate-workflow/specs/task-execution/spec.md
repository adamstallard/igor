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

The Igor SHALL name each change a phase-one artifact does not carry. On a first run it SHALL
name them in the artifact's body. On a revision that keeps its claim, the Igor SHALL name them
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

Where a revision or phase two loses its claim after its worker finished, and its artifact is
open, execution SHALL commit the worker's work onto that artifact's branch; for a phase-one
revision, only what phase one may publish. It SHALL leave
the title, body and draft state as they are, whatever *Work finished before a claim is lost is
offered, not discarded* says of a draft, and SHALL request no reviewers. It SHALL leave a
message on the item naming what was committed.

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

#### Scenario: With no artifact open, the general rule for a loss applies

- **WHEN** phase two runs on a fresh `-build` branch after a merged specification, no pull
  request is open for it, and the run loses its claim after its worker finished
- **THEN** what exists is published as a draft with no reviewers, as *Work finished before a
  claim is lost is offered, not discarded* has it

### Requirement: A lost claim's commit onto an open artifact leaves out what cannot be read

Past phase one, the commit of *A claim lost during a revision or phase two commits onto the open
artifact* SHALL leave out every file the Igor cannot read, and the run SHALL name each in the
message it leaves on the item (#120's rule for any lost claim), an exception to #175's scenario
*A file the worker made unreadable is not dropped*. At phase one, revisions included, *A phase-one run that lost its
claim stops as any run does, save on an unreadable file* says the same of such a file.

#### Scenario: A file the worker made unreadable is left out of a lost claim's commit

- **WHEN** a phase-two run loses its claim after its worker finished, and the worker left a file
  the Igor cannot read
- **THEN** the commit onto the open artifact leaves that file out, and the Igor's message on the
  item names it

### Requirement: The message a lost claim leaves on a two-phase item defers it

Wherever a requirement has the loop leave a message on the item because a two-phase run lost
its claim after its worker finished, that message SHALL defer the item as a handoff does, so
that the work waits for a person.

#### Scenario: Work committed after a lost claim is not put up for review by a later cycle

- **WHEN** phase two lost its claim to another party, its worker's code was committed onto the
  open artifact, and that party has since released the item
- **THEN** no later cycle requests review of the artifact or starts a run on it, until the
  message on the item is answered as `work-triage` has a handoff answered

### Requirement: `pr` in a two-phase role's `allow` covers the draft a run opens

*Only reversible artifacts are produced* confines execution to the artifact types a role's
`allow` lists. `two-phase-workflow` has the loop open each pull request of a two-phase role as
a draft where the code host offers one, and, where `allow` lists `pr`, has the loop mark that draft ready once no consistency read
is due on it. Where
the role's effective `allow` lists `pr` and not `draft-pr`, that draft SHALL count as the
pull request the list permits.

#### Scenario: A role that lists only `pr` gets its draft, then a ready pull request

- **WHEN** a two-phase role's effective `allow` lists `pr` and not `draft-pr`, and a first run
  publishes
- **THEN** the loop opens the pull request as a draft, and marks it ready once the run's
  consistency read is recorded

#### Scenario: A build on a fresh branch is covered too

- **WHEN** the same role's phase two opens its pull request on a `-build` branch
- **THEN** that pull request opens as a draft, and the loop marks it ready once no read is due
