------------------------------ MODULE ProbeClaim ------------------------------
(***************************************************************************)
(* Several Igors in one stopped scope racing for its probe, as the        *)
(* OpenSpec change `probe-claim` specifies it.                            *)
(*                                                                         *)
(* The scope is a seat several roles draw on, so the Igors cover more    *)
(* than one body of work, and two Igors that cover the same work, such   *)
(* as two roles set up to do it, may pick the same item. The Igors in    *)
(* First cover one body of work, those in Second another, and each body  *)
(* of work has NItems items of its own. RoleOf, despite its name, gives  *)
(* an Igor's body of work.                                               *)
(*                                                                         *)
(* The execution log is a sequence of rows in storage order. Five kinds  *)
(* matter here:                                                          *)
(*   - a run row with out = "met": an occurrence of the condition, which *)
(*     the change calls a meeting run row. The log starts with one, the  *)
(*     occurrence that reached the threshold;                            *)
(*   - a run row with out = "clear": a run that did not meet it, which   *)
(*     closes the condition;                                             *)
(*   - a run row with out = "nothing": a run that observed nothing, such *)
(*     as a workerless one, which ends its probe and changes nothing     *)
(*     else;                                                             *)
(*   - a probe row, naming its item;                                     *)
(*   - a void row, ending a probe row.                                   *)
(* Probe and run rows carry an id unique to the row. A run row names the *)
(* probe row it ends (of), and a void row carries the id of the probe    *)
(* row it ends. A probe row ends with a later run row or void row naming *)
(* it, or when it lapses.                                                *)
(*                                                                         *)
(* A cooldown's membership is by name, as the change specifies it. Each  *)
(* probe row names, as occ, the id of the occurrence row its bid read as *)
(* last, and a run or void row carries its probe row's occ. A cooldown's *)
(* probe rows are those naming its occurrence row, wherever they sit in  *)
(* storage order, and a meeting run row whose occ names that row is the  *)
(* next cooldown's occurrence row. Gen follows that chain from the log's *)
(* first row to the current cooldown's occurrence row. Every property is *)
(* checked across the new occurrences that MaxRounds allows.             *)
(*                                                                         *)
(* A probe row of an earlier cooldown that has not ended, such as a      *)
(* loser's probe row, whose void row is still in flight when the         *)
(* winner's meeting run row lands, holds the scope for the condition's   *)
(* key; the constant KeyWide is this rule. Until that row ends, Due is   *)
(* false and no probe row of the new cooldown decides. OneProbePerKey    *)
(* checks that no Igor takes a probe item meanwhile.                     *)
(*                                                                         *)
(* Where every rule is TRUE, two things the change provides for never    *)
(* happen here. A cooldown never has two meeting run rows: only one Igor *)
(* takes a probe item at a time (ExactlyOneProbe), its probe row decides *)
(* until its run row lands, and a meeting run row starts the next        *)
(* cooldown on landing, before anyone else can take a probe item. So the *)
(* rule for a second meeting run row, that it counts as no further       *)
(* recurrence, is not modelled. And with Settle the winner waits until   *)
(* no append that could land ahead of its probe row is in flight, so     *)
(* every rival probe row issued before then has landed before the        *)
(* winner's run row is even issued, and none of an earlier cooldown      *)
(* lands after a later occurrence in storage order; ProbeClaimMember.tla *)
(* checks membership where such a probe row does land. The second of     *)
(* those two things rests on the model's Land and LateFile, which file a *)
(* row only after the rows present when it was issued; LateFile lands it *)
(* ahead only of rows that landed while it was in flight. In the real    *)
(* store a run row stamped just before midnight can be filed ahead of a  *)
(* rival probe row that was already in the next day's partition when the *)
(* run row was issued. That needs only one taker, so the absence of two  *)
(* meeting run rows here does not rule it out, and ProbeClaimMember.tla, *)
(* as said above, is where it is checked.                                *)
(*                                                                         *)
(* An append is in flight between being issued and landing, and anything *)
(* may happen meanwhile. It can be lost (MaxLosses), or land while its   *)
(* Igor is told it failed, which the model counts as a loss too. A late  *)
(* append (LateFile, at most MaxLate times) lands ahead of rows that     *)
(* landed while it was in flight, as a row stamped before midnight lands *)
(* in the earlier day's partition, ahead in storage order of a row that  *)
(* landed earlier in the later day's. With CommitOrder, storage order is *)
(* the order of the state branch's commits, so no append lands late. A   *)
(* re-read may be stale (MaxStale), returning only a prefix of the log.  *)
(* An Igor that took the probe item, the item its probe row names, may   *)
(* stop work on that item with no run row (MaxAbandons), as when its     *)
(* worker cannot start.                                                  *)
(*                                                                         *)
(* Time is abstracted. The cooldown is a step (Tick) that marks the last *)
(* occurrence as cooled. The probe settle interval is modelled as the    *)
(* condition that no append which could still land ahead of an Igor's    *)
(* row is in flight.                                                     *)
(* Keepalive rows are left out, and so is the void row by which another  *)
(* Igor ends a row it reads as stale: what they decide is which rows     *)
(* lapse, and the set lapsed holds those. Lapse lapses a row whose Igor  *)
(* crashed, or whose run or void row was lost: its Igor, having given    *)
(* that row up, appends no more keepalives. A working Igor's row lapses  *)
(* only where its keepalives fail for the lapse bound (LiveLapse, at     *)
(* most MaxLiveLapses times), and its Igor goes on. Where it lapses      *)
(* while its Igor rereads, the reread finds the row ended and the Igor   *)
(* takes no item. Where it lapses once its Igor is claiming or running,  *)
(* the row is excused, which leaves its Igor out of the count of Igors   *)
(* taking a probe item: its run row settles nothing, neither clearing    *)
(* nor meeting, and another Igor may take an item beside it. With        *)
(* StaysEnded FALSE the step Revive undoes a lapse. It stands for a      *)
(* keepalive landing after the lapse, which could undo it if a row's     *)
(* age, not a void row, were what ended it.                              *)
(*                                                                         *)
(* What the model does not check. It has one condition, so the rule for  *)
(* an item that would probe several is checked in ProbeClaimKeys.tla     *)
(* instead. It holds no clocks, so it checks neither the lapse rule nor  *)
(* the lengths of the append deadline and the probe settle interval,     *)
(* only the wait that interval stands for. Nothing runs when the model   *)
(* starts, so it leaves out a run already under way when the scope       *)
(* stopped, which the stop ends and whose rows count as nothing.         *)
(* It has no clear without a probe, as when the value a fault was seen   *)
(* on, such as a credential's hash, changes; ProbeClaimMember.tla checks *)
(* a probe row that such a clear ends, and ProbeClaimKeys.tla the part   *)
(* for an item that probes several conditions. It does model two kinds   *)
(* of late append: one that lands while its Igor still waits for it, and *)
(* one that lands while its Igor, told the append failed, has not yet    *)
(* voided it. MaxLate lands an                                           *)
(* append ahead only of rows that landed while it was in flight. The     *)
(* model does not cover a late filing at midnight ahead of rows that     *)
(* were already there and read when the write was issued, as a row       *)
(* already read as deciding; such a write can be accepted even after its *)
(* Igor has voided it. A reread that fails is not modelled either: in    *)
(* the code its Igor then takes no item and voids its row, the steps the *)
(* model checks after a failed append. In this model every void lands    *)
(* after the probe row it names, so the model does not check a void that *)
(* lands ahead of that row.                                              *)
(*                                                                         *)
(* Each rule the change adopts is a constant, TRUE in the change as      *)
(* specified. Each configuration under negative/ sets one FALSE, and TLC *)
(* must then find a violation, which shows that rule is needed.          *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    First,            \* Igors that cover one body of work, as model values
    Second,           \* Igors that cover another, on the same seat
    NItems,           \* items per body of work
    MaxLosses, MaxLate, MaxStale, MaxCrashes, MaxClaimLosses,
    MaxRounds,        \* probes that may meet the condition again
    MaxNothing,       \* probes that may observe nothing
    MaxAbandons,      \* probe items taken and then ended with no run row
    Reread,           \* an Igor decides from a re-read after its row lands
    Settle,           \* ... made once no append that could land ahead is in flight
    OldestDecides,    \* the oldest unended probe row decides, not the newest
    VoidById,         \* a void row ends only the probe row it names
    VoidLoser,        \* an Igor whose row does not decide voids it
    FailedTakesNone,  \* an Igor whose append failed takes no item
    VoidFailed,       \* ... and voids the row it tried to append
    VoidAbandoned,    \* an Igor that took the item and ends with no run row voids its row
    MaxLiveLapses,    \* rows that lapse while their Igor still works them
    StaysEnded,       \* a keepalive landing after a row lapsed does not revive it
    KeyWide,          \* an unended probe row of an earlier cooldown holds the scope
    CommitOrder       \* no rule but a store assumption, FALSE for the store the
                      \* change uses: storage order is commit order, so no row
                      \* is filed late

Igors == First \cup Second
RoleOf == [i \in Igors |-> IF i \in First THEN 1 ELSE 2]
\* Igors that cover the same work are interchangeable. Safety configurations
\* use this symmetry. Liveness configurations must not: TLC can miss a liveness
\* violation under symmetry.
Symmetry == Permutations(First)
Items == {<<r, k>> : r \in {RoleOf[i] : i \in Igors}, k \in 1..NItems}
ItemsOf(i) == {x \in Items : x[1] = RoleOf[i]}
NoId == <<0, 0>>
NoItem == <<0, 0>>

\* Row fields. id: unique to a probe or run row; for a void row, the id of the
\* probe row it ends. of: in a run or void row, the id of the probe row it ends.
\* occ: the id of an occurrence row; for a probe row, the condition's last
\* occurrence row as its bid read it; for a run or void row, its probe row's.
Row(t, id, of, item, out, occ) ==
    [t |-> t, id |-> id, of |-> of, item |-> item, out |-> out, occ |-> occ]
\* The occ of the row Init starts the log with: it names no occurrence, and
\* differs from every id, that row's own included, so Gen never takes the row
\* as naming itself.
NoOcc == <<0, 1>>

VARIABLES
    log,        \* the execution log, in storage order
    inflight,   \* appends issued and not yet landed or lost
    pc,         \* each Igor's step
    attempt,    \* each Igor's current probe row id
    chosen,     \* the item each Igor's current probe row names
    reads,      \* the occurrence row each Igor's current probe row names
    next,       \* each Igor's next attempt number
    orphaned,   \* ids of probe rows nobody will end: their Igor crashed, or their end was lost
    lapsed,     \* ids of probe rows that lapsed
    cooled,     \* the index of the occurrence whose cooldown has passed, or 0
    losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons,
    liveLapses, \* how many rows lapsed while their Igor still worked them
    excused     \* ids of probe rows that lapsed once their Igor was claiming or running

vars == <<log, inflight, pc, attempt, chosen, reads, next, orphaned, lapsed, cooled,
          losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

(* ---- Reading the log, as `conditionOf` and its probe rule would ------- *)

Max(S) == CHOOSE m \in S : \A n \in S : n <= m
Min(S) == CHOOSE m \in S : \A n \in S : m <= n

\* A run row of an excused row settles nothing.
Weighed(r) == r.t = "run" /\ r.of \notin excused
IsOcc(lg, k) == Weighed(lg[k]) /\ lg[k].out = "met"

\* The id of the current cooldown's occurrence row, as a set. The log starts
\* at an occurrence row, and a meeting run row whose occ names a cooldown's
\* occurrence row is the next cooldown's. No cooldown here has two meeting run
\* rows (see the header), so the set has one member.
RECURSIVE GenFrom(_, _)
GenFrom(lg, G) ==
    LET N == {lg[k].id : k \in {j \in 1..Len(lg) : IsOcc(lg, j) /\ lg[j].occ \in G}}
    IN IF N = {} THEN G ELSE GenFrom(lg, N)
Gen(lg) == GenFrom(lg, {lg[1].id})

\* The index of the current cooldown's occurrence row: the condition's latest occurrence.
Last(lg) == Min({k \in 1..Len(lg) : IsOcc(lg, k) /\ lg[k].id \in Gen(lg)})

Cleared(lg) == \E k \in 1..Len(lg) : Weighed(lg[k]) /\ lg[k].out = "clear" /\ lg[k].occ \in Gen(lg)

\* Whether a later row `e` ends probe row `p`.
Ends(e, p) ==
    \/ e.t = "run" /\ e.of = p.id
    \/ e.t = "void" /\ (IF VoidById THEN e.id = p.id ELSE e.item = p.item)

Ended(lg, k) ==
    \/ lg[k].id \in lapsed
    \/ \E j \in k+1..Len(lg) : Ends(lg[j], lg[k])

\* The current cooldown's probe rows: those naming one of its occurrence rows,
\* whatever their storage order.
ProbeRows(lg) == {k \in 1..Len(lg) : lg[k].t = "probe" /\ lg[k].occ \in Gen(lg)}

\* Unended probe rows of earlier cooldowns: those naming an occurrence row
\* other than the current cooldown's, which can only be an earlier one.
Earlier(lg) == {k \in 1..Len(lg) : lg[k].t = "probe" /\ lg[k].occ \notin Gen(lg) /\ ~Ended(lg, k)}

\* The index of the current cooldown's probe row that decides, or 0 where none
\* does. With KeyWide, none decides while a probe row of an earlier cooldown
\* is unended.
Deciding(lg) ==
    LET P == ProbeRows(lg)
        U == {k \in P : ~Ended(lg, k)}
    IN IF KeyWide /\ Earlier(lg) # {} THEN 0
       ELSE IF OldestDecides
         THEN (IF U = {} THEN 0 ELSE Min(U))
         ELSE (IF P = {} THEN 0
               ELSE IF Ended(lg, Max(P)) THEN 0 ELSE Max(P))

\* The index of the probe row that holds the scope, or 0 where none does: with
\* KeyWide, the oldest unended probe row of an earlier cooldown, if any;
\* otherwise the deciding row.
Holder(lg) == IF KeyWide /\ Earlier(lg) # {} THEN Min(Earlier(lg)) ELSE Deciding(lg)

Due == cooled = Last(log) /\ ~Cleared(log) /\ Holder(log) = 0

PosOf(id) == CHOOSE k \in 1..Len(log) : log[k].t = "probe" /\ log[k].id = id
Landed(id) == \E k \in 1..Len(log) : log[k].t = "probe" /\ log[k].id = id

\* No append that could still land ahead of row `pos` is in flight. An append
\* lands at a position after `issue`, the log's length when it was issued, so
\* one whose issue is at least `pos` can only land after row `pos`.
SettledAt(pos) == \A f \in inflight : f.issue >= pos

Issue(row, i) == inflight' = inflight \cup {[row |-> row, issue |-> Len(log), owner |-> i]}

(* ---- Steps ------------------------------------------------------------ *)

Init ==
    /\ log = << Row("run", NoId, NoId, NoItem, "met", NoOcc) >>
    /\ inflight = {}
    /\ pc = [i \in Igors |-> "idle"]
    /\ attempt = [i \in Igors |-> NoId]
    /\ chosen = [i \in Igors |-> NoItem]
    /\ reads = [i \in Igors |-> NoId]
    /\ next = [i \in Igors |-> 1]
    /\ orphaned = {}
    /\ lapsed = {}
    /\ cooled = 0
    /\ losses = 0 /\ lates = 0 /\ stales = 0 /\ crashes = 0
    /\ claimLosses = 0 /\ rounds = 0 /\ nothings = 0 /\ abandons = 0
    /\ liveLapses = 0 /\ excused = {}

Tick ==
    /\ ~Cleared(log) /\ cooled # Last(log)
    /\ cooled' = Last(log)
    /\ UNCHANGED <<log, inflight, pc, attempt, chosen, reads, next, orphaned, lapsed,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

\* An Igor reads the log, finds the probe due, and appends its probe row.
Start(i) ==
    /\ pc[i] = "idle" /\ Due
    /\ \E x \in ItemsOf(i) :
         LET id == <<i, next[i]>> IN
         /\ Issue(Row("probe", id, NoId, x, "none", log[Last(log)].id), i)
         /\ attempt' = [attempt EXCEPT ![i] = id]
         /\ chosen' = [chosen EXCEPT ![i] = x]
         /\ reads' = [reads EXCEPT ![i] = log[Last(log)].id]
         /\ next' = [next EXCEPT ![i] = @ + 1]
         /\ pc' = [pc EXCEPT ![i] = "appending"]
    /\ UNCHANGED <<log, orphaned, lapsed, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

\* An append lands, at the end or, late, ahead of rows that landed while it was in
\* flight. Two cuts keep the model finite and small, and neither changes what
\* any step reads:
\*   - once none of the rows older than the last occurrence is an unended probe
\*     row, which may still hold the scope, none of them is read again, and the
\*     log is cut to start at the last occurrence. An append in flight from
\*     before the cut has issue = 0 and may land at position 1, ahead of the
\*     last occurrence, and the model drops it. A reader would read it there if
\*     it were a meeting run row, as the occurrence row, or a probe row of an
\*     earlier cooldown, as holding the scope. With every rule TRUE it is never
\*     either: the header explains why no cooldown here has two meeting run
\*     rows, and why no probe row of an earlier cooldown lands after a later
\*     occurrence. With a rule FALSE, in a negative configuration, it may be,
\*     and the model may then miss behaviours, though every violation TLC
\*     reports is still a run of the model;
\*   - with nothing in flight and every probe row ended (`quiet`), the log is
\*     cut to the last occurrence and any run that cleared it.
\* An append lands at position p of the log: at the end, Len(log)+1, or, for
\* LateFile, ahead of rows that landed while it was in flight.
LandAt(f, p) ==
    /\ f \in inflight
    /\          \* p = 1 only for an append issued before a cut, which the model drops.
         LET grown == IF p = 1 THEN log
                      ELSE SubSeq(log, 1, p-1) \o <<f.row>> \o SubSeq(log, p, Len(log))
             shifted == {IF g.issue >= p THEN [g EXCEPT !.issue = @ + 1] ELSE g
                         : g \in inflight \ {f}}
             \* Rows before the last occurrence are kept while one of them is an
             \* unended probe row, which may still hold the scope.
             cut == IF \E k \in 1..Last(grown)-1 : grown[k].t = "probe" /\ ~Ended(grown, k)
                    THEN 0 ELSE Last(grown) - 1
             kept == {[g EXCEPT !.issue = IF @ > cut THEN @ - cut ELSE 0] : g \in shifted}
             live == {grown[k].id : k \in cut+1..Len(grown)} \cup {g.row.id : g \in kept}
             trimmed == SubSeq(grown, cut+1, Len(grown))
             \* With nothing in flight and every probe row ended, only the last
             \* occurrence and whether a run cleared it are ever read again.
             quiet == kept = {} /\ \A k \in 1..Len(trimmed) : trimmed[k].t = "probe" => Ended(trimmed, k)
             closed == {k \in 2..Len(trimmed) : Weighed(trimmed[k]) /\ trimmed[k].out = "clear"
                                                /\ trimmed[k].occ \in Gen(trimmed)}
         IN /\ log' = IF ~quiet THEN trimmed
                      ELSE <<trimmed[1]>> \o (IF closed = {} THEN <<>> ELSE <<trimmed[Min(closed)]>>)
            /\ inflight' = kept
            /\ cooled' = IF cooled > cut THEN (IF quiet THEN 1 ELSE cooled - cut) ELSE 0
            /\ orphaned' = IF quiet THEN {} ELSE orphaned \cap live
            /\ lapsed' = IF quiet THEN {} ELSE lapsed \cap live
            /\ lates' = IF p <= Len(log) THEN lates + 1 ELSE lates
    /\ LET i == f.owner
           waiting == f.row.t = "probe" /\ pc[i] = "appending" /\ attempt[i] = f.row.id
       IN \/ /\ waiting
             /\ pc' = [pc EXCEPT ![i] = IF Reread THEN "settling" ELSE "claiming"]
             /\ UNCHANGED losses
          \/ /\ waiting /\ losses < MaxLosses   \* landed, but its Igor is told it failed
             /\ pc' = [pc EXCEPT ![i] = "failed"]
             /\ losses' = losses + 1
          \/ /\ ~waiting
             /\ UNCHANGED <<pc, losses>>
    /\ UNCHANGED <<attempt, chosen, reads, next, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

Lose(f) ==
    /\ f \in inflight /\ losses < MaxLosses
    /\ losses' = losses + 1
    /\ inflight' = inflight \ {f}
    /\ IF f.row.t = "probe"
         THEN /\ pc' = IF pc[f.owner] = "appending" /\ attempt[f.owner] = f.row.id
                         THEN [pc EXCEPT ![f.owner] = "failed"] ELSE pc
              /\ UNCHANGED orphaned
         ELSE /\ orphaned' = orphaned \cup {f.row.of}   \* a lost end leaves the row to lapse
              /\ UNCHANGED pc
    /\ UNCHANGED <<log, attempt, chosen, reads, next, lapsed, cooled,
                   lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

\* After the probe settle interval (a wait only where Settle is TRUE), an Igor
\* re-reads, and goes on to claim the item only where its row decides.
Settled(i) ==
    /\ pc[i] = "settling"
    /\ (Settle /\ Landed(attempt[i])) => SettledAt(PosOf(attempt[i]))
    /\ \E n \in (IF stales < MaxStale THEN 1..Len(log) ELSE {Len(log)}) :
         LET read == SubSeq(log, 1, n)
             d == Deciding(read)
         IN /\ stales' = IF n < Len(log) THEN stales + 1 ELSE stales
            /\ IF d # 0 /\ read[d].id = attempt[i]
                 THEN /\ pc' = [pc EXCEPT ![i] = "claiming"]
                      /\ UNCHANGED inflight
                 ELSE /\ pc' = [pc EXCEPT ![i] = "idle"]
                      /\ IF VoidLoser
                           THEN Issue(Row("void", attempt[i], attempt[i], chosen[i], "none", reads[i]), i)
                           ELSE UNCHANGED inflight
    /\ UNCHANGED <<log, attempt, chosen, reads, next, orphaned, lapsed, cooled,
                   losses, lates, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

\* An Igor told its append failed. The append may have landed all the same.
Failed(i) ==
    /\ pc[i] = "failed"
    /\ IF FailedTakesNone
         THEN /\ pc' = [pc EXCEPT ![i] = "idle"]
              /\ IF VoidFailed
                   THEN Issue(Row("void", attempt[i], attempt[i], chosen[i], "none", reads[i]), i)
                   ELSE UNCHANGED inflight
         ELSE /\ pc' = [pc EXCEPT ![i] = "claiming"]
              /\ UNCHANGED inflight
    /\ UNCHANGED <<log, attempt, chosen, reads, next, orphaned, lapsed, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

\* The claim on the probe item: won, or lost to somebody else, which voids the row.
Claim(i) ==
    /\ pc[i] = "claiming"
    /\ pc' = [pc EXCEPT ![i] = "running"]
    /\ UNCHANGED <<log, inflight, attempt, chosen, reads, next, orphaned, lapsed, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

ClaimLost(i) ==
    /\ pc[i] = "claiming" /\ claimLosses < MaxClaimLosses
    /\ claimLosses' = claimLosses + 1
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ Issue(Row("void", attempt[i], attempt[i], chosen[i], "none", reads[i]), i)
    /\ UNCHANGED <<log, attempt, chosen, reads, next, orphaned, lapsed, cooled,
                   losses, lates, stales, crashes, rounds, nothings, abandons, liveLapses, excused>>

\* The probe's run ends, and its run row is appended.
Finish(i) ==
    /\ pc[i] = "running"
    /\ \E out \in {"clear"} \cup (IF rounds < MaxRounds THEN {"met"} ELSE {})
                            \cup (IF nothings < MaxNothing THEN {"nothing"} ELSE {}) :
         /\ Issue(Row("run", <<i, next[i]>>, attempt[i], chosen[i], out, reads[i]), i)
         /\ rounds' = IF out = "met" THEN rounds + 1 ELSE rounds
         /\ nothings' = IF out = "nothing" THEN nothings + 1 ELSE nothings
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ next' = [next EXCEPT ![i] = @ + 1]
    /\ UNCHANGED <<log, attempt, chosen, reads, orphaned, lapsed, cooled,
                   losses, lates, stales, crashes, claimLosses, abandons, liveLapses, excused>>

\* An Igor took the probe item and stops work on it with no run row, as when
\* the comment announcing its claim fails to post, its worker cannot start, or
\* a stop arrives before the worker runs. pc = "running" stands for an Igor
\* that has taken the item, whether or not its worker has started.
Abandon(i) ==
    /\ pc[i] = "running" /\ abandons < MaxAbandons
    /\ abandons' = abandons + 1
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ IF VoidAbandoned
         THEN Issue(Row("void", attempt[i], attempt[i], chosen[i], "none", reads[i]), i)
         ELSE UNCHANGED inflight
    /\ UNCHANGED <<log, attempt, chosen, reads, next, orphaned, lapsed, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, liveLapses, excused>>

\* An Igor dies. Its probe row, landed or still in flight, is left to lapse.
Crash(i) ==
    /\ pc[i] # "idle" /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ orphaned' = orphaned \cup {attempt[i]}
    /\ UNCHANGED <<log, inflight, attempt, chosen, reads, next, lapsed, cooled,
                   losses, lates, stales, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

Lapse ==
    /\ \E id \in orphaned \ lapsed : lapsed' = lapsed \cup {id}
    /\ UNCHANGED <<log, inflight, pc, attempt, chosen, reads, next, orphaned, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

\* A working Igor's keepalives fail for the lapse bound, and its landed row
\* lapses. The Igor goes on. One still rereading finds its row ended and takes
\* no item, so its row is not excused; one claiming or running goes on with its
\* item, and its row is excused.
LiveLapse(i) ==
    /\ pc[i] \in {"settling", "claiming", "running"} /\ liveLapses < MaxLiveLapses
    /\ Landed(attempt[i]) /\ attempt[i] \notin lapsed
    /\ liveLapses' = liveLapses + 1
    /\ lapsed' = lapsed \cup {attempt[i]}
    /\ excused' = IF pc[i] = "settling" THEN excused ELSE excused \cup {attempt[i]}
    /\ UNCHANGED <<log, inflight, pc, attempt, chosen, reads, next, orphaned, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons>>

\* With StaysEnded FALSE, a keepalive that lands after the lapse revives the row.
Revive(i) ==
    /\ ~StaysEnded /\ pc[i] \in {"settling", "claiming", "running"}
    /\ attempt[i] \in lapsed
    /\ lapsed' = lapsed \ {attempt[i]}
    /\ UNCHANGED <<log, inflight, pc, attempt, chosen, reads, next, orphaned, cooled,
                   losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons,
                   liveLapses, excused>>

Land(f) == LandAt(f, Len(log) + 1)

\* A row filed late, ahead of rows that landed while its append was in flight,
\* as a row stamped before midnight is filed into the earlier day's partition.
\* With CommitOrder TRUE, storage order is the order of the state branch's
\* commits, each append being one commit, so a row's place is fixed when its
\* commit lands and LateFile never happens.
LateFile(f) ==
    /\ ~CommitOrder
    /\ lates < MaxLate
    /\ \E p \in f.issue+1..Len(log) : LandAt(f, p)

\* The condition is closed and nothing is left to do. Any other state with no
\* step is a deadlock, which TLC reports.
Done ==
    /\ Cleared(log) /\ inflight = {} /\ \A i \in Igors : pc[i] = "idle"
    /\ UNCHANGED vars

Step(i) == Start(i) \/ Settled(i) \/ Failed(i) \/ Claim(i) \/ Finish(i)

Next ==
    \/ Tick \/ Lapse \/ Done
    \/ \E f \in inflight : Land(f) \/ LateFile(f) \/ Lose(f)
    \/ \E i \in Igors : Step(i) \/ ClaimLost(i) \/ Abandon(i) \/ Crash(i)
                           \/ LiveLapse(i) \/ Revive(i)

Spec ==
    /\ Init /\ [][Next]_vars
    /\ WF_vars(Tick) /\ WF_vars(Lapse)
    /\ WF_vars(\E f \in inflight : Land(f))
    /\ \A i \in Igors : WF_vars(Step(i))

\* States that differ only in an idle Igor's last attempt, or in the number
\* its next attempt gets, behave alike.
StateView ==
    <<log, inflight, pc, orphaned, lapsed, cooled,
      [i \in Igors |-> IF pc[i] = "idle" THEN NoId ELSE attempt[i]],
      [i \in Igors |-> IF pc[i] = "idle" THEN NoItem ELSE chosen[i]],
      [i \in Igors |-> IF pc[i] = "idle" THEN NoId ELSE reads[i]],
      losses, lates, stales, crashes, claimLosses, rounds, nothings, abandons, liveLapses, excused>>

(* ---- Properties ------------------------------------------------------- *)

Active == {"appending", "settling", "failed", "claiming", "running"}

TypeOK ==
    /\ pc \in [Igors -> {"idle"} \cup Active]
    /\ cooled \in 0..Len(log)

\* Requirements *Exactly one Igor takes a due probe, decided by the log after
\* it writes* and *One Igor at a time takes a condition's probe item*: at most
\* one Igor is ever taking a probe item, leaving out one
\* whose row is excused. An Igor whose row lapsed while it reread is not left
\* out: requirement *A stale probe row lapses by a void row, not by its age*
\* keeps it from taking an item, and NoStaysEnded.cfg shows that without that rule it can. That at least one Igor takes the probe is DueProbed, below.
Taking == {i \in Igors : pc[i] \in {"claiming", "running"} /\ attempt[i] \notin excused}
ExactlyOneProbe == Cardinality(Taking) <= 1

\* Requirement *An Igor keeps its probe row alive until the row ends*: while
\* every working Igor's keepalives land, no working Igor's row lapses, and at
\* most one Igor takes a probe item, excused or not. Every safety
\* configuration with MaxLiveLapses = 0 checks it; negative/NoKeepalive.cfg,
\* where a working Igor's row lapses as it would without keepalives, shows it
\* fails then.
OnlyOneProbe == Cardinality({i \in Igors : pc[i] \in {"claiming", "running"}}) <= 1

\* Requirements *An Igor that bid for a probe and takes no item voids its
\* row*, with its scenario *A probe row nobody is taking does not hold the
\* scope*, and *An Igor that took a probe item and ends with no run row voids
\* its row*, with its scenario *A probe item whose worker cannot start voids
\* its row*. A row nobody works and nobody voided would hold the scope, so
\* these voids show up here as a rule on holding: a probe row holds the scope
\* only while its own Igor is between appending it and going idle, or its run
\* or void row is appended and not yet landed, or it is left to lapse because
\* its Igor died or its end was lost. It holds whenever every Void rule
\* constant is TRUE.
HeldOnlyByItsProbe ==
    LET d == Holder(log) IN
    d # 0 =>
        LET p == log[d] IN
        \/ p.id \in orphaned
        \/ \E i \in Igors : attempt[i] = p.id /\ pc[i] \in Active
        \/ \E f \in inflight : f.row.t \in {"void", "run"} /\ Ends(f.row, p)

\* Requirement *A probe row holds its scope until the reader reads its end*:
\* a probe row holds the scope for its key, for each reader, until that
\* reader's read shows it ended, even after a later occurrence lands. Here
\* every Igor reads the one log, so that is until the row ends. So no Igor takes a probe item while a probe row of an
\* earlier cooldown is unended, as that row's probe item may still be
\* running. ExactlyOneProbe cannot see such a row when its Igor is idle, as
\* a loser is while its void row is in flight; this property can. It holds with
\* KeyWide TRUE; NoKeyWide.cfg shows it fails without.
OneProbePerKey ==
    Taking # {} => Earlier(log) = {}

\* Requirement: A due probe is eventually taken; its scenario "A due probe is
\* taken". Once the cooldown has passed and the condition is not closed, some
\* Igor eventually runs the probe item,
\* or a probe's run row already on its way closes the condition, or meets it
\* again (out = "met") and so starts a new cooldown.
\* Stated from the cooldown rather than from Due, because a probe row nobody
\* works makes Due false and would leave the property true for a scope held
\* for good. Lost, late and stale appends and reads, a crash, a lost claim and
\* a probe item ended with no run row delay the probe, and never stop it.
Cooled == cooled = Last(log) /\ ~Cleared(log)
DueProbed == Cooled ~> ((\E i \in Igors : pc[i] = "running") \/ ~Cooled)
==============================================================================
