## 1. The requirement

- [x] 1.1 Add `work-discovery` requirements saying that a failure a cycle records carries the fault's
      machine-readable identity and its origin, separately readable from the sentence
- [x] 1.2 Say in the requirement that a fault must reach the record with its origin intact, since
      the record can hold only what reached it
- [x] 1.3 Say that the single line a live reader gets survives the widening, so it cannot be read
      as mandating objects in a terminal
- [x] 1.4 Say that the entry holds nothing else, and none of the fault's own message, which can quote
      an item's text or a role's instructions
- [x] 1.5 Name what is deliberately not covered, and file the one piece this change leaves undone —
      `executions.ndjson`'s `reason`, [#98](https://github.com/adamstallard/igor/issues/98)

## 2. The record widens

- [x] 2.1 Widen `CycleReport.failures` past `string[]` to an entry with a sentence, the fault's identity
      where it had one, and its origin: the first stack frame of each error along the `cause` chain
      (function, file and line, the file relative to Igor's own directory), or `unknown`. Beside the
      entry, and never written to the state branch, keep the fault's message for the live line. Never
      copy or print the error object into the entry: a program that cannot be started gives an error
      whose `spawnargs` holds every argument
- [x] 2.2 Carry the caught object, rather than a string derived from it, to each
      `report.failures.push` in `src/loop.ts` that reports a caught error. The entry for comments
      that could not be read is built from a count: carry the first error `dropStopped` or
      `dropDeferred` caught. Today both functions discard that error
- [x] 2.3 Write the identity and the origin into `decisions.ndjson` beside the sentence, not in place of it
- [x] 2.4 Keep the two loops over `report.failures` in `src/cli.ts` printing one line for each failure: the
      sentence, then the first 200 characters of the fault's message with its line breaks replaced
- [x] 2.5 Each `report.failures.push` writes its own sentence from what the cycle holds, such as the
      source, the seat or the item's id. Remove the `error.message.slice(0, 80)` from the entry of a
      failed triage call
- [x] 2.6 A failure whose fault carried no code is still recorded, with its origin, and no code is
      invented for it
- [x] 2.7 Tests: a fault with a code, a fault without one, a fault wrapped twice before it is
      recorded, a thrown string, a program that cannot be started, a program that fails and prints
      why, and a model's answer that holds no verdict. Each is asserted on what reaches
      `decisions.ndjson`, not on what `planCycle` returned
- [x] 2.8 Read a failed triage call's identity from the JSON object `claude` prints: the fields
      `api_error_status` and `api_error_type`, beside the exit status. `GhError.status` already holds
      the HTTP status of a failed `gh` call

## 3. The wrap sites keep the original

These sites throw a new error in place of the one they caught. Keeping the original on the new error
is what gives task 2.2 an origin to record.

- [x] 3.1 In `src/budget.ts`, the two throws in `resolveToken` and the one in `readUsage` use `{ cause: e }`
      — ES2022, and this repo runs Node 26 — so a caller can read the original's `code` rather than
      guess at it from prose
- [x] 3.2 Each of the three still says why in its message, since a person watching the run sees one line, with no `cause`.
      `${(e as Error).message}` is a cast rather than a check, so anything thrown that is not an
      `Error` renders as `which could not be read: undefined`. Use
      `e instanceof Error ? e.message : String(e)` instead
- [x] 3.3 A test throwing a non-`Error` through each of the three, asserting the message reads
      correctly and the original is reachable on `cause`
- [x] 3.4 The two sites in `ghRaw` in `src/gh.ts` that replace a caught error, for a credential that could
      not be had and for a `gh` that could not be run, throw with `cause` too, and the second keeps
      the original's `code`
- [x] 3.5 `discover` in `src/discovery.ts`, and `runClaude` and `triageBatch` in `src/triage.ts`, turn a
      thrown value that is no `Error` into a new one, whose stack names the wrap. Keep the thrown value
      as its `cause`, so that the entry's origin names the wrap and then `unknown`, for the value that has no stack
- [x] 3.6 `gh` in `src/gh.ts` and `parseEnvelope` in `src/triage.ts` replace the error of a
      `JSON.parse` that failed. Make both keep it as `cause`

## 4. The candidate a failed call loses

[#78](https://github.com/adamstallard/igor/issues/78). The same field, read the other way: the
first requirement is about the entry being legible, this one about the item it was written for
surviving the cycle.

- [x] 4.1 Add `work-discovery` requirements saying that a candidate whose triage call failed is
      recorded as one the cycle reached no verdict on, and stays in the pool a later cycle triages
- [x] 4.2 Word those requirements as an outcome, naming no reason code
- [x] 4.3 Carry the candidate by id, with the mark advancing normally, where a candidate of its source
      updated at the same time or later got a verdict in that cycle. Why holding the mark below the failed
      candidate does not work there is in `openspec/specs/work-discovery/decisions.md`
- [x] 4.4 Say in the requirement that a fault which stopped a call being made at all is a different
      fact and is not governed here, which is the boundary #70's requirement names from its side
- [x] 4.5 Bound the carried record in the requirement: how many are kept, that carried candidates
      never prevent a cycle reaching untriaged ones, that what is shed is what has been carried
      longest, and that the cycle reports what it stopped carrying
- [x] 4.6 Hold the mark below a failed candidate newer than every candidate of its source that got a
      verdict, and do not carry it

## 5. The candidate stops being lost

- [x] 5.1 A candidate whose triage call failed is named somewhere besides
      `report.failures` as one that got no verdict (task 5.2 says where)
- [x] 5.2 The cycle records the candidate as untriaged, with a new reason beside `OVER_LIMIT`,
      `UNTRIAGED_NO_SEAT`, `NO_CREDENTIAL` and `UNTRIAGED_CONDITION`
- [x] 5.3 `DiscoveryState` gains the carried ids, under the same keys as the marks, **in the state-branch
      file that holds the marks, beside them**: `discovery.json`, or the role's `discovery/<role>.json`
      where #106 has merged. Not a file of its own: `writeState` writes one whole document per call
      (`src/state.ts:117`), so sharing the document makes the mark and the carry one write that cannot
      half-land. Two files can half-land, and a cycle whose mark write lands while its carry write fails
      drops the candidate — #78's bug restored by its own fix
- [x] 5.4 `saveMark` in `src/loop.ts` already holds the mark below an untriaged candidate only where
      that candidate is newer than every candidate of its source that got a verdict. A candidate whose
      call failed goes through that rule as an untriaged one (task 5.2). One that does not hold the mark
      is carried, and one that holds it is not. A candidate carried from an earlier cycle never holds
      the mark, whatever this cycle did with it
- [x] 5.5 A cycle offers its carried candidates to triage regardless of the mark. It takes each from
      `result.candidates`, everything the query returned (`src/discovery.ts:91`), and drops a carried id
      that the query did not return, unless the query failed or the tracker cut the result off. GitHub's
      search stops at 1000 results, so `search` in `src/github-adapter.ts` must report that it reached
      that many. Where #217 has merged, ids are redacted as they are stored on the state branch, so
      redact the tracker's id the same way before comparing it
- [x] 5.6 A carried id is dropped when the cycle claims the candidate, triage skips it, the tracker
      refuses the claim (except, where #173 has merged, a refusal that records a cure key, which
      holds the mark), or one of the checks before triage skips
      it without holding the mark, such as the closed-item skip at `src/predicate.ts:90`. Where a cycle is
      told to save its marks only after its claimed items are worked (the `markAfterWork` option), it
      saves the carried ids then too
- [x] 5.7 Add the provisional constants, commented the way `TOKEN_COMMAND_TIMEOUT_MS` is in `src/budget.ts` —
      the reasoning, and that nothing has failed deterministically yet so anything fitted now is fitted to
      nothing: **three carried candidates per source**, and **at most half a cycle's triage capacity**
      spent on carried candidates. Do not copy `MAX_PENDING = 100`: a carried pull request costs a handful
      of requests against no competing budget, a carried candidate costs one slot of `options.limit ??
      10`. Where the cap is 1, half is less than one call: a fresh candidate gets the call where there is
      one, and a carried one where there is not
- [x] 5.8 Shedding at the bound drops what has been carried longest, and the cycle reports what it
      stopped carrying both on the surface a person watching sees and in `decisions.ndjson`. Keep the
      ids as a list in the order they began to be carried, those of one cycle oldest `updatedAt` first, so
      that what is shed is always the front of the list
- [x] 5.9 Tests: a batch where one call fails and others return verdicts, asserting the failed one comes
      back next cycle and the decided ones do not; a carried candidate offered although its `updatedAt` is
      below the mark; a carried candidate cleared by a verdict to skip it, by a refused claim and by its
      source's query no longer returning it, and kept when it was chosen and not claimed, when the query
      failed, and by a preview and a run with `--since`; the mark advancing over a cycle that had a
      failure; every call for one source failing while another source gets a verdict, with more failures
      than the bound keeps and one of them already carried; a source whose first call returns a verdict
      and whose later calls all fail; a query result cut off at 1000 that lacks a carried candidate;
      shedding at the bound reported in both places; and a cycle offered more carried candidates than its
      capacity still triaging one it has never seen

- [x] 5.10 `docs/architecture.md` §5.0.2 says that the file that holds the marks also holds the ids of
      the carried candidates, and that losing the file loses those ids too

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
- [x] 6.3 Require the ages as numbers of their own beside the reason, since a number inside a sentence
      cannot be counted, sorted or compared across entries
- [x] 6.4 Say in a requirement that recording idleness does not make it a constraint. Which of the two
      ages an age constraint should read, the question `src/adapter.ts:40` defers, stays open
- [x] 6.5 Have the requirement name "Every decision records its reason, including skips" and
      compose with it rather than restate it, so two requirements over one entry cannot drift

## 7. The ages reach the record

- [x] 7.1 In `recordDecisions`, add both ages, `ageDays` and `idleDays`, to **every** kind of entry in the `decisions` array:
      the skipped ones, the model's verdicts, the untriaged ones, the caught-up ones (an artifact
      brought up to date with its base) and the directed ones (an item a person handed to Igor). The
      code that builds each kind already holds the whole candidate, so both numbers are in hand;
      adding them to the skipped entries alone would leave nothing to compare them with
- [x] 7.2 Take them from the candidate rather than recomputing from `createdAt` and `updatedAt` at
      write time. The record is of the decision, and a number recomputed later is a different number
- [x] 7.3 Leave the reason strings alone. `src/predicate.ts:124` keeps saying
      `created N days ago, over the M-day limit`; the numbers go beside the sentence, not into it
      and not in place of it
- [x] 7.4 Change no predicate, no prompt and no outcome. Nothing reads the new fields, and
      `lane.age` still filters on `ageDays` exactly as it does today
- [x] 7.5 Tests: both numbers present on a predicate skip, a model verdict, an artifact brought up
      to date, and an item a person handed to Igor; idleness recorded for an item the age constraint
      let through; and both asserted on what reaches `decisions.ndjson` rather than on what
      `planCycle` returned
- [x] 7.6 Once cycles have run with this, the question of which age `lane.age` should read can be
      answered, in a separate change. Check that an open issue asks it before this change is archived:
      [#3](https://github.com/adamstallard/igor/issues/3) does
