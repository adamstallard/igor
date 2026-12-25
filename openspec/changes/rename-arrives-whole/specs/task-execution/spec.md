## ADDED Requirements

### Requirement: A path execution cannot read is never silently omitted

Where a run comes to publish with its claim held, and execution cannot read a path that the
worker or a merge of the base branch added or modified and the working tree still holds,
execution SHALL publish nothing for that run and SHALL hand the item off, as the
`graceful-handoff` capability specifies, naming the path. A directory that execution cannot
both list and enter SHALL count as such a path, changed or not, unless git ignores it and
tracks nothing in it, since git may miss changes there.

#### Scenario: A rename whose destination cannot be read

- **WHEN** a worker renames a file and the destination cannot be read from the working tree
- **THEN** nothing is published, not even the removal of the file's old path, though this
  capability's requirements on renames and removals would publish it
- **AND** the refusal names the path that could not be read
- **AND** the item is handed off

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

#### Scenario: An ignored directory is not a path that cannot be read

- **WHEN** the only directories execution cannot enter are ones git ignores, and none of them
  holds a file git tracks
- **THEN** this requirement refuses nothing

#### Scenario: A removal is not a path that cannot be read

- **WHEN** a worker deletes a path, or deletes an unmerged path to accept a conflicted deletion
- **THEN** this requirement refuses nothing for that path
- **AND** the removal is handled by the requirements on removals

#### Scenario: An unmerged path still present is not read as a removal

- **WHEN** a worker resolves a conflicted path and leaves it in the working tree unreadable
- **THEN** nothing is published, and the refusal names the path
- **AND** no removal of it is published

#### Scenario: Every changed path readable

- **WHEN** execution can read every path the worker added or modified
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

### Requirement: A lost claim's message names a path execution cannot read

Where the claim was lost during a run with a path execution cannot read, the requirements on a
lost claim SHALL decide what the run publishes, except that a run that did not merge the base
branch SHALL publish no removal. Leaving removals out is an exception to *The artifact carries
every change the worker made, including removals* and *No removal is lost to a read that
reports two changed paths as one*. The message the run leaves on the item SHALL name the path
and each removal left out.

#### Scenario: A lost claim leaves a removal out

- **WHEN** the claim is lost during a run that made no merge, removed one file, changed
  another, and left a path that cannot be read
- **THEN** the run publishes the changed file and does not publish the removal
- **AND** its message names the path it could not read and the removed file

### Requirement: An unreadable path is named in a form markup cannot alter

A handoff, or the message a lost claim leaves, that names a path execution cannot read, or a
removal left out because of such a path, SHALL give the name in a form that markup in the path
cannot alter.

#### Scenario: A path holding a backtick is not rendered as markup

- **WHEN** the path that cannot be read holds a backtick or other markdown
- **THEN** nothing in the path renders as markup in the handoff

#### Scenario: A lost claim's message does not render the path as markup

- **WHEN** the claim is lost during a run that changed a path that cannot be read, and the path
  holds a backtick or other markdown
- **THEN** nothing in the path renders as markup in the message the run leaves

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
