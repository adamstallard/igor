## ADDED Requirements

### Requirement: The check says whether the server's key matches the committed one

Where `igor.config.yaml` declares `seatKey`, `igor doctor` SHALL report whether the public key
derived from that private key equals `seats/recipient.txt`, and a finding naming the remedy where
they differ or that file is absent. Where the person running it cannot read the key file, it SHALL
report the match as unchecked. Where no `seatKey` is declared, `seat-budget`'s *Ciphertext with no
`seatKey` is a validation finding, not a failure* applies instead.

#### Scenario: A rotated key not committed

- **WHEN** `seatKey` names a private key whose public key differs from `seats/recipient.txt`
- **THEN** it is reported as a finding, saying new tokens will be encrypted to a key the server
  does not hold
- **AND** the finding names the remedy: commit the public key `age-keygen -y` derives from the
  server's key as `seats/recipient.txt`, by a pull request

#### Scenario: A key the check cannot read is unchecked

- **WHEN** `seatKey` names a file the person running `igor doctor` cannot read
- **THEN** the key match is reported as unchecked, naming the path and the reason
- **AND** it is not reported as passing

#### Scenario: No public key committed

- **WHEN** `seatKey` is declared and `seats/recipient.txt` is absent
- **THEN** it is reported as a finding, naming the same remedy

#### Scenario: A matching key

- **WHEN** the two match
- **THEN** no finding about the key is reported

### Requirement: The check shows each seat-file fault that lets the configuration load

Where the configuration loads, `igor doctor` SHALL report as a finding each fault its validation
found in the name or the content of a file under `seats/`, a missing `seatKey` that the file needs
included, naming the file. Where the fault is in the file's name or content,
the finding SHALL say that the seat's holder or the operator has to correct the file.

#### Scenario: Two malformed seat files are both reported

- **WHEN** `seats/bob.yaml` declares `reserv: 0.5`, `seats/dana.yaml` declares `reserve: 50`, and the
  configuration loads
- **THEN** `igor doctor` reports two findings, one naming `seats/bob.yaml` and `reserv`, the other
  naming `seats/dana.yaml`, `reserve` and `50`
- **AND** each says that the seat's holder or the operator corrects the file in a pull request

#### Scenario: A file whose name is not a seat id is reported

- **WHEN** the lore repository holds `seats/Bob_1.yaml`, and the configuration loads
- **THEN** `igor doctor` reports a finding naming `seats/Bob_1.yaml` and saying that it declares no
  seat, and that the seat's holder or the operator renames it in a pull request

#### Scenario: A listed role with no role file is reported

- **WHEN** `seats/bob.yaml` lists `frontnd`, no role file has that name, and the configuration loads
- **THEN** `igor doctor` reports a finding naming `seats/bob.yaml` and `frontnd`, and saying that the
  seat's holder or the operator corrects the file in a pull request

#### Scenario: A seat file with ciphertext and no `seatKey` is reported

- **WHEN** `seats/bob.yaml` carries `encrypted_token`, and `igor.config.yaml` declares no `seatKey`
- **THEN** `igor doctor` reports a finding naming `seats/bob.yaml` and the missing `seatKey`, and
  saying that the operator sets it

### Requirement: A seat file with the wrong extension is a finding

`igor doctor` SHALL report a finding for each file in `seats/` whose name ends in `.yml`, saying
that it declares no seat and that renaming it to end in `.yaml` is the remedy.

#### Scenario: A `.yml` seat file is reported

- **WHEN** the lore repository holds `seats/bob.yml`
- **THEN** it is reported as a finding, naming `seats/bob.yml` and `seats/bob.yaml`

### Requirement: The check says whether seat owners are told of changes to their seat files

Where the lore repository has a seat file, `igor doctor` SHALL report a finding where the default
branch carries no `.github/workflows/seat-notice.yml`, naming `igor init` as the remedy. Where
the file is present, it SHALL report a finding where the workflow is disabled or Actions are off.
It SHALL report the check as unchecked where it cannot read the workflow's state or runs, or the
workflow has never run, since nothing then shows that it works.

#### Scenario: The workflow's state cannot be read

- **WHEN** `igor doctor` cannot read whether the notice workflow is enabled, or its runs
- **THEN** the check is reported as unchecked, with the reason, and not as passing

#### Scenario: A notice workflow that has never run is unchecked

- **WHEN** the lore repository has a seat file and `seat-notice.yml` is present and enabled, but
  has no run
- **THEN** the check is reported as unchecked, not as passing

#### Scenario: The notice workflow is absent

- **WHEN** the lore repository has seat files and its default branch carries no
  `.github/workflows/seat-notice.yml`
- **THEN** it is reported as a finding
- **AND** the finding states that no lender is told of a change to their seat file, and names
  `igor init` as the command that writes the workflow

#### Scenario: A disabled notice workflow

- **WHEN** `.github/workflows/seat-notice.yml` is present but the workflow is disabled, or Actions
  are off for the lore repository
- **THEN** it is reported as a finding, saying no lender is told of a change to their seat file,
  and that enabling the workflow or Actions is the remedy

#### Scenario: No seats, no finding

- **WHEN** the lore repository has no seat files
- **THEN** no finding about the notice workflow is reported

### Requirement: The check says whether each seat's owner is a GitHub login

For each seat file with an `owner`, `igor doctor` SHALL first check for a GitHub login's form, as
`seat-budget`'s *The seat-notice workflow mentions only an owner in a GitHub login's form* defines it.
An `owner` without it SHALL be a finding that names the file but shows no `owner`, and SHALL NOT go
to `gh api`. If the `owner` has it, and `gh api users/<owner>` finds no user or finds an
organization, that SHALL be a finding naming the file. If the call fails otherwise, the owner is
unchecked.

#### Scenario: An owner that is no GitHub user

- **WHEN** `seats/bob.yaml` names `owner: bob-smith`, and `gh api users/bob-smith` finds no user
- **THEN** it is reported as a finding, naming `seats/bob.yaml` and `bob-smith`, and saying the
  notice workflow cannot reach the holder about a change to that file
- **AND** the finding says the holder, or the operator for a holder with no GitHub account, sets
  `owner` to a GitHub login by a pull request

#### Scenario: An owner not in a login's form is not sent to GitHub

- **WHEN** `seats/bob.yaml` names `owner: x/../../repos/acme/igor-lore`
- **THEN** it is reported as a finding, naming `seats/bob.yaml` and showing none of the `owner`
- **AND** no `gh api` call is made with that `owner`

#### Scenario: An owner that is an organization

- **WHEN** `seats/bob.yaml` names `owner: acme`, and `gh api users/acme` reports an organization
- **THEN** it is reported as a finding, naming `seats/bob.yaml` and `acme`

#### Scenario: An owner that is a GitHub user

- **WHEN** every seat file's `owner` is a GitHub user's login, one of them `olivia_acme`
- **THEN** no finding about owners is reported

#### Scenario: GitHub cannot be reached

- **WHEN** `gh api users/<owner>` fails for a reason other than the user not existing
- **THEN** the owner check is reported as unchecked, with the reason, and not as passing

### Requirement: A failed seat-notice run is reported while it can be re-run

Where the lore repository has a seat file, `igor doctor` SHALL report a finding for each run of the
notice workflow created in the last 30 days whose latest attempt finished without succeeding, naming
the run and what to do about it. After 30 days GitHub no longer lets a person run it again.

#### Scenario: A failing notice workflow is reported

- **WHEN** the lore repository has seat files, and a run of `seat-notice.yml` two days ago failed
- **THEN** it is reported as a finding, naming that run
- **AND** the finding tells the operator to run it again on GitHub, which mentions each owner it
  missed whom the default branch still names, after fixing there any seat file that its log says is
  not valid YAML
- **AND** where the pull request has merged and removed the seat file or changed its `owner`, the finding
  tells the operator to contact the earlier owner directly, since a re-run reads the default branch
  as it now is

#### Scenario: A later run that passes does not hide a failed one

- **WHEN** a run of `seat-notice.yml` on a pull request that changes `seats/bob.yaml` failed two
  days ago, and a later run on another pull request passed
- **THEN** the failed run is still reported as a finding

#### Scenario: A failed run that passes when run again is no longer reported

- **WHEN** a run of `seat-notice.yml` failed, and its latest attempt, a re-run, passed
- **THEN** that run is not reported

### Requirement: The check says whether the notice workflow is the one `igor init` writes

Where the lore repository has a seat file and its default branch carries
`.github/workflows/seat-notice.yml`, `igor doctor` SHALL report a finding where that file differs
from the workflow `igor init` writes for this version of Igor, naming `igor init` with the force
option and the seat-notice target as the remedy. The version is that of the Igor running
`igor doctor`, so after an upgrade an older workflow is reported too, and the same command
updates it.

#### Scenario: An edited notice workflow is reported

- **WHEN** the default branch's `seat-notice.yml` has been edited so that it posts no mention
- **THEN** `igor doctor` reports that it differs from the workflow `igor init` writes, and names
  the command that restores it

#### Scenario: The workflow `igor init` writes passes

- **WHEN** the default branch's `seat-notice.yml` is byte for byte the one this version's
  `igor init` writes
- **THEN** no finding about its content is reported
