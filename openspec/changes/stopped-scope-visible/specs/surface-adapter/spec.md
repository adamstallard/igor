## MODIFIED Requirements

### Requirement: A command that takes no role is a person's

Commands that take no role (`propose`, `reconcile`, `init`, `promote`, `budget`, `doctor`, `seat`,
`conditions`) are a person's, and SHALL keep the person's own `gh` login. The one exception is `igor
doctor`'s check of a role's GitHub App, which SHALL authenticate to GitHub with that App's own
private key, as #113's `check-a-lore-repository` requires.

#### Scenario: A person's command is unchanged

- **WHEN** a person runs `igor propose`
- **THEN** it acts as that person's own `gh` login

#### Scenario: Lending a seat acts as the holder

- **WHEN** a holder runs `igor seat add bob`
- **THEN** it acts as the holder's own `gh` login

#### Scenario: `igor doctor` checks an App with the App's own key

- **WHEN** a person runs `igor doctor` with `GITHUB_APP_IDENTITY` naming a role, and that role's
  App ID and private key in its environment variables
- **THEN** the check of that role's App authenticates with that key
- **AND** the checks that read repository settings use the person's own `gh` login

#### Scenario: Listing conditions acts as the person who runs it

- **WHEN** a person runs `igor conditions`
- **THEN** each request it makes to GitHub, to read the execution log or the capacity log, uses that
  person's own `gh` login
