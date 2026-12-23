## ADDED Requirements

### Requirement: The artifact carries no change the worker did not make

The commit that execution publishes as a run's artifact SHALL write a file or remove a path,
each of which is an *entry*, only where the worker edited, created or removed that path, or
where a merge of the base branch that execution made in the working tree changed it.

#### Scenario: A file the worker did not touch

- **WHEN** execution's read of the working tree reports a change to a path that the worker did
  not edit, create or remove, and that no merge execution made in the working tree changed
- **THEN** the artifact carries no entry for it

#### Scenario: A base change carried through a resolution

- **WHEN** execution merges the base branch into the working tree so that a worker can resolve
  a conflict on an artifact, and the merge changes a path the worker does not edit
- **THEN** this requirement allows an entry for that path
- **AND** the capability's other requirements decide whether the artifact carries one

#### Scenario: A merge the code host makes

- **WHEN** the code host merges the base branch into the artifact's branch, which the Igor
  asks of it under *A published artifact is kept mergeable*
- **THEN** this requirement forbids none of the base's changes that the host's merge commit
  brings onto the branch, because execution wrote no entry for them

#### Scenario: A path that is not a regular file

- **WHEN** execution cannot read a path as a file because it is not a regular file, as a
  directory is not, and the worker did not touch the path, and the path is not a submodule
  that a merge left in conflict
- **THEN** the artifact neither writes the path nor removes it, because failing to read a path
  does not show that the worker removed it
- **AND** a path the worker did touch is outside this scenario

#### Scenario: A submodule that a merge left unmerged

- **WHEN** execution comes to publish for a run, and a merge it made has left a submodule in
  conflict in the working tree
- **THEN** the scenario *A path that is not a regular file* does not apply to the submodule
- **AND** two other requirements of this capability decide what is published, *A path the Igor
  must not stage is never published* and *A path the Igor must not stage stops a run holding
  its claim*: where the Igor still holds its claim on the run's item, nothing is published and
  the item is handed off, and where it lost the claim, the draft it publishes holds no entry
  for the submodule

#### Scenario: A run in which the worker changed nothing

- **WHEN** a worker edits, creates and removes nothing, in a run where execution made no merge
  of the base branch
- **THEN** no artifact is published, rather than one carrying entries nobody made

#### Scenario: Changes the worker did make are unaffected

- **WHEN** a worker edits, creates or removes files
- **THEN** this requirement keeps none of those changes out of the artifact
- **AND** only another requirement of this capability can keep one out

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
