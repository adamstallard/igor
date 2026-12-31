## Why

`ee2c9b9` (#39) made a provider refusal write an observation at 100%. On a seat bought for a fleet,
that is the reading of a full window that does not depend on undocumented output. A run's own
`rate_limit_event` also reads the seat, with nobody signed in (`docs/architecture.md` §6.3.3), and
reading it is specified by `read-seat-windows-from-the-stream`
([#143](https://github.com/adamstallard/igor/pull/143)). But that event is not in the provider's
documentation, and one that reports a refusal, by `status: "rejected"`, has been captured only once,
from a run refused because its seat's session was used up (#143). Triage runs `--output-format json`,
which prints no events, so it never sees a `rate_limit_event`. **So this change records a triage
refusal from the envelope**, the JSON result that a call prints when it ends, refused or not.

The code from #39 that writes that observation is the last of four writes in `recordExecution`, which runs **once per execution**.
Triage never reaches it. `usageLimit` has no call site in `src/triage.ts`, so a refusal met at
the triage stage becomes

    report.failures.push(`${candidate.native}: ${error.message.slice(0, 80)}`)

with no `ExecutionResult` behind it. Nothing classifies it as a budget stop, nothing captures the
envelope, and nothing records an observation.

**Triage is the first model call of every cycle**, and the one made against candidates the Igor
has not yet decided to work. If a seat's window is exhausted, triage is where that is most likely
to be discovered first — and it is the moment the observation is worth the most, because the
refusal proves the window was full at a known instant, and a reading at 100% holds the seat out
until that window resets or a newer reading shows room. #39 built that
protection for runs, and it misses the call most likely to need it: when a triage call is refused,
nothing records the refusal, so nothing it showed holds the seat out.

This is not about enforcement. Triage spend never reaches `EXECUTIONS_PATH` and the budget ledger
reads nothing else, so no ceiling is being evaded. An observation is a capacity signal, not a
spend record, and its value is unaffected by that.

## Why this is a proposal and not a bug fix

Nothing in force reaches a triage refusal, and that was checked against the text rather than
assumed. The two `seat-budget` requirements that would have to cover it both turn on a **run**:

- *A limit error lowers the estimate that permitted it* — "**WHEN** the provider refuses a run on
  a seat whose estimate said capacity remained".
- *An observation records how full a window was, and when it resets* — "**WHEN** the provider
  refuses a run because a window is exhausted".

A triage call is not a run, and the codebase already treats it as one thing and not the other:
triage produces no `ExecutionResult`, appends nothing to `EXECUTIONS_PATH`, and writes no
transcript, which is precisely why `recordExecution` never sees it. The rationale prose around
those requirements — "a limit error is a reading at exactly 100% with a reset time attached" —
reads as though it covered any refusal, but the normative clauses do not, and prose is not what an
implementer is held to.

So the behaviour is **underspecified rather than contradicted**. There is no in-force sentence a
triage refusal violates, which means there is nothing to fix; there is text to add, and the
exactly-once rule below is text nobody could have derived from what is in force. Had the in-force
scenarios said "a call" rather than "a run", this would be a bug fix and would not need a spec
change at all.

## What Changes

- **A refusal is a refusal wherever Igor meets it.** Where the provider refuses a triage call on a
  seat the gate named, an observation is recorded at 100% for that seat and window, with source
  `limit`. The time the window resets is read only from `rate_limit_info`, a field the provider
  fills in the JSON result the call prints. It is never read from text that could quote the issue
  or pull request being triaged, because a date quoted there could keep Igor off the seat.
- **Only a provider-filled field counts.** A limit named only in the result text records nothing,
  and the refusal is recognised by the recogniser a refused run uses, `usageLimit`.
- **One refusal is one observation, and the stage stops.** The model stage makes no further call
  after the first recognised refusal, and writes one row, without reading the log first.
- **Nothing triage decided is lost.** Verdicts reached before the refusal stand. The refused
  candidate and those not reached are left untriaged. Each holds its source's watermark back, so
  that a later cycle sees it again, unless it is already *carried*: an earlier triage call about it
  failed, and Igor kept its id to retry it. A carried candidate stays carried when its call is
  refused, and never holds the watermark back.
- **The envelope boundary widens.** `TriageResponse` carries the fields `usageLimit` reads, so
  triage can call it.

- **What Igor keeps of a refused triage call cannot quote the item.** Each refused triage call
  leaves one file in `refusals/` on the state branch, its *triage refusal record*. Of what the call
  returned, the record holds only the exit code and a fixed list of fields the provider fills, which
  the spec gives, and never the message.

The evidence for these rules is in `openspec/specs/seat-budget/decisions.md`.

## How this fits with #70

[#70](https://github.com/adamstallard/igor/pull/70) (`triage-needs-a-seat`), merged, and this
change close a loop, and neither is much use without the other.

#70 stops the triage call where the gate **names no seat** — the case where the budget already
knows there is no capacity and spending anyway is waste paid for by an unattributable credential.
This change covers the case where the gate **named a seat and was wrong**: it believed there was
headroom, the call went out, and the provider refused it. That refusal is the evidence the estimate
was too high, and recording it is what stops the gate being wrong the same way tomorrow. #70 acts
on what the budget believes; this change corrects what it believes. #70's own impact section says
as much from the other side — a refusal met during triage is a calibration point only in the case
#70 leaves running.

This change adds only to `seat-budget`, under names that neither #70 nor
[#74](https://github.com/adamstallard/igor/pull/74), which also changed seat-budget's refusal
handling, uses, so none of the three overwrites another's requirement.

The two meet at the same call site in `src/loop.ts`, and the sequence reads in one direction: the gate is consulted, and either it names no seat and #70 stops
the call, or it names one and a refusal from that call writes the observation that will make the
gate name no seat next time.

Stopping the batch at a refusal leaves the remaining candidates untriaged, and the mark must not
pass them: nothing about those items produced this outcome and nothing about them will change to
lift them, so a watermark allowed past them drops them for good. #70, now merged, holds the mark
for such candidates under work-triage's *A candidate left untriaged is not a candidate triage
decided about*, and this change's requirement leaves the refused candidate and those it did not reach untriaged
under that rule. A refusal is not a failed call under
[#99](https://github.com/adamstallard/igor/pull/99)'s *A failed triage call leaves the candidate in
the pool*, because the seat is at fault and not the candidate. So a refusal adds no
candidate to those whose ids Igor keeps to retry.

## Capabilities

### Modified Capabilities

- `seat-budget`: when the provider refuses a triage call, Igor records one observation at 100% for
  the seat the gate named, if it named one. Igor makes no more triage calls in that cycle, and
  leaves the refused candidate and those not yet reached untriaged.

**Why one capability and not two.** The rule looks like it should be split — something about
observations in `seat-budget` and something about the triage stage in `work-triage` — and it should
not be. The reason the batch stops is not a triage concern; it is that an observation is worth
exactly one row per refusal, and the stage's loop is the only thing that can make that true.
Putting the stop in `work-triage` would leave the invariant in one capability and its only
mechanism in another, where a later change to either could quietly break the pair. Keeping the rules in
`seat-budget` also keeps the delta clear of `work-triage`, whose untriaged rule it relies on unchanged.

The delta lists every requirement under `ADDED`. The tempting `MODIFIED` target is *A limit error lowers the estimate
that permitted it*, and it is the wrong one: that requirement is about what an observation does to
an estimate, and is correct as written for any observation however it arrived. What is missing is
not a qualification on it but an obligation to record from a second call site, with an exactly-once
rule that has no analogue on the first. Folding the new rules into that requirement would bury the dedup rule inside a
requirement about estimates, where nobody implementing triage would look.

## Impact

- A dedicated fleet seat gets a full reading from the call most likely to discover it is exhausted,
  rather than only from a run that got far enough to be refused, and without depending on the
  undocumented stream event.
- At most two additional writes to the state branch, and only in a cycle that met a triage refusal:
  the observation, where a seat was named, and the file in `refusals/`, called the triage refusal
  record.
- `TriageResponse` gains the limit-bearing fields, typed to the same
  either-the-type-it-claims-or-absent discipline the boundary already applies. Nothing that reads
  `result`, `costUsd` or `isError` changes.
- A triage batch that meets a refusal stops early instead of refusing every remaining candidate in
  turn, which also removes a spawn per candidate from a cycle that was going to achieve nothing.
- Implementation lands in `src/triage.ts` and `src/loop.ts`.
