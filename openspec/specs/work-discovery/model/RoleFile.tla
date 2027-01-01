------------------------------ MODULE RoleFile ------------------------------
(* Two processes of one role, such as `igor run` beside `igor serve`, save *)
(* one source's watermark and carried candidates in the role's file,       *)
(* `discovery/<role>.json`. A cycle reads the file, searches the source,   *)
(* gets an answer about each item it offers triage, and saves. A save      *)
(* reads the file again, applies the cycle's own changes to it, and lands  *)
(* only if nobody has written the file since that read. Otherwise it       *)
(* starts over or gives up.                                                *)
(*                                                                         *)
(* Left out: items that share an update time, where a single process that  *)
(* decides about one of them can already drop the rest; and items that     *)
(* stop matching the query.                                                *)
EXTENDS Integers, FiniteSets, TLC

CONSTANTS
    Procs,        \* the processes of the role
    Items,        \* a set of integers; item i is first updated at time i
    MaxTime,      \* no item is edited after this time
    Cycles,       \* the cycles each process runs
    MaxCarried,   \* the most candidates the file carries
    LookBack,     \* a first run offers the items updated after this time
    RefuseUnread  \* a cycle that fails to read the file writes nothing

VARIABLES
    file,     \* [mark, carried, version]; version stands for the file's sha
    updated,  \* when each item was last updated
    now,
    settled,  \* items whose current version some cycle decided about, or
              \* reported that it stopped carrying
    proc      \* each process's cycle

vars == <<file, updated, now, settled, proc>>

NoMark == -1
Floor(mark) == IF mark = NoMark THEN LookBack ELSE mark
Empty(version) == [mark |-> NoMark, carried |-> {}, version |-> version]

Idle(left) == [at |-> "idle", left |-> left, mark |-> NoMark, carried |-> {},
               polled |-> FALSE, seen |-> [i \in Items |-> 0],
               answer |-> [i \in {} |-> "decided"], base |-> Empty(0)]

Max(S) == CHOOSE x \in S : \A y \in S : y <= x
Min(S) == CHOOSE x \in S : \A y \in S : x <= y

Processes == Permutations(Procs)

Init ==
    /\ file \in {[mark |-> 0, carried |-> {}, version |-> 0], Empty(0)}
    /\ updated = [i \in Items |-> i]
    /\ now = Max(Items)
    \* A first run leaves the items from before its look-back.
    /\ settled = {i \in Items : file.mark = NoMark /\ i <= LookBack}
    /\ proc = [p \in Procs |-> Idle(Cycles)]

Edit(i) ==
    /\ now < MaxTime
    /\ now' = now + 1
    /\ updated' = [updated EXCEPT ![i] = now + 1]
    /\ settled' = settled \ {i}
    /\ UNCHANGED <<file, proc>>

\* A cycle whose first read of the file fails saves nothing, so it is left out.
\* Without RefuseUnread, it takes the file to be empty.
Begin(p) ==
    /\ proc[p].at = "idle" /\ proc[p].left > 0
    /\ \E read \in IF RefuseUnread THEN {file} ELSE {file, Empty(0)} :
         proc' = [proc EXCEPT ![p].at = "searching", ![p].mark = read.mark,
                  ![p].carried = read.carried]
    /\ UNCHANGED <<file, updated, now, settled>>

\* Where the search fails, the cycle still saves, for the role's other sources.
Search(p) ==
    /\ proc[p].at = "searching"
    /\ \/ proc' = [proc EXCEPT ![p].at = "asking", ![p].polled = TRUE, ![p].seen = updated]
       \/ proc' = [proc EXCEPT ![p].at = "saving"]
    /\ UNCHANGED <<file, updated, now, settled>>

Offered(c) == {i \in Items : c.seen[i] > Floor(c.mark) \/ i \in c.carried}

\* "waiting" is an item triage chose and the cycle did not take, or one it
\* made no triage call about.
Ask(p) ==
    LET c == proc[p] IN
    /\ c.at = "asking"
    /\ \E answer \in [Offered(c) -> {"decided", "failed", "waiting"}] :
         /\ proc' = [proc EXCEPT ![p].at = "saving", ![p].answer = answer]
         /\ settled' = settled \cup
              {i \in DOMAIN answer : answer[i] = "decided" /\ c.seen[i] = updated[i]}
    /\ UNCHANGED <<file, updated, now>>

End(p) == [proc EXCEPT ![p] = Idle(proc[p].left - 1)]

\* The save's own read of the file. If it fails, the cycle ends, or, without
\* RefuseUnread, goes on as though the file were empty.
Reread(p) ==
    /\ proc[p].at = "saving"
    /\ \/ proc' = [proc EXCEPT ![p].at = "writing", ![p].base = file]
       \/ proc' = IF RefuseUnread THEN End(p)
                  ELSE [proc EXCEPT ![p].at = "writing", ![p].base = Empty(file.version)]
    /\ UNCHANGED <<file, updated, now, settled>>

Was(c, a) == {i \in DOMAIN c.answer : c.answer[i] = a}

\* The items that may keep the watermark below them or start to be carried.
\* An item the file already carries stays carried, so it does neither. An item
\* that was carried when the cycle began, and no longer is, counts only if it
\* is above the file's watermark: below it, another process decided about it.
Open(c) == {i \in Items \ c.base.carried :
              c.seen[i] > Floor(c.mark) \/ (i \in c.carried /\ c.seen[i] > c.base.mark)}

NewMark(c) ==
    LET newestDecided == Max({0} \cup {c.seen[i] : i \in Was(c, "decided")})
        holding == (Open(c) \cap Was(c, "waiting"))
                   \cup {i \in Open(c) \cap Was(c, "failed") : c.seen[i] > newestDecided}
        newest == Max({Floor(c.mark)} \cup {c.seen[i] : i \in Items})
    IN Min({newest} \cup {c.seen[i] - 1 : i \in holding})

Write(p) ==
    LET c == proc[p]
        mark == IF c.polled THEN NewMark(c) ELSE c.base.mark
        carry == (c.base.carried \ Was(c, "decided"))
                 \cup {i \in Open(c) \cap Was(c, "failed") : c.seen[i] <= mark}
    IN
    /\ c.at = "writing"
    /\ IF file.version = c.base.version
         THEN \E kept \in SUBSET carry :
                /\ Cardinality(kept) =
                     IF Cardinality(carry) <= MaxCarried THEN Cardinality(carry) ELSE MaxCarried
                /\ file' = [mark |-> mark, carried |-> kept, version |-> file.version + 1]
                /\ settled' = settled \cup {i \in carry \ kept : c.seen[i] = updated[i]}
                /\ proc' = End(p)
         ELSE /\ \/ proc' = [proc EXCEPT ![p].at = "saving"]
                 \/ proc' = End(p)
              /\ UNCHANGED <<file, settled>>
    /\ UNCHANGED <<updated, now>>

Next ==
    \/ \E i \in Items : Edit(i)
    \/ \E p \in Procs : Begin(p) \/ Search(p) \/ Ask(p) \/ Reread(p) \/ Write(p)

Spec == Init /\ [][Next]_vars

\* Checks that two processes which follow *A save applies only its own cycle's
\* changes* lose no item, whichever saves last: the next cycle is offered every
\* item whose current version is not settled. Without *A cycle that fails to read its
\* file saves nothing*, an item is lost (negative/UnreadAsEmpty.cfg).
NothingLost ==
    \A i \in Items : updated[i] > Floor(file.mark) \/ i \in file.carried \cup settled
=============================================================================
