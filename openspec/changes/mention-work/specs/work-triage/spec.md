## ADDED Requirements

### Requirement: A requested candidate enters triage as an ordinary candidate

A mention's candidate that *A mention narrows what an Igor may do* lets get work SHALL be triaged
as a discovered one, an exception to *A mention's candidate is answered without the lane or model
stage*: it keeps the held and closed skips, passes the in-flight skip only on the Igor's own pull
request, and goes through the lane and the model stage, which also judges whether the mention asks
for work. Where it asks for none, or triage skips the item, it SHALL be answered, recorded as a
skip.

#### Scenario: A request is screened like anything else

- **WHEN** a candidate requested for work falls outside the role's lane
- **THEN** it is not worked, exactly as a discovered candidate would not be, and the request
  gets only a reply

#### Scenario: A question on an item the Igor could work is answered

- **WHEN** someone with write access asks the Igor "why does this fail?" on an open issue in the
  role's lane that nobody holds
- **THEN** the model stage finds that the mention asks for no work
- **AND** the Igor answers, and the mention's run neither claims nor works the issue
- **AND** triage's record shows a skip, with the reason that the mention asks for no work

#### Scenario: A writer's mention on the Igor's own pull request passes

- **WHEN** someone with write access mentions the Igor on its own healthy open pull request,
  choosing an option it offered
- **THEN** the issue the pull request is for is not skipped as work in flight, and the Igor acts
  on the option

### Requirement: An item a mention asks to have worked is the mention's alone

Where a discovery source and the mentions source return one item in a cycle and the mention asks
for work, triage SHALL consider the item once, as the mention's candidate, an exception to *The
mentions source is considered first*, under which such an item is triaged twice, as the mention's
and as discovery's.

#### Scenario: An item both sources return is the mention's

- **WHEN** a discovery source and the mentions source both return one issue in a cycle, and the
  mention asks for work
- **THEN** triage considers it once, as the mention's candidate
