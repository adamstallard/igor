## ADDED Requirements

### Requirement: A path execution cannot read is never silently omitted

Where a run comes to publish, and the working tree holds a path that execution cannot read, the
run SHALL publish nothing, whether it holds its claim or lost it. This is an exception to *Work
finished before a claim is lost is offered, not discarded* and to this capability's requirements
on renames and removals.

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

#### Scenario: A path only the merge brought in cannot be read

- **WHEN** a run merges the base branch, and execution cannot read a path that only the base
  branch changed
- **THEN** nothing is published, and the refusal names the path

#### Scenario: Every changed path readable

- **WHEN** execution can read every path the worker or a merge of the base branch added or
  modified, and nothing else in the working tree counts as a path execution cannot read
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

### Requirement: What counts as a path execution cannot read

These SHALL count: a path that the worker or a merge of the base branch added or modified, that
the working tree still holds as something other than an ordinary directory, and whose read fails;
a separate git repository in the place of a file git tracks; and a directory, changed or not,
that execution cannot list or enter. A directory of that last kind SHALL NOT count where it is
`.git`, is inside `.git` or a submodule, or is ignored by git and holds nothing git tracks.

#### Scenario: An unmerged path still present is not read as a removal

- **WHEN** a worker resolves a conflicted path and leaves it in the working tree unreadable
- **THEN** nothing is published, and the refusal names the path
- **AND** no removal of it is published

#### Scenario: A removal is not a path that cannot be read

- **WHEN** a worker deletes a path, or deletes an unmerged path to accept a conflicted deletion
- **THEN** that path does not count, and the run is not refused for it
- **AND** the removal is handled by the requirements on removals

#### Scenario: A directory in a conflicted file's place does not count as unreadable

- **WHEN** a worker replaces a conflicted file with a directory that is not a git repository, and
  execution can read everything in it
- **THEN** nothing at that path counts, and the run publishes the directory's files
- **AND** it also publishes the removal of the conflicted file, where the branch the run publishes
  to holds that file

#### Scenario: A removed file's place holds another git repository

- **WHEN** a worker replaces a file git tracks with a directory that is a separate git
  repository, whether or not that repository has a commit yet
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

#### Scenario: A directory inside a submodule does not count as unreadable

- **WHEN** the only directory execution cannot enter is inside a submodule or inside `.git`, and
  not the submodule's own directory
- **THEN** it does not count, and the run is not refused for it

#### Scenario: An ignored directory that holds a tracked file counts

- **WHEN** a directory execution cannot enter is one git ignores, and it holds a file git tracks
- **THEN** nothing is published, and the refusal names the directory

#### Scenario: An ignored directory that holds nothing tracked does not count as unreadable

- **WHEN** the only directories execution cannot enter are ones git ignores, and none of them
  holds a file git tracks
- **THEN** none of them counts, and the run is not refused for them

### Requirement: An unreadable path is named in a form markup cannot alter

A run that publishes nothing because of a path execution cannot read SHALL hand the item off,
where the `graceful-handoff` capability requires a handoff, or, where it lost its claim to
another party, leave a message on the item. The handoff or message SHALL name each such path, in
a form that markup in the path cannot alter. A handoff for a spent usage limit need not name
them.

#### Scenario: A path holding a backtick is not rendered as markup

- **WHEN** the path that cannot be read holds a backtick or other markdown
- **THEN** nothing in the path renders as markup, in the handoff or in the message left after a
  lost claim

### Requirement: Two other refusals name an unreadable path too

Where the role may not open a pull request, or a changed path has a name that is not text, and
the run also left a path execution cannot read, the handoff SHALL give whichever of those two
reasons applies and name each unreadable path too. Where the run lost its claim, its message
SHALL name the unreadable paths and need not give either reason, an exception to *A change is not
published under a name that is not text*.

#### Scenario: A handoff for another refusal names the path too

- **WHEN** a run holds its claim and left a path that cannot be read, and its role may not open a
  pull request, or another changed path has a name that is not text
- **THEN** the handoff gives that reason, and also names the path that cannot be read

#### Scenario: A lost claim's message names the unreadable path

- **WHEN** a run that lost its claim left a path that cannot be read, and its role may not open a
  pull request, or the name of that path or of another changed path is not text
- **THEN** no handoff is posted, and the run's message names the path that could not be read, by
  its bytes where its name is not text

### Requirement: A message naming paths keeps within the host's limit

A handoff or a lost claim's message SHALL give every path it is required to name: each path
execution cannot read, and each path whose name is not text. Where giving them all would pass the
host's limit on a comment's length, it SHALL name as many as fit and give the number left out. *A
change is not published under a name that is not text* has the handoff name each such file, and
this is an exception to that.

#### Scenario: More unreadable paths than a comment can hold

- **WHEN** a handoff or a lost claim's message, with everything the Igor writes around the paths,
  would be longer than the host accepts
- **THEN** it is posted with as many whole paths as fit and the number left out, and never with
  part of a path
- **AND** a path too long to fit is left out, and the others are still named
- **AND** the recorded outcome still names every path

#### Scenario: More names that are not text than a comment can hold

- **WHEN** a handoff names changed paths whose names are not text, with or without paths that
  cannot be read, and would be longer than the host accepts
- **THEN** it is posted with as many whole paths as fit, and gives the number of each kind left out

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
