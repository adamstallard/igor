---------------------------- MODULE ProbeClaimJudge ----------------------------
(**************************************************************************)
(* How a condition's probe items settle it when more than one is taken in *)
(* one cooldown. The OpenSpec change `probe-claim` allows that, and these *)
(* are among its requirements on how those probe items are judged: "A     *)
(* condition's probe items are judged together", "A judging read is made  *)
(* after the probe settle interval and is fresh", "A cooldown's judgement *)
(* is a row in the execution log", "A probe row that the judgement row    *)
(* leaves out has ended", "A run row settles only as                      *)
(* its probe row's end", "In a stopped scope, only probe runs settle its  *)
(* condition" and "A run row marked as ended by a stop counts as          *)
(* nothing".                                                              *)
(*                                                                        *)
(* Two probe items of one cooldown can run at once in three ways. At      *)
(* midnight a probe row lands late, in the earlier day's partition, so    *)
(* earlier in storage order than a row another Igor already read as       *)
(* deciding. A row lapses while its item still runs, because its          *)
(* keepalives failed. And an Igor voids its row and then runs its item    *)
(* anyway. ProbeClaim.tla leaves out the first: there no write            *)
(* is accepted after its Igor gave it up. This model is                   *)
(* written for any number of bids and judging attempts;                   *)
(* ProbeClaimJudge.cfg checks three bids and two attempts.                *)
(*                                                                        *)
(* It abstracts the race. The bids are the set Probes, all begun at the   *)
(* start: the rule that no Igor bids once a run row of the cooldown has   *)
(* met the condition or counted as clearing is what bounds them. Each     *)
(* bid's probe row either lands within the append deadline, anywhere in   *)
(* storage order, and its Igor takes a probe item, which is the worst     *)
(* case the midnight gap allows; or the bid is given up and takes none.   *)
(* With TakeRule TRUE, as specified, a bid takes an item only while the   *)
(* log shows no probe run row that met the condition or counted as        *)
(* clearing, as its reread checks. That a given-up bid takes no item is   *)
(* assumed here; ProbeClaim.tla checks it, as the scenario "A failed      *)
(* append takes no item" of the change's requirement "A probe-row append  *)
(* that failed takes no item". A given-up row may still land late,        *)
(* anywhere and at any time, and its Igor then voids it.                  *)
(*                                                                        *)
(* A probe item ends with one row naming its probe row. That row is       *)
(* either a void row, or a run row with one of three outcomes: the run    *)
(* met the condition (it recurred in the run), counted as clearing, or    *)
(* observed nothing. Rows land in any interleaving.                       *)
(*                                                                        *)
(* A probe row has one end, the first row in storage order that ends it:  *)
(* its run row or a void row naming it. A lapse is such a void row, one   *)
(* that another Igor appends on reading the probe row as stale ("A stale  *)
(* probe row lapses by a void row, not by its age"). Lapse appends a      *)
(* "lapse" row at most MaxLapses times while a taken item still runs,     *)
(* standing for that void row. In VoidRun, at most MaxVoidRuns times, a   *)
(* taken item's Igor voids its row, and in RunAfterVoid the item's run    *)
(* lands a run row anyway, later in storage order. With FirstEndOnly      *)
(* TRUE, as specified ("A run row settles only as its probe row's end"),  *)
(* a run row is weighed only where it is its probe row's end, so the run  *)
(* after a lapse or a void settles nothing; with FirstEndOnly FALSE every *)
(* run row naming a probe row is weighed.                                 *)
(*                                                                        *)
(* The model has no clock and no stamps, so it does not check when a      *)
(* reader finds a probe row stale; ProbeClaimStamp.tla does. A run row    *)
(* lands at the end of the log, unless RunsLate is TRUE, as described     *)
(* below.                                                                 *)
(*                                                                        *)
(* Residue(u), for each run u in ResidueRuns, lands one row that names no *)
(* probe row at any time, even after the judgement, meeting the condition *)
(* or observing it clear. It stands for either kind of row that a run     *)
(* under way, no probe item of this condition, can leave: a row the run   *)
(* wrote before its Igor read that the condition had stopped the scope,   *)
(* which "In a stopped scope, only probe runs settle its condition" has   *)
(* count as nothing; or the run row it writes once the stop ends it,      *)
(* which counts as nothing by "A run row marked as ended by a stop counts *)
(* as nothing". With ResidueCounts FALSE, as both specify, such a    *)
(* row enters no verdict, settles nothing and starts no cooldown, so it   *)
(* can never be what makes a property here fail. With ResidueCounts TRUE  *)
(* a meeting one enters the verdict, counts as settling and can start the *)
(* next cooldown, as a recurrence would, and TLC finds a clearing         *)
(* judgement contradicted by such a row landing after it, in              *)
(* negative/NoResidueCountsJudge.cfg, which is evidence for both.         *)
(*                                                                        *)
(* StopEnd(p), at most MaxStopped times, ends a probe item's run by a     *)
(* stop. There are three such stops: a person's stop of the item, a stop  *)
(* by a condition the item does not probe, and a stop by this condition   *)
(* after a void row or a lapse row has ended the item's probe row. The    *)
(* model takes one step for all three, since each leaves the same run     *)
(* row, marked as ended by a stop. The run row it appends names           *)
(* the probe row, so it is that row's end where no void row or lapse row  *)
(* came first, and carries what the run observed before it ended. A lapse *)
(* row, another Igor's void row appended from a read made before the run  *)
(* row landed, may still land after it. With StoppedCounts FALSE, as "A   *)
(* run row marked as ended by a stop counts as nothing" specifies, the    *)
(* run row counts as a run that observed nothing; with StoppedCounts TRUE *)
(* it counts as what the run observed, and TLC finds it settling, in      *)
(* negative/NoStoppedCountsNothingJudge.cfg. The handoff and the release  *)
(* of the claim that follow are no rows, so the model has no step for     *)
(* them.                                                                  *)
(*                                                                        *)
(* LaterRow(p), at most MaxLater times, lets a probe item's run write one *)
(* more row after its own run row, as a run of several steps does. That   *)
(* row names the probe row too, so it is a run row that is not its probe  *)
(* row's end and settles nothing. OneOccurrencePerRun checks that one     *)
(* probe run starts at most one cooldown. It would hold even if the later *)
(* row named no probe row, since such a row would be a residue row and    *)
(* count as nothing; naming the probe row lets a reader tell which run a  *)
(* later row belongs to.                                                  *)
(*                                                                        *)
(* With RunsLate TRUE a probe item's run row may land anywhere in storage *)
(* order, as one filed late at midnight does, so it can land ahead of the *)
(* lapse row or void row that ended its probe row and become that row's   *)
(* end, even after the judgement. A judgement row's verdict stands all    *)
(* the same, which NeverReopened checks in ProbeClaimJudgeLateRun.cfg for *)
(* one judging attempt. With two attempts the judgement rows can disagree *)
(* and the later one be filed ahead, a cost the decision record accepts,  *)
(* which negative/NoOnTimeRunJudge.cfg shows.                             *)
(*                                                                        *)
(* The model has no clock. The variable waited says that a probe settle   *)
(* interval has passed since the first run row that met the condition or  *)
(* counted as clearing landed. The spec requires an Igor to wait that     *)
(* long, but does not ensure that no bid is in flight when the wait ends. *)
(* The model assumes that none is. Wait TRUE stands for the wait the spec *)
(* requires, and by that assumption waited then becomes true only once no *)
(* bid is in flight. With Wait FALSE it can become true while a bid is in *)
(* flight.                                                                *)
(*                                                                        *)
(* Once waited holds, an Igor may read the log to judge. With FreshRead   *)
(* TRUE, as specified, the read shows every row landed before it; with    *)
(* FreshRead FALSE it may miss any of them. Where the read shows every    *)
(* probe row in it ended, a run row that met the condition or counted as  *)
(* clearing, and no judgement row, the Igor judges: it takes the verdict  *)
(* from the read and appends a judgement row naming the verdict and every *)
(* probe row the read showed. Each attempt in Judges is one Igor's        *)
(* judgement, or a retry at a later cycle, so at most that many attempts  *)
(* start; an attempt's append may land at once, land late, anywhere in    *)
(* storage order, or never land. The first judgement row in storage order *)
(* is the judgement. With JudgeRow FALSE, no judgement row is written,    *)
(* and every reader judges from the log each time it reads.               *)
(*                                                                        *)
(* Every correctness property reads only the log and waited, never an     *)
(* Igor's own state (pc, jpc or jrow); only TypeOK reads pc and jpc. So   *)
(* each property says what any Igor reading the log would find. With      *)
(* JudgeTogether TRUE, as specified, the condition clears only through a  *)
(* judgement whose verdict is that it clears: at least one run counted as *)
(* clearing and none met the condition. With JudgeTogether FALSE, the     *)
(* last run row in storage order that met the condition or counted as     *)
(* clearing decides, which is the rule Igor's `conditionOf` function on   *)
(* main applies.                                                          *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Probes,          \* the bids for one cooldown's probe, as model values
    Judges,          \* the attempts to judge the cooldown, as model values
    JudgeTogether,   \* clear only by the judgement of all probe items
    Wait,            \* the probe settle interval outlasts every bid in flight
    TakeRule,        \* a reread showing a run row that met the condition or
                     \* counted as clearing takes no item
    JudgeRow,        \* a judgement is a row appended to the log
    FreshRead,       \* the judging read shows every row landed before it
    FirstEndOnly,    \* a run row settles only where it is its probe row's end
    MaxLapses,       \* the most rows that lapse while their item still runs
    MaxVoidRuns,     \* the most items that void their row and then run
    ResidueRuns,     \* runs under way on items that aren't this condition's
                     \* probe items. Each lands one row: a row it wrote before
                     \* its Igor read this condition's stop, or its run row
                     \* once that stop ended it
    MaxLater,        \* the most probe runs that write a row after their run row
    ResidueCounts,   \* a meeting residue row enters the verdict, counts as
                     \* settling and can start a cooldown
    CheckProbes,     \* the checks of a seat's token that the change in pull
                     \* request #143 adds; such a check takes no item, so it
                     \* is no probe item. Each lands one check row
    CheckInVerdict,  \* a check row counts in the verdict with the weight of a
                     \* probe run row: while no judgement row has landed, and
                     \* after that where the first judgement row in storage
                     \* order lists the check row
    MaxStopped,      \* the most probe items whose run a stop ends
    StoppedCounts,   \* where a stop ended a run, its run row counts as what the
                     \* run observed before it ended
    RunsLate         \* a run row may land ahead of rows already in the log

Outs == {"met", "clear", "nothing", "void"}
\* The outcomes of the run row of a run a stop ended: what the run observed
\* before it ended, the condition met or the scope without it.
StopOuts == {"stopmet", "stopclear"}
\* What a run row's outcome counts as. With StoppedCounts FALSE, as specified
\* ("A run row marked as ended by a stop counts as nothing"), where a stop
\* ended a run, its run row counts as that of a run that observed nothing; with
\* StoppedCounts TRUE it counts as what the run observed.
Eff(r) == IF r.out \notin StopOuts THEN r.out
          ELSE IF ~StoppedCounts THEN "nothing"
          ELSE IF r.out = "stopmet" THEN "met" ELSE "clear"

VARIABLES
    log,      \* rows after the condition's last occurrence, in storage order
    pc,       \* each bid: "bidding" (in flight), "taken" (row landed, item
              \* taken), "ended" (item's row ended), "gaveup" (no item, row
              \* not landed), "stray" (given-up row landed), "voided" (given-up
              \* row voided, no item) or "voidrunning" (row voided while its
              \* item still runs)
    waited,   \* a probe settle interval has passed since the first settling run row
    jpc,      \* each attempt: "idle", "appending", "landed" or "lost"
    jrow,     \* each attempt's judgement row, once it has read the log
    lapsed,   \* bids whose row lapsed while their item still ran
    voidran,  \* bids that voided their row and then ran on
    extra     \* the residue runs and check probes that have landed their row,
              \* and the probe items whose run has written a row after its run row

vars == <<log, pc, waited, jpc, jrow, lapsed, voidran, extra>>

\* A log row: its kind t, an id, its outcome and the probe ids it counts. The
\* id is not the row's own identifier; it means, by kind: for a "probe" row,
\* its bid; for a "run", "void" or "lapse" row, the probe row it names, which
\* also identifies that probe row's item and its run; for a "residue" row, the
\* run u that wrote
\* it; for a "judge" row, "none".
Row(t, id, out, ids) == [t |-> t, id |-> id, out |-> out, ids |-> ids]
NoRow == Row("none", "none", "none", {})

\* Puts row r at position k of the log, k = Len(log)+1 being the end.
Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))

(* ---- Reading the log -------------------------------------------------- *)

Idx(lg, t) == {k \in 1..Len(lg) : lg[k].t = t}
Ids(lg) == {lg[k].id : k \in Idx(lg, "probe")}
\* The rows that can end a probe row: its run row, a void row naming it, and
\* a "lapse" row, which stands for the void row another Igor appends on
\* reading the probe row as stale.
Ends(lg, p) == {k \in 1..Len(lg) : lg[k].t \in {"run", "void", "lapse"} /\ lg[k].id = p}
Ended(lg, p) == Ends(lg, p) # {}
Open(lg) == {p \in Ids(lg) : ~Ended(lg, p)}
Min(S) == CHOOSE m \in S : \A n \in S : m <= n
Max(S) == CHOOSE m \in S : \A n \in S : n <= m
\* A probe row's end: the first row in storage order that ends it.
FirstEnd(lg, p) == Min(Ends(lg, p))
\* The probe run rows weighed in this cooldown. With FirstEndOnly TRUE, as
\* specified, a run row is weighed only where it is its probe row's end; with
\* FirstEndOnly FALSE every run row naming a probe row is weighed.
Weighed(lg) == {k \in Idx(lg, "run") : FirstEndOnly => k = FirstEnd(lg, lg[k].id)}
\* Residue rows: with ResidueCounts FALSE, as specified, every one counts as
\* nothing; with ResidueCounts TRUE a meeting one counts as a probe run row
\* that met the condition would.
ResidueMet(lg) == {k \in Idx(lg, "residue") : lg[k].out = "met"}
\* A judgement row has landed.
JudgedYet(lg) == JudgeRow /\ Idx(lg, "judge") # {}
\* The check rows that count in the verdict. The change in pull request #143
\* adds a check of a seat's token; the check takes no item. Its row is a
\* "check" row here: "met" where the token was refused, "clear" where the
\* check succeeded. With CheckInVerdict FALSE, as the requirement
\* "In a stopped scope, only probe runs settle its condition" specifies, no
\* check row counts, so a refused one counts as nothing. In the spec a
\* successful one clears the condition at once, a clear without a probe; this
\* model leaves that clear out, so here a successful row counts as nothing
\* too. ProbeClaimMember.tla models a clear without a probe, but not the row that
\* makes it.
\* With CheckInVerdict TRUE a check row counts with the weight of a probe run
\* row while no judgement row has landed, and after that where the first
\* judgement row lists it. TLC then finds two judgement rows disagreeing, in
\* negative/NoCheckOutsideJudge.cfg.
Checks(lg) == IF ~CheckInVerdict THEN {}
              ELSE {k \in Idx(lg, "check") :
                      ~JudgedYet(lg) \/ lg[k].id \in lg[Min(Idx(lg, "judge"))].ids}
InVerdict(lg) == (IF ResidueCounts THEN ResidueMet(lg) ELSE {})
                 \cup {k \in Checks(lg) : lg[k].out = "met"}
\* InVerdict holds meeting rows only, since a residue row counts only where it
\* meets the condition; a counted check row settles either way, so its clearing
\* rows are added here.
Settling(lg) == {k \in Weighed(lg) : Eff(lg[k]) \in {"met", "clear"}} \cup InVerdict(lg)
                \cup {k \in Checks(lg) : lg[k].out = "clear"}
Met(lg) == (\E k \in Weighed(lg) : Eff(lg[k]) = "met") \/ InVerdict(lg) # {}
Clear(lg) == (\E k \in Weighed(lg) : Eff(lg[k]) = "clear")
             \/ \E k \in Checks(lg) : lg[k].out = "clear"
Verdict(lg) == IF Met(lg) THEN "stop" ELSE IF Clear(lg) THEN "clear" ELSE "none"
\* Whether a read of the log shows the cooldown ready to judge.
Ready(lg) == Open(lg) = {} /\ Settling(lg) # {}

\* The rows of lg at the positions in S, in storage order: what a read that
\* misses the other rows shows.
Pick(lg, S) ==
    LET f[i \in 0..Len(lg)] ==
          IF i = 0 THEN <<>> ELSE IF i \in S THEN Append(f[i-1], lg[i]) ELSE f[i-1]
    IN f[Len(lg)]

\* The judgement as a reader of the log finds it. With JudgeRow it is the
\* first judgement row in storage order; without, the reader judges afresh.
Judged(lg) == IF JudgeRow THEN Idx(lg, "judge") # {} ELSE waited /\ Ready(lg)
JRow(lg) == lg[Min(Idx(lg, "judge"))]
JVerdict(lg) == IF JudgeRow THEN JRow(lg).out ELSE Verdict(lg)
\* The probe rows the judgement counts.
Counted(lg) == IF JudgeRow /\ Idx(lg, "judge") # {} THEN JRow(lg).ids ELSE Ids(lg)

Cleared(lg) ==
    IF JudgeTogether
      THEN Judged(lg) /\ JVerdict(lg) = "clear"
      ELSE /\ Settling(lg) # {}
           /\ Eff(lg[Max(Settling(lg))]) = "clear"

(* ---- Steps ------------------------------------------------------------ *)

Init ==
    /\ log = <<>>
    /\ pc = [p \in Probes |-> "bidding"]
    /\ waited = FALSE
    /\ jpc = [j \in Judges |-> "idle"]
    /\ jrow = [j \in Judges |-> NoRow]
    /\ lapsed = {}
    /\ voidran = {}
    /\ extra = {}

\* The bid's probe row lands within the append deadline, at the end or late,
\* ahead of rows already landed, and its Igor takes a probe item.
Take(p) ==
    /\ pc[p] = "bidding"
    /\ TakeRule => Settling(log) = {}
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "taken"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, extra>>

\* The append passes its deadline: the Igor gives it up and takes no item.
GiveUp(p) ==
    /\ pc[p] = "bidding"
    /\ pc' = [pc EXCEPT ![p] = "gaveup"]
    /\ UNCHANGED <<log, waited, jpc, jrow, lapsed, voidran, extra>>

\* A given-up row lands late, anywhere in storage order, at any time.
LandLate(p) ==
    /\ pc[p] = "gaveup"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "stray"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, extra>>

\* The Igor of a given-up row voids it once it has landed.
VoidStray(p) ==
    /\ pc[p] = "stray"
    /\ log' = Append(log, Row("void", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "voided"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, extra>>

\* Where a run row may land: at the end of the log, or at any position if
\* RunsLate is TRUE.
RunAt == IF RunsLate THEN 1..Len(log)+1 ELSE {Len(log)+1}

\* A probe item ends with its run row, or a void row where it ended with no
\* run row.
End(p) ==
    /\ pc[p] = "taken"
    /\ \E out \in Outs :
         IF out = "void" THEN log' = Append(log, Row("void", p, "none", {}))
         ELSE \E k \in RunAt : log' = Insert(log, k, Row("run", p, out, {}))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, extra>>

\* A taken item's keepalives fail for the lapse bound, and another Igor voids
\* its row as stale: the row lapses and the item goes on. Such a void row,
\* appended from a read made earlier, may also land after the run row of a run
\* a stop ended.
Lapse(p) ==
    /\ \/ pc[p] = "taken"
       \/ pc[p] = "ended" /\ \E k \in Idx(log, "run") : log[k].id = p /\ log[k].out \in StopOuts
    /\ p \notin lapsed
    /\ Cardinality(lapsed) < MaxLapses
    /\ lapsed' = lapsed \cup {p}
    /\ log' = Append(log, Row("lapse", p, "none", {}))
    /\ UNCHANGED <<pc, waited, jpc, jrow, voidran, extra>>

\* A taken item's Igor voids its row, as when a stop arrives before its worker
\* runs, and the worker runs anyway.
VoidRun(p) ==
    /\ pc[p] = "taken"
    /\ Cardinality(voidran) < MaxVoidRuns
    /\ log' = Append(log, Row("void", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "voidrunning"]
    /\ voidran' = voidran \cup {p}
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, extra>>

\* That run's row lands, later in storage order than its void row unless RunsLate.
RunAfterVoid(p) ==
    /\ pc[p] = "voidrunning"
    /\ \E out \in Outs \ {"void"}, k \in RunAt : log' = Insert(log, k, Row("run", p, out, {}))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, extra>>

\* A stop ends a probe item's run. It is a person's stop of the item, a stop
\* by a condition the item does not probe, or a stop by this condition after a void row or a
\* lapse row has ended the item's probe row.
\* The run's Igor appends its run row, which names the probe row and carries
\* what the run observed before it ended.
StopEnd(p) ==
    /\ pc[p] \in {"taken", "voidrunning"}
    /\ Cardinality({k \in Idx(log, "run") : log[k].out \in StopOuts}) < MaxStopped
    /\ \E out \in StopOuts : log' = Append(log, Row("run", p, out, {}))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, extra>>
\* A run under way on an item that isn't this condition's probe item lands a
\* row at the end of the log. The row shows that the condition recurred in the
\* run or that it didn't, and can land at any time, even after the
\* judgement: a row it wrote before its Igor read the stop, or its run row
\* once the stop ended it.
Residue(u) ==
    /\ u \notin extra
    /\ \E out \in {"met", "clear"} : log' = Append(log, Row("residue", u, out, {}))
    /\ extra' = extra \cup {u}
    /\ UNCHANGED <<pc, waited, jpc, jrow, lapsed, voidran>>

\* The row of one of #143's token checks lands at the end of the log at any
\* step, before or after a judgement row: "met" where the token was refused,
\* "clear" where the check succeeded.
CheckProbe(c) ==
    /\ c \notin extra
    /\ \E out \in {"met", "clear"} : log' = Append(log, Row("check", c, out, {}))
    /\ extra' = extra \cup {c}
    /\ UNCHANGED <<pc, waited, jpc, jrow, lapsed, voidran>>

\* A probe item's run writes one more row after its run row, as a run of
\* several steps does. That row names the probe row too, so it is a run row
\* that is not the probe row's end.
LaterRow(p) ==
    /\ pc[p] = "ended"
    /\ \E k \in Idx(log, "run") : log[k].id = p
    /\ p \notin extra
    /\ Cardinality(extra \cap Probes) < MaxLater
    /\ \E out \in {"met", "clear", "nothing"} :
         log' = Append(log, Row("run", p, out, {}))
    /\ extra' = extra \cup {p}
    /\ UNCHANGED <<pc, waited, jpc, jrow, lapsed, voidran>>

\* A probe settle interval passes after the first settling run row landed.
Elapse ==
    /\ ~waited
    /\ Settling(log) # {}
    /\ Wait => \A p \in Probes : pc[p] # "bidding"
    /\ waited' = TRUE
    /\ UNCHANGED <<log, pc, jpc, jrow, lapsed, voidran, extra>>

\* An Igor, or a later cycle, reads the log, finds no judgement row, and
\* begins appending one. It reads only once a probe settle interval has
\* passed (waited). With FreshRead, as specified, its read shows every row
\* landed before it; with FreshRead FALSE it may miss any of them. The model
\* has one condition and one cooldown, so its judgement row leaves out the
\* condition key and the occurrence row that the spec's judgement row names.
\* With CheckInVerdict TRUE only, the judgement row also lists the check rows
\* the read showed, which the spec's judgement row does not, so that Checks,
\* defined above, can tell which check rows the judgement counts.
StartJudge(j) ==
    /\ JudgeRow
    /\ jpc[j] = "idle"
    /\ waited
    /\ \E S \in IF FreshRead THEN {1..Len(log)} ELSE SUBSET (1..Len(log)) :
         LET view == Pick(log, S) IN
         /\ Ready(view)
         /\ Idx(view, "judge") = {}
         /\ jpc' = [jpc EXCEPT ![j] = "appending"]
         /\ jrow' = [jrow EXCEPT ![j] = Row("judge", "none", Verdict(view),
                                            Ids(view) \cup IF CheckInVerdict
                                                            THEN {view[k].id : k \in Idx(view, "check")}
                                                            ELSE {})]
    /\ UNCHANGED <<log, pc, waited, lapsed, voidran, extra>>

\* The judgement row lands, at once or late, anywhere in storage order.
LandJudge(j) ==
    /\ jpc[j] = "appending"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, jrow[j])
    /\ jpc' = [jpc EXCEPT ![j] = "landed"]
    /\ UNCHANGED <<pc, waited, jrow, lapsed, voidran, extra>>

\* The append fails and the row never lands.
LoseJudge(j) ==
    /\ jpc[j] = "appending"
    /\ jpc' = [jpc EXCEPT ![j] = "lost"]
    /\ UNCHANGED <<log, pc, waited, jrow, lapsed, voidran, extra>>

Done ==
    /\ \A p \in Probes : pc[p] \in {"ended", "gaveup", "voided"}
    /\ \A j \in Judges : jpc[j] # "appending"
    /\ UNCHANGED vars

Next ==
    \/ Elapse
    \/ Done
    \/ \E u \in ResidueRuns : Residue(u)
    \/ \E c \in CheckProbes : CheckProbe(c)
    \/ \E p \in Probes : LaterRow(p)
    \/ \E p \in Probes : Take(p) \/ GiveUp(p) \/ LandLate(p) \/ VoidStray(p) \/ End(p) \/ Lapse(p)
          \/ VoidRun(p) \/ RunAfterVoid(p) \/ StopEnd(p)
    \/ \E j \in Judges : StartJudge(j) \/ LandJudge(j) \/ LoseJudge(j)

Spec == Init /\ [][Next]_vars

(* ---- Properties ------------------------------------------------------- *)

TypeOK ==
    /\ pc \in [Probes -> {"bidding", "taken", "ended", "gaveup", "stray", "voided",
                         "voidrunning"}]
    /\ waited \in BOOLEAN
    /\ jpc \in [Judges -> {"idle", "appending", "landed", "lost"}]

\* Requirements "A condition's probe items are judged together", with its
\* scenario "A clearing run does not clear while another probe row is open",
\* and "A cooldown's verdict is clear, stop again or probe again", with its
\* scenarios "A meeting probe run outweighs a clearing one" and "A meeting run
\* that lands first still outweighs a clearing one": the condition is never cleared while
\* a probe row the judgement counts has not ended, nor once a weighed probe run
\* row met the condition.
\*
\* The second clause checks requirement "A condition's probe items are judged
\* together" again, in its scenario "A probe item still running is judged with
\* the others". The variable waited stands for that scenario's probe settle
\* interval, which is assumed rather than checked. The clause also checks
\* requirement "A judging read is made after the probe settle interval and is
\* fresh", with its scenario "A judging read shows a probe row landed before
\* it". It says: once judged, no run row in the log names a probe row the
\* judgement does not count, so no probe item taken after the judging read has
\* a run, and the log still gives the judgement's verdict. Requirement "A run
\* row settles only as its probe row's end" is why a run row after a lapse row or
\* a void row, either naming its probe row, cannot change the verdict the log
\* gives;
\* NoFirstEndJudge.cfg shows that weighing such a run row does change it.
\* Counted holds check row ids only with CheckInVerdict TRUE; intersecting it
\* with Probes keeps the first clause about probe rows alone.
JudgedTogether ==
    /\ Cleared(log) => ({p \in Counted(log) \cap Probes : ~Ended(log, p)} = {} /\ ~Met(log))
    /\ Judged(log) =>
         /\ \A k \in Idx(log, "run") : log[k].id \in Counted(log)
         /\ Verdict(log) = JVerdict(log)

\* Requirement "A cooldown's judgement is a row in the execution log", with its
\* scenario "Two judgement rows for one cooldown agree": every judgement row
\* in the log gives the same verdict.
JudgementsAgree ==
    \A k, n \in Idx(log, "judge") : log[k].out = log[n].out

\* Requirements "A cooldown's judgement is a row in the execution log" and "A
\* probe row that the judgement row leaves out has ended", with the scenarios
\* "A probe row given up before judging leaves the judgement" and "A probe row that lands
\* after the judgement row is given up": a reader that finds
\* the cooldown judged finds it judged, with the same verdict, at every later
\* step, whatever rows land after. With JudgeRow TRUE, the judged part holds
\* trivially, since a judgement row once in the log stays there; only the
\* verdict could change, if a late judgement row lands first in storage order,
\* and JudgementsAgree checks that too. What this property rules out shows in
\* NoJudgeRowJudge.cfg, where no judgement row is written. The model has no
\* notion of scope: that an unlisted probe row holds no scope is assumed, by
\* counting only the probe rows the judgement row lists. The scenario "A
\* judgement row that fails to land is written again" is liveness, which this
\* model does not check: the model allows every attempt to be lost.
NeverReopened ==
    [][Judged(log) => (Judged(log') /\ JVerdict(log') = JVerdict(log))]_vars

\* The rows that start a cooldown, as a reader finds them walking the log in
\* storage order. A counted meeting row belongs to a cooldown: a weighed probe
\* run row, or with CheckInVerdict TRUE a counted check row, which counts only
\* before the judgement or where it lists it, to the cooldown this model
\* judges (0), and,
\* with ResidueCounts TRUE only, a residue row to the cooldown whose occurrence
\* row is the latest before it (the judged cooldown, 0, having its occurrence
\* row before the log starts), numbered by how many occurrence rows precede
\* it. A counted meeting row starts the next cooldown where no earlier counted
\* meeting row belongs to the same cooldown. Each entry of the walk is
\* <<position, cooldown, starts>>, where starts is TRUE where the row starts a
\* cooldown.
\*
\* Residue and LaterRow only append at the end, so no row is filed late ahead
\* of rows already landed. A late filing would move rows between cooldowns,
\* but a probe run's rows other than the run row that ends its probe row name
\* that probe row and are not weighed, so they are never counted, and the run's one counted row can
\* start at most one cooldown wherever it is filed.
Walk(lg) ==
    LET Counts(i) == i \in InVerdict(lg) \/ (i \in Weighed(lg) /\ Eff(lg[i]) = "met")
        f[i \in 0..Len(lg)] ==
          IF i = 0 THEN {}
          ELSE IF ~Counts(i) THEN f[i-1]
          ELSE LET c == IF lg[i].t \in {"run", "check"} THEN 0
                        ELSE Cardinality({x \in f[i-1] : x[3]})
               IN f[i-1] \cup {<<i, c, ~\E x \in f[i-1] : x[2] = c>>}
    IN f[Len(lg)]
OccurrenceRows(lg) == {x[1] : x \in {y \in Walk(lg) : y[3]}}

\* Requirement "Every row of a probe item's run names its probe rows", with its
\* scenario "A probe run's later meeting row starts no cooldown": one probe
\* item's run starts at most one cooldown, however many rows it writes. It
\* holds by construction, since a later row is never weighed; no negative
\* configuration fails it.
OneOccurrencePerRun ==
    \A p \in Probes : Cardinality({k \in OccurrenceRows(log) : log[k].id = p}) <= 1
\* Requirement "A run row marked as ended by a stop counts as nothing", with
\* its scenarios "Another condition's probe item ended by a stop settles
\* nothing", where the stop is by a condition the item does not probe, and
\* "A probe item a person stops settles nothing". A stop by the item's own
\* condition, after a void row or a lapse row, has no scenario but is checked
\* too. The run row of a probe item's run that a stop ended, landing
\* before or after a void row or a lapse row naming its probe row and in any
\* order against other runs' rows, never settles, so it keeps no later bid
\* from taking an item and readies no judgement; it starts no cooldown; and
\* the condition clears only where a weighed run row of a run that ran to its
\* end counted as clearing. negative/NoStoppedCountsNothingJudge.cfg shows the
\* first of the three fail where such a row counts as what its run observed;
\* the other two follow from the first, since only a settling row can start a
\* cooldown or clear.
StoppedRows(lg) == {k \in Idx(lg, "run") : lg[k].out \in StopOuts}
StoppedSettlesNothing ==
    /\ StoppedRows(log) \cap Settling(log) = {}
    /\ StoppedRows(log) \cap OccurrenceRows(log) = {}
    /\ Cleared(log) => \E k \in Weighed(log) : log[k].out = "clear"
==============================================================================
