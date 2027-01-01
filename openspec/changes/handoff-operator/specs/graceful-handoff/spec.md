## ADDED Requirements

### Requirement: A handoff mentions people in order

A handoff SHALL mention, in this order, the role's `operator` where *When a handoff mentions the
operator* says so, each person the item is assigned to, and the person who created it. These mentions
SHALL be on one line, the *mention line*, with each person there once, in the
earliest place that fits them. The line SHALL come above any
words the handoff quotes, so that nothing in them can hide it.

#### Scenario: A question reaches the assignee first

- **WHEN** an Igor whose role's operator is `olivia` hands back an issue that does not say enough to
  act on, which `li` opened and which is assigned to `maya`
- **THEN** the handoff mentions `maya`, then `li`, and does not mention `olivia`

#### Scenario: The assignee opened the issue

- **WHEN** an Igor hands back an issue that `maya` opened and that is assigned to `maya`
- **THEN** the handoff mentions `maya` once

#### Scenario: Quoted words that would hide the mention line

- **WHEN** a handoff that mentions `maya` quotes an error whose text opens a code block and never
  closes it
- **THEN** `maya` is notified

### Requirement: A handoff mentions no bot

A handoff SHALL NOT mention a bot, such as another Igor's App, because a mention is there to
reach a person.

#### Scenario: Nobody to mention

- **WHEN** an Igor hands back an unassigned issue that a bot opened, and the handoff does not mention
  the operator
- **THEN** the handoff has no mention line

### Requirement: A handoff assigns nobody

A handoff SHALL NOT assign its item to anyone. Assigning cannot show who is asked first, and it
would keep Igors from claiming the item, since an Igor does not claim an item assigned to a person.

#### Scenario: A handoff leaves the assignees as they were

- **WHEN** a handoff mentions people
- **THEN** the item's assignees are the same after it as before

### Requirement: When a handoff mentions the operator

Where a role has an `operator`, every handoff SHALL mention them, except one that *needs nobody to fix
the Igor*, as the next requirement says. That one SHALL mention the operator only if they are an
assignee or the creator. The people on the item usually cannot fix the Igor.

#### Scenario: A failure on an assigned issue

- **WHEN** a run fails on an issue that `li` opened and that is assigned to `maya`, and the role's
  operator is `olivia`
- **THEN** the handoff mentions `olivia`, then `maya`, then `li`

#### Scenario: The operator is the assignee

- **WHEN** a worker finds nothing to do on an issue that `li` opened and that is assigned to the
  role's operator, `olivia`, and the run records no cure key, the name of a
  fault in the Igor's setup
- **THEN** the handoff mentions `olivia`, labelled as the assignee, then `li`

#### Scenario: The operator opened the issue

- **WHEN** a run fails on an unassigned issue that the role's operator opened
- **THEN** the handoff mentions the operator once

#### Scenario: A failure with no operator set

- **WHEN** a run fails on an issue assigned to `maya`, and the role has no operator
- **THEN** the handoff mentions `maya` first

### Requirement: Which handoffs need nobody to fix the Igor

A handoff SHALL count as one that *needs nobody to fix the Igor* only where its run recorded no cure
key (the name of a fault in the Igor's setup), and the Igor stopped for one of these causes:

- The worker found nothing to do, or needs a person to answer it or give the item to another role.
- The Igor is *waiting for capacity*, or the run *left a conflict*: see the next two requirements.

#### Scenario: Work for another role

- **WHEN** a worker reports that the issue belongs to another role, and the run records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A worker that found nothing to do

- **WHEN** a worker reports that the issue needs no change, and the run records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A refused command leaves the worker with nothing to show

- **WHEN** a worker changes nothing, its run records the cure key of a command that the role's
  `commands` refused, and the role has an operator
- **THEN** the handoff mentions the operator first

### Requirement: When an Igor is waiting for capacity

An Igor that hands off for want of model capacity SHALL count as *waiting for capacity* only where
both of these hold, because then the capacity returns without anybody acting:

- the handoff states when capacity returns;
- every seat of the role (a model subscription that the role may use) is free of anything a person has
  to put right before it can be chosen, such as a refused credential.

#### Scenario: A spent budget

- **WHEN** an Igor whose role has an operator hands off because its budget is exhausted, the handoff
  states when capacity returns, and no fault keeps any of the role's seats from being chosen
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: Not known when capacity returns

- **WHEN** an Igor whose role has an operator hands off because its budget is exhausted, and the
  handoff says that it does not know when capacity returns
- **THEN** the handoff mentions the operator first

#### Scenario: A refused credential beside a spent seat

- **WHEN** a role with an operator has two seats, one kept from being chosen because the provider
  refused its credential and the other spent, and the handoff states when the spent one's capacity
  returns
- **THEN** the handoff mentions the operator first

#### Scenario: A role that has used its share of a seat

- **WHEN** a role with an operator has used up its share of its only seat, and the handoff states
  when capacity returns
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A condition due its probe

- **WHEN** the only seat of a role with an operator is spent, and the handoff states when its capacity
  returns. The seat also has an open stuck condition. That condition is due its next probe, so it
  does not keep the seat from being chosen
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

### Requirement: When a run left a conflict

Where a worker sent to resolve a merge conflict in the Igor's own pull request finishes, its run SHALL
count as having *left a conflict* if it stops only because of either of these, since the people on the
item can settle the conflict:

- the pull request still conflicts with its base branch, as when the worker left conflict markers;
- the worker's resolution would undo a change on the base branch, and the worker did not declare
  that.

#### Scenario: Conflict markers left in a file

- **WHEN** a worker sent to resolve such a conflict finishes with conflict markers left in a file,
  and its run records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A merge thrown away

- **WHEN** a worker sent to resolve such a conflict finishes having thrown the merge away, and its
  run records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A resolution that undoes a change on the base branch

- **WHEN** the Igor refuses to publish the resolution of a worker sent to resolve such a conflict,
  because it would undo a change on the base branch and the worker did not declare that, and the run
  records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A published resolution that still does not merge

- **WHEN** the Igor publishes the resolution of a worker sent to resolve such a conflict, the pull
  request still conflicts with its base branch, and the run records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: A worker that crashes on a conflict

- **WHEN** a worker crashes while resolving a merge conflict in the Igor's own pull request, and the
  role has an operator
- **THEN** the handoff mentions the operator first

#### Scenario: A refused command during a conflict

- **WHEN** a worker sent to resolve such a conflict finishes with conflict markers left in a file,
  its run records the cure key of a refused command, and the role has an operator
- **THEN** the handoff mentions the operator first

### Requirement: Quoted text in a handoff notifies nobody

An `@` in words that a handoff quotes, such as the worker's or an error's, SHALL notify nobody,
because the quoted words may name someone who has nothing to do with the handoff. The Igor SHALL
write that `@` in the way `surface-adapter`'s *A reply or issue a tracker adapter posts notifies
nobody* gives for replies.

#### Scenario: The worker's words quote a mention

- **WHEN** a handoff gives a worker's reason that holds `@sam`, and its mention line names `maya`
- **THEN** `maya` is notified, and `sam` is not

### Requirement: A handoff that is a reply still mentions people

Where a handoff is posted as the reply to a mention of the Igor, its mention line SHALL still notify
the people on it. This is an exception to `surface-adapter`'s *A reply or issue a tracker adapter
posts notifies nobody*, and to `directed-interaction`'s *A requester's words are ingested content*,
which applies the first to every reply to a mention.

#### Scenario: A handoff that answers a mention

- **WHEN** a handoff whose mention line names `maya` is posted as the reply to a mention of
  the Igor
- **THEN** `maya` is notified
