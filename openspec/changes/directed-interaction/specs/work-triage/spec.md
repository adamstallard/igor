## ADDED Requirements

### Requirement: A mention's candidate is answered without the lane or model stage

A candidate from `directed-interaction`'s mentions source SHALL bypass the lane, the model stage
and the deferral gate *An item handed back is not re-worked until something answers* sets, since
answering does no work on the item. Triage SHALL record it as a skip, since it is not worked,
with why, and leave the mention to
`directed-interaction`'s rules for answering it.

#### Scenario: A question outside the lane is answered

- **WHEN** someone with write access mentions the Igor with a question on a pull request the Igor
  did not author, and the role's lane excludes that pull request
- **THEN** the Igor answers, and no model call triages the pull request

#### Scenario: A mention on a handed-back item is answered

- **WHEN** a mention waits for a seat on an item, and the role then hands the item back to a
  person, who has not yet answered the handback
- **THEN** the mention is still answered once a seat returns, and the item is not worked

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

## MODIFIED Requirements

### Requirement: A candidate left untriaged is not a candidate triage decided about

Each candidate that reaches the model stage with no model call made about it, for any reason,
SHALL be recorded as untriaged, with the reason, and SHALL hold its source's watermark back so the
next cycle with capacity considers it again. It MUST NOT be recorded as a skip, nor suppressed on
any ground. Where the cycle's cap on model calls is the reason, those left SHALL be the newest.
An untriaged candidate tied on `updatedAt` with one its own source triaged SHALL NOT hold the watermark back.

#### Scenario: Untriaged is not decided

- **WHEN** every seat serving the role is held and candidates had survived to the model stage
- **THEN** each is recorded as untriaged, naming the held seats as the reason
- **AND** none is recorded as skipped, out of lane, or otherwise decided about

#### Scenario: The watermark waits for them

- **WHEN** a cycle triages nothing because every seat serving the role is held
- **THEN** the source's mark does not advance past the oldest candidate left untriaged
- **AND** the next cycle with capacity considers that candidate again, with no edit to the item
  needed

#### Scenario: An untriaged item is not suppressed

- **WHEN** an item is left untriaged because every seat serving the role was held
- **THEN** nothing records it as handed back, deferred or quiet
- **AND** it needs no reply and no edit to be worked once capacity returns

#### Scenario: The reason the call did not happen does not change the handling

- **WHEN** a candidate reaches the model stage and no call is made about it, because every seat
  serving the role is held, because the seat the budget gate named for the call has no readable credential, or
  because the cycle reached its cap on model calls first
- **THEN** it is recorded as untriaged with that reason and holds its source's mark back
- **AND** which of those it was makes no difference to whether the item comes back

#### Scenario: The cap falls on the newest, so the mark still moves

- **WHEN** more candidates survive to the model stage than the cycle may triage
- **THEN** the ones left untriaged are the newest of them
- **AND** the mark advances past every candidate the cycle did triage, so none is triaged twice

#### Scenario: A tie inside one source is conceded rather than looped on

- **WHEN** a candidate is left untriaged and shares its `updatedAt` with a candidate the same source triaged in that cycle
- **THEN** the mark is not held below it, since no instant separates the two
- **AND** that source's decided candidates are not triaged a second time

#### Scenario: A verdict in another source concedes nothing

- **WHEN** a candidate is left untriaged and shares its `updatedAt` only with candidates triaged
  in a different source
- **THEN** its own source's mark is held below it
- **AND** the next cycle considers it again rather than having dropped it

#### Scenario: Nothing is posted to an item nobody claimed

- **WHEN** the model stage is skipped for want of a seat
- **THEN** no comment is posted to any candidate, except the replies `directed-interaction` posts
  to a mention
- **AND** the cycle's own report is where the Igor says what happened
