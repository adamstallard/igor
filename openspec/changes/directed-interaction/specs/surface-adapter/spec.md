## ADDED Requirements

### Requirement: A tracker adapter finds the comments that mention the Igor

A tracker adapter SHALL return the items in given repositories on which the Igor's own account
is mentioned, in a comment, a pull request review or the item's body, with the id, link, author,
author's numeric id and text of each one that mentions it. A candidate that arrives from a mention SHALL
carry those as its requester, beside the normalized shape.

#### Scenario: A mention arrives with its requester

- **WHEN** a person comments `@acme-backend can you look at this?` on an issue
- **THEN** the adapter returns the issue, with that comment's id, link, author, author's numeric
  id and text as its requester

#### Scenario: A mention in a pull request review

- **WHEN** a person submits a review whose body mentions `@acme-backend`
- **THEN** the adapter returns the pull request, with that review as its requester

#### Scenario: A mention in an issue's body

- **WHEN** a person opens an issue whose body mentions `@acme-backend`
- **THEN** the adapter returns the issue, with the issue's id and link, its author and the
  author's numeric id, and its body's text as its requester

### Requirement: A mention is found by reading the repositories, not by search

A tracker adapter SHALL find a mention by reading the comments, reviews and item bodies changed on the given
repositories since `directed-interaction`'s mentions source last read them, matching, without regard to
case, `@` and the Igor's account name, less any `[bot]` suffix, with no letter, digit or hyphen just before
the `@` or just after the name, and not in a quoted line or in code. It SHALL NOT rely on the surface's search, which finds no
mention of an App's account.

#### Scenario: A mention of an App's account is found

- **WHEN** the Igor's account is `acme-backend[bot]` and a person comments `@acme-backend fix this`
- **THEN** the adapter returns the item, with that comment as its requester

#### Scenario: A mention in other letter case is found

- **WHEN** the Igor's account is `acme-backend[bot]` and a person comments `@Acme-Backend fix this`
- **THEN** the adapter returns the item, with that comment as its requester

#### Scenario: A quoted or code mention is not a mention

- **WHEN** a person comments a line opening `> @acme-backend fix this`, or writes
  `` `@acme-backend` `` while explaining how to ask it
- **THEN** the adapter does not return the item for that comment

#### Scenario: A longer name is not a mention

- **WHEN** a person comments `@acme-backend-2 fix this` and the Igor's account is
  `acme-backend[bot]`
- **THEN** the adapter does not return the item for that comment

### Requirement: A tracker adapter reads whether a party may write to a repository

A tracker adapter SHALL report whether a party has write access to a repository, from the
surface's own permission record: on GitHub, `user.permissions.push` from the collaborator
permission endpoint, never the `permission` string. A read that fails SHALL report no write
access.

#### Scenario: A maintainer has write access

- **WHEN** the endpoint reports `permission: write` and `permissions.push: true` for a maintainer
- **THEN** the adapter reports write access

#### Scenario: A failed read reports no write access

- **WHEN** the permission endpoint returns an error
- **THEN** the adapter reports no write access

### Requirement: A tracker adapter opens an issue and finds one that links a comment

A tracker adapter SHALL open an issue in a given repository with a given title and body, and
SHALL find an existing issue whose body links a given comment.

#### Scenario: The issue is opened where it was asked

- **WHEN** the Igor asks the adapter to open an issue in `acme/web`
- **THEN** the issue is opened in `acme/web` and its link is returned

#### Scenario: An issue linking the comment is found

- **WHEN** an issue's body links a comment and the adapter is asked for issues linking it
- **THEN** that issue is returned
