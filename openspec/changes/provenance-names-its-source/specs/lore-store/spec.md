## MODIFIED Requirements

### Requirement: Entries may be authored directly, without mining

The store SHALL accept entries written by hand, with no mined provenance. A directly authored
entry that cites nothing SHALL record provenance as an authorship item carrying `author` and `at`,
and no `url` and no `source`. Mining is one way to populate lore, not a precondition for it.

#### Scenario: Hand-written entry accepted

- **WHEN** a person writes an entry directly with a provenance item of `{author, at}` and no
  `url`
- **THEN** validation passes and the entry is written

#### Scenario: Empty provenance rejected

- **WHEN** an entry carries no provenance items at all
- **THEN** validation fails, because an entry must record where it came from even when the
  answer is "someone wrote it"

## ADDED Requirements

### Requirement: A provenance item with a url names its source

An item's `source` names the place its content came from, and an item with a `source` is a citation.
Validation SHALL reject an item that has a `url` and no `source`, whether it was written by a person
or by a miner, a tool that drafts entries from past work. Igor cannot tell a miner's item from a
person's, so a rule for mined items alone would let a miner's omission pass.

#### Scenario: A url with no source rejected

- **WHEN** a provenance item, drafted by a miner or typed by a person, carries a `url` and no
  `source`
- **THEN** validation fails naming `source`

#### Scenario: A citation with no link is accepted

- **WHEN** a person types a provenance item for something they read in a private repository's code,
  with `source: github:acme/api` and no `url`
- **THEN** validation passes

### Requirement: A source names a host and an identifier

A `source` SHALL have the form `<host>:<identifier>`, and validation SHALL reject any other form. The
host names a kind of place, such as `github` or `jira`, not a domain, and holds only lowercase
letters, digits and hyphens. The identifier has no whitespace and does not begin with `//`. For `github` it is
`<owner>/<name>` on github.com. Validation SHALL accept a host Igor does not know.

#### Scenario: A source that is not host-qualified rejected

- **WHEN** a provenance item carries `source: acme/widgets`
- **THEN** validation fails naming `source`, because a GitLab project can have the same path as a
  GitHub repository

#### Scenario: A url is not a source

- **WHEN** a provenance item carries `source: https://github.com/acme/widgets`
- **THEN** validation fails naming `source`

#### Scenario: A malformed host or identifier is rejected

- **WHEN** a provenance item carries `source: Jira:ACME`, `source: gitlab.com:acme/web` or
  `source: "jira:MY TEAM"`
- **THEN** validation fails naming `source`

#### Scenario: A GitHub source names a repository

- **WHEN** a provenance item carries `source: github:acme`
- **THEN** validation fails naming `source`

#### Scenario: A host Igor does not know is accepted

- **WHEN** a provenance item carries `source: jira:ACME`, and Igor has no code for Jira
- **THEN** validation passes

### Requirement: A source is recorded, never read back from a url

Whatever mines an artifact SHALL record as its `source` the place it fetched the artifact from. Igor
MUST NOT work out a `source` from a `url`, since a url whose shape it did not expect would give a
wrong source or none.

#### Scenario: A source beside a link on another host is kept as given

- **WHEN** `create` is given the source `github:acme/api` and the url `https://forum.example.com/t/9`
- **THEN** the provenance item's `source` is `github:acme/api`

#### Scenario: A missing source is not filled in from the url

- **WHEN** `create` is given the url `https://github.com/acme/widgets/pull/9` and no source
- **THEN** no entry is written, and the error names `source`

### Requirement: A GitHub link and its source name one repository

Where a provenance item's `url` is in a GitHub repository, its `source` SHALL name that repository.
Wherever it checks an entry, validation SHALL compare the `<owner>/<name>` written in the `url` with
the one written in the `source`, without regard to letter case, and SHALL reject an item whose
`source` names anything else. It SHALL make no network call for this, so an item that passes when it
is written passes whenever the store is read later.

#### Scenario: A mistyped source is rejected

- **WHEN** `create` is given the url `https://github.com/acme/private-api/pull/3` and the source
  `github:acme/web`
- **THEN** no entry is written, and the error names both `acme/private-api` and `acme/web`

#### Scenario: A source on another host beside a GitHub link is rejected

- **WHEN** a provenance item has the url `https://github.com/acme/api/pull/3` and the source
  `jira:ACME`
- **THEN** validation fails naming `source`

#### Scenario: Letter case does not matter

- **WHEN** a provenance item has the url `https://github.com/Acme/API/pull/3` and the source
  `github:acme/api`
- **THEN** validation passes

#### Scenario: A repository renamed after the item was written

- **WHEN** a provenance item's `url` and `source` both hold a repository's old name, and the
  repository has since been renamed
- **THEN** the entry still passes validation when `igor validate` or `igor propose` reads it and when
  a worker's lore is loaded, without asking GitHub

#### Scenario: An old name beside a new one is rejected

- **WHEN** a provenance item's `url` holds a repository's old name and its `source` the new one
- **THEN** validation fails, since the two names differ as written

### Requirement: Which links are in a GitHub repository

For *A GitHub link and its source name one repository*, a `url` counts as in a GitHub repository only
where its host is `github.com` or `www.github.com`, in any letter case, and its path has at least two
parts. The first two are the `<owner>/<name>`. A `url` with `http://` or no scheme counts the same.
Validation SHALL compare no other link with its `source`.

#### Scenario: A www.github.com link is compared

- **WHEN** a provenance item has the url `https://WWW.GitHub.com/acme/private-api/pull/3` and the
  source `github:acme/web`
- **THEN** validation fails, and the error names both `acme/private-api` and `acme/web`

#### Scenario: A link on another host is not compared

- **WHEN** a provenance item has the source `gitlab:acme/api` and the url
  `https://gitlab.com/acme/web/-/issues/2`, or the source `github:acme/api` and the url of a gist,
  `https://gist.github.com/alice/1a2b`
- **THEN** validation passes

#### Scenario: A link without https:// is compared

- **WHEN** a provenance item has the url `github.com/acme/private-api/pull/3`, or the same with
  `http://` in front, and the source `github:acme/web`
- **THEN** validation fails, and the error names both `acme/private-api` and `acme/web`

#### Scenario: A link to an owner's page is not compared

- **WHEN** a provenance item has the source `github:acme/api` and the url `https://github.com/acme`
- **THEN** validation passes

#### Scenario: A link to an organization's project page is rejected

- **WHEN** a provenance item has the source `github:acme/api` and the url
  `https://github.com/orgs/acme/projects/3`, whose first two parts are `orgs/acme`
- **THEN** validation fails, and the error names both `orgs/acme` and `acme/api`

### Requirement: A mismatch error says how to fix the item

Where validation rejects an item under *A GitHub link and its source name one repository*, the error
SHALL name the `<owner>/<name>` taken from the `url` and the item's `source`. It SHALL say to correct
the `source` if that is wrong, and otherwise to drop the `url` or link to the place the `source` names.

#### Scenario: The error says what to correct

- **WHEN** a provenance item has the url `https://github.com/acme/private-api/pull/3` and the source
  `github:acme/web`
- **THEN** the error names both, and says to correct the `source` if it is wrong, and otherwise to
  drop the `url` or link to the place the `source` names

### Requirement: `create` pairs each source with an author

`create` SHALL take `--source` values, and SHALL pair each with the `--author` in the same position,
as it pairs each `--url`. Where any `--source` is given, it SHALL refuse unless there is one for
each author, rather than attach a source to the wrong author.

#### Scenario: Sources are paired by position

- **WHEN** `create` is given two authors, two urls and two sources
- **THEN** the first provenance item carries the first author, url and source, and the second item
  the second of each

#### Scenario: A partial pairing is refused

- **WHEN** `create` is given two authors, two urls and one source
- **THEN** it refuses, naming the number of authors and the number of sources, and writes no entry

### Requirement: Validation rejects a provenance item with an unknown field

Validation SHALL reject a provenance item that carries a field other than `author`, `at`, `url` and
`source`, naming the field and the accepted ones.

#### Scenario: A mistyped field is named

- **WHEN** a provenance item carries `sorce: github:acme/private-api` and no `source`
- **THEN** validation fails, naming `sorce` and the accepted fields
