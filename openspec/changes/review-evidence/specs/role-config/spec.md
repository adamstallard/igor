## ADDED Requirements

### Requirement: A role sets the size a pull request may have and still be skimmed

A role file SHALL accept `skim_max_paths` and `skim_max_lines`: the most paths a run may change
and publish, and the most lines it may add and remove in all, for its pull request to get
`review: skim`. Each is a setting merged by override. They SHALL default to 5 and 200. Each value set SHALL be a whole number of at
least 0. A role whose file or base sets any other value SHALL be refused at load, naming the
key, even if the role sets a valid one.

#### Scenario: The thresholds default

- **WHEN** no level sets `skim_max_paths` or `skim_max_lines`
- **THEN** the role's effective thresholds are 5 paths and 200 lines

#### Scenario: A role's threshold overrides the org's

- **WHEN** the org base sets `skim_max_lines: 400` and a role sets `skim_max_lines: 100`
- **THEN** the role's effective `skim_max_lines` is 100

#### Scenario: An invalid threshold in the org base refuses every role

- **WHEN** the org base sets `skim_max_paths: -1`, and a role sets `skim_max_paths: 3`
- **THEN** that role is refused at load, naming `skim_max_paths`, and so is every other role
  inheriting the org base

### Requirement: A role names its two review labels

A role file MAY set `skim_label` and `read_label`, the names of the labels an Igor sorts its pull requests
with. Each is a setting merged by override: the most specific level wins. They SHALL default to `review: skim` and `review: read`. A role
SHALL be refused at load where a value set for either in its file or base is not a non-empty string or
starts with `igor:`, which marks a claim, naming that key, and where its two effective names are the
same, naming both keys. Both tests ignore case.

#### Scenario: The names default

- **WHEN** no level sets `skim_label` or `read_label`
- **THEN** the role's review labels are `review: skim` and `review: read`

#### Scenario: A role's label name overrides the org's

- **WHEN** the org base sets `skim_label: quick-look` and a role sets `skim_label: small`
- **THEN** the role's effective `skim_label` is `small`

#### Scenario: A review label that reads as a claim is refused

- **WHEN** a role sets `read_label: Igor:dev`
- **THEN** the role is refused at load, naming `read_label`

#### Scenario: Two equal names are refused

- **WHEN** a role sets `skim_label: Review` and `read_label: review`
- **THEN** the role is refused at load, naming both keys
