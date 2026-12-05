## ADDED Requirements

### Requirement: During a run, an id held out of scope is reported only as taken

During an Igor's run, proposing's id check (*An entry already in the store is never overwritten by
proposing*) and minting, which makes a candidate's id, SHALL report only that an id is taken where
it is held by an entry or rejected candidate whose scope does not cover the run's role, or by a
rejection that records no `scope`. They SHALL say this in place of what *Minting an id checks the default
branch and says when the id moved* reports, without naming the holder, its kind or its claim.

#### Scenario: An out-of-scope collision during a run is reported only as taken

- **WHEN** during an Igor's run, a candidate's id, or the name minting derives for it, is held on
  the default branch by an entry or a rejected candidate whose scope does not cover the run's role
- **THEN** that id is not used, and the report says only that the id is taken
- **AND** it does not name what holds the id, say whether it is an entry or a rejection, or say
  what it claims

#### Scenario: A name the checkout holds is still reported only as taken

- **WHEN** during an Igor's run, the checkout and the default branch both hold, as an entry, a
  name whose scope does not cover the run's role
- **THEN** minting reports only that the id is taken

### Requirement: An id taken out of scope stops the candidate for that run

A candidate whose id was reported only as taken SHALL NOT be proposed during that run, under that
id or any other, and the run SHALL report that it was not proposed; a person may propose it
outside a run.

#### Scenario: A candidate whose id is taken out of scope is not proposed during a run

- **WHEN** during an Igor's run, a candidate's id is reported only as taken
- **THEN** the candidate is not proposed in that run, under that id or another one
- **AND** the run reports that the candidate was not proposed

### Requirement: A rejected candidate is kept at rejected/<id>.md

A rejected candidate SHALL be recorded as the file `rejected/<id>.md` in the lore repository, so
that anything checking whether an id was rejected reads that path.

#### Scenario: A rejection is found at its path

- **WHEN** a reviewer deletes the candidate `retry-backoff`'s file and merges
- **THEN** the lore repository holds `rejected/retry-backoff.md`

### Requirement: A run reports the lore entries it would propose

During a run, the worker, or the Igor's own inquisitor run, SHALL open no lore pull request and
SHALL report each entry it would propose: its id, frontmatter and body; its kind, a new entry, a
promotion of a questions-branch answer, or a lesson from misses; and its source, the repository
its question concerns, the promoted log file, or the miss files it draws on.

#### Scenario: A run's lore entry goes in its report

- **WHEN** during an Igor's run, a worker judges a person's handback answer lore-worthy
- **THEN** the worker opens no pull request, and its report holds the entry with its kind and
  source

### Requirement: The Igor proposes a run's lore entries as provisional

Where its role's `allow` lists `propose-lore` (`lore-from-corrections`), the Igor SHALL open a pull
request adding each reported entry as a `provisional` entry at `entries/<id>.md`, with the fields
the lore store requires and an id passing its id rule, only when its lore repository is no more
visible than the entry's source. A log file counts as private as the most private repository its
`repository`, `asked_from` and `asked_in` keys name.

#### Scenario: A run's entry is proposed as provisional

- **WHEN** a role allows `propose-lore`, and its run reports a new entry about the private `o/api`
  while its lore repository is private
- **THEN** the Igor opens a pull request adding the entry as `provisional`

#### Scenario: The Igor proposes no run entry to a more visible lore repository

- **WHEN** a run reports an entry whose source is the private `o/api`, and the lore repository is
  public
- **THEN** the Igor opens no pull request for it, and the run's record counts it as not proposed

#### Scenario: A role without propose-lore proposes nothing

- **WHEN** a role's `allow` does not list `propose-lore`, and its run reports an entry
- **THEN** the Igor opens no pull request, and the run's record counts it as not proposed
