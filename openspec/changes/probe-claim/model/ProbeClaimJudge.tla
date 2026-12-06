---------------------------- MODULE ProbeClaimJudge ----------------------------
(**************************************************************************)
(* How a condition's probe items settle it when two are taken in one      *)
(* cooldown, as the OpenSpec change `probe-claim` allows, and its         *)
(* requirement "A condition's probe items are judged together" specifies. *)
(*                                                                        *)
(* Two probe items in one cooldown come from the midnight gap: a probe    *)
(* row whose Igor gave up on its append can land late, in the earlier     *)
(* day's partition, so earlier in storage order than a row already read   *)
(* as deciding, and a second Igor then takes a probe item. ProbeClaim.tla *)
(* checks the race for a probe and leaves this gap out, so in that model  *)
(* at most one probe item runs per cooldown. This model checks only what  *)
(* follows once two have been taken.                                      *)
(*                                                                        *)
(* It abstracts the bidding: both probe items are taken, each Igor        *)
(* appends its probe row, and each probe ends with one row naming it.     *)
(* That row is either a run row or a void row. A run row's run met the    *)
(* condition (the condition recurred in it), counted as clearing, or      *)
(* observed nothing. Rows land in any interleaving, and a probe row may   *)
(* land earlier in storage order than rows already in the log.            *)
(*                                                                        *)
(* Whether the condition is cleared is read from the log at each state,   *)
(* as Igor's `conditionOf` function reads a condition from the log,       *)
(* though not always by its rule. With JudgeTogether TRUE, as specified,  *)
(* the probe items are judged once every probe row in the log has ended:  *)
(* the condition is cleared where at least one run counted as clearing    *)
(* and none met it. With JudgeTogether FALSE, the newest run row that met *)
(* the condition or counted as clearing decides, which is the rule        *)
(* `conditionOf` on main applies.                                         *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Probes,          \* the probe items taken in one cooldown, as model values
    JudgeTogether    \* judge them once every probe row has ended

Outs == {"met", "clear", "nothing", "void"}

VARIABLES
    log,   \* rows after the condition's last occurrence, in storage order
    pc     \* each probe: "taken", "landed" (its probe row) or "ended"

vars == <<log, pc>>

Row(t, id, out) == [t |-> t, id |-> id, out |-> out]

Init ==
    /\ log = <<>>
    /\ pc = [p \in Probes |-> "taken"]

\* A probe row lands at the end, or late, ahead of rows already landed.
LandProbe(p) ==
    /\ pc[p] = "taken"
    /\ \E k \in 1..Len(log)+1 :
         log' = SubSeq(log, 1, k-1) \o <<Row("probe", p, "none")>> \o SubSeq(log, k, Len(log))
    /\ pc' = [pc EXCEPT ![p] = "landed"]

\* The probe ends with its run row, or a void row where it ended with no run row.
End(p) ==
    /\ pc[p] = "landed"
    /\ \E out \in Outs :
         log' = Append(log, IF out = "void" THEN Row("void", p, "none") ELSE Row("run", p, out))
    /\ pc' = [pc EXCEPT ![p] = "ended"]

Done ==
    /\ \A p \in Probes : pc[p] = "ended"
    /\ UNCHANGED vars

Next == Done \/ \E p \in Probes : LandProbe(p) \/ End(p)

Spec == Init /\ [][Next]_vars

(* ---- Reading the log -------------------------------------------------- *)

Ids(lg) == {lg[k].id : k \in {j \in 1..Len(lg) : lg[j].t = "probe"}}
Ended(lg, p) == \E k \in 1..Len(lg) : lg[k].t \in {"run", "void"} /\ lg[k].id = p
Open(lg) == {p \in Ids(lg) : ~Ended(lg, p)}
Settling(lg) == {k \in 1..Len(lg) : lg[k].t = "run" /\ lg[k].out \in {"met", "clear"}}
Met(lg) == \E k \in 1..Len(lg) : lg[k].t = "run" /\ lg[k].out = "met"

Max(S) == CHOOSE m \in S : \A n \in S : n <= m

Cleared(lg) ==
    IF JudgeTogether
      THEN /\ Open(lg) = {}
           /\ ~Met(lg)
           /\ \E k \in 1..Len(lg) : lg[k].t = "run" /\ lg[k].out = "clear"
      ELSE /\ Settling(lg) # {}
           /\ lg[Max(Settling(lg))].out = "clear"

(* ---- Properties ------------------------------------------------------- *)

TypeOK == pc \in [Probes -> {"taken", "landed", "ended"}]

\* Requirement: A condition's probe items are judged together; its scenarios
\* "A meeting probe run outweighs a clearing one", "A meeting run that lands
\* first still outweighs a clearing one" and "A clearing run does not clear
\* while another probe row is open". The condition is never cleared while a
\* probe row in the log has not ended, nor once a run row in the log met the
\* condition. A probe row that has not landed is not seen: the late row of the
\* midnight gap can still land and reopen the judgement, the open question
\* design.md names.
JudgedTogether == Cleared(log) => (Open(log) = {} /\ ~Met(log))
==============================================================================
