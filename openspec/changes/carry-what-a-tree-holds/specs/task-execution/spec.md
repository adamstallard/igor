## ADDED Requirements

### Requirement: An artifact carries a changed path as the tree holds it

The artifact SHALL represent each changed path as the Igor's own index holds it once `git add`
has staged the path, with git's built-in conversions and no filter driver: a regular file, text
or not, by the blob and the mode that staging stores; a symbolic link by its target; and a
submodule by the commit its staged gitlink names. The Igor's `git status` SHALL run no filter
driver either.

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

### Requirement: A run's changed paths are those git status reports

The Igor SHALL count as changed by a run every path that `git status` reports in the run's clone,
whether the worker or a merge of the base branch changed it. It SHALL treat as a *nested
repository* only an untracked directory that `git status` reports as a single path because the
directory holds a repository of its own.

#### Scenario: A file only a merge changed counts as changed

- **WHEN** a merge of the base branch brings in a file that the worker did not touch, and the
  worker makes a nested repository
- **THEN** both the file and the nested repository count as changed by the run

#### Scenario: A repository made in a directory the index tracks is not a nested repository

- **WHEN** a worker runs `git init` in a directory that holds a file the index tracks, and adds
  a file there, so that `git status` reports the added file by its own path
- **THEN** the artifact carries the added file as it carries any other regular file

### Requirement: A path the Igor must not stage is never published

A changed path SHALL NOT be staged with `git add` where it is a nested repository, or where it is
a submodule whose directory is in the working tree and which a merge left unmerged. No entry or removal for
it, nor any file under it, SHALL be published: an exception to *The artifact carries every
change the worker made, including removals*.

#### Scenario: A nested repository that has a commit is not staged as a submodule

- **WHEN** the changed paths of a run, its claim held or lost, include a nested repository that has
  a commit checked out, so that `git add` would store a gitlink for it
- **THEN** the Igor's index gains no gitlink for the path

#### Scenario: A lost claim leaves a nested repository out

- **WHEN** a run that lost its claim comes to publish, having changed a nested repository and
  another path that it can publish
- **THEN** the run offers the rest of its work as *Work finished before a claim is lost is
  offered, not discarded* requires
- **AND** what it publishes holds no gitlink for the path, and no file under the path, whether
  or not the nested repository has committed that file

### Requirement: A path the Igor must not stage stops a run holding its claim

A run that comes to publish with its claim held, having changed a path covered by *A path the
Igor must not stage is never published*, SHALL publish nothing and hand the item off in the
way the `graceful-handoff` capability specifies.

#### Scenario: A kind that cannot be represented

- **WHEN** a run that holds the claim on its item comes to publish, and a changed path is a
  nested repository
- **THEN** nothing is published
- **AND** the item is handed off

#### Scenario: A submodule left unmerged

- **WHEN** a merge leaves a submodule unmerged, and a run that holds the claim on its item
  comes to publish with the submodule unmerged and its directory in the working tree
- **THEN** nothing is published, and no removal of the submodule is recorded
- **AND** the item is handed off

#### Scenario: An unmerged submodule whose directory the worker deleted

- **WHEN** a merge leaves a submodule unmerged and the worker deletes its directory
- **THEN** the artifact carries the removal of the submodule, whether or not the run holds its claim
- **AND** the submodule does not stop the run

### Requirement: A lost claim offers no partial merge and no empty draft

A run that lost its claim SHALL publish nothing, and SHALL leave a message on the item, in two
cases: where it comes to publish a merge with a submodule still unmerged and the submodule's
directory in the working tree, and where every path it changed is a nested repository. A
submodule whose directory is gone is instead a removal the worker made. This is an exception to *Work finished before a claim is lost is offered, not discarded*.

#### Scenario: A lost claim leaves the conflict on the pull request

- **WHEN** a run that lost its claim comes to publish a merge of the base branch into its pull
  request's branch, with a submodule still unmerged and its directory in the working tree
- **THEN** no commit is added to the pull request's branch, and no removal of the submodule is
  recorded
- **AND** the run leaves a message on the item

#### Scenario: A nested repository is the run's only change

- **WHEN** a run that lost its claim comes to publish, and the only path it changed is a nested
  repository
- **THEN** no branch, commit or pull request is published
- **AND** the run leaves a message on the item

### Requirement: A path the Igor must not stage is named with its kind

Each handoff, each message a lost claim leaves, and each recorded outcome, of a run that changed
a path covered by *A path the Igor must not stage is never published*, SHALL name the path and
its kind, `nested repository` or `unmerged submodule`. Markup in the path SHALL NOT alter how a
handoff or message shows the path.

#### Scenario: A handoff names the path and its kind

- **WHEN** an item is handed off because a path its run changed is a nested repository
- **THEN** the handoff names the path and the kind `nested repository`
- **AND** the recorded outcome names the path among what changed, with that kind

#### Scenario: A handoff names an unmerged submodule

- **WHEN** an item is handed off because a merge left a submodule unmerged, with its directory in
  the working tree
- **THEN** the handoff names the submodule's path and the kind `unmerged submodule`
- **AND** the recorded outcome names the path among what changed, with that kind

#### Scenario: A lost claim's message names the path and its kind

- **WHEN** a run that lost its claim comes to publish, and either a merge has left a submodule
  unmerged whose directory is in the working tree, or the run changed a nested repository
- **THEN** the message the run leaves names the path and the kind, `unmerged submodule` for
  the first and `nested repository` for the second
- **AND** the recorded outcome names the path among what changed, with that kind

#### Scenario: A nested repository's name does not render as markup

- **WHEN** a handoff or a lost claim's message names a nested repository whose path holds a
  backtick or other markdown
- **THEN** nothing in the path renders as markup

### Requirement: A path git add refuses is never silently omitted

Where `git add` refuses a changed path, a run that holds its claim SHALL publish nothing and hand
the item off, and its handoff SHALL name the path. A run that lost its claim SHALL leave the path
out of what it publishes, or publish nothing where it changed nothing else, and SHALL leave a
message on the item that names the path.

#### Scenario: A file git cannot convert stops a run holding its claim

- **WHEN** a run that holds its claim changed a file that git's attributes say is UTF-16, and
  `git add` refuses the file because it has no byte order mark
- **THEN** nothing is published
- **AND** the item is handed off, and the handoff names the file

#### Scenario: A lost claim leaves out a file git cannot convert

- **WHEN** a run that lost its claim changed two files, and `git add` refuses one of them
- **THEN** the run publishes the file that `git add` accepts
- **AND** its message on the item names the refused file
