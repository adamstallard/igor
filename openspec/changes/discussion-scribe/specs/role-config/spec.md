## ADDED Requirements

### Requirement: A role's `allow` may name a scribe's actions

The closed set of *A role's `allow` names only actions from a closed vocabulary* SHALL also hold
four actions for a scribe, the Igor that keeps a discussion's record:

- `record`: write a discussion's MADRs and its index, pull requests for MADRs included;
- `post`: post in the discussion;
- `pin`: pin a message in the discussion;
- `propose-lore`: propose a lore candidate from an accepted MADR. Other requirements let the same
  action propose candidates from other sources, such as a correction.

#### Scenario: A scribe's role lists its actions

- **WHEN** a role's `allow` lists `record`, `post`, `pin` and `propose-lore`
- **THEN** the role loads
