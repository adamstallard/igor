## ADDED Requirements

### Requirement: A role sets how many workers its process runs

A role file MAY set `workers`, a whole number of at least 1: the most items the role's process
works at once, wherever its workers run. It SHALL default to 1 and merge as an override setting,
as the poll interval does: the most specific level wins. Any other value SHALL be refused, naming
it. `igor role explain` SHALL report the effective value and the level it came from.

#### Scenario: Workers unset

- **WHEN** neither a role nor any base it extends sets `workers`
- **THEN** its effective `workers` is 1, reported by `igor role explain` as the default

#### Scenario: A role overrides its base

- **WHEN** the org base sets `workers: 2` and a role sets `workers: 4`
- **THEN** the role's effective `workers` is 4

#### Scenario: Zero workers refused

- **WHEN** a role sets `workers: 0`, or `workers: two`
- **THEN** the role is refused, naming the value

### Requirement: A role whose worker user names would be too long is refused

Where `workers` is 2 or more, so that `igor serve` runs workers on its host as several worker
users (`role-process`), `igor serve` SHALL refuse to start for a role where
`igor-worker-<role>-<workers>` would pass Linux's 32-character limit on a user name, naming the
role and the limit. With one worker there is no such user name, and this check does not apply.

#### Scenario: A long role name with two workers is refused

- **WHEN** a role named `documentation-writer` sets `workers: 2`, so its second worker user would
  be `igor-worker-documentation-writer-2`, 34 characters
- **THEN** the role is refused with a message naming `documentation-writer` and the 32-character
  limit, and `igor serve` does not start for it
- **AND** `igor run documentation-writer` still runs, since it uses no slot's worker user

#### Scenario: A short role name passes

- **WHEN** a role named `backend` sets `workers: 9`
- **THEN** `igor serve backend` starts, since its longest worker user name,
  `igor-worker-backend-9`, is 21 characters

## MODIFIED Requirements

### Requirement: An Igor holds exactly one role

An Igor SHALL hold exactly one role, and its identity on every surface SHALL be that role: a
GitHub App on GitHub, and an app user on Linear. A person reading a
claim sees which role took the item, and hands work to a role by naming it. Igors of different
roles MAY draw on the same seat, since a seat is capacity and not an identity.

One process serves a role at a time, and runs the role's workers (`role-process`).

#### Scenario: Two roles are two Igors

- **WHEN** an organization wants backend and frontend work done
- **THEN** it runs a `backend` Igor and a `frontend` Igor, each with its own identity
- **AND** both may reference the same seat

#### Scenario: A claim names the role

- **WHEN** an Igor claims an item
- **THEN** the identity in the holder field, or the `igor:<role>` label, names that Igor's role

#### Scenario: More processes of one role are one Igor

- **WHEN** two processes are started for the `backend` role under the `backend` identity
- **THEN** they are one Igor, and whichever of them serves claims under that identity
- **AND** only one of them serves the role (`role-process`)
