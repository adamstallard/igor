## ADDED Requirements

### Requirement: A person can agree to a revert

Where a run refuses to publish a resolution because of a revert that no declaration covers, its
handoff SHALL ask whether to undo the base's change to each path the resolution would revert,
declared or not. The next worker on that conflict SHALL be given each path asked about that the
merge still changes, with its current base state, which a declaration has to name, and told to undo
and declare each change that an answer marked in its prompt, as `item-comments` has it, agrees to
undo.

#### Scenario: A yes about a path the merge did not conflict on

- **WHEN** a run refused a resolution because it restored a file that the base deleted and that the
  merge left without a conflict, and someone with write access answers the handoff "yes, undo it"
- **THEN** the next worker is given the path, is told that the base deleted it, and is given a copy
  of the file as the pull request's branch has it
- **AND** it is told that it may change that file, as an exception to leaving alone the files the
  merge did not conflict on, and that it has to declare the revert

#### Scenario: A yes that the worker does not declare

- **WHEN** a marked answer agrees to a revert, and the next worker makes it and declares nothing
- **THEN** nothing is published, and that run's handoff asks the question anew

#### Scenario: A yes to one path of two

- **WHEN** a handoff asked about two paths, and the marked answer agrees to one
- **THEN** the next worker is told that an answer covers only the paths it agrees to
- **AND** where its resolution reverts both and declares only the one agreed to, nothing is
  published, and the new handoff asks about both

#### Scenario: A yes about a file the branch renamed

- **WHEN** the pull request's branch renamed a file, the merge brought the base's change into it, a
  run refused a resolution that put the file back to the branch's version, and a marked answer
  agrees to putting it back
- **THEN** the next worker is given the file's new path, a copy of the file as the branch has it, and,
  as its base state, the content that the merge gave the file, since the base has no file at that path

#### Scenario: The base changed the path after the question

- **WHEN** a path's base state has changed since the handoff asked about it: the base changed the
  file, or the pull request's branch renamed the file and has since changed it, which changes what
  the merge makes of it
- **THEN** the next worker is given the current base state, and told that no answer covers that path
- **AND** where the base has since undone its own change, so that the next run's merge brings in no
  change to the path, the worker isn't given it

#### Scenario: Someone who can't answer says yes

- **WHEN** a comment that `item-comments`' *A handoff and its answers are marked* doesn't mark as an
  answer says "yes, undo it"
- **THEN** what the worker is told about each path is the same as it would be without that comment

#### Scenario: The run can't tell what was asked

- **WHEN** the worker's prompt marks no handoff, or marks one that asked about another pull request,
  or the Igor has since posted a newer question about a revert, which the prompt does not mark
  because recording it failed
- **THEN** the worker is given no paths from a handoff, and a revert that it does not declare is
  refused and asked about as any other is

#### Scenario: A path whose name is not text

- **WHEN** a refused revert is of a path whose name is not valid UTF-8, which no declaration can
  name
- **THEN** the handoff names it by its bytes, and says that the Igor can't undo the base's change to
  it and a person has to, instead of asking

#### Scenario: More paths than a comment can hold

- **WHEN** the refused paths would make the handoff longer than the host accepts
- **THEN** the handoff names and asks about as many whole paths as fit, and says how many it left
  out. This is an exception to *A base change is undone only where the resolution says so*, which
  has the handoff name every such path. Which paths are left out follows *A message naming paths keeps
  within the host's limit*
- **AND** the next worker is given only the paths asked about

### Requirement: A refused revert needs nobody to fix the Igor

Where a worker finished, and its run refused to publish its resolution because of a revert that no
declaration covers, the handoff SHALL count as one that *needs nobody to fix the Igor*, unless the
run recorded a cure key (the name of a fault in the Igor's setup). This is an exception to
`graceful-handoff`'s *Which handoffs need nobody to fix the Igor*, which allows only the causes it
lists.

#### Scenario: The handoff leaves the operator out

- **WHEN** a worker finishes, and its run refuses to publish its resolution because of a revert that
  no declaration covers, and records no cure key. `li` opened the issue, it is assigned to `maya`,
  and the role's operator is `olivia`
- **THEN** the handoff mentions `maya`, then `li`, and does not mention `olivia`
