--------------------------- MODULE ProbeClaimClear ---------------------------
(**************************************************************************)
(* What a row naming no probe row does around the clear of a condition    *)
(* cleared by probes, as the OpenSpec change `probe-claim` specifies in   *)
(* its requirements "Only a probe run clears, and a meeting row naming no *)
(* probe row is a recurrence", "From a condition's clear row on, the base *)
(* rules count its rows", "A judgement after a started cooldown is no     *)
(* clear" and "A probe row whose occurrence row counts in no cooldown     *)
(* ends".                                                                 *)
(*                                                                        *)
(* The log holds the rows of one condition after it stopped the scope for *)
(* cooldown 0. A "meet" row meets the condition and a "clean" row         *)
(* observes the scope without it; both stand for a row of a run naming no *)
(* probe row or a `check` row that is no probe. Each carries a            *)
(* discriminator: X is the stopped condition's, and the first meeting row *)
(* carrying Y clears the condition another way. A "judge" row is cooldown *)
(* 0's judgement, judged clearing. A "probe" row is a bid for the probe   *)
(* of the cooldown a meeting row started, naming that row as its          *)
(* occurrence row. A row is appended at the end or, at most MaxLate       *)
(* times, filed late at any earlier position, as a write accepted late at *)
(* midnight is.                                                           *)
(*                                                                        *)
(* The clear row is the first in storage order of a judgement row that is *)
(* a clear and a meeting row carrying Y. Each meeting row filed before it *)
(* counts in a cooldown; the first starts cooldown 1, and the model does  *)
(* not number later ones, since its properties ask only whether a row     *)
(* counts in some cooldown. From the clear row on, the base rules count:  *)
(* consecutive meeting rows carrying the current discriminator, from the  *)
(* newest back to the clear row, reopen the condition once they reach     *)
(* Threshold.                                                             *)
(*                                                                        *)
(* With Amend TRUE, as specified, a judgement row is no clear where a row *)
(* filed before it started cooldown 1. With CleanupEnd TRUE, as           *)
(* specified, a probe row ends once the row it names as its occurrence    *)
(* row counts in no cooldown. The model checks no run row: that such an   *)
(* ended probe row's run settles nothing follows from "A run row settles  *)
(* only as its probe row's end", which ProbeClaimJudge.tla checks.        *)
(*                                                                        *)
(* A row filed late can undo a cooldown, when a clear row lands ahead of  *)
(* the row that started it, or stop a closed condition again, when a      *)
(* meeting row lands ahead of the clear row. The change accepts both, as  *)
(* main's conditionOf accepts what rows filed late do to its count.       *)
(* NoUndoneCooldown and NoRetroactiveStop, at the end of this file, state *)
(* the two effects; no configuration lists them, and TLC run by hand with *)
(* either as the PROPERTY of a configuration with ProbeClaimClear.cfg's   *)
(* constants finds it violated. The condition is a function of the log,   *)
(* so every reread of one log gives the same state; no property checks    *)
(* that, since it holds by definition.                                    *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
    MaxRows,      \* the most rows in the log
    MaxLate,      \* the most rows filed late
    Threshold,    \* the base rules' recurrence threshold
    Amend,        \* a judgement after a started cooldown is no clear
    CleanupEnd    \* a probe row whose occurrence row counts in no cooldown ends

VARIABLES log, lates

vars == <<log, lates>>

Row(t, d, id, occ) == [t |-> t, d |-> d, id |-> id, occ |-> occ]

Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))
Min(S) == CHOOSE m \in S : \A n \in S : m <= n

Meet(lg, k, d) == lg[k].t = "meet" /\ lg[k].d = d
\* Whether a row filed before position k started cooldown 1.
StartedBefore(lg, k) == \E n \in 1..(k-1) : Meet(lg, n, "X")
IsClear(lg, k) ==
    \/ lg[k].t = "judge" /\ ~(Amend /\ StartedBefore(lg, k))
    \/ Meet(lg, k, "Y")
ClearIdx(lg) == {k \in 1..Len(lg) : IsClear(lg, k)}
HasClear(lg) == ClearIdx(lg) # {}
C(lg) == Min(ClearIdx(lg))
Before(lg) == IF HasClear(lg) THEN 1..(C(lg)-1) ELSE 1..Len(lg)

\* The meeting rows that count in a cooldown, and the one that started
\* cooldown 1.
InCooldown(lg) == {k \in Before(lg) : Meet(lg, k, "X")}
Started(lg) == InCooldown(lg) # {}
Starter(lg) == lg[Min(InCooldown(lg))].id
CountsInCooldown(lg, id) == \E k \in InCooldown(lg) : lg[k].id = id

\* The base rules' count from the clear row on.
Cur(lg) == IF \E k \in 1..Len(lg) : Meet(lg, k, "Y") THEN "Y" ELSE "X"
Count(lg) ==
    Cardinality({i \in C(lg)..Len(lg) :
        /\ Meet(lg, i, Cur(lg))
        /\ \A n \in i..Len(lg) : Meet(lg, n, Cur(lg)) \/ lg[n].t = "probe"})

State(lg) ==
    IF ~HasClear(lg) THEN "stopped"
    ELSE IF Count(lg) >= Threshold THEN "reopened" ELSE "closed"

ProbeEnded(lg, k) == CleanupEnd /\ ~CountsInCooldown(lg, lg[k].occ)

TypeOK ==
    /\ \A k \in 1..Len(log) : log[k].t \in {"meet", "clean", "judge", "probe"}
    /\ lates \in 0..MaxLate

Init == log = <<>> /\ lates = 0

Add(r) ==
    \/ log' = Append(log, r) /\ UNCHANGED lates
    \/ /\ lates < MaxLate /\ Len(log) > 0
       /\ \E k \in 1..Len(log) : log' = Insert(log, k, r)
       /\ lates' = lates + 1

Next ==
    /\ Len(log) < MaxRows
    /\ \/ \E t \in {"meet", "clean"}, d \in {"X", "Y"} : Add(Row(t, d, Len(log) + 1, 0))
       \/ /\ ~\E k \in 1..Len(log) : log[k].t = "judge"
          /\ Add(Row("judge", "X", Len(log) + 1, 0))
       \/ /\ State(log) = "stopped" /\ Started(log)
          /\ Add(Row("probe", "X", Len(log) + 1, Starter(log)))

Spec == Init /\ [][Next]_vars

\* Requirement "A judgement after a started cooldown is no clear", amending
\* "A condition's probe items are judged together": where a row filed before
\* a clearing judgement row already started cooldown 1, that judgement row is
\* not the clear row, so no clear ends cooldown 1.
\* It holds by definition with Amend TRUE; negative/NoAmendClear.cfg, with
\* Amend FALSE, shows the case is reached: a meeting row, then a clearing
\* judgement row.
NoClearOverStartedCooldown ==
    HasClear(log) => ~(log[C(log)].t = "judge" /\ StartedBefore(log, C(log)))

\* Requirement "A probe row whose occurrence row counts in no cooldown ends":
\* no unended probe row names a row that counts in no cooldown. It holds by
\* definition with CleanupEnd TRUE; negative/NoOrphanEndClear.cfg, with
\* CleanupEnd FALSE, shows the case is reached: a probe row names the row
\* that started cooldown 1, and a clear row filed late ahead of that row puts
\* it after the clear row.
NoOrphanHolds ==
    \A k \in 1..Len(log) :
        (log[k].t = "probe" /\ ~ProbeEnded(log, k)) => CountsInCooldown(log, log[k].occ)
\* Two properties the change does not require, kept to show the cost it
\* accepts. No configuration lists them; TLC run by hand with either as the
\* PROPERTY of a configuration with ProbeClaimClear.cfg's constants, one row
\* filed late, finds it violated.
\* A cooldown a reader saw started stays started.
NoUndoneCooldown == [][Started(log) => Started(log')]_vars
\* A condition a reader saw closed is not stopped again by a row filed late.
NoRetroactiveStop ==
    [][(State(log) = "closed") => State(log') # "stopped"]_vars
==============================================================================
