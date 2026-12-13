## ADDED Requirements

### Requirement: A mention's candidate is answered without the lane or model stage

A candidate from `directed-interaction`'s mentions source SHALL bypass the lane and the model stage
and get past the held, in-flight and closed skips and the deferral gate, which *An item held by
another party is never a candidate*, *Items with work already in flight are skipped*, *A closed
item is never a candidate* and *An item handed back is not re-worked until something answers* set,
since answering works nothing. Triage SHALL record it as a skip, with why, and the mention SHALL be
answered.

#### Scenario: A question outside the lane is answered

- **WHEN** someone with write access mentions the Igor with a question on a pull request the Igor
  did not author, and the role's lane excludes that pull request
- **THEN** the Igor answers, and no model call triages the pull request

#### Scenario: A mention on a handed-back item is answered

- **WHEN** a mention waits for a seat on an item, and the role then hands the item back to a
  person, who has not yet answered the handback
- **THEN** the mention is still answered once a seat returns, and the item is not worked

#### Scenario: A mention after a handback lifts the deferral

- **WHEN** the role hands an item back to a person, and someone with write access then mentions
  the Igor on that item
- **THEN** the mention is answered, and, as any reply from someone other than the Igor does, it
  lifts the deferral, so triage may take the item again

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

### Requirement: An item held by another party is never a candidate

Triage SHALL skip any item whose holder field names a party other than the running Igor. This rule
is universal and MUST NOT be configurable, because an org that forgot to write it as a lane would
get an Igor that claims and retracts on a colleague's issue every cycle. A mention's candidate
SHALL get past this skip, to be answered. The item stays no candidate for work: the Igor does not
claim or work it.

#### Scenario: An item someone else holds is skipped before any claim

- **WHEN** a candidate is held by a party other than the running Igor
- **THEN** triage skips it before any model call and before any claim
- **AND** the reason recorded names who holds it

#### Scenario: A second holder alongside the Igor still means someone else's

- **WHEN** a candidate is held by both the running Igor and another party
- **THEN** it is skipped, on the same reading a mid-run claim check uses: people add
  themselves to a holder list rather than replacing what is there

#### Scenario: An item the Igor itself holds is still a candidate

- **WHEN** a candidate is held only by the running Igor and has no work in flight
- **THEN** it is not skipped, because that is a claim left behind by a process that stopped

#### Scenario: Nobody named means nobody holds it

- **WHEN** a candidate names no holder
- **THEN** the skip does not apply

#### Scenario: A mention on a held item is answered

- **WHEN** someone with write access mentions the Igor on an item another party holds
- **THEN** the Igor answers the mention
- **AND** it neither claims nor works the item

### Requirement: Items with work already in flight are skipped

Triage SHALL skip any item the adapter reports as having work already in flight, unless the
artifact in flight is the Igor's own and cannot merge, or the item comes from a mention by someone
with write access. Such an item from a mention gets past this skip only to be answered, as
`directed-interaction` says. This rule is universal and MUST NOT be configurable; only its
detection is adapter-supplied.

#### Scenario: Item with an open linked artifact skipped

- **WHEN** an item already has work in flight against it
- **THEN** triage skips it
- **AND** the reason recorded identifies work in flight

#### Scenario: Rediscovery after completion does not duplicate work

- **WHEN** an Igor has completed an item, unassigned itself, and the item is rediscovered
- **THEN** the open artifact is detected and the item is skipped
- **AND** no second artifact is produced

#### Scenario: Rule not overridable by configuration

- **WHEN** a role or org base attempts to disable the in-flight skip
- **THEN** validation fails, because duplicating work in review is never an organizational preference

#### Scenario: An Igor's own artifact that cannot merge is a candidate

- **WHEN** an item's in-flight artifact was produced by this Igor and no longer merges
- **THEN** it is not skipped

#### Scenario: A healthy artifact of one's own is still skipped

- **WHEN** an item's in-flight artifact was produced by this Igor and merges cleanly
- **THEN** it is skipped, as before

#### Scenario: Somebody else's conflicting artifact is not adopted

- **WHEN** an item's in-flight artifact was produced by another party and cannot merge
- **THEN** it is skipped, because it is theirs

#### Scenario: A mention on an item with an open pull request is answered

- **WHEN** someone with write access asks the Igor "can you look at this?" on an issue that has
  an open pull request
- **THEN** the Igor answers the mention
- **AND** it neither claims nor works the item

### Requirement: A closed item is never a candidate

Stage one is deliberately loose and written in the tracker's own language, so a source query may
legitimately omit a state filter. Triage SHALL skip any candidate whose normalized state is closed,
except to answer a mention. This is a universal skip rather than a lane, because an organization
forgetting to write it would produce work on a settled item — visible on a surface people watch.

#### Scenario: Closed item skipped whatever the query returned

- **WHEN** a source query returns a closed item
- **THEN** triage skips it before any model call
- **AND** the reason recorded identifies the item as closed

#### Scenario: A mention on a closed item is answered

- **WHEN** someone with write access mentions the Igor on a closed issue to ask why it was closed
- **THEN** the Igor answers the mention, and does not reopen or work the item

### Requirement: A candidate left untriaged is not a candidate triage decided about

Where no model call is made about a candidate that reached the model stage, it SHALL be recorded as
untriaged, with the reason, and hold its source's watermark back. It MUST NOT be recorded as a
skip, or suppressed except on a tie. Where a cycle's cap on model calls is the cause, those left
over SHALL be the newest. One sharing its `updatedAt` with a candidate its own source triaged that
cycle is one change seen: it SHALL be dropped, the mark passing it, and listed again only once it
changes.

#### Scenario: Untriaged is not decided

- **WHEN** the role's seat pool is held, no seat in it having headroom, and candidates had
  survived to the model stage
- **THEN** each is recorded as untriaged, naming the held pool as the reason
- **AND** none is recorded as skipped, out of lane, or otherwise decided about

#### Scenario: The watermark waits for them

- **WHEN** a cycle triages nothing because the pool is held
- **THEN** the source's mark does not advance past the oldest candidate left untriaged
- **AND** the next cycle with capacity considers that candidate again, without the item needing
  an edit

#### Scenario: An untriaged item is not suppressed

- **WHEN** an item is left untriaged because the pool was held
- **THEN** nothing records it as handed back, deferred or quiet
- **AND** it needs no reply and no edit to be worked once capacity returns

#### Scenario: The reason the call did not happen does not change the handling

- **WHEN** a candidate reaches the model stage and no call is made about it, because the pool is
  held, because the seat the budget gate named for the call has no readable credential, or because the cycle reached
  its cap on model calls first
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
- **THEN** no comment is posted to any candidate, except the fixed replies `directed-interaction`
  posts to a mention the mentions source holds back for a seat or a pause
- **AND** the cycle's own report is where the Igor says what happened
