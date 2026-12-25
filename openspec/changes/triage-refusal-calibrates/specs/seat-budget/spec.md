## ADDED Requirements

### Requirement: A refusal met during triage is recorded as a full reading of the seat that refused

Where the provider refuses a triage call on a seat the budget gate named, an observation at 100%
SHALL be recorded for that seat from the call's envelope, the JSON result it prints on exit, with
source `limit`. The observation SHALL name no model. A preview, a cycle run only to show what it
would do, SHALL record none. A write that fails SHALL NOT stop the cycle.

#### Scenario: A refused triage call records the observation

- **WHEN** the provider refuses a triage call on a seat the gate named, and the call's
  `rate_limit_info` names a reset still to come
- **THEN** an observation is recorded at 100% for that seat and window, with source `limit`
- **AND** that reset is recorded with it

#### Scenario: The same reading as a refused run

- **WHEN** a triage refusal and a run's refusal have the same envelope, whose `rate_limit_info`
  names a reset still to come
- **THEN** the same window is concluded and the same reset is recorded for each
- **AND** neither observation names a model

#### Scenario: A preview records no refusal

- **WHEN** a preview of a cycle meets a triage refusal
- **THEN** no observation is recorded

#### Scenario: The observation cannot be written

- **WHEN** writing the observation of a triage refusal fails
- **THEN** the cycle goes on, and its report says that the observation was not written

#### Scenario: A refusal with no seat behind it records nothing

- **WHEN** an organization declares no seats, so budget is not enforced and the triage call is made
  with no seat named, and the provider refuses it
- **THEN** no observation is recorded
- **AND** nothing is attributed to a seat that was not named

### Requirement: A triage refusal's reset comes only from `rate_limit_info`

The reset recorded for a triage refusal SHALL be read only from its envelope's `rate_limit_info`,
never from its result text or error output, because that text can quote the item, and an item must
not be able to keep Igor off a seat. Where `rate_limit_info` names no reset, or one already past,
the refusal SHALL be recorded without a reset.

#### Scenario: A date in the refusal's text does not keep Igor off the seat

- **WHEN** a triage call is refused with a 429 status and no `rate_limit_info`, and its result text
  quotes from the item the words "until" and a date months ahead, which Igor would read as the reset
  if a run had been refused
- **THEN** the observation is recorded without a reset, for the session
- **AND** it does not keep Igor off the seat until that date: it expires five hours after it was
  taken, as any observation of a session without a reset does

#### Scenario: A reset in `rate_limit_info` is used, not a date in the text

- **WHEN** a refused triage call's `rate_limit_info` names a reset two hours ahead, and its result
  text names a date months ahead
- **THEN** the reset recorded is the one two hours ahead, and the window is the session

#### Scenario: A reset already past is not recorded

- **WHEN** a refused triage call's `rate_limit_info` names a reset already past
- **THEN** the observation is recorded without a reset

### Requirement: A triage refusal's window is inferred only from its reset

A triage refusal SHALL be recorded for the week where its recorded reset is more than five hours
away, and otherwise for the session. A refusal recorded without a reset SHALL be recorded for the
session, the shorter hold, since no field Igor trusts says which window was full. The window SHALL
NOT be read from the call's result text or error output.

#### Scenario: A reset days ahead means the week

- **WHEN** a refused triage call's `rate_limit_info` names a reset three days ahead
- **THEN** the observation is recorded for the week, with that reset

#### Scenario: A week about to reset is recorded as the session

- **WHEN** the week is full, and a refused triage call's `rate_limit_info` names its reset, two hours
  ahead
- **THEN** the observation is recorded for the session, with that reset
- **AND** the seat is held until that reset, as it would be had the week been recorded

#### Scenario: A window named only in the text is not used

- **WHEN** a triage call is refused with a 429 status and no `rate_limit_info`, and its result text
  says that the weekly limit is reached
- **THEN** the observation is recorded for the session, without a reset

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
was named for it. Where another seat has room, this delays the remaining candidates by one cycle,
since the next cycle chooses a seat again. The stage SHALL record at most one observation of the
refusal, without reading the log first. After a call that fails for any other reason, the stage
SHALL go on to the next candidate.

#### Scenario: Many refused calls record one row

- **WHEN** a cycle's model stage would meet the same refusal on each of several candidates
- **THEN** exactly one observation is recorded for that seat and window
- **AND** no further triage call is made in that stage

#### Scenario: A refusal with no seat stops the stage too

- **WHEN** an organization declares no seats, and the provider refuses a triage call
- **THEN** no further triage call is made in that stage

#### Scenario: Another seat with room waits for the next cycle

- **WHEN** a triage call is refused on a seat, and another seat that serves the role has room
- **THEN** no further triage call is made in that stage, on either seat
- **AND** the next cycle chooses a seat for its triage calls as any cycle does

#### Scenario: A failure that is no refusal does not stop the stage

- **WHEN** a triage call fails for a reason that is not a usage limit, and candidates remain
- **THEN** the stage makes the triage call about the next candidate

#### Scenario: Exactly-once is not read-modify-write

- **WHEN** an observation is recorded for a triage refusal
- **THEN** the log is not read first to decide whether to write

#### Scenario: A later cycle records its own refusal

- **WHEN** a subsequent cycle meets a refusal on the same seat and window
- **THEN** it records its own observation

### Requirement: Verdicts reached before a triage refusal stand

A refusal SHALL change no verdict its stage had already reached, because the refusal says nothing
against an answer an earlier call gave. It SHALL leave the cost of the stage's calls counted.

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
- **AND** `work-discovery`, which keeps the ids of candidates whose triage call failed, does not keep
  this candidate's id because of the refusal
- **AND** a later cycle considers it again under the same conditions as any other candidate left
  untriaged

### Requirement: A refused triage call leaves one triage refusal record

Where a triage call counts as refused, Igor SHALL write one *triage refusal record*, a file under
`refusals/` on the state branch, whether or not a seat was named for the call. The record SHALL give
`triage` as its stage, and name the candidate by its id and the seat where one was named. A preview
SHALL write none. A write that fails SHALL stop neither the observation nor the cycle.

#### Scenario: A refusal with a seat

- **WHEN** the provider refuses the triage call about `acme/web#7` on seat `s1`
- **THEN** one file is written under `refusals/`, naming the stage `triage`, `acme/web#7` and `s1`

#### Scenario: A refusal with no seat is still kept

- **WHEN** an organization declares no seats, and the provider refuses a triage call
- **THEN** a triage refusal record is written, and it names no seat

#### Scenario: A preview leaves no triage refusal record

- **WHEN** a preview of a cycle meets a triage refusal
- **THEN** no triage refusal record is written

#### Scenario: A triage refusal record cannot be written

- **WHEN** writing a triage refusal record fails
- **THEN** the observation of the refusal is still recorded, and the cycle goes on
- **AND** the cycle's report says that the record was not written

### Requirement: A triage refusal record keeps only listed fields

A triage refusal record SHALL copy nothing from what the refused call returned except the exit code,
five fields of the envelope (`is_error`, `subtype`, `api_error_status`, `terminal_reason` and
`stop_reason`) and the part of `rate_limit_info` that *A triage refusal record keeps part of the
limit's state* lists. A field that is absent SHALL be left out.

#### Scenario: The evidence is kept and nothing else is

- **WHEN** a triage call is refused, and its envelope holds `is_error: true`, a 429 status, a
  `terminal_reason` of `api_error`, a `result` and a `session_id`
- **THEN** its triage refusal record holds the exit code, `is_error`, the status and the
  `terminal_reason`
- **AND** it holds neither the `result` nor the `session_id`

### Requirement: A triage refusal record keeps part of the limit's state

From the envelope's `rate_limit_info`, a triage refusal record SHALL copy only these fields:

- `status`, `rateLimitType` and `resetsAt`, at the top level of `rate_limit_info`
- `status`, `utilization` and `resetsAt`, for each of the windows `five_hour` and `seven_day` in
  `unifiedWindows`

#### Scenario: A limit's state is kept in part

- **WHEN** a refused triage call's `rate_limit_info` holds `status: "rejected"`, `resetsAt:
  1780000000` and an `accountId`
- **THEN** its triage refusal record holds that `status` and that `resetsAt`, and not the
  `accountId`

### Requirement: A triage refusal record keeps no value that could be prose

A triage refusal record SHALL keep a listed field's value only where it is a number, `true`,
`false`, null, a date and time such as `2026-12-25T10:00:00Z`, or one word of at most 64 ASCII
letters, digits, `_` and `-`. Where a listed field holds any other value, the record SHALL leave the
value out and name the field as left out.

#### Scenario: A sentence in a provider's field is left out

- **WHEN** a refused triage call's `terminal_reason` is a sentence
- **THEN** its triage refusal record does not hold the sentence, and names `terminal_reason` as left
  out

### Requirement: A triage refusal record says what Igor concluded

A triage refusal record SHALL say which of the listed fields showed a usage limit, the window and the
reset Igor concluded, whether the call returned a result text or an error output, and how many
fields at the top level of `rate_limit_info` it left out because they are not listed.

#### Scenario: What Igor concluded is beside the evidence

- **WHEN** a triage call is refused with a 429 status and a result text, and its envelope has no
  `rate_limit_info` and names no reset
- **THEN** its triage refusal record says that `api_error_status` showed the limit, that the call
  returned a result text, and that no field of `rate_limit_info` was left out
- **AND** it gives no reset, and gives the window as the session

### Requirement: No message of a refused triage call is published

Igor SHALL NOT write the message of a refused triage call, meaning its result text or its error
output, to the state branch, because that text can quote the item. This SHALL hold for the triage
refusal record and for the reason recorded for the candidate. It SHALL hold also for a message no
model wrote, as where the call spent no tokens.

#### Scenario: A message that quotes the item is not kept

- **WHEN** a triage call is refused, and its result text holds the item's title
- **THEN** no file written to the state branch for the refusal holds the result text or any part of it

#### Scenario: A message no model wrote is not kept either

- **WHEN** a triage call is refused, and its envelope reports no tokens and holds a result text
- **THEN** the triage refusal record says that the call returned a result text, and does not hold it

#### Scenario: The candidate's reason does not quote the message

- **WHEN** a triage call is refused, and its result text or its error output holds a message
- **THEN** the reason recorded for the candidate says that the provider refused the call, and holds
  none of that message
