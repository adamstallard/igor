## ADDED Requirements

### Requirement: A notice is listed beside the conditions but stops nothing

A *notice*, a fault worth an operator's look that stops nothing, SHALL be listed by `igor
conditions <role>` beside the stuck conditions that `igor conditions` lists under #82, the change
that adds the command, without being a stuck condition:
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

A notice SHALL have no stored record. Each process of the role SHALL rebuild it each cycle from
the ledger, the flagged-hold records, the state-directory id in the role's serving record on the
state branch (#242), and its own state directory with the `refused-paths` file there, which lists
each move or delete refused there (`graceful-handoff`), and write nothing of it to a branch.

#### Scenario: A refused delete is listed from the state directory's file

- **WHEN** a release of a `backend` flagged hold is requested, and the serving process's delete of
  the hold's file in its state directory S is refused, which keeps the hold open
- **THEN** `igor conditions backend` run as the service user on S's host lists the `release stuck`
  notice for that release, read from S's `refused-paths` file

#### Scenario: A release stuck on another state directory is listed from any host

- **WHEN** a release is requested, by `igor release` or a writer's edit, for a `backend` hold
  whose entry names state directory S, and the role's serving record holds the state-directory id
  of another directory, T
- **THEN** `igor conditions backend` run on any host lists the `release stuck` notice, rebuilt from
  the state branch's records

### Requirement: igor conditions rebuilds a notice from its own host's state directory

`igor conditions <role>` SHALL rebuild a notice as a process does, from the state directory it
resolves, writing nothing, so a notice found in one host's state directory is listed only on that
host.

#### Scenario: A notice found on one host is listed there

- **WHEN** a process of the role `backend` on host A finds a file in its state directory that no
  open flagged-hold entry names
- **THEN** `igor conditions backend` run on host A as the service user lists the `hold mismatch`
  notice, and nothing about it is written to the state branch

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

Given a role as its first argument, as `igor release` takes one, `igor conditions` SHALL list that
role's notices, reading its ledger and flagged-hold records as the role's App with the credentials
`igor run` uses for it, and the state directory of the user who runs it. The operator can then run
it as the service user, which has no `gh` login, to list the notices from the service's state
directory.

#### Scenario: igor conditions run as the service user lists a notice from its state directory

- **WHEN** the operator runs `igor conditions backend` on the Igor's host as the service user, and
  that user's state directory holds a file no open entry names
- **THEN** it reads `backend`'s ledger as `backend`'s App and lists the `hold mismatch` notice

### Requirement: igor conditions with no role lists no notice

Given no role, `igor conditions` SHALL list the conditions as #82 has it, list no notice, and say
that notices are listed only for a named role.

#### Scenario: igor conditions with no role lists no notice

- **WHEN** the operator runs `igor conditions` with no argument while the `release stuck` notice
  is open for an item of `backend`
- **THEN** it lists the open conditions as #82 has it, lists no notice, and says that notices are
  listed by `igor conditions <role>`

### Requirement: igor conditions lists a notice as stopping nothing

`igor conditions <role>` SHALL list each open notice once, with none of the scope, count and probe
time #82 lists for a condition, saying that it stops nothing and clears when no item is affected,
naming its runbook section and no item. Where the ledger or a flagged-hold record cannot be read,
it SHALL say so in place of every notice rebuilt from it, which for the ledger is all three.

#### Scenario: A notice says it stops nothing and names no item

- **WHEN** the `release stuck` notice is open for one item of `backend`
- **THEN** `igor conditions backend` lists it with no scope, count or probe time, says it stops nothing and
  clears when no item is affected, names its runbook section, and names no item

#### Scenario: An unreadable ledger is reported with the notices

- **WHEN** `backend`'s ledger, which its notices are rebuilt from, cannot be read
- **THEN** `igor conditions backend` says the ledger cannot be read, in place of all three notices
