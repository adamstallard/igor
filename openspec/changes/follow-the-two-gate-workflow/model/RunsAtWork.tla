----------------------------- MODULE RunsAtWork -----------------------------
(***************************************************************************)
(* Which run is at work on one item, where several processes of one role   *)
(* can take it: the role's serving process, and any `igor run` beside it.  *)
(* The claim does not keep them apart: they act as one GitHub App and set  *)
(* one and the same label. The at-work file on the state branch keeps them *)
(* apart: it holds at most one work entry for the item.                    *)
(*                                                                         *)
(* A run reads the file, writes its entry where no run is at work, and     *)
(* only then claims the item. It renews the entry as each step starts and  *)
(* just before its run record and push, which are one step here. At its end*)
(* it releases the claim, then removes the entry. Reading and writing are  *)
(* two steps here, so two processes can both read "no run at work" before  *)
(* either writes. A write carries the                                      *)
(* version it read. GitHub refuses it where the file has changed since,    *)
(* and the run then reads again and decides again. A write can also land   *)
(* without its answer arriving, or fail for good.                          *)
(*                                                                         *)
(* A process can be killed between any two steps, and its entry then stays.*)
(* The next serving process removes a serving process's entries as it      *)
(* takes over (#242 keeps two from serving at once). An entry of `igor     *)
(* run` stops counting once it is older than the longest step and a        *)
(* margin. The model has no clock: an entry can grow too old only where    *)
(* its run has ended, or has started a second step since it wrote the      *)
(* entry, or where the host was suspended (a pause).                       *)
(*                                                                         *)
(* A wait for a seat is a step here, as is a round of the repository's     *)
(* checks. A run can also have no steps, as when a process that took over  *)
(* gives back a left claim, one that its killed predecessor still held.    *)
(*                                                                         *)
(* Left out: a renewal's own read and write, taken as one step, since the  *)
(* write is refused where the file changed between them; a pause between   *)
(* the renewal before the push and the push itself, which would have to    *)
(* last hours; a state branch that is deleted; a person who deletes the    *)
(* entry of a run that is still going; other roles, whose Igors have other *)
(* labels; one-phase runs; and what a run pushes and still owes, which     *)
(* RunLifecycle.tla and RunRecord.tla follow.                              *)
(*                                                                         *)
(* Each rule is a constant, TRUE in the change as specified. Each file in  *)
(* negative/atwork/ sets one FALSE, and TLC must then find the violation   *)
(* its comment names. A phrase in *stars* is the title of a requirement in *)
(* ../specs/two-phase-workflow/spec.md.                                    *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
    Serve,          \* the serving process; the one that replaces it has its name
    Named,          \* processes of `igor run`
    MaxRuns, MaxSteps, MaxKills, MaxFails, MaxPauses,
    Conditional,    \* a write is refused where the file changed since its read
    DecidesAgain,   \* after a refused write a run looks again who is at work
    EntryFirst,     \* a run enters itself before it claims the item
    EachStep,       \* a run renews its entry as each step starts
    MustLand,       \* a step does not start where its entry was not written
    OwnOnly,        \* a run renews only an entry that is still its own
    ReleaseFirst,   \* a run releases its claim before it removes its entry
    LeavesClaim,    \* a run that finds another's entry leaves the claim alone
    ClearsOnlyServed, \* a takeover removes no entry of `igor run`
    LeftUnderEntry, \* a left claim is given back only under an own entry
    Expires         \* an entry too old no longer counts

Procs == Serve \cup Named
None == [id |-> 0, by |-> "nobody"]

VARIABLES
    file,   \* the item's entry
    ver,    \* the file's version
    old,    \* the entry is older than the longest step and the margin
    label,  \* the role's label is on the item
    pc, id, seen,
    left,   \* steps the run has yet to take
    pushes, \* whether the run has anything to push
    since,  \* steps started since the run last wrote its entry
    runs, kills, fails, pauses,
    badPush \* a run pushed after another run had taken the item

vars == <<file, ver, old, label, pc, id, seen, left, pushes, since, runs, kills, fails,
          pauses, badPush>>
counts == <<runs, kills, fails, pauses>>

Init ==
    /\ file = None /\ ver = 0 /\ old = FALSE /\ label = FALSE
    /\ pc = [p \in Procs |-> "idle"] /\ id = [p \in Procs |-> 0]
    /\ seen = [p \in Procs |-> 0] /\ left = [p \in Procs |-> 0]
    /\ pushes = [p \in Procs |-> FALSE] /\ since = [p \in Procs |-> 0]
    /\ runs = 0 /\ kills = 0 /\ fails = 0 /\ pauses = 0 /\ badPush = FALSE

By(p) == IF p \in Serve THEN "serve" ELSE "run"
Entry(p) == [id |-> id[p], by |-> By(p)]
Mine(p) == file.id = id[p]
NobodyAtWork == file.id = 0 \/ old

Gone == {"idle", "dead"}
Alive(r) == \E p \in Procs : pc[p] \notin Gone /\ id[p] = r

Go(p, to) == pc' = [pc EXCEPT ![p] = to]
Put(e) == file' = e /\ ver' = ver + 1 /\ old' = FALSE

(* ------------------------------ starting ------------------------------- *)
Start(p) ==
    /\ pc[p] = "idle" /\ runs < MaxRuns
    /\ EntryFirst => NobodyAtWork
    /\ runs' = runs + 1 /\ id' = [id EXCEPT ![p] = runs + 1]
    /\ seen' = [seen EXCEPT ![p] = ver] /\ since' = [since EXCEPT ![p] = 0]
    /\ \E n \in 0..MaxSteps :
          /\ left' = [left EXCEPT ![p] = n]
          /\ pushes' = [pushes EXCEPT ![p] = n > 0]
    /\ Go(p, IF EntryFirst THEN "enter" ELSE "again")
    /\ label' = (label \/ ~EntryFirst)
    /\ UNCHANGED <<file, ver, old, kills, fails, pauses, badPush>>

Enter(p) ==
    /\ pc[p] = "enter"
    /\ IF Conditional /\ seen[p] # ver
       THEN IF DecidesAgain
            THEN Go(p, "again") /\ UNCHANGED <<file, ver, old, seen>>
            ELSE seen' = [seen EXCEPT ![p] = ver] /\ UNCHANGED <<file, ver, old, pc>>
       ELSE Put(Entry(p)) /\ Go(p, "claim") /\ UNCHANGED seen
    /\ UNCHANGED <<label, id, left, pushes, since, counts, badPush>>

(* The write lands and its answer is lost, or it fails for good.           *)
EnterFails(p) ==
    /\ pc[p] = "enter" /\ fails < MaxFails /\ fails' = fails + 1
    /\ \/ (Conditional => seen[p] = ver) /\ Put(Entry(p)) /\ Go(p, "again")
       \/ Go(p, "idle") /\ UNCHANGED <<file, ver, old>>
    /\ UNCHANGED <<label, id, seen, left, pushes, since, runs, kills, pauses, badPush>>

Again(p) ==
    /\ pc[p] = "again"
    /\ seen' = [seen EXCEPT ![p] = ver]
    /\ Go(p, IF Mine(p) THEN "claim" ELSE IF NobodyAtWork THEN "enter" ELSE "idle")
    /\ label' = IF ~EntryFirst /\ ~Mine(p) /\ ~NobodyAtWork THEN FALSE ELSE label
    /\ UNCHANGED <<file, ver, old, id, left, pushes, since, counts, badPush>>

Claim(p) ==
    /\ pc[p] = "claim" /\ label' = TRUE
    /\ Go(p, IF left[p] = 0 THEN "release" ELSE "step")
    /\ UNCHANGED <<file, ver, old, id, seen, left, pushes, since, counts, badPush>>

(* ------------------------------- working ------------------------------- *)
Next1(p) == IF left[p] = 0 THEN "push" ELSE "work"
Goes(p) == Go(p, Next1(p)) /\ since' = [since EXCEPT ![p] = IF left[p] = 0 THEN @ ELSE @ + 1]

Begin(p) ==
    /\ pc[p] = "step"
    /\ \/ /\ EachStep \/ left[p] = 0
          /\ IF Mine(p) \/ ~OwnOnly
             THEN Put(Entry(p)) /\ Go(p, Next1(p)) /\ since' = [since EXCEPT ![p] = 1]
             ELSE Go(p, "release") /\ UNCHANGED <<file, ver, old, since>>
          /\ UNCHANGED fails
       \/ ~EachStep /\ left[p] > 0 /\ Goes(p) /\ UNCHANGED <<file, ver, old, fails>>
       \/ /\ fails < MaxFails /\ fails' = fails + 1 /\ UNCHANGED <<file, ver, old>>
          /\ IF MustLand THEN Go(p, "release") /\ UNCHANGED since ELSE Goes(p)
    /\ UNCHANGED <<label, id, seen, left, pushes, runs, kills, pauses, badPush>>

EndStep(p) ==
    /\ pc[p] = "work" /\ left' = [left EXCEPT ![p] = @ - 1] /\ Go(p, "step")
    /\ UNCHANGED <<file, ver, old, label, id, seen, pushes, since, counts, badPush>>

Push(p) ==
    /\ pc[p] = "push" /\ Go(p, "release")
    /\ badPush' = (badPush \/ (file.id > id[p]))
    /\ UNCHANGED <<file, ver, old, label, id, seen, left, pushes, since, counts>>

(* ------------------------------- ending -------------------------------- *)
Release(p) ==
    /\ pc[p] = (IF ReleaseFirst THEN "release" ELSE "clear")
    /\ label' = IF LeavesClaim /\ ReleaseFirst /\ file.id # 0 /\ ~Mine(p) THEN label ELSE FALSE
    /\ Go(p, IF ReleaseFirst THEN "clear" ELSE "idle")
    /\ UNCHANGED <<file, ver, old, id, seen, left, pushes, since, counts, badPush>>

Clear(p) ==
    /\ pc[p] = (IF ReleaseFirst THEN "clear" ELSE "release")
    /\ Go(p, IF ReleaseFirst THEN "idle" ELSE "clear")
    /\ \/ (IF Mine(p) THEN Put(None) ELSE UNCHANGED <<file, ver, old>>) /\ UNCHANGED fails
       \/ fails < MaxFails /\ fails' = fails + 1 /\ UNCHANGED <<file, ver, old>>
    /\ UNCHANGED <<label, id, seen, left, pushes, since, runs, kills, pauses, badPush>>

(* ------------------------- kills, pauses, time ------------------------- *)
Kill(p) ==
    /\ pc[p] \notin Gone /\ kills < MaxKills /\ kills' = kills + 1 /\ Go(p, "dead")
    /\ UNCHANGED <<file, ver, old, label, id, seen, left, pushes, since, runs, fails, pauses,
                   badPush>>

(* A person starts `igor run` again, or a new serving process takes over.  *)
Restart(p) ==
    /\ pc[p] = "dead"
    /\ IF p \in Serve /\ file.id # 0 /\ (file.by = "serve" \/ ~ClearsOnlyServed)
       THEN Put(None) ELSE UNCHANGED <<file, ver, old>>
    /\ Go(p, IF p \in Serve /\ ~LeftUnderEntry /\ NobodyAtWork' THEN "giveback" ELSE "idle")
    /\ UNCHANGED <<label, id, seen, left, pushes, since, counts, badPush>>

(* Only with LeftUnderEntry FALSE: the process that took over saw no run   *)
(* at work, and now takes the label off, with no entry of its own.         *)
GiveBack(p) ==
    /\ pc[p] = "giveback" /\ label' = FALSE /\ Go(p, "idle")
    /\ UNCHANGED <<file, ver, old, id, seen, left, pushes, since, counts, badPush>>

GrowsOld ==
    /\ Expires /\ file.id # 0 /\ ~old
    /\ \/ ~Alive(file.id)
       \/ \E p \in Procs : pc[p] = "work" /\ Mine(p) /\ since[p] > 1
    /\ old' = TRUE
    /\ UNCHANGED <<file, ver, label, pc, id, seen, left, pushes, since, counts, badPush>>

Pause(p) ==
    /\ Expires /\ pc[p] \in {"step", "work"} /\ Mine(p) /\ ~old
    /\ pauses < MaxPauses /\ pauses' = pauses + 1 /\ old' = TRUE
    /\ UNCHANGED <<file, ver, label, pc, id, seen, left, pushes, since, runs, kills, fails,
                   badPush>>

Go1(p) == Start(p) \/ Enter(p) \/ Again(p) \/ Claim(p) \/ Begin(p) \/ EndStep(p) \/ Push(p)
          \/ Release(p) \/ Clear(p) \/ Restart(p) \/ GiveBack(p)
Next == GrowsOld \/ \E p \in Procs : Go1(p) \/ EnterFails(p) \/ Kill(p) \/ Pause(p)
Spec == Init /\ [][Next]_vars /\ WF_vars(GrowsOld) /\ \A p \in Procs : WF_vars(Go1(p))

(* ------------------------------ properties ----------------------------- *)
(* At work here: the process acts on the item, whether or not the file     *)
(* still shows its entry. A run in "clear" has released the claim, and all *)
(* it has left to do is to remove its entry.                               *)
AtWork(p) == pc[p] \in {"claim", "step", "work", "push", "release"}

(* *Two runs cannot both enter an item*, and *A run renews its entry as    *)
(* each step starts*: never two runs at work on one item, unless a host was*)
(* paused. What still holds after a pause is ReplacedPushesNothing.        *)
OneRunAtWork == pauses = 0 => Cardinality({p \in Procs : AtWork(p)}) <= 1

(* *A run renews its entry as each step starts* and *A run that another has*)
(* replaced leaves the claim alone*: a run that another has replaced pushes*)
(* nothing.                                                                *)
ReplacedPushesNothing == ~badPush

(* *A run enters itself before it claims its item*, *A run is at work until*)
(* its entry goes or grows too old* and *A run that another has replaced   *)
(* leaves the claim alone*: nobody else takes the label off an item whose  *)
(* run still has its entry.                                                *)
ClaimStands == \A p \in Procs : pc[p] \in {"step", "work", "push"} /\ Mine(p) => label

(* *A run is at work until its entry goes or grows too old*: a crashed     *)
(* run's item is worked again, as long as runs are left to start.          *)
WorkedAgain ==
    \A r \in 1..MaxRuns :
        (file.id = r /\ ~Alive(r)) ~> (runs = MaxRuns \/ \E p \in Procs : AtWork(p) /\ id[p] > r)
=============================================================================
