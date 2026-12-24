## 1. The requirement

- [x] 1.1 Add `work-discovery` requirements saying that a failure a cycle records carries the fault's
      machine-readable identity and its origin, separately readable from the sentence
- [x] 1.2 Say in the requirement that a fault must reach the record with its origin intact, since
      the record can hold only what reached it
- [x] 1.3 Say that the single line a live reader gets survives the widening, so it cannot be read
      as mandating objects in a terminal
- [x] 1.4 Say what a bound may cost and what it may not — the trace shortens, the identity and the
      origin do not
- [x] 1.5 Name what is deliberately not covered, and file the one piece this change leaves undone —
      `executions.ndjson`'s `reason`, [#98](https://github.com/adamstallard/igor/issues/98)

## 2. The record widens

- [ ] 2.1 Widen `CycleReport.failures` past `string[]` to an entry carrying the sentence, the
      fault's identity where it had one, and its origin
- [ ] 2.2 Carry the caught object, rather than a string derived from it, to each
      `report.failures.push` in `src/loop.ts` that reports a caught error. The entry for comments
      that could not be read is built from a count: carry the first error `dropStopped` or
      `dropDeferred` caught. Today both functions discard that error
- [ ] 2.3 Write the structured parts into `decisions.ndjson` beside the sentence, not in place of it
- [ ] 2.4 Keep the two CLI readers rendering one line each (`src/cli.ts:370`, `src/cli.ts:660`)
- [ ] 2.5 Bound the entry so the identity and the origin survive and the trace is what shortens; the
      existing `error.message.slice(0, 80)` at `src/loop.ts:1157` truncates the wrong thing. A
      provisional bound: 8,000 characters for an entry, and 1,000 for each description wrapped
      around the fault
- [ ] 2.6 A failure whose fault carried no code is still recorded, with its origin, and no code is
      invented for it
- [ ] 2.7 Tests: a fault with a code, a fault without one, a fault wrapped twice before it is
      recorded, and a bounded entry — each asserted on what reaches `decisions.ndjson`, not on
      what `planCycle` returned

## 3. The wrap sites keep the original

These sites throw a new error in place of the one they caught. Keeping the original on the new error
is what gives task 2.2 an origin to record.

- [ ] 3.1 `src/budget.ts:146`, `src/budget.ts:157` and `src/budget.ts:354` throw with `{ cause: e }`
      — ES2022, and this repo runs Node 26 — so a caller can read the original's `code` rather than
      guess at it from prose
- [ ] 3.2 Each of the three still says why in its message, since a reader of one line sees no `cause`.
      `${(e as Error).message}` is a cast rather than a check, so anything thrown that is not an
      `Error` renders as `which could not be read: undefined`. Use
      `e instanceof Error ? e.message : String(e)` instead
- [ ] 3.3 A test throwing a non-`Error` through each of the three, asserting the message reads
      correctly and the original is reachable on `cause`

## 4. The candidate a failed call loses

[#78](https://github.com/adamstallard/igor/issues/78). The same field, read the other way: the
first requirement is about the entry being legible, this one about the item it was written for
surviving the cycle.

- [x] 4.1 Add `work-discovery` requirements saying that a candidate whose triage call failed is
      recorded as one the cycle reached no verdict on, and stays in the pool a later cycle triages
- [x] 4.2 Word those requirements as an outcome, naming no reason code
- [x] 4.3 Carry the candidate by id, with the mark advancing normally. Why holding the mark below the
      failed candidate does not work is in `openspec/specs/work-discovery/decisions.md`
- [x] 4.4 Say in the requirement that a fault which stopped a call being made at all is a different
      fact and is not governed here, which is the boundary #70's requirement names from its side
- [x] 4.5 Bound the carried record in the requirement: how many are kept, that carried candidates
      never prevent a cycle reaching untriaged ones, that what is shed is what has been carried
      longest, and that the cycle reports what it stopped carrying

## 5. The candidate stops being lost

- [ ] 5.1 A candidate whose triage call failed (`src/loop.ts:1156`) reaches a destination besides
      `report.failures` that names it and says no verdict was reached
- [ ] 5.2 The cycle records the candidate as untriaged, with a new reason beside `OVER_LIMIT`,
      `UNTRIAGED_NO_SEAT`, `NO_CREDENTIAL` and `UNTRIAGED_CONDITION`
- [ ] 5.3 `DiscoveryState` gains the carried ids, under the same keys as the marks, **in
      `discovery.json` beside them**. Not a file of its own: `writeState` writes one whole document
      per call (`src/state.ts:117`), so sharing the document makes the mark and the carry one write
      that cannot half-land. Two files can, and the cycle whose mark write lands while its carry
      write fails drops the candidate — #78's bug restored by its own fix
- [ ] 5.4 The mark advances past a candidate whose call failed as it does past one that got a verdict.
      `saveMark` in `src/loop.ts` holds the mark below an untriaged candidate that is newer than every
      verdict in its source, so it must count a failed call's candidate among the decided ones there,
      not among the untriaged ones, although task 5.2 records it as untriaged. A candidate carried from
      an earlier cycle counts there as neither decided nor untriaged, whatever this cycle did with it,
      so it never pulls the mark back
- [ ] 5.5 A cycle offers its carried candidates to triage regardless of the mark. It takes each from
      `result.candidates`, everything the query returned (`src/discovery.ts:91`), and reads one the
      query did not return from the tracker by its id, which needs a method added to `Tracker`
- [ ] 5.6 A carried id is dropped when the cycle claims the candidate, triage skips it, or one of
      the checks before triage skips it without holding the mark, such as the closed-item skip at
      `src/predicate.ts:90`. Where a cycle is told to save its marks only after its claimed items
      are worked (the `markAfterWork` option), it saves the carried ids then too
- [ ] 5.7 The provisional constants, commented the way `BREAKER_TRIP_AFTER` is — the reasoning, and
      that nothing has failed deterministically yet so anything fitted now is fitted to nothing:
      **three carried candidates per source**, and **at most half a cycle's triage capacity** spent
      on carried candidates. Do not copy `MAX_PENDING = 100`: a carried pull request costs a handful
      of requests against no competing budget, a carried candidate costs one slot of
      `options.limit ?? 10`
- [ ] 5.8 Shedding at the bound drops what has been carried longest, and the cycle reports what it
      stopped carrying on the surface a person watching sees, not only in `decisions.ndjson`
- [ ] 5.9 Tests: a batch where one call fails and others return verdicts, asserting the failed one
      comes back next cycle and the decided ones do not; a carried candidate offered although its
      `updatedAt` is below the mark; a carried candidate cleared by a verdict and by the skip of a
      closed item, and kept when it was chosen and not claimed; the mark advancing over a cycle that
      had a failure; shedding at the bound reported rather than silent; and a cycle offered more
      carried candidates than its capacity still triaging one it has never seen

## 6. The ages a decision drops

[#105](https://github.com/adamstallard/igor/issues/105). The third reading of the same cycle
record: not the `failures` list but the `decisions` array beside it, and not a fault but every
ordinary decision.

- [x] 6.1 Add requirements, in `work-triage` and not `work-discovery`, saying that every decision a
      cycle records carries the candidate's age and its idleness as they stood at the moment of the
      decision, as numbers readable separately from the reason
- [x] 6.2 Require both on **every** entry, whatever stage decided it and whatever the outcome — a
      number present only where a predicate rejected the item cannot be compared against the items
      it let through, and that comparison is the whole point
- [x] 6.3 Say in the requirement why the reason string is not a substitute: a number inside a
      sentence cannot be counted, sorted or compared across entries without a person reading each
      one, and idleness appears in no sentence at all
- [x] 6.4 Say in a requirement that recording idleness does not make it a constraint. Which of the two
      ages an age constraint should read, the question `src/adapter.ts:40` defers, stays open
- [x] 6.5 Have the requirement name "Every decision records its reason, including skips" and
      compose with it rather than restate it, so two requirements over one entry cannot drift

## 7. The ages reach the record

- [ ] 7.1 In `recordDecisions`, add both ages to **every** kind of entry in the `decisions` array:
      the skipped ones, the model's verdicts, the untriaged ones, the caught-up ones (an artifact
      brought up to date with its base) and the directed ones (an item a person handed to Igor). The
      code that builds each kind already holds the whole candidate, so both numbers are in hand;
      adding them to the skipped entries alone would leave nothing to compare them with
- [ ] 7.2 Take them from the candidate rather than recomputing from `createdAt` and `updatedAt` at
      write time. The record is of the decision, and a number recomputed later is a different number
- [ ] 7.3 Leave the reason strings alone. `src/predicate.ts:124` keeps saying
      `created N days ago, over the M-day limit`; the numbers go beside the sentence, not into it
      and not in place of it
- [ ] 7.4 Change no predicate, no prompt and no outcome. Nothing reads the new fields, and
      `lane.age` still filters on `ageDays` exactly as it does today
- [ ] 7.5 Tests: both numbers present on a predicate skip, a model verdict, an artifact brought up
      to date, and an item a person handed to Igor; idleness recorded for an item the age constraint
      let through; and both asserted on what reaches `decisions.ndjson` rather than on what
      `planCycle` returned
- [ ] 7.6 Once cycles have run with this, the axis question is answerable and answering it is a
      separate change. File it as an issue before this one is archived rather than leaving it in a
      ticked task
