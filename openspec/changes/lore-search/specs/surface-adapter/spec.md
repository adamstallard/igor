## ADDED Requirements

### Requirement: An Igor records its identity for the answer service

At startup, after reading its bot account, an Igor SHALL write to the state branch, under its
role, its App's numeric id, its bot login and that account's numeric user id, and, where it acts on
Linear, its app user's id. The answer service, where a person answers agents' questions
(shared-skills #128), reads it to tell an Igor's handbacks from any other account's comments. The
Igor SHALL rewrite the record only where a value changed.

#### Scenario: An Igor's identity is recorded on the state branch

- **WHEN** an Igor in the role `reviewer`, acting as the App `igor-acme-reviewer` with App id
  12345, starts
- **THEN** the state branch holds, under `reviewer`, the App id 12345, the login
  `igor-acme-reviewer[bot]` and that account's numeric user id

#### Scenario: An unchanged identity is not rewritten

- **WHEN** an Igor starts and the state branch already records its identity unchanged
- **THEN** it writes nothing to that record
