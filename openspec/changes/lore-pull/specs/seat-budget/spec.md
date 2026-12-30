## ADDED Requirements

### Requirement: A removed seat file always takes effect

Where `lore-pull`'s *A removed seat file applies as soon as a fetch brings it* applies a removal, Igor
SHALL start no worker, triage call or seat probe on the seat, SHALL end each worker that uses it, with
every process such a worker started, SHALL hand off those workers' items, and SHALL keep running. Igor
SHALL end no other worker. A triage call or a seat probe already running on the seat SHALL finish.

#### Scenario: Removing a seat file stops Igor's use of the seat

- **WHEN** a fetch brings the removal of `seats/bob.yaml` while a worker that the Igor process
  started on its own host is using `bob`
- **THEN** Igor kills that worker's `claude -p` child and every process of the operating-system
  user that only this worker's slot runs as (`role-process`), and hands off the worker's item
- **AND** no new worker is given `bob`, and the Igor process keeps running

#### Scenario: A removal reaches no other worker

- **WHEN** a fetch brings the removal of `seats/bob.yaml` while one worker is using `bob` and
  another `carol`
- **THEN** the worker using `carol`, and every process it started, keeps running

#### Scenario: Removing the last seat file leaves the role with no seat

- **WHEN** a fetch brings the removal of `seats/bob.yaml`, the only seat file listing `generalist`,
  while a worker of the `generalist` Igor is using `bob`
- **THEN** that Igor kills the worker and hands off its item
- **AND** it takes no new item, keeps running, and makes no model call on a Claude login stored on
  the server

#### Scenario: A triage call under way finishes

- **WHEN** a fetch brings the removal of `seats/bob.yaml` while a triage call is running on `bob`
- **THEN** the call finishes, and Igor uses its answer
- **AND** the next triage call and every probe run on another seat, or not at all

### Requirement: A removed seat need not end a run whose worker is done

A run may make further model calls after its worker has done the item's work, such as one that checks
the work. Where such a *later step* uses a removed seat, Igor SHALL end the step as it ends a worker,
but, as an exception to *A removed seat file always takes effect*, that SHALL NOT by itself end the
run or hand its item off.

#### Scenario: A removal during a later step does not by itself hand the item off

- **WHEN** a fetch brings the removal of `seats/bob.yaml` while a run whose worker has done the
  item's work makes a further model step on `bob`
- **THEN** Igor ends that step and every process it started
- **AND** the run may go on with another of the role's seats, and its item is not handed off because
  of the removal alone

### Requirement: A removed seat leaves an answer-only run's mention waiting

As an exception to *A removed seat file always takes effect*, where the worker that Igor ends belongs to
an answer-only run (`directed-interaction`), Igor SHALL post no handoff, since a handoff gives back a
claim and such a run holds none. The mention SHALL wait for a new run, as *How an answer-only run ends* says.

#### Scenario: A removed seat file ends an answer-only run without a handoff

- **WHEN** a fetch brings the removal of `seats/bob.yaml` while an answer-only run's worker is using
  `bob`
- **THEN** Igor ends the worker, and the run posts nothing
- **AND** a new run answers the mention once the role has a seat it can spend

### Requirement: A removed seat's token is dropped

When Igor applies the removal of a seat's file, it SHALL drop the token it holds for the seat, keeping
only the copy that credential redaction matches text against (`task-execution`).

#### Scenario: A removed seat's token starts nothing new

- **WHEN** Igor has applied the removal of `seats/bob.yaml`, whose token it had decrypted
- **THEN** no worker, triage call or probe started afterwards receives that token
- **AND** where an ended worker's text contains the token, Igor still redacts it before posting the
  text
