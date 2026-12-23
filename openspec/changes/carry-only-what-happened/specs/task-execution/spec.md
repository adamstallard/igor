## ADDED Requirements

### Requirement: The artifact carries no change the worker did not make

The commit that execution publishes as a run's artifact SHALL write a file or remove a path,
each of which is an *entry*, only where the worker edited, created or removed that path, or
where execution's own merge of the base branch into the working tree changed it. That commit
SHALL remove a path only where the worker or execution's merge removed the path.

#### Scenario: A file the worker did not touch

- **WHEN** git reports a change to a path that the worker did not edit, create or remove, and
  that execution's merge of the base branch, if it made one, did not change; one such case is
  a tracked file whose name git reports in a Unicode normalisation form other than the one
  the index holds
- **THEN** execution's read of the working tree does not count git's report as a change
- **AND** the artifact carries no entry for the path

#### Scenario: A base change carried through a resolution

- **WHEN** execution merges the base branch into the working tree so that a worker can resolve
  a conflict on an artifact, and the merge changes a path the worker does not edit
- **THEN** this requirement allows an entry for that path
- **AND** the capability's other requirements decide whether the artifact carries one

#### Scenario: A path that is not a regular file

- **WHEN** execution cannot read a path, because the path is neither a regular file nor any
  other kind of path that a requirement of this capability has execution read, and the worker
  did not edit, create or remove the path, and the path is not a submodule that a merge left
  in conflict
- **THEN** the artifact neither writes the path nor removes it, because failing to read a path
  does not show that the worker removed it
- **AND** a path the worker did touch is outside this scenario

#### Scenario: A submodule that a merge left unmerged

- **WHEN** execution comes to publish for a run, and a merge it made has left a submodule in
  conflict in the working tree
- **THEN** the scenario *A path that is not a regular file* does not apply to the submodule
- **AND** what is published for the run is decided by two other requirements of this
  capability, whose scenarios state the outcome for a run that still holds the claim on its
  item and for a run that lost it: *A path the Igor must not stage is never published*, and
  *A path the Igor must not stage stops a run holding its claim*, a title that means a run
  which holds its claim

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
