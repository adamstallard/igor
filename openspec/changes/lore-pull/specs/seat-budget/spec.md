## ADDED Requirements

### Requirement: A removed seat file always takes effect

Where `lore-pull`'s *A removed seat file applies as soon as a fetch brings it* applies a removal, Igor
SHALL drop the seat's token from memory, give the seat to no new worker, end each worker using it with
every process that worker started, hand off those workers' items, and keep running. It SHALL end no
other worker. Where the Igor process starts workers itself, it ends one by killing its `claude -p`
child and every process of the worker user that only this worker runs as (`task-execution`).

#### Scenario: Removing a seat file stops Igor's use of the seat

- **WHEN** a fetch brings the removal of `seats/bob.yaml` while a worker is using `bob`
- **THEN** Igor kills that worker and every process its worker user owns, and hands off its item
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

### Requirement: A handoff after a removed seat's later step defers nothing

Where Igor ended a later step of a run because its seat was removed, and the run then ends without
publishing, for whatever reason, the handoff comment Igor posts on the item SHALL NOT make the item
wait for a person's answer. This is an exception to `work-triage`'s *An item handed back is not
re-worked until something answers*, because losing the seat may have cost the run its result.

#### Scenario: A handoff after such a run defers nothing

- **WHEN** a run whose later step Igor ended because its seat was removed then ends without
  publishing, and Igor hands its item off
- **THEN** a later cycle can take the item up with nobody having answered
