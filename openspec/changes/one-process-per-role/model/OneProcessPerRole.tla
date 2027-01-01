-------------------------- MODULE OneProcessPerRole --------------------------
(***************************************************************************)
(* The startup guard and claim adoption of the OpenSpec change             *)
(* one-process-per-role, for the processes that may be started for one     *)
(* role.                                                                   *)
(*                                                                         *)
(* A process starts, takes its role's lock, reads the role's serving       *)
(* record on the state branch, and either takes over at once (the record   *)
(* names its own lock directory, whose lock it now holds) or watches the   *)
(* record for Watch ticks first. Every write of the record is a commit     *)
(* conditional on the head of the branch being the commit the process last *)
(* read, so any other commit makes GitHub refuse it. A process whose write *)
(* is refused reads the branch again, and tries again if the record is     *)
(* still one it may replace. A serving process rewrites the record every   *)
(* WritePeriod ticks. Once its last landed write is StandDown ticks old it *)
(* stops its workers and stays up, keeping its lock and its start id. It   *)
(* then reads the record at every timer firing. If the record still names  *)
(* its start id, it takes over again with one write; if the record names   *)
(* another start id, or is gone, the process ends.                         *)
(*                                                                         *)
(* Processes crash, restart, pause and resume; the record's file can be    *)
(* removed, or the whole branch deleted and created again; other writes    *)
(* land on the branch; reads and writes can fail, and writes land late or  *)
(* never land.                                                             *)
(*                                                                         *)
(* Time passes in ticks. Each process counts ticks itself, and its         *)
(* counters stop at the bound that matters (Watch, StandDown), so the      *)
(* state space is finite without a time horizon. A running, unpaused       *)
(* process's timer firing is urgent: a tick waits for every firing that is *)
(* due. A paused process does nothing, and its counters still advance, as  *)
(* on a clock that counts time the host was suspended.                     *)
(*                                                                         *)
(* The record's timing (WritePeriod, StandDown, Watch) is fixed in code and the   *)
(* same for every process. A process's poll interval, PollOf, only spaces  *)
(* its cycles' claims, so processes polling at different intervals still   *)
(* time the record alike.                                                  *)
(*                                                                         *)
(* The record is modelled by its writer's start id and lock directory. A   *)
(* real record also carries a counter, so every write changes it; here a   *)
(* watching process's `seen` flag records that a write landed, or the      *)
(* record was lost, since its watch began.                                 *)
(*                                                                         *)
(* The workers inside one process are not modelled: one in-memory set of   *)
(* items in flight schedules them, and nothing there is shared between     *)
(* processes. workers[p] stands for the items p's workers are working.     *)
(*                                                                         *)
(* Each guard is a TRUE or FALSE constant, except WriteOn, which is        *)
(* "branch" in the change, and RetakeBy, which is "record". Every          *)
(* configuration in negative/ weakens one guard, and TLC must find a       *)
(* violation there. The two FileWrite files set WriteOn to "file", and     *)
(* NoConditionalWrites.cfg sets it to "none". NeverRetakes.cfg and         *)
(* UncheckedRetake.cfg set RetakeBy to its other values. LateStandDown.cfg *)
(* sets StandDown equal to Watch. Every other file sets one guard FALSE.   *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
    Procs,          \* processes that may be started for the role
    LockDirOf,      \* the lock directory each process uses: its host, in effect
    Items,          \* items the role may claim
    WritePeriod,    \* the record's write period, fixed in code and the same for every process
    PollOf,         \* each process's poll interval, which spaces its cycles; the record ignores it
    StandDown,      \* age of the last landed write at which a serving process stands down
    Watch,          \* how long a starting process watches the record before taking over
    MaxStarts,      \* starts allowed, all processes together, counting one serving at the outset
    MaxPauses,      \* pauses allowed, all processes together
    MaxLosses,      \* losses of the record allowed
    InitServing,    \* p1 already serves at the outset, working every item
    InitRecord,     \* when InitServing is FALSE: "none", or "stale" for a record a crashed process left
    StaleDir,       \* the lock directory the stale record names, when InitRecord is "stale"
    OtherPushes,    \* TRUE where other writes to the state branch, such as another role's, can land
                    \* at any time: a fault, not a guard
    \* The guards. Each is TRUE in the change as specified.
    TakeLock,           \* a starting process takes its role's lock, and refuses without it
    WatchFirst,         \* a process whose record names another lock directory watches first
    StandDownTimer,     \* a serving process stops once its last landed write is StandDown old
    AdoptClaims,        \* a process that takes over adopts or gives back every labelled item
    \* What every record write is conditional on. "branch", in the change as specified: the commit
    \* at the head of the state branch. "file": the record file alone, so that a write creating
    \* the record is conditional only on there being no record. "none": the write is unconditional.
    WriteOn,
    \* How a process that stopped its workers serves again: "record" in the change as specified,
    \* "unchecked" to serve as soon as it likes with no read or write of the record, "never" to
    \* stay stopped.
    RetakeBy

\* Where the processes run, for LockDirOf: each on a host of its own, or both on one.
TwoHosts == [p \in Procs |-> IF p = "p1" THEN "h1" ELSE "h2"]
OneHost  == [p \in Procs |-> "h1"]

\* Poll intervals, for PollOf, in ticks: WritePeriod is 5 minutes, so 2 ticks is the default 10.
EqualPoll == [p \in Procs |-> 2]
SlowPoll == [p \in Procs |-> IF p = "p1" THEN 6 ELSE 2]   \* p1 at 30 minutes, p2 at 10
MidPoll == [p \in Procs |-> IF p = "p1" THEN 3 ELSE 2]  \* p1 at 15 minutes, p2 at 10

NoRec  == [sid |-> <<"none", 0>>, dir |-> "none"]
\* A write in flight. `ok`: what the write is conditional on still holds, so it can land.
\* `creates`, used only where WriteOn is "file": the write is conditional only on there being no
\* record.
NoPend == [kind |-> "none", new |-> NoRec, age |-> 0, ok |-> FALSE, creates |-> FALSE]
\* The state branch itself is gone. A record write never creates the branch. A process creates it
\* first, as BranchCreated has it, by pushing a new root commit that holds no record.
NoBranch == [sid |-> <<"none", 0>>, dir |-> "no branch"]
Dirs   == {LockDirOf[p] : p \in Procs}

VARIABLES
    phase,      \* "down", "watching", "taking" (takeover write sent), "serving", "stopped"
                \* (workers stopped, still up) or "retaking" (stopped, takeover write sent)
    starts,     \* how many times each process has started; with p, its start id
    paused,
    pauses,     \* pauses used so far
    losses,     \* record losses used so far
    lock,       \* the holder of each lock directory's role lock, or "free"
    rec,        \* the serving record on the state branch
    seen,       \* a write landed, or the record was lost, since this process's watch began
    watched,    \* ticks since the watch began, stopping at Watch
    fireIn,     \* ticks until this process's timer fires; 0 when it is due
    age,        \* ticks since this process sent its last write that landed, stopping at StandDown
    pend,       \* the write in flight whose answer this process waits for, or NoPend
    late,       \* the writes this process no longer waits for that can still land, each given by
                \* the start id in it and its `creates`; LateNow says when one leaves this set
    workers,    \* items this process's workers are working
    labelled,   \* items the role has claimed and not yet finished or given back
    adopt,      \* items this process took over and has not yet adopted or given back
    cycleIn     \* ticks until this process's next cycle may claim

vars == <<phase, starts, paused, pauses, losses, lock, rec, seen, watched, fireIn,
          age, pend, late, workers, labelled, adopt, cycleIn>>

Sid(p)      == <<p, starts[p]>>
Mine(p)     == [sid |-> Sid(p), dir |-> LockDirOf[p]]
Absent      == rec \in {NoRec, NoBranch}
\* The record names p's lock directory. Where p is starting and holds that directory's lock, the
\* record's writer has ended.
OwnDir(p)   == rec.dir = LockDirOf[p]
Running(p)  == phase[p] # "down"
Timed(p)    == phase[p] \in {"watching", "serving", "stopped"} /\ ~paused[p]
TotalStarts == LET F[S \in SUBSET Procs] ==
                     IF S = {} THEN 0 ELSE LET q == CHOOSE q \in S : TRUE IN starts[q] + F[S \ {q}]
               IN F[Procs]
Up(x, bound) == IF x < bound THEN x + 1 ELSE bound

\* A serving process may claim, publish, post or write other state only while its last landed
\* write is young.
CanAct(p) == /\ phase[p] = "serving"
             /\ ~paused[p]
             /\ StandDownTimer => age[p] < StandDown

\* A process works the role's items while it may act, or while its workers run.
Working(p) == ~paused[p] /\ (CanAct(p) \/ workers[p] # {})

\* What a process gives up when it ends, and the counters that no longer mean anything.
End(p) ==
    /\ phase'   = [phase   EXCEPT ![p] = "down"]
    /\ workers' = [workers EXCEPT ![p] = {}]
    /\ adopt'   = [adopt   EXCEPT ![p] = {}]
    /\ paused'  = [paused  EXCEPT ![p] = FALSE]
    /\ seen'    = [seen    EXCEPT ![p] = FALSE]
    /\ watched' = [watched EXCEPT ![p] = 0]
    /\ fireIn'  = [fireIn  EXCEPT ![p] = 0]
    /\ age'     = [age     EXCEPT ![p] = 0]
    /\ lock'    = [d \in Dirs |-> IF lock[d] = p THEN "free" ELSE lock[d]]

\* A process stops its workers and stays up. It keeps its lock and its start id. It may be
\* stopping as it resumes from a pause (Resume), so its pause ends here. Only a serving process
\* reads its `age`, so it goes back to 0 until the process serves again.
Stop(p) ==
    /\ phase'   = [phase   EXCEPT ![p] = "stopped"]
    /\ workers' = [workers EXCEPT ![p] = {}]
    /\ adopt'   = [adopt   EXCEPT ![p] = {}]
    /\ paused'  = [paused  EXCEPT ![p] = FALSE]
    /\ fireIn'  = [fireIn  EXCEPT ![p] = 0]
    /\ age'     = [age     EXCEPT ![p] = 0]
    /\ UNCHANGED <<seen, watched, lock>>

\* A process stops waiting for its write in flight, which can still land later if what it is
\* conditional on holds when it arrives.
Abandon(p) ==
    /\ pend' = [pend EXCEPT ![p] = NoPend]
    /\ late' = [late EXCEPT ![p] = IF pend[p] # NoPend /\
                                          (pend[p].ok \/ pend[p].creates \/ WriteOn = "none")
                                     THEN @ \cup {<<pend[p].new.sid, pend[p].creates>>} ELSE @]

\* The abandoned writes that can still land once a commit lands on the state branch. Where record
\* writes are conditional on the head of the branch, no abandoned write can. Where they are
\* conditional on the record file, one that creates the record can, whenever there is none again.
LateNow == CASE WriteOn = "branch" -> [q \in Procs |-> {}]
             [] WriteOn = "file"   -> [q \in Procs |-> {x \in late[q] : x[2]}]
             [] WriteOn = "none"   -> late

\* A write p sends now, having just read the branch. `fits`: the record p read is one that p may
\* replace.
Send(p, kind, fits) ==
    [kind |-> kind, new |-> Mine(p), age |-> 0, ok |-> fits /\ rec # NoBranch,
     creates |-> WriteOn = "file" /\ fits /\ Absent]

\* The write can land if it arrives now.
CanLand(w) == CASE WriteOn = "branch" -> w.ok
                [] WriteOn = "file"   -> IF w.creates THEN rec = NoRec ELSE w.ok
                [] WriteOn = "none"   -> TRUE

\* The record changing marks it seen by every process watching or taking over.
SeenNow == [q \in Procs |-> phase[q] \in {"watching", "taking"} \/ seen[q]]

Init ==
    /\ phase = [p \in Procs |-> IF InitServing /\ p = "p1" THEN "serving" ELSE "down"]
    /\ starts = [p \in Procs |-> IF InitServing /\ p = "p1" THEN 1 ELSE 0]
    /\ paused = [p \in Procs |-> FALSE]
    /\ pauses = 0
    /\ losses = 0
    /\ lock = [d \in Dirs |-> IF InitServing /\ d = LockDirOf["p1"] THEN "p1" ELSE "free"]
    /\ rec = CASE InitServing          -> [sid |-> <<"p1", 1>>, dir |-> LockDirOf["p1"]]
               [] InitRecord = "stale" -> [sid |-> <<"old", 0>>, dir |-> StaleDir]
               [] OTHER                -> NoRec
    /\ seen = [p \in Procs |-> FALSE]
    /\ watched = [p \in Procs |-> 0]
    /\ fireIn = [p \in Procs |-> IF InitServing /\ p = "p1" THEN WritePeriod ELSE 0]
    /\ age = [p \in Procs |-> 0]
    /\ pend = [p \in Procs |-> NoPend]
    /\ late = [p \in Procs |-> {}]
    /\ workers = [p \in Procs |-> IF InitServing /\ p = "p1" THEN Items ELSE {}]
    \* A live process, or a crashed predecessor, holds every item.
    /\ labelled = IF InitServing \/ InitRecord = "stale" THEN Items ELSE {}
    /\ adopt = [p \in Procs |-> {}]
    /\ cycleIn = [p \in Procs |-> 0]

(* A supervisor or a person starts a process. Without the role's lock it refuses (exit 78) at
   once. *)
Start(p) ==
    /\ phase[p] = "down"
    /\ TotalStarts < MaxStarts
    /\ starts' = [starts EXCEPT ![p] = @ + 1]
    /\ IF TakeLock /\ lock[LockDirOf[p]] # "free"
         THEN UNCHANGED <<phase, lock>>
         ELSE /\ phase' = [phase EXCEPT ![p] = "watching"]
              /\ lock' = IF TakeLock THEN [lock EXCEPT ![LockDirOf[p]] = p] ELSE lock
    /\ UNCHANGED <<paused, pauses, losses, rec, seen, watched, fireIn, age, pend, late, workers,
                   labelled, adopt>>

Ready(p) == OwnDir(p) \/ ~WatchFirst \/ watched[p] >= Watch

(* A watching process's timer firing: it reads the record. One naming its own lock directory was
   written by a process that has ended, since that process held the lock while it lived. The
   watching process then takes over at once, even where that record landed after the watch began.
   Any other record that changed since the watch began means another live process: refuse (exit
   78). Once the watch is over, or the record names its own lock directory, send the takeover
   write and wait in "taking" for its answer. *)
WatchFire(p) ==
    /\ phase[p] = "watching"
    /\ ~paused[p]
    /\ fireIn[p] = 0
    /\ IF WatchFirst /\ ~OwnDir(p) /\ seen[p]
         THEN /\ End(p)
              /\ UNCHANGED pend
         ELSE IF ~Ready(p)
           THEN /\ fireIn' = [fireIn EXCEPT ![p] = WritePeriod]
                /\ UNCHANGED <<phase, workers, adopt, paused, seen, watched, age, lock, pend>>
           ELSE /\ phase' = [phase EXCEPT ![p] = "taking"]
                /\ pend' = [pend EXCEPT ![p] = Send(p, "takeover", OwnDir(p) \/ ~seen[p])]
                /\ UNCHANGED <<fireIn, workers, adopt, paused, seen, watched, age, lock>>
    /\ UNCHANGED <<starts, pauses, losses, rec, labelled, late>>

(* A takeover write that gets no answer: the process exits with status 1. The
   write may still land later, naming a process that has ended. *)
TakeTimeout(p) ==
    /\ phase[p] = "taking"
    /\ End(p)
    /\ Abandon(p)
    /\ UNCHANGED <<starts, pauses, losses, rec, labelled>>

(* A serving process's timer firing: stop its workers once its last landed write is
   StandDown old, and otherwise send the next write. While a write is still in
   flight it sends none, as the real timer waits for the answer to its last. *)
ServeFire(p) ==
    /\ phase[p] = "serving"
    /\ ~paused[p]
    /\ fireIn[p] = 0
    /\ IF StandDownTimer /\ age[p] >= StandDown
         THEN /\ Stop(p)
              /\ Abandon(p)
         ELSE /\ fireIn' = [fireIn EXCEPT ![p] = WritePeriod]
              /\ pend' = IF pend[p] = NoPend
                           THEN [pend EXCEPT ![p] = Send(p, "serve", rec = Mine(p) \/ Absent)]
                           ELSE pend
              /\ UNCHANGED late
              /\ UNCHANGED <<phase, workers, adopt, paused, seen, watched, age, lock>>
    /\ UNCHANGED <<starts, pauses, losses, rec, labelled>>

(* A stopped process's timer fires, and its read of the record gets an answer. A record
   naming another start id means another process took over, and one that is gone says
   nothing about who serves: either way it exits with status 1. A record naming its own start
   id was last written by this process, so no other has taken over, and it sends a takeover
   write conditional on that record, with no watch. *)
StoppedFire(p) ==
    /\ RetakeBy = "record"
    /\ phase[p] = "stopped"
    /\ ~paused[p]
    /\ fireIn[p] = 0
    /\ IF rec # Mine(p)
         THEN /\ End(p)
              /\ UNCHANGED pend
         ELSE /\ phase' = [phase EXCEPT ![p] = "retaking"]
              /\ pend' = [pend EXCEPT ![p] = Send(p, "takeover", TRUE)]
              /\ UNCHANGED <<fireIn, workers, adopt, paused, seen, watched, age, lock>>
    /\ UNCHANGED <<starts, pauses, losses, rec, labelled, late>>

(* The same firing where the read gets no answer, or GitHub refuses the App's credential: the
   process stays stopped until its next firing. *)
StoppedNoAnswer(p) ==
    /\ phase[p] = "stopped"
    /\ ~paused[p]
    /\ fireIn[p] = 0
    /\ fireIn' = [fireIn EXCEPT ![p] = WritePeriod]
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched, age,
                   pend, late, workers, labelled, adopt>>

(* A stopped process's takeover write that gets no answer: the process stays stopped until
   its next firing, and the write can still land. *)
RetakeTimeout(p) ==
    /\ phase[p] = "retaking"
    /\ ~paused[p]
    /\ phase' = [phase EXCEPT ![p] = "stopped"]
    /\ fireIn' = [fireIn EXCEPT ![p] = WritePeriod]
    /\ Abandon(p)
    /\ UNCHANGED <<starts, paused, pauses, losses, lock, rec, seen, watched, age,
                   workers, labelled, adopt>>

(* With RetakeBy "unchecked", a stopped process serves again without reading or writing the
   record. *)
RetakeUnchecked(p) ==
    /\ RetakeBy = "unchecked"
    /\ phase[p] = "stopped"
    /\ ~paused[p]
    /\ phase' = [phase EXCEPT ![p] = "serving"]
    /\ adopt' = [adopt EXCEPT ![p] = labelled]
    /\ UNCHANGED <<starts, paused, pauses, losses, lock, rec, seen, watched, fireIn, age,
                   pend, late, workers, labelled>>

\* The writes in flight once some other commit lands. Their `ok` is FALSE, because the head each one
\* expected is no longer the head.
NoneFit == [q \in Procs |-> IF pend[q] = NoPend THEN NoPend ELSE [pend[q] EXCEPT !.ok = FALSE]]

Others(p) == [q \in Procs |-> IF q = p \/ pend[q] = NoPend THEN pend[q]
                              ELSE [pend[q] EXCEPT !.ok = FALSE]]

(* A write in flight can reach the state branch at any later time, even while its process is
   paused, unless Drop loses it. It lands if what it is conditional on still holds, and is refused
   otherwise.
   - A takeover write that lands makes its writer serve.
   - A starting process whose write is refused reads the branch again. If the record is the one it
     watched, or names its own lock directory, it sends a new write, conditional on what it now
     read. Otherwise another process wrote the record or it is gone, and the process ends.
   - A stopped process whose write is refused goes back to read the record.
   - A serving process whose write is refused reads the branch again. If the record is its own, or
     is gone, it sends a new write. If the record names another start id, it was displaced, and it
     stops its workers and exits with status 1. A paused writer never sees the refusal, and goes
     on when it resumes.
   A paused starting process does not see a refusal until it resumes.
   The change allows four further tries. The model sets no number: Drop, TakeTimeout and
   StoppedNoAnswer let a process give up after any number of them. *)
Land(p) ==
    /\ pend[p] # NoPend
    /\ (phase[p] = "taking" /\ paused[p]) => CanLand(pend[p])
    /\ LET w        == pend[p]
           taking   == phase[p] \in {"taking", "retaking"}
           serving  == phase[p] = "serving" /\ ~paused[p]
           again    == \/ serving /\ (rec = Mine(p) \/ Absent)
                       \/ phase[p] = "taking" /\ (OwnDir(p) \/ ~seen[p])
       IN IF CanLand(w)
            THEN /\ rec' = w.new
                 /\ IF taking
                      THEN /\ phase' = [phase EXCEPT ![p] = "serving"]
                           /\ fireIn' = [fireIn EXCEPT ![p] = 0]
                           /\ adopt' = [adopt EXCEPT ![p] = IF AdoptClaims THEN labelled ELSE {}]
                           /\ seen' = [SeenNow EXCEPT ![p] = FALSE]
                      ELSE /\ seen' = SeenNow
                           /\ UNCHANGED <<phase, fireIn, adopt>>
                 /\ age' = [age EXCEPT ![p] = w.age]
                 /\ pend' = [Others(p) EXCEPT ![p] = NoPend]
                 /\ late' = LateNow
                 /\ UNCHANGED <<workers, paused, watched, lock>>
            ELSE /\ CASE phase[p] = "retaking" ->
                           /\ phase' = [phase EXCEPT ![p] = "stopped"]
                           /\ fireIn' = [fireIn EXCEPT ![p] = 0]
                           /\ UNCHANGED <<workers, adopt, paused, seen, watched, age, lock>>
                           /\ pend' = [pend EXCEPT ![p] = NoPend]
                      [] again ->
                           /\ pend' = [pend EXCEPT ![p] = Send(p, w.kind, TRUE)]
                           /\ UNCHANGED <<phase, workers, adopt, paused, seen, watched, fireIn,
                                          age, lock>>
                      [] phase[p] = "taking" \/ serving ->
                           /\ End(p)
                           /\ pend' = [pend EXCEPT ![p] = NoPend]
                      [] OTHER ->
                           /\ pend' = [pend EXCEPT ![p] = NoPend]
                           /\ UNCHANGED <<phase, workers, adopt, paused, seen, watched, fireIn,
                                          age, lock>>
                 /\ UNCHANGED <<rec, late>>
    /\ UNCHANGED <<starts, pauses, losses, labelled>>

(* An abandoned write lands. Its process had stopped its workers, given up on the write, or
   ended, and may have started again since. *)
LateLand(p, x) ==
    /\ x \in late[p]
    /\ x[2] => rec = NoRec
    /\ rec' = [sid |-> x[1], dir |-> LockDirOf[p]]
    /\ late' = [LateNow EXCEPT ![p] = @ \ {x}]
    /\ pend' = NoneFit
    /\ seen' = SeenNow
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, watched, fireIn, age,
                   workers, labelled, adopt>>

(* A write the network loses entirely. *)
Drop(p) ==
    /\ pend[p] # NoPend
    /\ pend' = [pend EXCEPT ![p] = NoPend]
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched,
                   fireIn, age, late, workers, labelled, adopt>>

(* The tracker writes a serving process makes for items. *)
Claim(p, i) ==
    /\ CanAct(p)
    /\ cycleIn[p] = 0
    /\ i \notin labelled
    /\ labelled' = labelled \cup {i}
    /\ workers' = [workers EXCEPT ![p] = @ \cup {i}]
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched,
                   fireIn, age, pend, late, adopt>>

Finish(p, i) ==
    /\ CanAct(p)
    /\ i \in workers[p]
    /\ workers' = [workers EXCEPT ![p] = @ \ {i}]
    /\ labelled' = labelled \ {i}
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched,
                   fireIn, age, pend, late, adopt>>

AdoptWork(p, i) ==
    /\ CanAct(p)
    /\ i \in adopt[p]
    /\ adopt' = [adopt EXCEPT ![p] = @ \ {i}]
    /\ workers' = [workers EXCEPT ![p] = @ \cup {i}]
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched,
                   fireIn, age, pend, late, labelled>>

AdoptGiveBack(p, i) ==
    /\ CanAct(p)
    /\ i \in adopt[p]
    /\ adopt' = [adopt EXCEPT ![p] = @ \ {i}]
    /\ labelled' = labelled \ {i}
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched,
                   fireIn, age, pend, late, workers>>

Crash(p) ==
    /\ Running(p)
    /\ End(p)
    /\ Abandon(p)
    /\ UNCHANGED <<starts, pauses, losses, rec, labelled>>

Pause(p) ==
    /\ Running(p)
    /\ ~paused[p]
    /\ pauses < MaxPauses
    /\ paused' = [paused EXCEPT ![p] = TRUE]
    /\ pauses' = pauses + 1
    /\ UNCHANGED <<phase, starts, losses, lock, rec, seen, watched, fireIn, age, pend,
                   late, workers, labelled, adopt>>

(* A resumed process's overdue timer runs before anything else it does. *)
Resume(p) ==
    /\ paused[p]
    /\ IF phase[p] = "serving" /\ StandDownTimer /\ age[p] >= StandDown
         THEN /\ Stop(p)
              /\ Abandon(p)
         ELSE /\ paused' = [paused EXCEPT ![p] = FALSE]
              /\ UNCHANGED <<phase, workers, adopt, seen, watched, fireIn, age, lock, pend,
                             late>>
    /\ UNCHANGED <<starts, pauses, losses, rec, labelled>>

(* The record is lost: a commit removes its file, or the whole state branch is deleted. *)
LoseRecord ==
    /\ losses < MaxLosses
    /\ rec # NoBranch
    /\ \E gone \in {NoRec, NoBranch} \ {rec} : rec' = gone
    /\ losses' = losses + 1
    /\ seen' = IF Absent THEN seen ELSE SeenNow
    /\ late' = LateNow
    /\ pend' = NoneFit
    /\ UNCHANGED <<phase, starts, paused, pauses, lock, watched, fireIn, age, workers, labelled,
                   adopt>>

(* A process, of this role or another, creates the state branch again, from a new root commit that
   holds no record. *)
BranchCreated ==
    /\ rec = NoBranch
    /\ rec' = NoRec
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, seen, watched, fireIn, age, pend,
                   late, workers, labelled, adopt>>

(* A write to another file of the state branch lands: another role's, or this role's own. *)
OtherPush ==
    /\ OtherPushes
    /\ WriteOn = "branch"
    /\ rec # NoBranch
    /\ late' = LateNow
    /\ pend' = NoneFit
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched, fireIn, age,
                   workers, labelled, adopt>>

(* A tick waits for every due firing of a running, unpaused process. Time passes
   for paused processes too, and for writes in flight. *)
Tick ==
    /\ \A p \in Procs : Timed(p) => fireIn[p] > 0
    /\ fireIn' = [p \in Procs |-> IF Running(p) /\ fireIn[p] > 0 THEN fireIn[p] - 1 ELSE fireIn[p]]
    /\ watched' = [p \in Procs |-> IF phase[p] = "watching" THEN Up(watched[p], Watch) ELSE watched[p]]
    /\ age' = [p \in Procs |-> IF phase[p] = "serving" THEN Up(age[p], StandDown) ELSE age[p]]
    /\ pend' = [p \in Procs |-> IF pend[p] = NoPend THEN NoPend
                                ELSE [pend[p] EXCEPT !.age = Up(@, StandDown)]]
    /\ cycleIn' = [p \in Procs |-> IF cycleIn[p] > 0 THEN cycleIn[p] - 1 ELSE 0]
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, late,
                   workers, labelled, adopt>>

(* A cycle ends, and the process's next one claims after its poll interval. *)
CycleEnd(p) ==
    /\ CanAct(p)
    /\ cycleIn[p] = 0
    /\ cycleIn' = [cycleIn EXCEPT ![p] = PollOf[p]]
    /\ UNCHANGED <<phase, starts, paused, pauses, losses, lock, rec, seen, watched,
                   fireIn, age, pend, late, workers, labelled, adopt>>

Next ==
    \/ Tick
    \/ \E p \in Procs : CycleEnd(p)
    \/ /\ UNCHANGED cycleIn
       /\ \/ LoseRecord \/ BranchCreated \/ OtherPush
          \/ \E p \in Procs :
               \/ Start(p) \/ WatchFire(p) \/ TakeTimeout(p) \/ ServeFire(p)
               \/ StoppedFire(p) \/ StoppedNoAnswer(p) \/ RetakeTimeout(p) \/ RetakeUnchecked(p)
               \/ \E x \in late[p] : LateLand(p, x)
               \/ Land(p) \/ Drop(p) \/ Crash(p) \/ Pause(p) \/ Resume(p)
               \/ \E i \in Items : Claim(p, i) \/ Finish(p, i) \/ AdoptWork(p, i) \/ AdoptGiveBack(p, i)

Spec == Init /\ [][Next]_vars

(* GitHub in the end answers. This assumes that:
   - time passes, and every process's due timer fires, since a tick waits for it;
   - a process gives up on a takeover write that gets no answer;
   - a stopped process does not have its reads go unanswered for ever;
   - a process that keeps sending writes in the end has one accepted in the tick it was sent, so
     its last landed write is young enough for it to serve. Other writes to the branch can make
     any one try fail, but not every try for ever. *)
FairSpec ==
    /\ Spec
    /\ WF_vars(Tick)
    /\ \A p \in Procs : /\ WF_vars((WatchFire(p) \/ ServeFire(p)) /\ UNCHANGED cycleIn)
                        /\ WF_vars(RetakeTimeout(p) /\ UNCHANGED cycleIn)
                        /\ SF_vars(StoppedFire(p) /\ UNCHANGED cycleIn)
                        /\ SF_vars(pend[p].ok /\ pend[p].age = 0 /\ Land(p)
                                     /\ UNCHANGED cycleIn)

-----------------------------------------------------------------------------
TypeOK ==
    /\ phase \in [Procs -> {"down", "watching", "taking", "serving", "stopped", "retaking"}]
    /\ \A p \in Procs : workers[p] \subseteq Items /\ adopt[p] \subseteq Items
    /\ labelled \subseteq Items
    /\ \A d \in Dirs : lock[d] \in Procs \cup {"free"}
    /\ \A p \in Procs : age[p] \in 0..StandDown /\ watched[p] \in 0..Watch /\ fireIn[p] \in 0..WritePeriod
    /\ \A p \in Procs : cycleIn[p] \in 0..PollOf[p]

(* Proves role-process, "One process serves a role at a time": at no moment do two
   processes work the role's items, counting a process that may claim, publish,
   post or write other state, and one whose workers are running. *)
OneProcessWorks ==
    \A p, q \in Procs : p # q => ~(Working(p) /\ Working(q))

(* Proves role-process, "A process that takes over adopts or gives back every claim
   of its role": every item the role has claimed and not yet finished or given back is one
   the serving process works or has still to adopt or give back. *)
EveryClaimAccountedFor ==
    \A p \in Procs : CanAct(p) => labelled \subseteq workers[p] \cup adopt[p]

(* Proves, under FairSpec, the takeover that role-process, "A stopped process serves again only
   through its record", requires: once GitHub answers, a stopped process serves again, unless it
   crashes or finds that another process took over or that the record is gone. That it does so
   only through the record is what OneProcessWorks needs, as UncheckedRetake.cfg shows. *)
StoppedServesAgain ==
    \A p \in Procs : (phase[p] = "stopped") ~> (CanAct(p) \/ phase[p] = "down")

=============================================================================
