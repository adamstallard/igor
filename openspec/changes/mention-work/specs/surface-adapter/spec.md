## ADDED Requirements

### Requirement: A tracker adapter opens an issue

A tracker adapter SHALL open an issue with a given title and body and, on a surface with
repositories, in a given repository, and SHALL return the issue's link. The issue's title and body
SHALL notify nobody, as *A reply or issue a tracker adapter posts notifies nobody* says.

#### Scenario: The issue is opened where it was asked

- **WHEN** the Igor asks the adapter to open an issue in `acme/web`
- **THEN** the issue is opened in `acme/web` and its link is returned
