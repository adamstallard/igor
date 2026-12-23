## ADDED Requirements

### Requirement: An artifact carries a changed path as the tree holds it

The artifact SHALL represent each changed path as the Igor's own index holds it once `git add`
has staged the path, whatever kind of entry it is: a regular file, text or not, by the blob
staging stores, a symbolic link by its target, and a submodule by the commit its staged gitlink
names.

#### Scenario: A symbolic link the tree holds

- **WHEN** a changed path is a symbolic link
- **THEN** the artifact carries it as a link to the same target
- **AND** the target is not followed, so a link to a missing path is carried rather than skipped

#### Scenario: A submodule carried through a resolution

- **WHEN** the base changes the commit a submodule names and a resolution is published
- **THEN** the artifact carries the submodule at the commit its staged gitlink names
- **AND** no removal of it is published

#### Scenario: A file whose bytes are not text

- **WHEN** a changed path holds bytes that are not valid UTF-8
- **THEN** the artifact carries those bytes
- **AND** no replacement character reaches the published content

#### Scenario: A checkout a clean filter rewrote

- **WHEN** a changed path is a regular file the repository stores through a clean filter
- **THEN** the artifact carries the content git stores for it, not the bytes in the checkout
- **AND** a path the worker did not edit contributes no change to the artifact

#### Scenario: A stored blob that holds CRLF is not renormalised

- **WHEN** the blob the Igor's index held for a file before the worker edited it has CRLF line
  endings, and the repository's attributes would normalise them in a file added for the first
  time
- **THEN** the blob the artifact carries for the file keeps CRLF line endings
- **AND** a one-line edit to the file reaches the artifact as one changed line

#### Scenario: A file stored through Git LFS

- **WHEN** staging stores a changed file through Git LFS's clean filter
- **THEN** the artifact carries the pointer staging stores, not the file's content

#### Scenario: An ordinary text change is unaffected

- **WHEN** every changed path is a regular file holding text, stored through no filter
- **THEN** the artifact carries each path as a regular file holding exactly the bytes the
  working tree holds

### Requirement: A path the Igor must not stage counts as unreadable

A changed path that the working tree holds as a nested repository the index has no gitlink
for, or as a submodule the index holds unmerged, SHALL NOT be staged. It SHALL count as a path
execution cannot read under *A path execution cannot read is never silently omitted* and every
other requirement on such a path.

#### Scenario: A kind that cannot be represented

- **WHEN** a run that holds the claim on its item comes to publish, and a changed path is a
  nested repository with no gitlink
- **THEN** nothing is published
- **AND** the item is handed off, as the `graceful-handoff` capability specifies, naming the
  path and the kind `nested repository`

#### Scenario: A submodule left unmerged

- **WHEN** a merge leaves a submodule unmerged, and a run that holds the claim on its item
  comes to publish with the submodule unmerged and its directory in the working tree
- **THEN** nothing is published, and no removal of the submodule is recorded
- **AND** the item is handed off naming the path and the kind `unmerged submodule`

#### Scenario: A lost claim leaves a nested repository out

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink,
  and that repository has a commit checked out and every file in it is as that commit holds it
- **THEN** the run publishes a draft and leaves a message, as *Work finished before a claim is
  lost is offered, not discarded* requires, and the message names the path and the kind
  `nested repository`
- **AND** the draft holds no entry for the path, neither a gitlink nor a file

### Requirement: A path the Igor must not stage is named with its kind

Each handoff, message and recorded outcome that names a path covered by *A path the Igor must
not stage counts as unreadable* SHALL also name the path's kind, `nested repository` or
`unmerged submodule`.

#### Scenario: The record of a refused run names the kind

- **WHEN** a run is refused because a changed path is a nested repository with no gitlink
- **THEN** the recorded outcome names the path among what changed, with the kind
  `nested repository`

### Requirement: Nested working content stops a run that lost its claim

As an exception to *A lost claim's message names a path execution cannot read*, a run that lost
its claim and changed a nested repository with no gitlink that holds working content, a file
its checked-out commit does not hold as it is, SHALL publish nothing, because a draft would
lack that content, which the Igor never reads and no other copy holds.

#### Scenario: A lost claim publishes nothing around nested working content

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink, and
  that repository holds a file its checked-out commit lacks
- **THEN** nothing is published, not even a draft
- **AND** the message the run leaves names the path and the kind `nested repository`

#### Scenario: A nested repository with no commit counts every file as working content

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink,
  which has no commit checked out and holds a file
- **THEN** nothing is published, not even a draft
