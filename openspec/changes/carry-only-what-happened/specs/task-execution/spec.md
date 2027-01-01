## ADDED Requirements

### Requirement: The artifact carries no change the worker did not make

The commit that execution publishes as a run's artifact SHALL hold an *entry*, which writes or
removes one path, only where the worker edited, created or removed that path, or where
execution's own merge of the base branch into the working tree changed it. That commit SHALL
remove a path only where the worker or execution's merge removed it. Here *the
worker* means any model session the run starts in the working tree.

#### Scenario: A file the worker did not touch

- **WHEN** git reports a change to a path that the worker did not edit, create or remove, and
  that execution's merge of the base branch, if it made one, did not change; one such case is
  a tracked file whose name git reports in a Unicode normalisation form other than the one
  the index holds
- **THEN** execution's read of the working tree does not count git's report as a change
- **AND** the artifact carries no entry for the path

#### Scenario: A base change carried through a resolution

- **WHEN** execution merges the base branch into the working tree so that a worker can resolve
  a conflict on an artifact, and the merge changes, without a conflict, a file the worker does
  not edit
- **THEN** the artifact's entry for the file holds the content the merge gave the file

#### Scenario: A run in which the worker changed nothing

- **WHEN** a worker edits, creates and removes nothing, in a run where execution made no merge
  of the base branch
- **THEN** no artifact is published, rather than one carrying entries nobody made

#### Scenario: A changed path that is still in the working tree

- **WHEN** a merge leaves in the working tree a symbolic link whose target is missing, so that
  reading the link as a file fails, and neither the worker nor the merge removed the link
- **THEN** the artifact does not remove the link's path

### Requirement: One file on disk yields one entry

Where execution's read of the working tree reports a file under a second name that differs only
in Unicode normalisation from the name git's *starting index* holds for it, the artifact SHALL
carry at most one entry for the file, under the held name. The starting index is the index as
it is after any merge execution makes and before any model session. Unicode normalisation is
whether a character such as `é` is stored composed or decomposed.

#### Scenario: One path on disk, one entry

- **WHEN** the worker edits a file the starting index holds, and execution's read reports the file
  by two records whose names differ only in Unicode normalisation
- **THEN** the artifact carries a single entry for the file, under the held name
- **AND** the entry holds what git stores for the file, as *An artifact carries a changed path as
  the tree holds it* has it

#### Scenario: The worker staged the second name

- **WHEN** on macOS a worker edits nothing and runs `git add -A`, and the index then holds a file
  under both its held name and a second name
- **THEN** the artifact carries no entry for the file

#### Scenario: The worker renames a file to the other form of its name

- **WHEN** on macOS a worker removes a file and creates it again under the other Unicode
  normalisation form of its name
- **THEN** the artifact keeps the held name and does not carry the rename. This is an
  exception to two scenarios of other requirements: *A rename leaves no duplicate* and *A rename
  is carried however git reports it*
- **AND** any change to the file's content is carried under the held name

#### Scenario: Two files whose names differ only in normalisation

- **WHEN** the starting index holds a file, and the worker creates a second file whose name
  differs from the first's only in Unicode normalisation, on a filesystem that keeps the two as
  separate files
- **THEN** execution does not take the two for one file: the artifact carries an entry for the
  created file, under the created file's own name
- **AND** this requirement gives the first file no entry and removes none it has

### Requirement: An untouched file keeps the blob the index held

The artifact SHALL hold an *untouched* file as the blob the starting index held for it. A file
is untouched where the starting index held it with no conflict, and it is still a regular file
whose bytes and executable bit on disk are as they were when that index was taken. This
requirement is an exception to *An artifact carries a changed path as the tree holds it*
and *A path git cannot store as the tree holds it is unreadable*.

#### Scenario: The repository already normalises line endings

- **WHEN** the commit a run starts from holds a `.gitattributes` line such as `* text` and a file
  whose stored blob has CRLF line endings, the run makes no merge, and git reports that file as
  modified though the worker did not change it
- **THEN** the artifact carries no entry for the file
- **AND** where the worker changed nothing else either, no artifact is published

#### Scenario: A merge brings in an attribute that normalises line endings

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* text`, neither the worker nor the merge changes a file whose stored blob holds CRLF line
  endings, and git reports that file as modified
- **THEN** the artifact carries no entry for the file
- **AND** the blob the artifact's branch holds for the file keeps its CRLF line endings

#### Scenario: A merge turns off a conversion made at checkout

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* -text`, neither the worker nor the merge changes a file that git checked out with CRLF
  line endings from a stored blob that holds LF, and git reports that file as modified
- **THEN** the artifact carries no entry for the file

#### Scenario: A merge changes a file that git would normalise

- **WHEN** execution's merge brings in, from the base branch, both a `.gitattributes` line such
  as `* text` and a new version of a file, the new version's blob holds CRLF line endings, the
  merge leaves no conflict in the file, and the worker does not change it
- **THEN** the artifact's entry for the file holds the base branch's blob, with its CRLF line
  endings

#### Scenario: A merge brings in a file that git refuses to stage

- **WHEN** execution's merge brings in, without a conflict, a file that `git add` refuses, such as
  one that git's attributes say is UTF-16 and that has no byte order mark, and the worker leaves
  the file alone
- **THEN** the artifact's entry for the file holds the base branch's blob
- **AND** the run is not stopped for the file, though git would refuse to stage it, and this
  holds whether the run still holds its claim on its work item or lost it

#### Scenario: The worker writes an attribute that normalises line endings

- **WHEN** the worker writes a line such as `* text` to `.gitattributes` and edits no other
  file, and git reports as modified a file whose stored blob holds CRLF line endings
- **THEN** the artifact carries `.gitattributes`, and no entry for the other file
- **AND** this holds where the worker also staged the other file, with `git add --renormalize` or
  any other command, because staging a file does not edit it

#### Scenario: The worker edits a file that git would normalise

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* text`, and the worker edits a file whose stored blob holds CRLF line endings
- **THEN** the artifact's entry for the file holds the blob that staging stores, in which git
  has normalised the line endings, as *An artifact carries a changed path as the tree holds
  it* states

#### Scenario: A merge that leaves nothing for a worker

- **WHEN** execution's merge brings in `* text` without any conflict, so the run starts no model
  session, and git reports as modified a file the merge did not change
- **THEN** the artifact carries no entry for the file

#### Scenario: The worker replaces a file with a link to the same content

- **WHEN** the worker replaces a regular file with a symbolic link to a file of the same bytes
- **THEN** the artifact carries the link

#### Scenario: The worker changes only a file's executable bit

- **WHEN** the worker makes a file executable and leaves its bytes alone
- **THEN** the artifact carries the file as executable
