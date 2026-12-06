## ADDED Requirements

### Requirement: A notice is listed beside the conditions but stops nothing

A *notice* SHALL be listed by `igor conditions` (#82) beside the stuck conditions without being one:
none of the requirements for stuck conditions applies to it. It SHALL open on its first occurrence, stop nothing, and stay
open while any item it was opened for is still affected, clearing only when none is.

#### Scenario: A notice opens on its first occurrence

- **WHEN** the Igor cannot write a flagged run's question file for the first time
- **THEN** the `question not kept` notice opens at once
- **AND** the role goes on taking new items

#### Scenario: A notice stops no scope however often it recurs

- **WHEN** a requested release's delete is refused on many cycles
- **THEN** the `release stuck` notice stays open, and the role goes on taking new items

#### Scenario: A probe does not clear a notice

- **WHEN** the `release stuck` notice is open for one item
- **AND** the role works another item, whose run neither fails to keep a question nor leaves a
  release stuck
- **THEN** the notice stays open

#### Scenario: A notice clears when no item is affected

- **WHEN** the `release stuck` notice is open for two items, and one of them is released
- **THEN** the notice stays open, and the Igor's log lists the other
- **AND** once the other is released too, the notice clears

### Requirement: There are three notices

The notices SHALL be `question not kept` (`graceful-handoff`), whose item is affected while a hold
whose question was not kept holds it, unless an `igor run`, which keeps no question, made that
hold's entry and the entry names its state-directory id; `release stuck` (`work-triage`), whose item is affected while its requested release
is stuck; and `hold mismatch` (`work-triage`), whose item is affected while its flagged-hold
record, the ledger and a state directory's files disagree.

#### Scenario: An igor run's hold opens no question-not-kept notice

- **WHEN** a flagged run under `igor run` with a readable state-directory id stops on a question
- **THEN** its item is flagged-held, its hold's entry names that id, and the `question not kept`
  notice does not count it

### Requirement: A notice is rebuilt each cycle and kept nowhere

A notice SHALL have no stored record. Each process SHALL rebuild it each cycle from the ledger,
the flagged-hold records, the state-directory id in the role's serving record on the state branch
(#242), and its own state
directory with its `refused-paths` file, and write nothing of it to a branch; `igor conditions`
SHALL rebuild it the same way from the state directory it resolves, writing nothing. A notice found in one host's state
directory is listed only on that host.

#### Scenario: A notice found on one host is listed there

- **WHEN** a process on host A finds a file in its state directory that no open entry names
- **THEN** `igor conditions` run on host A lists the `hold mismatch` notice, and nothing about it
  is written to the state branch

#### Scenario: A refused delete is listed from the state directory's file

- **WHEN** the serving process's delete of a flagged hold's file in state directory S was refused,
  which keeps the hold open
- **THEN** `igor conditions` run as the service user on S's host lists the `release stuck` notice,
  read from S's `refused-paths` file

#### Scenario: A release stuck on another state directory is listed from any host

- **WHEN** a release is requested for a hold whose entry names state directory S, and the role's
  serving record holds the state-directory id of another directory, T
- **THEN** `igor conditions` run on any host lists the `release stuck` notice

### Requirement: The Igor's log names the items that keep a notice open

The Igor's own log on its host SHALL list the items that keep each notice open, each time that list
changes, and name with each notice its runbook section in `docs/deployment.md`.

#### Scenario: A notice names its runbook in the log

- **WHEN** the `hold mismatch` notice opens
- **THEN** the Igor's log names the item, and the section of the deployment guide that is the
  notice's runbook

### Requirement: Each notice has a runbook

For each notice, `docs/deployment.md` SHALL say what it means; where to look, naming those of the
following that apply to it: the files under `flagged-questions/<tracker>/<repo>/<item>/`, the
`refused-paths` file in the state directory, and the Igor's log on the host; and the exact `igor release` command, with any flag, that clears it.

#### Scenario: A notice's runbook gives the command that clears it

- **WHEN** an operator opens the runbook section a notice names
- **THEN** it gives the `igor release` command, with its flags, that clears that notice

### Requirement: igor conditions names the role whose ledger it reads

`igor conditions` SHALL take a role as its first argument, as `igor release` does, and read that
role's ledger and flagged-hold records as the role's App, with the credentials `igor run` uses for
it. It then needs no `gh` login, so the operator can run it as the service user, whose state
directory it resolves, and it lists the notices rebuilt from that directory.

#### Scenario: igor conditions run as the service user lists a notice from its state directory

- **WHEN** the operator runs `igor conditions backend` on the Igor's host as the service user, and
  that user's state directory holds a file no open entry names
- **THEN** it reads `backend`'s ledger as `backend`'s App and lists the `hold mismatch` notice

### Requirement: igor conditions lists a notice as stopping nothing

`igor conditions` SHALL list each open notice once, with no scope, count or probe time, saying
that it stops nothing and clears when no item is affected, naming its runbook section and no item.
Where the ledger or a flagged-hold record a notice is rebuilt from cannot be read, it SHALL say so
in place of the notices rebuilt from it.

#### Scenario: A notice says it stops nothing and names no item

- **WHEN** the `release stuck` notice is open for one item
- **THEN** `igor conditions` lists it with no scope, count or probe time, says it stops nothing and
  clears when no item is affected, names its runbook section, and names no item

#### Scenario: An unreadable ledger is reported with the notices

- **WHEN** the ledger the notices are rebuilt from cannot be read
- **THEN** `igor conditions` says the ledger cannot be read, in place of the notices rebuilt from it
