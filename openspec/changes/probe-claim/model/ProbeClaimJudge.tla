---------------------------- MODULE ProbeClaimJudge ----------------------------
(**************************************************************************)
(* How a condition's probe items settle it when more than one is taken in *)
(* one cooldown. The OpenSpec change `probe-claim` allows that, and four  *)
(* of its requirements specify how they are judged: "A condition's probe  *)
(* items are judged together", "A cooldown's probe items are judged once  *)
(* no probe row can still land", "A judging read is made after the probe  *)
(* settle interval and is fresh" and "A cooldown's judgement is a row in  *)
(* the execution log".                                                    *)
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
(* log shows no run row that met the condition or counted as clearing, as *)
(* its reread checks. That a given-up bid takes no item is the scenario   *)
(* "A failed append takes no item" of the change's requirement "An Igor   *)
(* that bid for a probe and takes no item voids its row", which           *)
(* ProbeClaim.tla checks; here it is assumed. A given-up row may still    *)
(* land late, anywhere and at any time, and its Igor then voids it.       *)
(*                                                                        *)
(* A probe item ends with one row naming its probe row. That row is       *)
(* either a void row, or a run row with one of three outcomes: the run    *)
(* met the condition (it recurred in the run), counted as clearing, or    *)
(* observed nothing. Rows land in any interleaving.                       *)
(*                                                                        *)
(* A probe row has one end, the first row in storage order that ends it:  *)
(* its run row, a void row naming it, or a gap of 14 minutes or more      *)
(* between the stamps of the probe row, its keepalives and its run or     *)
(* void row, which every reader finds in the log alike. Lapse appends a   *)
(* "gap" row at most MaxLapses times while a taken item still runs,       *)
(* standing for that gap where readers find it, ahead of the stamp after  *)
(* it. VoidRun and RunAfterVoid, at most MaxVoidRuns times, let a taken   *)
(* item void its row and then land a run row anyway, later in storage     *)
(* order. With FirstEndOnly TRUE, as specified ("A run row settles only   *)
(* as its probe row's end"), a run row is weighed only where it is its    *)
(* probe row's end, so the run after a gap or a void settles nothing;     *)
(* with FirstEndOnly FALSE every run row naming a probe row is weighed.   *)
(*                                                                        *)
(* The model has no step of its own for a run or void row its Igor marks  *)
(* as written while its clock was more than 2.5 minutes off: such a row   *)
(* ends its probe row and settles nothing. Where readers read the probe   *)
(* row as lapsed before that row lands, Lapse followed by End stands for  *)
(* it; otherwise End with the outcome "nothing" does. A reader reads a    *)
(* row as lapsed once its clock reads 20 minutes past the newest stamp,   *)
(* at least 15 minutes by the writer's clock, since the two clocks are    *)
(* within the 5 minutes of skew the clock check allows. The next stamp,   *)
(* from a clock within 2.5 minutes of GitHub's, is then at least 14       *)
(* minutes after that newest one: 15 minutes less the 30-second append    *)
(* deadline, rounded down, a gap Lapse stands for. A row from a clock     *)
(* further off is marked. So Lapse and End between them cover every row a *)
(* reader reads as lapsed.                                                *)
(*                                                                        *)
(* UnderWay, at most MaxUnderWay times, lands a row of a run that names   *)
(* no probe row ("Only a probe run clears, and a meeting row naming no    *)
(* probe row is a recurrence"). A clearing one may land at any time and   *)
(* settles nothing. A meeting one is a recurrence, and lands only before  *)
(* any judging attempt starts. The spec counts a meeting row landing      *)
(* later in the cooldown whose occurrence row is the latest before it,    *)
(* which may be a cooldown already judged; how that squares with the      *)
(* judgement is open, so the model leaves the case out.                   *)
(*                                                                        *)
(* The model has no clock. The variable waited says that a probe settle   *)
(* interval has passed since the first run row that met the condition or  *)
(* counted as clearing landed. The spec requires that interval to outlast *)
(* every bid still in flight; the model assumes this, without checking    *)
(* it: with Wait TRUE, as specified, waited becomes true only once no bid *)
(* is in flight. With Wait FALSE it can become true while a bid is in     *)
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
    MaxUnderWay      \* the most rows of runs that name no probe row

Outs == {"met", "clear", "nothing", "void"}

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
    underway  \* how many rows of runs naming no probe row have landed

vars == <<log, pc, waited, jpc, jrow, lapsed, voidran, underway>>

Row(t, id, out, ids) == [t |-> t, id |-> id, out |-> out, ids |-> ids]
NoRow == Row("none", "none", "none", {})

\* Puts row r at position k of the log, k = Len(log)+1 being the end.
Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))

(* ---- Reading the log -------------------------------------------------- *)

Idx(lg, t) == {k \in 1..Len(lg) : lg[k].t = t}
Ids(lg) == {lg[k].id : k \in Idx(lg, "probe")}
\* The rows that can end a probe row: its run row, a void row naming it, and
\* a "gap" row, which stands for a gap of 14 minutes or more between the
\* stamps of the probe row, its keepalives and its run or void row, placed
\* where every reader finds it, before the stamp after the gap.
Ends(lg, p) == {k \in 1..Len(lg) : lg[k].t \in {"run", "void", "gap"} /\ lg[k].id = p}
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
\* Rows of runs that name no probe row: any meeting one is a recurrence, and a
\* clearing one settles nothing, since only a probe run clears.
UnderMet(lg) == {k \in Idx(lg, "under") : lg[k].out = "met"}
Settling(lg) == {k \in Weighed(lg) : lg[k].out \in {"met", "clear"}} \cup UnderMet(lg)
Met(lg) == (\E k \in Weighed(lg) : lg[k].out = "met") \/ UnderMet(lg) # {}
Clear(lg) == \E k \in Weighed(lg) : lg[k].out = "clear"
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
           /\ lg[Max(Settling(lg))].out = "clear"

(* ---- Steps ------------------------------------------------------------ *)

Init ==
    /\ log = <<>>
    /\ pc = [p \in Probes |-> "bidding"]
    /\ waited = FALSE
    /\ jpc = [j \in Judges |-> "idle"]
    /\ jrow = [j \in Judges |-> NoRow]
    /\ lapsed = {}
    /\ voidran = {}
    /\ underway = 0

\* The bid's probe row lands within the append deadline, at the end or late,
\* ahead of rows already landed, and its Igor takes a probe item.
Take(p) ==
    /\ pc[p] = "bidding"
    /\ TakeRule => Settling(log) = {}
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "taken"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, underway>>

\* The append passes its deadline: the Igor gives it up and takes no item.
GiveUp(p) ==
    /\ pc[p] = "bidding"
    /\ pc' = [pc EXCEPT ![p] = "gaveup"]
    /\ UNCHANGED <<log, waited, jpc, jrow, lapsed, voidran, underway>>

\* A given-up row lands late, anywhere in storage order, at any time.
LandLate(p) ==
    /\ pc[p] = "gaveup"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "stray"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, underway>>

\* The Igor of a given-up row voids it once it has landed.
VoidStray(p) ==
    /\ pc[p] = "stray"
    /\ log' = Append(log, Row("void", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "voided"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, underway>>

\* A probe item ends with its run row, or a void row where it ended with no
\* run row.
End(p) ==
    /\ pc[p] = "taken"
    /\ \E out \in Outs :
         log' = Append(log, IF out = "void" THEN Row("void", p, "none", {})
                                            ELSE Row("run", p, out, {}))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, underway>>

\* A taken item's keepalives fail for the lapse bound: its row lapses and the
\* item goes on.
Lapse(p) ==
    /\ pc[p] = "taken" /\ p \notin lapsed
    /\ Cardinality(lapsed) < MaxLapses
    /\ lapsed' = lapsed \cup {p}
    /\ log' = Append(log, Row("gap", p, "none", {}))
    /\ UNCHANGED <<pc, waited, jpc, jrow, voidran, underway>>

\* A taken item's Igor voids its row, as when a stop arrives before its worker
\* runs, and the worker runs anyway.
VoidRun(p) ==
    /\ pc[p] = "taken"
    /\ Cardinality(voidran) < MaxVoidRuns
    /\ log' = Append(log, Row("void", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "voidrunning"]
    /\ voidran' = voidran \cup {p}
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, underway>>

\* That run's row lands, later in storage order than its void row.
RunAfterVoid(p) ==
    /\ pc[p] = "voidrunning"
    /\ \E out \in Outs \ {"void"} : log' = Append(log, Row("run", p, out, {}))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed, voidran, underway>>

\* A run that names no probe row, begun before the stop or since, lands a row
\* at the end of the log. A clearing one may land at any time, even after the
\* judgement. A meeting one lands before any judging attempt starts; the model
\* leaves out one landing later.
UnderWay ==
    /\ underway < MaxUnderWay
    /\ \E out \in {"met", "clear"} :
         /\ out = "met" => \A j \in Judges : jpc[j] = "idle"
         /\ log' = Append(log, Row("under", "none", out, {}))
    /\ underway' = underway + 1
    /\ UNCHANGED <<pc, waited, jpc, jrow, lapsed, voidran>>

\* A probe settle interval passes after the first settling run row landed.
Elapse ==
    /\ ~waited
    /\ Settling(log) # {}
    /\ Wait => \A p \in Probes : pc[p] # "bidding"
    /\ waited' = TRUE
    /\ UNCHANGED <<log, pc, jpc, jrow, lapsed, voidran, underway>>

\* An Igor, or a later cycle, reads the log, finds no judgement row, and
\* begins appending one. It reads only once a probe settle interval has
\* passed (waited). With FreshRead, as specified, its read shows every row
\* landed before it; with FreshRead FALSE it may miss any of them. The model
\* has one condition and one cooldown, so its judgement row leaves out the
\* condition key and the occurrence row that the spec's judgement row names.
StartJudge(j) ==
    /\ JudgeRow
    /\ jpc[j] = "idle"
    /\ waited
    /\ \E S \in IF FreshRead THEN {1..Len(log)} ELSE SUBSET (1..Len(log)) :
         LET view == Pick(log, S) IN
         /\ Ready(view)
         /\ Idx(view, "judge") = {}
         /\ jpc' = [jpc EXCEPT ![j] = "appending"]
         /\ jrow' = [jrow EXCEPT ![j] = Row("judge", "none", Verdict(view), Ids(view))]
    /\ UNCHANGED <<log, pc, waited, lapsed, voidran, underway>>

\* The judgement row lands, at once or late, anywhere in storage order.
LandJudge(j) ==
    /\ jpc[j] = "appending"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, jrow[j])
    /\ jpc' = [jpc EXCEPT ![j] = "landed"]
    /\ UNCHANGED <<pc, waited, jrow, lapsed, voidran, underway>>

\* The append fails and the row never lands.
LoseJudge(j) ==
    /\ jpc[j] = "appending"
    /\ jpc' = [jpc EXCEPT ![j] = "lost"]
    /\ UNCHANGED <<log, pc, waited, jrow, lapsed, voidran, underway>>

Done ==
    /\ \A p \in Probes : pc[p] \in {"ended", "gaveup", "voided"}
    /\ \A j \in Judges : jpc[j] # "appending"
    /\ UNCHANGED vars

Next ==
    \/ Elapse
    \/ Done
    \/ UnderWay
    \/ \E p \in Probes : Take(p) \/ GiveUp(p) \/ LandLate(p) \/ VoidStray(p) \/ End(p) \/ Lapse(p)
          \/ VoidRun(p) \/ RunAfterVoid(p)
    \/ \E j \in Judges : StartJudge(j) \/ LandJudge(j) \/ LoseJudge(j)

Spec == Init /\ [][Next]_vars

(* ---- Properties ------------------------------------------------------- *)

TypeOK ==
    /\ pc \in [Probes -> {"bidding", "taken", "ended", "gaveup", "stray", "voided",
                         "voidrunning"}]
    /\ waited \in BOOLEAN
    /\ jpc \in [Judges -> {"idle", "appending", "landed", "lost"}]

\* Requirement "A condition's probe items are judged together", with its
\* scenarios "A meeting probe run outweighs a clearing one", "A meeting run that
\* lands first still outweighs a clearing one" and "A clearing run does not
\* clear while another probe row is open": the condition is never cleared while
\* a probe row the judgement counts has not ended, nor once a run row in the
\* log met the condition.
\*
\* Requirements "A cooldown's probe items are judged once no probe row can
\* still land", with its scenario "A late probe row is judged with the others",
\* whose probe settle interval the variable waited stands for, assumed rather
\* than checked; and "A judging read is made after the probe settle interval
\* and is fresh", with its scenario "A judging read shows a probe row landed
\* before it": once judged, no run row in the log names a probe row the
\* judgement does not count, so no probe item taken after the judging read has
\* a run, and the log still gives the judgement's verdict. Requirement "A run
\* row settles only as its probe row's end" is why a run row after a gap row or
\* a void row, either naming its probe row, cannot change the verdict the log
\* gives;
\* NoFirstEndJudge.cfg shows that weighing such a run row does change it.
JudgedTogether ==
    /\ Cleared(log) => ({p \in Counted(log) : ~Ended(log, p)} = {} /\ ~Met(log))
    /\ Judged(log) =>
         /\ \A k \in Idx(log, "run") : log[k].id \in Counted(log)
         /\ Verdict(log) = JVerdict(log)

\* Requirement "A cooldown's judgement is a row in the execution log", with its
\* scenario "Two judgement rows for one cooldown agree": every judgement row
\* in the log gives the same verdict.
JudgementsAgree ==
    \A k, n \in Idx(log, "judge") : log[k].out = log[n].out

\* Requirements "A cooldown's probe items are judged once no probe row can
\* still land" and "A cooldown's judgement is a row in the execution log", with
\* their scenarios "A row given up before judging does not reopen it" and "A
\* probe row landing after the judgement row ends nothing": a reader that finds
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
==============================================================================
