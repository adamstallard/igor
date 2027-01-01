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
Validation SHALL reject an item that has a `url` and no `source`, whether a miner or a person wrote
it. Igor cannot tell a miner's item from a person's, so a rule for mined items alone would let a
miner's omission pass.

#### Scenario: A url with no source rejected

- **WHEN** a provenance item carries a `url` and no `source`
- **THEN** validation fails naming `source`

#### Scenario: A link a person pasted needs a source too

- **WHEN** a person writes an entry by hand, and its provenance item has the `url` of a Jira issue
  and no `source`
- **THEN** validation fails naming `source`
- **AND** it passes once the item carries `source: jira:ACME`

#### Scenario: A citation with no link is accepted

- **WHEN** a provenance item carries `source: github:acme/api` and no `url`
- **THEN** validation passes

### Requirement: A source names a host and an identifier

A `source` SHALL have the form `<host>:<identifier>`, and validation SHALL reject any other form. The
host names a kind of place, such as `github` or `jira`, not a domain, and holds only lowercase
letters, digits and hyphens. The identifier has no spaces and does not begin with `//`. For `github` it is
`<owner>/<name>`. Validation SHALL accept a host Igor does not know.

#### Scenario: A source that is not host-qualified rejected

- **WHEN** a provenance item carries `source: acme/widgets`
- **THEN** validation fails naming `source`, because a GitLab project can have the same path as a
  GitHub repository

#### Scenario: A url is not a source

- **WHEN** a provenance item carries `source: https://github.com/acme/widgets`
- **THEN** validation fails naming `source`

#### Scenario: A GitHub source names a repository

- **WHEN** a provenance item carries `source: github:acme`
- **THEN** validation fails naming `source`

#### Scenario: A host Igor does not know is accepted

- **WHEN** a provenance item carries `source: jira:ACME`, and Igor has no code for Jira
- **THEN** validation passes

### Requirement: A source is recorded, never read back from a url

Whatever mines an artifact SHALL record as its `source` the place it fetched the artifact from.
Igor MUST NOT work out a `source` from a `url`, since a url whose shape it did not expect would give
a wrong source or none.

#### Scenario: A source is kept as given, whatever the url says

- **WHEN** `create` is given the source `github:acme/api` and a url in the repository `acme/web`
- **THEN** the provenance item's `source` is `github:acme/api`

#### Scenario: A missing source is not filled in from the url

- **WHEN** `create` is given the url `https://github.com/acme/widgets/pull/9` and no source
- **THEN** no entry is written, and the error names `source`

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

### Requirement: No visibility is stored on a provenance item

A provenance item MUST NOT carry a `visibility` field, and validation SHALL reject one that does,
because a place that was public when the item was written may be private when the entry is proposed.

#### Scenario: Stored visibility rejected

- **WHEN** a provenance item carries a `visibility` field
- **THEN** validation fails, as it does for a stored `support`
- **AND** the reason given is that the source's visibility can change after the item is written, and
  is checked when the entry is proposed
