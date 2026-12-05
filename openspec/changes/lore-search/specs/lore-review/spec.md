## ADDED Requirements

### Requirement: During a run, an id held out of scope is reported only as taken

During an Igor's run, where an entry or rejected candidate outside the role's scope, or a
rejection with no `scope`, holds an id, proposing's id check (*An entry already in the store is
never overwritten by proposing*) and minting SHALL report only that the id is taken, naming
neither the holder, its kind nor its claim. Minting SHALL say it only where *Minting an id checks
the default branch and says when the id moved* would say that the default branch holds the name,
and say it instead of that.

#### Scenario: An out-of-scope collision during a run is reported only as taken

- **WHEN** during an Igor's run, a candidate's id, or the name minting derives for it, is held on
  the default branch by an entry or a rejected candidate whose scope does not cover the run's role
- **THEN** that id is not used, and the report says only that the id is taken
- **AND** it does not name what holds the id, say whether it is an entry or a rejection, or say
  what it claims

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

Where its role's `allow` lists `propose-lore` (`lore-from-corrections`), the Igor SHALL propose
each entry its run reports, of any kind, as a `provisional` entry at `entries/<id>.md`, grouped
as proposing groups any candidate, where *A public destination refuses privately-sourced
entries* allows it. An entry's source repositories are those it was drawn from: for a promoted log file, those its
`repository` and `asked_from` name and its `asked_in` points into.

#### Scenario: A run's entry is proposed as provisional

- **WHEN** a role allows `propose-lore`, and its run reports a new entry about the private `o/api`
  while its lore repository is private
- **THEN** the Igor opens a pull request adding the entry as `provisional`

#### Scenario: The Igor proposes no run entry to a more visible lore repository

- **WHEN** a run reports an entry whose source is the private `o/api`, and the lore repository is
  public
- **THEN** the Igor opens no pull request for it, and the run's record counts it as not proposed

#### Scenario: propose-lore covers a lesson from misses

- **WHEN** a role allows `propose-lore`, and its run reports a lesson drawn from miss files on the
  private lore repository's questions branch
- **THEN** the Igor opens a pull request adding the entry as `provisional`
- **AND** the entry's source repositories are those the miss files concern

#### Scenario: A role without propose-lore proposes nothing

- **WHEN** a role's `allow` does not list `propose-lore`, and its run reports an entry
- **THEN** the Igor opens no pull request, and the run's record counts it as not proposed

### Requirement: A run entry goes to whoever gave the answer it records

The Igor SHALL assign the pull request of an entry a run proposes to the author of the answering
comment the entry records, and name that person as its provenance author.
Where the entry records no person's answer, as a lesson drawn from miss files, or that person
cannot be assigned, it SHALL assign the pull request to the assignee of the item whose run
reported it. Where no one in that order can be assigned, *Assignment is verified rather than assumed* sends it
to the store-level `reviewers`.

#### Scenario: A promoted answer goes to the person who answered

- **WHEN** a run reports a promotion of a log file whose answer `alice` gave
- **THEN** the entry's provenance names `alice` as its author, and its pull request is assigned
  to `alice`

#### Scenario: A lesson from misses goes to the item's assignee

- **WHEN** a run on an issue assigned to `bob` reports a lesson drawn from miss files
- **THEN** its pull request is assigned to `bob`, and its provenance does not name `bob` as author

#### Scenario: An item with no assignee falls back to the reviewers

- **WHEN** a run on an issue with no assignee reports a lesson drawn from miss files
- **THEN** its pull request goes to the store-level `reviewers`, and the substitution is reported
  in the pull request as *Assignment is verified rather than assumed* says

#### Scenario: An answerer who cannot be assigned falls back to the item's assignee

- **WHEN** a run on an issue assigned to `bob` reports a promotion of an answer `carol` gave, and
  `carol` is not a collaborator on the lore repository
- **THEN** the entry's pull request is assigned to `bob`

### Requirement: A lesson from misses names the Igor as its provenance author

The provenance author of an entry a run proposes that records no person's answer SHALL be the
`bot_login` of the Igor's identity file (`surface-adapter`), never the person its pull request is
assigned to.

#### Scenario: A lesson from misses is authored by the Igor

- **WHEN** the `reviewer` Igor, whose `bot_login` is `igor-acme-reviewer[bot]`, proposes a lesson
  drawn from miss files on an issue assigned to `bob`
- **THEN** the entry's provenance list has one item, whose `author` is `igor-acme-reviewer[bot]`
