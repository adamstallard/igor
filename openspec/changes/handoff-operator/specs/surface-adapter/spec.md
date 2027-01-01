## ADDED Requirements

### Requirement: An adapter says how a person is mentioned

A tracker adapter SHALL say which handles a person on its tracker can have, and how to write a mention
of that person. The loop SHALL hardcode neither, because trackers differ in both. On GitHub a handle
is a login in the form that *The form of a GitHub login* gives, and its mention is the login after an
`@`.

#### Scenario: A GitHub login

- **WHEN** the GitHub adapter is given the handle `olivia`
- **THEN** it accepts the handle, and writes the mention `@olivia`

#### Scenario: A tracker that writes mentions another way

- **WHEN** a role's tracker adapter writes a mention as a link to the person's profile
- **THEN** the role's handoffs mention people by that link, with no code for that tracker outside its adapter

### Requirement: The form of a GitHub login

The GitHub adapter SHALL accept as a handle only a login that starts with a letter or digit, holds only
letters, digits, hyphens and underscores, and has a letter or digit after each underscore, because
Markdown could turn any other underscore into emphasis that cuts the login short. The few old logins
that start with a hyphen are left out: it is not known whether GitHub links a mention of one.

#### Scenario: A login from a company-managed account

- **WHEN** the GitHub adapter is given the handle `olivia_acme`, in the form GitHub gives accounts
  that a company manages
- **THEN** it accepts the handle

#### Scenario: A handle that could mention someone else

- **WHEN** the GitHub adapter is given `bob-_x_`. Markdown would show its mention as `@bob-` and an
  italic `x`, which could notify the person whose login is `bob-`
- **THEN** it does not accept the handle

#### Scenario: A login that starts with a hyphen

- **WHEN** the GitHub adapter is given `-olivia`
- **THEN** it does not accept the handle

#### Scenario: A bot's login

- **WHEN** the GitHub adapter is given `acme-backend[bot]`
- **THEN** it does not accept it as a person's handle
