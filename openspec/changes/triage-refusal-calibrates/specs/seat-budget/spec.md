## ADDED Requirements

### Requirement: A refusal met during triage is recorded as a full reading of the seat that refused

Where the provider refuses a triage call on a seat the budget gate named, an observation at 100%
SHALL be recorded for that seat from the call's envelope, the JSON result it prints on exit, with
source `limit`. Its window and its reset SHALL be decided as for a refused run. A preview, a cycle
run only to show what it would do, SHALL record none.

#### Scenario: A refused triage call records the observation

- **WHEN** the provider refuses a triage call on a seat the gate named, in a field the provider
  fills
- **THEN** an observation is recorded at 100% for that seat and window, with source `limit`
- **AND** the reset the refusal stated is recorded with it

#### Scenario: The same reading as a refused run

- **WHEN** a triage refusal and a run's refusal carry the same limit fields
- **THEN** the same window is concluded and the same reset is recorded for each

#### Scenario: A preview records no refusal

- **WHEN** a preview of a cycle meets a triage refusal
- **THEN** no observation is recorded

#### Scenario: A refusal with no seat behind it records nothing

- **WHEN** an organization declares no seats, so budget is not enforced and the triage call is made
  with no seat named, and the provider refuses it
- **THEN** no observation is recorded
- **AND** nothing is attributed to a seat that was not named

#### Scenario: A refusal naming no reset is still recorded

- **WHEN** a triage refusal names no reset, or names one already past
- **THEN** the observation is recorded without a reset

### Requirement: A triage refusal is recognised from a provider-filled field

A triage call SHALL count as refused where it returned no verdict and a field the provider filled
would make a run with the same envelope count as stopped by a usage limit. A 429 status is such a
field. A limit named only in the call's result text SHALL NOT count, and neither SHALL one in an
envelope whose `is_error` is `false`.

#### Scenario: Prose alone records nothing

- **WHEN** a triage call fails and only its result text mentions a usage limit, with no field the
  provider fills naming one
- **THEN** no observation is recorded
- **AND** the call is reported as the failure it otherwise is

#### Scenario: An ordinary triage failure is not a refusal

- **WHEN** a triage call fails for a reason that is not a usage limit
- **THEN** no observation is recorded
- **AND** the stage goes on to the next candidate

#### Scenario: An envelope that does not say whether it errored can still be a refusal

- **WHEN** a triage call returns no verdict, and its envelope has a 429 status and no `is_error` field
- **THEN** the call counts as refused, as a run with that envelope does

#### Scenario: An envelope that says the call succeeded is no refusal

- **WHEN** a triage call returns no verdict, and its envelope has a 429 status and `is_error: false`
- **THEN** the call does not count as refused, and no observation is recorded

#### Scenario: A 429 written as text counts

- **WHEN** a triage call fails, and its envelope gives the status as the text `"429"`, not a number
- **THEN** the call counts as refused, as a run with that envelope does

#### Scenario: A call that returned a verdict was not refused

- **WHEN** a triage call returns a verdict, and a field the provider filled in its envelope names a
  usage limit
- **THEN** no observation is recorded, and the verdict stands

### Requirement: One refusal is one observation, however many calls met it

A cycle's model stage SHALL make no further triage call once one is refused, whether or not a seat
was named for it. The stage SHALL record at most one observation of the refusal, without reading the
log first. After a call that fails for any other reason, the stage SHALL go on to the next candidate.

#### Scenario: Many refused calls record one row

- **WHEN** a cycle's model stage would meet the same refusal on each of several candidates
- **THEN** exactly one observation is recorded for that seat and window
- **AND** no further triage call is made in that stage

#### Scenario: A refusal with no seat stops the stage too

- **WHEN** an organization declares no seats, and the provider refuses a triage call
- **THEN** no further triage call is made in that stage

#### Scenario: Exactly-once is not read-modify-write

- **WHEN** an observation is recorded for a triage refusal
- **THEN** the log is not read first to decide whether to write
- **AND** two Igors recording refusals on the same seat neither lose a row nor depend on having
  read each other's

#### Scenario: A later cycle records its own refusal

- **WHEN** a subsequent cycle meets a refusal on the same seat and window
- **THEN** it records its own observation

### Requirement: Verdicts reached before a triage refusal stand

A refusal SHALL change no verdict its stage had already reached, and SHALL leave the cost of the
stage's calls counted.

#### Scenario: Earlier verdicts survive the refusal

- **WHEN** some candidates were triaged before the refusal was met
- **THEN** their verdicts stand and are acted on as usual
- **AND** the cost already reported for them is still counted

#### Scenario: The refused call's own cost is counted

- **WHEN** the envelope of a refused triage call states a cost
- **THEN** that cost is counted in the cycle's triage cost

### Requirement: A candidate whose triage call was refused is left untriaged

Where the provider refuses the triage call about a candidate, Igor SHALL treat the candidate as if
no call had been made about it, because the seat is at fault. It is then untriaged under
`work-triage`'s *A candidate left untriaged is not a candidate triage decided about*, and not a
failure under `work-discovery`'s *A failed triage call leaves the candidate in the pool*. The reason
recorded for the candidate SHALL name the refusal.

#### Scenario: A refused candidate comes back

- **WHEN** the provider refuses the triage call about a candidate
- **THEN** the candidate is recorded as untriaged, naming the refusal as the reason
- **AND** the refusal does not make it one of the candidates whose ids `work-discovery` keeps because
  their triage call failed
- **AND** it comes back in a later cycle as any candidate left untriaged does
