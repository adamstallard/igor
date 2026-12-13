## ADDED Requirements

### Requirement: An answer-only probe item is taken without a claim

An answer-only run answers a mention and takes no claim. Where the item an answer-only run
answers is a condition's probe item, which that run's probe row SHALL name, the clause of
*Exactly one Igor takes a due probe, decided by the log after it writes* requiring that the
Igor's claim holds SHALL NOT apply, and the rest of that requirement SHALL apply unchanged,
so that its Igor takes the item on that requirement's checks of the log alone.

#### Scenario: An answer-only probe item whose row decides is taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its Igor's
  reread of the log after its probe row lands shows that row deciding, and shows no run row
  of the cooldown that met the condition or counts as clearing it
- **THEN** its Igor takes the item and posts the answer, with no claim, and its run row
  names each of its probe rows, one for each condition key it bid on

#### Scenario: An answer-only probe item whose row does not decide is not taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its
  Igor's reread of the log shows another Igor's probe row deciding
- **THEN** its Igor takes no item, so the mention stays held, and appends, for each of its own
  probe rows, a void row naming and ending only that row, as *A probe row names its bid, and a
  void row the probe row it ends* defines a void row

### Requirement: A refused-command condition does not stop an answer-only run

A refused-command condition SHALL NOT stop or end an answer-only run through any of these four
requirements, though any other condition does: (1) *A condition that stops a scope stops its runs
that claim nothing*; (2) *A stop ends the runs under way in its scope, unpublished, and they start
over*; (3) *A run under way rereads the log once per keepalive interval*; (4) *A run rechecks the
stop just before each write outside the execution log*. No run knows in advance if it needs the
command.

#### Scenario: An answer under way when a refused-command condition opens is posted

- **WHEN** an answer-only run is under way, and a condition about a refused command then stops its
  role
- **THEN** the run goes on and posts its answer, and its mention is answered

#### Scenario: A second condition opening mid-run still ends an answer under way

- **WHEN** an answer-only run is under way while a refused-command condition stops its role,
  whether that condition opened before or during the run, and a condition about an unset seat
  token then stops the seat it runs on
- **THEN** the run's reread of the execution log or its check before posting shows the seat's stop, and it ends without
  posting, and its mention waits

### Requirement: An answer-only run under a refused-command condition settles nothing

An answer-only run's row filed before a refused-command condition opened SHALL NOT count toward
opening it, even if the run was refused the command, an exception to *A condition that recurs stops
the affected scope from taking new work*: an answer need not run the command, so its rows test the
fault unevenly. A row filed while the condition stops the scope counts as nothing under *In a
stopped scope, only probe runs settle its condition*. Being no probe's, neither row clears it.

#### Scenario: An answer refused a command does not count toward opening its condition

- **WHEN** an answer-only run tries a command and is refused, before any condition about that
  command has opened on its role
- **THEN** the run's row does not count toward the recurrences that would open the condition

### Requirement: A condition that stops a scope stops its runs that claim nothing

Where *A condition that recurs stops the affected scope from taking new work* stops a scope, such
as a seat, a role, an instance or the whole Igor, from taking new items, the condition SHALL also
stop it starting a run that claims no item, such as an answer-only run. While the condition is
open, the only runs that start are a run that tests it as its probe, claiming an item or not, and a
run another requirement exempts, as *A refused-command condition does not stop an answer-only run*
does.

#### Scenario: A condition on every seat a role answers on stops an answer-only run

- **WHEN** a condition about an unset seat token stops every seat a role could answer on, and
  someone with write access mentions the Igor
- **THEN** no answer-only run starts for the mention while the condition is open

#### Scenario: A condition on the whole Igor stops an answer-only run

- **WHEN** the Igor's App credential is refused, opening the Igor-scoped condition, and someone
  with write access mentions the Igor
- **THEN** no answer-only run starts for the mention while the condition is open

## MODIFIED Requirements

### Requirement: A condition that recurs stops the affected scope from taking new work

Where one cure key is recorded as often as the recurrence threshold, as the cause of a handoff or
of an answer-only run's failure, the scope that key names SHALL stop taking new items until the
condition clears, and SHALL say which key stopped it and what would cure it.

A first occurrence opens no condition, with one exception: a refused GitHub App credential opens
the Igor-scoped condition on its first occurrence, since an Igor whose App is refused can do
nothing on GitHub.

#### Scenario: A recurring condition stops the scope

- **WHEN** one cure key has been recorded, as the cause of a handoff or of an answer-only run's
  failure, as often as the recurrence threshold
- **THEN** the scope that key names takes no new items

#### Scenario: A first occurrence is not a condition

- **WHEN** a cure key other than a refused App credential is recorded for the first time
- **THEN** work continues, because one occurrence's cure key is what tells a person the cure

#### Scenario: A refused App credential stops at once

- **WHEN** GitHub refuses the Igor's App credential once
- **THEN** the Igor-scoped condition opens, and the Igor takes no new item

#### Scenario: The stop names its cure

- **WHEN** a scope stops on a condition
- **THEN** it states the cure key and what changing it would take, rather than reporting itself
  unavailable

#### Scenario: The record says which kind of idle this is

- **WHEN** a cycle takes no work because a condition is open
- **THEN** the decision record names the condition and its key, distinctly from an exhausted
  budget, from pacing, and from an empty queue
