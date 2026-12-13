## ADDED Requirements

### Requirement: A tracker adapter opens an issue

A tracker adapter SHALL open an issue with a given title and body and, on a surface with
repositories, in a given repository. No `@` in the issue's title or body SHALL notify anybody: on
GitHub the adapter writes U+200B right after every `@`, including inside code, since an opened
issue quotes text rather than carrying code to copy. This holds for every issue the adapter opens,
those the chat path files included.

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
