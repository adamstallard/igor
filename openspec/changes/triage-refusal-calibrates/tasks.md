## 1. The envelope boundary carries the limit fields

- [x] 1.1 `TriageResponse` (`src/triage.ts`) gains `api_error_status`, `terminal_reason`,
      `stop_reason` and `rate_limit_info`, named as the envelope names them, and `is_error`
      as the envelope held it, absent where it was absent, so a `TriageResponse` satisfies what
      `usageLimit` asks of a `WorkerOutput`. The existing `isError` would not do: `parseEnvelope` sets
      it to `false` where the envelope has no `is_error`, and `usageLimit` ignores every envelope
      whose flag is `false`. A call the
      provider reports as successful still never counts as a refusal
- [x] 1.2 `parseEnvelope` admits each of those fields by the rule its doc comment already states:
      the field has the type it claims or is absent, and is never coerced. The doc comment also says the boundary now passes
      classification inputs as well as the arithmetic it was written about. These typed fields are
      for `usageLimit`. The triage refusal record doesn't copy its values from them (task 4.8)
- [x] 1.3 Tests: an `api_error_status` that is a number or a string is admitted as it is, so a 429
      held as text counts as a refusal, and one of any other type is absent from the typed field; a
      call with a 429 status, `is_error: false` and no verdict is not counted as a refusal; the
      existing `result` / `costUsd` / `isError` behaviour is unchanged; a successful call carrying a limit in a
      provider-filled field records nothing; a call with a 429 status, no `is_error` and no verdict
      counts as refused

## 2. One recogniser, reached from triage

- [x] 2.1 The refusal is recognised by `usageLimit` (`src/execute.ts`), called on a copy of the
      `TriageResponse` without its `result`; no second pattern list is added. `usageLimit` reads
      both a limit and a reset from `result`, so without it neither can come from text that quotes
      the item. `limitWindow` then gives the window from that reset. Don't change what `usageLimit`
      does for a run
- [x] 2.2 A comment where the copy is made says why `result` is left out: an item's text must not be
      able to make a seat look full
- [x] 2.3 Recognise a refusal on every path it can arrive on, including those where the error holds
      no envelope. `runClaude` attaches the envelope to
      `TriageError` only where the child exited non-zero; `verdictOf` throws with **no** envelope
      where the call exited zero with `is_error` set or with no `result`, and so does `parseVerdict`
      where the result holds no readable verdict. A refusal arriving where the envelope is dropped
      would be invisible to the recogniser
- [x] 2.4 Tests: a limit recognised from each field the provider fills; a limit named only in prose not counted as a
      refusal; an errored envelope from a call that exited zero recognised as a refusal; an envelope
      from such a call with a 429 status, no `is_error` and no readable verdict recognised as one
      too
- [x] 2.5 One test for each scenario of *A triage refusal's reset comes only from
      `rate_limit_info`*. In *A date in the refusal's text does not keep Igor off the seat*, the
      `result` holds `until` and an ISO instant six days after the test's clock. Given the whole
      envelope, `usageLimit` reads that instant as the reset, so the test fails if `result` is
      passed on. Keep the date less than seven days ahead. On the branch of
      [#143](https://github.com/adamstallard/igor/pull/143), `usageLimit` ignores a reset further
      away than that, so with that code and a later date, the test would pass even if `result` were
      passed on

## 3. The stage stops, and the batch reports one refusal

- [x] 3.1 `triageBatch` stops making calls once a refusal is recognised, rather than continuing as
      it does for an ordinary failure, also where no seat was named
- [x] 3.2 `TriageBatch` carries the refusal — the window and reset concluded — once, not per
      candidate, and names the candidates it did not reach
- [x] 3.3 Costs and verdicts already collected are returned unchanged; the refused call's own
      envelope cost is counted as any other failing call's is
- [x] 3.4 Tests: nine candidates and a refusal on the second yields one refusal on the batch, one
      verdict, and seven untouched; a non-limit failure still continues the batch

## 4. The cycle writes the observation

- [x] 4.1 `planCycle` (`src/loop.ts`) calls `recordObservation` once after the batch returns, where
      the batch reported a refusal, `gate?.seat` is defined and the cycle is not a preview, with
      `percentUsed: 100`, the window from `limitWindow`, the reset where `usageLimit` worked one
      out, and `source: 'limit'`
- [x] 4.2 Don't read `capacity.ndjson` to decide whether to write the observation: the batch reports
      a refusal once, so there is one write
- [x] 4.3 The write failing does not fail the cycle, and is reported the way the other
      non-fatal cycle writes are
- [x] 4.4 The candidates the stage did not reach are recorded as untriaged, naming the refusal,
      and hold the source's watermark back through `report.untriaged`, under
      work-triage's *A candidate left untriaged is not a candidate triage decided about*. The
      refused candidate is recorded the same way, not left in `report.failures`, and if #99 is built
      the refusal does not add it to the candidates #99 carries
- [x] 4.5 Tests: one refusal writes one row naming the gate's seat; a refusal with no seats declared
      writes no observation; a cycle with no refusal writes no observation; a preview that meets a
      refusal writes neither an observation nor a triage refusal record; an observation that cannot
      be written leaves the cycle running and is named in its report; the refused candidate holds
      the mark; if #99 is built, a candidate it already carries, meaning one whose earlier triage
      call failed and whose id is kept, stays carried when its call is refused, and holds no mark
- [ ] 4.6 Check that the gate [#143](https://github.com/adamstallard/igor/pull/143) builds reads the
      row this change writes as a 100% reading, until the row's window resets or a newer reading
      shows room. Check too that while the row holds a seat, #143's hourly seat probe, a small model
      call that reads the seat's usage, still runs on it
- [x] 4.7 Write the triage refusal record in `planCycle` (`src/loop.ts`), naming the file with
      `refusalPath` and writing it with `writeState`. `recordExecution` (`src/execute.ts`) writes a
      refused run's file that way. Build it from the fields that seat-budget's *A triage refusal
      record keeps only listed fields* and *A triage refusal record keeps part of the limit's state*
      list, never by copying the envelope and deleting from it, so that a field Claude Code adds
      later is left out. `TriageError` gains the exit code, which the record holds. To name the fields
      that showed the limit, call the existing `limitSignals` on the copy that task 2.1 makes. Give
      the write its own `catch`, as `recordExecution` does
- [x] 4.8 Build *A triage refusal record keeps no value that could be prose* in one function that
      every value copied into the record passes through. `parseEnvelope` calls it on each field that
      the two requirements named in task 4.7 list, where the envelope holds that field, and passes
      the value as the envelope held it, not as task 1.2 types it. So a null `api_error_status` or a
      number in `terminal_reason` is kept. Only a value of a kind that *A triage refusal record keeps
      no value that could be prose* doesn't allow, such as a sentence or an object, is left out and
      its field named as left out. `TriageResponse` gains one field for the record, holding the
      values kept and the names of the fields left out. The record copies the envelope's values only
      from there, never from the raw envelope
- [x] 4.9 Make the reason recorded for the refused candidate a fixed text of Igor's own.
      `recordDecisions` writes that reason to the state branch, which can be public, and the call's
      message can quote the item
- [x] 4.10 One test for each scenario of *No message of a refused triage call is published* and of
      the five `seat-budget` requirements whose titles name the triage refusal record. One of these
      tests puts a marker text in the item's title, in the `result` and in stderr, and finds it in no
      file written to the state branch for the refusal. Add a test of a refusal that
      `rate_limit_info`'s `status` shows, with a null `api_error_status` and a number in
      `terminal_reason`: the record holds both values and names neither field as left out
- [x] 4.11 In `docs/deployment.md`, describe the two kinds of file in `refusals/`. A run's file holds
  the whole envelope, `outcome`, how the run ended, and `matched`, the fields that named the limit.
  Say too what a refused triage call's file holds

## 5. Moved to #57

- [x] 5.3 Moved, which is why this is ticked: two facts can be learned only from a real refusal, so
      finding them out is now part of [#57](https://github.com/adamstallard/igor/issues/57). One is
      whether a refusal's envelope names the limit in any field that `usageLimit` reads. For a
      used-up session it does: the refused call captured for #143 has a 429 status. For a used-up
      week it is still unknown, because no such refusal has been captured. Where no such field names
      the limit, Igor treats the call as an ordinary failure, reports it as one, and goes on to the
      next candidate. The other is whether a 429 can be a brief throttle rather than a used-up
      window. Until that is known, every 429 counts as a used-up window

## 6. At archive

- [ ] 6.1 Archive this change once the changes in [#99](https://github.com/adamstallard/igor/pull/99)
  and [#143](https://github.com/adamstallard/igor/pull/143) are archived, because it cites #99's
  requirement *A failed triage call leaves the candidate in the pool* and #143's *A refusal from an
  envelope is assigned a window by its reset*. This change, #143 and [#82](https://github.com/adamstallard/igor/pull/82)
  each create `openspec/specs/seat-budget/decisions.md`. Keep #143's entries there, and #82's if it
  is on `main` first, and add this change's
