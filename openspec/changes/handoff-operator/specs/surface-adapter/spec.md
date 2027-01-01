## ADDED Requirements

### Requirement: An adapter says how a person is mentioned

A tracker adapter SHALL say which handles a person on its tracker can have, and how to write a mention
of that person. The loop SHALL hardcode neither, because trackers differ in both. On GitHub a handle
is a login, which starts with a letter or digit and holds only letters, digits, hyphens and
underscores, and its mention is the login after an `@`.

#### Scenario: A GitHub login

- **WHEN** the GitHub adapter is given the handle `olivia`
- **THEN** it accepts the handle, and writes the mention `@olivia`

#### Scenario: A login from a company-managed account

- **WHEN** the GitHub adapter is given the handle `olivia_acme`, in the form GitHub gives accounts
  that a company manages
- **THEN** it accepts the handle

#### Scenario: A bot's login

- **WHEN** the GitHub adapter is given `acme-backend[bot]`
- **THEN** it does not accept it as a person's handle

#### Scenario: A tracker that writes mentions another way

- **WHEN** a role's tracker adapter writes a mention as a link to the person's profile
- **THEN** the role's handoffs mention people by that link, with no code for that tracker outside its adapter
