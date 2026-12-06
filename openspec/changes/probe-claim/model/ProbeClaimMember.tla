---------------------------- MODULE ProbeClaimMember ----------------------------
(**************************************************************************)
(* Which cooldown a probe row belongs to, as the OpenSpec change `probe-  *)
(* claim` specifies in "A probe row names its bid, and a void row the     *)
(* probe row it ends": a probe row names the occurrence row its bid read  *)
(* as current, and belongs to that occurrence's cooldown whatever its     *)
(* storage order.                                                         *)
(*                                                                        *)
(* A run row that met the condition is a new occurrence, and starts a new *)
(* cooldown. At midnight a row can be accepted late into the earlier      *)
(* day's partition, so a meeting run row can sit in storage order ahead   *)
(* of a probe row whose bid read the earlier occurrence. This model       *)
(* checks that such a probe row is still judged with its own cooldown. It *)
(* has two occurrences: occurrence 0, current at the start, and           *)
(* occurrence 1, which the first meeting run row of occurrence 0's probe  *)
(* items starts.                                                          *)
(*                                                                        *)
(* The bids in Probes read occurrence 0, save those in Late, which begin  *)
(* only once occurrence 1 has started and read it. A bid lands its probe  *)
(* row, anywhere in storage order, and takes a probe item; or it is given *)
(* up and takes none. It takes an item only while no probe item of its    *)
(* own occurrence (one whose probe row names that occurrence) has a run   *)
(* row that met the condition or counted as clearing: the take rule,      *)
(* which a bid's reread checks in the change's requirement "Exactly one   *)
(* Igor takes a due probe, decided by the log after it writes". A probe   *)
(* item ends with a run row, anywhere in storage order after its probe    *)
(* row, whose run met the condition, counted as clearing or observed      *)
(* nothing, or with a void row. A run or void row's occurrence is its     *)
(* probe row's; the occ field of those rows is unused.                    *)
(*                                                                        *)
(* With ByName TRUE, as specified, a reader takes each probe row's        *)
(* cooldown from the occurrence it names. With ByName FALSE, it takes it  *)
(* from storage order: a probe row after the first meeting run row        *)
(* belongs to occurrence 1. The occurrence a probe row names is the truth *)
(* the reader's membership is checked against, so with ByName TRUE the    *)
(* property holds by definition, and what the model shows is that         *)
(* NoOccurrenceMember.cfg, with membership from storage order, fails it.  *)
(* The model checks only membership: it has no judgement rows, and leaves *)
(* out which probe row decides. Two meeting run rows of occurrence 0 can  *)
(* both land, but a probe row's occ is the number 0 or 1, not the id of   *)
(* a row. So the model cannot express a probe row naming one meeting run  *)
(* row or the other, and assumes, without checking, that either counts in *)
(* occurrence 1's cooldown.                                               *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Probes,   \* the bids, as model values
    Late,     \* the bids that read occurrence 1; the rest read occurrence 0
    ByName    \* a probe row's cooldown is the occurrence it names

ASSUME Late \subseteq Probes

Occs == {0, 1}
Outs == {"met", "clear", "nothing", "void"}
Occ(p) == IF p \in Late THEN 1 ELSE 0

VARIABLES
    log,   \* rows in storage order
    pc     \* each bid: "idle" (not begun), "bidding", "taken", "ended" or "none"

vars == <<log, pc>>

Row(t, id, out, occ) == [t |-> t, id |-> id, out |-> out, occ |-> occ]
Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))

(* ---- Reading the log -------------------------------------------------- *)

Idx(lg, t) == {k \in 1..Len(lg) : lg[k].t = t}
Min(S) == CHOOSE m \in S : \A n \in S : m <= n
ProbeAt(lg, p) == CHOOSE k \in Idx(lg, "probe") : lg[k].id = p
\* The occurrence a probe row names.
Named(lg, p) == lg[ProbeAt(lg, p)].occ
\* The meeting run rows of occurrence 0's probe items; the first starts occurrence 1.
Starts(lg) == {k \in Idx(lg, "run") : lg[k].out = "met" /\ Named(lg, lg[k].id) = 0}
Started(lg) == Starts(lg) # {}

\* The cooldown a reader takes a probe row to belong to.
ReaderOcc(lg, k) ==
    IF ByName THEN lg[k].occ
    ELSE IF Started(lg) /\ k > Min(Starts(lg)) THEN 1 ELSE 0

Members(lg, o) == {lg[k].id : k \in {j \in Idx(lg, "probe") : ReaderOcc(lg, j) = o}}
TrueMembers(lg, o) == {lg[k].id : k \in {j \in Idx(lg, "probe") : lg[j].occ = o}}

Ended(lg, p) == \E k \in 1..Len(lg) : lg[k].t \in {"run", "void"} /\ lg[k].id = p
RunsOf(lg, S) == {k \in Idx(lg, "run") : lg[k].id \in S}
Verdict(lg, S) ==
    IF \E k \in RunsOf(lg, S) : lg[k].out = "met" THEN "stop"
    ELSE IF \E k \in RunsOf(lg, S) : lg[k].out = "clear" THEN "clear" ELSE "none"
\* Whether a reader finds occurrence o's cooldown ready to judge.
Ready(lg, o) ==
    /\ \A p \in Members(lg, o) : Ended(lg, p)
    /\ \E k \in RunsOf(lg, Members(lg, o)) : lg[k].out \in {"met", "clear"}

(* ---- Steps ------------------------------------------------------------ *)

Init ==
    /\ log = <<>>
    /\ pc = [p \in Probes |-> IF p \in Late THEN "idle" ELSE "bidding"]

\* A bid that reads occurrence 1 begins once that occurrence has started.
Begin(p) ==
    /\ pc[p] = "idle"
    /\ Started(log)
    /\ pc' = [pc EXCEPT ![p] = "bidding"]
    /\ UNCHANGED log

\* The bid's probe row lands anywhere in storage order and its Igor takes an
\* item, provided no run row of its own occurrence has met the condition or
\* counted as clearing.
Take(p) ==
    /\ pc[p] = "bidding"
    /\ ~\E k \in RunsOf(log, TrueMembers(log, Occ(p))) : log[k].out \in {"met", "clear"}
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", Occ(p)))
    /\ pc' = [pc EXCEPT ![p] = "taken"]

GiveUp(p) ==
    /\ pc[p] = "bidding"
    /\ pc' = [pc EXCEPT ![p] = "none"]
    /\ UNCHANGED log

\* A probe item ends with a row anywhere in storage order after its probe row.
End(p) ==
    /\ pc[p] = "taken"
    /\ \E out \in Outs, k \in (ProbeAt(log, p) + 1)..(Len(log) + 1) :
         log' = Insert(log, k, IF out = "void" THEN Row("void", p, "none", Occ(p))
                                              ELSE Row("run", p, out, Occ(p)))
    /\ pc' = [pc EXCEPT ![p] = "ended"]

Done ==
    /\ \A p \in Probes : pc[p] \in {"ended", "none", "idle"}
    /\ UNCHANGED vars

Next == Done \/ \E p \in Probes : Begin(p) \/ Take(p) \/ GiveUp(p) \/ End(p)

Spec == Init /\ [][Next]_vars

(* ---- Properties ------------------------------------------------------- *)

TypeOK == pc \in [Probes -> {"idle", "bidding", "taken", "ended", "none"}]

\* Requirement "A probe row names its bid, and a void row the probe row it
\* ends", with its scenario "A probe row filed after a new occurrence stays in
\* its own cooldown", the part on judging: where a reader finds a cooldown
\* ready to judge, it judges it from that cooldown's own probe rows, those
\* naming its occurrence, and so gives the verdict they give. With ByName TRUE
\* this holds by definition; NoOccurrenceMember.cfg, where membership comes
\* from storage order, shows what it rules out.
JudgedWithOwnCooldown ==
    \A o \in Occs :
        Ready(log, o) =>
            /\ Members(log, o) = TrueMembers(log, o)
            /\ Verdict(log, Members(log, o)) = Verdict(log, TrueMembers(log, o))
==============================================================================
