## ADDED Requirements

### Requirement: The reconciliation workflow can push past a pull-request rule

The reconciliation workflow that `init` writes SHALL push with the deploy key in the secret
`IGOR_RECONCILE_KEY` of the GitHub environment `igor-reconcile`, and with GitHub's automatic token where
that secret is not set.

The workflow SHALL run Igor's code, and the packages that code needs, only in a job that does not hold
the key. A second job SHALL take the first one's changes without running anything of the first one's,
and SHALL push only those under `entries/` and `rejected/`.

#### Scenario: A key is set

- **WHEN** the secret holds a deploy key with write access, and the default branch's ruleset requires a
  pull request and has deploy keys on its bypass list
- **THEN** the workflow's push to the default branch is accepted

#### Scenario: No key is set

- **WHEN** the secret is not set, and no rule blocks a direct push to the default branch
- **THEN** the workflow's push to the default branch is accepted

#### Scenario: Code that reconciliation runs cannot read the key

- **WHEN** the workflow runs with the secret set
- **THEN** the job that runs Igor is given neither the key nor the environment that holds it
- **AND** the job that is given the key runs nothing of Igor's and installs no package

#### Scenario: Only changes to lore are pushed

- **WHEN** the first job hands over a change to a file outside `entries/` and `rejected/`, such as a
  workflow
- **THEN** that change is not pushed

#### Scenario: What reconciliation hands over copies a file from outside the lore

- **WHEN** the first job hands over a change that copies a file git does not track, such as the one that
  holds the second job's credentials
- **THEN** nothing is pushed, and the run fails

### Requirement: The job that pushes lore saves the reading position

Reconciliation keeps its reading position: the time of the newest closed pull request it has read, and the
numbers of up to 100 older ones to read again.

In the workflow that `init` writes, the GitHub token of the job that runs Igor SHALL only be able to read.
`igor reconcile` SHALL have an option that writes the position to a file instead of the state branch. The
job that pushes lore SHALL save a valid position to that branch, once its push of lore succeeded or there
was none.

#### Scenario: Code that reconciliation runs cannot write to the repository

- **WHEN** the workflow runs
- **THEN** the token that the job that runs Igor is given cannot push, and cannot merge a pull request

#### Scenario: The reading position is saved

- **WHEN** reconciliation ends with a reading position that differs from the saved one, and its push of lore
  succeeded or had nothing to push
- **THEN** the state branch holds the new position, and keeps whatever else it holds

#### Scenario: The push of lore fails

- **WHEN** the second job's push to the default branch is refused
- **THEN** that run's reading position is not saved, and the next run reads the same pull requests again

#### Scenario: The reading position handed over is invalid

- **WHEN** the first job hands over a reading position with a time in the future, more than the 100 pull requests
  that Igor keeps, or
  text where a time or a number belongs
- **THEN** nothing is saved, and the run fails

#### Scenario: Reconciliation is asked to write its reading position to a file

- **WHEN** `igor reconcile` runs with that option
- **THEN** the file holds the new reading position, and the state branch is not written

## MODIFIED Requirements

### Requirement: `init` names what it leaves undone

On success, `init` SHALL name the values only the operator can supply (`reviewers`, `experts`,
the seat and its token source, the role's `sources` query) and the steps that are not files
(branch protection, and a deploy key for the reconciliation workflow, kept in an environment that admits
only the default branch, with deploy keys on the bypass list of the ruleset that protects the branch).

#### Scenario: What one command cannot finish is said out loud

- **WHEN** `init` succeeds
- **THEN** it names the values only the operator can supply and the repository settings that
  are not files
- **AND** it does not report a runnable Igor

### Requirement: Initialization writes files and touches nothing outside them

The `init` command SHALL confine itself to writing files inside a repository that already
exists. It SHALL NOT create a repository, and where it is run outside one it SHALL refuse and
say so rather than making one. It SHALL likewise refuse where the enclosing repository is Igor's
own installation.

It SHALL NOT change branch protection, a ruleset or a ruleset's bypass list, and SHALL NOT create a
deploy key. It SHALL print what remains to be set by hand instead.

#### Scenario: Run where there is no repository

- **WHEN** `init` is run outside any repository
- **THEN** it refuses, and says that creating the repository is not its job

#### Scenario: Run inside a clone of Igor

- **WHEN** `init` is run inside Igor's own installation
- **THEN** it refuses and writes nothing
- **AND** it says that the configuration describes one team while Igor is shared

#### Scenario: Repository settings are left alone

- **WHEN** `init` runs against a repository whose default branch is unprotected, or whose
  ruleset has no bypass for deploy keys
- **THEN** neither the protection nor the bypass list is changed, and no deploy key is created
- **AND** the protection, the bypass list and the deploy key are named in what it prints as remaining
