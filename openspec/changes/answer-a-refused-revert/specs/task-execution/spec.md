## ADDED Requirements

### Requirement: A person can agree to a revert

Where a run refuses to publish a resolution because of a revert that no declaration covers, its
handoff SHALL ask whether to undo the base's change to each path the resolution would revert,
declared or not. The next worker on that conflict SHALL be given each path asked about that the
merge still changes, with its current base state. It SHALL be told to declare, but not make, each
revert agreed to by an answer that its prompt marks, as `item-comments` has it.

#### Scenario: One revert declared and one not

- **WHEN** a resolution reverts two paths, and a declaration covers only one of them
- **THEN** the handoff asks about both

#### Scenario: A yes about a path the merge did not conflict on

- **WHEN** a run refused a resolution because it restored a file that the base deleted and that the
  merge left without a conflict, and someone with write access answers the handoff "yes, undo it"
- **THEN** the next worker is given the path, and is told that the base deleted it
- **AND** it is told that the Igor puts the branch's version back once the worker declares the revert,
  so that it leaves the file alone and fits the rest of its resolution to that version

#### Scenario: A yes to one path of two

- **WHEN** a handoff asked about two paths, and a marked answer agrees to one
- **THEN** the next worker is told that an answer covers only the paths it agrees to, and that where
  answers disagree the newest counts

#### Scenario: A yes about a file the branch renamed

- **WHEN** the pull request's branch renamed a file, the merge brought the base's change into it, a
  run refused a resolution that put the file back to the branch's version, and a marked answer
  agrees to putting it back
- **THEN** the next worker is given the file's new path. The base has no file there, so the content
  that the merge gave the file stands in as its base state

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
  has the handoff name every such path
- **AND** the next worker is given only the paths asked about

### Requirement: The Igor makes a revert that a person agreed to

A path is *agreed* where the run's prompt listed it under *A person can agree to a revert* and marked
any answer to the handoff that asked, its base state has not changed since, and the worker declares
it with that base state. The Igor SHALL publish an agreed path as the pull request's branch has it,
and ignore what the merge and the worker left there, whatever another requirement says of a change.

#### Scenario: The branch's version is put back

- **WHEN** a path is agreed, and the worker edited it, deleted it or left it as the merge had it
- **THEN** the published commit has there the file, symbolic link or submodule that the pull request's
  branch has, with the same content and mode, and the resolution names the revert as it names any
  declared one
- **AND** where the branch has nothing there, because it deleted the file or the base added it, the
  commit has nothing there either

#### Scenario: An agreed path in conflict

- **WHEN** an agreed path is in conflict, and the worker left it as the merge did
- **THEN** the conflict counts as resolved, and a file that git put beside the path under a made-up
  name, such as `a~HEAD`, is not published

#### Scenario: A declaration with no answer behind it

- **WHEN** the worker declares a path, and its prompt marked no answer, did not list the path, or
  listed it as changed since the question
- **THEN** the Igor puts nothing back, and the declaration only permits what the worker left there

#### Scenario: An agreed path that rules out another

- **WHEN** the base replaced a file `a` with a directory that holds `a/b`, and only `a` is agreed
- **THEN** putting `a` back undoes the base's addition of `a/b` too, so nothing is published unless a
  declaration covers `a/b`, and the handoff asks about both
- **AND** where the worker itself added `a/c`, which can't exist beside a file `a`, nothing is published,
  and the handoff names both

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
- **AND** where the run did record a cure key, the handoff mentions `olivia` first
