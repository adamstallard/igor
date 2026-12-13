## ADDED Requirements

### Requirement: A requested candidate enters triage as an ordinary candidate

A mention's candidate that *A mention narrows what an Igor may do* lets get work SHALL be triaged
as a discovered one, an exception to *A mention's candidate is answered without the lane or model
stage* and *Items with work already in flight are skipped*: it keeps the held and closed skips and
the deferral gate, keeps the in-flight skip but passes a mention on the Igor's own pull request with
no other work in flight, and the model stage judges whether the mention asks for work.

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

#### Scenario: A request for work on a handed-back issue waits for an answer to the handoff

- **WHEN** an issue was handed back and nobody has replied on it since, and someone with write
  access, on the Igor's pull request for that issue, asks the Igor to fix it
- **THEN** the deferral gate holds the issue, and the mention gets only an answer

### Requirement: A mention's candidate that gets no work is answered

Where the model stage finds that a mention asks for no work, or triage skips the candidate that *A
requested candidate enters triage as an ordinary candidate* triages, triage SHALL record a skip, and
the mention SHALL be answered, save at `conversation_share` 0, where `directed-interaction`'s *A
mention that may get work waits for triage even with answering off* has it stop waiting unanswered.

#### Scenario: A mention on an item outside the lane is answered

- **WHEN** someone with write access asks the Igor to fix an open issue outside the role's lane
- **THEN** triage records a skip, and the Igor answers the mention

### Requirement: A mention's candidate meets the deferral gate after its verdict

Triage SHALL apply the deferral gate to a mention's candidate triaged under *A requested candidate
enters triage as an ordinary candidate* after the model stage, an exception to the order
`seat-files`' *Triage's model call is made only where a seat can pay for it* sets, which runs the
gate before the call, and SHALL let a verdict naming a filing through the gate. A mention whose candidate gets any other verdict, on a handed-back item with no
reply since the handoff, SHALL get only an answer.

#### Scenario: A filing verdict on a handed-back item passes the gate

- **WHEN** an issue was handed back and nobody has replied on it since, and someone with write
  access, on the Igor's pull request for that issue, asks the Igor to file another issue
- **THEN** the model stage gives a filing verdict, the deferral gate lets it through, and the
  requested new issue is filed

### Requirement: A proceed on a mention's candidate names the work it gets

Where triage proceeds on a mention's candidate that *A requested candidate enters triage as an
ordinary candidate* triages, its verdict SHALL also name the work: a pickup of the open issue; work
on the Igor's own artifact, such as acting on a recorded option; or filing an issue, with the new
issue's title. The outcome stays proceed or skip, as *The triage outcome is binary and carries no
confidence score* requires.

#### Scenario: A request to file an issue gets a filing verdict

- **WHEN** someone with write access, on an open issue in the role's lane that nobody else holds,
  asks the Igor to file an issue about a flaky test it mentions
- **THEN** triage proceeds, naming filing, with a title for the new issue
- **AND** a filing run files that issue, and nothing works the open issue

#### Scenario: A request to fix an issue gets a pickup verdict

- **WHEN** someone with write access asks the Igor to fix an open issue in the role's lane that
  nobody else holds and that has no work in flight
- **THEN** triage proceeds, naming a pickup of that issue

### Requirement: A mention's candidate left untriaged waits by its id

A mention's candidate left untriaged, by the cap on a cycle's model calls or any other cause, SHALL
NOT hold the mentions source's watermark back, an exception to *A candidate left untriaged is not a
candidate triage decided about*. The mention stays waiting, as `directed-interaction`'s *A mention
waits until it is answered* says, and a later cycle reads it by its id and triages it.

#### Scenario: A mention left untriaged by the cap is triaged later

- **WHEN** a cycle's cap on model calls leaves a mention's candidate untriaged
- **THEN** the mentions source's watermark moves past it, and a later cycle reads the mention by
  its id and triages it

#### Scenario: A mention left untriaged on a tie is read back by its id

- **WHEN** the cap on model calls leaves a mention's candidate untriaged, and it shares its
  `updatedAt` with another of the mentions source's candidates that triage judged that cycle
- **THEN** the shared `updatedAt` does not keep it from coming back: a later cycle reads the
  mention by its id and triages it

#### Scenario: A mention left untriaged for its requester's share holds no watermark back

- **WHEN** a mention waits untriaged because `conversation_share`, or its requester's part of it,
  is spent
- **THEN** the mentions source's watermark moves past it, and the mention waits

### Requirement: An item a mention asks to have worked is the mention's alone

Where a discovery source and the mentions source return the same item in a cycle, and *A mention
narrows what an Igor may do* lets the mention get work, triage SHALL consider the item once, as the
mention's candidate, an exception to *The mentions source is considered first*, under which discovery's copy would be
considered too, after the mention's.

#### Scenario: An item both sources return is the mention's

- **WHEN** a discovery source and the mentions source both return one issue in a cycle, and the
  mention asks for work
- **THEN** triage considers it once, as the mention's candidate

### Requirement: Discovery's copy of a mention's item waits for the mention's claim

Where a mention's candidate gets a verdict naming work that claims its item, discovery's copy of
that item SHALL count as decided only once a run for the mention claims it, and until then as left
untriaged, holding its watermark back. Under any other verdict or skip, discovery's copy SHALL be
triaged on its own.

#### Scenario: A claimed pickup lets discovery's watermark pass the item

- **WHEN** a discovery source and the mentions source both return one issue in a cycle, the
  mention gets a pickup verdict, and its pickup claims the issue
- **THEN** discovery's watermark moves past the issue, as past any candidate triage decided

#### Scenario: A request to file another issue leaves the item to discovery

- **WHEN** a discovery source and the mentions source return the same open issue in a cycle, and
  the mention asks the Igor to file another issue
- **THEN** triage's filing verdict does not decide the open issue, and discovery's copy of it is
  triaged on its own

#### Scenario: A pickup verdict whose mention is released leaves the item to discovery

- **WHEN** a mention's candidate gets a pickup verdict, and the mention is marked unanswerable
  before any run for it claims the issue
- **THEN** discovery's watermark has not moved past the issue, and a later cycle triages
  discovery's copy on its own
