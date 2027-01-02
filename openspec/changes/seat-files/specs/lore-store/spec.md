## ADDED Requirements

### Requirement: `init` writes the seat-notice workflow

`init` SHALL also write the seat-notice workflow, `.github/workflows/seat-notice.yml`, as one more
of the files *One command writes the files a lore repository needs* lists. It SHALL be a target that
the force option can name, `seat-notice`.

#### Scenario: The seat-notice workflow is written with the rest

- **WHEN** `init` is run inside a repository that holds none of the files it writes
- **THEN** the seat-notice workflow is written beside the reconciliation workflow

#### Scenario: The seat-notice workflow alone is replaced

- **WHEN** `init` is run with the force option naming `seat-notice`, in a repository that already
  holds every file it writes
- **THEN** the seat-notice workflow is overwritten, and every other file is left as it is

## MODIFIED Requirements

### Requirement: `init` names what it leaves undone

On success, `init` SHALL name the values only the operator can supply (`reviewers`, `experts`, the
seat files, `seats/recipient.txt`, the `seatKey` that decrypts the tokens in the seat files, the
role's `sources` query) and the steps that are not files
(branch protection, and a deploy key for the reconciliation workflow, kept in an environment that admits
only the default branch, with deploy keys on the bypass list of the ruleset that protects the branch).
The environment is a GitHub environment, as *The reconciliation workflow can push past a
pull-request rule* says.

#### Scenario: What one command cannot finish is said out loud

- **WHEN** `init` succeeds
- **THEN** it names the values only the operator can supply and the repository settings that
  are not files
- **AND** it does not report a runnable Igor
