## ADDED Requirements

### Requirement: A role declares the skills its worker uses

A role file MAY set `skills: [<name>, …]`, merged by append: names of pinned skills (#174). The list SHALL decide
which skills' steps Igor runs and which checks its code makes before publishing. Of these,
`signed-publishing` defines steps and checks for `prose` and `bug-hunter` only; naming another
skill adds none.

#### Scenario: A role may declare its skills

- **WHEN** a role file declares `skills: [prose]`
- **THEN** the key is accepted, not refused as unknown

#### Scenario: Skills accumulate down inheritance

- **WHEN** the org base declares `skills: [prose]` and a role declares `skills: [bug-hunter]`
- **THEN** the role's effective `skills` holds both

#### Scenario: The org base sets the list for every role

- **WHEN** the org base declares `skills: [prose]` and a role declares none
- **THEN** the role's effective `skills` is `[prose]`

#### Scenario: A role cannot drop an inherited skill

- **WHEN** the org base declares `skills: [prose]` and a role declares `skills: []`
- **THEN** the role's effective `skills` is still `[prose]`

#### Scenario: A role with no skills gets no step or check from the list

- **WHEN** a role declares no `skills` and inherits none
- **THEN** Igor runs no skill's step and makes no skill's check for it because of the list
- **AND** its worker may still invoke any skill #174 loads

### Requirement: A role's skills list does not limit what skills_dir loads

Where #174's `skills_dir` exists, a role's `skills` list SHALL NOT decide what loads: #174 loads
every skill in it for every role.

#### Scenario: Under igor serve, a role's list does not limit what loads

- **WHEN** `skills_dir` holds `prose`, `bug-hunter` and `spec-trace`, and `igor serve` runs a
  worker for a role whose `skills` list names only `prose`
- **THEN** the worker's `system/init` event lists `igor:prose`, `igor:bug-hunter` and
  `igor:spec-trace`

### Requirement: igor run links the skills the role lists

Without `skills_dir`, `igor run` SHALL also link into the plugin directory it assembles each entry
of the person's `~/.claude/skills` that has a `SKILL.md` and that the role's `skills` list names.
This is an exception to #174's *Without the server's directory, igor run loads the person's
skills*, which links only the skills whose script Igor's code runs for every role. Igor SHALL link
no entry beyond those two groups.

#### Scenario: run links the listed skills and those Igor's code runs

- **WHEN** `igor run` starts on a machine where `skills_dir` does not exist, the person's
  `~/.claude/skills` holds `prose`, `bug-hunter`, `spec-trace` and `slack-post`, each a link into
  a clone, and the role's `skills` list names `prose` and `bug-hunter`
- **THEN** the plugin directory the run assembled links to `prose`, `bug-hunter` and `spec-trace`
  (the last because Igor's own code runs it for every role), and not to `slack-post`, and they
  load as `igor:prose`, `igor:bug-hunter` and `igor:spec-trace`

#### Scenario: run links a listed skill where no other skill qualifies

- **WHEN** `igor run` starts on a machine where `skills_dir` does not exist, the person's
  `~/.claude/skills` holds `prose` and no skill Igor's code runs for every role, and the role's `skills` list names `prose`
- **THEN** the run assembles a plugin directory that links to `prose`, and it loads as
  `igor:prose`

### Requirement: Listing a skill grants the worker nothing

Listing a skill SHALL grant the worker nothing: it adds nothing to `commands`, and no script of
a listed skill runs as the worker. Igor's code runs each one that runs, as `signed-publishing`
requires.

#### Scenario: Listing a skill grants no command

- **WHEN** a role declares `skills: [prose]`
- **THEN** its effective `commands` are the ones it declares and inherits, with nothing added
  for prose, and Igor's code runs prose's calls itself

### Requirement: A command that runs a model step refuses a skill it does not load

Every command that runs a model step, a dry run included, SHALL refuse to start when a role it
runs lists a skill that command does not load, naming it and the skills loaded. `igor serve` loads those under `skills_dir`, and #174 refuses its start first where
`skills_dir` is missing; `igor run` loads those under `skills_dir` or, without it, those it links from the
person's home. A command that runs no model step, such as `igor role
explain`, SHALL NOT check the names.

#### Scenario: An unknown skill is refused

- **WHEN** `igor serve` starts a role that declares `skills: [prose, bughunter]`, and no skill
  `bughunter` is installed under `skills_dir`
- **THEN** it refuses to start, naming `bughunter` and the installed skills

#### Scenario: A dry run checks the names

- **WHEN** a person dry-runs a role whose `skills` lists `bughunter`, which is not installed
- **THEN** the dry run, whose triage of recent items makes a model call (*A role can be dry-run
  without acting*), refuses to start, naming `bughunter`

#### Scenario: A run without the skills directory uses the person's skills

- **WHEN** `skills_dir` does not exist, the person's home holds the skills `prose` and
  `bug-hunter` installed by the shared-skills manager, and the person runs `igor run` for a role
  whose `skills` lists `prose`
- **THEN** the run starts, and its model steps load the person's installed `prose`

#### Scenario: A run with no skills at all refuses a role that lists one

- **WHEN** neither `skills_dir` nor an installed skill in the person's home exists, and the
  person runs `igor run` for a role whose `skills` lists `prose`
- **THEN** the run refuses to start, naming `prose`

#### Scenario: A machine without the skills directory can still explain a role

- **WHEN** `skills_dir` does not exist and a person runs `igor role explain` on a role whose
  `skills` lists `prose`
- **THEN** the role is explained, and no skill name is checked
