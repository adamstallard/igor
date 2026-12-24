## ADDED Requirements

### Requirement: A role's `allow` may name a scribe's actions

The closed set of *A role's `allow` names only actions from a closed vocabulary* SHALL also hold
four actions for a scribe, the Igor that keeps a discussion's record. Filing an issue or a change
stays under the actions that already cover it.

- `record`: write a discussion's MADRs and its index, pull requests for MADRs included;
- `post`: post in the discussion;
- `pin`: pin a message in the discussion;
- `propose-lore`: propose a lore candidate for a person to review.

#### Scenario: A scribe's role lists its actions

- **WHEN** a role's `allow` lists `record`, `post`, `pin` and `propose-lore`
- **THEN** the role loads

#### Scenario: A role may keep a scribe from pinning

- **WHEN** a role's `allow` lists `record` and `post`, and not `pin`
- **THEN** the role loads, and its scribe pins nothing
