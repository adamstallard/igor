## ADDED Requirements

### Requirement: A tracker adapter reads whether a party may write to a repository

A tracker adapter for a surface with repositories SHALL report whether a party has write access to
a repository, from the surface's own permission record: on GitHub, `user.permissions.push` from the
collaborator permission endpoint, never the `permission` string. A read that fails SHALL report
that it could not read, which is a result distinct from no write access and grants no authority; a
read the surface answers by saying the party's account does not exist SHALL report no write access.

#### Scenario: An admin has write access

- **WHEN** the endpoint reports `permission: admin` and `user.permissions.push: true` for an admin
- **THEN** the adapter reports write access, though the `permission` string is not `write`

#### Scenario: An account that may not push has no write access

- **WHEN** the endpoint reports `user.permissions.push: false` for an account that exists
- **THEN** the adapter reports no write access, whatever the `permission` string says

#### Scenario: An account that does not exist has no write access

- **WHEN** the permission endpoint answers that the party's account does not exist, as for a
  login that names no account
- **THEN** the adapter reports no write access, not a failed read

#### Scenario: A failed read is reported as a failed read

- **WHEN** the permission endpoint returns any other error than that the account does not exist
- **THEN** the adapter reports that it could not read, not that the party lacks write access
