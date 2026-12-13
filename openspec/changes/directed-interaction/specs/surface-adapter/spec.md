## ADDED Requirements

### Requirement: A tracker adapter finds the comments that mention the Igor

A tracker adapter for a surface with repositories SHALL return the items in given repositories on
which the Igor's own account is mentioned, in a comment, a review or the item's body, with the id,
link, author, author's numeric id and text of each mention. Each mention SHALL arrive as a
candidate of its own, several on one item included, with that record as its requester beside its
normalized fields, and the time the comment, review or body holding it last changed as its
`updatedAt`.

#### Scenario: A mention arrives with its requester

- **WHEN** a person comments `@acme-backend can you look at this?` on an issue
- **THEN** the adapter returns the issue, with that comment's id, link, author, author's numeric
  id and text as its requester

#### Scenario: A mention's candidate carries its own time

- **WHEN** a comment mentioning the Igor last changed at 10:00, and its item last changed at 10:05
- **THEN** the mention's candidate has 10:00 as its `updatedAt`

#### Scenario: Two mentions on one item in one read

- **WHEN** two people mention the Igor on one issue between two reads
- **THEN** the adapter returns two candidates for the issue, each carrying its own mention as
  requester

#### Scenario: A mention in a pull request review

- **WHEN** a person submits a review whose body mentions `@acme-backend`
- **THEN** the adapter returns the pull request, with that review as its requester

#### Scenario: A mention in an issue's body

- **WHEN** a person opens an issue whose body mentions `@acme-backend`
- **THEN** the adapter returns the issue, with the issue's id and link, its author and the
  author's numeric id, and its body's text as its requester

### Requirement: A mention is found by reading the repositories, not by search

A tracker adapter for a surface with repositories SHALL find a mention by reading the comments,
reviews and item bodies changed on the given repositories since a time its caller gives. It SHALL
match `@` and the Igor's account name, in any letter case, less any `[bot]` suffix, with no letter,
digit or hyphen just before the `@` or just after the name, and not in a quoted line or in code. It
SHALL NOT rely on the surface's search, which found no mention of an App's bot account where
measured.

#### Scenario: A mention of an App's account is found

- **WHEN** the Igor's account is `acme-backend[bot]` and a person comments `@acme-backend fix this`
- **THEN** the adapter returns the item, with that comment as its requester

#### Scenario: A mention in other letter case is found

- **WHEN** the Igor's account is `acme-backend[bot]` and a person comments `@Acme-Backend fix this`
- **THEN** the adapter returns the item, with that comment as its requester

#### Scenario: An address with the name after an `@` is not a mention

- **WHEN** a comment contains `ops@acme-backend` and the Igor's account is `acme-backend[bot]`
- **THEN** the adapter does not return the item for that comment, since a letter comes just
  before the `@`

#### Scenario: A quoted or code mention is not a mention

- **WHEN** a person comments a line opening `> @acme-backend fix this`, or writes
  `` `@acme-backend` `` while explaining how to ask it
- **THEN** the adapter does not return the item for that comment

#### Scenario: A longer name is not a mention

- **WHEN** a person comments `@acme-backend-2 fix this` and the Igor's account is
  `acme-backend[bot]`
- **THEN** the adapter does not return the item for that comment

### Requirement: A tracker adapter reads whether a party may write to a repository

A tracker adapter for a surface with repositories SHALL report whether a party has write access to
a repository, from the surface's own permission record: on GitHub, `user.permissions.push` from the
collaborator permission endpoint, never the `permission` string. A read that fails SHALL report
that it could not read, a result distinct from no write access, and one that grants no authority; a
read the surface answers by saying the party's account does not exist SHALL report no write access.

#### Scenario: An admin has write access

- **WHEN** the endpoint reports `permission: admin` and `user.permissions.push: true` for an admin
- **THEN** the adapter reports write access, though the `permission` string is not `write`

#### Scenario: An account that does not exist has no write access

- **WHEN** the permission endpoint answers that the party's account does not exist, as for a
  login that names no account, however the
  surface came to answer so
- **THEN** the adapter reports no write access, not a failed read

#### Scenario: A failed read is reported as a failed read

- **WHEN** the permission endpoint returns an error
- **THEN** the adapter reports that it could not read, not that the party lacks write access

### Requirement: A tracker adapter opens an issue and finds one that links a comment

A tracker adapter SHALL open an issue with a given title and body and, on a surface with
repositories, in a given repository, and SHALL find an existing issue whose body links a given
comment.

#### Scenario: The issue is opened where it was asked

- **WHEN** the Igor asks the adapter to open an issue in `acme/web`
- **THEN** the issue is opened in `acme/web` and its link is returned

#### Scenario: An issue linking the comment is found

- **WHEN** an issue's body links a comment and the adapter is asked for issues linking it
- **THEN** that issue is returned
