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
(* up and takes none; or, where the condition clears without a probe      *)
(* (ClearOther, below) while its append is under way, its row lands after *)
(* the clear and its Igor takes none (LandAfterClear). A bid takes an     *)
(* item only while no probe item of its own occurrence (one whose probe   *)
(* row names that occurrence) has a run row that met the condition or     *)
(* counted as clearing, leaving out the run rows of an item whose row     *)
(* lapsed or whose row a clear ended (RunsOf). That is the take rule an   *)
(* Igor's reread checks under the change's requirement "Exactly one Igor  *)
(* takes a due probe, decided by the log after it writes"; Take checks it *)
(* in the step that lands the row, standing for that reread. A probe item *)
(* ends with a run row or a void row, anywhere in storage order after its *)
(* probe row; the run row's run met the condition, counted as clearing or *)
(* observed nothing. A run or void row's occurrence is its probe row's;   *)
(* the occ field of those rows is unused.                                 *)
(*                                                                        *)
(* With ByName TRUE, as specified, a reader takes each probe row's        *)
(* cooldown from the occurrence it names. With ByName FALSE, it takes it  *)
(* from storage order: a probe row after the first meeting run row        *)
(* belongs to occurrence 1. The occurrence a probe row names is the truth *)
(* the reader's membership is checked against, so with ByName TRUE the    *)
(* property holds by definition, and what the model shows is that         *)
(* NoOccurrenceMember.cfg, with membership from storage order, fails it.  *)
(*                                                                        *)
(* It also checks the key-wide hold, the rule (the constant KeyWide) that *)
(* an unended probe row of an earlier cooldown holds the scope for its    *)
(* key. Two bids of occurrence 0 can both take items before either ends,  *)
(* as when a probe row accepted late at midnight lets a second item be    *)
(* taken, and one's meeting run row starts occurrence 1 while the other's *)
(* item still runs. With KeyWide TRUE, as specified, a bid of occurrence  *)
(* 1 takes an item only once every probe row of occurrence 0 has ended,   *)
(* and NoOverlapAcrossCooldowns checks that items of the two never run    *)
(* together. NoKeyWideMember.cfg, without the hold, fails it. A taken     *)
(* item's row may lapse while the item runs (Lapse, at most MaxLapses     *)
(* times), because its keepalives failed. Its row then holds nothing, so  *)
(* NoOverlapAcrossCooldowns leaves that item out, whatever its            *)
(* occurrence, and its run settles nothing and starts no occurrence.      *)
(*                                                                        *)
(* The condition may also clear without a probe while occurrence 0 is     *)
(* current (ClearOther, at most MaxClears times), as by a new             *)
(* discriminator; the clear writes no row. The model has one condition,   *)
(* so it checks only the part of the change's requirement "A clear        *)
(* without a probe ends only its condition's probe rows" that concerns a  *)
(* single condition. ProbeClaimKeys.tla checks the part for an item that  *)
(* probes several. Here the clear ends every unended probe row of         *)
(* occurrence 0.                                                          *)
(* Under the spec the rows that the runs of those rows' items write then  *)
(* count as an ordinary run's rows, not a probe's; the model departs from *)
(* that as follows. The condition may then reopen (Reopen). Under the     *)
(* spec a meeting run row of such a run may itself be what reopens the    *)
(* condition. The model instead starts occurrence 1 from a separate row   *)
(* that is no probe's, and lets none of those runs' rows start occurrence *)
(* 1 or settle occurrence 0. Starting occurrence 1 from a separate row    *)
(* changes only which row starts it, not when it may start, since Reopen  *)
(* may happen at any point after the clear. Letting those rows settle     *)
(* nothing loses nothing for occurrence 0: the clear has already ended    *)
(* its cooldown, so under the spec too they settle nothing there. The one *)
(* thing they could do as any run's rows, reopen the condition, is what   *)
(* the separate row stands for. Items whose rows the clear ended are left *)
(* out of NoOverlapAcrossCooldowns, since their running beside items of   *)
(* occurrence 1 is an overlap the decision record,                        *)
(* openspec/specs/stuck-conditions/decisions.md, allows. So in            *)
(* ProbeClaimMemberClear.cfg that invariant holds by construction once a  *)
(* clear happens: the clear puts every taken item of occurrence 0 in      *)
(* cleared, and Take bars occurrence 0 after a clear. The evidence that a *)
(* row the clear ended must stay ended after a reopen is ReopenedProbed:  *)
(* it holds in ProbeClaimMemberLivenessClear.cfg, although the items      *)
(* whose rows the clear ended may run on without end, and fails with      *)
(* ClearStaysEnded FALSE, as in NoClearStaysEndedMember.cfg, where such a *)
(* row holds the scope again once the condition reopens. A bid of         *)
(* occurrence 0 still bidding at the clear, standing for an Igor whose    *)
(* append was under way, may land its probe row after the clear, anywhere *)
(* in storage order (LandAfterClear). Its Igor takes no item, and the row *)
(* counts as ended by the clear, as the spec says of a row that lands     *)
(* after it. Its void row may land later, anywhere after the probe row    *)
(* (VoidLate), but need not, since LiveSpec gives VoidLate no fairness.   *)
(* So such a row can stay without a void row while the reopened probe is  *)
(* due, and ReopenedProbed also checks that it does not hold that probe   *)
(* back.                                                                  *)
(*                                                                        *)
(* Until some row in the log carries the new discriminator, the clear     *)
(* holds only while the scope yields it. The step Restore, taken at most  *)
(* MaxRestores times, has the old discriminator come back first, which    *)
(* undoes the clear. Reopen's row carries the new discriminator, so no    *)
(* Restore follows a Reopen. With RestoreHolds TRUE, as "A clear no row   *)
(* records lasts as long as its discriminator" specifies, a probe row the *)
(* clear had ended is then read as if there had been no clear: it holds   *)
(* the scope until its run row, void row or lapse, and its item is in     *)
(* NoOverlapAcrossCooldowns again. With RestoreHolds FALSE that probe row *)
(* stays ended though its item still runs, and in                         *)
(* NoRestoreHoldsMember.cfg an item of occurrence 1 is taken beside that  *)
(* item.                                                                  *)
(*                                                                        *)
(* The step Undo, taken at most MaxUndos times, files a row late at       *)
(* midnight ahead of the row that opened the condition, so that           *)
(* occurrence 0 counts in no cooldown. Each probe row of occurrence 0     *)
(* with no run or void row in the log has then ended, and no bid of       *)
(* occurrence 0 takes an item. A run row that lands later becomes its     *)
(* probe row's end, as "A run row or a void row ends a probe row,         *)
(* whichever is first" specifies. Where it met the condition it starts    *)
(* occurrence 1, which here models the condition opening at that row.     *)
(* Undo and ClearOther do not both happen in one path.                    *)
(*                                                                        *)
(* LogDecides says whether an Igor forgets what an earlier read showed.   *)
(* readEnded holds the bids whose probe rows an Igor reading at the Undo  *)
(* found ended. With LogDecides FALSE that Igor keeps to that reading,    *)
(* and takes a run row landing later for one of those bids as settling    *)
(* nothing. An Igor that first reads the log after that takes the same    *)
(* run row as the probe row's end. ReadersAgree says the two Igors agree. *)
(* With LogDecides TRUE, as specified, it holds by construction; the      *)
(* evidence is that it fails in NoLogDecidesMember.cfg. An item whose row *)
(* an Undo ended is left out of NoOverlapAcrossCooldowns, an overlap the  *)
(* decision record allows.                                                *)
(*                                                                        *)
(* Beyond these properties, the model has no judgement rows, and          *)
(* leaves out which probe row decides. Two meeting run rows of occurrence *)
(* 0 can both land, but a probe row's occ is the number 0 or 1, not the   *)
(* id of a row. So the model cannot express a probe row naming one        *)
(* meeting run row or the other, and assumes, without checking, that a    *)
(* probe row naming either counts in occurrence 1's cooldown.             *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Probes,   \* the bids, as model values
    Late,     \* the bids that read occurrence 1; the rest read occurrence 0
    ByName,   \* a probe row's cooldown is the occurrence it names
    KeyWide,  \* an unended probe row of an earlier cooldown holds the scope
    MaxLapses, \* rows that lapse while their item still runs
    MaxClears, \* clears without a probe, each writing no row
    ClearStaysEnded, \* a row a clear ended stays ended though the condition reopens
    MaxRestores, \* 1 where the old discriminator may return before any row records the clear
    RestoreHolds, \* a row such an undone clear had ended holds the scope again
    MaxUndos,    \* 1 where a row filed late may leave occurrence 0 in no cooldown
    LogDecides   \* the log alone decides a probe row's end, not an earlier read

ASSUME Late \subseteq Probes

Occs == {0, 1}
Outs == {"met", "clear", "nothing", "void"}
Occ(p) == IF p \in Late THEN 1 ELSE 0

VARIABLES
    log,      \* rows in storage order
    pc,       \* each bid: "idle" (not begun), "bidding", "taken", "ended", "landed" (its row
              \* landed after a clear without a probe, its void still to land) or "none"
              \* (given up, or a landed row voided)
    lapsed,   \* bids whose row lapsed while their item still ran
    cleared,  \* bids whose row a clear without a probe ended
    clears,   \* clears without a probe so far
    reopened, \* whether the condition reopened after such a clear
    restored, \* whether the old discriminator came back and undid the clear
    undone,   \* whether occurrence 0 has come to count in no cooldown
    readEnded \* bids whose rows a read at the Undo showed ended

vars == <<log, pc, lapsed, cleared, clears, reopened, restored, undone, readEnded>>
\* The variables only Restore and Undo change.
undoing == <<restored, undone, readEnded>>

Row(t, id, out, occ) == [t |-> t, id |-> id, out |-> out, occ |-> occ]
Insert(lg, k, r) == SubSeq(lg, 1, k-1) \o <<r>> \o SubSeq(lg, k, Len(lg))

(* ---- Reading the log -------------------------------------------------- *)

Idx(lg, t) == {k \in 1..Len(lg) : lg[k].t = t}
Min(S) == CHOOSE m \in S : \A n \in S : m <= n
ProbeAt(lg, p) == CHOOSE k \in Idx(lg, "probe") : lg[k].id = p
\* The occurrence a probe row names.
Named(lg, p) == lg[ProbeAt(lg, p)].occ
\* The bids whose row a clear without a probe ended, none once that clear is undone.
ClearedNow == IF restored THEN {} ELSE cleared
\* The meeting run rows of occurrence 0's probe items; the first starts occurrence 1.
Starts(lg) == {k \in Idx(lg, "run") : lg[k].out = "met" /\ Named(lg, lg[k].id) = 0
                                     /\ lg[k].id \notin lapsed \cup ClearedNow}
\* The condition has cleared without a probe and not yet reopened.
ClearOpen == clears > 0 /\ ~reopened /\ ~restored
Started(lg) == Starts(lg) # {} \/ reopened

\* The cooldown a reader takes a probe row to belong to.
ReaderOcc(lg, k) ==
    IF ByName THEN lg[k].occ
    ELSE IF Started(lg) /\ k > Min(Starts(lg)) THEN 1 ELSE 0

Members(lg, o) == {lg[k].id : k \in {j \in Idx(lg, "probe") : ReaderOcc(lg, j) = o}}
TrueMembers(lg, o) == {lg[k].id : k \in {j \in Idx(lg, "probe") : lg[j].occ = o}}

\* A row a clear ended stays ended; with ClearStaysEnded FALSE it ends only until
\* the condition reopens.
ClearEnded(p) == p \in cleared /\ (ClearStaysEnded \/ ~reopened)
                 /\ (RestoreHolds => ~restored)
Ended(lg, p) == p \in lapsed \/ ClearEnded(p) \/ (undone /\ Occ(p) = 0)
                \/ \E k \in 1..Len(lg) : lg[k].t \in {"run", "void"} /\ lg[k].id = p
\* The run rows that can settle the cooldown S belongs to: no lapsed row's, and
\* none of a row a clear ended, since the spec counts its run's rows as an
\* ordinary run's, which this model leaves out.
RunsOf(lg, S) == {k \in Idx(lg, "run") : lg[k].id \in S \ (lapsed \cup ClearedNow)}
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
    /\ lapsed = {}
    /\ cleared = {}
    /\ clears = 0
    /\ reopened = FALSE
    /\ restored = FALSE
    /\ undone = FALSE
    /\ readEnded = {}

\* A bid that reads occurrence 1 begins once that occurrence has started.
Begin(p) ==
    /\ pc[p] = "idle"
    /\ Started(log)
    /\ pc' = [pc EXCEPT ![p] = "bidding"]
    /\ UNCHANGED <<log, lapsed, cleared, clears, reopened, undoing>>

\* Whether every landed probe row of a cooldown before occurrence o has ended.
EarlierEnded(lg, o) == \A k \in Idx(lg, "probe") : lg[k].occ < o => Ended(lg, lg[k].id)

\* The bid's probe row lands anywhere in storage order and its Igor takes an
\* item, provided no run row of its own occurrence has met the condition or
\* counted as clearing and, with KeyWide, every probe row of an earlier
\* cooldown has ended. A bid of occurrence 0 takes no item in two cases:
\* the condition has cleared without a probe and the clear is not undone, or
\* occurrence 0 counts in no cooldown. No probe of it is then due.
Take(p) ==
    /\ pc[p] = "bidding"
    /\ Occ(p) = 0 => (clears = 0 \/ restored) /\ ~undone
    /\ ~\E k \in RunsOf(log, TrueMembers(log, Occ(p))) : log[k].out \in {"met", "clear"}
    /\ KeyWide => EarlierEnded(log, Occ(p))
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", Occ(p)))
    /\ pc' = [pc EXCEPT ![p] = "taken"]
    /\ UNCHANGED <<lapsed, cleared, clears, reopened, undoing>>

\* A bid of occurrence 0 whose append was under way at a clear without a probe
\* lands its probe row after the clear, anywhere in storage order. Its Igor
\* takes no item, and the row counts as ended by the clear (cleared), as the
\* spec ends a row that lands after the clear.
LandAfterClear(p) ==
    /\ pc[p] = "bidding" /\ Occ(p) = 0 /\ clears > 0 /\ ~restored
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("probe", p, "none", 0))
    /\ pc' = [pc EXCEPT ![p] = "landed"]
    /\ cleared' = cleared \cup {p}
    /\ UNCHANGED <<lapsed, clears, reopened, undoing>>

\* The void row of a probe row that LandAfterClear landed, anywhere in storage order
\* after that probe row. It need not land: LiveSpec gives this step no fairness.
VoidLate(p) ==
    /\ pc[p] = "landed"
    /\ \E k \in (ProbeAt(log, p) + 1)..(Len(log) + 1) :
         log' = Insert(log, k, Row("void", p, "none", 0))
    /\ pc' = [pc EXCEPT ![p] = "none"]
    /\ UNCHANGED <<lapsed, cleared, clears, reopened, undoing>>

GiveUp(p) ==
    /\ pc[p] = "bidding"
    /\ pc' = [pc EXCEPT ![p] = "none"]
    /\ UNCHANGED <<log, lapsed, cleared, clears, reopened, undoing>>

\* A probe item ends with a row anywhere in storage order after its probe row.
End(p) ==
    /\ pc[p] = "taken"
    /\ \E out \in Outs, k \in (ProbeAt(log, p) + 1)..(Len(log) + 1) :
         log' = Insert(log, k, IF out = "void" THEN Row("void", p, "none", Occ(p))
                                              ELSE Row("run", p, out, Occ(p)))
    /\ pc' = [pc EXCEPT ![p] = "ended"]
    /\ UNCHANGED <<lapsed, cleared, clears, reopened, undoing>>

\* A taken item's keepalives fail for the lapse bound: its row lapses and the
\* item goes on.
Lapse(p) ==
    /\ pc[p] = "taken" /\ p \notin lapsed
    /\ Cardinality(lapsed) < MaxLapses
    /\ lapsed' = lapsed \cup {p}
    /\ UNCHANGED <<log, pc, cleared, clears, reopened, undoing>>

\* The condition clears without a probe while occurrence 0 is current and open,
\* writing no row, and ends every unended probe row of occurrence 0.
ClearOther ==
    /\ clears < MaxClears /\ ~undone
    /\ ~Started(log)
    /\ ~\E k \in RunsOf(log, TrueMembers(log, 0)) : log[k].out \in {"met", "clear"}
    /\ clears' = clears + 1
    /\ cleared' = cleared \cup {p \in Probes : pc[p] = "taken" /\ ~Ended(log, p)}
    /\ UNCHANGED <<log, pc, lapsed, reopened, undoing>>

\* The condition reopens after a clear without a probe: occurrence 1 starts, from
\* a row that is no probe's, anywhere in storage order.
Reopen ==
    /\ ClearOpen
    /\ reopened' = TRUE
    /\ \E k \in 1..Len(log)+1 : log' = Insert(log, k, Row("open", "none", "none", 1))
    /\ UNCHANGED <<pc, lapsed, cleared, clears, undoing>>

\* The old discriminator comes back before any row carries the new one: the
\* clear is undone, and the condition is open again as the log shows it.
Restore ==
    /\ ClearOpen /\ MaxRestores > 0
    /\ restored' = TRUE
    /\ UNCHANGED <<log, pc, lapsed, cleared, clears, reopened, undone, readEnded>>

\* A row filed late ahead of the row that opened the condition leaves
\* occurrence 0 in no cooldown. An Igor that reads the log now finds that each
\* taken item's probe row has ended, where no run or void row names it.
Undo ==
    /\ MaxUndos > 0 /\ ~undone /\ clears = 0
    /\ undone' = TRUE
    /\ readEnded' = {p \in Probes : Occ(p) = 0 /\ pc[p] = "taken" /\ ~Ended(log, p)}
    /\ UNCHANGED <<log, pc, lapsed, cleared, clears, reopened, restored>>

Done ==
    /\ \A p \in Probes : pc[p] \in {"ended", "none", "idle"}
    /\ UNCHANGED vars

Next == Done \/ ClearOther \/ Reopen \/ Restore \/ Undo
        \/ \E p \in Probes : Begin(p) \/ Take(p) \/ GiveUp(p) \/ End(p) \/ Lapse(p)
                           \/ LandAfterClear(p) \/ VoidLate(p)

Spec == Init /\ [][Next]_vars

\* For ReopenedProbed: a bid of occurrence 1 begins and takes its item once it
\* can. Nothing else is fair, so an item whose row the clear ended may run on
\* without end.
LiveSpec == Spec /\ \A p \in Late : WF_vars(Begin(p)) /\ WF_vars(Take(p))

(* ---- Properties ------------------------------------------------------- *)

TypeOK ==
    /\ pc \in [Probes -> {"idle", "bidding", "taken", "ended", "landed", "none"}]
    /\ cleared \subseteq Probes /\ clears \in 0..MaxClears /\ reopened \in BOOLEAN
    /\ restored \in BOOLEAN /\ undone \in BOOLEAN /\ readEnded \subseteq Probes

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

\* Requirement *A probe row holds its scope until the reader reads its end*:
\* a probe row holds the scope for its key, for each reader, until that
\* reader's read shows it ended, even after a later occurrence lands. Here
\* every Igor reads the one log, so the hold lasts until the row ends. Two probe items of occurrence 0 may run together, as they
\* would if a probe row accepted late at midnight let a second item be taken,
\* and one's meeting run row then starts occurrence 1 while the other
\* still runs. No probe item of occurrence 1 runs at the same time as one of
\* occurrence 0. This leaves out three kinds of item, the overlaps the decision
\* record allows: one of either occurrence whose row lapsed; one of either
\* occurrence whose row was ended by a clear without a probe that was not
\* undone; and any item of occurrence 0 once that occurrence counts in no
\* cooldown.
\* NoKeyWideMember.cfg shows that without the hold an item of occurrence 1 does
\* run beside one of occurrence 0.
UndoneNow == IF undone THEN {p \in Probes : Occ(p) = 0} ELSE {}
NoOverlapAcrossCooldowns ==
    \A p, q \in Probes \ (lapsed \cup ClearedNow \cup UndoneNow) :
        pc[p] = "taken" /\ pc[q] = "taken" => Occ(p) = Occ(q)

\* Requirement "A clear without a probe ends only its condition's probe rows", the
\* part this one-condition model checks, with its scenario "A probe row ended by a clear stays ended when its condition
\* reopens": once the condition reopens after a clear without a probe, the
\* reopened condition's probe is taken (or its bid given up), however long an
\* item whose row the clear ended runs on. NoClearStaysEndedMember.cfg, where
\* such a row holds again on reopen, fails it.
ReopenedProbed ==
    reopened ~> \A p \in Late : pc[p] \in {"taken", "ended", "none"}

\* Requirement "A run row or a void row ends a probe row, whichever is first",
\* with its scenario "A run row that lands after another end was read is the
\* end". Two Igors agree on whether a run row in the log is its probe row's end:
\* one that read the probe row as ended before the run row landed, and one that
\* first reads the log afterwards. It holds by construction with
\* LogDecides TRUE; NoLogDecidesMember.cfg shows what it rules out.
IsEndToEarlierReader(p) == LogDecides \/ p \notin readEnded
IsEndToFreshReader(p) == p \notin lapsed
RunOf(k) == log[k].id
ReadersAgree ==
    \A k \in Idx(log, "run") :
        RunOf(k) \in lapsed \/ (IsEndToEarlierReader(RunOf(k)) = IsEndToFreshReader(RunOf(k)))
==============================================================================
