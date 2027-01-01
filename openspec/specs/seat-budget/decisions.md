# seat-budget: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A refusal met during triage is recorded as a full reading of the seat that refused.**
  Triage makes the first model calls of a cycle, so a used-up window is likely to be met there
  first. The observation comes from the call's envelope, because a triage call prints no stream and
  so gets no `rate_limit_event`, the event in which a worker run's stream reports the seat's usage.
  The observation names no model, because the only limit seen that covers a single model is on Fable,
  which Igor does not run.
  Evidence: on `main` at `841e0e0b`, a provider refusal met during triage is recorded nowhere as a reading of the seat, [#55](https://github.com/adamstallard/igor/issues/55)
  Evidence: the JSON envelope of a `claude -p --output-format json` call that was not refused carried no `rate_limit_info` or other reading, measured on Claude Code 2.1.358 on 2026-12-25, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a haiku call with `--output-format json`, refused at its start on a seat whose session was used up, printed an envelope with `is_error: true`, a 429 status and no `rate_limit_info`, so the envelope shows that the call was refused, and has no figure for how full any window is; no call refused because a seat's week was used up has been captured; measured on Claude Code 2.1.358 on 2026-12-31, in `2026-12-31-refused-triage-call.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a call with `--model fable` listed a limit of its own under `claimed` in its event, and a haiku call listed the same limit under `others`, captured on 2026-12-25, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A triage refusal's reset comes only from `rate_limit_info`.**
  A reading at 100% can hold a seat until its reset. For a refused run, Igor also looks for the
  reset in the result text. A date that the text quotes from an item could then hold the seat far
  longer than its session lasts, so for a triage call Igor does not look there. The cost is a real
  reset that only the text states. Losing one costs little: the row expires five hours after the
  refusal, and if the window is still full, the next triage call is refused and recorded again. A
  reset stated only in the text does occur. One refusal has been captured from a call made with the
  options that Igor gives a triage call, and its reset stands only in its result text, as "resets
  7pm" and a time zone. Igor does not read a reset from that wording either, because on another call
  the result text can hold the same words quoted from the item, and nothing marks whose words they
  are. Reading it would let Igor use the seat again at the session's real reset, and not when the
  row expires, at most five hours later. In most cases Igor learns before the row expires that the
  seat has room again, because [#143](https://github.com/adamstallard/igor/pull/143) specifies that
  `igor serve` makes a small call every hour on a seat that a refusal is holding, to read its usage.
  There is a second reason not to read a reset from "resets 7pm". It gives no date, and nobody has
  seen how the provider words the reset when a seat's week is used up. If that wording gives no date
  either, Igor could take the reset for one days too early.
  Evidence: the result text of a call refused at its start was "You've hit your 5-hour limit · resets 7pm", followed by a time zone, and no field of the envelope gave the reset, measured on Claude Code 2.1.358 on 2026-12-31, in `2026-12-31-refused-triage-call.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: on `main` at `841e0e0b`, `usageLimit` was given an envelope with a 429 status, no `rate_limit_info` and the result text `The item asks to wait until 2027-06-01T00:00:00Z before the migration.`, and it returned that date as the reset, run on 2026-12-25, [src/execute.ts](https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L478-L489)
- **Rationale: A triage refusal is recognised from a provider-filled field.**
  A call's result text is either the model's answer about an item or an error message, and nothing
  marks which. So an item about rate limits can put the words of a refusal there. For a triage call,
  the check for a limit in a provider-filled field is all that decides whether a row is written, so
  a false match would record a seat as full when it was not.
  Every 429 counts, although the provider's API also sends one for a short burst of requests, and
  nobody has captured whether a subscription seat gets such a 429. Counting one wrongly costs idle
  time on the seat. The row stops Igor starting work on the seat.
  [#143](https://github.com/adamstallard/igor/pull/143) specifies that `igor serve` then makes a
  small model call on the seat every hour, a *probe*, to read its usage, so the idle time is usually
  about an hour. Without a probe it lasts until the reset, or for five hours if the refusal named
  none. `igor run`, which a person starts for a single cycle, makes no probe
  ([#171](https://github.com/adamstallard/igor/pull/171)). `igor serve` makes none on a seat with no
  token to probe with, or on a seat that is spending extra usage, which is paid usage past the
  plan's limits.
  Evidence: the triage prompt holds the item's title and body, and asks the model for a one-sentence reason, which comes back in `result`, [src/triage.ts](https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/triage.ts#L46-L84)
  Evidence: a call with a bad token returned `is_error: true`, `api_error_status: 401`, `terminal_reason: "api_error"` and, as its `result`, Claude Code's own text, `Failed to authenticate. API Error: 401 Invalid bearer token`, [#57](https://github.com/adamstallard/igor/issues/57)
  Evidence: the provider documents a 429 for "a sharp increase in usage", which can come "even while you're under" the rate limits, for organizations that use its API, read on 2026-12-25, [Rate limits](https://platform.claude.com/docs/en/api/rate-limits#ramp-limits)
- **Rationale: One refusal is one observation, however many calls met it.**
  A used-up window refuses every later call too. Without the stop, one refusal would become one row
  for each remaining candidate, in a log from which nothing is removed, and each row would cost a
  call that achieves nothing. Stopping also leaves the stage nothing to look up in the log before it
  writes.
  Evidence: on `main` at `841e0e0b`, `triageBatch` was given nine candidates and a stub that refuses every call with a 429, and it made nine calls and returned nine failures, run on 2026-12-25, [src/triage.ts](https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/triage.ts#L240-L276)
- **Rationale: A candidate whose triage call was refused is left untriaged.**
  A source's watermark marks how far discovery has read, and a candidate it has passed is not seen
  again unless the candidate changes. The refusal came from the seat, so nothing about the candidate
  will change to bring it back. Igor can hold the mark for a candidate recorded as untriaged. If the
  refused candidate were recorded as a failure instead, the mark could pass it. Igor would then keep
  it by its id, in a list that holds only a few candidates for each source. When the list is full,
  Igor drops the candidate that has been on it longest. So a refusal, which says nothing about its own
  candidate, could make Igor drop another.
  Evidence: on `main` at `841e0e0b`, `triageBatch` was given nine candidates and a stub that refuses every call with a 429, and it returned all nine as failures, run on 2026-12-25, [src/triage.ts](https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/triage.ts#L240-L276)
  Evidence: `MAX_CARRIED`, the number of failed candidates a source keeps by id once its mark has passed them, is 3, [src/discovery.ts](https://github.com/adamstallard/igor/blob/b9cbc4949a96e505967730e3c7df2d953f90e8cd/src/discovery.ts#L39-L50)
- **Rationale: A triage refusal record keeps only listed fields.**
  Of what the provider returned for a refused triage call, Igor keeps only what is in this record.
  So a field that tells one kind of refusal from another is worth a place on the list. In the
  refusal captured, `api_error` says that a usage limit was used up. Nothing in the other listed
  fields does: the most they say of the cause is a 429 with the type `rate_limit_error`. Nobody
  knows whether a 429 for a short burst of requests has that type too. If it does, a person could
  not tell the two kinds of refusal apart without `api_error`.
  Evidence: the envelope of a haiku call refused because its seat's session was used up held `api_error: "usage_limit_reached"`, `api_error_status: 429` and `api_error_type: "rate_limit_error"`, measured on Claude Code 2.1.358 on 2026-12-31, in `2026-12-31-refused-triage-call.jsonl`, in the `captures/` of the change `read-seat-windows-from-the-stream`, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: No message of a refused triage call is published.**
  The state branch is a branch of the lore repository, where an organization keeps its Igor's
  configuration, so it is public if that repository is. A message can quote the item, whether the
  model or the provider wrote it. The model's answer is about the item, and the provider's error
  messages can quote values from the request, which holds the item. The refusals captured so far,
  all for a used-up session, have a message that quotes nothing from the request, but they cannot
  show that no refusal's message ever does. A message might seem safe to publish where the call
  spent no tokens, since then no model wrote it. It is kept out too, because a message the provider
  wrote can quote the request. The cost is that Igor's record of a triage refusal leaves out how the
  provider worded the reset time. Of the files that Igor writes, only those about refused worker
  runs show how the provider words a reset.
  Evidence: the triage prompt holds the item's title and body, and asks the model for a one-sentence reason, which comes back in `result`, [src/triage.ts](https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/triage.ts#L46-L84)
  Evidence: a call with a bad token returned `is_error: true`, `api_error_status: 401`, `terminal_reason: "api_error"` and, as its `result`, Claude Code's own text, `Failed to authenticate. API Error: 401 Invalid bearer token`, [#57](https://github.com/adamstallard/igor/issues/57)
  Evidence: the provider documents an error message that quotes a value from the request, `messages.N: output_config.effort 'low' differs from the 'high' in effect before it`, read on 2026-12-25, [Claude API errors](https://platform.claude.com/docs/en/api/errors)
  Evidence: on `main` at `841e0e0b`, the reason recorded for each untriaged candidate is written to the state branch, [src/loop.ts](https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/loop.ts#L1681)
