## ADDED Requirements

### Requirement: Any worker may run the lore search

A worker SHALL be able to run `igor lore-search` whatever its role's `commands` say. A role need
not list it and cannot restrict it away, an exception to *A role declares its sources, lane,
behaviour, permissions, and reviewers*, under which only `commands` lets a worker run a shell
command; and a role may list it though the `commands` it inherits do not, an exception to *Merge
semantics differ by field kind*, under which a role never widens the `commands` it inherits.

#### Scenario: The search command needs no role listing

- **WHEN** a role's `commands` do not list `igor lore-search`
- **THEN** its worker can still run it

#### Scenario: A worker runs nothing beyond its commands and the search command

- **WHEN** a role declares `commands`, and its worker executes an item
- **THEN** that worker may run the role's `commands` and `igor lore-search`, and nothing else

#### Scenario: Listing the search command is no widening

- **WHEN** the org base permits the command `npm test` and a role declares `npm test` and
  `igor lore-search`
- **THEN** validation passes, and the role's worker may run both

#### Scenario: A role cannot restrict the search command away

- **WHEN** a role restricts the `commands` it inherits to a list without `igor lore-search`
- **THEN** its worker can still run `igor lore-search`

### Requirement: propose-lore covers every lore entry a run reports

`lore-from-corrections` defines `propose-lore` as letting an Igor propose a candidate from a
correction. A role's `propose-lore` SHALL also let the Igor propose a lore entry of any other kind
that its run reports, under `lore-review`'s rules for proposing a run's entry, which can still
keep an entry back.

#### Scenario: propose-lore lets a run's lesson from misses be proposed

- **WHEN** a role's `allow` lists `propose-lore`, and its run reports a lesson drawn from miss files
- **THEN** the Igor may propose that lesson, though no person corrected the run
