## ADDED Requirements

### Requirement: A pull request states which changed paths its item does not name

Before opening a new pull request, execution SHALL compare every path the artifact carries, written
or removed, with the paths its item names, using only the rules of *What an item names* and no
model call, and SHALL state the result in the pull request body and the run's record: **in scope**
(every carried path is named), **outside** (each unnamed path listed), or **not checked**, with its
reason (the item names nothing, or a reason the two-phase requirements add).

#### Scenario: An item that names nothing

- **WHEN** a role not under the two-phase workflow works an issue whose title and body name no
  path, directory, glob, capability or change
- **THEN** the pull request states that scope was not checked, and lists no path as outside

#### Scenario: The same item and artifact always give the same result

- **WHEN** the same item and the same artifact are compared twice
- **THEN** both comparisons give the same result, and neither makes a model call

#### Scenario: The run's record carries the result

- **WHEN** a run opens a new pull request
- **THEN** its row in `executions.ndjson` records whether scope was checked and every path found
  outside it

### Requirement: What an item names

A path SHALL be treated as **named** when the item's title or body names it as a file (a token
with a `/` that ends in an extension, so `README.md` alone names nothing), or names a directory
(written with a trailing `/`) or glob the path falls under, or when the next two requirements name
it. A directory or glob whose first segment is not literal, such as `**/*.ts` or `/` (an empty
first segment), names nothing. Nor do the item's comments or the role's `lane.paths.under`.

#### Scenario: A named directory covers the paths under it

- **WHEN** an issue's body names `src/api/` and the artifact changes `src/api/users.ts`
- **THEN** `src/api/users.ts` is in scope

#### Scenario: A file name with no slash names nothing

- **WHEN** a role not under the two-phase workflow works an issue whose body names `README.md` and
  nothing else, and the artifact changes `README.md`
- **THEN** scope is not checked, because the item names nothing

#### Scenario: A glob that would cover everything

- **WHEN** an issue's body contains `**/*`
- **THEN** that glob names no path

#### Scenario: Comments and lane paths name nothing

- **WHEN** an issue's title and body name `src/api/users.ts`, a comment on the issue names
  `src/auth.ts`, and the role's `lane.paths.under` covers `src/**`
- **AND** the artifact changes `src/api/users.ts` and `src/auth.ts`
- **THEN** `src/auth.ts` is outside: neither the item's comments nor the role's
  `lane.paths.under` name anything

### Requirement: Naming a capability or change names what its files name

An item names a capability under `openspec/specs/`, or an open change under `openspec/changes/` (not
`archive`), when its title or body holds that directory's name as a whole word, a hyphen counting as part
of a word. A path SHALL then be treated as named when it is in that directory, or its scope files name it
as a file, a directory or a glob, by *What an item names*'s rules.

#### Scenario: An item that names an OpenSpec change

- **WHEN** an issue names the change `budget-pacing`, whose `tasks.md` names `src/budget.ts`, and
  the artifact changes `openspec/changes/budget-pacing/tasks.md` and `src/budget.ts`
- **THEN** both paths are in scope

#### Scenario: A longer hyphenated name does not name the shorter one

- **WHEN** the tree holds the capabilities `budget` and `budget-pacing`, an issue's text contains
  `budget-pacing` and `seat-budget`, but neither `budget` alone nor any path, and the artifact changes
  `openspec/specs/budget/spec.md`
- **THEN** that path is outside

#### Scenario: A capability's decision record names source paths

- **WHEN** an issue names the capability `task-execution`, whose `decisions.md` has an entry with
  `Paths: src/execute.ts`, and the artifact changes `src/execute.ts`
- **THEN** `src/execute.ts` is in scope

### Requirement: Scope files are read as they were before the worker ran

The *scope files* of a capability SHALL be its `spec.md` and `decisions.md`, and those of a change its
`proposal.md`, `tasks.md`, `design.md` and every file under its `specs/`. Each SHALL be read as it was
before the worker ran.

#### Scenario: The worker cannot widen scope by editing a named change

- **WHEN** an issue names the change `budget-pacing`, and the worker adds `src/auth.ts` to that
  change's `tasks.md` and also changes `src/auth.ts`
- **THEN** `src/auth.ts` is outside, because the change's files are read as they were before the
  worker ran

### Requirement: A file sharing a named file's stem is named

A path SHALL also be treated as named when its file name has the same non-empty stem, the part
before the first `.`, as a file that the item names directly as a file, or that a file read under
*Naming a capability or change names what its files name* names as a file. A file in scope only
because a named directory holds it brings no file sharing its stem into scope.

#### Scenario: A change inside what the item names

- **WHEN** an issue names `src/api/users.ts` and the artifact changes `src/api/users.ts` and
  `test/users.test.ts`
- **THEN** the pull request states that every changed path is in scope

#### Scenario: A file held by a named directory brings in no stem

- **WHEN** an issue names `src/api/`, and the artifact changes `src/api/users.ts` and
  `test/users.test.ts`
- **THEN** `test/users.test.ts` is outside, because `src/api/users.ts` is in scope only through
  the directory

### Requirement: The scope result is stated in the evidence table's Files changed row

The scope result SHALL be stated in the scope part of the Files changed row of the evidence table
that `review-evidence` (#190) adds to the pull request body, in that row's wording, and nowhere
else in the body.

#### Scenario: The result appears only in the Files changed row

- **WHEN** a run opens a new pull request whose artifact changes a path its item does not name
- **THEN** the scope part of the evidence table's Files changed row lists that path as outside,
  in that row's wording
- **AND** no other part of the pull request body states the scope result

### Requirement: The scope result never blocks publishing

The scope result SHALL NOT stop publishing, make the pull request a draft, or change who is asked
to review it.

#### Scenario: A change outside what the item names

- **WHEN** an issue names `src/api/users.ts` and the artifact also changes `src/auth.ts`
- **THEN** the pull request states that `src/auth.ts` is outside what the issue names
- **AND** it is opened exactly as it would have been without the check: the same draft status
  and the same reviewers

### Requirement: A push that is not checked keeps the last scope result

Of pushes onto a pull request, only phase two's implementation push SHALL be checked. Any other,
such as a resolution (a push that merges the base branch in) or a revision answering a change
request at either phase, records no scope result, leaving the last in force. The evidence table built after such a push states the pull request's last
recorded result, marked as an earlier push's, or, where none is recorded, what *With no scope
result recorded, the table says so* requires.

#### Scenario: A resolution keeps the last result

- **WHEN** a pull request's last checked push found `src/auth.ts` outside what the issue names,
  and a run then publishes a resolution onto it
- **THEN** the run's record has no scope result
- **AND** if the body is written again after that push, it states that `src/auth.ts` was outside,
  as found by an earlier push, and that the resolution's push was not checked

#### Scenario: A revision is not checked

- **WHEN** a phase-one revision answering a change request is pushed onto the pull request
- **THEN** the run records no scope result, and the pull request's last result stays in force

### Requirement: With no scope result recorded, the table says so

When the evidence table built after a push that is not checked finds no scope result recorded for
the pull request, because no earlier push was checked or the record was lost, it SHALL state that
the push was not checked and no earlier result is recorded. It SHALL NOT state that no push was
checked, because it cannot tell those two causes apart.

#### Scenario: The record of earlier results is lost

- **WHEN** the record holding a pull request's earlier scope results has been lost, and a run then
  publishes a resolution onto it
- **THEN** the body states that the resolution's push was not checked and no earlier result is
  recorded
- **AND** it does not state that no push was checked

### Requirement: Under the two-phase workflow, scope follows the phase

For a role whose effective `workflow` setting is `two-phase` (#150's
`follow-the-two-gate-workflow`), each phase SHALL be checked against what it is expected to
change. At phase one, only two kinds of path count as named, whatever the item says: a path in the pull
request's own change, and a decision record, `openspec/specs/<capability>/decisions.md`, which #150's
*A decision record counts as a path under the specification path* has phase one publish too.

#### Scenario: Phase one's own change is in scope

- **WHEN** a phase-one artifact adds `openspec/changes/rate-limits/proposal.md` and
  `openspec/changes/rate-limits/specs/api/spec.md`
- **THEN** both paths are in scope

#### Scenario: Phase one flags another change's files

- **WHEN** a phase-one artifact adds `openspec/changes/rate-limits/` and also edits
  `openspec/changes/budget-pacing/tasks.md`, which the issue names
- **THEN** `openspec/changes/budget-pacing/tasks.md` is outside

#### Scenario: Phase one checks its own change even when the item names nothing

- **WHEN** an issue names nothing, and a phase-one artifact adds
  `openspec/changes/rate-limits/proposal.md` and changes `openspec/changes/budget-pacing/tasks.md`
- **THEN** the proposal is in scope, and `openspec/changes/budget-pacing/tasks.md` is outside

#### Scenario: Phase one's decision record is in scope

- **WHEN** a phase-one artifact adds `openspec/changes/rate-limits/` and edits
  `openspec/specs/task-execution/decisions.md`, which the issue does not name
- **THEN** every path is in scope

### Requirement: A phase-one pull request's own change is the one directory it adds

A phase-one pull request's own change SHALL be the one directory directly under
`openspec/changes/`, other than `archive`, that the artifact adds and the base lacks. With none or
several, scope SHALL be not checked, and the result says which.

#### Scenario: Phase one with no change directory, or several

- **WHEN** a phase-one artifact adds no directory under `openspec/changes/`, or adds two
- **THEN** scope is not checked, and the result says whether none or several were added

### Requirement: Phase two is checked against the item and the approved change

Phase two's push SHALL be checked before it is published, comparing every path its commits carry with what
the item and the approved change name. The approved change is every change directory the pull
request's diff held before phase two's worker ran, however many there are. Each directory names:
every path in it; every path its scope files name, as *Naming a capability or change names what its
files name* defines them; and every file sharing a stem with a file its scope files name as a file.

#### Scenario: Phase two is checked against the approved change

- **WHEN** the approved change's `tasks.md` names `src/budget.ts`, and phase two's push changes
  `src/budget.ts`, `test/budget.test.ts` and `src/auth.ts`, none of which the issue names
- **THEN** `src/auth.ts` is outside, and the other two are in scope

### Requirement: The archive phase two makes is in scope

At phase two, the paths of the commit in which the run archives its change (#150's *The archive is
a second step, after the consistency read*) SHALL be named: those under `openspec/changes/archive/`,
and the files under `openspec/specs/` that the archive updates.

#### Scenario: A phase two that archives its change flags none of the archive

- **WHEN** phase two implements the approved change `rate-limits` and archives it, and the archive
  updates `openspec/specs/api/spec.md`, which neither the issue nor the change names
- **THEN** `openspec/specs/api/spec.md` and every path under `openspec/changes/archive/` that the
  commit adds are in scope

### Requirement: At phase two, scope is not checked only when nothing is named

At phase two, scope SHALL be checked even where the item names nothing, because the approved
change is still compared. Where the pull request's diff held no change directory before phase two's
worker ran, so the approved change names nothing, and the item names nothing too, the result is not
checked. Phase two's result is recorded as for a new pull request, and
stated wherever #190 rebuilds the evidence table.

#### Scenario: Phase two with an item that names nothing

- **WHEN** an issue names nothing, and the approved change's `tasks.md` names `src/budget.ts`
- **AND** phase two's push changes `src/budget.ts` and `src/auth.ts`
- **THEN** scope is checked, not reported as not checked because the item names nothing
- **AND** `src/auth.ts` is outside, and `src/budget.ts` is in scope

#### Scenario: Phase two with nothing named

- **WHEN** an issue names nothing, and the pull request's diff held no change directory before
  phase two's worker ran, so the approved change names nothing
- **THEN** phase two's push is reported as not checked, because nothing is named

#### Scenario: Phase two's result is recorded like a new pull request's

- **WHEN** phase two's push is checked and finds `src/auth.ts` outside
- **THEN** the run's row in `executions.ndjson` records that scope was checked and that
  `src/auth.ts` is outside, and the Files changed row states it

### Requirement: Files read for scope follow no link

The Igor SHALL read each scope file of a capability or change as #175's *Every file read from the
worker is a regular file with one link* requires: opened without following a symbolic link, and read
only if it is a regular file with one link. A file that fails is not read, and names nothing.

#### Scenario: A symbolic link in a change directory is not followed

- **WHEN** the approved change's `tasks.md` is a symbolic link to a file outside the tree
- **THEN** the Igor does not follow it, and that file names nothing
