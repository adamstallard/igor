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
(* Two probe items of one cooldown can run at once in two ways. At        *)
(* midnight a probe row lands late, in the earlier day's partition, so    *)
(* earlier in storage order than a row another Igor already read as       *)
(* deciding. And a row lapses while its item still runs, because its      *)
(* keepalives failed. ProbeClaim.tla leaves out the first: there no write *)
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
(* A taken item's row may end for good before the item ends (Lapse, at    *)
(* most MaxLapses times). The spec ends a row for good at a gap between   *)
(* its stamps, a gap every reader finds in the log alike. The row then    *)
(* counts as ended, and the item's run row can land before or after the   *)
(* judgement. With LapsedApart TRUE, as specified, that run settles       *)
(* nothing, neither clearing nor meeting the condition, in any cooldown.  *)
(* With LapsedApart FALSE the run is weighed like any other. Not          *)
(* modelled: a row one reader reads as lapsed by its own clock, whose run *)
(* row lands less than 14 minutes after the row's stamp before it, so the *)
(* row never ends for good.                                               *)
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
    LapsedApart,     \* a lapsed row's run settles nothing in this cooldown
    MaxLapses        \* rows that lapse while their item still runs

Outs == {"met", "clear", "nothing", "void"}

VARIABLES
    log,      \* rows after the condition's last occurrence, in storage order
    pc,       \* each bid: "bidding" (in flight), "taken" (row landed, item
              \* taken), "ended" (item's row ended), "gaveup" (no item, row
              \* not landed), "stray" (given-up row landed) or "voided"
    waited,   \* a probe settle interval has passed since the first settling run row
    jpc,      \* each attempt: "idle", "appending", "landed" or "lost"
    jrow,     \* each attempt's judgement row, once it has read the log
    lapsed    \* bids whose row lapsed while their item still ran

vars == <<log, pc, waited, jpc, jrow, lapsed>>

Row(t, id, out, ids) == [t |-> t, id |-> id, out |-> out, ids |-> ids]
NoRow == Row("none", "none", "none", {})

\* Puts row r at position k of the log, k = Len(log)+1 being the end.
Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))

(* ---- Reading the log -------------------------------------------------- *)

Idx(lg, t) == {k \in 1..Len(lg) : lg[k].t = t}
Ids(lg) == {lg[k].id : k \in Idx(lg, "probe")}
Ended(lg, p) == p \in lapsed \/ \E k \in 1..Len(lg) : lg[k].t \in {"run", "void"} /\ lg[k].id = p
Open(lg) == {p \in Ids(lg) : ~Ended(lg, p)}
\* The run rows that can settle this cooldown.
Weighed(lg) == {k \in Idx(lg, "run") : LapsedApart => lg[k].id \notin lapsed}
Settling(lg) == {k \in Weighed(lg) : lg[k].out \in {"met", "clear"}}
Met(lg) == \E k \in Weighed(lg) : lg[k].out = "met"
Clear(lg) == \E k \in Weighed(lg) : lg[k].out = "clear"
Verdict(lg) == IF Met(lg) THEN "stop" ELSE IF Clear(lg) THEN "clear" ELSE "none"
Min(S) == CHOOSE m \in S : \A n \in S : m <= n
Max(S) == CHOOSE m \in S : \A n \in S : n <= m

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

\* The bid's probe row lands within the append deadline, at the end or late,
\* ahead of rows already landed, and its Igor takes a probe item.
Take(p) ==
    /\ pc[p] = "bidding"
    /\ TakeRule => Settling(log) = {}
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "taken"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed>>

\* The append passes its deadline: the Igor gives it up and takes no item.
GiveUp(p) ==
    /\ pc[p] = "bidding"
    /\ pc' = [pc EXCEPT ![p] = "gaveup"]
    /\ UNCHANGED <<log, waited, jpc, jrow, lapsed>>

\* A given-up row lands late, anywhere in storage order, at any time.
LandLate(p) ==
    /\ pc[p] = "gaveup"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "stray"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed>>

\* The Igor of a given-up row voids it once it has landed.
VoidStray(p) ==
    /\ pc[p] = "stray"
    /\ log' = Append(log, Row("void", p, "none", {}))
    /\ pc' = [pc EXCEPT ![p] = "voided"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed>>

\* A probe item ends with its run row, or a void row where it ended with no
\* run row.
End(p) ==
    /\ pc[p] = "taken"
    /\ \E out \in Outs :
         log' = Append(log, IF out = "void" THEN Row("void", p, "none", {})
                                            ELSE Row("run", p, out, {}))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<waited, jpc, jrow, lapsed>>

\* A taken item's keepalives fail for the lapse bound: its row lapses and the
\* item goes on.
Lapse(p) ==
    /\ pc[p] = "taken" /\ p \notin lapsed
    /\ Cardinality(lapsed) < MaxLapses
    /\ lapsed' = lapsed \cup {p}
    /\ UNCHANGED <<log, pc, waited, jpc, jrow>>

\* A probe settle interval passes after the first settling run row landed.
Elapse ==
    /\ ~waited
    /\ Settling(log) # {}
    /\ Wait => \A p \in Probes : pc[p] # "bidding"
    /\ waited' = TRUE
    /\ UNCHANGED <<log, pc, jpc, jrow, lapsed>>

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
    /\ UNCHANGED <<log, pc, waited, lapsed>>

\* The judgement row lands, at once or late, anywhere in storage order.
LandJudge(j) ==
    /\ jpc[j] = "appending"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, jrow[j])
    /\ jpc' = [jpc EXCEPT ![j] = "landed"]
    /\ UNCHANGED <<pc, waited, jrow, lapsed>>

\* The append fails and the row never lands.
LoseJudge(j) ==
    /\ jpc[j] = "appending"
    /\ jpc' = [jpc EXCEPT ![j] = "lost"]
    /\ UNCHANGED <<log, pc, waited, jrow, lapsed>>

Done ==
    /\ \A p \in Probes : pc[p] \in {"ended", "gaveup", "voided"}
    /\ \A j \in Judges : jpc[j] # "appending"
    /\ UNCHANGED vars

Next ==
    \/ Elapse
    \/ Done
    \/ \E p \in Probes : Take(p) \/ GiveUp(p) \/ LandLate(p) \/ VoidStray(p) \/ End(p) \/ Lapse(p)
    \/ \E j \in Judges : StartJudge(j) \/ LandJudge(j) \/ LoseJudge(j)

Spec == Init /\ [][Next]_vars

(* ---- Properties ------------------------------------------------------- *)

TypeOK ==
    /\ pc \in [Probes -> {"bidding", "taken", "ended", "gaveup", "stray", "voided"}]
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
\* a run, and the log still gives the judgement's verdict. Requirement "A lapsed
\* probe row stays ended" is why a lapsed row's late run cannot change the
\* verdict the log gives; NoLapsedApartJudge.cfg shows that weighing that run
\* does change it.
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
