## ADDED Requirements

### Requirement: A requested candidate enters triage as an ordinary candidate

A mention's candidate that *A mention narrows what an Igor may do* lets get work SHALL be triaged
as a discovered one, an exception to *A mention's candidate is answered without the lane or model
stage*. Triage SHALL still apply to it the held, closed and in-flight skips and the deferral gate,
and the model stage SHALL judge whether the mention asks for work.

#### Scenario: A request is screened like anything else

- **WHEN** a candidate requested for work falls outside the role's lane
- **THEN** it is not worked, exactly as a discovered candidate would not be, and the request
  gets only a reply

#### Scenario: A question on an item the Igor could work is answered

- **WHEN** someone with write access asks the Igor "why does this fail?" on an open issue in the
  role's lane that nobody holds
- **THEN** the model stage finds that the mention asks for no work
- **AND** the Igor answers, and the mention's run neither claims nor works the issue
- **AND** triage's record shows a skip, with the reason "a mention's candidate gets only an answer", which is
  the reason where the mention asks for no work; a skip for any other cause, such as a lane predicate, records
  that cause, as *Every decision records its reason, including skips* asks

#### Scenario: A request for work on a handed-back issue gets only an answer

- **WHEN** the Igor opened a pull request for an issue and later handed the issue back with a question, nobody
  has replied on the issue since, and someone with write access asks the Igor, on the pull request, to
  fix it
- **THEN** the deferral gate holds the issue, and the mention gets only an answer

### Requirement: The pull request a request is made on is no reason to skip it

For a mention on the Igor's open pull request that may get work, triage SHALL NOT count that pull
request as work in flight on its item, an exception to *Items with work already in flight are
skipped*. Any other work in flight on the item SHALL still skip it.

#### Scenario: A writer's mention on the Igor's own pull request passes

- **WHEN** someone with write access mentions the Igor on its own healthy open pull request,
  choosing an option it offered
- **THEN** the issue the pull request is for is not skipped as work in flight, and the Igor acts
  on the option

### Requirement: A mention's candidate that gets no work is answered

Where the model stage finds that a mention asks for no work, or triage skips the candidate that *A
requested candidate enters triage as an ordinary candidate* triages, triage SHALL record a skip, and
the mention SHALL be answered or, at `conversation_share` 0, get nothing, as `directed-interaction` says.

#### Scenario: The Igor answers a request that triage turns down

- **WHEN** someone with write access asks the Igor to fix an open issue in the role's lane, and the
  model stage finds it not worth doing
- **THEN** triage records a skip, and the Igor answers the mention

### Requirement: A mention's candidate meets the deferral gate after its verdict

Triage SHALL apply the deferral gate to a mention's candidate after the model stage. This is an
exception to *Triage's model call is made only where a seat can pay for it*, under which the gate
runs before the call. Triage SHALL let a verdict naming a filing through the gate. A mention
whose candidate gets any other verdict, on an item the gate holds, SHALL get only an answer.

#### Scenario: A filing verdict on a handed-back item passes the gate

- **WHEN** an issue was handed back and nobody has replied on it since, and someone with write
  access, on the Igor's pull request for that issue, asks the Igor to file another issue
- **THEN** the model stage gives a filing verdict, the deferral gate lets it through, and the
  requested new issue is filed

### Requirement: Only a later handoff holds a request on the Igor's pull request

For a mention on the Igor's open pull request, the deferral gate SHALL hold the item only for a
handoff that the Igor posted after that pull request was opened and that nothing has answered, the
one deferral that *Only a later handoff keeps an open pull request from being updated* has keep the
Igor from updating it.

#### Scenario: A handoff from before the pull request holds no request there

- **WHEN** an Igor handed an issue back and nothing has answered, a person then added the Igor's
  label, the run that followed opened a pull request, and someone with write access chooses there an
  option the Igor offered
- **THEN** the gate lets the mention's verdict through, and the Igor acts on the option

### Requirement: A failed run's handoff does not hold a new mention

Where a run doing work for a mention on the Igor's pull request handed the item back and replied there
that it could not do the work, that handoff SHALL NOT hold a later mention on the same pull request by
anyone with write access. For that mention the handoff counts as answered, because that reply asked for
a new mention. This is an exception to *Only a later handoff holds a request on the Igor's pull request*,
which still governs every other handoff.

#### Scenario: A new mention after a failed run gets its work

- **WHEN** a run for a mention on the Igor's pull request fails because the repository's rules refuse
  its push, it hands the issue back and replies on the pull request that it could not do the work, nobody
  replies on the issue, and someone with write access then
  asks on that pull request for the change again
- **THEN** the gate lets the new mention's verdict through, and a run does the work

#### Scenario: A handoff that asks a question still holds a new mention

- **WHEN** a run for a mention on the Igor's pull request hands the issue back because a person must
  first choose between two designs, so its reply only links the handoff, nobody replies on the issue, and someone with write access then
  mentions the Igor on that pull request, asking for a change
- **THEN** the gate holds the issue, and the new mention gets only an answer

### Requirement: Skipping a request does not turn its item down

A skip that triage records for a mention's candidate SHALL NOT turn the item down under *An item
triage turns down on an answer stays deferred*, an exception to that requirement: triage may have
skipped only because the mention asks for no work. Whether the item is turned down SHALL be decided
by the triage of discovery's copy of it, under *Discovery's copy of an item follows the mention's
verdict*.

#### Scenario: A question on a handed-back issue leaves it to discovery

- **WHEN** an Igor handed an issue back, and someone with write access then comments there
  "@igor-backend the config is fixed now, what failed before?"
- **THEN** triage records a skip for the mention, since it asks for no work, and the Igor answers it
- **AND** no deferral of the issue is recorded, and triage judges discovery's copy with that comment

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
- **AND** the Igor files that issue, and the mention starts no work on the open issue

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

### Requirement: Discovery's copy of an item follows the mention's verdict

Where a cycle has one item both as a mention's candidate and as discovery's copy, however
discovery found it, triage SHALL consider the mention's candidate first. Where that candidate has a
verdict, new or kept, naming work that claims the item, the copy SHALL count as decided, unless that
work waits and the Igor's pull request for the item can no longer merge. A copy that
does not count as decided SHALL be triaged on its own. This is an exception to *The mentions source is
considered first*.

#### Scenario: An item both sources return is triaged once

- **WHEN** a discovery source and the mentions source return the same issue in a cycle, and the
  mention gets a pickup verdict
- **THEN** triage considers it once, as the mention's candidate

#### Scenario: A request to file another issue leaves the item to discovery

- **WHEN** a discovery source and the mentions source return the same open issue in a cycle, and
  the mention asks the Igor to file another issue
- **THEN** triage's filing verdict does not decide the open issue, and discovery's copy of it is
  triaged on its own

#### Scenario: A conflicting pull request is updated while a mention waits

- **WHEN** a mention on the Igor's pull request has a verdict to act on an option and waits because
  `conversation_share` is spent, and the pull request can no longer merge into its base
- **THEN** triage judges discovery's copy of the pull request's issue as if there were no mention, and lets it
  through, so a run brings the pull request up to date while the mention waits

### Requirement: A mention's waiting work holds no watermark back

Where *Discovery's copy of an item follows the mention's verdict* has discovery's copy of an item count
as decided, the copy SHALL NOT hold back its discovery source's watermark, even while the mention's work has not started. This is
an exception to `work-discovery`'s *Watermarks reduce reconsideration without governing it*, under which
a watermark does not pass an item that triage chose and the cycle did not take.

#### Scenario: A pickup that waits holds no watermark back

- **WHEN** the mentions source and a discovery source return the same issue in a cycle, triage gives the
  mention a pickup verdict, and no seat is free for the pickup
- **THEN** the discovery source's watermark moves past the issue in that cycle
- **AND** when a seat is free two days later, the pickup starts from the mention, which the mentions source reads by its id each cycle

#### Scenario: A pickup that becomes an answer brings the issue back to discovery

- **WHEN** a mention on an issue has a pickup verdict, somebody else gets the claim first, and the
  Igor answers the mention with a comment on the issue
- **THEN** the comment moves the issue's `updatedAt`, so the next cycle's discovery considers the issue
  again

#### Scenario: A mention that ends without a reply may leave its issue unworked

- **WHEN** the Igor never opened a pull request for an issue, a mention there has a pickup verdict, and
  the person who wrote the mention loses write access, so the mention is marked
  unanswerable before any run claims the issue, and discovery's watermark has passed the issue
- **THEN** nothing is posted, and discovery considers the issue again only once something updates it
