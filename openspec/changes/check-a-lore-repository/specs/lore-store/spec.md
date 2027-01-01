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
