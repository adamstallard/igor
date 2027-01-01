---------------------------- MODULE LogCopies ----------------------------
(* The session log copies of one work item's executions, under decision   *)
(* 38 in the design.md of the OpenSpec change pinned-skills. When an      *)
(* execution of the item ends, Igor deletes on its own host the copies of *)
(* every execution that meets two conditions: it started before the one   *)
(* that ended, and it has ended or its process has stopped. Executions    *)
(* here may overlap, on one host or several, so a passing check covers    *)
(* two executions of one item that run at once.                           *)
(*                                                                        *)
(* Executions are numbered in the order they start. Each runs on one      *)
(* host, makes its copies while it runs, and then ends, or stops because  *)
(* its Igor process stopped.                                              *)
(*                                                                        *)
(* Each rule the change relies on is a constant, TRUE as specified. Each  *)
(* file in negative/ turns one off and checks the property that breaks.   *)
EXTENDS Naturals, FiniteSets

CONSTANTS
    Execs,          \* the number of executions of the item
    Hosts,          \* the hosts its executions may run on
    StartedBefore,  \* an end deletes only executions that started before it
    FinishedOnly,   \* an end deletes only executions that ended or stopped
    StoppedCounts   \* an execution whose process stopped counts as finished

E == 1..Execs

VARIABLES
    st,       \* "idle", "running", "ended" or "stopped"
    host,     \* the host an execution runs on, once started
    copied,   \* its copies exist in its host's state directory
    deleted,  \* Igor deleted its copies
    fin,      \* the order in which it ended or stopped; 0 before then
    clock     \* the number of executions that have ended or stopped

vars == <<st, host, copied, deleted, fin, clock>>

Init ==
    /\ st = [e \in E |-> "idle"]
    /\ host = [e \in E |-> CHOOSE h \in Hosts : TRUE]
    /\ copied = [e \in E |-> FALSE]
    /\ deleted = [e \in E |-> FALSE]
    /\ fin = [e \in E |-> 0]
    /\ clock = 0

TypeOK ==
    /\ st \in [E -> {"idle", "running", "ended", "stopped"}]
    /\ host \in [E -> Hosts]
    /\ copied \in [E -> BOOLEAN]
    /\ deleted \in [E -> BOOLEAN]
    /\ fin \in [E -> 0..Execs]
    /\ clock \in 0..Execs

\* The states in which an end counts an earlier execution as finished.
FinishedStates ==
    IF ~FinishedOnly THEN {"running", "ended", "stopped"}
    ELSE IF StoppedCounts THEN {"ended", "stopped"}
    ELSE {"ended"}

\* Whether the end of execution e deletes the copies of execution d.
Deletes(e, d) ==
    /\ d # e
    /\ copied[d]
    /\ host[d] = host[e]
    /\ st[d] \in FinishedStates
    /\ StartedBefore => d < e

\* Executions start in the order of their numbers, each on any host.
Start(e, h) ==
    /\ st[e] = "idle"
    /\ IF e = 1 THEN TRUE ELSE st[e - 1] # "idle"
    /\ st' = [st EXCEPT ![e] = "running"]
    /\ host' = [host EXCEPT ![e] = h]
    /\ UNCHANGED <<copied, deleted, fin, clock>>

\* A Claude model call inside the execution exits, and Igor copies its
\* session log. One action stands for all of an execution's calls: the
\* invariants ask only whether it has copies, not how many. ~deleted[e] is
\* there to keep the model small: once an execution's copies are deleted, it
\* makes no more. With every constant TRUE a running execution's copies are
\* never deleted, so the conjunct excludes nothing then.
Copy(e) ==
    /\ st[e] = "running"
    /\ ~copied[e]
    /\ ~deleted[e]
    /\ copied' = [copied EXCEPT ![e] = TRUE]
    /\ UNCHANGED <<st, host, deleted, fin, clock>>

\* Execution e ends, and Igor deletes on its host the copies of every
\* execution the rule names.
End(e) ==
    LET gone == {d \in E : Deletes(e, d)}
    IN
    /\ st[e] = "running"
    /\ st' = [st EXCEPT ![e] = "ended"]
    /\ fin' = [fin EXCEPT ![e] = clock + 1]
    /\ clock' = clock + 1
    /\ copied' = [d \in E |-> IF d \in gone THEN FALSE ELSE copied[d]]
    /\ deleted' = [d \in E |-> deleted[d] \/ d \in gone]
    /\ UNCHANGED host

\* The Igor process running e stops; e never ends.
Stop(e) ==
    /\ st[e] = "running"
    /\ st' = [st EXCEPT ![e] = "stopped"]
    /\ fin' = [fin EXCEPT ![e] = clock + 1]
    /\ clock' = clock + 1
    /\ UNCHANGED <<host, copied, deleted>>

Next ==
    \/ \E e \in E, h \in Hosts : Start(e, h)
    \/ \E e \in E : Copy(e) \/ End(e) \/ Stop(e)

Spec == Init /\ [][Next]_vars

\* Requirement: "Igor deletes an item's earlier session log copies when an execution of it ends"
\* (pinned-skills), its scenario "A running execution's log copies stay".
\* No execution's copies are deleted while it runs.
NoCopyDeletedWhileRunning ==
    \A e \in E : st[e] = "running" => ~deleted[e]

\* Requirement: "Igor deletes an item's earlier session log copies when an execution of it ends"
\* (pinned-skills), its scenario "An execution's log copies last until
\* the item's next execution ends". Igor never deletes the copies of
\* the latest execution to start on a host.
LatestCopiesKept ==
    \A e \in E :
        (st[e] # "idle"
           /\ ~\E d \in E : d > e /\ st[d] # "idle" /\ host[d] = host[e])
            => ~deleted[e]

\* Requirement: "Igor deletes an item's earlier session log copies when an execution of it ends"
\* (pinned-skills), its scenarios "An execution's log copies last until
\* the item's next execution ends" and "A crashed execution's log copies go
\* when the next execution ends". An execution that has ended or stopped
\* keeps no copies once a later-started execution on its host has ended
\* after it.
NoStaleCopies ==
    \A e \in E :
        (copied[e] /\ st[e] \in {"ended", "stopped"})
            => ~\E d \in E :
                   /\ d > e
                   /\ host[d] = host[e]
                   /\ st[d] = "ended"
                   /\ fin[d] > fin[e]
=============================================================================
