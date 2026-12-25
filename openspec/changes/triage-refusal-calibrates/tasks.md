## 1. The envelope boundary carries the limit fields

- [ ] 1.1 `TriageResponse` (`src/triage.ts`) gains `api_error_status`, `terminal_reason`,
      `stop_reason` and `rate_limit_info`, named as the envelope names them, and `is_error`
      as the envelope held it, absent where it was absent, so a `TriageResponse` satisfies what
      `usageLimit` asks of a `WorkerOutput`. The existing `isError` would not do: `parseEnvelope` sets
      it to `false` where the envelope has no `is_error`, and `usageLimit` ignores every envelope
      whose flag is `false`. A call the
      provider reports as successful still never counts as a refusal
- [ ] 1.2 `parseEnvelope` admits each under the discipline already stated there — the type it
      claims or absent, never coerced — and its doc comment says the boundary now passes
      classification inputs as well as the arithmetic it was written about
- [ ] 1.3 Tests: a wrong-typed `api_error_status` is dropped rather than admitted; the existing
      `result` / `costUsd` / `isError` behaviour is unchanged; a successful call carrying a
      limit in a provider-filled field records nothing; a call with a 429 status, no `is_error` and
      no verdict counts as refused

## 2. One recogniser, reached from triage

- [ ] 2.1 The refusal is recognised by `usageLimit` (`src/execute.ts`), called on the
      `TriageResponse`; no second pattern list is added
- [ ] 2.2 `structuralLimit` gates it: a limit named only in `result` does not record an observation
- [ ] 2.3 Both paths a refusal can arrive on are covered. `runClaude` attaches the envelope to
      `TriageError` only where the child exited non-zero; `verdictOf` throws with **no** envelope
      where the call exited zero with `is_error` set, and a refusal arriving that way would be
      invisible to the recogniser
- [ ] 2.4 Tests: each structural signal recognised; a prose-only limit refused; an exit-zero
      errored envelope recognised
- [ ] 2.5 Record every recognised refusal from the envelope. Under `--output-format json` no
      `rate_limit_event` arrives, so *A triage refusal recorded from its event is recorded once*
      needs a check only if triage reads the stream by the time this change is built. If it does,
      build the check and test it with a hand-built event. If it does not, add the scenario *A
      refusal recorded from the call's event is not recorded again* to spec-trace's baseline file,
      which lists the scenarios no test covers

## 3. The stage stops, and the batch reports one refusal

- [ ] 3.1 `triageBatch` stops making calls once a refusal is recognised, rather than continuing as
      it does for an ordinary failure, also where no seat was named
- [ ] 3.2 `TriageBatch` carries the refusal — the window and reset concluded — once, not per
      candidate, and names the candidates it did not reach
- [ ] 3.3 Costs and verdicts already collected are returned unchanged; the refused call's own
      envelope cost is counted as any other failing call's is
- [ ] 3.4 Tests: nine candidates and a refusal on the second yields one refusal on the batch, one
      verdict, and seven untouched; a non-limit failure still continues the batch

## 4. The cycle writes the observation

- [ ] 4.1 `planCycle` (`src/loop.ts`) calls `recordObservation` once after the batch returns, where
      the batch reported a refusal and `gate?.seat` is defined, with `percentUsed: 100`, the window
      from `limitWindow`, the reset where one was placed, and `source: 'limit'`
- [ ] 4.2 Nothing reads `capacity.ndjson` to decide whether to write
- [ ] 4.3 The write failing does not fail the cycle, and is reported the way the other
      non-fatal cycle writes are
- [ ] 4.4 The candidates the stage did not reach are recorded as untriaged, naming the refusal,
      and hold the source's watermark back through `report.untriaged`, #70's path, under
      work-triage's *A candidate left untriaged is not a candidate triage decided about*. The
      refused candidate is recorded the same way, not left in `report.failures`, and if #99 is built
      the refusal does not add it to the candidates #99 carries
- [ ] 4.5 Tests: one refusal writes one row naming the gate's seat; a refusal with no seats
      declared writes nothing; a cycle with no refusal writes nothing; a preview that meets a
      refusal writes nothing; the refused candidate holds the mark; if #99 is built, a carried
      candidate whose call is refused stays carried and holds no mark
- [ ] 4.6 If [#143](https://github.com/adamstallard/igor/pull/143)'s gate is built first, check that
      it reads the row this change writes as a 100% reading until the window the row
      names resets or a newer reading shows room, and that #143's hourly probe is made of a seat
      held by the row
- [ ] 4.7 Keep the refused call's raw envelope in `refusals/` on the state branch, as
      `recordExecution` keeps a refused run's, naming the seat, the candidate and the triage stage,
      with no transcript pointer. No real refusal has been captured (#57), and triage is the
      likeliest place to meet the first. Test that a refused triage call writes one file

## 5. Left for a captured refusal

- [ ] 5.3 Collect evidence on whether an `api_error_status` 429 can be a transient throttle rather
      than an exhausted window (#57): a refused seat whose next probe reads room is one sign
      of a throttle.
      Record it in `seat-budget`'s decision record. The spec does not wait for it: design.md's
      *Every 429 counts as an exhausted window* says what a wrong guess costs

## 6. At archive

- [ ] 6.1 Move design.md's *Decisions* into `openspec/specs/seat-budget/decisions.md`, as
      Rationale entries for the requirements they explain and a Constraint entry for §6.3's rule
      that only a reserved seat depends on the stream for a reading. [#143](https://github.com/adamstallard/igor/pull/143)
      creates that record, so the move waits for it rather than creating a competing file
