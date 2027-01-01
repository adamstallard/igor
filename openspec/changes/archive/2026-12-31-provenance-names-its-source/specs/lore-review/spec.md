## MODIFIED Requirements

### Requirement: A public destination refuses privately-sourced entries

Where the destination repository is public, proposing SHALL refuse candidates whose provenance cites
a source not known to be public. A GitHub repository is known to be public only where GitHub reports
it so, and any other source only where configuration declares it. The destination's visibility MAY be
declared in configuration so the check does not require a network call.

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

## ADDED Requirements

### Requirement: One refused candidate stops the whole proposal

Where *A public destination refuses privately-sourced entries* refuses even one candidate, proposing
SHALL open no pull request for any candidate, and SHALL name every source not known to be public.

#### Scenario: One refusal names every offending source

- **WHEN** the destination is public, one candidate cites the private `github:acme/api`, and another
  cites `gitlab:acme/web`
- **THEN** proposing refuses once, names both sources, and opens no pull request

#### Scenario: One offending candidate stops the others

- **WHEN** the destination is public, one candidate cites only the public `github:acme/web`, and
  another cites the private `github:acme/api`
- **THEN** proposing opens no pull request for either, and names only `github:acme/api`

### Requirement: The visibility check reads each item's source

The check that *A public destination refuses privately-sourced entries* requires SHALL learn where an
item came from only from its `source`, never from its `url`. The check SHALL NOT refuse a candidate
because of an item with no `source`. Validation has already rejected any such item that has a `url`,
so the check treats the rest as citing nothing.

#### Scenario: A source is checked whatever the link says

- **WHEN** the destination is public, and a candidate's provenance item has the private
  `github:acme/api` as its `source`, whether its `url` is a public page on another host or it has no
  `url`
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

Configuration MAY declare any source but a `github:` one public, by listing it in `publicSources` in
the same `<host>:<identifier>` form a provenance item's `source` has. Loading the configuration SHALL
refuse a listed `github:` source. The visibility check SHALL count a listed source as public and make
no network call for it. A listed source SHALL match only a `source` equal to it.

#### Scenario: A source declared in configuration

- **WHEN** the destination is public, and a candidate's only source is `jira:ACME`, which
  `publicSources` lists
- **THEN** the candidate is proposed without a network call for that source

#### Scenario: A GitHub repository cannot be declared public

- **WHEN** `publicSources` lists `github:acme/web`
- **THEN** loading the configuration fails, and the error names `publicSources` and `github:acme/web`

#### Scenario: Declaring one source declares no other

- **WHEN** the destination is public, `publicSources` lists `jira:ACME`, and a candidate cites
  `jira:PAYROLL`
- **THEN** proposing refuses and names `jira:PAYROLL`

### Requirement: A malformed `publicSources` value is refused

Loading the configuration SHALL refuse a `publicSources` value that `lore-store`'s *A source names a
host and an identifier* would reject as a `source`, because such a value could never match one.

#### Scenario: A declared value with no host

- **WHEN** `publicSources` lists `ACME`
- **THEN** loading the configuration fails, and the error names `publicSources` and `ACME`

### Requirement: A proposal shows a citation that has no link by its source

Where a candidate's provenance item has a `source` and no `url`, the pull request body SHALL show the
`source`, as literal text, in place of a link. Without it, the body would say that the item was
written by its author, as it does for an item that cites nothing.

#### Scenario: A citation with no link in the pull request body

- **WHEN** a candidate's provenance item by `alice` has the source `github:acme/api` and no `url`
- **THEN** the pull request body lists `github:acme/api` for that item, and does not say the item was
  written by `alice`

#### Scenario: A source that looks like a mention notifies no one

- **WHEN** a candidate's provenance item has the source `npm:@acme/web` and no `url`
- **THEN** the pull request body shows `npm:@acme/web` in a code span, so GitHub mentions no one

#### Scenario: A backtick in a source does not end the code span

- **WHEN** a candidate's provenance item has a source whose identifier holds a backtick followed by
  `@acme`, and no `url`
- **THEN** the pull request body shows the whole `source` in a code span, so GitHub mentions no one
