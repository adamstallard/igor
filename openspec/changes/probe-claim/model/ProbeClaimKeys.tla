---------------------------- MODULE ProbeClaimKeys ----------------------------
(***************************************************************************)
(* Igors whose items probe one or two conditions, bidding for the        *)
(* conditions' keys as the OpenSpec change `probe-claim` specifies.       *)
(*                                                                         *)
(* Two stuck conditions are open on one scope, keyed 1 and 2, and key 1  *)
(* sorts first. Each Igor's item probes a fixed set of the keys: the     *)
(* Igors in Both probe both, those in Only1 key 1, those in Only2 key 2. *)
(*                                                                         *)
(* ProbeClaim.tla checks the race for one key, with appends in flight,   *)
(* late, lost or stale. This model checks what that model cannot, the    *)
(* order in which an Igor bids for several keys, so it abstracts the     *)
(* rest: an append lands at once, a re-read sees the whole log, and      *)
(* nothing is lost or crashes. The log holds only probe rows that have   *)
(* not ended, in storage order: a void row or a run row ends a row by    *)
(* removing it, since an ended row never decides anything again.        *)
(*                                                                         *)
(* A key's probe is due while no row for it is in the log. An Igor reads *)
(* that every key its item probes is due, and later appends. With        *)
(* Ordered TRUE, as specified, it appends its row for the next key only  *)
(* once its row for the previous key decides, and voids its rows as soon *)
(* as one does not. With Ordered FALSE, it appends a row for every key,  *)
(* in any order, and then checks them all. A row decides when it is the  *)
(* first row for its key in the log.                                     *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS
    Both, Only1, Only2,  \* Igors by the keys their items probe, as model values
    MaxNothing,          \* probes whose run may observe nothing
    Ordered              \* bid for keys one at a time, in key order

Igors == Both \cup Only1 \cup Only2
KeysOf(i) == IF i \in Both THEN {1, 2} ELSE IF i \in Only1 THEN {1} ELSE {2}
Symmetry == Permutations(Both)

VARIABLES
    log,       \* unended probe rows, in storage order, each [igor, key]
    pc,        \* "idle", "ready", "bidding", "ahead", "losing", "won" or "running"
    nothings,  \* runs so far that observed nothing
    cleared    \* a probe's run cleared the conditions

vars == <<log, pc, nothings, cleared>>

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

\* An Igor reads every key its item probes as due.
Read(i) ==
    /\ pc[i] = "idle" /\ ~cleared
    /\ \A k \in KeysOf(i) : Due(k)
    /\ pc' = [pc EXCEPT ![i] = "ready"]
    /\ UNCHANGED <<log, nothings, cleared>>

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
    /\ UNCHANGED <<nothings, cleared>>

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
    /\ UNCHANGED <<log, nothings, cleared>>

\* A row of its own did not decide: it voids every row it appended.
Void(i) ==
    /\ pc[i] = "losing"
    /\ log' = Without(i)
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ UNCHANGED <<nothings, cleared>>

\* Its rows decided for every key its item probes: it takes the item.
Take(i) ==
    /\ pc[i] = "won"
    /\ pc' = [pc EXCEPT ![i] = "running"]
    /\ UNCHANGED <<log, nothings, cleared>>

\* Its run ends, and its run row ends its rows. The run clears the
\* conditions, or observes nothing and leaves them open.
Finish(i) ==
    /\ pc[i] = "running"
    /\ log' = Without(i)
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ \/ cleared' = TRUE /\ UNCHANGED nothings
       \/ nothings < MaxNothing /\ nothings' = nothings + 1 /\ UNCHANGED cleared

\* An Igor that has read the probe as due and appended nothing gives up once
\* the conditions clear.
Stand(i) ==
    /\ cleared /\ pc[i] = "ready"
    /\ pc' = [pc EXCEPT ![i] = "idle"]
    /\ UNCHANGED <<log, nothings, cleared>>

\* The conditions are cleared and every Igor is idle, so no row is left.
\* Any other state with no step is a deadlock, which TLC reports.
Done ==
    /\ cleared /\ \A i \in Igors : pc[i] = "idle"
    /\ UNCHANGED vars

Step(i) == Read(i) \/ Bid(i) \/ Check(i) \/ Void(i) \/ Take(i) \/ Finish(i) \/ Stand(i)

Next == Done \/ \E i \in Igors : Step(i)

Spec == Init /\ [][Next]_vars /\ \A i \in Igors : WF_vars(Step(i))

(* ---- Properties ------------------------------------------------------- *)

\* Requirements:
\*   - Exactly one Igor takes a due probe, decided by the log after it writes
\*   - An item that would probe several conditions bids for them one at a time
\* For each key, at most one Igor is taking an item that probes it.
OnePerKey ==
    \A k \in {1, 2} :
        Cardinality({i \in Igors : pc[i] = "running" /\ k \in KeysOf(i)}) <= 1

\* Requirement: A due probe is eventually taken; its scenario "A due probe is
\* taken", for items that probe several conditions. While the conditions are
\* open, some Igor eventually takes a probe item.
DueProbed == ~cleared ~> (cleared \/ \E i \in Igors : pc[i] = "running")
==============================================================================
