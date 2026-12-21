## MODIFIED Requirements

### Requirement: Candidates are proposed as pull requests, one per dominant author

Proposing SHALL group candidates by their **dominant author**, the author with the most provenance
items, and open one pull request per dominant author holding that author's candidates, on a branch with a recognizable
prefix, which recognizing a proposal MUST NOT depend on. Proposing SHALL work on any directory of candidates. *The Igor proposes a run's lore entries as provisional* and *A run entry goes to whoever gave the
answer it records* govern a run's entry instead.

#### Scenario: Batch split by dominant author

- **WHEN** a batch of candidates has 3 distinct dominant authors
- **THEN** 3 pull requests are opened, each containing only that author's candidates
- **AND** each is assigned to that author

#### Scenario: Hand-authored candidates take the same path

- **WHEN** the candidates were written by a person rather than mined
- **THEN** they are proposed the same way
- **AND** the dominant author is the person who wrote them

#### Scenario: Equal contribution

- **WHEN** two authors contribute the same number of provenance items to a candidate
- **THEN** the author whose most recent contribution is later is treated as dominant

### Requirement: Minting an id checks the default branch and says when the id moved

Minting an id SHALL gate against the checkout and the default branch's store as read then, or,
where that branch cannot be read, say so and gate against the checkout alone. Where it hands out
another id because the branch holds the name derived from the claim, it SHALL say so and whether
an entry or a rejection holds it, unless the checkout holds the name as the same kind. During a
run its whole report is instead what *During a run, an id held out of scope is reported only as
taken* sets.

#### Scenario: An id minted on a behind checkout

- **WHEN** an id is created for a claim whose slug names an entry on the default branch, and the
  checkout does not have it
- **THEN** the id handed out is not that one
- **AND** the entry is written under an id that was free on that branch when it was read
- **AND** it is reported that an entry on that branch holds the name the claim derives, since the
  draft may be a second entry for a claim already made there

#### Scenario: A minted id whose name the default branch records as rejected

- **WHEN** an id is created for a claim whose slug names a rejection on the default branch, and
  the checkout does not have it
- **THEN** the id handed out is not that one
- **AND** it is reported that the name is rejected there, and that a claim deriving that name
  should not be proposed again, since proposing refuses a rejected claim by its id and the id
  handed out is not the rejected one

#### Scenario: A name the checkout already holds in the same kind

- **WHEN** an id is created for a claim whose slug names an entry the checkout has, whether or
  not the default branch has it as well
- **THEN** the id handed out is not that one
- **AND** nothing is reported about the default branch, that entry being in front of the person
  already

#### Scenario: A name the checkout holds as an entry and the default branch as a rejection

- **WHEN** an id is created for a claim whose slug names an entry the checkout has and a
  rejection on the default branch
- **THEN** it is reported as a rejection, which is what the checkout cannot show

#### Scenario: The branch cannot be read while minting

- **WHEN** an id is created and the default branch cannot be read
- **THEN** what could not be checked is reported
- **AND** the id is gated against the checkout alone rather than against nothing

## ADDED Requirements

### Requirement: During a run, an id held out of scope is reported only as taken

During an Igor's run, where an entry or rejected candidate outside the role's scope, or a
rejection with no `scope`, holds an id, proposing's id check (*An entry already in the store is
never overwritten by proposing*) and minting SHALL report only that the id is taken, naming
neither the holder, its kind nor its claim. Minting SHALL say the id is taken only where it would otherwise say that the default branch holds
the name.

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
SHALL report each entry it would propose: its id, frontmatter and body; its kind and source: a new entry and the repository it is about, a promotion of a
questions-branch answer and its log file, or a lesson from misses and its miss files.

#### Scenario: A run's lore entry goes in its report

- **WHEN** during an Igor's run, a worker judges a person's handback answer lore-worthy
- **THEN** the worker opens no pull request, and its report holds the entry with its kind and
  source

### Requirement: The Igor proposes a run's lore entries as provisional

Where the run's role's `allow` lists `propose-lore`, the Igor SHALL propose each entry a run
reports, of any kind, as a `provisional` `entries/<id>.md`, each in its own pull request, except
those another requirement of this spec keeps back, such as those *Which run entries the Igor does
not propose* lists. The run's ledger row SHALL count the entries it reported that were not
proposed.

#### Scenario: A run's entry is proposed as provisional

- **WHEN** a role allows `propose-lore`, and its run reports a new entry about the private `o/api`
  while its lore repository is private
- **THEN** the Igor opens a pull request adding the entry as `provisional`

#### Scenario: propose-lore covers a lesson from misses

- **WHEN** a role allows `propose-lore`, and its run reports a lesson drawn from miss files on the
  private lore repository's questions branch
- **THEN** the Igor opens a pull request adding the entry as `provisional`
- **AND** the entry's source repositories are those the miss files concern

#### Scenario: A role without propose-lore proposes nothing

- **WHEN** a role's `allow` does not list `propose-lore`, and its run reports an entry
- **THEN** the Igor opens no pull request, and the run's ledger row counts it as not proposed

### Requirement: Which run entries the Igor does not propose

The Igor SHALL NOT propose a run's entry that *A public destination refuses privately-sourced
entries* refuses for a private repository its provenance cites; nor one whose most private
source, as *A run entry's source repositories are those it was drawn from* defines its sources,
is less visible than the lore repository, either side counting `internal` as private; nor one a
flagged run (`task-execution`) reported.

#### Scenario: The Igor proposes no run entry to a more visible lore repository

- **WHEN** a run reports an entry whose source is the private `o/api`, and the lore repository is
  public
- **THEN** the Igor opens no pull request for it, and the run's ledger row counts it as not proposed

#### Scenario: A flagged run's lore entry is not proposed

- **WHEN** a role allows `propose-lore`, and a flagged run reports a lore entry
- **THEN** the Igor opens no pull request for it, and the run's ledger row counts it as not proposed

### Requirement: A correction's run entry follows lore-from-corrections

Where a run reports an entry recording a person's correction of the run's work or of the Igor's
earlier output, the Igor SHALL propose it only where `lore-from-corrections`'s *Proposing is rare
by default* lets an Igor propose a candidate from that correction: where the correction recurs or
contradicts an entry the store holds. The other rules for proposing a run's entry still apply.

#### Scenario: A one-off correction a run reports is not proposed

- **WHEN** a role allows `propose-lore`, and its run reports an entry recording a person's one
  correction that nothing else corroborates and that contradicts no entry
- **THEN** the Igor opens no pull request for it, and the run's ledger row counts it as not proposed

### Requirement: A run entry's source repositories are those it was drawn from

The source repositories of an entry a run proposes SHALL be, for a promoted log file, those its
`repository` and `asked_from` name and its `asked_in` points into; for a lesson from misses, those
the miss files concern; and for a new entry, the repository it is about and the item's repository, or, for a Linear item, the item itself, which lore-firing counts as
private. Against the lore repository's, an unreadable visibility SHALL count as private for a
source and public for the lore repository.

#### Scenario: A lesson from private miss files is not proposed to a public lore repository

- **WHEN** a run reports a lesson drawn from miss files about the private `o/api`, and the lore
  repository is public
- **THEN** the Igor does not propose it

#### Scenario: A new entry from a Linear item is not proposed to a public lore repository

- **WHEN** igor runs a Linear issue's work in the public `o/web`, the run reports a new entry about
  `o/web`, and the lore repository is public
- **THEN** the Igor does not propose it

#### Scenario: An unreadable source visibility keeps an entry from a public lore repository

- **WHEN** a run reports an entry drawn from `o/api`, whose visibility the Igor cannot read, and the
  lore repository is public
- **THEN** the Igor does not propose it

### Requirement: A proposed run entry's provenance names its source repositories

The Igor SHALL give each entry it proposes from a run's report one provenance item for each of
its sources, a repository or, for a Linear item, the item itself, whose `source` names it, as
`github:<owner>/<name>` or `linear:<workspace>/<TEAM>-<n>`. Firing then reads the same sources
that proposing compared.

#### Scenario: A lesson from misses carries its repository as a provenance source

- **WHEN** the Igor proposes a lesson drawn from miss files about the private `o/api`, to a private
  lore repository
- **THEN** the entry's provenance holds an item whose `source` is `github:o/api` and whose `url`
  points at a miss file it was drawn from

#### Scenario: A proposed run entry later fires only where its sources allow

- **WHEN** an entry the Igor proposed from a run on the private `o/api` is merged and in scope for
  a run on the public `o/web`
- **THEN** it does not fire into that run, since its provenance `source` names `o/api`

### Requirement: A run entry's provenance links what it was drawn from

Each provenance item that *A proposed run entry's provenance names its source repositories*
gives SHALL have a `url` pointing at what the entry was drawn from in its source: the log or miss
file there; the work item, for the item's repository; or, for the repository a new entry is about,
the pull request or handoff the run published there. Where that is the item's repository, the
entry has one provenance item for it, with the pull request's or handoff's URL.

#### Scenario: A new entry's provenance links the pull request it came from

- **WHEN** the Igor proposes a new entry about `o/web` from a run on an issue of `o/web` that
  published a pull request there
- **THEN** the entry's provenance item whose `source` is `github:o/web` has that pull request's URL
  as its `url`

### Requirement: A run's answer from a repository more private than the item's counts as a source of its entries

The source repositories of every entry a run proposes SHALL include the repository of any answer
`file-answer` gave the run, which is always more private than the item's, since a lesson can carry a private answer reworded, which `lore-firing`'s
*The loop publishes no line of an answer more private than the item's repository* does not catch.

#### Scenario: An entry from a run given a private answer is not proposed to a public lore repository

- **WHEN** `file-answer` gives a run on an issue of the public `o/web` an answer on the private
  `o/api`, the run reports a new entry about `o/web`, and the lore repository is public
- **THEN** the Igor does not propose it

### Requirement: A run entry goes to whoever gave the answer it records

The Igor SHALL assign a promoted answer's pull request to its log file's `answered_by` on the
questions branch, not in the worker's report, and name that person its provenance author. Where
the entry records no person's answer, as a lesson from miss files, or that person cannot be
assigned, it SHALL assign the item's assignee. Where no one in that order can be assigned,
*Assignment is verified rather than assumed* sends it to the store-level `reviewers`.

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

### Requirement: A run entry that records no person's answer names the Igor as its provenance author

The provenance author of an entry the Igor proposes from a run's report that records no person's
answer or correction,
such as a lesson drawn from miss files, SHALL be the Igor's own bot account, as `surface-adapter`'s
*An Igor knows its own bot account* reads it, never the person its pull request is assigned to.

#### Scenario: A lesson from misses is authored by the Igor

- **WHEN** the `reviewer` Igor, whose `bot_login` is `igor-acme-reviewer[bot]`, proposes a lesson
  drawn from miss files on an issue assigned to `bob`
- **THEN** every item of the entry's provenance list has the `author` `igor-acme-reviewer[bot]`

#### Scenario: An entry recording a person's correction names that person

- **WHEN** the Igor proposes an entry a run reported that records `alice`'s correction of the
  run's work
- **THEN** the entry's provenance names `alice` as its author, as `lore-from-corrections`'s *A
  proposed candidate is attributed to the person who taught it* has it
