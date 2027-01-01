## ADDED Requirements

### Requirement: A path execution cannot read is never silently omitted

Where a run comes to publish, and execution cannot read a path that the worker or a merge of
the base branch added or modified and the working tree still holds, the run SHALL publish
nothing, whether it holds its claim or lost it. This is an exception to *Work finished before a
claim is lost is offered, not discarded*. A directory that execution cannot list or cannot
enter SHALL count as such a path, changed or not, unless git ignores it and tracks nothing in
it.

#### Scenario: A rename whose destination cannot be read

- **WHEN** a worker renames a file and the destination cannot be read from the working tree
- **THEN** nothing is published, not even the removal of the file's old path, though this
  capability's requirements on renames and removals would publish it
- **AND** the refusal names the path that could not be read
- **AND** the item is handed off, where the run holds its claim

#### Scenario: A lost claim publishes nothing either

- **WHEN** another party takes the claim during a run whose worker changed one file and added
  another that cannot be read, whether or not the run merged the base branch
- **THEN** nothing is published, not even the file that can be read
- **AND** the run's message on the item names the path that could not be read

#### Scenario: An addition that cannot be read

- **WHEN** a worker adds a file that cannot be read from the working tree
- **THEN** nothing is published, and the refusal names the path

#### Scenario: A directory execution cannot enter

- **WHEN** a worker leaves in the working tree a directory that execution cannot list or cannot
  enter, and git does not ignore the directory
- **THEN** nothing is published, and the refusal names the directory
- **AND** this holds where the directory is new, where it holds files git tracks, and where git
  reports no change in it at all

#### Scenario: A file moved into a directory execution cannot enter

- **WHEN** a worker moves a tracked file into a new directory that execution cannot enter, so that
  git reports only the removal of the file's old path
- **THEN** nothing is published, and the refusal names the directory

#### Scenario: An ignored directory that holds a tracked file counts

- **WHEN** a directory execution cannot enter is one git ignores, and it holds a file git tracks
- **THEN** nothing is published, and the refusal names the directory

#### Scenario: An ignored directory is not a path that cannot be read

- **WHEN** the only directories execution cannot enter are ones git ignores, and none of them
  holds a file git tracks
- **THEN** this requirement refuses nothing

#### Scenario: A removal is not a path that cannot be read

- **WHEN** a worker deletes a path, or deletes an unmerged path to accept a conflicted deletion
- **THEN** this requirement refuses nothing for that path
- **AND** the removal is handled by the requirements on removals

#### Scenario: A removed file's place holds another git repository

- **WHEN** a worker replaces a file git tracks with a directory that is a separate git
  repository, so that git reports only the file's removal
- **THEN** nothing is published, and the refusal names the path

#### Scenario: An unmerged path still present is not read as a removal

- **WHEN** a worker resolves a conflicted path and leaves it in the working tree unreadable
- **THEN** nothing is published, and the refusal names the path
- **AND** no removal of it is published

#### Scenario: A path only the merge brought in cannot be read

- **WHEN** a run merges the base branch, and execution cannot read a path that only the base
  branch changed
- **THEN** nothing is published, and the refusal names the path

#### Scenario: Every changed path readable

- **WHEN** execution can read every path the worker or a merge of the base branch added or
  modified, and can list and enter every directory of the working tree, except ones git ignores
  and tracks nothing in, and no separate git repository stands in the place of a file git tracks
- **THEN** this requirement refuses nothing

#### Scenario: A stopped run is not handed off for the path

- **WHEN** a stop directed at the Igor ends its claim during a run whose worker added a file
  that cannot be read
- **THEN** nothing is published
- **AND** no handoff is posted, because `graceful-handoff` exempts a stop from the handoff

#### Scenario: A killed run is handed off for its limit alone

- **WHEN** a worker is killed for a limit after adding a file that cannot be read, so that the
  run never comes to publish
- **THEN** the run ends as *A killed worker's failure names the limit it breached* requires
- **AND** no handoff is posted for the unreadable path

#### Scenario: A spent usage limit is the only reason given

- **WHEN** a run holds its claim, its worker ends because the seat's usage limit is spent, and
  every change the worker left is a path that cannot be read, so that no readable work is held
  back
- **THEN** nothing is published, and the run posts one handoff, for the usage limit
- **AND** that handoff does not name the unreadable path

### Requirement: An unreadable path is named in a form markup cannot alter

A run that publishes nothing because of a path execution cannot read SHALL hand the item off,
where the `graceful-handoff` capability requires a handoff, or, where it lost its claim to
another party, leave a message on the item. The handoff or message SHALL name each such path,
in a form that markup in the path cannot alter.

#### Scenario: A path holding a backtick is not rendered as markup

- **WHEN** the path that cannot be read holds a backtick or other markdown
- **THEN** nothing in the path renders as markup, in the handoff or in the message left after a
  lost claim

### Requirement: An unreadable path is recorded among what the run changed

A path execution cannot read, including a directory that counts as one, SHALL be recorded among
what the run changed, including where the run is refused for that path, and where the worker is
killed for a limit under *A limit does not destroy what the worker already produced*.

#### Scenario: A refused run still says what it changed

- **WHEN** a run is refused because a path cannot be read
- **THEN** the recorded outcome names that path among what changed

#### Scenario: A directory execution cannot enter is recorded

- **WHEN** a run is refused because of a directory execution cannot list or enter
- **THEN** the recorded outcome names the directory among what changed

#### Scenario: A killed run still names the unreadable path

- **WHEN** a worker is killed for a limit after changing a path that cannot be read
- **THEN** the recorded outcome names that path among what changed
