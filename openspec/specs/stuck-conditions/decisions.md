# stuck-conditions: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: a conditional probe-row append, refused if the state branch moved since the read that decided.**
  Facing: a probe-row write stamped just before midnight, which the store accepts into the earlier day's partition after its Igor gave up on it, is filed ahead of a row already read as deciding, and may give a second probe by a path not yet established.
  Lost because: every write to the state branch by any role moves its one ref, and two concurrent writes to different paths conflict on that ref, so on a busy fleet a probe append would be refused for unrelated writes and each retry would need a new reread, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139).
  Instead: the oldest unended probe row decides on a reread after the probe settle interval, and a second probe at midnight, should one follow, is accepted at the cost of one extra worker run; revisit this if the log ever shows a double probe, two probe rows for one cooldown, neither of which lapsed, that each led to a run.
  Paths: src/conditions.ts, src/wiring.ts, src/state.ts


## Rationale
- **Rationale: A seat's refused credential is a condition on that seat.**
  Nothing on the machine separates a revoked credential from a working one, so the record of runs
  the provider refused is the only account of a refused credential, and the seat's own reading
  cannot overrule it.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A credential refusal is the provider's verdict on a run that did not finish.**
  A run that exited non-zero did not finish. A run that exited zero may have published a pull
  request, so it counts as unfinished only where its envelope, the JSON result the worker prints
  as it exits, says it errored. A looser test, which also counts a zero exit whose envelope says
  nothing either way, suits deciding whether to save a run's envelope as a possible refusal,
  where a wrong call only saves one envelope too many. Deciding to stop a seat, a wrong call takes a
  working seat out of use, and does so again each time a finished run repeats an old
  authentication error in its output.
  Evidence: a run that finished while repeating a stale 401 stopped a working seat, and the loose guard copied from the usage-limit check was wrong for this decision, bug-hunter findings 3 and 5 on adamstallard/igor#65
- **Rationale: Reporting tells a refused credential from an unreadable one, and clears nothing.**
  The two are fixed by different people in different places: a token this machine could not read
  is fixed on the machine, by whoever runs the Igor; a token the provider read and refused is
  fixed with the provider, by whoever owns the seat. A report that merges them sends somebody to
  check a path or a variable that is correct. Reading the report clears nothing, and no command
  clears the condition, because a clear on request would serve an operator who believes they
  fixed the credential and has not, and the seat would go straight back to failing items.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when its usage reading failed, bug-hunter finding 1 on adamstallard/igor#65
- **Rationale: Exactly one Igor takes a due probe, decided by the log after it writes.**
  An Igor that takes the item on the read that found the probe due races every other Igor that
  read the log before either probe row landed, and both take an item. A reread made as soon as the
  Igor's own row lands can miss a row still in flight that lands ahead of it at midnight, so the
  reread waits the probe settle interval. A rule that let the newest unended row decide would
  fail: a stale reread, missing rows that landed after the Igor's own, shows that Igor its own row
  as the newest, while another Igor, reading the whole log, sees its own later row as the newest,
  and both take an item. An Igor whose append failed takes no item, because its row may never have
  landed, and another Igor's row may have decided meanwhile.
  Evidence: two Igors racing for one probe both took an item, in a test that failed on `main` and that the reviewing agent could not refute, candidate 4 of [adamstallard/igor#226](https://github.com/adamstallard/igor/issues/226)
  Evidence: TLC finds a violation of `ExactlyOneProbe` in the change's model with each of these rules turned off, in the configurations `NoReread.cfg`, `NoSettle.cfg`, `NoOldestDecides.cfg` and `NoFailedTakesNone.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
  Evidence: `ProbeClaim.tla` takes a probe row's cooldown from the occurrence row the probe row names, where each run row carries an identifier of its own, and its configurations with `MaxRounds` above 0 let a probe meet the condition again. So `ExactlyOneProbe`, `HeldOnlyByItsProbe` and `DueProbed` are checked in cooldowns after the first as well. With every rule on, that model never lands a probe row of an earlier cooldown after a later occurrence in storage order, and never has two meeting run rows of one cooldown; `ProbeClaimMember.tla` checks membership where such a probe row does land. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both models
- **Rationale: An Igor that bid for a probe and takes no item voids its row.**
  A row nobody works would hold the scope until it lapses. One such row is the loser's: the
  winner's run row names the winner's probe row and ends only that one, so after a run that
  neither meets nor clears the condition, the loser's row holds the scope and no next probe comes
  until that row lapses. Another is a row whose append its Igor was told failed, but which landed.
  A void names its row by identifier, not by item, because two Igors that cover the same work pick
  the same item, and a void by item from the loser would end the winner's probe and let another
  Igor probe beside it.
  Evidence: TLC finds a violation in the change's model with each of these rules turned off: of `HeldOnlyByItsProbe` in `NoVoidLoser.cfg` and `NoVoidFailed.cfg`, of `DueProbed` in `NoVoidLoserLiveness.cfg`, and of `ExactlyOneProbe` in `NoVoidById.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
- **Rationale: An Igor that took a probe item and ends with no run row voids its row.**
  A probe row ends with a run row naming it. So when an Igor takes a probe item and stops with no
  run row, as when the comment announcing its claim fails to post, its worker cannot start, or a
  stop arrives before the worker runs, its row is one nobody works, holding the scope until it
  lapses, 20 minutes after its newest stamp. The requirement writes down what Igor's code on main
  already does in each of these cases, so that a rewrite of the probe keeps it.
  Evidence: TLC finds a violation of `HeldOnlyByItsProbe` in the change's model with this rule turned off, in `NoVoidAbandoned.cfg`, and none with it on in `ProbeClaim.cfg` and `ProbeClaimRounds.cfg`, each of which lets one probe item end with no run row. `ProbeClaimLiveness.cfg` and `ProbeClaimLivenessLosses.cfg` also let one end so, with the rule on, and check only `DueProbed`, so their passes show the void keeps the probe from stalling. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all
  Evidence: the probe row is voided where a probe item ends with no worker execution, [`serve.ts` on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/serve.ts#L183)
- **Rationale: A run row settles only as its probe row's end.**
  A probe row can be ended several ways, and a run row naming it can land after another end: after a void row, when its Igor voided the row and the worker ran anyway; after a 14-minute gap in its stamps, which is how every reader finds a lapse alike; or after a judgement that omitted the row, a clear another way, or its occurrence row coming to count in no cooldown. In each case
  the cooldown may already have been judged without that run, and weighing it would make the
  verdict depend on when each reader read. One rule covers every case: a probe row has one end,
  the first, and only a run row that is that end settles for it. A list of exceptions, one per way a run row can come too late, goes wrong with each new end; the cost of the single rule is that a recurrence a late run saw goes unrecorded until the next probe sees
  it.
  Evidence: in `ProbeClaimJudge.tla`, TLC finds a violation of `JudgedTogether` where every run row naming a probe row is weighed, in `negative/NoFirstEndJudge.cfg`: the cooldown is judged as clearing once a gap or a void row has ended a probe row, and that row's run row then lands meeting the condition. With the rule, `JudgedTogether` holds in `ProbeClaimJudgeLapse.cfg`, which lets one row lapse and one item void its row and then run. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
- **Rationale: A probe row names its bid, and a void row the probe row it ends.**
  A run row that met the condition is a new occurrence, and starts a new cooldown. At midnight a
  meeting run row can be accepted late into the earlier day's file, ahead in storage order of a
  probe row whose bid read the earlier occurrence as current. Taking a probe row's cooldown from
  where it sits after the last occurrence would put that row in the new cooldown: the earlier
  cooldown would be judged without it, and its run would count in a cooldown it was never a probe
  of. Naming the occurrence its bid read ties the row to its own cooldown whatever its storage
  order, and the judgement row lists the probe rows of its own cooldown only.
  A probe run can write several rows, one at each step. Where its run row meets the condition
  and starts the next cooldown, a later meeting row naming no probe row would count in that new
  cooldown as its first meeting row and start another, so one observation would lengthen the
  cooldown twice. Every row of the run names its probe rows instead, which makes each later row a
  run row that is not its probe rows' end, so it settles nothing under *A run row settles only as
  its probe row's end*. A rule that one run's rows count as one recurrence would need every row of a run to carry one identifier for the run. No row on main does, and this
  change's identifiers name rows, not runs. #216 adds such an identifier, but this change cannot
  rely on it, for two reasons: #216 archives after this change, and it records the identifier on
  only one row per run, not on every row the run writes. A run already
  under way that writes two meeting rows can still count twice, a cost this change accepts.
  Evidence: in `ProbeClaimMember.tla`, a meeting run row of occurrence 0's probe items starts occurrence 1, and rows land anywhere in storage order. `JudgedWithOwnCooldown` says a reader that finds a cooldown ready to judge judges it from the probe rows naming its occurrence. Where membership comes from the occurrence a row names, in `ProbeClaimMember.cfg`, the property holds by definition, so its passing is no evidence for the rule. The evidence is that TLC finds a violation where membership comes from storage order, in `negative/NoOccurrenceMember.cfg`: a meeting run row lands ahead of another probe item's row of the same occurrence, and the reader judges that occurrence's cooldown without it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
  Evidence: in `ProbeClaimJudge.tla`, TLC finds `OneOccurrencePerRun` violated where a probe run's later row names no probe row, in `negative/NoLaterNameJudge.cfg`: the run row meets the condition and starts the next cooldown, and the later meeting row starts another. With the rule, it holds in `ProbeClaimJudgeUnderWay.cfg`, where a probe run may write a later row; that pass holds by definition, since every later row then names its probe row and is not weighed, so it is no evidence for the rule. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
  Evidence: #216 mints an execution id per run and records it in one row of the execution log, which #216 calls the execution ledger (`executions/<yyyy-mm-dd>.ndjson`), so a run's other rows do not carry it; this backs the reason above that no run identifier can serve this change, [#216's *A run's execution id links its citations to its ledger row* at daf99e66](https://github.com/adamstallard/igor/blob/daf99e66b42ab01d8d242cb3f3b73e78088b00d1/openspec/changes/lore-search/specs/lore-firing/spec.md#L686-L690)
- **Rationale: What ends a probe row.**
  A stopped scope lets one probe item at a time through per cooldown, save at midnight or once the
  taking Igor's row lapses or ends for good. Items of two cooldowns run at once in only three cases.
  The first is that lapse or ending for good: the ended row holds nothing while its item still runs, so the meeting run row of a
  probe item taken after it can start the next cooldown, whose probe item may then run beside it.
  That overlap is the cost of not holding a scope without end for a row nobody keeps alive.
  The second, a clear other than by a probe run, is at the end of this entry. The third is a probe row whose occurrence row comes to count in no cooldown, when a clear row filed late lands ahead of that occurrence row: the probe row ends while its item runs, and if the condition then reopens, a probe item of the new cooldown may run beside that item. That overlap is part of the cost *From a condition's clear row on, the base rules count its rows* accepts for rows filed late, and no model checks it. Those are the overlaps of ended rows; the rest of this entry is why every unended row holds the scope. A probe row that has not ended may still have its probe item running:
  where two probe items of one cooldown run at midnight, one's meeting run row can start the next
  cooldown while the other is still running. If that occurrence released the scope, a probe item
  of the new cooldown could be taken while the earlier one runs, and two would run in the stopped
  scope at once. A reader cannot tell such a row from one whose void row is merely in flight, so
  every unended row holds the scope until it ends by any of the ends the requirement *What ends a probe row* lists. For a row whose void row is merely in flight, its Igor's keepalives keep the row alive until that void row lands or the Igor gives up appending it, after which the row lapses within the lapse bound; that wait is the cost. A row whose Igor died holds the scope no longer than the lapse rule allows. The hold exists to keep a stopped scope stopped, so a clear other
  than by a probe run, as by a new discriminator, ends the row: no stopped scope is left to keep,
  and the row's hold would stop claims the clear has already let through. The clear ends only the
  probe rows of the condition that cleared (*A clear another way ends only its condition's probe
  rows*): an item probing several keys still probes the others, whose scopes stay stopped, so
  its rows go on holding those scopes, and its run row goes on settling those keys: under *A run row settles only as its probe row's end*, a run row counts in each cooldown whose probe row it ends first, and under *A clear another way ends only its condition's probe rows* the clear is the end only of its own condition's probe rows. If those rows stopped holding,
  another Igor's probe of an open key would run beside the item; the evidence for that is the
  `ProbeClaimKeys.tla` Evidence line below. A probe row the clear ended stays ended if the
  condition reopens, so the reopened condition's probe is not held back by a run that no longer
  probes it; that run may then go on beside the new cooldown's probe item, the second of the two
  overlaps named above. A probe row that lands after the clear is ended too, though it never held,
  because a reader cannot tell it from a row that landed before the clear, which stays ended:
  landing time is not in the log, and a write accepted late at midnight can be filed ahead of
  rows already there. The evidence for this paragraph's rule about a clear another way, the
  sentences from "The hold exists" on, is the Evidence line below that begins "in `ProbeClaimMember.tla`, a condition
  stopped for a cooldown clears another way".
  Evidence: in `ProbeClaimMember.tla`, two probe items of one cooldown are taken at midnight, and one's meeting run row starts the next cooldown while the other still runs. `NoOverlapAcrossCooldowns` says no probe item of the new cooldown runs at the same time as one of the earlier cooldown. TLC finds no violation with the hold, every unended probe row holding the scope, in `ProbeClaimMember.cfg`, but that pass shows little: in that model an item runs exactly while its probe row is unended, so the hold is nearly the property itself. The evidence is that TLC finds a violation without it, in `negative/NoKeyWideMember.cfg`, where an item of the new cooldown is taken while the earlier one runs. That shows the take rule alone, under which an Igor takes an item only while no run row of its cooldown has met the condition or counted as clearing, does not stop the overlap. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both and requires the second to fail
  Evidence: in `ProbeClaimMember.tla`, a condition stopped for a cooldown clears another way, which the model writes as no row, leaving out the row carrying the new discriminator, while a probe item of that cooldown runs, and the condition then reopens for a new cooldown. The clear ends that item's probe row for good, and under the spec its run's rows then count as rows of a run naming no probe row. The model lets them settle nothing. The spec differs in one effect only: those rows count by the base rules from the clear row on, so they may reopen the condition at its threshold. The model's `Reopen` step stands for that reopening, whatever causes it, so the difference does not touch what the properties below check. A bid whose append was under way at the clear may land its probe row after it and take no item, and its void row need never land. In `ProbeClaimMemberClear.cfg`, TLC finds no violation of `NoOverlapAcrossCooldowns` or of `JudgedWithOwnCooldown`; `NoOverlapAcrossCooldowns` leaves out the item whose row the clear ended, just as it leaves out the item of a lapsed row. That pass shows little. Once the clear happens, `NoOverlapAcrossCooldowns` holds by construction: the clear ends the probe row of every taken item of the earlier cooldown while the item runs on, the invariant leaves those items out, and no bid of that cooldown takes an item after it. `JudgedWithOwnCooldown` holds by definition in every path, since a probe row's cooldown is the one it names. In `ProbeClaimMemberLivenessClear.cfg`, TLC also finds that `ReopenedProbed` holds: the reopened condition's bid takes its item or is given up, although the earlier item may run on without end and a row that landed after the clear may wait without end for its void row. The evidence that a clear must end the probe row is the negative: where a row the clear ended, whether a running item's or one that landed after the clear, holds the scope again once the condition reopens, in `negative/NoClearStaysEndedMember.cfg`, TLC finds `ReopenedProbed` violated, since the reopened probe waits on a run that no longer probes it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs all three and requires the last to fail
  Evidence: in `ProbeClaimKeys.tla`, an item probes two conditions, and one clears another way, writing no row, while the other stays open. `PerConditionClear` says that an item probing both conditions, while it runs, keeps its probe row for the open condition, for its run row to end, and that its row for the cleared condition stays ended. That the run row then counts in the open condition's cooldown follows from *A run row settles only as its probe row's end* and *A clear another way ends only its condition's probe rows*; the model has no cooldowns. TLC finds no violation of it, or of `OnePerKey`, in `ProbeClaimKeysClear.cfg`, but that pass shows little, since in that model `PerConditionClear` holds by construction: the clear removes only the cleared condition's rows, and an Igor appends rows only before it takes its item. The evidence is that TLC finds `OnePerKey` violated where the clear ends every probe row of the item, in `negative/NoPerConditionKeys.cfg`: the open condition's probe falls due while the item still probes it, and another Igor takes that key beside it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both and requires the second to fail
  Evidence: `ProbeClaim.tla`'s `NoKeyWide.cfg` turns the hold off and lets no live row lapse and no row be filed late (`MaxLiveLapses` and `MaxLate` are 0), so it never runs two items of one cooldown. There TLC finds a violation of `OneProbePerKey`, which despite its name says no Igor takes a probe item while a probe row of an earlier cooldown is unended. That property restates the hold, so the violation shows only that the take rule does not already give it: a losing Igor's void row is still on its way when the winner's meeting run row lands, and another Igor takes a probe item of the new cooldown while the loser's row is unended. No two items run there, but the trace shows the reader taking that item seeing the loser's unended row just as it would a running one, so only the hold stops it. With the hold on, `ProbeClaimRounds.cfg` and `ProbeClaimRoundsLate.cfg` find none. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all and requires the first to fail
- **Rationale: A condition's probe items are judged together.**
  The change allows two probe items to run for one condition at midnight, where a probe row lands
  late, earlier in storage order than a row already read as deciding. Their run rows then land in
  either order. A rule that let the newest run row
  decide, as `conditionOf` on main does, clears the condition when a clearing row lands while the
  other probe row is still open, or after a row whose run met the condition, the condition
  recurring in it. The condition's scope would then resume work while the condition is still
  present.
  Evidence: TLC finds a violation of `JudgedTogether` in the change's model of the probe items of one cooldown, `ProbeClaimJudge.tla`, with the newest row deciding, in `NoJudgeTogetherJudge.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail. `JudgedTogether` has two clauses; its first says the condition is never cleared while a probe row the judgement counts is open or once a run met it, and its second is described under *A cooldown's probe items are judged once no probe row can still land*. With the probe items judged together, a judgement is made only once every probe row it counts has ended, so the first clause holds by definition for open rows, and `ProbeClaimJudge.cfg` passing is no evidence there. For a probe run that met the condition, the first clause can fail, if a meeting probe run row lands after a clearing judgement, and `ProbeClaimJudge.cfg` passing shows that it does not fail
  Evidence: `conditionOf` on main walks back from the newest row, skipping rows that do not observe the scope, counting each observing row that meets the condition and stopping at the first that does not, so the newest observing rows decide, [`conditionOf` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
- **Rationale: Only a probe run clears, and a meeting row naming no probe row is a recurrence.**
  A run begun before its condition stopped the scope can land its row during the cooldown, and so
  can a run the condition lets begin after the stop, such as a catch-up run, and so can a `check` row.  On main any row observing the scope settles the condition. A
  meeting one stays a recurrence, as on main, since the condition did recur. A clearing one
  settles nothing: only a probe item's run clears, so each other kind of row needs no rule of its
  own for which cooldown it clears in or how it is judged with the probe items, rules each of which would have to agree with every other. The cost is that a condition such a run saw clear stays stopped until a probe run clears it, usually the next one, though a probe run that observes nothing leaves it for the one after. A `check` row that another change's
  requirement makes a probe, as #143's seat probe, clears as that requirement says.
  A meeting row of a run already under way, or a `check` row that is no probe, enters no judgement's
  verdict either. Such a row can land at any time, even after a judging read, and still be filed ahead of the judgement row, in the judged cooldown. If it entered the verdict, two judging reads made either side of it would give one cooldown different verdicts, and a judgement already read would change. Kept out, every judgement of the cooldown agrees; where the row starts the next cooldown, the judgement still stands for its own cooldown, and *A judgement after a started cooldown is no clear* says what that means for the condition. Kept out of every verdict, it is only a recurrence. Filed before
  the condition's clear row, it counts in the cooldown of the latest occurrence row before it, and
  starts the next cooldown where it is that cooldown's first meeting row; filed after, it counts as
  *From a condition's clear row on, the base rules count its rows* says.
  Evidence: the walk from the newest row counts each row observing the scope that meets the condition and stops at the first that does not, [`conditionOf` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
  Evidence: in `ProbeClaimJudge.tla`, TLC finds `JudgedTogether` violated where a meeting row of a run naming no probe row enters the verdict, in `negative/NoRecurrenceOnlyJudge.cfg`: the cooldown is judged as clearing, and then such a row lands meeting the condition. With `UnderInVerdict` FALSE, as this rule requires, every property, `JudgementsAgree` included, holds in `ProbeClaimJudgeUnderWay.cfg`, where one such run lands a meeting or clearing row at any time and two judging attempts may read either side of it. That pass holds by construction, since with the rule the model's verdict reads no row of such a run, meeting or clearing, so it is no evidence for the rule; the evidence is the negative configuration failing. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
- **Rationale: From a condition's clear row on, the base rules count its rows.**
  Two other rules for what a row naming no probe row does around a clear were weighed and
  rejected. Counting a row naming no probe row toward the recurrence threshold where its cooldown was judged clearing leaves three things open: where the count starts, which clears reset it, and whether a clear undoes a cooldown already started. Having the cooldown's first meeting row start the next cooldown after
  any clear lets one straggler, or one row carrying a discriminator the clear moved past, stop the
  scope again. Splitting the log at the clear row answers both. Before it, a row counts in the cooldown of the latest occurrence row before it in storage order, as the rest of this change places rows. From it on, the condition is
  closed and the base rules count, as `conditionOf` on `main` does, so a first occurrence opens
  nothing, the count starts at the clear row, and another discriminator starts its own count.
  The cost is that a row filed late at midnight can move a row across the clear row. A clear row
  filed late ahead of a meeting row that started a cooldown undoes that cooldown; a meeting row
  filed late ahead of the clear row can start a cooldown, so the judgement after it is no clear and
  a condition read as closed is stopped again. The change accepts both: they need a write accepted late into the earlier day's partition, which happens only at midnight, and `conditionOf` on `main` has the same
  exposure, since it too rereads its count from the log as it stands. Every read takes the
  condition from the log, so readers of one log agree.
  Evidence: in `ProbeClaimClear.tla`, with `ProbeClaimClear.cfg`'s constants and one row filed late, TLC, run by hand with each as the PROPERTY of a configuration, finds each of two properties the change does not require violated in three steps: `NoUndoneCooldown`, where a meeting row starts the next cooldown and a clear row filed late ahead of it undoes that cooldown, and `NoRetroactiveStop`, where a condition read as closed after a clearing judgement row is stopped again by a meeting row filed late ahead of that row. No configuration checks them, since the change accepts both; the model's condition is a function of the log, so a property that rereads of one log agree would hold by definition, [ProbeClaimClear.tla](../../changes/probe-claim/model/ProbeClaimClear.tla)
  Evidence: `conditionOf`'s walk back from the newest row counts each row observing the scope that meets the condition and stops at the first that does not, [`conditionOf` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
- **Rationale: A judgement after a started cooldown is no clear.**
  A meeting row of a run already under way can start the next cooldown before the cooldown it is filed in is judged. Since it enters no verdict, that cooldown can still be judged clearing.
  Letting the judgement clear the condition would end a cooldown already started, which the
  condition's rows from before the clear row say has begun; keeping the judgement from clearing
  leaves the scope stopped for the started cooldown, whose own probe then settles it. The
  judgement still settles the judged cooldown's probe items, so their rows end as before.
  Evidence: in `ProbeClaimClear.tla`, `NoClearOverStartedCooldown` (no judgement row that is the
  clear row follows a row that started the next cooldown) holds in `ProbeClaimClear.cfg` by
  definition, and fails in `negative/NoAmendClear.cfg`, where every clearing judgement row is a
  clear: a meeting row starts the next cooldown, and the cooldown is then judged clearing. The
  failure shows the case is reached, not that the rule is right. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
- **Rationale: A probe row whose occurrence row counts in no cooldown ends.**
  Since a row filed late can undo a cooldown, a probe row can name an occurrence row that no
  longer starts or counts in any cooldown. Such a probe row belongs to no cooldown: left unended,
  it would hold the scope with nothing to judge it, until it lapsed. Ending it, settling nothing,
  frees the scope at once, as a clear another way ends the probe rows from before it. A probe row naming a row that a meeting row filed late ahead of it replaces as occurrence row counts in the cooldown the replacement starts, so it keeps its place.
  Evidence: in `ProbeClaimClear.tla`, `NoOrphanHolds` (no unended probe row names a row counting
  in no cooldown) holds in `ProbeClaimClear.cfg` by definition, and fails in
  `negative/NoOrphanEndClear.cfg`, where such a probe row stays unended: a meeting row starts the
  next cooldown, a probe row names it, and a clear row filed late ahead of it puts it after the
  clear row. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the negative one to fail
- **Rationale: A cooldown's probe items are judged once no probe row can still land.**
  A probe row can land late, at midnight, ahead of rows already read, and a late row that takes a
  probe item adds a run to the cooldown. Judging as soon as the probe items' rows in the log have
  ended would let that run land after the judgement and reopen it: a clearing judgement would stand
  beside a run that met the condition. Two guards keep that from happening, each designed for its
  own part of the danger. The take rule, the reread's check in *Exactly one Igor takes a due probe,
  decided by the log after it writes*, stops new takers: no bid takes an item once a run row that
  met the condition or counted as clearing is in the log. The wait makes the judging read safe
  against rows still landing: the judging Igor reads a probe settle interval or more after it first
  read that run row, and *A judging read is made after the probe settle interval and is fresh* has
  that read show every row landed before it. The model shows either guard alone keeping the
  judgement right, but the wait alone does so only under the model's assumption that no bid is in
  flight once the interval has passed. The spec does not ensure that: an append has a deadline, but
  nothing bounds the time between the read a bid begins on and the start of its append, so a bid
  begun on a read made before the run row can append after the interval. The take rule is what
  keeps that bid from taking an item. A given-up bid takes no item by *An Igor that bid for a probe and takes no item voids
  its row*, a rule, not a finding of the model. Whether a second probe item can happen at midnight
  is unproven. Three paths to a second taker were looked at, and none is shown to give one. Igor
  A's row, which A gave up on, lands ahead of Igor B's, already read as deciding, but A takes no
  item. A third Igor that rereads before A's void lands sees A's row deciding, not its own. And A's
  void may fail to append, which gives no second item but holds the scope until A's row lapses.
  Since the judgement waits for every bid, a second probe item, if one can happen, is judged with
  the first.
  Evidence: in `ProbeClaimJudge.tla`, `JudgedTogether` requires, reading only the log, that once the cooldown is judged no run row names a probe row the judgement does not count, and the log still gives the judgement's verdict. Each of three bids either lands anywhere in storage order and takes an item, or is given up and may land late at any time. TLC finds `JudgedTogether` holds with every rule on, in `ProbeClaimJudge.cfg`; with this wait off, in `ProbeClaimJudgeNoWait.cfg`, where the reread of *Exactly one Igor takes a due probe, decided by the log after it writes* still takes no item after a meeting or clearing run row; and with that reread rule off, in `ProbeClaimJudgeNoTake.cfg`, where the wait stays. It fails only with both off, in `negative/NoWaitJudge.cfg`: a bid's row lands after the judgement and takes an item. So the model shows that one of the two is needed, not this wait in particular: with the take rule on, a fresh judging read made before the wait already counts every probe item. The change keeps both, as a guard against a fault in either. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs all four, and requires the last to fail
- **Rationale: A judging read is made after the probe settle interval and is fresh.**
  A judgement counts the probe rows its read shows. A read that missed a landed probe row whose item
  still runs would judge the cooldown without it, and that item's run row would land after the
  judgement. So the judging read meets the same freshness rule as a bidder's reread, and judges
  nothing where that reread would fail. It is made at least a probe settle interval, by the judging
  Igor's own clock, after its first read that showed a meeting or clearing run row of the cooldown.
  The wait is timed from that read, not from a row's stamp, because no row's time orders rows. The
  entry for *A cooldown's probe items are judged once no probe row can still land* gives the wait's
  role.
  Evidence: in `ProbeClaimJudge.tla`, TLC finds a violation of `JudgedTogether` where the judging read may miss rows that landed before it, in `negative/NoFreshReadJudge.cfg`: the read misses a probe row whose item still runs, and that item's run row names a probe row the judgement does not count. With the read fresh and made once the wait has passed, `JudgedTogether` holds, in `ProbeClaimJudge.cfg`. The model shows that the freshness part is needed, and not the wait: with the take rule on, a fresh read made before the wait judges right too (`ProbeClaimJudgeNoWait.cfg`). No model shows the wait needed; it is kept for the role the entry for *A cooldown's probe items are judged once no probe row can still land* gives it, as a guard against a fault in the take rule. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs these three Judge configurations, and requires `NoFreshReadJudge.cfg` to fail
- **Rationale: A cooldown's judgement is a row in the execution log.**
  *A condition is rebuilt from the execution log alone* leaves no other place to keep a judgement.
  Without a row, every reader judges afresh, and a given-up probe row that lands after the
  judgement, ahead in storage order, looks like an open probe item until its void lands, or until
  it lapses if the void fails: the judgement is reopened for every reader in that window. Storage
  order cannot tell that row from a probe row that landed before the judgement, since it can land
  ahead, and timestamps never order rows. A judgement row that names the condition key, the
  occurrence row that started the cooldown and the probe rows it judged tells the two apart: any probe row of the cooldown the judgement row does not list landed after the judging read, when no
  bid could still take an item. A judgement row's append can fail, be given up or land late, so the
  next reader that finds none judges again, and two rows can land. Both are read from logs in which
  every bid has landed or been given up and every probe item has ended, so no run row is still to
  come and they agree on the verdict; they may list different probe rows, so taking the first in
  storage order makes every reader pick the same one.
  Evidence: in `ProbeClaimJudge.tla`, each of two judging attempts' rows lands at once, lands late anywhere in storage order, or never lands, and another attempt may start while the log shows no judgement row, and every attempt may be lost. Reading only the log, TLC finds that `JudgedTogether`, `JudgementsAgree` (every judgement row gives the same verdict) and `NeverReopened` (a reader that finds the cooldown judged finds it judged, with the same verdict, at every later step) hold in `ProbeClaimJudge.cfg`, and that `NeverReopened` fails where no judgement row is written, in `NoJudgeRowJudge.cfg`. With a judgement row, the passing `NeverReopened` is little evidence: a judgement row once in the log stays, so only its verdict part, which `JudgementsAgree` also checks, could fail. The evidence for the judgement row is `NoJudgeRowJudge.cfg` failing and `JudgementsAgree` holding. The model assumes, without checking, that an unlisted probe row holds no scope, and does not check that a lost judgement row is written again, which is liveness. In `NoJudgeRowJudge.cfg`, after the cooldown reads as judged, a given-up probe row lands late, open until its void lands, and the next reader finds the cooldown not judged. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
- **Rationale: An occurrence row carries an identifier, and a cooldown has one occurrence row.**
  A probe row ties itself to its cooldown by naming an occurrence row, so the occurrence row needs
  something unique to be named by. On `main` no execution-log row carries one: a `SpendRecord`
  holds `at`, `kind`, `seat`, `role`, `costUsd`, `cures`, `denials`, `tokenFingerprint`,
  `workerless`, `item`, `key`, `met`, `discriminator` and `void`, and two rows can match on all of
  them. If two probe items of one cooldown run at midnight, both can meet the condition. Counting each as a recurrence would lengthen the next cooldown
  twice where the condition came back once, and would split the next cooldown's probe rows between
  two occurrence rows. Timestamps never order rows, so this requirement picks the occurrence row
  by storage order, and counts probe rows naming either in its cooldown so that membership does
  not depend on which one a reader picked, which can change when a row accepted late at midnight
  moves ahead. No model checks the rule for two meeting run rows: `ProbeClaim.tla` never has two
  of one cooldown, and `ProbeClaimMember.tla` assumes, rather than checks, that a probe row naming
  either of the two meeting run rows counts in the cooldown the first in storage order starts, as the headers of those model files explain.
  Evidence: the `SpendRecord` interface in [src/budget.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/budget.ts#L243-L277) has no identifier field
- **Rationale: A probe's append deadline and probe settle interval are fixed in code.**
  The deadline is 30 seconds, about twelve times the slowest append measured: 2.01 seconds for
  the contents GET and PUT, plus the GET of the branch ref that comes first, which was not timed:
  a read, two requests, took at most 0.48 seconds, so one request takes no longer. A probe row's append makes no retry, so the slower appends measured with a
  retry do not set the deadline. The probe settle interval is the longer of twice the deadline and the
  deadline plus 5 minutes, so 5 minutes 30 seconds. The factor of two is a chosen margin against
  error in the measured deadline, not a fitted value; at this deadline the 5 minutes set the
  interval. The 5 minutes cover clock skew at midnight, the most two Igors' clocks may differ,
  which the clock check keeps by holding each within 2.5 minutes of GitHub: a host whose clock
  runs behind can begin a row up to 5 minutes after another Igor's row landed in the new day's
  file, yet stamp it before midnight and file it ahead of that row; it lands within one deadline
  of beginning, so it has landed once the deadline plus 5 minutes have passed since that other row
  landed. The measurement covers one host and one small repository at one time of day; a deadline
  twelve times the slowest measured append is meant to absorb what it does not cover.
  Evidence: on 2026-12-06 UTC, in `adamstallard/igor-throwaway-tests` on branches since deleted, so the result is checked by repeating these steps, one host running `gh` made each step as Igor's code makes it: 30 appends one after another, each the GET for content and sha and the PUT that `appendRecord` makes, leaving untimed the GET of the branch ref it makes first, took 1.18 to 2.01 seconds, median 1.34; 20 appends made two at once to one file, each retrying after a refused PUT, as #242's retry of state writes does for a run row's append and not for a probe row's, took 1.11 to 3.33 seconds with any retry, median 1.93, with 10 retries in all; 30 reads as `readLog` makes them, a directory listing then the partition, took 0.35 to 0.48 seconds; 5 shallow clones and checkouts as `CloneProvider.provision` makes them took 0.39 to 0.54 seconds for that repository and 0.59 to 0.66 seconds for `adamstallard/igor`; 5 publications as `createBranchWithFiles` and `openPullRequest` make them for one changed file, a blob, tree, commit and branch then a draft pull request, took 2.93 to 3.59 seconds, about 0.7 seconds a request, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
- **Rationale: An Igor keeps its probe row alive until the row ends.**
  A probe row nobody ends must stop holding the scope, and one whose Igor still works it must not.
  A fixed age cannot do both: it must outlast the longest a probe item can live, which grows with
  every key an item bids on and every step another change adds around the worker, such as
  signing, a second worker run or a round of checks, and a dead Igor's row then holds the scope
  that long. A keepalive row every 5 minutes, with the row lapsing 20 minutes after its newest
  stamp, leaves no sum to keep up as changes add keys or steps, and a dead Igor's row holds the
  scope for 20 minutes rather than hours. The 20 minutes hold for a live row: a keepalive is tried
  again within its interval, each try within the 30-second append deadline, so the stamps of a
  live row are at most 10 minutes apart and the newest lands within 30 seconds of its stamp; with
  5 minutes of clock skew a reader sees it at most 15 minutes 30 seconds old, 4 minutes 30
  seconds under the bound. The cost is one append per 5 minutes per probe row while its Igor
  works it. The keepalive stops once the row's run row or void row lands, or its Igor gives that
  append up as failed, so a row whose end was lost lapses rather than being kept alive by a process that has
  finished with it. A row whose keepalives fail, or are withheld while its Igor's clock is off,
  lapses or ends for good while its run goes on, and another probe item may then be taken in its
  cooldown, as a row filed late at midnight can let one be: a second run costs one worker run,
  while holding the scope for a row past its keepalives could stop it without end. Keepalives start at the probe row's append, not
  once the run starts, so an item that bids on several keys keeps its first key's row while it
  bids on the later ones.
  Evidence: the slowest measured append took 3.33 seconds with a retry, as [the measurement in this record's entry on the append deadline](decisions.md) records, so a keepalive and its retries fit many times in a 5-minute interval
  Evidence: in `ProbeClaim.tla`, TLC finds a violation of `OnlyOneProbe`, at most one Igor taking a probe item, where a working Igor's row lapses as it would without keepalives, in `negative/NoKeepalive.cfg`, and none with every live row kept, in `ProbeClaim.cfg`. Where a live row does lapse, the Igors whose rows did not still take at most one item between them, in `ProbeClaimLiveLapse.cfg`, which checks two Igors on the same work with a lost append, a late append and a rerun round, and leaves out a third Igor and a stale reread. A due probe is still taken with a live lapse, in `ProbeClaimLivenessLiveLapse.cfg`, which leaves out a crash and a probe item ended with no run row. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all, and requires the negative one to fail
- **Rationale: A lapsed probe row stays ended.**
  Every Igor must read a lapse alike, and a lapse undone by a later keepalive would not be read
  alike: an Igor that read the row as lapsed may have bid and taken an item meanwhile, and a
  revived older row would then decide over a row that already took one. A reader reads a lapse
  by its own clock, but a gap between stamps is in the log for every reader, so ending the row
  for good at a gap is read alike. The gap is 14 minutes: a reader up to 5 minutes ahead reads
  the row as lapsed 15 minutes after its newest stamp, and a keepalive landing after that was
  stamped at most 30 seconds before it lands, so its gap is at least 14 minutes 30 seconds, and
  14 minutes rounds that down; a live row's stamps are at most 10 minutes apart. The run row of a row ended for good comes after that end, so it
  settles nothing, as *A run row settles only as its probe row's end* says.
  Evidence: in `ProbeClaim.tla`, TLC finds a violation of `ExactlyOneProbe` where a keepalive landing after the lapse revives the row, in `negative/NoStaysEnded.cfg`: a row lapses while its Igor rereads, a second Igor's row decides and it takes the item, the first row is revived, and the first Igor's reread then shows its row deciding, so both take an item. In `ProbeClaimJudge.tla`, TLC finds a violation of `JudgedTogether` where a run row after its probe row's first end is weighed, in `negative/NoFirstEndJudge.cfg`: the cooldown is judged as clearing once a gap or a void row has ended the probe row, and that row's run then lands meeting the condition. With the rule, both properties hold, in `ProbeClaimLiveLapse.cfg` and `ProbeClaimJudgeLapse.cfg`. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs all four, and requires the negative ones to fail
  Evidence: on main the lapse is the row's own stamp compared with the reader's clock, which a later row cannot change, [`probeRunning` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
- **Rationale: A run or void row written off the clock settles nothing.**
  The 14-minute gap is read alike only where every stamp was written by a clock within the skew the lapse bound allows. An Igor whose clock steps back 10 minutes during a probe run appends no keepalive, so
  readers read its row as lapsed, yet its clock, now 10 minutes behind, stamps its run row 10 minutes early, so within 14 minutes of its last
  keepalive, and the gap rule would then let that row settle a cooldown judged without it. The
  Igor knows its clock is off when it writes the row, so it marks the row, and every reader reads
  the mark alike, as it reads a gap.
  Evidence: in `ProbeClaimJudge.tla`, TLC finds `JudgedTogether` violated where a run row after its probe row's first end is weighed after the cooldown was judged without it, in `negative/NoFirstEndJudge.cfg`; a run row marked as written off the clock settles nothing whether or not it is its probe row's first end, so it cannot be weighed after such a judgement either. No model separates the mark from the gap, so the tests for task 2.7 check the mark, [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml)
- **Rationale: An Igor's reread after its probe row lands is fresh, in storage order.**
  Every Igor appends through GitHub's contents API and reads the log's partitions back through it,
  listing them from the tree of the commit that an uncached read of the branch's ref names. A read that
  missed a row another client had landed would leave an older probe row out of storage order, so
  two Igors could each see their own row as deciding. The reread comes a probe settle interval
  after the reader's own row lands. That interval is at least the append deadline plus 5 minutes,
  and a row that could land ahead of the reader's begins at most 5 minutes after it and lands
  within the deadline, so every such row has landed. Every measured read, made 0.49 to 5 seconds
  after the write, showed it, so a read made 5 minutes after leaves a wide margin. The measurement
  covers one host, one small repository and one file, and no read earlier than half a second after
  the write returned. The reread starts at the reader's yesterday because a row goes to its
  writer's clock's day, and hosts' clocks differ by minutes, so a row landing now is dated no
  earlier than that. That holds while no host's clock is off by a day; the clock check binds only Igors that
  bid or judge, and a run row from a host a day off could land in a partition read from cache, which the
  reread would then miss. That is an accepted gap, not handled here. The partitions are listed through the Git trees API, because the contents
  API lists at most 1,000 entries in a directory, and with one partition a day the log passes that
  about 2.7 years after its first row; a list cut short there would leave out the newest days while
  the read looked whole. The tree is the one that the branch's ref, read uncached, names. That ref
  read is fresh, as the measurement below shows, and a commit's tree never changes once made, so
  the list is as fresh as the ref read.
  Storage order comes from the day files rather than the state branch's commit history. Commit
  order would close the midnight gap, but every reader of the log, spend attribution and
  condition rebuilds included, reads it through `readLog`'s day files, so all of them would change
  to close a gap the probe tolerates.
  Evidence: the contents API lists at most 1,000 files in a directory and points larger ones to the Git trees API, [GitHub REST: get repository content](https://docs.github.com/en/rest/repos/contents#get-repository-content)
  Evidence: on 2026-12-05, in `adamstallard/igor-throwaway-tests` on a branch since deleted, so the result is checked by repeating these steps, two clients (a user's token and the `igor-generalist` App's) took turns as writer over 60 trials; each write was `appendRecord`'s own append, a GET for content and sha then a PUT with that sha; the other client then read the file through the contents API at the branch ref, through a directory listing compared with the PUT's blob sha as `readLog` does, and through `git/ref/heads/<branch>`, compared with the commit the PUT made, first 0.49 to 0.89 seconds after the PUT returned and again at 1 and 5 seconds; every read showed the write, 0 misses in 180 reads per method, and no append was lost, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
  Evidence: every reader goes through the day files, [`readLog` in src/state.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/state.ts#L188-L215)
- **Rationale: A due probe is eventually taken.**
  Every Igor in the scope may bid, and the oldest unended probe row decides, rather than one
  designated prober such as the lowest-named role: a seat's scope spans roles, and nothing in
  Igor's specs or code tells one role's process whether another role's is alive, so a dead
  designee would hold every probe while other Igors kept running. Under the rule chosen, any
  running Igor that finds the probe due bids, and a dead Igor's row holds the scope only until it
  lapses, so the probe is taken while some Igor runs; TLC checks this as `DueProbed`.
  Evidence: TLC checks `DueProbed` in `ProbeClaimLiveness.cfg`, [ProbeClaim.tla on this branch](https://github.com/adamstallard/igor/blob/53e2a884103f7af489af887bf71bbaadd44d9433/openspec/changes/probe-claim/model/ProbeClaim.tla#L509)
  Evidence: no role spans hosts, and a dead host stops its roles until it returns or someone starts them elsewhere, so a designee on it stays dead until a person acts, [adamstallard/igor#241](https://github.com/adamstallard/igor/issues/241)
- **Rationale: A condition is rebuilt from the execution log alone.**
  A lock file per condition, created only if absent, would decide a probe in one step, but it is
  condition state kept apart from the log, which a reader can find disagreeing with the log with
  no way to tell which is right. Creating it only if absent also needs a conditional write to the
  state branch, which any other role's write refuses on a busy fleet.
  Evidence: two concurrent writes to different paths on one branch conflict on the branch ref, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139)
- **Rationale: Every Igor in a scope judges a probe row's lapse alike, from the log.**
  Igors that disagree on a lapse disagree on which row decides. Igors whose clocks differ can
  still disagree about a row near its lapse bound, but that only delays a probe. This requirement
  demands a bound at least 5 minutes past the longest gap between a live row's stamps plus the
  append deadline, a margin
  the keepalive keeps, as the entry on keeping a probe row alive shows, and
  the clock check keeps the clocks of any two Igors that bid, judge or append keepalives within
  the 5 minutes of skew the bound allows; an Igor whose clock drifts more than 2.5 minutes from
  GitHub's during a probe run stops its keepalives, so its row lapses for every reader rather
  than looking live to some readers and lapsed to others.
  Where both hold, no Igor reads a live row as lapsed. A row near its bound is then dead, and the
  worst an Igor that still counts it as holding does is take no item.
  Evidence: on main each reader counts a lapse by subtracting the row's own stamp from its own clock, so two readers whose clocks differ disagree on a row near its bound, [`probeRunning` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
- **Rationale: An item that would probe several conditions bids for them one at a time.**
  Igors that bid for every key at once and judge their rows only once all have landed can each
  win one key, void every row, and do the same at the next probe without end, so no probe is
  ever taken. Bidding in key order, appending the next key's row only once its row for the previous key decides,
  lets some Igor win every key it bids for, as processes taking locks in one fixed order do.
  Evidence: TLC finds a violation of `DueProbed` in the change's model of several keys, `ProbeClaimKeys.tla`, with ordered bidding turned off, in `NoOrderedKeys.cfg`, and finds no violation of `DueProbed` or `OnePerKey` with it on, in `ProbeClaimKeys.cfg` and `ProbeClaimKeysWide.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs
