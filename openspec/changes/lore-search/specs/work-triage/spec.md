## ADDED Requirements

### Requirement: A flagged run that stops on a question puts a flagged hold on its item

Each flagged run (`task-execution`) that stops on a question it could not settle SHALL start a
*flagged hold* of its own, identified by its ledger row that carries the flagged mark and whose `reason` begins `needs a
person`,
whether or not its question was kept. The item SHALL be *flagged-held* while any of its flagged holds is open, whatever else its handoff
carries, even a cure key (`stuck-conditions`).

#### Scenario: A reply does not rerun a flagged item

- **WHEN** a flagged run stopped on a question and handed the item back
- **AND** someone other than the Igor then comments on the item, and the item is unchanged
- **THEN** it is not worked again

#### Scenario: A cure key does not release a flagged-held item

- **WHEN** a flagged run stopped on a question, and its handoff also carries a cure key
- **THEN** the item stays flagged-held until it is released

#### Scenario: A later flagged hold of the same item is independent

- **WHEN** a flagged hold of an item was released, and a later flagged run puts a new one on it
- **THEN** the item is flagged-held by the new flagged hold, whatever the earlier one's rows say

### Requirement: Nothing starts or posts on a flagged-held item until it is released

While an item is flagged-held, no run SHALL start on it and the Igor SHALL post nothing on it,
whatever rule would start the run or make the post, until all its open flagged holds are released
as *A flagged hold is released only by the operator or a writer's edit* sets out, since a run
could meet the question the item is held for and a post could answer it. This is an exception to
each rule, here or in another change, that starts a run or makes a post on an item; the scenarios
name some.

#### Scenario: A mention on a flagged-held item starts no answer-only run

- **WHEN** someone with write access mentions the Igor on a flagged-held item
- **THEN** no answer-only run starts on it until the item is released

#### Scenario: A read due on a flagged-held item's pull request waits for the release

- **WHEN** #150 has made a consistency read due on an Igor's open pull request whose item is
  flagged-held
- **THEN** no cycle starts that read until the item is released

#### Scenario: An Igor's unmergeable pull request on a flagged-held item is not brought up to date

- **WHEN** an Igor's pull request on a flagged-held item no longer merges into its base
- **THEN** no worker runs to bring it up to date until the item is released, though
  `task-execution`'s *A published artifact is kept mergeable* would start one

#### Scenario: A writer's reply does not restart a flagged-held item

- **WHEN** someone with write access replies on a flagged-held item
- **THEN** no run starts on it, since a reply releases no flagged hold, though *An item handed
  back is not re-worked until something answers* counts the reply as an answer

#### Scenario: An edit without write access does not restart a flagged-held item

- **WHEN** the item's author, who has no write access to its repository, retitles a flagged-held
  item
- **THEN** no run starts on it

### Requirement: No early start bypasses the flagged-hold check

A rule that lets a run on an item start sooner than its other gates allow, such as #140's bypass
of the deferral gate for a mention, SHALL NOT let it start while the item is flagged-held.

#### Scenario: A deferred item's early start waits for the release

- **WHEN** a flagged-held item is also deferred, and a rule would start its run before the
  deferral ends
- **THEN** no run starts on it until the item is released

### Requirement: A mention on a flagged-held item gets no reply

A mention on a flagged-held item SHALL wait with no reply until the hold is released, and then be
answered. `directed-interaction`'s *Some held causes get no reply* already gives no reply for a
hold on a single item, and a flagged hold is one.

#### Scenario: A mention on a flagged-held public item waits in silence

- **WHEN** someone with write access mentions the Igor on a flagged-held issue in a public
  repository
- **THEN** nothing is posted on the issue for the mention while the hold stands
- **AND** once the item is released, the mention is answered

### Requirement: A flagged-held item is not directed through its holder field

Setting a flagged-held item's holder field to name an Igor SHALL NOT direct it while the hold
stands, an exception to `work-claiming`'s *A person can direct an Igor through the holder field*.
Where a writer sets it so, that edit requests a release. A process of the role whose hold it is
completes the release by deleting the hold's files and clearing its entry, and only then does the
Igor that the field names claim the item as directed.

#### Scenario: A triager's label does not start a flagged-held item

- **WHEN** someone with triage but not write access adds the label `igor:reviewer`, the holder
  field on GitHub, to a flagged-held issue
- **THEN** the Igor neither claims nor works it, and it stays flagged-held

#### Scenario: A writer's label on a flagged-held item is claimed once released

- **WHEN** someone with write access adds the label `igor:reviewer` to a flagged-held issue
- **THEN** a `release requested` row is appended, and the Igor claims the issue only once that
  release completes

### Requirement: Only a flagged run's row carries the flagged mark

A flagged run's ledger row, the row that records its end, SHALL carry `flagged: true`, which no
unflagged run's row SHALL carry. A row without it SHALL start no flagged hold, whatever its
`reason` says; one with it starts a hold only as *A flagged run that stops on a question puts a
flagged hold on its item* says.

#### Scenario: An unflagged row reading needs a person starts no hold

- **WHEN** an unflagged run's ledger row has a `reason` beginning `needs a person`
- **THEN** its item is not flagged-held, and a reply re-works it as any handed-back item

### Requirement: Whether an item is flagged-held is read from the ledger

A flagged hold SHALL be open while its `needs a person` row has no `released` row naming it. The Igor SHALL read this from the execution ledger, and while any ledger file cannot be read it
SHALL count every item as flagged-held. An item SHALL stay flagged-held whatever becomes of its
flagged-hold record: missing, unreadable, or dropped to keep within a limit on
items, as PR #290's *The record of deferrals has a limit of 500 items* drops the oldest deferral.

#### Scenario: A flagged-held item's lost record leaves it flagged-held

- **WHEN** the item's flagged-hold record is missing, unreadable, or was dropped to keep within
  a limit on items
- **THEN** the item stays flagged-held, since its `needs a person` row has no `released` row

#### Scenario: An unreadable ledger file holds every item

- **WHEN** one of the execution ledger's files cannot be read
- **THEN** every item counts as flagged-held until it can, including items with no flagged row

#### Scenario: A requested release is not a release

- **WHEN** an item's latest ledger row is `release requested` and its flagged-hold record is lost
- **THEN** the item stays flagged-held

### Requirement: Losing the state branch loses its flagged holds

The state branch SHALL be the only place a flagged hold is kept open, in its ledger rows and its
flagged-hold records alike, so deleting that branch releases every flagged hold it recorded, an
exception to `work-discovery`'s *State is a cache and correctness never depends on it*. A ledger
file that is present but cannot be read still holds every item, as *Whether an item is
flagged-held is read from the ledger* sets out.

#### Scenario: A deleted state branch frees its flagged-held items

- **WHEN** the state branch is deleted while an item is flagged-held
- **THEN** the item is no longer flagged-held, and its question file stays on the host as a file
  no entry names

### Requirement: The flagged-hold record has one entry per flagged hold

The item's *flagged-hold record* on the state branch SHALL hold one *entry* per flagged hold,
naming the state-directory id (`graceful-handoff`) of the directory its run keeps files in, the
random `<name>` of its question file, and its process: a serving process by its start id
(`one-process-per-role`), or an `igor run` by its run id (`pinned-skills`). It SHALL name no host.

#### Scenario: Two flagged holds on one state directory have an entry each

- **WHEN** two flagged holds of the item were kept in state directory S
- **THEN** the record has an entry for each, each naming S's id and its own question file
- **AND** neither entry names the host S is on

### Requirement: A run adds its entry before it writes a file

A run SHALL add its flagged hold's entry before it writes any file under `flagged-questions`, and
add it again where the record has lost it by the time the run appends its `needs a person` row.
That row SHALL name the same state-directory id and question file name as the entry.

#### Scenario: A keep adds its entry before writing a file

- **WHEN** a flagged run keeps its question in state directory S
- **THEN** the record holds its entry before any of its files is written in S

#### Scenario: A run whose entry a lost record dropped adds it again

- **WHEN** a flagged run added its entry and wrote its files, and the record is then lost and
  rebuilt without that entry
- **THEN** the run adds its entry again before it appends its `needs a person` row

### Requirement: A lost flagged-hold record is rebuilt from the ledger

Where the record is lost, any process SHALL rebuild it with an open entry for each `needs a
person` row that has no `released` row and names a state-directory id, naming that id and file
name, and keep any entry written since the loss.

#### Scenario: A lost flagged-hold record is rebuilt from the ledger

- **WHEN** two flagged holds of an item are open and the record is lost
- **THEN** a process rebuilds it with an open entry for each, from the id each row names
- **AND** the item stays flagged-held throughout

#### Scenario: An entry written after the loss survives the rebuild

- **WHEN** the record is lost, a flagged run then adds its entry, and a process then rebuilds the
  record before that run appends its `needs a person` row
- **THEN** the rebuilt record still holds that run's entry

### Requirement: A run with no readable state-directory id keeps no file

A flagged run with no readable state-directory id SHALL write no file and add no entry; its row
SHALL read `needs a person, question not kept` and name no id.

#### Scenario: A flagged run with no state-directory id keeps nothing

- **WHEN** a flagged run stops on a question and no state-directory id can be read
- **THEN** it writes no file under `flagged-questions` and adds no entry to the record
- **AND** its ledger row reads `needs a person, question not kept` and names no id

#### Scenario: A flagged hold with no entry opens the mismatch notice

- **WHEN** a flagged run with no readable state-directory id appends `needs a person, question not
  kept`
- **THEN** a process comparing the record with the ledger opens the `hold mismatch` notice

### Requirement: A hold that names no state directory is released on request

Where a `needs a person` row names no state-directory id, so its hold has no entry and no files,
a process SHALL append its `released` row when it sees a `release requested` row covering
it, and `igor release` SHALL append it when it names the item, on any host, since no delete is needed.

#### Scenario: A writer's edit releases a hold with no state-directory id

- **WHEN** a flagged run with no readable state-directory id held an item, and someone with write
  access then edits the item
- **THEN** a process appends the `release requested` row and then the hold's `released` row, and
  the item is no longer flagged-held

#### Scenario: igor release releases a hold with no state-directory id

- **WHEN** a flagged run with no readable state-directory id held an item, and the operator runs
  `igor release` for that item on a host other than the run's, as this hold allows
- **THEN** it appends the hold's `released` row and deletes nothing, and the item is no longer
  flagged-held


### Requirement: A flagged hold is released only by the operator or a writer's edit

A flagged-held item's release SHALL start only from `igor release` naming the item, from
`igor release --batch`, or from an attributable edit to the item by someone with write access to its
repository. A relabel and a change of assignee or claim holder are such edits. By `lore-firing`'s
rule, no bot has write access, the Igor's own included. No other edit, reply or review SHALL
start a release, not even a decisive review (an approval or change request), which by PR #150
answers a handoff.

#### Scenario: The operator releases a flagged-held item on the host

- **WHEN** a flagged-held item's one entry names the operator's state directory
- **AND** the operator runs `igor release` for that item on the Igor's host
- **THEN** the item is worked again, whether or not any edit can be attributed

#### Scenario: An edit by someone with write access releases a flagged item

- **WHEN** someone with write access to the item's repository relabels or edits a flagged-held
  item, where the edit can be attributed
- **THEN** it is worked again once its flagged holds are released

#### Scenario: An edit without write access leaves an item flagged-held

- **WHEN** the item's author, who has no write access to its repository, edits a flagged-held item
- **THEN** it is not worked again

#### Scenario: An item's original text is not an edit

- **WHEN** a person with write access wrote a flagged-held item's body, and no one has edited it
  since
- **AND** the body's edit history holds one node, for the original text, naming that person as
  its editor
- **THEN** that node starts no release

#### Scenario: An edit to a Linear item starts no release

- **WHEN** someone edits a flagged-held Linear issue
- **THEN** that edit starts no release, since the Igor reads no Linear user's write access, and
  only `igor release`, naming the item or with `--batch`, releases it

#### Scenario: The Igor's own relabel starts no release

- **WHEN** the Igor gives back its claim on a flagged-held GitHub item, removing its `igor:<role>`
  label
- **THEN** that relabel, by the Igor's bot, starts no release, and the item stays flagged-held

### Requirement: No stop releases a flagged hold

No stop, as `work-claiming` defines one, SHALL release a flagged hold. Nor SHALL removing the
`igor:<role>` label of the Igor that holds the item, whoever removes it and whether or not that stops
a run. A writer's removal of the label is an edit, so this is an exception to *A flagged hold is
released only by the operator or a writer's edit*.

#### Scenario: A writer's removal of the Igor's label does not release a flagged-held item

- **WHEN** the `reviewer` Igor flagged-held an issue and has no run at work on it, and someone with
  write access removes `igor:reviewer` from it, which is then no stop
- **THEN** the item stays flagged-held

### Requirement: A condition's stop still lets a flagged run start its hold

Where #228's *A stop ends the runs under way in its scope, unpublished, and they start over* ends a
flagged run after the run handed back its question, the run SHALL still write its ledger row and
start its flagged hold, an exception to #228's requirement.

#### Scenario: A condition's stop after a flagged question still holds the item

- **WHEN** a flagged run has handed back its question, and #228's stop on a condition ends it
  before it writes its ledger row
- **THEN** it writes that row, and the item is flagged-held rather than taken again as a new run

### Requirement: A released item is a candidate again whatever the watermark says

Once an item's last open flagged hold is released, that release SHALL count as the answer *An
item handed back is not re-worked until something answers* waits for, an exception to its list of
answers. The item SHALL be a candidate in each later cycle until one triages it with no flagged
hold open, whatever the watermark says, as `work-discovery`'s *Watermarks reduce reconsideration
without governing it* allows, since a release moves no `updatedAt`.

#### Scenario: An item released on the host is worked again

- **WHEN** a flagged-held item's watermark has passed it, and the operator runs `igor release
  backend github/acme/api/12`, naming the role whose Igor holds the item and the item, which
  changes nothing on the tracker
- **THEN** the next cycle triages the item

### Requirement: A writer's edit requests a release of the earlier flagged holds

A process of the role that sees an attributable edit by a writer, as *A flagged hold is released
only by the operator or a writer's edit* reads one, SHALL append one `release requested` row for it
unless one is recorded. The row covers the flagged holds whose `needs a person` rows came before
the edit, and is of a kind that is not a run (`stuck-conditions`), so readers counting runs skip
it. How an edit's author is read is #141's rule (`defer-a-closed-pull-request`).

#### Scenario: A process on the directory deletes on a release another process saw

- **WHEN** an `igor run` kept a flagged hold in state directory S, and the role's serving process,
  on another state directory, sees an attributable edit by a writer
- **THEN** the serving process appends a `release requested` row, and the item stays flagged-held
- **AND** the next `igor run` with state directory S deletes the hold's files, clears its entry and
  appends its `released` row

#### Scenario: An entry is not cleared while its run is part-way

- **WHEN** a release is requested before a flagged run that has added its entry appends its `needs
  a person` row
- **THEN** that request does not cover the flagged hold the run then starts

### Requirement: A flagged hold is released by deleting its files and clearing its entry

A process SHALL clear a flagged hold's entry only once its `needs a person` row exists, or its run
is gone part-way (*A run gone part-way is cleaned up without a request*), and only after it has itself deleted the hold's files: its session-log copies and then its named
question file, or for a hold whose question was not kept its copies alone. A
name that is not one path component of the random form the Igor writes SHALL be refused, as a
refused delete.

#### Scenario: A release by an edit deletes the item's files

- **WHEN** a flagged-held item's question file and session logs are under `flagged-questions`, and
  its release is requested
- **THEN** the Igor deletes the session logs and then the question file before the item is worked
  again

#### Scenario: A question file name not of the random form is refused

- **WHEN** an entry names a question file whose name is not one path component of the random form
- **THEN** no file is deleted, the entry stays open, and the delete counts as refused

### Requirement: An absent named file keeps its entry open

Where the question file an entry names is absent, no process SHALL clear that entry; only the
operator's `igor release --files-gone` or `--batch` does. The exceptions are a hold whose question was not kept, cleared
once its session-log copies are deleted, and a run gone part-way.

#### Scenario: A copied state directory that finds nothing releases nothing

- **WHEN** state directory S is copied before a question file is written in S, and a release of
  the item is requested
- **THEN** a process on the copy finds no named file and clears nothing

#### Scenario: A crash after deleting the named file leaves the entry to the operator

- **WHEN** a process deleted a hold's named file and crashed before clearing its entry
- **THEN** no process clears the entry, the `hold mismatch` notice opens, and `igor release
  backend github/acme/api/12 --files-gone` clears that item's entry

#### Scenario: Log copies from a question that was not kept are released

- **WHEN** a flagged run's question file could not be written, but a session-log copy was moved
  under `flagged-questions` in S
- **THEN** a release deletes that copy and so clears the entry

### Requirement: A released row is appended after re-reading the record

After clearing an entry, the process SHALL read the record again and, where the entry is cleared
and no `released` row names its hold, append one, of a row kind that is not a run, as `stuck-conditions` defines row kinds. Any process that finds a cleared entry with no
`released` row SHALL do the same. A hold SHALL be released once that row exists.

#### Scenario: A missed released row is appended by any process

- **WHEN** a process cleared an entry and stopped before appending its `released` row
- **THEN** the next process that finds the cleared entry with no `released` row appends it

#### Scenario: Two flagged holds of one item are released one at a time

- **WHEN** flagged holds of one item have entries naming state directories S1 and S2, a release is
  requested, and only the process on S1 has acted
- **THEN** S1's hold has its `released` row, S2's has none, and the item stays flagged-held

### Requirement: A process acts only in its own state directory

Once a release covering a flagged hold is requested, a process whose state directory has the
hold's id SHALL act for it there: the serving process at the start of each cycle, an `igor run` at
its start. No process and no `igor release` SHALL delete in a state directory other than its own.

#### Scenario: The next igor run on a directory finishes its release

- **WHEN** an `igor run` that has exited kept a flagged hold in state directory D, its release is
  requested, and a later `igor run` starts with D
- **THEN** at its start it deletes the hold's files in D and clears its entry

### Requirement: A run gone part-way is cleaned up without a request

A process SHALL count an entry's process *gone* when it is an earlier serving process of the role,
or an `igor run` whose run lock (`pinned-skills`) it can take. For an entry naming its own
directory whose process is gone with no `needs a person` row, it SHALL delete that run's files
there, logs first, and clear the entry, appending no `released` row.

#### Scenario: A run gone part-way leaves nothing behind

- **WHEN** an `igor run` in state directory S added an entry and wrote its session-log copy, then
  was killed before appending its `needs a person` row
- **AND** the role's serving process uses S
- **THEN** at the start of its next cycle the serving process deletes the copy and clears the
  entry, and no `released` row is appended

#### Scenario: A live igor run's entry is left alone

- **WHEN** an `igor run` that still holds its run lock has added an entry and not yet appended its
  row
- **THEN** no other process deletes its files or clears its entry

### Requirement: A refused delete keeps the flagged hold open

Where a delete is refused, the process or `igor release` SHALL leave every file it has not deleted,
clear nothing and append no row, so the hold stays open. `igor release` SHALL say that it failed
and that the path is in the Igor's log on the host, and a process SHALL retry the delete on every
later cycle.

#### Scenario: A refused delete keeps the item flagged-held

- **WHEN** the operator runs `igor release` for a flagged-held item, and a worker running as the
  Igor's user has replaced a session-log copy with a symbolic link
- **THEN** `igor release` deletes nothing through the link, keeps the question file, and says it
  failed and that the path is in the Igor's log
- **AND** the entry stays open, no `released` row is appended, and the item is not worked again

#### Scenario: A refused delete on a requested release is retried and noticed once

- **WHEN** a requested release's delete is refused on two cycles in a row
- **THEN** the process tries the delete again on each cycle, opens the `release stuck` notice
  once, and appends no `released` row until the deletes succeed

### Requirement: igor release names its directory and those left to clear

`igor release` SHALL print the id of the state directory it runs against, act for each of the
item's flagged holds whose entry names that id, and, until each hold is released, name the ids of
the state directories whose entries remain.

#### Scenario: igor release names the state directories still to clear

- **WHEN** a flagged-held item has entries naming S1 and S2, and the operator runs `igor release`
  against S1, whose deletes succeed
- **THEN** it prints S1's id, S1's hold is released, the item stays flagged-held, and it names S2's
  id as still holding files

### Requirement: igor release acts as the App of the role holding the item

`igor release` SHALL take as its first argument the role whose Igor holds the item, as `igor run`
takes its role, and SHALL read and write the state branch as that role's App, with the credentials
`igor run` uses for that role, never a person's `gh` login.

#### Scenario: igor release writes as the role's App

- **WHEN** the operator runs `igor release backend github/acme/api/12` on a host whose service user
  has no `gh` login
- **THEN** `backend`'s App writes the hold's `released` row to the state branch

### Requirement: igor release's flags clear what no file holds

With `--files-gone`, which the operator passes after checking that no state directory with the id
still holds the hold's files, `igor release` SHALL clear an entry whose named file is absent, deleting nothing. With
`--delete-unnamed` it SHALL delete the item's files in its own directory that no open entry names.

#### Scenario: igor release drops an entry whose named file is gone

- **WHEN** an entry names a question file no state directory with its id holds
- **THEN** no process clears that entry, and `igor release backend github/acme/api/12 --files-gone` clears that item's entry without
  deleting anything

#### Scenario: A file no entry names is deleted on the operator's flag

- **WHEN** state directory S holds an item's session-log copies that no open entry names
- **AND** the operator runs `igor release backend github/acme/api/12 --delete-unnamed` on S's host
- **THEN** it deletes those files in S and no file an open entry names, and nothing outside S

### Requirement: A batch release takes only holds with no question file to read

`igor release --batch` SHALL release only holds that leave no question file to read: without
`--directory`, the entries naming its state directory's id whose named file and log copies are all
absent from that directory, other than holds whose question was not kept, released by naming the item; with `--directory <id>`, every entry naming that id, whose directory
the operator states no longer exists. A batch SHALL clear entries, append `released` rows and delete nothing.

#### Scenario: A batch release leaves out a flagged hold whose question file exists

- **WHEN** the operator runs `igor release backend --batch --directory S` for a state directory S that no
  longer exists, whose id two entries name
- **AND** state directory T holds the question file of a third hold, whose entry names T, so
  `--directory S` does not reach it
- **THEN** the batch clears the two entries and appends their `released` rows, deleting nothing
- **AND** the third hold is released only by `igor release` naming its item

#### Scenario: A batch by cause leaves out a hold whose log copies remain

- **WHEN** two entries naming T's id have question files absent from T, and a log copy of the
  first remains in T
- **THEN** `igor release backend --batch` with no `--directory`, run against T, releases only the second, since a log copy of the first remains

### Requirement: A requested release that cannot finish opens a notice

A requested release SHALL be *stuck* for a hold when its delete is refused, or when the role's
serving process runs and the entry names a state directory other than that process's. A hold an
`igor run` made in another state directory stays stuck until an `igor run` using that directory
finishes the release. The process finding it so SHALL open the `release stuck` notice, its log
naming the item and ids and telling the operator to run `igor release` on that directory's host.

#### Scenario: A release whose directory no serving process uses waits for the operator

- **WHEN** a release is requested for a hold whose entry names state directory S, and the role's
  serving process now runs with state directory T
- **THEN** no process deletes in S, the item stays flagged-held, and the serving process opens the
  `release stuck` notice
- **AND** its log line for the notice names the item and S's id and holds no question, category, path or host name; the operator finds S's host by its id, which `igor release` prints on each host

### Requirement: Any mismatch between the record and the files opens a notice

Each process SHALL compare the flagged-hold record with its own state directory each cycle, and
the record with the ledger, and SHALL open the `hold mismatch` notice, its log naming the item, the
id and what it found, on any of these: an open entry naming that directory's id whose `needs a
person` row exists and whose named file is absent there, unless its question was not kept; a file
under `flagged-questions` no open entry names; or an open `needs a person` row with no entry.

#### Scenario: A file no entry names opens the mismatch notice

- **WHEN** state directory S holds a session-log copy or question file that no open entry names,
  as after a copy of S released its hold
- **THEN** a process on S opens the `hold mismatch` notice, its log naming the item, S's id and
  that it found files no entry names, and nothing of the item on any branch
