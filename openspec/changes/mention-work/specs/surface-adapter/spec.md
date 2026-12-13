## ADDED Requirements

### Requirement: A tracker adapter opens an issue

A tracker adapter SHALL open an issue with a given title and body and, on a surface with
repositories, in a given repository. No `@` in the issue SHALL notify anybody: on GitHub the
adapter writes U+200B right after every `@` outside code, a package scope such as `@types/node`
included, except one inside a URL or right after a letter, digit, `.`, `-` or `_`, as in
`git@github.com`. Inside code it leaves `@` as written. This holds for every issue it opens, an
issue filed from chat included.

#### Scenario: The issue is opened where it was asked

- **WHEN** the Igor asks the adapter to open an issue in `acme/web`
- **THEN** the issue is opened in `acme/web` and its link is returned

#### Scenario: A copied mention notifies nobody

- **WHEN** the body of an issue the adapter opens quotes `@alice`
- **THEN** the opened issue shows the name, and Alice is not notified

#### Scenario: A stray backtick does not let a mention notify

- **WHEN** an issue body the adapter opens holds a single backtick, then later `@alice`, so that a
  code span wrapping the text would end early
- **THEN** the opened issue still notifies nobody

#### Scenario: A blank line does not let a mention notify

- **WHEN** an issue body the adapter opens holds a blank line, then `@alice`, so that a code span
  wrapping the text would end early
- **THEN** the opened issue still notifies nobody

#### Scenario: Code keeps its at sign

- **WHEN** an issue body the adapter opens holds `npm install @types/node` in a fenced block
- **THEN** the `@` is written unchanged, so the command can be copied as it stands

#### Scenario: A package scope in prose gets a zero-width space

- **WHEN** an issue body the adapter opens names `@types/node` outside code
- **THEN** U+200B follows its `@`, since the adapter cannot tell it from a team mention such as
  `@acme/web-team`

#### Scenario: An identifier keeps its at sign

- **WHEN** an issue body the adapter opens holds `git@github.com:acme/web.git` and
  `https://example.com/@alice`
- **THEN** the `@` in each is written unchanged, so each can be copied as it stands
