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

### Requirement: An answer-only run under a refused-command condition settles nothing

An answer-only run that started under a refused-command condition, as `directed-interaction`'s *No
answer-only mention is held for a refused-command condition* allows, or was under way when it
opened, SHALL NOT count as a new item taken. Its row SHALL neither count toward the condition nor
clear it, even if the run tried the refused command: an exception to *A condition that recurs stops
the affected scope from taking new work* and *A run already under way counts in the cooldown it
lands in*.

#### Scenario: An answer given under a refused-command condition leaves it open

- **WHEN** a condition about a refused command stops a role, and an answer-only run answers a
  mention on that role and ends without meeting the refused command
- **THEN** the condition stays open, and the run's row is not read as a run that did not meet the
  condition

#### Scenario: An answer refused the command under its condition does not count toward it

- **WHEN** a condition about a refused command stops a role, and an answer-only run on that role
  tries the refused command and is refused
- **THEN** the run's row does not count toward the condition's recurrences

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
