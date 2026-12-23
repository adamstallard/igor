## ADDED Requirements

### Requirement: An artifact carries a changed path as the tree holds it

The artifact SHALL represent each changed path as the Igor's own index holds it once `git add`
has staged the path, with git's built-in conversions and no filter driver: a regular file, text
or not, by the blob that staging stores, a symbolic link by its target, and a submodule by the
commit its staged gitlink names.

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

#### Scenario: Checked-out bytes that a built-in conversion rewrote

- **WHEN** a changed path is a regular file whose attributes, or git configuration, make git
  convert line endings between the stored blob and the checkout
- **THEN** the artifact carries the content git stores for it, not the bytes in the checkout

#### Scenario: A stored blob that holds CRLF is not renormalised

- **WHEN** the blob the Igor's index held for a file before the worker edited it has CRLF line
  endings, and git decides by itself whether the file is text, as under `text=auto`
- **THEN** the blob the artifact carries for the file keeps CRLF line endings
- **AND** a one-line edit to the file reaches the artifact as one changed line
- **AND** a file with such a blob that a merge of the base branch brought in, and the worker
  did not edit, is carried as the blob the base branch holds for it

#### Scenario: No filter driver runs

- **WHEN** a changed file's attributes name a filter driver, such as Git LFS's, and git
  configuration defines that driver
- **THEN** staging runs no driver program
- **AND** the artifact carries the blob that staging stores from the working tree's bytes with
  git's built-in conversions alone

#### Scenario: An ordinary text change is unaffected

- **WHEN** every changed path is a regular file holding text, stored through no filter
- **THEN** the artifact carries each path as a regular file holding exactly the bytes the
  working tree holds

### Requirement: A path the Igor must not stage is never published

A changed path that the working tree holds as a nested repository the index has no gitlink
for, or as a submodule the index holds unmerged, SHALL NOT be staged, which means that `git add`
is never run on it, and no entry or removal for it SHALL be published.

#### Scenario: A nested repository that has a commit is not staged as a submodule

- **WHEN** a run, its claim held or lost, changed a nested repository with no gitlink, and
  that repository has a commit checked out, so that `git add` would store a gitlink for it
- **THEN** the Igor's index gains no gitlink for the path

#### Scenario: A lost claim leaves a nested repository out

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink,
  and that repository has a commit checked out and every file in it is as that commit holds it
- **THEN** the run publishes a draft and leaves a message, as *Work finished before a claim is
  lost is offered, not discarded* requires
- **AND** the draft holds no entry for the path, neither a gitlink nor a file

#### Scenario: A lost claim leaves an unmerged submodule out

- **WHEN** a run that lost its claim comes to publish with a submodule unmerged
- **THEN** the draft it publishes holds no entry for the submodule and no removal of it

### Requirement: A path the Igor must not stage stops a run holding its claim

A run that comes to publish with its claim held, having changed a path covered by *A path the
Igor must not stage is never published*, SHALL publish nothing and hand the item off in the
way the `graceful-handoff` capability specifies.

#### Scenario: A kind that cannot be represented

- **WHEN** a run that holds the claim on its item comes to publish, and a changed path is a
  nested repository with no gitlink
- **THEN** nothing is published
- **AND** the item is handed off

#### Scenario: A submodule left unmerged

- **WHEN** a merge leaves a submodule unmerged, and a run that holds the claim on its item
  comes to publish with the submodule unmerged and its directory in the working tree
- **THEN** nothing is published, and no removal of the submodule is recorded
- **AND** the item is handed off

### Requirement: A path the Igor must not stage is named with its kind

Each handoff, each message a lost claim leaves, and each recorded outcome, of a run that changed
a path covered by *A path the Igor must not stage is never published*, SHALL name the path and
its kind, `nested repository` or `unmerged submodule`.

#### Scenario: A handoff names the path and its kind

- **WHEN** an item is handed off because a path its run changed is a nested repository with no
  gitlink
- **THEN** the handoff names the path and the kind `nested repository`
- **AND** the recorded outcome names the path among what changed, with that kind

#### Scenario: A lost claim's message names the path and its kind

- **WHEN** a run that lost its claim comes to publish with a submodule unmerged
- **THEN** the message the run leaves names the path and the kind `unmerged submodule`

### Requirement: Nested working content stops a run that lost its claim

As an exception to *Work finished before a claim is lost is offered, not discarded*, a run that
lost its claim SHALL publish nothing where a nested repository it changed, which the index has
no gitlink for, holds working content: a file, ignored or not, that the repository's
checked-out commit lacks or holds differently. A draft would offer the work without files the
worker wrote.

#### Scenario: A lost claim publishes nothing around nested working content

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink, and
  that repository holds a file its checked-out commit lacks
- **THEN** nothing is published, not even a draft
- **AND** the message the run leaves names the path and the kind `nested repository`

#### Scenario: A changed file in a nested repository is working content

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink, and
  a file in that repository differs from the one its checked-out commit holds
- **THEN** nothing is published, not even a draft

#### Scenario: An ignored file in a nested repository is working content

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink, and
  that repository holds a file its own ignore rules cover and its checked-out commit lacks
- **THEN** nothing is published, not even a draft

#### Scenario: A nested repository with no commit counts every file as working content

- **WHEN** the claim is lost during a run that changed a nested repository with no gitlink,
  which has no commit checked out and holds a file
- **THEN** nothing is published, not even a draft
