----------------------------- MODULE SeatNotice -----------------------------
\* The processes that apply one seat-file change, and the one notice it needs. Each process
\* creates the notice's record, a write that fails where the record exists, and posts only under
\* a record that holds its own start id. GitHub may lose any answer. A create or a post whose
\* answer was lost may land at once, late or never. A process may crash at any step.
EXTENDS Naturals, FiniteSets

CONSTANTS
  Procs,        \* the processes that apply the change, one start id each
  None,         \* no record yet
  MaxLost,      \* how many answers GitHub may lose in all
  ReadsRecord   \* FALSE: a process that finds the record existing never posts

VARIABLES
  pc,           \* each process's next step
  record,       \* the start id in the record, or None
  creates,      \* processes with a create on its way whose answer was lost
  posting,      \* per process, posts on their way whose answers were lost
  notices,      \* per process, its notices on the pull request
  lost,         \* answers lost so far
  crashed

vars == <<pc, record, creates, posting, notices, lost, crashed>>

Init ==
  /\ pc = [p \in Procs |-> "create"]
  /\ record = None
  /\ creates = {}
  /\ posting = [p \in Procs |-> 0]
  /\ notices = [p \in Procs |-> 0]
  /\ lost = 0
  /\ crashed = {}

At(p, step) == p \notin crashed /\ pc[p] = step
Go(p, step) == pc' = [pc EXCEPT ![p] = step]
Lose == lost < MaxLost /\ lost' = lost + 1

Create(p) ==
  /\ At(p, "create")
  /\ \/ /\ record = None
        /\ record' = p
        /\ Go(p, "post")
        /\ UNCHANGED <<creates, lost>>
     \/ /\ record # None
        /\ Go(p, IF ReadsRecord THEN "read" ELSE "done")
        /\ UNCHANGED <<record, creates, lost>>
     \/ /\ Lose
        /\ creates' = creates \cup {p}
        /\ UNCHANGED <<pc, record>>
  /\ UNCHANGED <<posting, notices, crashed>>

Read(p) ==
  /\ At(p, "read")
  /\ \/ Go(p, IF record = p THEN "post" ELSE "done") /\ UNCHANGED lost
     \/ Lose /\ UNCHANGED pc
  /\ UNCHANGED <<record, creates, posting, notices, crashed>>

Post(p) ==
  /\ At(p, "post")
  /\ \/ /\ notices' = [notices EXCEPT ![p] = @ + 1]
        /\ Go(p, "done")
        /\ UNCHANGED <<posting, lost>>
     \/ /\ Lose
        /\ posting' = [posting EXCEPT ![p] = @ + 1]
        /\ Go(p, "look")
        /\ UNCHANGED notices
  /\ UNCHANGED <<record, creates, crashed>>

\* Looks for the notice whose post got no answer.
Look(p) ==
  /\ At(p, "look")
  /\ \/ Go(p, IF notices[p] > 0 THEN "done" ELSE "post") /\ UNCHANGED lost
     \/ Lose /\ Go(p, "post")
  /\ UNCHANGED <<record, creates, posting, notices, crashed>>

CreateLands(p) ==
  /\ p \in creates
  /\ creates' = creates \ {p}
  /\ record' = IF record = None THEN p ELSE record
  /\ UNCHANGED <<pc, posting, notices, lost, crashed>>

PostLands(p) ==
  /\ posting[p] > 0
  /\ posting' = [posting EXCEPT ![p] = @ - 1]
  /\ notices' = [notices EXCEPT ![p] = @ + 1]
  /\ UNCHANGED <<pc, record, creates, lost, crashed>>

Crash(p) ==
  /\ p \notin crashed
  /\ crashed' = crashed \cup {p}
  /\ UNCHANGED <<pc, record, creates, posting, notices, lost>>

Step(p) == Create(p) \/ Read(p) \/ Post(p) \/ Look(p)

Done == UNCHANGED vars

Next == Done \/ \E p \in Procs : Step(p) \/ CreateLands(p) \/ PostLands(p) \/ Crash(p)

\* A running process keeps trying. A create or post whose answer was lost may never land.
Spec == Init /\ [][Next]_vars /\ \A p \in Procs : WF_vars(Step(p))

Posters == {p \in Procs : notices[p] > 0}
SecondNotice == \E p \in Procs : notices[p] > 1

\* Requirement: A process posts a notice only under its own record
OnlyTheCreatorPosts == \A p \in Posters : record = p

\* The limit on the second notice that this requirement allows:
\* Requirement: A notice that may not have landed is posted again
ASecondNoticeNeedsALostAnswer == SecondNotice => lost > 0

\* Requirements: A notice's record names the process that created it; A failed record call or
\* post is tried again; A notice that may not have landed is posted again. Together they lose a
\* notice only where the process its record names crashed, or every process did.
EveryChangeIsAnnounced ==
  <>(Posters # {} \/ record \in crashed \/ crashed = Procs)
=============================================================================
