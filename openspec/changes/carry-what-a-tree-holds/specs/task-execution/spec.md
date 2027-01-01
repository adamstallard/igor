## ADDED Requirements

### Requirement: An artifact carries a changed path as the tree holds it

The artifact SHALL represent each changed path as the Igor's own index holds it once git has
staged the path, with git's built-in conversions and no filter driver: a regular file, text or
not, by the blob and the mode that staging stores; a symbolic link by its target; and a submodule
by the commit that index names for it. The Igor's `git status` SHALL run no filter driver, and the
Igor SHALL cause no git command to run inside a submodule's directory.

#### Scenario: A symbolic link the tree holds

- **WHEN** a changed path is a symbolic link
- **THEN** the artifact carries it as a link to the same target
- **AND** the target is not followed, so a link to a missing path is carried rather than skipped

#### Scenario: A submodule carried through a resolution

- **WHEN** the base changes the commit a submodule names and a resolution is published
- **THEN** the artifact carries the submodule at the commit the base names
- **AND** no removal of it is published

#### Scenario: A submodule the worker moved

- **WHEN** a worker checks out a submodule and moves it to another commit
- **THEN** the artifact carries the submodule at that commit
- **AND** a filter that the submodule's own configuration defines does not run, however often the
  Igor stages the submodule

#### Scenario: Uncommitted edits inside a submodule are not part of the run's changes

- **WHEN** a worker checks out a submodule, edits a file inside it and commits nothing there
- **THEN** the submodule does not count as changed, and the run goes on without the edit
- **AND** the Igor runs no git command inside the submodule's directory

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

- **WHEN** the blob that the index held for a file when the worker started has CRLF line
  endings, and git decides by itself whether the file is text, as under `text=auto`
- **THEN** the blob the artifact carries for the file keeps CRLF line endings
- **AND** a one-line edit to the file reaches the artifact as one changed line
- **AND** a file with such a blob that a merge of the base branch brought in, and the worker
  did not edit, is carried as the blob the base branch holds for it

#### Scenario: No filter driver runs

- **WHEN** a changed file's attributes name a filter driver, such as Git LFS's, and git
  configuration defines that driver
- **THEN** neither the Igor's `git status` nor its staging runs a driver program

#### Scenario: An ordinary text change is unaffected

- **WHEN** every changed path is a regular file holding text that none of git's built-in
  conversions changes
- **THEN** the artifact carries each path as a regular file holding exactly the bytes the
  working tree holds

### Requirement: A path git cannot store as the tree holds it is unreadable

Whoever changed it, a path in the working tree SHALL count as one execution cannot read (*A
path execution cannot read is never silently omitted*), named with the reason, if it is:

- a *nested repository*, a directory that holds a repository and that git neither tracks nor
  ignores;
- a submodule's directory with files but no checkout;
- a file git refuses to stage; or
- a file too large for the artifact to carry.

#### Scenario: A nested repository stops the run

- **WHEN** a run comes to publish, and `git status` reports as one path an untracked directory
  that holds a repository, with or without a commit
- **THEN** nothing is published
- **AND** the handoff and the recorded outcome name the path, and the handoff says that it is a
  nested repository

#### Scenario: A repository made in a directory the index tracks is not a nested repository

- **WHEN** a worker runs `git init` in a directory that holds a file the index tracks, and adds
  a file there, so that `git status` reports the added file by its own path
- **THEN** the artifact carries the added file as it carries any other regular file

#### Scenario: A file written into a submodule that is not checked out

- **WHEN** a worker writes a file into a submodule's directory, which the Igor's clone leaves
  empty, and does not check the submodule out
- **THEN** nothing is published, and the handoff names the submodule and says that files were
  written into it

#### Scenario: A file git refuses to stage

- **WHEN** a run changed a file that git's attributes say is UTF-16, and `git add` refuses the
  file because it has no byte order mark
- **THEN** nothing is published, and the handoff names the file and says that git refused it

#### Scenario: A file too large to carry

- **WHEN** a changed file's content is larger than the Igor can send to the code host
- **THEN** nothing is published, and the handoff names the file and says that it is too large

### Requirement: An unresolved conflict without markers is unreadable

A path that a merge left unmerged without markers SHALL count as one execution cannot read (*A
path execution cannot read is never silently omitted*), named with the reason, while it is as the
merge left it, unless only one side has a version of it and that whole version is on disk. A file
under a name git made up for a conflict SHALL count as unreadable too while it is on disk.

#### Scenario: A conflict without markers that the worker left alone

- **WHEN** a merge leaves unmerged a submodule, a symbolic link or a binary file that both
  sides have a version of, and the worker leaves it as it is
- **THEN** nothing is published, and no removal of the path is recorded
- **AND** the handoff names the path and says that its conflict was not resolved

#### Scenario: A submodule in conflict that one side removed

- **WHEN** one side of a merge removes a submodule and the other moves it to another commit, and
  the worker leaves its directory empty, as the merge left it
- **THEN** nothing is published, and the handoff names the submodule and says that its conflict
  was not resolved

#### Scenario: A conflict that the worker staged and then hid

- **WHEN** the worker stages a conflict without markers as the merge left it, and sets a sparse
  checkout that takes the path off the disk
- **THEN** nothing is published, and the handoff names the path and says that its conflict was
  not resolved

#### Scenario: A conflict git splits over two names

- **WHEN** one side of a merge replaces a file with a symbolic link or a directory and the
  other side edits the file, so that git puts the edited file under a name it makes up, such as
  `a~HEAD`
- **AND** the file under that name is still on disk, whether or not the worker edited it
- **THEN** nothing is published, and the handoff names the original path and the made-up one,
  and says that the conflict was not resolved
- **AND** where the worker deletes the file under the made-up name, the conflict counts as
  resolved, and the artifact carries what is at the original name

#### Scenario: A conflict without markers that the worker resolved

- **WHEN** a merge leaves a symbolic link or a binary file unmerged, and the worker replaces it
  with a link to another target or with other bytes
- **THEN** the artifact carries what the worker left there

#### Scenario: A submodule in conflict that the worker checked out

- **WHEN** a merge leaves a submodule unmerged, and the worker checks it out at a commit
- **THEN** the artifact carries the submodule at that commit

#### Scenario: A submodule in conflict whose directory the worker deleted

- **WHEN** a merge leaves a submodule unmerged and the worker deletes its directory
- **THEN** the artifact carries the removal of the submodule, and the submodule does not stop the run

#### Scenario: Only one side has a version of the file

- **WHEN** a merge leaves a file unmerged because one side deleted it and the other changed it, or
  because each side renamed it to another name, and the worker leaves on disk a copy the merge put
  there
- **THEN** this requirement refuses nothing for that copy
- **AND** where the copy undoes a change the base made, such as a deletion, *A base change is
  undone only where the resolution says so* decides whether the run publishes

### Requirement: A changed file that names a filter is unreadable

A regular file whose attributes name a filter driver, in the working tree or in a commit the
run started from or merged, SHALL count as a path execution cannot read (*A path execution
cannot read is never silently omitted*), named with the filter, where the worker created it or
changed its bytes, because execution runs no filter, so it would publish unfiltered content.

#### Scenario: A worker writes a file that a filter covers

- **WHEN** `.gitattributes` names a filter for a file, such as one that encrypts or Git LFS's,
  and the worker creates that file or changes its bytes
- **THEN** nothing is published, and the handoff names the file and the filter
- **AND** nothing in the filter's name renders as markup

#### Scenario: A worker takes the filter off a file

- **WHEN** the worker removes the line of `.gitattributes` that names a file's filter, or adds
  a line that turns it off, and changes the file
- **THEN** nothing is published, and the handoff names the file and the filter

#### Scenario: A filter that only the merged base names

- **WHEN** a merge of the base brings in the line of `.gitattributes` that names a file's
  filter, and the worker removes the line and changes the file
- **THEN** nothing is published, and the handoff names the file and the filter

### Requirement: A filtered file left alone keeps its blob

Where a changed regular file's attributes name a filter driver and the worker left its bytes as
they were, the artifact SHALL carry the blob that the index held for it when the worker started, an
exception to *An artifact carries a changed path as the tree holds it*. Where a merge left the
file in conflict, with a different blob from each side, it SHALL instead count as a path execution
cannot read (*A path execution cannot read is never silently omitted*).

#### Scenario: A filtered file the worker left alone

- **WHEN** a file's attributes name a filter, the worker did not change its bytes, and git
  reports it as modified because the checkout holds filtered content and no filter runs to turn
  it back
- **THEN** the file does not stop the run, and the artifact holds the blob the index held for
  it when the worker started, whether or not a merge brought it in

#### Scenario: A filtered file in conflict that the worker left alone

- **WHEN** both sides of a merge change a file whose attributes name a filter, and the worker
  leaves it as the merge left it
- **THEN** nothing is published, and the handoff names the file
