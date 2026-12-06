---------------------------- MODULE ProbeClaimJudge ----------------------------
(**************************************************************************)
(* How a condition's probe items settle it when more than one is taken in *)
(* one cooldown. The OpenSpec change `probe-claim` allows that, and two   *)
(* of its requirements specify how they are judged: "A condition's probe  *)
(* items are judged together" and "A cooldown's probe items are judged    *)
(* once no probe row can still land".                                     *)
(*                                                                        *)
(* More than one probe item in a cooldown can come only from the midnight *)
(* gap: a probe row lands late, in the earlier day's partition, so        *)
(* earlier in storage order than a row already read as deciding.          *)
(* ProbeClaim.tla checks the race for a probe and leaves this gap out, so *)
(* in that model at most one probe item runs per cooldown. This model is  *)
(* written for any number of bids; ProbeClaimJudge.cfg checks three.      *)
(*                                                                        *)
(* It abstracts the race. The bids are the set Probes, all begun at the   *)
(* start: the rule that no Igor bids once a run row of the cooldown has   *)
(* met the condition or counted as clearing is what bounds them. Each     *)
(* bid's probe row either lands within the append deadline, anywhere in   *)
(* storage order, and its Igor takes a probe item, which is the worst     *)
(* case the midnight gap allows; or the bid is given up and takes none.   *)
(* That a given-up bid takes no item is the change's rule "An Igor that   *)
(* bid for a probe and takes no item voids its row", which ProbeClaim.tla *)
(* checks; here it is assumed. A given-up row may still land late,        *)
(* anywhere and at any time, and its Igor then voids it.                  *)
(*                                                                        *)
(* A probe item ends with one row naming its probe row. That row is       *)
(* either a void row, or a run row with one of three outcomes: the run    *)
(* met the condition (it recurred in the run), counted as clearing, or    *)
(* observed nothing. Rows land in any interleaving.                       *)
(*                                                                        *)
(* With JudgeTogether TRUE, as specified, the condition is cleared by a   *)
(* judgement, made once and recorded: at least one run counted as         *)
(* clearing and none met the condition. With JudgeTogether FALSE, the     *)
(* condition is read from the log at each state, and the newest run row   *)
(* that met it or counted as clearing decides, which is the rule Igor's   *)
(* `conditionOf` function on main applies; the judgement is still         *)
(* recorded, but does not clear the condition. The Judge step waits until *)
(* a run row has met the condition or counted as clearing, and until      *)
(* every probe item whose probe row is in the log has had that row ended. *)
(* With Wait TRUE, as specified, it also waits until no bid is still in   *)
(* flight. The model has no clock: Wait stands for the probe settle       *)
(* interval the spec requires, assumed here, not checked.                 *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Probes,          \* the bids for one cooldown's probe, as model values
    JudgeTogether,   \* clear only by a recorded judgement of all probe items
    Wait             \* judge only once no bid is still in flight

Outs == {"met", "clear", "nothing", "void"}

VARIABLES
    log,      \* rows after the condition's last occurrence, in storage order
    pc,       \* each bid: "bidding" (in flight), "taken" (row landed, item
              \* taken), "ended" (item's row ended), "gaveup" (no item, row
              \* not landed), "stray" (given-up row landed) or "voided"
    judged,   \* whether the probe items have been judged
    verdict   \* the judgement: "clear", "stop" or "none" (settles nothing)

vars == <<log, pc, judged, verdict>>

Row(t, id, out) == [t |-> t, id |-> id, out |-> out]

\* Puts row r at position k of the log, k = Len(log)+1 being the end.
Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))

Init ==
    /\ log = <<>>
    /\ pc = [p \in Probes |-> "bidding"]
    /\ judged = FALSE
    /\ verdict = "none"

\* The bid's probe row lands within the append deadline, at the end or late,
\* ahead of rows already landed, and its Igor takes a probe item.
Take(p) ==
    /\ pc[p] = "bidding"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none"))
    /\ pc' = [pc EXCEPT ![p] = "taken"]
    /\ UNCHANGED <<judged, verdict>>

\* The append passes its deadline: the Igor gives it up and takes no item.
GiveUp(p) ==
    /\ pc[p] = "bidding"
    /\ pc' = [pc EXCEPT ![p] = "gaveup"]
    /\ UNCHANGED <<log, judged, verdict>>

\* A given-up row lands late, anywhere in storage order, at any time.
LandLate(p) ==
    /\ pc[p] = "gaveup"
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none"))
    /\ pc' = [pc EXCEPT ![p] = "stray"]
    /\ UNCHANGED <<judged, verdict>>

\* The Igor of a given-up row voids it once it has landed.
VoidStray(p) ==
    /\ pc[p] = "stray"
    /\ log' = Append(log, Row("void", p, "none"))
    /\ pc' = [pc EXCEPT ![p] = "voided"]
    /\ UNCHANGED <<judged, verdict>>

\* A probe item ends with its run row, or a void row where it ended with no
\* run row.
End(p) ==
    /\ pc[p] = "taken"
    /\ \E out \in Outs :
         log' = Append(log, IF out = "void" THEN Row("void", p, "none") ELSE Row("run", p, out))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<judged, verdict>>

(* ---- Reading the log -------------------------------------------------- *)

Ids(lg) == {lg[k].id : k \in {j \in 1..Len(lg) : lg[j].t = "probe"}}
Ended(lg, p) == \E k \in 1..Len(lg) : lg[k].t \in {"run", "void"} /\ lg[k].id = p
\* The probe items whose probe rows are in the log and have not ended.
ItemsOpen(lg) == {p \in Ids(lg) : pc[p] \in {"taken", "ended"} /\ ~Ended(lg, p)}
Settling(lg) == {k \in 1..Len(lg) : lg[k].t = "run" /\ lg[k].out \in {"met", "clear"}}
Met(lg) == \E k \in 1..Len(lg) : lg[k].t = "run" /\ lg[k].out = "met"
Clear(lg) == \E k \in 1..Len(lg) : lg[k].t = "run" /\ lg[k].out = "clear"

Verdict(lg) == IF Met(lg) THEN "stop" ELSE IF Clear(lg) THEN "clear" ELSE "none"

Max(S) == CHOOSE m \in S : \A n \in S : n <= m

(* ---- Judging ---------------------------------------------------------- *)

\* The probe items are judged once a run row met the condition or counted as
\* clearing, every probe item's row in the log has ended and, with Wait, no bid
\* is still in flight. A run that observed nothing, or a void, settles nothing,
\* and the next item may probe; this model leaves that next probe out.
Judge ==
    /\ ~judged
    /\ Settling(log) # {}
    /\ ItemsOpen(log) = {}
    /\ Wait => \A p \in Probes : pc[p] # "bidding"
    /\ judged' = TRUE
    /\ verdict' = Verdict(log)
    /\ UNCHANGED <<log, pc>>

Done ==
    /\ \A p \in Probes : pc[p] \in {"ended", "gaveup", "voided"}
    /\ UNCHANGED vars

Next ==
    \/ Judge
    \/ Done
    \/ \E p \in Probes : Take(p) \/ GiveUp(p) \/ LandLate(p) \/ VoidStray(p) \/ End(p)

Spec == Init /\ [][Next]_vars

Cleared ==
    IF JudgeTogether
      THEN verdict = "clear"
      ELSE /\ Settling(log) # {}
           /\ log[Max(Settling(log))].out = "clear"

(* ---- Properties ------------------------------------------------------- *)

TypeOK ==
    /\ pc \in [Probes -> {"bidding", "taken", "ended", "gaveup", "stray", "voided"}]
    /\ judged \in BOOLEAN
    /\ verdict \in {"clear", "stop", "none"}

\* Requirement "A condition's probe items are judged together", with its
\* scenarios "A meeting probe run outweighs a clearing one", "A meeting run that
\* lands first still outweighs a clearing one" and "A clearing run does not
\* clear while another probe row is open": the condition is never cleared while
\* a probe item's row in the log has not ended, nor once a run row in the log
\* met the condition.
\*
\* Requirement "A cooldown's probe items are judged once no probe row can still
\* land", with its scenarios "A late probe row is judged with the others" and
\* "A row given up before judging does not reopen it": a judgement, once made,
\* is never reopened. In every later state no probe item's row is open and the
\* log gives the same verdict, whatever rows land after it.
JudgedTogether ==
    /\ Cleared => (ItemsOpen(log) = {} /\ ~Met(log))
    /\ judged => (ItemsOpen(log) = {} /\ Verdict(log) = verdict)
==============================================================================
