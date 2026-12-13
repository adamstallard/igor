## MODIFIED Requirements

### Requirement: A role's `allow` names only actions from a closed vocabulary

A role's `allow` SHALL list only actions from a closed set: `comment`, `review-comment`, `draft-pr`,
`pr`, `label`, `issue`. A role that lists any other word SHALL be refused at load, naming the valid
actions. An organization's base role file is advised, not required, to ship with `[draft-pr, comment]`.

#### Scenario: An action outside the vocabulary is refused

- **WHEN** a role's `allow` lists `unassign`
- **THEN** the role is refused at load, naming the valid actions

#### Scenario: Opening an issue is an action a role may list

- **WHEN** a role's `allow` lists `issue`
- **THEN** the role loads
