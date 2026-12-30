## ADDED Requirements

### Requirement: A tracker adapter reads a mention by its id

A tracker adapter for a surface with repositories SHALL read one mention by its id, returning its
author, whether that author is a bot account, and the mention's text, or that the read failed. A
mention in an item's body, which has no id of its own, SHALL be read at its item's address.

#### Scenario: A mention read by its id gives its author and text

- **WHEN** the adapter reads a comment mentioning the Igor by the comment's id
- **THEN** it returns the comment's author, whether that author is a bot account, and the comment's
  text

### Requirement: A read of a mention follows only a renamed repository's redirect

On GitHub, a tracker adapter's read of a mention SHALL follow a redirect, and SHALL keep what it
reads only where the item it reaches is in the repository the mention was in, by GitHub's
repository id, which a rename keeps. A read that reaches another repository, as a transferred
issue's old address does, SHALL count as failed.

#### Scenario: A mention in a renamed repository is still read

- **WHEN** the adapter reads a mention whose repository was renamed since the mention was posted
- **THEN** the read of the old address answers with a redirect, which the adapter follows to an
  item in the same repository, by id, and it returns the mention's author and text

#### Scenario: A mention in a transferred issue's body fails its read

- **WHEN** the adapter reads a mention in the body of an issue since transferred to another
  repository
- **THEN** the read of the issue's old address answers with a redirect, and the adapter returns
  that the read failed

### Requirement: A tracker adapter finds the comments that mention the Igor

A tracker adapter for a surface with repositories SHALL return the items in given repositories on
which the Igor's account is mentioned, in a comment, a line comment, a review or the item's body,
each mention its own candidate. A mention's requester, the record its candidate carries of what asked,
SHALL be the id and link of the comment, review or body that holds it, the mention's author, that author's numeric id, whether that author is a bot account, and the
mention's text.

#### Scenario: A mention arrives with its requester

- **WHEN** a person comments `@acme-backend can you look at this?` on an issue
- **THEN** the adapter returns the issue, with that comment's id, link, author, author's numeric
  id, whether that author is a bot account, and text as its requester
- **AND** the author's numeric id is what *An Igor knows its own bot account* compares with the
  Igor's own, so the Igor tells a mention its own bot wrote from anyone else's

#### Scenario: A mention in a pull request's line comment arrives

- **WHEN** a person mentions the Igor in a comment on a line of a pull request's diff
- **THEN** the adapter returns the pull request, with that line comment as the mention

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


### Requirement: A mention's `updatedAt` is when its text last changed

A mention's candidate SHALL carry as its `updatedAt` the time its text last changed, not its
item's: for a comment or a line comment, its `updated_at`; for a review, the later of its submission
and GraphQL's `lastEditedAt`; for an item's body, `lastEditedAt`, or, if never edited, the item's creation.

#### Scenario: A mention's candidate carries its own time

- **WHEN** a comment mentioning the Igor last changed at 10:00, and its item last changed at 10:05
- **THEN** the mention's candidate has 10:00 as its `updatedAt`

#### Scenario: A review's mention carries its last edit time

- **WHEN** a review mentioning the Igor was submitted at 10:00 and its body edited at 10:20
- **THEN** the mention's candidate has 10:20, the review's `lastEditedAt`, as its `updatedAt`

#### Scenario: A review edited before it was submitted carries its submission time

- **WHEN** a review mentioning the Igor was last edited as a draft at 09:50 and submitted at 10:00
- **THEN** the mention's candidate has 10:00 as its `updatedAt`

#### Scenario: A line comment drafted before its review carries the submission time

- **WHEN** a line comment mentioning the Igor was drafted at 10:14, its review was submitted at
  10:24, and GitHub then set the comment's `updated_at` to 10:24
- **THEN** the mention's candidate has 10:24 as its `updatedAt`

#### Scenario: A mention in a body never edited carries its item's creation time

- **WHEN** an issue whose body mentions the Igor was opened at 10:00, its body was never edited, and
  a comment at 10:30 moved the issue's `updated_at`
- **THEN** the mention's candidate has 10:00 as its `updatedAt`

### Requirement: A mention is found by reading the repositories, not by search

A tracker adapter for a surface with repositories SHALL find a mention by listing the items, in the
repositories its caller gives, last updated after the time its caller gives, and reading
their changed comments, reviews and bodies, matching each as *What counts as a mention of the
Igor* says. It SHALL NOT use the surface's search, which finds
no mention of an App's bot account.

#### Scenario: A mention of an App's account is found

- **WHEN** the Igor's account is `acme-backend[bot]` and a person comments `@acme-backend fix this`
- **THEN** the adapter returns the item, with that comment as its requester

#### Scenario: A mention added by editing a review is found

- **WHEN** a person edits the body of a review submitted earlier, adding `@acme-backend` to it
- **THEN** the adapter returns the pull request, with that review as its requester, since the edit
  moved the pull request's `updated_at` to the edit's time

### Requirement: What counts as a mention of the Igor

A text SHALL mention the Igor where it holds `@` and the Igor's account name, in any letter case,
less any `[bot]` suffix. No letter, digit or `_` may come just before the `@`, which would make the
`@` part of a word. No letter, digit or hyphen may come just after the name, which would make a
longer account name. An `@` inside a URL, a quoted line (one starting `>`), or inline or fenced code
SHALL NOT count.

#### Scenario: A mention in other letter case is found

- **WHEN** the Igor's account is `acme-backend[bot]` and a person comments `@Acme-Backend fix this`
- **THEN** the adapter returns the item, with that comment as its requester

#### Scenario: An address with the name after an `@` is not a mention

- **WHEN** a comment contains `ops@acme-backend` and the Igor's account is `acme-backend[bot]`
- **THEN** the adapter does not return the item for that comment, since a letter comes just
  before the `@`

#### Scenario: A quoted or code mention is not a mention

- **WHEN** a person comments a line opening `> @acme-backend fix this`, writes `` `@acme-backend` ``
  while explaining how to ask the Igor for something, or posts the link
  `https://example.com/@acme-backend`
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

### Requirement: A reply or issue a tracker adapter posts notifies nobody

No `@` in a reply to a mention that a tracker adapter posts, or in the title or body of an issue it
opens, SHALL notify anybody. On GitHub the adapter SHALL first decode outside code each HTML entity
GitHub reads as `@`, such as `&#64;`, then write U+200B after every `@`, a package scope in prose
included, except those that *At signs left as written* names.

#### Scenario: A copied mention notifies nobody

- **WHEN** a reply or an issue body the adapter posts quotes `@alice`
- **THEN** it shows the name, and Alice is not notified

#### Scenario: A mention in an issue's title notifies nobody

- **WHEN** an issue the adapter opens has `@alice` in its title
- **THEN** no notification reaches `alice`

#### Scenario: A team mention notifies nobody

- **WHEN** a reply the adapter posts holds `@acme/everyone`
- **THEN** it shows the name, and nobody is notified

#### Scenario: An at sign written as an entity notifies nobody

- **WHEN** a reply or an issue body the adapter posts holds `&#64;alice`
- **THEN** nobody is notified

#### Scenario: A code fence never closed lets no mention through

- **WHEN** a reply the adapter posts opens a code fence, writes `@alice`, and never closes the fence
- **THEN** nobody is notified, whichever way the fence is read

#### Scenario: A stray backtick does not let a mention notify

- **WHEN** text the adapter posts holds a single backtick, then later `@alice`, and no backtick
  closes a code span
- **THEN** nobody is notified, since under GFM a backtick string that no matching string closes
  is literal backticks and opens no code

#### Scenario: A blank line does not let a mention notify

- **WHEN** text the adapter posts holds a backtick, a blank line, `@alice` and another backtick
- **THEN** nobody is notified, since a code span does not cross a blank line

#### Scenario: A package scope in prose gets a zero-width space

- **WHEN** text the adapter posts names `@types/node` outside code
- **THEN** U+200B follows its `@`, since the adapter cannot tell it from a team mention such as
  `@acme/web-team`

#### Scenario: An at sign after a hyphen or full stop gets a zero-width space

- **WHEN** text the adapter posts holds `cc.@alice` and `x-@alice`
- **THEN** U+200B follows each `@`, and Alice is not notified

#### Scenario: A mention in underscore italics notifies nobody

- **WHEN** text the adapter posts holds `_@alice_`
- **THEN** U+200B follows the `@`, since GitHub reads the underscores as italics and would mention
  `alice`

#### Scenario: A mention right after an email address notifies nobody

- **WHEN** text the adapter posts holds `foo@bar.com@alice`
- **THEN** U+200B follows the second `@` and not the first, since GitHub links `foo@bar.com` and
  would mention `alice` after it

#### Scenario: An identifier keeps its at sign

- **WHEN** text the adapter posts holds `git@github.com:acme/web.git`
- **THEN** the `@` is written unchanged, so the address can be copied as it stands

### Requirement: At signs left as written

In a reply or issue it posts on GitHub, a tracker adapter SHALL leave as written an `@` in code, one
in a URL, and one right after a letter or digit with no other `@` between it and the space
before it, as in `git@github.com`. Where it is unsure whether an `@` is in code or a URL, it SHALL
write U+200B after it.

#### Scenario: Code keeps its at sign

- **WHEN** text the adapter posts holds `npm install @types/node` in a fenced block
- **THEN** the `@` is written unchanged, so the command can be copied as it stands

#### Scenario: A URL keeps its at sign

- **WHEN** text the adapter posts holds `https://example.com/@alice` in a sentence
- **THEN** the `@` is written unchanged, so the link still leads there, and nobody is notified
