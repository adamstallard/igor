## ADDED Requirements

### Requirement: A mention's candidate is answered without the lane or model stage

A candidate from `directed-interaction`'s mentions source SHALL bypass the lane and the model
stage, which choose the items a role works, since answering does no work on the item. Triage SHALL
record it as a skip of work, with why, and leave the mention to `directed-interaction`'s rules for
answering it.

#### Scenario: A question outside the lane is answered

- **WHEN** someone with write access mentions the Igor with a question on a pull request the Igor
  did not author, and the role's lane excludes that pull request
- **THEN** the Igor answers, and no model call triages the pull request

### Requirement: A mention on a deferred item is answered

A rule *defers* an item when it keeps the Igor from working the item until a person replies there or
something else new happens on it. No such rule SHALL keep a mention on the item, or on the Igor's
pull request for it, from being answered. The rule SHALL still decide whether the item itself is
worked. A person's stop (`work-claiming`) does not defer an item: it holds back answers too, as
`directed-interaction`'s *A stop is read as a stop, never as a request* says.

#### Scenario: A mention on a handed-back item is answered

- **WHEN** a mention waits for a seat on an item, and the role then hands the item back to a
  person, who has not yet answered the handback
- **THEN** the mention is still answered once a seat returns, and the item is not worked

#### Scenario: A mention on an item turned down after a no is answered

- **WHEN** someone answered "no" to a handoff, triage turned the item down, which keeps it deferred,
  and someone with write access then asks the Igor a question there
- **THEN** the Igor answers the question

#### Scenario: A mention on the Igor's closed pull request is answered

- **WHEN** an item is deferred until somebody says why the Igor's pull request for it was closed, and
  someone with write access mentions the Igor on that pull request
- **THEN** the Igor answers the mention, and the item stays deferred

### Requirement: The mentions source is considered first

The mentions source SHALL be a source of its own, considered before every discovery source. An item
it and discovery both return in one cycle SHALL be triaged as the mention's candidate and also as
discovery's. Triage SHALL record which candidates came from a mention.

#### Scenario: Requests are considered first

- **WHEN** a cycle has both requested candidates, from the mentions source, and discovered ones
- **THEN** the requested ones are considered first

#### Scenario: A question does not hide an issue discovery would work

- **WHEN** discovery returns an open issue in the role's lane, and in the same cycle someone with
  write access mentions the Igor on it to ask a question
- **THEN** the mention's candidate is recorded as a skip, with the reason that a mention's
  candidate gets only an answer, and the question is answered
- **AND** the issue is also triaged as discovery's candidate, so discovery's watermark does not
  pass it untriaged

#### Scenario: Provenance distinguishes them

- **WHEN** a candidate arrived from a request
- **THEN** its record says so, and a discovered candidate's does not
