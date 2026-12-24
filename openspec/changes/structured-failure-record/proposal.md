## Why

Several places reduce a caught error to one sentence before anything durable is written
([#90](https://github.com/adamstallard/igor/issues/90)):

```ts
error instanceof Error ? error.message : String(error)
```

Some of them push the result into `report.failures`, a `string[]` on `CycleReport`
(`src/loop.ts:848`), which `recordDecisions` writes to the state branch. That list is the cycle's
record of its own faults — a source that would not answer, a seat token that could not be read
before triage, a triage call that threw, comments the tracker would not return, and the decisions
write itself failing.

**Igor is built to run where nobody is watching.** When it fails there the cycle record is the only
artifact that survives: no console, no terminal, nobody to ask, and it is read hours later by
someone who was not there. What that reader gets is a sentence:

    triage: fetch failed

No stack, no error code, no cause. That is close to unactionable, and unactionable *permanently*,
because the error object was discarded at the moment it could still have been inspected.

**It undercuts work already decided.** [#79](https://github.com/adamstallard/igor/issues/79) exists
so a quiet proposal reaches a person. [#80](https://github.com/adamstallard/igor/issues/80) and
[#82](https://github.com/adamstallard/igor/pull/82) exist so an operator learns a scope has stopped.
All three route a human to a failure — and the record they route to holds four words. Better
routing to a worse artifact is a small improvement on nothing.

**Nothing else already holds this.** There is no transcript for a cycle failure to point at: the
transcript is an execution artifact, and discovery, triage and the state write produce none. On the
execution paths that do return a transcript field, the failure returns set it to `''`
(`src/execute.ts:1619`, `:1689`) — the worker never ran, or never got far enough to produce one. So
the alternative remedy of pointing at a fuller artifact has nothing to point at.

**And even the one sentence is cut short.** `src/loop.ts:1157` records a triage
failure as `error.message.slice(0, 80)`. The entry is not merely missing structure; it is actively
truncating the one field it has, because a `string[]` gives it nowhere else to put anything.

### The other thing `report.failures` does: it is where a candidate goes to be lost

[#78](https://github.com/adamstallard/igor/issues/78) is about the same `report.failures` list. A
triage call that throws lands in `report.failures` and **nowhere else** — not `verdicts`, not
`skipped` (`src/loop.ts:1156`). Each source has a watermark, or mark: the time up to which its items
have been examined. The code that saves it keeps the mark below only the candidates it lists as
unexamined (`src/loop.ts:1202`), and a candidate whose call failed is not one of them. The mark
advances past it, `freshCandidates`' strict `>` (`src/discovery.ts:73`) excludes it from every later
cycle, and nothing about the item ever changes to lift it back. The candidate is not deferred until
the fault clears; it is gone, and the truncated sentence is the only trace it was ever seen.

That is the third instance of one class found in this block — candidates past the per-cycle cap and
a tie conceded across sources were the first two, both closed. Each was found only after the
previous was fixed, which is why #78 asks for the remainder to be written down rather than
rediscovered a fourth time.

### The third thing the cycle record loses: the numbers a question was deferred to

[#105](https://github.com/adamstallard/igor/issues/105) is the same cycle record read a third way —
not the `failures` list this time but the `decisions` array beside it, and not a fault but every
ordinary decision. `src/adapter.ts:40` defers a design question to observation:

> Two ages, deliberately. `ageDays` is what `lane.age.max_days` reads; `idleDays` is carried so the
> dry-run milestone can observe whether time-since-creation is the wrong axis — an ancient issue
> commented on yesterday is arguably live, and only real data settles it.

**Nothing collects the data it waits on.** Each entry `recordDecisions` writes is
`{ item, stage, outcome, reason }` (`src/loop.ts:1667`). `ageDays` and `idleDays` are computed on
every candidate (`src/github-adapter.ts:179`) and handed to the model in the triage prompt
(`src/triage.ts:78`), and then dropped. The only number that survives anywhere is `ageDays`, inside
the **reason string** of an item the age predicate rejected — `created 867 days ago, over the
90-day limit` (`src/predicate.ts:124`). `idleDays` is never written anywhere, for any item.

**And the milestone it defers to is already past.** It is section 6 of
`openspec/changes/archive/2026-09-14-core-igor-loop/tasks.md`, all four tasks ticked and the change
archived: the dry-run was run against a real repository, every verdict was read by hand, and the
lane predicates were tuned against what it surfaced. So the comment reads as forward-looking and
points backwards. The observation window did not fail to arrive; it arrived, ran and closed without
the number ever being written down — and because the change is archived, `openspec list` cannot
surface what is left of it.

**The evidence decays in the direction that matters most.** For an item nobody has touched since,
present idleness still approximates what it was at the decision. For one that **has** been commented
on since — the "ancient but arguably live" case the doubt is entirely about — the value at decision
time is gone from the item's current state, recoverable only by replaying its timeline rather than
by reading it. The cycles whose evidence would settle the question are the ones that lose it first.

## What Changes

**A recorded failure carries what a reader who was not there can act on.** Requirements added to
`work-discovery` say so. Separately readable from the sentence, the entry carries whatever
machine-readable identity the fault arrived with — an error code, a response status, an exit status —
and the origin of the fault: where it was raised, and each place that re-threw it on its way to the
record.

**The entry holds a sentence, the identity and the origin, and nothing else.** A code is what a later
reader can *act* on, and an origin is what tells them *where to look*. An error's own message and the
rest of the error object can quote an item's text or a role's instructions, and anyone who can read
the repository can read the state branch. So Igor writes the sentence itself. The message goes only to
the line shown to whoever watches Igor run, which is never on the state branch.

**It says a fault must reach the record with its origin intact**, because the record can hold only
what reached it. A wrap that keeps the prose and drops the object has already decided what the
reader is allowed to know, and no widening downstream recovers it.

**It says the single line survives.** `report.failures` has two live readers that interpolate the
entry straight into a terminal line (`src/cli.ts:370` and `src/cli.ts:660`). Widening the entry past
`string` breaks both, and a requirement that only said "the entry is structured" would read as
mandating that a watching operator now be shown objects. The structured parts are for the record and
the sentence is for whoever is watching the run; widening one must not cost the other.

**A failed triage call leaves the candidate in the pool.** More requirements added to
`work-discovery` say so. The cycle records that it reached no verdict on that candidate and why. The
candidate stays reachable by a later cycle unless the limit on how many are kept, described below,
drops it, and the failure entry is not the only record the cycle leaves of it.

**Where another candidate of the same source, updated at the same time or later, got a verdict in that
cycle, the failed candidate is carried by id, and the source's mark advances normally.** The alternative, holding
the source's mark below the failed candidate, would make later cycles triage the decided one again,
since a mark below the failed candidate is below everything newer.

So in that case the mark advances over everything the cycle examined, and the candidate is carried **by id** in
the discovery state beside the marks, re-offered next cycle regardless of the mark and cleared once
a cycle claims it, or skips it for good rather than only to wait. This is the shape `reconcile`
already uses for unfinished pull requests in `pending`, and `docs/architecture.md` §5.0.2
anticipates it in as many words — *"Watermarks **and seen-item records** are an efficiency measure,
not a correctness mechanism."* The same section rejects a held floor for exactly the cost a held
mark has here: it *"abandons nothing while re-reading everything newer, every run, forever"*, where
carrying by number is *"the same standing condition at a constant price rather than at the price of
the bound."*

**Where the failed candidate is newer than every candidate of its source that got a verdict, the mark
stays below it instead.** Holding the mark there makes no cycle triage a decided candidate again. An outage of the model provider
falls in this case: triage takes the oldest first, so once calls start to fail, every failed candidate is
newer than those already decided. So an outage that lasts to the end of the cycle loses no candidate.

The design has two costs. One is a shorter outage, after which later calls of the same cycle return
verdicts: its failed candidates are carried, and the limit below drops and reports any beyond it. The
other is outside an outage. A cycle asks about a limited number of candidates, the oldest first. If that
many of the oldest all fail every time because of their own content, no cycle gets past them until one is
edited or closed. Each cycle's record names them.

**The carried record is bounded, and the requirement says what happens at the bound.** Without one,
a candidate that fails deterministically — its own content is what the call chokes on — never
clears, and those accumulate one per broken item into state that only grows, while the cycle's
triage capacity fills with candidates that will fail again. The requirement bounds both: how many
are carried, and how much of a cycle they may take, so a cycle still reaches candidates it has never
triaged. What is shed is what has been carried longest, and the cycle reports what it
stopped carrying, both where a person sees it and in the cycle's own record — a candidate that quietly stops being retried is
[#78](https://github.com/adamstallard/igor/issues/78) again with more steps. The numbers are
provisional and live in `tasks.md`, because no data yet shows how common a candidate that always
fails is.

**The requirements name no reason code.** They say only that the cycle records reaching no verdict on
the candidate, and that the candidate stays in the pool. Igor already records a reason beside each
candidate it left untriaged. The tasks add a new one for a failed call, as #78 recommends.

**A recorded decision carries, as numbers, how long ago the item was created and how long it has
been idle.** Requirements added to `work-triage` say so.
Each decision the cycle writes carries the candidate's age and its idleness as they stood at the
moment of the decision, readable as numbers on their own rather than phrased inside the reason, on
every entry whatever stage decided it and whatever the outcome.

**Both, on every entry, is the operative part.** A value present only on the entries an age
constraint rejected cannot be compared against the entries it let through, and a comparison across
the whole population is the only thing that distinguishes the two axes. The reason string is not a
substitute and the requirement says why: a number inside a sentence cannot be counted, sorted or
compared across entries without a person reading each one, which is the work the record exists to
spare them. Idleness is not in any sentence at all.

**It deliberately does not answer the axis question,** which is whether `lane.age` should filter on
idleness. Recording a measurement is not adopting it; this makes the question answerable from the
record and leaves it open.

### Why one change carries two requirements about `report.failures`

They are two different faults in one field, found from opposite directions. The first is that a
recorded failure is **illegible** — the entry survives and says too little for a reader to act on.
The second is that a recorded failure **loses the candidate** — the entry survives and the item it
was about does not. Neither implies the other: a fully structured entry with a code and an origin
still drops the candidate, and a held mark still leaves `triage: fetch failed` as the record.

Folding the second in was chosen over a second change because both add requirements to
`work-discovery`, and `openspec validate` does not cross-check between open changes. Two changes
editing the same capability in flight collide invisibly — a duplicated requirement name, or two
requirements each half-covering what one failure entry must do, is found at archive time or not at
all. One change stating both leaves the relationship between them in the text where a reader meets
it, rather than in two proposals that do not mention each other.

### Why the third requirement is folded in here too

It lands in a different capability, so the reason the first two share a change does not carry over
unchanged. A plainer one holds instead: **all three govern one artifact with one writer.**
`recordDecisions` (`src/loop.ts:1617`) writes a single ndjson line per cycle carrying both the
`decisions` array and the `failures` list, and all three requirements constrain what goes into that
line. A change of its own would put a second open proposal over one function, and the collision
`openspec validate` cannot see between open changes does not get safer for crossing a capability
boundary — two changes each widening one entry of `decisions.ndjson` are reconciled at archive time
by whoever merges second, or not at all.

It is also one defect class read a third way. The first requirement is that the record says too
little about a fault; the second that the record loses the item a fault was about; the third that
the record drops a measurement it was already holding. Each time the cycle had the thing in hand at
the one moment it could be written down, and wrote a sentence instead.

[#105](https://github.com/adamstallard/igor/issues/105) named this fold as one of three options,
against a change of its own and against implementing the two fields without a requirement. It is
folded because the record is one record; it is a requirement rather than a direct implementation
because what a cycle record holds is a promise about the state branch, which is the same reason the
first requirement is one.

### Where each requirement lands, and why

`task-execution`'s "Transcripts and outcomes are captured to the state branch" governs
`executions.ndjson`, written per task in `src/execute.ts:2172`. That is the **execution record**.
`report.failures` is the **cycle record**, assembled in `planCycle` and written by `recordDecisions`
in `src/loop.ts`. They are different artifacts with different writers, and a requirement placed on
the first would not reach the second.

`work-triage` is the near miss **for the first two and the right answer for the third**, and one
distinction decides it both ways. `decisions.ndjson` is the triage decisions file, and
work-triage's "Every decision records its reason, including skips" already governs its
per-candidate contents. But `failures` is not a per-candidate decision — it holds a discovery
fault, a credential fault and a state-write fault as readily as a triage one. Putting either of the
first two requirements there would write a triage requirement that governs a discovery failure,
which is the "reads well, governs the wrong artifact" outcome.

The third requirement is a per-candidate decision fact and nothing else, so the sentence that keeps
the first two out of `work-triage` is the sentence that puts it in. Both ages belong to one
candidate; they are recorded on the entry that says what was decided about that candidate; and the
requirement already governing the contents of that entry is the `work-triage` one, which the new
requirement names and composes with rather than restating. Placing it in `work-discovery` beside
its siblings would have contradicted the paragraph above, so this change carries a `work-triage`
delta as well, holding that one requirement.

`work-discovery` is where cross-stage statements about the state branch already live. Its "State
lives on an orphan branch of the destination" opens *"Discovery state **and execution transcripts**
SHALL be written to an orphan branch"* — it already reaches past its own stage to say what the state
branch holds and what it must not. That is the established precedent, and it is a stronger one than
naming the file after triage.

The second requirement lands there for a plainer reason: it is a statement about the watermark, and
the watermark is a `work-discovery` object — "Watermarks reduce reconsideration without governing
it" and "Timestamps are compared as instants" are both already there. #70 put its sibling
requirement in `work-triage` because its subject is the model stage declining to spend, and what
happens to the mark follows from that. Here the subject is the mark itself: the triage call is what
failed, but the loss is the mark moving past an item nothing will bring back.

### Why one half of the decision has a requirement and the other does not

[#90](https://github.com/adamstallard/igor/issues/90) settles two things, and `tasks.md` carries
both. The record's shape is a promise about what the state branch holds, so it is stated as a
requirement. How a caught error is wrapped on its way there is not a promise to anybody — it is the
mechanism by which the origin survives, and `cause` is one way of doing it. The requirement
constrains the outcome (the origin reaches the record); the tasks name the mechanism (`cause` at
`src/budget.ts:146`, `:157` and `:354`, and the unchecked `(e as Error).message` cast is removed).
The second half is not an afterthought; it is the half that does not earn spec text.

### The other artifact that loses the same thing

[#90](https://github.com/adamstallard/igor/issues/90) is a decision about error context, and there
are two durable artifacts that lose it. This change covers one. The other —
`executions.ndjson`'s `reason`, written per task at `src/execute.ts:2172` — is
[#98](https://github.com/adamstallard/igor/issues/98), and it is the other half of the same
decision rather than a lesser follow-up. **The harm is identical in both; the shapes are not, and
that is why they are split.**

`report.failures` is a list of faults: every entry in it is one, so a requirement about what a
failure entry carries governs the whole field. `reason` is *what happened*, and a fault is one case
among many — it is declared non-optional on `ExecutionResult` (`src/execute.ts:142`), and only a few
of the sites that build one start from a caught fault (`src/execute.ts:1623`, `:1699`). The rest say
things like `` `${artifact.ref} was already up to date` `` and `` `opened ${opened.ref}` ``. One
requirement spanning both records would have to read *"where this describes a fault…"*, and a
conditional clause on a non-optional field gets read as optional, so a site that does describe a
fault could skip it and nobody would notice. What the execution record needs is a diagnostic beside
`reason` rather than a widening of it, which is a different change, and #98 says so.

Nothing else is carrying this. If #98 is closed unfixed, half of what #90 decided is dropped.

### Explicitly out of scope

- **`src/sweep.ts:69` and `src/wiring.ts:86`.** Both reduce an error for `out.warn`, which is a
  console a person is watching. Nothing durable is written, so the harm this proposal describes does
  not apply, and the requirement deliberately does not reach them.
- **`src/reconcile.ts:150` and `src/handoff.ts:386`.** Both produce prose reported to a person on a
  surface rather than an entry in the cycle record.

## Capabilities

### Modified Capabilities

- `work-discovery`: a failure a cycle writes to the state branch carries, separately from the
  sentence, the fault's machine-readable identity and its origin, and holds none of the fault's own
  message; a fault reaches the record with its origin intact rather than replaced by a description of
  it; and the entry still renders as one line for somebody watching the run.
- `work-discovery`: a candidate whose triage call failed is recorded as one the cycle reached no
  verdict on and is carried by id past the mark, so a later cycle asks about it again while the
  candidates beside it that got verdicts are not asked twice; where the failed candidate is newer than every candidate of its source
  that got a verdict, the mark is held instead; the carried record is bounded, what it
  sheds is reported, and carried candidates never crowd out candidates nothing has triaged.
- `work-triage`: every decision a cycle records carries the candidate's age and its idleness as
  they stood at the moment of the decision, as numbers readable separately from the reason, on
  every entry whatever stage decided it and whatever the outcome — and recording them settles
  nothing about which of the two an age constraint ought to read.

## Impact

- The artifact an unattended Igor leaves behind becomes something a reader can act on, which is the
  premise [#79](https://github.com/adamstallard/igor/issues/79),
  [#80](https://github.com/adamstallard/igor/issues/80) and
  [#82](https://github.com/adamstallard/igor/pull/82) are each built on and none of them supplies.
- `CycleReport.failures` widens past `string[]`, which is a change to what the state branch holds
  and to the shape two CLI call sites read.
- A candidate a triage call threw on stops being lost. `src/loop.ts:1156` gains a second destination
  for the candidate besides `report.failures`, and `DiscoveryState` gains a bounded per-source list
  of carried candidate ids written in the same document as the marks. The cycle
  records the candidate as untriaged, with a new reason saying that its call failed. The source's
  mark still advances past it, as it does past a candidate that got a verdict, unless the failed candidate is newer than
  every candidate of its source that got one.
- A question `src/adapter.ts:40` deferred to observation becomes answerable from the record. Every
  entry in the `decisions` array gains two numbers, the item's age and its idleness. Each site in
  `recordDecisions` that builds an entry already holds the whole candidate, so nothing extra is
  fetched or computed. No predicate, prompt or outcome changes.
