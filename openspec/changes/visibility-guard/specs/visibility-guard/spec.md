## Purpose

Keep a repository's content out of a more visible lore store: Igor never works a repository less
visible than its lore store, and never writes such a repository's content to the store's state
branch. The guard compares visibility levels, not who may read each repository.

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

Each cycle Igor SHALL read the visibility of the store, of each repository a candidate of that
cycle comes from, and of each repository with an open visibility condition. A candidate's
repository is the code-host repository its run would work: a GitHub item's own, not its
source's.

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

### Requirement: A candidate from a less visible repository is skipped

A candidate whose repository and the store are a mismatch SHALL be skipped before triage and any
claim: Igor posts nothing on it, runs no model step on it, and writes no record of it but its
repository's condition.

#### Scenario: A skipped candidate leaves no record but the condition

- **WHEN** a candidate is skipped for a mismatch
- **THEN** no triage decision, claim, transcript or other record of it is written
- **AND** the only row the skip writes is its repository's condition, and only where the skip
  opens that condition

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

A visibility condition SHALL clear when `igor run` or `igor serve` starts, passes the start check of
*No start with a store more visible than a source's repository*, loads every role's file, and finds
that no role has the source that returned the item that opened the condition. The same holds where
no source returned that item. This is an exception to #171's *A read-cleared condition opens on a
failing read and clears on a passing one*.

#### Scenario: The source is removed

- **WHEN** an item of `acme/payroll` that a source of `web` returned opened the condition on
  `repo:acme/payroll:visibility`, that source is then removed from `web`, and `igor serve web`
  starts again with every role's file loading
- **THEN** the condition clears

#### Scenario: An item a person named

- **WHEN** an item that `igor run web --claim` named, and no source returned, opened a visibility
  condition, and `igor serve web` then starts with every role's file loading
- **THEN** the condition clears

#### Scenario: A restart with the source in place clears nothing

- **WHEN** an item of `acme/payroll` that a source of `web` returned opened the condition on
  `repo:acme/payroll:visibility`, and `igor serve web` starts again with that source unchanged
- **THEN** the start does not clear the condition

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
SHALL NOT open or clear the visibility condition, except that a 404 clears it where *A gone
repository's visibility condition clears* says so. It SHALL hold each such candidate's source
watermark back, as an untriaged candidate's is. The cycle's report SHALL say which read failed.

#### Scenario: A visibility read GitHub does not answer

- **WHEN** at a cycle GitHub does not answer the visibility read of `acme/web`
- **THEN** Igor works none of `acme/web`'s candidates in that cycle, opens no condition, and
  says in the cycle's report that the read failed

#### Scenario: An unanswered store read leaves every candidate unworked

- **WHEN** at a cycle GitHub does not answer the store's visibility read
- **THEN** Igor works no candidate in that cycle, from any repository
- **AND** at the next cycle whose store read is answered, those candidates are considered again, though
  none of them was updated

### Requirement: A read that returns no visibility is unanswered

Igor SHALL count a visibility read as unanswered whenever it returns no visibility, whatever the
reason, such as an outage, a refusal or a 404. The start check's reads are the exception:
*At start, a store of unknown visibility counts as public*, *At start, another role's unseen source
counts as internal* and, for any other read, #82's rules for a failed start check say what
the process does.

#### Scenario: An unanswered read leaves an open condition open

- **WHEN** a condition on `repo:acme/web:visibility` is open, and at a cycle the visibility read of
  `acme/web` gets a server error
- **THEN** the condition stays open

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
reason, including skips*. For a run's reason or the files it changed, it is `task-execution`'s *A
killed worker's failure names the limit it breached*, *A limit does not destroy what the worker
already produced* and *A change is not published under a name that is not text*.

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
  message quotes GitHub's error, and GitHub does not answer the read of `acme/web`'s visibility
  just before the cycle's triage decisions are written
- **THEN** the record of those decisions does not hold the message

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

### Requirement: igor doctor reports a mismatch through the start check

`igor doctor` SHALL report a mismatch by invoking, for each role, the start check of *No start
with a store more visible than a source's repository*, and SHALL NOT re-implement it. Where `doctor`
lacks a role's App key, or GitHub does not answer one of the check's reads, that role's check SHALL
be reported unchecked, as #113's (`check-a-lore-repository`) *A check that cannot be made is
skipped and said, not failed* says.

#### Scenario: doctor reports a private source against a public store

- **WHEN** `igor doctor` runs with the role `web`'s App key, and a source of `web` names a private
  repository while the store is public
- **THEN** it reports a finding naming `web`, the repository and the store, and exits non-zero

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
