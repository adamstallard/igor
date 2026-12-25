---------------------------- MODULE ProbeClaimKeys ----------------------------
(***************************************************************************)
(* Igors whose items probe one or two conditions, bidding for the        *)
(* conditions' keys as the OpenSpec change `probe-claim` specifies.      *)
(*                                                                       *)
(* Two stuck conditions are open on one scope, keyed 1 and 2, and key 1  *)
(* sorts first. Each Igor's item probes a fixed set of the keys: the     *)
(* Igors in Both probe both, those in Only1 key 1, those in Only2 key 2. *)
(*                                                                       *)
(* ProbeClaim.tla checks the race for one key, with appends in flight,   *)
(* late, lost or stale. This model checks what that model cannot, the    *)
(* order in which an Igor bids for several keys, and a clear of one      *)
(* key's condition while another's stays open, so it abstracts the rest: *)
(* an append lands at once, a re-read sees the whole log, and nothing is *)
(* lost or crashes. The log holds only probe rows that have not ended,   *)
(* in storage order: a void row, a run row or a clear without a probe    *)
(* ends a row by removing it, since an ended row never decides anything  *)
(* again.                                                                *)
(*                                                                       *)
(* A key's probe is due while no row for it is in the log. An Igor reads *)
(* that every key its item probes is due, and later appends. With        *)
(* Ordered TRUE, as specified, it appends its row for the next key only  *)
(* once its row for the previous key decides, and voids its rows as soon *)
(* as one does not. With Ordered FALSE, it appends a row for every key,  *)
(* in any order, and then checks them all. A row decides when it is the  *)
(* first row for its key in the log.                                     *)
(*                                                                       *)
(* Key 1's condition may also clear without a probe (ClearOther, at most *)
(* MaxOtherClears times), as by a new discriminator, writing no row,     *)
(* while key 2's condition stays open. The model has no reopen step: it  *)
(* takes key 1's condition as reopened the moment it clears, the         *)
(* earliest a reopen can come, so key 1's probe is at once due again. As *)
(* the change specifies in "A clear without a probe ends only its        *)
(* condition's probe rows", with PerCondition TRUE the clear ends the    *)
(* probe rows for key 1 alone. A running item that probes both keys      *)
(* keeps its row for key 2, and its run row ends that row when Finish    *)
(* removes every row of its Igor still in the log. That the run row also *)
(* counts in key 2's cooldown is not checked here, since this model has  *)
(* no cooldowns. By the rule in "Every row of a probe item's run names   *)
(* its probe rows" a run row names every probe row of its item. By "A    *)
(* run row settles only as its probe row's end" the run row counts in a  *)
(* probe row's cooldown only where it is that probe row's end. The       *)
(* item's row for key 1 stays ended: an Igor appends rows only before it *)
(* takes its item, so nothing brings it back. The item's run may then go *)
(* on beside another item that probes the reopened key 1: the decision   *)
(* record, openspec/specs/stuck-conditions/decisions.md, allows that     *)
(* overlap. So OnePerKey, which allows at most one running item per key, *)
(* leaves out, for key 1 only, a running item whose key-1 row the clear  *)
(* ended; only key 1 ever clears without a probe here. With PerCondition *)
(* FALSE, as in NoPerConditionKeys.cfg, the clear ends every row of each *)
(* Igor that holds a row for key 1 at the clear, key 2's included, so    *)
(* key 2's probe falls due while that item still probes it, and TLC      *)
(* finds a trace where another Igor takes key 2 beside it.               *)
(*                                                                       *)
(* ClearOther happens only while some Igor's item runs with a row for    *)
(* key 1, the case the rule is about, and while no Igor is between       *)
(* reading the probe as due and taking its item. That leaves out an Igor *)
(* partway through bidding at the clear; ProbeClaimMember.tla checks the *)
(* one-condition form of that case, a row landing after a clear, and     *)
(* this model does not check it for several keys. The run of an item     *)
(* whose key-1 row the clear ended settles nothing here when it ends,    *)
(* for either key, whereas under the spec its rows count for key 1 as    *)
(* any run's and its run row counts in key 2's cooldown. Letting it      *)
(* clear the conditions would let DueProbed hold by that clear while the *)
(* reopened key 1's probe was never taken, so only a run whose key-1 row *)
(* no clear ended may clear the conditions.                              *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Both, Only1, Only2,  \* Igors by the keys their items probe, as model values
    MaxNothing,          \* probes whose run may observe nothing
    Ordered,             \* bid for keys one at a time, in key order
    MaxOtherClears,      \* the most clears of key 1's condition without a probe
    PerCondition         \* such a clear ends key 1's probe rows alone

Igors == Both \cup Only1 \cup Only2
KeysOf(i) == IF i \in Both THEN {1, 2} ELSE IF i \in Only1 THEN {1} ELSE {2}
Symmetry == Permutations(Both)

VARIABLES
    log,       \* unended probe rows, in storage order, each [igor, key]
    pc,        \* "idle", "ready", "bidding", "ahead", "losing", "won" or "running"
    nothings,  \* runs so far that observed nothing
    cleared,   \* a probe's run cleared the conditions
    others,    \* clears of key 1's condition without a probe so far
    clearEnded \* running Igors whose key-1 row such a clear ended

vars == <<log, pc, nothings, cleared, others, clearEnded>>

RowsFor(k) == {n \in 1..Len(log) : log[n].key = k}
Due(k) == RowsFor(k) = {}
Mine(i) == {n \in 1..Len(log) : log[n].igor = i}
KeysBid(i) == {log[n].key : n \in Mine(i)}
\* Whether i's row decides key k: it is the first row for k.
Decides(i, k) ==
    /\ RowsFor(k) # {}
    /\ LET first == CHOOSE n \in RowsFor(k) : \A m \in RowsFor(k) : n <= m
       IN log[first].igor = i
Min(S) == CHOOSE m \in S : \A n \in S : m <= n
\* The log without i's rows, as its void rows or its run row leave it.
Without(i) == SelectSeq(log, LAMBDA r : r.igor # i)

Init ==
    /\ log = << >>
    /\ pc = [i \in Igors |-> "idle"]
    /\ nothings = 0
    /\ cleared = FALSE
    /\ others = 0
    /\ clearEnded = {}

\* An Igor reads every key its item probes as due.
Read(i) ==
    /\ pc[i] = "idle" /\ ~cleared
    /\ \A k \in KeysOf(i) : Due(k)
    /\ pc' = [pc EXCEPT ![i] = "ready"]
    /\ UNCHANGED <<log, nothings, cleared, others, clearEnded>>

\* It appends its next row: the first key it has not bid for, or with
\* Ordered FALSE any such key. With Ordered TRUE it appends only from
\* "ready" or once a check has found every row so far deciding.
Bid(i) ==
    /\ pc[i] \in IF Ordered THEN {"ready", "ahead"} ELSE {"ready", "bidding"}
    /\ KeysBid(i) # KeysOf(i)
    /\ \E k \in KeysOf(i) \ KeysBid(i) :
         /\ Ordered => k = Min(KeysOf(i) \ KeysBid(i))
         /\ log' = Append(log, [igor |-> i, key |-> k])
    /\ pc' = [pc EXCEPT ![i] = "bidding"]
    /\ UNCHANGED <<nothings, cleared, others, clearEnded>>

\* It reads the log again and judges its rows from that one read, after each
\* append or, with Ordered FALSE, once it has bid for every key: it has
\* won every key, has won so far and bids on, or voids.
Check(i) ==
    /\ pc[i] = "bidding"
    /\ Ordered \/ KeysBid(i) = KeysOf(i)
    /\ pc' = [pc EXCEPT ![i] =
            IF \E k \in KeysBid(i) : ~Decides(i, k) THEN "losing"
            ELSE IF KeysBid(i) = KeysOf(i) THEN "won"
            ELSE "ahead"]
    /\ UNCHANGED <<log, nothings, cleared, others, clearEnded>>

\* A row of its own did not decide: it voids every row it appended.
Void(i) ==
    /\ pc[i] = "losing"
    /\ log' = Without(i)
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ UNCHANGED <<nothings, cleared, others, clearEnded>>

\* Its rows decided for every key its item probes: it takes the item.
Take(i) ==
    /\ pc[i] = "won"
    /\ pc' = [pc EXCEPT ![i] = "running"]
    /\ UNCHANGED <<log, nothings, cleared, others, clearEnded>>

\* Its run ends, and its run row ends its rows. The run clears the
\* conditions, or observes nothing and leaves them open; a run settles
\* nothing where its key-1 row had been ended by a clear without a probe.
Finish(i) ==
    /\ pc[i] = "running"
    /\ log' = Without(i)
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ clearEnded' = clearEnded \ {i}
    /\ UNCHANGED others
    /\ IF i \in clearEnded THEN UNCHANGED <<cleared, nothings>>
       ELSE \/ cleared' = TRUE /\ UNCHANGED nothings
            \/ nothings < MaxNothing /\ nothings' = nothings + 1 /\ UNCHANGED cleared

\* Key 1's condition clears without a probe, writing no row, while some Igor's
\* running item has a row for key 1 and no Igor is between reading the probe
\* as due and taking its item. With PerCondition it ends key 1's rows; without
\* it, every row of an Igor that has a row for key 1.
HasRow(i, k) == \E n \in Mine(i) : log[n].key = k
ClearOther ==
    /\ others < MaxOtherClears /\ ~cleared
    /\ \A i \in Igors : pc[i] \in {"idle", "running"}
    /\ \E i \in Igors : HasRow(i, 1)
    /\ log' = IF PerCondition THEN SelectSeq(log, LAMBDA r : r.key # 1)
              ELSE SelectSeq(log, LAMBDA r : ~HasRow(r.igor, 1))
    /\ clearEnded' = clearEnded \cup {i \in Igors : HasRow(i, 1)}
    /\ others' = others + 1
    /\ UNCHANGED <<pc, nothings, cleared>>

\* An Igor that has read the probe as due and appended nothing gives up once
\* the conditions clear.
Stand(i) ==
    /\ cleared /\ pc[i] = "ready"
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ UNCHANGED <<log, nothings, cleared, others, clearEnded>>

\* The conditions are cleared and every Igor is idle, so no row is left.
\* Any other state with no step is a deadlock, which TLC reports.
Done ==
    /\ cleared /\ \A i \in Igors : pc[i] = "idle"
    /\ UNCHANGED vars

Step(i) == Read(i) \/ Bid(i) \/ Check(i) \/ Void(i) \/ Take(i) \/ Finish(i) \/ Stand(i)

Next == Done \/ ClearOther \/ \E i \in Igors : Step(i)

Spec == Init /\ [][Next]_vars /\ \A i \in Igors : WF_vars(Step(i))

(* ---- Properties ------------------------------------------------------- *)

\* Requirements:
\*   - Exactly one Igor takes a due probe, decided by the log after it writes
\*   - One Igor at a time takes a condition's probe item
\*   - An item that would probe several conditions bids for them one at a time
\*   - A clear without a probe ends only its condition's probe rows
\* For each key, at most one Igor is running an item that probes it, leaving
\* out for key 1 an item whose key-1 row a clear without a probe ended.
OnePerKey ==
    \A k \in {1, 2} :
        Cardinality({i \in Igors : pc[i] = "running" /\ k \in KeysOf(i)
                                   /\ ~(k = 1 /\ i \in clearEnded)}) <= 1

\* Requirement: A clear without a probe ends only its condition's probe rows. A
\* running item that probes key 2 still holds its row for key 2, which its run
\* row will end. Its row for key 1 stays ended once a clear without a probe has
\* ended it. Neither the run row's ending of the key-2 row nor its counting in key
\* 2's cooldown is checked here.
PerConditionClear ==
    \A i \in Igors : pc[i] = "running" =>
        /\ 2 \in KeysOf(i) => HasRow(i, 2)
        /\ i \in clearEnded => ~HasRow(i, 1)

\* Requirement: A due probe is eventually taken; its scenario "A due probe is
\* taken", for items that probe several conditions. While the conditions are
\* open, some Igor eventually takes a probe item.
DueProbed == ~cleared ~> (cleared \/ \E i \in Igors : pc[i] = "running")
==============================================================================
