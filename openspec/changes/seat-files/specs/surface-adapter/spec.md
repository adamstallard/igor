## MODIFIED Requirements

### Requirement: A command that takes no role is a person's

Commands that take no role (`propose`, `reconcile`, `init`, `promote`, `budget`, `doctor`, `seat`)
are a person's, and SHALL keep the person's own `gh` login.

#### Scenario: A person's command is unchanged

- **WHEN** a person runs `igor propose`
- **THEN** it acts as that person's own `gh` login

#### Scenario: Lending a seat acts as the holder

- **WHEN** a holder runs `igor seat add bob`
- **THEN** it acts as the holder's own `gh` login
