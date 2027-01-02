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
    LookBack,     \* a first run offers the items updated after a time in 0..LookBack
    RefuseUnreadFirst, \* a cycle whose first read of the file fails writes nothing
    RefuseUnreadSave,  \* a cycle whose save fails to read the file writes nothing
    HoldMissed    \* a first run's save keeps the watermark below the Missed items

VARIABLES
    file,     \* [mark, carried, version]; version stands for the file's sha
    updated,  \* when each item was last updated
    now,
    settled,  \* items whose current version some cycle decided about or
              \* reported that it stopped carrying, or a first run left out
    proc      \* each process's cycle

vars == <<file, updated, now, settled, proc>>

NoMark == -1
Empty(version) == [mark |-> NoMark, carried |-> {}, version |-> version]

\* first: the cycle is a first run. floor: it offers the items updated after this
\* time. carried: what the file carried when the cycle began.
Idle(left) == [at |-> "idle", left |-> left, first |-> FALSE, floor |-> 0, carried |-> {},
               polled |-> FALSE, seen |-> [i \in Items |-> 0],
               answer |-> [i \in {} |-> "decided"], base |-> Empty(0)]

Max(S) == CHOOSE x \in S : \A y \in S : y <= x
Min(S) == CHOOSE x \in S : \A y \in S : x <= y

Processes == Permutations(Procs)

Init ==
    /\ file \in {[mark |-> 0, carried |-> {}, version |-> 0], Empty(0)}
    /\ updated = [i \in Items |-> i]
    /\ now = Max(Items)
    /\ settled = {}
    /\ proc = [p \in Procs |-> Idle(Cycles)]

Edit(i) ==
    /\ now < MaxTime
    /\ now' = now + 1
    /\ updated' = [updated EXCEPT ![i] = now + 1]
    /\ settled' = settled \ {i}
    /\ UNCHANGED <<file, proc>>

\* With RefuseUnreadFirst, a cycle whose first read of the file fails saves
\* nothing, so the model leaves that cycle out. With RefuseUnreadFirst off, that
\* cycle takes the file to be empty. A cycle that finds no watermark is a first
\* run. Each first run looks back to a time of its own, because it counts back
\* from when it began.
Begin(p) ==
    /\ proc[p].at = "idle" /\ proc[p].left > 0
    /\ \E read \in IF RefuseUnreadFirst THEN {file} ELSE {file, Empty(0)} :
       \E floor \in IF read.mark = NoMark THEN 0..LookBack ELSE {read.mark} :
         proc' = [proc EXCEPT ![p].at = "searching", ![p].first = (read.mark = NoMark),
                  ![p].floor = floor, ![p].carried = read.carried]
    /\ UNCHANGED <<file, updated, now, settled>>

\* Where the search fails, the cycle still saves, for the role's other sources.
Search(p) ==
    /\ proc[p].at = "searching"
    /\ \/ proc' = [proc EXCEPT ![p].at = "asking", ![p].polled = TRUE, ![p].seen = updated]
       \/ proc' = [proc EXCEPT ![p].at = "saving"]
    /\ UNCHANGED <<file, updated, now, settled>>

Offered(c) == {i \in Items : c.seen[i] > c.floor \/ i \in c.carried}

\* "decided": triage skipped the item, or chose it and the cycle took it.
\* "screened": a check before triage skipped it, such as the role's filter on items.
\* "untaken": triage chose the item and the cycle did not take it.
\* "waiting": the cycle made no triage call about the item.
\* "failed": the triage call failed.
Ask(p) ==
    LET c == proc[p] IN
    /\ c.at = "asking"
    /\ \E answer \in [Offered(c) -> {"decided", "screened", "untaken", "waiting", "failed"}] :
         /\ proc' = [proc EXCEPT ![p].at = "saving", ![p].answer = answer]
         /\ settled' = settled \cup
              {i \in DOMAIN answer : answer[i] \in {"decided", "screened"} /\ c.seen[i] = updated[i]}
    /\ UNCHANGED <<file, updated, now>>

End(p) == [proc EXCEPT ![p] = Idle(proc[p].left - 1)]

\* The save's own read of the file. If it fails, the cycle ends, or, without
\* RefuseUnreadSave, goes on as though the file were empty.
Reread(p) ==
    /\ proc[p].at = "saving"
    /\ \/ proc' = [proc EXCEPT ![p].at = "writing", ![p].base = file]
       \/ proc' = IF RefuseUnreadSave THEN End(p)
                  ELSE [proc EXCEPT ![p].at = "writing", ![p].base = Empty(file.version)]
    /\ UNCHANGED <<file, updated, now, settled>>

Was(c, a) == {i \in DOMAIN c.answer : c.answer[i] = a}

\* The items that may keep the watermark below them or start to be carried.
\* An item the file already carries stays carried, so it does neither. An item
\* above the cycle's floor counts. So does one that was carried when the cycle
\* began, and no longer is, if it is above the file's watermark: below that
\* watermark, another process decided about it.
Open(c) == {i \in Items \ c.base.carried :
              c.seen[i] > c.floor \/ (i \in c.carried /\ c.seen[i] > c.base.mark)}

\* The items that a first run did not offer, because they are not above its
\* floor, although they are above the watermark its save finds. Another process
\* wrote that watermark after the first run began.
Missed(c) == IF HoldMissed /\ c.first /\ c.base.mark # NoMark
               THEN {i \in Items \ c.base.carried : c.seen[i] > c.base.mark /\ c.seen[i] <= c.floor}
               ELSE {}

\* A failed item newer than every verdict keeps the watermark below it: a run of
\* failures with no later verdict looks like an outage. So newestDecided counts
\* the items that got a verdict from triage, which a screened item did not.
NewMark(c) ==
    LET newestDecided == Max({0} \cup {c.seen[i] : i \in Was(c, "decided") \cup Was(c, "untaken")})
        holding == Missed(c)
                   \cup (Open(c) \cap (Was(c, "waiting") \cup Was(c, "untaken")))
                   \cup {i \in Open(c) \cap Was(c, "failed") : c.seen[i] > newestDecided}
        newest == Max({c.floor} \cup {c.seen[i] : i \in Items})
    IN Min({newest} \cup {c.seen[i] - 1 : i \in holding})

Write(p) ==
    LET c == proc[p]
        mark == IF c.polled THEN NewMark(c) ELSE c.base.mark
        carry == (c.base.carried \ (Was(c, "decided") \cup Was(c, "screened")))
                 \cup {i \in Open(c) \cap Was(c, "failed") : c.seen[i] <= mark}
    IN
    /\ c.at = "writing"
    /\ IF file.version = c.base.version
         THEN \E kept \in SUBSET carry :
                /\ Cardinality(kept) =
                     IF Cardinality(carry) <= MaxCarried THEN Cardinality(carry) ELSE MaxCarried
                /\ file' = [mark |-> mark, carried |-> kept, version |-> file.version + 1]
                \* A first run need not offer the items that are not above its floor, so
                \* they count as settled once its save gives the file a first watermark.
                /\ settled' = settled \cup {i \in carry \ kept : c.seen[i] = updated[i]}
                     \cup {i \in Items : file.mark = NoMark /\ c.polled /\ updated[i] <= c.floor}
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
\* item whose current version is not settled. With only RefuseUnreadSave off, TLC
\* finds a run that loses an item (negative/UnreadAsEmpty.cfg). With only
\* HoldMissed off, it finds another (negative/MissedPassed.cfg).
\*
\* A file with no watermark passes the check, because the next cycle is then a
\* first run, and *A first run does not face the whole backlog* lets that leave
\* old items out.
NothingLost ==
    file.mark = NoMark \/
    \A i \in Items : updated[i] > file.mark \/ i \in file.carried \cup settled
=============================================================================
