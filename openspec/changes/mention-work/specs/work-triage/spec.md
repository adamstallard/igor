## ADDED Requirements

### Requirement: A requested candidate enters triage as an ordinary candidate

A mention's candidate that *A mention narrows what an Igor may do* lets get work SHALL be triaged
as a discovered one, an exception to *A mention's candidate is answered without the lane or model
stage* and to *Items with work already in flight are skipped*: it keeps the held and closed skips,
gets past the in-flight skip only on the Igor's own pull request, and the model stage judges if it asks for work. If it asks for none or triage skips the item, it SHALL be answered, recorded as
a skip.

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

### Requirement: A proceed on a mention's candidate names the work it gets

Where triage proceeds on a mention's candidate that *A requested candidate enters triage as an
ordinary candidate* triages, its verdict SHALL also name the work: a pickup of the open issue,
acting on a recorded option, or filing an issue, the last with the new issue's title. The outcome
stays proceed or skip, as *The triage outcome is binary and carries no confidence score* requires.

#### Scenario: A request to file an issue gets a filing verdict

- **WHEN** someone with write access, on an open issue in the role's lane that nobody else holds,
  asks the Igor to file an issue about a flaky test it mentions
- **THEN** triage proceeds, naming filing, with a title for the new issue
- **AND** a filing run files that issue, and nothing works the open issue

#### Scenario: A request to fix an issue gets a pickup verdict

- **WHEN** someone with write access asks the Igor to fix an open issue in the role's lane that
  nobody else holds and that has no work in flight
- **THEN** triage proceeds, naming a pickup of that issue

### Requirement: An item a mention asks to have worked is the mention's alone

Where a discovery source and the mentions source return one item in a cycle and the mention asks
for work, triage SHALL consider the item once, as the mention's candidate, an exception to *The
mentions source is considered first*, under which such an item is triaged twice, as the mention's
and as discovery's. Discovery's copy of the item SHALL count as decided by that triage, so
discovery's watermark may pass it, as it may not pass a candidate left untriaged.

#### Scenario: An item both sources return is the mention's

- **WHEN** a discovery source and the mentions source both return one issue in a cycle, and the
  mention asks for work
- **THEN** triage considers it once, as the mention's candidate
- **AND** discovery's watermark moves past the issue, as past any candidate triage decided

### Requirement: A mention's candidate left untriaged on a tie is not dropped

Where a cycle's cap on model calls leaves a mention's candidate untriaged, and it shares its
`updatedAt` with a candidate from the mentions source that triage took that cycle, it SHALL NOT be
dropped, an exception to *A candidate left untriaged is not a candidate triage decided about*.

#### Scenario: A mention's tie is not conceded

- **WHEN** a mention's candidate is left untriaged and shares its `updatedAt` with one the
  mentions source triaged in that cycle
- **THEN** the candidate is not dropped, and the mentions source keeps its watermark below the
  mention, as `directed-interaction` requires for every mention it handed on or held back that
  the role would handle, until that mention is answered or marked unanswerable
