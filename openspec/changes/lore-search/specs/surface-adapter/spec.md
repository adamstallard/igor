## ADDED Requirements

### Requirement: An Igor's identity is published in a file on the lore repository

Each Igor's identity SHALL be the file `igors/<role>.yaml` on the lore repository's default
branch, added or changed only through a reviewed pull request at setup; igor does not check how
it got there. It SHALL hold exactly these keys, as plain YAML: `role`; `app_id`, the App's
numeric id; `bot_login`, the bot account's login with `[bot]`; `bot_user_id`, that account's
numeric user id; and, only where the Igor acts on Linear, `linear_app_user_id`, a string.

#### Scenario: A role's identity file holds its App and bot account

- **WHEN** the role `reviewer` acts as the App `igor-acme-reviewer`, App id 12345, whose bot
  account's user id is 98765
- **THEN** the lore repository's default branch holds `igors/reviewer.yaml` with `role: reviewer`,
  `app_id: 12345`, `bot_login: igor-acme-reviewer[bot]` and `bot_user_id: 98765`, and no other key

#### Scenario: A Linear identity is listed only where the Igor acts on Linear

- **WHEN** the role `reviewer` acts on GitHub only
- **THEN** `igors/reviewer.yaml` holds no `linear_app_user_id`

### Requirement: igor identity prints the file a role's setup adds

`igor identity <role>` SHALL print the contents `igors/<role>.yaml` must hold for that role, read
from the App's credentials in its environment and, where the Igor acts on Linear, its Linear app
user, and SHALL write nothing to any repository. The identity file is no role file, role base or
configuration key: igor takes nothing from it but the check at startup.

#### Scenario: Setup gets the file's contents from igor

- **WHEN** an operator runs `igor identity reviewer`, a role that acts on GitHub only, with the
  role's App credentials in its environment
- **THEN** it prints the four keys for `igors/reviewer.yaml` and changes no repository

### Requirement: An Igor refuses to start without its own identity entry

At startup, before discovery, `igor run` and `igor serve` SHALL read `igors/<role>.yaml` from the
lore repository's default branch and refuse to start where the file is absent or unreadable, or
any key differs from its own identity or is missing or extra, naming the file and each key at
fault, because the inquisitor skill's answer service (shared-skills #128) reads that file to recognise the Igor's handbacks.

#### Scenario: A missing identity file stops the Igor

- **WHEN** `igor serve reviewer` starts and the lore repository's default branch holds no
  `igors/reviewer.yaml`
- **THEN** it refuses to start, naming the file and saying to add it by pull request with what
  `igor identity reviewer` prints

#### Scenario: A wrong App id stops the Igor

- **WHEN** `igors/reviewer.yaml` holds `app_id: 11111` and the Igor's App id is 12345
- **THEN** the Igor refuses to start, naming the file and the key `app_id`
