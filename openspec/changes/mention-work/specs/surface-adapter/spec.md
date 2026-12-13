## ADDED Requirements

### Requirement: A tracker adapter opens an issue

A tracker adapter SHALL open an issue with a given title and body and, on a surface with
repositories, in a given repository.

#### Scenario: The issue is opened where it was asked

- **WHEN** the Igor asks the adapter to open an issue in `acme/web`
- **THEN** the issue is opened in `acme/web` and its link is returned

