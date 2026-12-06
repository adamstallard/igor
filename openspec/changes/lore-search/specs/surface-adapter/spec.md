## MODIFIED Requirements

### Requirement: A command that takes no role is a person's

Commands that take no role (`propose`, `reconcile`, `init`, `promote`, `budget`) are a person's,
and SHALL keep the person's own `gh` login. `igor lore-search` is the one command that takes no
role and is not a person's: it is the worker's, uses no `gh` login, and reaches its Igor only over
its run's search channel, which `lore-firing`'s *An Igor runs its worker's lore searches* sets up.

#### Scenario: A person's command is unchanged

- **WHEN** a person runs `igor propose`
- **THEN** it acts as that person's own `gh` login

#### Scenario: igor lore-search is the worker's command

- **WHEN** a worker runs `igor lore-search`
- **THEN** it uses no `gh` login and sends its search to its Igor over the run's search channel

## ADDED Requirements

### Requirement: An Igor's identity is published in a file on the lore repository

Each Igor's identity SHALL be the file `igors/<role>.yaml` on the lore repository's default
branch, holding these keys: `role`; `app_id`, the App's numeric id; `bot_login`, the bot account's
login with `[bot]`; `bot_user_id`, that account's numeric user id; and, only where the Igor acts on
Linear, `linear_app_user_id`, the Linear app user's id.

#### Scenario: A role's identity file holds its App and bot account

- **WHEN** the role `reviewer` acts as the App `igor-acme-reviewer`, App id 12345, whose bot
  account's user id is 98765
- **THEN** the lore repository's default branch holds `igors/reviewer.yaml` with `role: reviewer`,
  `app_id: 12345`, `bot_login: igor-acme-reviewer[bot]` and `bot_user_id: 98765`, and no other key

#### Scenario: A Linear identity is listed only where the Igor acts on Linear

- **WHEN** the role `reviewer` acts on GitHub only
- **THEN** `igors/reviewer.yaml` holds no `linear_app_user_id`

### Requirement: The identity file has one exact form

The file SHALL be exactly what `igor identity <role>` prints: one `key: value` line per key, in the
order `role`, `app_id`, `bot_login`, `bot_user_id`, `linear_app_user_id`, each value plain and
unquoted, each line ending in a line feed, with no other line, comment, blank line or trailing
space. `linear_app_user_id`'s line is left out where the Igor does not act on Linear.

#### Scenario: A reordered key is refused

- **WHEN** `igors/reviewer.yaml` holds the right values with `app_id` before `role`
- **THEN** `igor serve reviewer` refuses to start, naming the file and its first line that differs

#### Scenario: A comment is refused

- **WHEN** `igors/reviewer.yaml` holds the right lines and a line `# reviewer's App`
- **THEN** `igor serve reviewer` refuses to start, naming the file and its first line that differs

#### Scenario: A quoted value is refused

- **WHEN** `igors/reviewer.yaml` holds `role: "reviewer"` and otherwise the right lines
- **THEN** `igor serve reviewer` refuses to start, naming the file and the key `role`, as *An Igor refuses to start without its own
  identity entry* names a key where only one key's value differs

### Requirement: igor identity prints the file a role's setup adds

`igor identity <role>` SHALL print the contents `igors/<role>.yaml` must hold for that role, read
from the App's credentials in its environment and, where the Igor acts on Linear, its Linear app
user, and SHALL write nothing to any repository. The identity file is no role file, role base or
configuration key: igor takes nothing from it but the check at startup.

#### Scenario: Setup gets the file's contents from igor

- **WHEN** an operator runs `igor identity reviewer`, a role that acts on GitHub only, with the
  role's App credentials in its environment
- **THEN** it prints the four keys for `igors/reviewer.yaml` and changes no repository

#### Scenario: A Linear role's identity names its Linear app user

- **WHEN** an operator runs `igor identity web`, a role whose Igor acts on Linear, with the role's
  App and Linear credentials in its environment
- **THEN** it prints the five keys, the id of the role's Linear app user last as
  `linear_app_user_id`


### Requirement: An Igor refuses to start without its own identity entry

At startup, before discovery, `igor run` and `igor serve` SHALL read `igors/<role>.yaml` from the
lore repository's default branch and refuse to start where it is absent, unreadable, or not byte
for byte what `igor identity <role>` would print, naming the file and the key, where only one
key's value differs, or else the first line that differs. Otherwise the answer service would not
recognise the Igor's handbacks, as it reads only that form (shared-skills #128).

#### Scenario: A missing identity file stops the Igor

- **WHEN** `igor serve reviewer` starts and the lore repository's default branch holds no
  `igors/reviewer.yaml`
- **THEN** it refuses to start, naming the file and saying to add it by pull request with what
  `igor identity reviewer` prints

#### Scenario: A wrong App id stops the Igor

- **WHEN** `igors/reviewer.yaml` holds `app_id: 11111` and the Igor's App id is 12345
- **THEN** the Igor refuses to start, naming the file and the key `app_id`
