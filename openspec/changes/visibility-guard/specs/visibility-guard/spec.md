## Purpose

Keep a repository's content out of a more visible lore store: Igor never works a repository less
visible than its lore store, and never writes such a repository's content to the store's state
branch. The guard compares visibility levels, not who may read each repository. It compares
repositories only, so it does not cover private text from a tracker that is not a repository, such
as a Linear issue. It covers new writes only: what the branch already holds stays there when the
store is made more visible, or a worked repository less visible.

## ADDED Requirements

### Requirement: The lore store is no more visible than a worked repository

Igor SHALL NOT start work on a repository less visible than its lore store, the repository
`igor.config.yaml` names as `destination`, because the store's readers may not be allowed to read
that repository. Visibility ranks `private` below `internal`, and `internal` below `public`. A
*mismatch* is a worked repository whose visibility ranks below the store's.

#### Scenario: An internal store does not serve a private repository

- **WHEN** the store is `internal` and the worked repository is `private`
- **THEN** Igor treats the pair as a mismatch

#### Scenario: An internal store serves an internal repository

- **WHEN** the store is `internal` and the worked repository is `internal`
- **THEN** Igor works the repository

#### Scenario: An internal store serves a public repository

- **WHEN** the store is `internal` and the worked repository is `public`
- **THEN** Igor works the repository

#### Scenario: A public store does not serve an internal repository

- **WHEN** the store is `public` and the worked repository is `internal`
- **THEN** Igor treats the pair as a mismatch

#### Scenario: A public store serves a public repository

- **WHEN** the store is `public` and the worked repository is `public`
- **THEN** Igor works the repository

#### Scenario: A private store serves a private repository

- **WHEN** the store is `private` and the worked repository is `private`
- **THEN** Igor works the repository

### Requirement: Visibilities are read from GitHub as the role's App

Igor SHALL read each visibility, as the role's GitHub App, from the `visibility` field GitHub's
API returns. It SHALL NOT read the `publicStore` setting for this comparison, because that setting
can be out of date.

#### Scenario: A stale publicStore setting is not believed

- **WHEN** `igor.config.yaml` sets `publicStore: false` and GitHub reports the store as `public`
- **THEN** Igor treats the store as public

#### Scenario: Visibility is read as the App

- **WHEN** Igor reads a repository's visibility
- **THEN** the request carries the role's App installation token, and no other credential

### Requirement: No start with a store more visible than a source's repository

When `igor run` or `igor serve` starts, before discovery, Igor SHALL compare the store with every
repository that the sources of any role in the lore repository name, because all those roles share
that store. On a mismatch the process SHALL refuse to start, with an error naming the store and each
repository less visible than it. #82's (`stopped-scope-visible`) *A process that refuses to start
exits with status 78* covers this check, its exception for an outage included.

#### Scenario: A private source against a public store refuses the start

- **WHEN** `igor serve web` starts, a source of the role `web` names `acme/billing`, which is
  private, and the store `acme/lore` is public
- **THEN** the process refuses to start, naming `acme/billing` and `acme/lore`, and exits with
  status 78

#### Scenario: A private source against an internal store refuses the start

- **WHEN** `igor serve web` starts, a source of the role `web` names `acme/billing`, which is
  private, and the store `acme/lore` is internal
- **THEN** the process refuses to start, naming `acme/billing` and `acme/lore`, and exits with
  status 78

#### Scenario: igor run refuses too

- **WHEN** `igor run web` starts, a source of the role `web` names `acme/billing`, which is
  private, and the store `acme/lore` is public
- **THEN** it refuses to start, naming both repositories, and exits with status 78

#### Scenario: Another role's private source refuses the start

- **WHEN** `igor serve web` starts, every source of `web` names a public repository, a source of
  the role `billing` names `acme/billing`, which is private, and the store is public
- **THEN** the process refuses to start, naming `acme/billing` and the store

#### Scenario: A mismatch beside an unanswered read exits 78

- **WHEN** `igor serve web` starts, the store is public, a source of `web` names a repository GitHub
  answers is private, and GitHub does not answer the visibility read of another repository that a
  source of `web` names
- **THEN** the process refuses to start, naming the private repository and the store, and exits with
  status 78, since starting again cannot cure that mismatch

#### Scenario: igor run exits 1 on an unanswered visibility read

- **WHEN** `igor run web` starts and GitHub does not answer the visibility read of a repository a
  source of `web` names
- **THEN** it exits with status 1

#### Scenario: igor serve exits 1 on an unanswered visibility read

- **WHEN** `igor serve web` starts and GitHub does not answer the visibility read of a repository a
  source of `web` names
- **THEN** it exits with status 1

### Requirement: At start, another role's unseen source counts as internal

At start, a repository that only another role's sources name SHALL count as internal where GitHub
answers its visibility read with a 404, because a 404 rules out only `public`, and that role's own
start compares the exact visibility.
A refusal this causes SHALL say that GitHub answered that repository's read with a 404.

#### Scenario: A public store beside another role's unreadable repository

- **WHEN** `igor serve web` starts against a public store, and GitHub answers the read of
  `acme/billing`, which only the role `billing` names, with a 404
- **THEN** the process refuses to start, naming `acme/billing` and the store, and saying that
  GitHub answered the read of `acme/billing` with a 404

#### Scenario: An internal store beside another role's unreadable repository

- **WHEN** `igor serve web` starts against an internal store, and GitHub answers the read of
  `acme/billing`, which only the role `billing` names, with a 404
- **THEN** that answer does not refuse the start of `web`
- **AND** `igor serve billing`, whose App can read `acme/billing`, refuses to start if it is private

### Requirement: The start check leaves out a role that does not load

The start check SHALL leave out the sources of another role whose file does not load, because that
role cannot start.

#### Scenario: Another role's file does not load

- **WHEN** `igor serve web` starts, the file of the role `billing` does not load, and no other
  role's sources name a repository less visible than the store
- **THEN** the visibility comparison does not refuse the start

### Requirement: At start, a store of unknown visibility counts as public

Where GitHub returns no visibility for the store at start, whatever the reason, Igor SHALL count
the store as public, because the comparison then refuses every repository that is not public.
Where the reason is one that #82's (`stopped-scope-visible`) *A start failed by an outage or a
refused credential exits 1* covers, and the comparison then fails, the process SHALL exit with
status 1, not 78.

#### Scenario: An unanswered store read and a private source exit 1

- **WHEN** `igor serve web` starts, GitHub does not answer the read of the store's visibility, and
  a source of `web` names a private repository
- **THEN** the process does not start: it says that the store's visibility could not be read, and
  exits with status 1

#### Scenario: An answer without the store's visibility and a private source exit 78

- **WHEN** `igor serve web` starts, GitHub answers the read of the store with a response that holds
  no visibility, and a source of `web` names a private repository
- **THEN** the process refuses to start and exits with status 78

#### Scenario: Public sources start beside a store of unknown visibility

- **WHEN** `igor serve web` starts, GitHub does not answer the read of the store's visibility, and
  every repository the roles' sources name is public
- **THEN** the visibility comparison does not refuse the start

### Requirement: Each cycle reads the visibilities its candidates need

Each cycle Igor SHALL read the visibility of the store, of the repository of each candidate of that
cycle, of the repository of each open item the cycle finds by its holder field, and of each
repository with an open visibility condition. A candidate's repository is the code-host repository
its run would work: a GitHub item's own, not its source's.

#### Scenario: An item from a repository no source names

- **WHEN** a source's query returns an item of `acme/payroll`, which is private, while its
  `repo` names `acme/web`, and the store is public
- **THEN** Igor skips the item without triaging or claiming it
- **AND** a condition on `repo:acme/payroll:visibility` opens, naming `acme/payroll` and the
  store

#### Scenario: A store made public while Igor runs

- **WHEN** the store is made public while `igor serve` runs a role whose sources name a private
  repository
- **THEN** at the next cycle Igor skips that repository's candidates, and the process goes on
  running
- **AND** a condition naming the repository and the store opens

#### Scenario: A repository made private while Igor runs

- **WHEN** a repository whose candidates Igor works is made private while `igor serve` runs and
  the store is public
- **THEN** Igor skips that repository's candidates from the first cycle read of its visibility
  after the change

### Requirement: A candidate less visible than the lore store is skipped

A candidate whose repository is less visible than the store SHALL be skipped before triage and any
claim, with no model step run on it. A cycle that is not a preview SHALL record the skip among its
triage decisions, without content, and name the visibility check as the stage that decided it. Where
the item's holder field (on GitHub, its `igor:<role>` label) does not name the Igor, Igor SHALL post
nothing on the item.

#### Scenario: A skipped candidate's record holds no content

- **WHEN** a cycle skips `acme/payroll#12` for a mismatch, and the item's holder field is empty
- **THEN** the cycle's triage decisions record `acme/payroll#12` as skipped at the visibility check,
  with no reason text and no other text of the item
- **AND** nothing is posted on the item, and no claim or transcript of it is written

#### Scenario: The watermark passes a skipped candidate

- **WHEN** a cycle skips an item for a mismatch, the store is then made private, and nobody has
  updated the item since the skip or handed it to the Igor
- **THEN** later cycles do not consider the item until somebody updates it or hands it to the Igor

### Requirement: Igor lets go of an item less visible than the store

Where a cycle finds an open item whose repository is less visible than the store and whose holder
field names the Igor, and no run of the Igor is active on it, Igor SHALL post a handoff on the item
saying that this mismatch is why, and SHALL then remove itself from the holder field.
`graceful-handoff`'s *A handoff states what was done, what remains, and who could continue* says
what else the handoff holds.

#### Scenario: An item a person handed over

- **WHEN** a person adds the label `igor:web` to an issue of `acme/payroll`, which is private, while
  the store is public
- **THEN** at its next cycle the `web` Igor posts the handoff on the issue and removes the label
- **AND** it posts no claim message

#### Scenario: A claim left by a process that stopped

- **WHEN** a process of the `web` Igor stopped while it held an issue, and a later cycle finds the
  issue as a candidate whose repository is now less visible than the store
- **THEN** the Igor posts the handoff on the issue and removes its label

#### Scenario: A run is under way on the item

- **WHEN** a cycle finds an issue at a mismatch while a run of the Igor is active on it
- **THEN** the cycle posts no handoff on the issue and leaves its label on

#### Scenario: A released item handed over after the cure

- **WHEN** the Igor let go of an issue for a mismatch, the store is then made private, and a person
  adds the label `igor:web` again
- **THEN** the `web` Igor claims the issue at its next cycle, as it does any hand-over

#### Scenario: A preview lets go of nothing

- **WHEN** a preview, `igor run web --plan`, finds an issue labelled `igor:web` in a repository less
  visible than the store
- **THEN** it reports that it would let the issue go, posts nothing, leaves the label on, and writes
  no triage record

### Requirement: The mismatch handoff does not name the store

The handoff of *Igor lets go of an item less visible than the store* SHALL name the worked
repository, and SHALL NOT name the store, because a person given access to one private repository may
have none to an internal store.

#### Scenario: A private repository and an internal store

- **WHEN** Igor lets go of an issue of `acme/payroll`, which is private, and the store `acme/lore` is
  internal
- **THEN** the handoff names `acme/payroll`, says that it is less visible than the repository where
  the Igor keeps its records, and does not name `acme/lore`

### Requirement: The mismatch handoff is posted once per hand-over

Igor SHALL post the handoff of *Igor lets go of an item less visible than the store* once each time
the holder field is set to name the Igor, and SHALL remove itself only once the handoff is on the item.
Where the removal fails, Igor SHALL say so as `work-claiming`'s *A claim that cannot be kept is
given back, out loud* says, and later cycles SHALL try the removal again and post nothing. Once
the Igor claims the item again, an earlier handoff no longer counts as posted.

#### Scenario: The label could not be removed

- **WHEN** the `web` Igor posted the handoff on an issue, and GitHub refused the removal of the
  label `igor:web`
- **THEN** the Igor says on the issue that it still carries the label, and that removing the label
  frees it
- **AND** the next cycle tries the removal again, and posts nothing

#### Scenario: The handoff could not be posted

- **WHEN** the `web` Igor's post of the handoff fails, and no handoff appears on the issue
- **THEN** the label stays on, and the next cycle posts the handoff and then removes the label

#### Scenario: An issue the watermark has passed is still let go

- **WHEN** GitHub does not take the handoff on an issue the Igor holds, and the source's watermark
  then passes the issue
- **THEN** the next cycle still finds the issue by its label, posts the handoff and removes the label

#### Scenario: The item is claimed again after its handoff

- **WHEN** the `web` Igor posted the handoff on an issue and could not remove its label
- **AND** after the mismatch was cured, it claimed and worked the issue, and again could not remove
  the label
- **AND** the repository then becomes less visible than the store again
- **THEN** the next cycle posts the handoff again, once, and removes the label

#### Scenario: The issue is handed over again before the cure

- **WHEN** the Igor let go of an issue, and a person adds its label again while the repository is
  still less visible than the store
- **THEN** the next cycle posts the handoff again, once, and removes the label

### Requirement: Letting go at a mismatch is an exception to hand-over rules

*Igor lets go of an item less visible than the store* SHALL be an exception to each `work-claiming`
requirement that has the Igor claim a handed-over item, or comment that the item waits: *A person
can direct an Igor through the holder field*, *An item handed to an Igor waits for work already in
flight*, *A hand-over that waited for work in flight takes effect once it closes* and *A person
reassigns an issue by removing the holding Igor's label first*.

#### Scenario: A handed-over item with a pull request open

- **WHEN** a person adds the label `igor:web` to an issue that an open pull request references, and
  the issue's repository is less visible than the store
- **THEN** the `web` Igor posts the handoff and removes its label
- **AND** it posts no comment saying that it takes the issue up once the pull request closes

#### Scenario: A handed-over item another Igor holds

- **WHEN** a person adds the label `igor:web` to an issue the `backend` Igor holds by its
  `igor:backend` label, and the issue's repository is less visible than the store
- **THEN** the `web` Igor posts the handoff, removes `igor:web` and leaves `igor:backend` on
- **AND** it posts no comment saying that removing `igor:backend` hands the issue over

### Requirement: A stop is answered whatever the visibility check finds

Neither a mismatch nor an unanswered visibility read SHALL keep the Igor from answering a stop as
`work-claiming`'s *A stop cancels a hand-over* says. On an item so stopped, Igor SHALL NOT post the
handoff of *Igor lets go of an item less visible than the store*, because the stop receipt already
says that the Igor released the item.

#### Scenario: A stop on a handed-over item at a mismatch

- **WHEN** a person hands an issue to the Igor, somebody says stop on it before any run starts, and
  the issue's repository is less visible than the store
- **THEN** at its next cycle the Igor removes its label and posts a stop receipt
- **AND** it posts no handoff

#### Scenario: A stop on a handed-over item whose repository gives no answer

- **WHEN** a person hands an issue to the Igor, somebody says stop on it before any run starts, and
  GitHub does not answer the read of the visibility of the issue's repository
- **THEN** at its next cycle the Igor removes its label and posts a stop receipt

### Requirement: An item a person names is checked before its claim

Where a person names the item to work, with `igor run <role> --claim <id>`, Igor SHALL read the
visibility of the store and of the item's repository before claiming it. On a mismatch or an
unanswered read, Igor SHALL claim nothing, and SHALL print which repositories mismatch or which
read failed.

#### Scenario: A named item in a private repository

- **WHEN** a person runs `igor run web --claim` with an item of `acme/payroll`, which is private
  and which no source names, and the store is public
- **THEN** Igor claims nothing and posts nothing, and prints that `acme/payroll` is private and the
  store is public

#### Scenario: A named item whose repository gives no answer

- **WHEN** a person names an item to claim, and GitHub does not answer the read of its
  repository's visibility
- **THEN** Igor claims nothing, and prints which read failed

### Requirement: A visibility mismatch at a cycle opens a read-cleared condition

Each cycle's read of a worked repository's and the store's visibility counts as failing on a
mismatch. A single failing read SHALL open a condition on the worked repository, with the cure key
`repo:<owner>/<name>:visibility`. The condition is read-cleared, the kind #171's (`seat-files`) *A
read-cleared condition opens on a failing read and clears on a passing one* defines. A preview
(`igor run <role> --plan`) SHALL neither open nor clear one.

#### Scenario: The cure clears the condition

- **WHEN** a condition on `repo:acme/payroll:visibility` is open, no candidate of `acme/payroll`
  is found, and the store is made private
- **THEN** the condition clears at the next cycle's read of `acme/payroll`, without a probe, the
  item #101 (`condition-backoff`) lets a stopped scope take to test whether its fault recurs

#### Scenario: A preview opens no condition

- **WHEN** a preview, `igor run <role> --plan`, reads a mismatch
- **THEN** it reports the candidates it would skip and why, and writes no condition

#### Scenario: A preview clears no condition

- **WHEN** a condition on `repo:acme/web:visibility` is open, the mismatch has been cured, and a
  person runs `igor run web --plan`
- **THEN** the preview writes nothing that clears the condition

### Requirement: A gone repository's visibility condition clears

A visibility condition clears on a read that finds no mismatch. It SHALL also clear where the role
that opened it reads the repository's visibility at a later cycle and GitHub answers with a 404,
because an App that cannot read a repository finds no item there to work. #171's *A rule may name
the reads that clear its read-cleared condition* allows this.

#### Scenario: The repository is gone

- **WHEN** a cycle of the role `web` opened the condition on `repo:acme/web:visibility`,
  `acme/web` is then deleted, and at a later cycle of `web` GitHub answers the visibility read of
  `acme/web` with a 404
- **THEN** the condition clears

#### Scenario: Another role's 404 clears nothing

- **WHEN** a cycle of the role `billing` opened the condition on `repo:acme/billing:visibility`,
  and at a cycle of the role `web` GitHub answers the visibility read of `acme/billing` with a 404
- **THEN** the condition stays open

### Requirement: A removed source's visibility condition clears

Where a source returned the item that opened a visibility condition, the condition SHALL clear when
`igor run` or `igor serve` starts, passes the start check of *No start with a store more visible
than a source's repository*, loads every role's file, and finds that source in none of them.

#### Scenario: The source is removed

- **WHEN** an item of `acme/payroll` that a source of `web` returned opened the condition on
  `repo:acme/payroll:visibility`, that source is then removed from `web`, and `igor serve web`
  starts again with every role's file loading
- **THEN** the condition clears

#### Scenario: A restart with the source in place clears nothing

- **WHEN** an item of `acme/payroll` that a source of `web` returned opened the condition on
  `repo:acme/payroll:visibility`, and `igor serve web` starts again with that source unchanged
- **THEN** the start does not clear the condition

#### Scenario: A role's file does not load

- **WHEN** an item a source of `web` returned opened a visibility condition, that source is removed
  from `web`, and `igor serve web` then starts while the file of the role `billing` does not load
- **THEN** the start does not clear the condition, since `billing` may name the same source

### Requirement: A named item's visibility condition clears at a start

Where no source returned the item that opened a visibility condition, as where a person named the
item with `--claim`, the condition SHALL clear when `igor run` or `igor serve` starts, passes the
start check of *No start with a store more visible than a source's repository*, and loads every
role's file, because the condition has no source whose removal could clear it.

#### Scenario: An item a person named

- **WHEN** an item that `igor run web --claim` named, and no source returned, opened a visibility
  condition, and `igor serve web` then starts with every role's file loading
- **THEN** the condition clears

### Requirement: Clearing at a start is an exception to read-cleared rules

A clear under *A removed source's visibility condition clears* or *A named item's visibility
condition clears at a start* SHALL be an exception to #171's (`seat-files`) *A read-cleared condition
opens on a failing read and clears on a passing one* and *A rule may name the reads that clear its
read-cleared condition*, because it follows no read of the condition's repository.

#### Scenario: A clear with no read of the repository

- **WHEN** a start clears the condition on `repo:acme/payroll:visibility` because the source that
  returned the item is in no role's file
- **THEN** it does so without reading the visibility of `acme/payroll`

### Requirement: The visibility condition names its cure

The condition a mismatch opens SHALL name the worked repository and the store, and SHALL say that
either of two changes cures it: making the store no more visible than the repository, or making
the repository at least as visible as the store.

#### Scenario: The cure for a private repository and a public store

- **WHEN** a condition on `repo:acme/payroll:visibility` opens, `acme/payroll` is private and the
  store is public
- **THEN** it names `acme/payroll` and the store, and says that making the store private or
  `acme/payroll` public cures it

#### Scenario: The cure for a private repository and an internal store

- **WHEN** a condition on `repo:acme/payroll:visibility` opens, `acme/payroll` is private and the
  store is internal
- **THEN** it says that making the store private, or `acme/payroll` internal or public, cures it

### Requirement: An unanswered visibility read at a cycle leaves its repository unworked

A visibility read at a cycle that GitHub does not answer SHALL leave unworked for the cycle every
candidate of that repository, or of every repository where the unanswered read is the store's. It
SHALL hold each such candidate's source watermark back, as an untriaged candidate's is. The cycle's
report SHALL say which read failed.

#### Scenario: A visibility read GitHub does not answer

- **WHEN** at a cycle GitHub does not answer the visibility read of `acme/web`
- **THEN** Igor works none of `acme/web`'s candidates in that cycle, opens no condition, and
  says in the cycle's report that the read failed

#### Scenario: An unanswered store read leaves every candidate unworked

- **WHEN** at a cycle GitHub does not answer the store's visibility read
- **THEN** Igor works no candidate in that cycle, from any repository
- **AND** at the next cycle whose store read is answered, those candidates are considered again, though
  none of them was updated

### Requirement: An unanswered visibility read changes no condition

A visibility read at a cycle that GitHub does not answer SHALL neither open nor clear a visibility
condition, because it shows neither a mismatch nor a cure. A read that gets a 404 is unanswered too,
and *A gone repository's visibility condition clears* says when it clears a condition all the same.

#### Scenario: An unanswered store read leaves an open condition open

- **WHEN** a condition on `repo:acme/web:visibility` is open, and at a cycle GitHub answers the read
  of `acme/web` and not the read of the store
- **THEN** the condition stays open

#### Scenario: An unanswered read leaves an open condition open

- **WHEN** a condition on `repo:acme/web:visibility` is open, and at a cycle the visibility read of
  `acme/web` gets a server error
- **THEN** the condition stays open

### Requirement: A read that returns no visibility is unanswered

Igor SHALL count a visibility read as unanswered whenever it returns no visibility, whatever the
reason, such as an outage, a refusal or a 404. The start check's reads are the exception:
*At start, a store of unknown visibility counts as public*, *At start, another role's unseen source
counts as internal* and, for any other read, #82's rules for a failed start check say what
the process does.

#### Scenario: A refusal or a 404 in place of a visibility

- **WHEN** at a cycle the visibility read of `acme/web` gets a refusal or a 404
- **THEN** Igor works none of `acme/web`'s candidates in that cycle, and says in the cycle's report
  that the read failed

### Requirement: Nothing from a private repository is written to a public state branch

Igor SHALL NOT write the content of a repository less visible than the store to the store's
`igor-state` branch. *What a run's content is* and *What a cycle's content is* define content. Where
the reads of *Visibilities are read again before records are written* find a mismatch for a
repository some content comes from, or that repository's read or the store's is unanswered, Igor
SHALL leave that content out, write no transcript file of it, and name no transcript in the record.

#### Scenario: A store made public during a run

- **WHEN** a run on a private repository is under way, and the store is made public before the
  run ends
- **THEN** Igor writes the run's ledger row with its cost and outcome, and no transcript and no
  other text of the run, to the state branch
- **AND** the ledger row names no transcript
- **AND** the run's pull request names no transcript

#### Scenario: A store made internal during a run

- **WHEN** a run on a private repository is under way, and its private store is made internal
  before the run ends
- **THEN** Igor writes the run's records without their content, and no transcript

#### Scenario: A visibility read before the write fails

- **WHEN** GitHub does not answer the store's visibility read just before a run's records are
  written
- **THEN** Igor writes the run's records without their content, and no transcript

#### Scenario: An item handed back after the store was made public

- **WHEN** a run on a private repository hands its item back, and the store was made public during
  the run
- **THEN** the record that keeps Igor from taking the item up again, `deferred.json`, holds the
  hand-back without its reason
- **AND** later cycles leave the item alone, as they would had the record held the reason

### Requirement: Withholding content is an exception to rules on records

Where Igor leaves content out of a record, that SHALL be an exception to each requirement that has
the record hold it. For a decision's reason, that is `work-triage`'s *Every decision records its
reason, including skips*. For why a run failed or which files it changed, examples are
`task-execution`'s *A killed worker's failure names the limit it breached*, *A limit does not
destroy what the worker already produced* and *A change is not published under a name that is not
text*.

#### Scenario: A killed run whose content is withheld

- **WHEN** a worker is killed for a limit, and the read just before the run's records are written
  finds a mismatch
- **THEN** the ledger row holds the run's outcome, and neither the reason text nor the names of the
  files the run changed

### Requirement: Visibilities are read again before records are written

Just before Igor writes a run's records, a handed-back item's record, a cycle's triage decisions or
any other content to the `igor-state` branch, it SHALL read again the visibility of the store and of
each repository the content comes from, because any of them can have changed since the cycle read
it. An item's content comes from the item's repository, and from any other that *The guard covers
the repository a run was asked from* adds.

#### Scenario: A store made public while a cycle triages

- **WHEN** a cycle has triaged items of a private and of a public repository, and the store is made
  public before the cycle's triage decisions are written
- **THEN** each decision on the private repository's items is written with the item's id, stage and
  outcome, and without its reason
- **AND** the decisions on the public repository's items are written whole

### Requirement: What a cycle's content is

In the record of a cycle's triage decisions, each decision's reason SHALL count as content, and so
SHALL each failure message that quotes text Igor did not write, such as an error's.

#### Scenario: A failure message in Igor's own words is kept

- **WHEN** a cycle's failure message holds only words Igor wrote and an item's id, and the store is
  made public before the cycle's triage decisions are written
- **THEN** the record of those decisions holds that message

### Requirement: A cycle's failure messages are withheld together

A failure message that *What a cycle's content is* counts as content can quote any repository the
cycle read. So Igor SHALL count it as coming from every repository the role's sources name and every
other whose items or comments the cycle read. Where any one of them is a mismatch, or its read or
the store's is unanswered, the record of the cycle's triage decisions SHALL hold none of those
messages. The cycle's report, which is not on the state branch, SHALL still show them.

#### Scenario: One private repository withholds every failure message

- **WHEN** a cycle read items of a private and of a public repository, its one failure message
  quotes an error met on the public one, and the store is made public before the cycle's triage
  decisions are written
- **THEN** the record of those decisions does not hold the message
- **AND** the cycle's report shows it

#### Scenario: A source whose search failed

- **WHEN** a cycle's search of `acme/web` fails, so that no candidate comes from it, the failure
  message quotes GitHub's error, the store is private, and GitHub does not answer the read of
  `acme/web`'s visibility just before the cycle's triage decisions are written
- **THEN** the record of those decisions does not hold the message

### Requirement: A failed search can quote a repository Igor did not read

A failed search returns no item to show which repository GitHub's error quotes, and that one may be
private. So unless the store is private, Igor SHALL leave the search's failure message out of the
record of the cycle's triage decisions. Wherever the message is left out, for this reason or
another, the record SHALL say that the search failed, and name the source searched, or the
repository searched for items handed to the Igor. The cycle's report SHALL still show the message.

#### Scenario: A failed search recorded in a store that is not private

- **WHEN** the search of a source for `acme/web` fails, its failure message quotes GitHub's error,
  and `acme/web` and the store are public
- **THEN** the record of the cycle's triage decisions says that the search of that source failed, and
  does not hold the message
- **AND** the cycle's report shows the message

#### Scenario: Another failure in a cycle with a failed search

- **WHEN** a cycle's search fails, its triage of an item also fails with a message that quotes an
  error, and the store and every repository the cycle read are public
- **THEN** the record of the cycle's triage decisions holds the message about triage

#### Scenario: A failed search recorded in a private store

- **WHEN** the search of a source for `acme/web` fails, its failure message quotes GitHub's error,
  the store is private, and GitHub answers every visibility read before the cycle's triage decisions
  are written
- **THEN** the record of those decisions holds the message

### Requirement: A mismatch found before a write opens the condition

Where a visibility read just before a write to the state branch finds that an item's own repository
is a mismatch, Igor SHALL open the condition that a skipped candidate of that repository opens. No
other read before a write SHALL open one: not an unanswered read, and not a mismatch of a repository
read only for a comment or a failure message.

#### Scenario: A mismatch found before a run's records are written

- **WHEN** the read just before a run's records are written finds the run's repository private and
  the store public
- **THEN** a condition naming the repository and the store opens

#### Scenario: A mismatch found before a hand-back is written

- **WHEN** the read just before a handed-back item's record is written finds the item's repository
  private and the store public
- **THEN** a condition naming the repository and the store opens

#### Scenario: A mismatch found before triage decisions are written

- **WHEN** the read just before a cycle's triage decisions are written finds an item's repository
  private and the store public
- **THEN** a condition naming the repository and the store opens

#### Scenario: A mismatch of a repository read for a failure message opens nothing

- **WHEN** a cycle's search of the private `acme/billing` fails, so that no candidate comes from it,
  the failure message quotes GitHub's error, and the store is made public before the cycle's triage
  decisions are written
- **THEN** the write leaves the message out, and opens no condition on
  `repo:acme/billing:visibility`

#### Scenario: An unanswered read before a write opens nothing

- **WHEN** GitHub does not answer a visibility read just before a run's records are written
- **THEN** no condition opens

### Requirement: The guard covers the repository a run was asked from

Where a comment in another repository asked for the work on an item, the item's content SHALL count
as coming from the comment's repository too, in each visibility read Igor makes just before it
publishes a pull request or writes to the state branch. A mismatch or an unanswered read of the
comment's repository SHALL make Igor withhold the same things as one of the item's own repository.

#### Scenario: A comment in a private repository asks for work on a public one

- **WHEN** a comment in `acme/billing`, which is private, asks for a run that works `acme/web`,
  which is public, and the store is made public before the run's records are written
- **THEN** Igor writes the run's records without their content, and no transcript
- **AND** no condition on `repo:acme/billing:visibility` opens
- **AND** the run's pull request names no transcript

#### Scenario: A triage decision on an item a private comment asked for

- **WHEN** a comment in `acme/billing`, which is private, asks for work on an item of `acme/web`,
  which is public, and the store is made public before the cycle's triage decisions are written
- **THEN** the decision on that item is written with the item's id, stage and outcome, and without
  its reason

#### Scenario: The comment's repository gives no answer

- **WHEN** GitHub does not answer the read of the comment's repository's visibility just before the
  run's records are written
- **THEN** Igor writes the run's records without their content, and no transcript

### Requirement: A pull request names no transcript its run did not write

A pull request a run publishes SHALL name a transcript path only where a visibility read just
before publishing found no mismatch and was answered. Where the read before the records are
written then withholds the transcript, Igor SHALL remove the path from the pull request's body.

#### Scenario: A pull request from a withheld run names no transcript

- **WHEN** a run's visibility read just before publishing finds a mismatch
- **THEN** its pull request's body names no transcript path

#### Scenario: A read just before publishing is not answered

- **WHEN** GitHub does not answer a run's visibility read just before publishing
- **THEN** its pull request's body names no transcript path

#### Scenario: A repository made private between publishing and the write

- **WHEN** a run on a public repository published its pull request naming a transcript in a
  public store, and the repository is made private before the run's records are written
- **THEN** no transcript is written
- **AND** Igor removes the transcript path from the pull request's body

### Requirement: A transcript path that cannot be removed is reported

Where the edit that removes a transcript path from a pull request's body fails, Igor SHALL leave the
body as it is and SHALL report that the pull request names a transcript that was not written: in the
cycle's report or, for an item a person named with `--claim`, in what that command prints. The
failed edit SHALL NOT change the run's outcome or its records, because a path left in the body shows
none of the run's content.

#### Scenario: GitHub does not take the edit

- **WHEN** a run published its pull request naming a transcript, the read before its records are
  written withholds the transcript, and GitHub does not answer the edit that removes the path
- **THEN** the cycle's report names the pull request and says that the transcript it names was not
  written
- **AND** the run's records are written without their content, with the outcome the run had

#### Scenario: GitHub does not take the edit for an item a person named

- **WHEN** a run that `igor run web --claim` started published its pull request naming a transcript,
  the read before its records are written withholds the transcript, and the edit that removes the
  path fails
- **THEN** the command prints the pull request's URL, and says that the transcript the pull request
  names was not written

### Requirement: What a run's content is

Igor SHALL count as a run's *content* any text the run produced or read: its transcript, the log of
its tool calls, the paths of the files it changed, the commands it ran or was refused, and, in any
record, text that a failure or the worker supplied. A record's structured fields, such as the item's
id, the run's cost, its outcome and its exit code, SHALL NOT count as content.

#### Scenario: Records without content keep their structured fields

- **WHEN** Igor writes a run's records without their content
- **THEN** the records keep the structured fields they hold, such as the item's id, the role, the
  seat, the time, the run's cost, its outcome or its exit code
- **AND** they hold no transcript, no log of the run's tool calls, no path of a changed file, no
  command the worker ran or was refused, and no text of a failure or from the worker

### Requirement: A repository's name is not content

A repository's name SHALL NOT count as content, whether it stands in a visibility condition's row or
in an item's id, because a condition is about a named repository, and a record is about a named item.

#### Scenario: A condition on a public state branch names a private repository

- **WHEN** a mismatch opens a condition on `repo:acme/payroll:visibility`, `acme/payroll` is private
  and the store is public
- **THEN** the condition's row on the state branch names `acme/payroll`

#### Scenario: A withheld run's row keeps its item's id

- **WHEN** Igor writes the ledger row of a run on `acme/payroll#12` without the run's content
- **THEN** the row's item id is `acme/payroll#12`

### Requirement: igor doctor reports a mismatch through the start check

`igor doctor` SHALL report a mismatch by invoking, for each role, the start check of *No start
with a store more visible than a source's repository*, and SHALL NOT re-implement it.

#### Scenario: doctor reports a private source against a public store

- **WHEN** `igor doctor` runs with the role `web`'s App key, and a source of `web` names a private
  repository while the store is public
- **THEN** it reports a finding naming `web`, the repository and the store, and exits non-zero

### Requirement: igor doctor says which comparison it could not make

Where `igor doctor` lacks a role's App key, or GitHub does not answer one of the start check's
reads, each comparison that needs the key or the read SHALL be reported unchecked, as #113's
(`check-a-lore-repository`) *A check that cannot be made is skipped and said, not failed* says. A
mismatch SHALL still be a finding where GitHub answered both reads, or where *At start, another
role's unseen source counts as internal* applies.

#### Scenario: A mismatch beside an unanswered read

- **WHEN** `igor doctor` runs with the role `web`'s App key, the store is public, `web`'s sources
  name `acme/payroll`, which is private, and `acme/web`, whose read GitHub does not answer
- **THEN** it reports the finding for `acme/payroll`, reports `acme/web` as unchecked, and exits
  non-zero

#### Scenario: doctor without the App key

- **WHEN** `igor doctor` runs without the role `web`'s App key
- **THEN** it reports `web`'s visibility check as unchecked, naming the missing key

#### Scenario: doctor cannot read the store's visibility

- **WHEN** `igor doctor` runs with the role `web`'s App key, and GitHub does not answer the read of
  the store's visibility
- **THEN** it reports `web`'s visibility check as unchecked, not as a mismatch

### Requirement: igor doctor names the roles behind each mismatch

Each mismatch `igor doctor` finds SHALL be one finding, naming the store, the repository less
visible than it, and each role whose sources name that repository, whichever role's check found it.

#### Scenario: A check finds another role's private repository

- **WHEN** `igor doctor` runs with the role `web`'s App key, only the role `billing`'s sources name
  the private `acme/billing`, and the store is public
- **THEN** it reports one finding for `acme/billing`, naming `billing` and the store, and not `web`

### Requirement: igor doctor reads visibilities as the role's App

When `igor doctor` invokes a role's start check, it SHALL read each visibility with that role's App
key, as the start check does. This is an exception to #113's (`check-a-lore-repository`) *Setup is reported by one command,
over what configuration alone cannot show* and to #171's (`seat-files`) *A command that takes no
role is a person's*: both have `igor doctor` read a repository's settings with the login of the
person running it.

#### Scenario: doctor's visibility read

- **WHEN** a person runs `igor doctor` with the role `web`'s App key
- **THEN** `web`'s visibility check reads with that key, and not with the person's `gh` login
