## ADDED Requirements

### Requirement: The reconciliation workflow can push past a pull-request rule

The reconciliation workflow that `init` writes SHALL push with the deploy key in the secret
`IGOR_RECONCILE_KEY` of the GitHub environment `igor-reconcile`, and with GitHub's automatic token where
that secret is not set.

#### Scenario: A key is set

- **WHEN** the secret holds a deploy key with write access, and the default branch's ruleset requires a
  pull request and has deploy keys on its bypass list
- **THEN** the workflow's push to the default branch is accepted

#### Scenario: No key is set

- **WHEN** the secret is not set, and no rule blocks a direct push to the default branch
- **THEN** the workflow's push to the default branch is accepted

## MODIFIED Requirements

### Requirement: `init` names what it leaves undone

On success, `init` SHALL name the values only the operator can supply (`reviewers`, `experts`,
the seat and its token source, the role's `sources` query) and the steps that are not files
(branch protection, and a deploy key for the reconciliation workflow, with deploy keys on the
ruleset's bypass list).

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
