## ADDED Requirements

### Requirement: `igor conditions` acts as a role's App only when given the role

`igor conditions` reads the execution log and the capacity log from the state branch on GitHub.
Run with no role, it SHALL make each of those requests with the `gh` login of the person who
runs it, as the commands of *A command that takes no role is a person's* do. Run with a role,
it SHALL authenticate each request as that role's App installation, with the credentials `igor
run` uses for the role, as *On GitHub, every call an Igor makes acts as its App* requires of
`igor run`.

#### Scenario: Without a role the command uses the login of whoever runs it

- **WHEN** a person runs `igor conditions` with no argument
- **THEN** each request the command makes to GitHub to read either log uses that
  person's own `gh` login

#### Scenario: With a role the command acts as the role's App

- **WHEN** `igor conditions backend` is run on the host of `backend`'s Igor by the user its
  service runs as, who has no stored `gh` login, while `GH_TOKEN` is set in the command's
  environment
- **THEN** each request the command makes to GitHub to read either log authenticates as
  the App installation of the role `backend`, with the App credentials `igor run` uses for
  `backend` on that host
- **AND** no request uses `GH_TOKEN`
