## ADDED Requirements

### Requirement: A tracker adapter opens an issue

A tracker adapter SHALL open an issue with a given title and body and, on a surface with
repositories, in a given repository. No `@` in the issue SHALL notify anybody: on GitHub the
adapter writes U+200B right after every `@`, inside code too, except one inside a URL, and one
right after a letter, digit, `.`, `-` or `_`, as in `git@github.com`. This holds for every issue it
opens, the chat path's included.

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

#### Scenario: An identifier keeps its at sign

- **WHEN** an issue body the adapter opens holds `git@github.com:acme/web.git` and
  `https://example.com/@alice`
- **THEN** the `@` in each is written unchanged, so each can be copied as it stands
