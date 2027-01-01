## ADDED Requirements

### Requirement: A handoff mentions people in order

A handoff SHALL mention, in this order, the role's `operator` where *When a handoff mentions the
operator* says so, each person the item is assigned to, and the person who created it. These
mentions SHALL be on one line, the *mention line*, with each person there once. A handoff SHALL NOT
mention a bot, such as another Igor's App.

#### Scenario: A question reaches the assignee first

- **WHEN** an Igor whose role's operator is `olivia` hands back an issue that does not say enough to
  act on, which `li` opened and which is assigned to `maya`
- **THEN** the handoff mentions `maya`, then `li`, and does not mention `olivia`

#### Scenario: The assignee opened the issue

- **WHEN** an Igor hands back an issue that `maya` opened and that is assigned to `maya`
- **THEN** the handoff mentions `maya` once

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

Where a role has an `operator`, a handoff SHALL mention them if the Igor stopped because it had no
model capacity it could spend, its run failed, or a stuck condition stopped it. It SHALL also
mention them if the run recorded a cure key, which names what would fix a fault in the Igor's own
setup (see `stuck-conditions`). The people on the item usually cannot fix any of these. Any other
handoff SHALL mention the operator only if they are an assignee or the creator.

#### Scenario: A failure on an assigned issue

- **WHEN** a run fails on an issue that `li` opened and that is assigned to `maya`, and the role's
  operator is `olivia`
- **THEN** the handoff mentions `olivia`, then `maya`, then `li`

#### Scenario: A spent budget

- **WHEN** an Igor whose role has an operator hands off because its budget is exhausted
- **THEN** the handoff mentions the operator first

#### Scenario: A seat stopped by a stuck condition

- **WHEN** an Igor whose role has an operator claims an issue and then hands it off without starting a
  worker, because the provider has refused the credential of every seat the role uses
- **THEN** the handoff mentions the operator first

#### Scenario: A refused command leaves the worker with nothing to show

- **WHEN** a worker changes nothing, its run records the cure key of a command that the role's
  `commands` refused, and the role has an operator
- **THEN** the handoff mentions the operator first

#### Scenario: A worker that found nothing to do

- **WHEN** a worker reports that the issue needs no change, and the run records no cure key
- **THEN** the handoff mentions the operator only if they are an assignee or the creator

#### Scenario: The operator is the assignee

- **WHEN** a worker finds nothing to do on an issue that `li` opened and that is assigned to the
  role's operator, `olivia`, and the run records no cure key
- **THEN** the handoff mentions `olivia` as the assignee, then `li`

#### Scenario: The operator is also the creator

- **WHEN** a run fails on an unassigned issue that the role's operator opened
- **THEN** the handoff mentions the operator once

#### Scenario: A failure with no operator set

- **WHEN** a run fails on an issue assigned to `maya`, and the role has no operator
- **THEN** the handoff mentions `maya` first

### Requirement: Quoted text in a handoff notifies nobody

An `@` in words that a handoff quotes, such as the worker's or an error's, SHALL notify nobody,
because the quoted words may name someone who has nothing to do with the handoff. The Igor SHALL
write that `@` in the way `surface-adapter`'s *A reply or issue a tracker adapter posts notifies
nobody* gives for replies.

#### Scenario: The worker's words quote a mention

- **WHEN** a handoff gives a worker's reason that holds `@sam`, and its mention line names `maya`
- **THEN** `maya` is notified, and `sam` is not

### Requirement: A handoff that is a reply still mentions people

Where a handoff is posted as the reply to a comment that mentions the Igor, its mention line SHALL
still notify the people on it. This is an exception to `surface-adapter`'s *A reply or issue a
tracker adapter posts notifies nobody*.

#### Scenario: A handoff that answers a mention

- **WHEN** a handoff whose mention line names `maya` is posted as the reply to a comment that
  mentions the Igor
- **THEN** `maya` is notified
