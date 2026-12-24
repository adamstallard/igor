## ADDED Requirements

### Requirement: The artifact carries no change the worker did not make

The commit that execution publishes as a run's artifact SHALL write a file or remove a path,
each of which is an *entry*, only where the worker edited, created or removed that path, or
where execution's own merge of the base branch into the working tree changed it. That commit
SHALL remove a path only where the worker or execution's merge removed the path. Here *the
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

Where execution's read of the working tree reports a file that git's index there already
holds, under a second name that differs from the indexed name only in Unicode normalisation,
which is whether a character such as `é` is stored composed or decomposed, the artifact SHALL
carry at most one entry for the file, under the indexed name.

#### Scenario: One path on disk, one entry

- **WHEN** the worker edits a file the index holds, and execution's read reports the file by
  two records whose names differ only in Unicode normalisation
- **THEN** the artifact carries a single entry for the file, under the indexed name
- **AND** the entry's content is what the file holds on disk when execution reads it

#### Scenario: Two files whose names differ only in normalisation

- **WHEN** the index holds a file, and the worker creates a second file whose name differs from
  the first's only in Unicode normalisation, on a filesystem that keeps the two as separate
  files
- **THEN** execution does not take the two for one file: the artifact carries an entry for the
  created file under the name it has on disk, which the index does not hold
- **AND** this requirement gives the first file no entry and removes none it has

### Requirement: An untouched file keeps the blob the index held

The commit that execution publishes as the artifact SHALL hold an *untouched* file as the blob
git's index held for it just before the run's first model session in the working tree started. A
file is untouched where the index then held it with no conflict, and its bytes and executable
bit on disk are still what they were then. This is an exception to *An artifact carries a
changed path as the tree holds it*, which takes a changed file's blob from staging.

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

#### Scenario: The worker writes an attribute that normalises line endings

- **WHEN** the worker writes a line such as `* text` to `.gitattributes` and edits no other
  file, and git reports as modified a file whose stored blob holds CRLF line endings
- **THEN** the artifact carries `.gitattributes`, and no entry for the other file

#### Scenario: The worker edits a file that git would normalise

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* text`, and the worker edits a file whose stored blob holds CRLF line endings
- **THEN** the artifact's entry for the file holds the blob that staging stores, in which git
  has normalised the line endings, as *An artifact carries a changed path as the tree holds
  it* states

#### Scenario: The worker changes only a file's executable bit

- **WHEN** the worker makes a file executable and leaves its bytes alone
- **THEN** the artifact carries the file as executable
