## ADDED Requirements

### Requirement: An artifact carries a changed path as the tree holds it

The artifact SHALL represent each changed path as the Igor's own index holds it once git has
staged the path, with git's built-in conversions and no filter driver: a regular file, text or
not, by the blob and the mode that staging stores; a symbolic link by its target; and a submodule
by the commit its staged gitlink names. The Igor's `git status` SHALL run no filter driver, and the
Igor SHALL cause no git command to run inside a submodule's directory.

#### Scenario: A symbolic link the tree holds

- **WHEN** a changed path is a symbolic link
- **THEN** the artifact carries it as a link to the same target
- **AND** the target is not followed, so a link to a missing path is carried rather than skipped

#### Scenario: A submodule carried through a resolution

- **WHEN** the base changes the commit a submodule names and a resolution is published
- **THEN** the artifact carries the submodule at the commit its staged gitlink names
- **AND** no removal of it is published

#### Scenario: A submodule the worker moved

- **WHEN** a worker checks out a submodule and moves it to another commit
- **THEN** the artifact carries the submodule at that commit
- **AND** a filter that the submodule's own configuration defines does not run, however often the
  Igor stages the submodule

#### Scenario: Uncommitted edits inside a submodule are not part of the run's changes

- **WHEN** a worker edits a file inside a submodule and commits nothing there
- **THEN** the submodule does not count as changed, and the run goes on without the edit

#### Scenario: A file whose bytes are not text

- **WHEN** a changed path holds bytes that are not valid UTF-8
- **THEN** the artifact carries the blob that staging stores for it, byte for byte
- **AND** no replacement character reaches the published content

#### Scenario: An executable file

- **WHEN** staging stores a changed regular file at mode `100755`, git's mode for an
  executable file
- **THEN** the artifact carries it at mode `100755`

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
- **THEN** neither the Igor's `git status` nor its staging runs a driver program
- **AND** the artifact carries the blob that staging stores from the working tree's bytes with
  git's built-in conversions alone

#### Scenario: An ordinary text change is unaffected

- **WHEN** every changed path is a regular file holding text that none of git's built-in
  conversions changes
- **THEN** the artifact carries each path as a regular file holding exactly the bytes the
  working tree holds

### Requirement: A path git cannot store as the tree holds it is unreadable

A changed path still in the working tree SHALL count, whoever changed it, as a path execution
cannot read (*A path execution cannot read is never silently omitted*), and SHALL be named with
the reason, where:

- it is a *nested repository*, an untracked directory `git status` reports as one path because it
  holds a repository;
- git refuses to stage it; or
- a merge left it unmerged without conflict markers, both sides have a version of it, and it is
  still as the merge left it.

#### Scenario: A nested repository stops a run that holds its claim

- **WHEN** a run that holds its claim comes to publish, and a changed path is a nested
  repository, whether or not it has a commit
- **THEN** nothing is published, and the item is handed off
- **AND** the handoff and the recorded outcome name the path, and the handoff says that it is a
  nested repository

#### Scenario: A repository made in a directory the index tracks is not a nested repository

- **WHEN** a worker runs `git init` in a directory that holds a file the index tracks, and adds
  a file there, so that `git status` reports the added file by its own path
- **THEN** the artifact carries the added file as it carries any other regular file

#### Scenario: A file git refuses to stage

- **WHEN** a run that holds its claim changed a file that git's attributes say is UTF-16, and
  `git add` refuses the file because it has no byte order mark
- **THEN** nothing is published, and the handoff names the file and says that git refused it

#### Scenario: A conflict without markers that the worker left alone

- **WHEN** a merge leaves a submodule, a symbolic link or a binary file unmerged, the worker
  leaves it as it is, and the run holds its claim
- **THEN** nothing is published, and no removal of the path is recorded
- **AND** the handoff names the path and says that its conflict was not resolved

#### Scenario: A conflict without markers that the worker resolved

- **WHEN** a merge leaves a symbolic link or a binary file unmerged, and the worker replaces it
  with a link to another target or with other bytes
- **THEN** the artifact carries what the worker left there

#### Scenario: A submodule in conflict whose directory the worker deleted

- **WHEN** a merge leaves a submodule unmerged and the worker deletes its directory
- **THEN** the artifact carries the removal of the submodule, and the submodule does not stop the run

#### Scenario: Only one side has a version of the file

- **WHEN** a merge leaves a file unmerged because one side deleted it and the other changed it, or
  because each side renamed it to another name, and the worker leaves on disk a copy the merge put
  there
- **THEN** that copy does not stop the run, and the artifact carries it

### Requirement: A lost claim offers no partial merge and no empty draft

Where a run that lost its claim changed a path execution cannot read, it SHALL publish no entry or
removal for the path and no file under it. It SHALL publish nothing at all, and leave a message on
the item, where a merge changed that path or left it unmerged, or where nothing else is left to
publish. Both
sentences are exceptions to *Work finished before a claim is lost is offered, not discarded*
and *The artifact carries every change the worker made, including removals*.

#### Scenario: A lost claim leaves the conflict on the pull request

- **WHEN** a run that lost its claim comes to publish a merge of the base branch into its pull
  request's branch, and a submodule, a symbolic link or a binary file is still in conflict and
  as the merge left it
- **THEN** no commit is added to the pull request's branch, and no removal of the path is recorded
- **AND** the message on the item names the path and says that its conflict was not resolved

#### Scenario: A lost claim leaves out a file git refuses to stage

- **WHEN** a run that lost its claim, and made no merge, changed two files, and git refuses to stage
  one of them
- **THEN** the run publishes the other file, and its message on the item names the refused one

#### Scenario: A lost claim and a refused file that the merge changed

- **WHEN** a run that lost its claim comes to publish a merge of the base branch, and git refuses to
  stage a file that the merge changed without a conflict
- **THEN** no commit is added to the pull request's branch
- **AND** the message on the item names the file

#### Scenario: A lost claim leaves a nested repository out

- **WHEN** a run that lost its claim changed a nested repository, and the worker or a merge of the
  base branch changed another path that can be published
- **THEN** the run publishes the other path
- **AND** what it publishes holds no gitlink for the nested repository, and no file under it
- **AND** the message on the item names the nested repository

#### Scenario: A nested repository is the run's only change

- **WHEN** a run that lost its claim comes to publish, and the only path it changed is a nested
  repository
- **THEN** no branch, commit or pull request is published
- **AND** the message on the item names the nested repository
