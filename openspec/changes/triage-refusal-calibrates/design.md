## What the row is for

On `main`, a refused run writes an observation at 100%, one row in `capacity.ndjson`, and this change
writes the same row for a refused triage call. The row keeps work off the seat. Under the open pull
request [#143](https://github.com/adamstallard/igor/pull/143), it does so until the window it names
resets or a newer reading shows room, as that change's requirement *A seat at 100% is spent until its
window resets or a newer reading shows room* says.

Triage is the first model call of a cycle, so an exhausted window is likelier to be discovered there
than anywhere else, and the refusal proves the window was full at a known instant.

#143 also specifies a gate that admits work on a seat only
while its latest reading is below a threshold that rises toward 100% as the window nears its reset
(`docs/architecture.md` §6.3.4), in place of the dollar bound `(1 − reserve) × capacity` on `main`.
That gate counts a refusal as a 100% reading until the refused window resets or a newer reading shows
room. If #143 is built before this change, task 4.6 of this change checks that its gate reads this
change's row that way.

## A seat's windows can be read from the worker's output stream

`docs/architecture.md` §6.3.3, measured 2026-09-27: a worker run under a `setup-token`
credential, `claude -p … --output-format stream-json --verbose`, emits a `rate_limit_event`
carrying both windows, each with a `utilization` from 0 to 1 and a `resetsAt` in epoch seconds,
and a `status` of `allowed`, `allowed_warning` or `rejected`. It is read with the seat's own
credential and nobody has to be signed in. Reading it is specified on #143
(`read-seat-windows-from-the-stream`).

So a refusal is not the only route to a reading of a fleet seat. **It is still the only
route that needs no stream event**, and the stream is undocumented. #143's hourly probe reads the
stream too. In §6.3 only a reserved seat, one that keeps part of its usage for its owner, depends on
the stream: with no stream reading, Igor starts no work on it. The event's `rejected` shape has not been captured;
issue #57 waits for a capture.

**Triage does not see the event today.** `runClaude` in `src/triage.ts` passes `--output-format
json`, with no `stream-json` and no `--verbose`, so it gets one terminal envelope and no event
lines. The envelope of a call that was not refused carries no `rate_limit_info` field (#143's task
11.1, Claude Code 2.1.358, 2026-12-25). Whether a refused call's envelope carries one has not been
measured; task 1.1 has `parseEnvelope`, which drops every field it does not name, keep this one
where it is present.

**Once the gate reads the stream from worker runs**, a seat nearing exhaustion can be known before
triage spends on it, so the case this change covers (the gate named a seat and was wrong) should
become rarer. It does not go away: a seat whose last worker run was long ago, or whose owner spent
it since, still reaches triage with a stale figure.

## Decisions

### This change owns the record of a triage refusal

#143's *A refusal the stream reports is not recorded twice* covers a worker run, and #143 records
nothing from a triage call. So this change says how a triage refusal is recorded: once, from the
envelope. Triage runs `--output-format json` and receives no events, so no refusal can be recorded
from an event as well, and this change has no rule for that case. #143's task 11.3 files an issue
whose work may switch triage to the stream. A change that does so has to say that a refusal recorded
from the event is not recorded again from the envelope, as #143 says for a run.

Neither change has to be built before the other.

### A triage refusal names no model

The row names the session or the week, decided from the reset as `limitWindow` does for a refused
run: the week where the reset is more than five hours away, and otherwise the session, and never a
window scoped to one model. So the gate, reading that row, keeps all work off the seat, whichever
model the work uses, as a refused run's row does. Igor tracks no separate limit on one model: the
only one seen is on a model Igor doesn't run, and under #143 no budget decision reads one.
`seat-budget` requires an observation of a window scoped to one model to record that model. A
refusal's row is not such an observation, because a refusal does not say which window was full, and
Igor works that out from its reset time. *Rejected:* recording `TRIAGE_MODEL`, or a model the
refusal names, on the row, which would feed a limit nothing reads.

### Every 429 counts as an exhausted window

Nobody has captured whether a 429 can also be a transient throttle, one the provider lifts within
minutes (#57). The spec counts it as a usage limit, as `limitSignals` in `src/execute.ts` does for a
run.

A wrong guess costs little once #143 is built. The row is then a reading at 100% like any other, so
under #143's *A seat held by a reading is probed once an hour* `igor serve` probes the seat, and
under its *A newer reading of an instance replaces an older one* a probe that reads room reopens it.
So a transient 429 usually keeps work off the seat for about an hour, not until the refused window
resets. The hold lasts longer where the seat names no token to probe with, where the probe gets no
usable answer, which puts off the next probe for five hours, or where the seat is spending extra
usage, paid usage past its plan's limits: #143 does not probe such a seat, since the probe could
itself cost money. Under `igor run`, which makes no probe, and on `main` until #143 is built, the
hold lasts until the reset, or for a row with no reset, five hours. Task 5.3 collects evidence on
whether a 429 can be a transient throttle.

### How a triage refusal is recognised and recorded

- **One recogniser.** The patterns that say what a refusal looks like are unverified against a
  live one. A second reader written for triage would be a second thing to correct when the first
  live refusal is captured, with nothing to show the two had drifted apart.
- **A provider-filled field, never the result text.** That text is model output written about an
  item, so an item about rate limits says the same words. A run's outcome is classified by other
  means before its observation is written; a triage call has only the recogniser's verdict, so a
  false match there goes straight into a row asserting a seat was full when it was not.
- **The finished-call guard carries over.** `usageLimit` ignores an envelope whose `is_error` is
  `false`, so a call the provider reports as successful never counts. An envelope that
  names a usage limit and has no `is_error` still counts, for a run and for triage alike. `TriageResponse` turns a missing flag into `false`,
  so the flag has to reach `usageLimit` as the envelope held it (task 1.1).
- **No seat, no row.** An observation must name a seat, and a call made on a credential no seat
  names is attributable to none.

### The envelope widens, under its own discipline

`parseEnvelope` returns only `result`, `costUsd` and `isError`, so nothing downstream can see the
fields a recogniser reads. Its doc comment gives its strictness an arithmetic reason (`0 + "0.02"`
is `"00.02"`). The limit fields are classification inputs nothing sums, so that hazard does not
extend to them, provided each is admitted as the type it claims or not at all.

### One row per stage comes from the loop, not from the writer

A stage that meets one exhausted window meets the same refusal on every call it makes, so its
calls carry one fact. A later cycle, or another Igor, that meets a refusal has met it again, at a
later instant, which is a fact of its own and gets its own row, as the log's append-only rule
allows.

- A writer that reads the log to ask whether a seat and window are already recorded is a
  read-modify-write: two Igors sharing a state branch can both read before either writes. It is
  also unnecessary where the refusal is an exhausted window, which refuses the next call too, so a
  stage that stops at the first refusal has one refusal to record.
- Without the stop, one refusal met by one stage becomes one row per candidate, all for the same
  full window, permanently, since nothing removes rows from an append-only log. Each refused call is
  also a spawn that achieves nothing.
- Stopping the stage at a refusal waits one cycle even where the pool has another seat with
  headroom, since the gate named this seat for the stage and is not asked again within it. That
  wait is accepted: it costs one cycle's triage, and re-resolving the gate mid-batch would split
  one stage's calls across seats.
- The untriaged candidates must come back. A source's watermark marks how far discovery has read,
  and a candidate the mark passes is never seen again unless it changes; these were stopped by the
  seat, not by anything about them, so nothing about them will change to bring them back.
  work-triage's *A candidate left untriaged is not a candidate triage decided about* already holds
  the mark for the candidates the stage did not reach. That requirement covers only a candidate no
  model call was made about, so this change's *A candidate whose triage call was refused is left
  untriaged* counts the refused call as one that was not made, which brings the refused candidate
  under it. On `main` the refused candidate lands in `report.failures`, and only a candidate
  recorded as untriaged holds the mark, so the mark passes it. *Rejected:* leaving the refused
  candidate to #99, which keeps a bounded number of candidates whose triage call failed and offers
  them again. The refusal is the seat's fault, so the candidate should not take one of those places.
- **A preview records nothing.** A preview decides nothing and leaves the watermark where it found
  it (work-discovery's *A preview leaves the mark where it found it*), and `planCycle` runs for
  previews too, so the write is skipped there.
- Verdicts reached before the refusal stand. They were paid for and are correct, and discarding
  them would waste work a refusal gives no reason to redo.

### Where these go at archive

The reasoning above with evidence belongs in `seat-budget`'s decision record, as Rationale entries
for the requirements it explains. [#143](https://github.com/adamstallard/igor/pull/143) creates that
record. Task 6.1 moves the reasoning there, at archive.

## Open Questions

Three facts are unmeasured, and the spec waits for none of them:

- **What a real usage-limit refusal's envelope holds** (#57). None has been captured, so nobody
  knows whether even one of the fields the recogniser reads names the limit. Where none does, the
  call is an ordinary failure: the stage goes on to the next candidate, and Igor records no
  observation and keeps no envelope.
- **Whether a 429 can be a transient throttle** (task 5.3). Until it is known, every 429 counts as an
  exhausted window, and *Every 429 counts as an exhausted window* above says what a wrong guess costs.
- **Whether a refused triage call's envelope carries `rate_limit_info`.** The envelope of a call that
  was not refused carries none (#143's task 11.1). Task 1.1 admits the
  field where it is present, and where it is absent the recogniser has the envelope's other limit
  fields, such as `api_error_status`.
