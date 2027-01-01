## MODIFIED Requirements

### Requirement: A public destination refuses privately-sourced entries

Where the destination repository is public, proposing SHALL refuse candidates whose provenance cites
a source that is private, or one whose visibility Igor cannot establish. Where even one candidate
cites such a source, proposing SHALL open no pull request, and SHALL name every such source. The destination's visibility MAY be declared in configuration so the check does not
require a network call.

#### Scenario: Private provenance into a public store

- **WHEN** the destination is public and a candidate cites a private repository
- **THEN** proposing refuses and names the offending repository

#### Scenario: Private destination is unrestricted

- **WHEN** the destination is private
- **THEN** provenance from private repositories is accepted
- **AND** so is provenance from a source whose visibility Igor cannot establish

#### Scenario: Only public sources are proposed

- **WHEN** the destination is public, and every source a candidate cites is a GitHub repository that
  GitHub reports as public
- **THEN** the candidate is proposed

#### Scenario: An internal repository is not public

- **WHEN** the destination is public and a candidate cites a repository that GitHub reports as
  `internal`
- **THEN** proposing refuses and names that repository

#### Scenario: One refusal names every offending source

- **WHEN** the destination is public, one candidate cites the private `github:acme/api`, and another
  cites `gitlab:acme/web`
- **THEN** proposing refuses once, names both sources, and opens no pull request

## ADDED Requirements

### Requirement: The visibility check reads each item's source

The check that *A public destination refuses privately-sourced entries* requires SHALL learn where an
item came from only from its `source`, never from its `url`. The check SHALL NOT refuse a candidate
because of an item with no `source`. Validation has already rejected any such item that has a `url`,
so the item records only who wrote the entry.

#### Scenario: A source is checked whatever the link says

- **WHEN** the destination is public, and a candidate's provenance item has the private
  `github:acme/api` as its `source` and a `url` in a public repository, or no `url`
- **THEN** proposing refuses and names `github:acme/api`

#### Scenario: A hand-authored candidate into a public store

- **WHEN** the destination is public and a candidate's only provenance is an authorship item of
  `{author, at}`
- **THEN** the candidate is proposed

### Requirement: A refusal says why a source's visibility is unknown

For a source whose visibility Igor cannot establish, the refusal SHALL say which of two reasons
applies: Igor has no way to check that host, or Igor could not read that repository. The reasons are
kept apart because an operator fixes the first by declaring the source public, and the second
usually by fixing the credential. The refusal MUST NOT call a repository Igor could not read private.

#### Scenario: A source Igor cannot ask about

- **WHEN** the destination is public and a candidate cites `gitlab:acme/web` or `jira:ACME`, which
  configuration does not declare public
- **THEN** proposing refuses, names the source, and says that Igor cannot check that host

#### Scenario: A source that could not be read

- **WHEN** the destination is public and a candidate cites a GitHub repository the credential
  cannot reach
- **THEN** proposing refuses, names the repository, and says it could not be read
- **AND** it does not say that the repository is private

### Requirement: Configuration may declare a source public

Configuration MAY declare any source public by listing it in `publicSources`, in the same
`<host>:<identifier>` form a provenance item's `source` has. The visibility check SHALL count a listed source as public and make no network
call for it. A listed source SHALL match only a `source` equal to it.

#### Scenario: A source declared in configuration

- **WHEN** the destination is public, and a candidate's only source is `jira:ACME`, which
  `publicSources` lists
- **THEN** the candidate is proposed without a network call for that source

#### Scenario: Declaring one source declares no other

- **WHEN** the destination is public, `publicSources` lists `jira:ACME`, and a candidate cites
  `jira:PAYROLL`
- **THEN** proposing refuses and names `jira:PAYROLL`
