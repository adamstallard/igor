------------------------------- MODULE Mentions -------------------------------
(***************************************************************************)
(* The mentions source of one role and the runs that answer its mentions,  *)
(* as the OpenSpec change `directed-interaction` specifies them.           *)
(*                                                                         *)
(* A mention is a comment, review or item body that mentions the Igor.     *)
(* Each has a time, when the text holding it last changed, called its      *)
(* posted time below; an item; an author who has write access or not; and  *)
(* a lag: GitHub lists it only that many ticks after its posted time,      *)
(* stamped with that time (#252, PR 35 in igor-throwaway-tests).           *)
(*                                                                         *)
(* One serving process runs cycles (#242 allows one per role). A cycle     *)
(* reads every listed mention posted at or after its watermark less the    *)
(* margin, skips some (task 1.2c), and hands the rest on, each mention a   *)
(* candidate of its own rather than merged into its item's (*A tracker     *)
(* adapter finds the comments that mention the Igor*). Triage takes at     *)
(* most Cap candidates a cycle. A taken mention is dropped where the role  *)
(* may not comment, held back where a budget bound is spent, and otherwise *)
(* starts an answering run. One flag stands for every bound that holds     *)
(* every mention back: no seat with headroom, a spent `budget_share`, a    *)
(* spent `conversation_share`. A second flag, per author, stands for a     *)
(* spent `requester_share`. The reply such a bound posts, which answers    *)
(* nothing, is not modelled. The cycle ends by setting its watermark.      *)
(*                                                                         *)
(* Triage writes a run's start record as it starts the run; the run then   *)
(* posts its reply and writes its end record, each a separate step, so a   *)
(* crash can fall between any two. A run may instead fail because its      *)
(* seat's budget ran out, writing its end record with no reply. A crash    *)
(* ends every run and loses what the process holds in memory; the process  *)
(* restarts at once with a new id, so a start record of the old id belongs *)
(* to a process that no longer serves the role (task 3.3).                 *)
(*                                                                         *)
(* A person may also start one `igor run` for a mention, on a host other   *)
(* than the serving process's, early enough for RunLimit to pass before    *)
(* time stops. Its start record names the tick it started. The run may     *)
(* reply and write its end record, or die, as a crash or task-execution's  *)
(* absolute ceiling would end it. The serving process cannot read the      *)
(* run's lock, a file on the run's own host, so it treats the mention as   *)
(* held until the end record appears or RunLimit ticks have passed since   *)
(* the start (task 3.3). Triage reads the mention's records again as it    *)
(* starts a run, as one step with writing its start record                 *)
(* (RecheckAtStart); an `igor run` checks them before it starts in every   *)
(* configuration. TLC found that the watermark also has to stay below a    *)
(* mention the source skipped because an `igor run` held it, a mention the *)
(* source never handed on, in addition to HoldUnanswered's rule below      *)
(* (negative/NoHoldIgorRun.cfg).                                           *)
(*                                                                         *)
(* Each rule the model showed that the change needs is a TRUE/FALSE        *)
(* constant, TRUE in the change as specified, and Margin is a number. Each *)
(* file in negative/ turns off one rule, or sets Margin to 0, and TLC run  *)
(* on it finds the violation that the file's comment names.                *)
(*                                                                         *)
(* HoldUnanswered and HoldOnlyAnswerable together are *An Igor learns it   *)
(* was addressed by being mentioned*'s watermark rule: the watermark stays *)
(* at or below every mention the source handed on that the role would      *)
(* answer, until it is answered. Without HoldUnanswered the model holds    *)
(* the watermark only as the change once did, below a mention held back,   *)
(* left untriaged, or whose run ended without its reply. That fails two    *)
(* ways. First, a cycle can pass a mention whose run is still going, so    *)
(* when that run crashes or fails on a spent seat budget the watermark has *)
(* to move back below the read's lower bound to bring the mention back.    *)
(* Second, work-triage's tie rule drops a candidate left untriaged that    *)
(* shares its `updatedAt` with one its source triaged that cycle, and the  *)
(* watermark then passes that mention for good. With HoldUnanswered and    *)
(* without HoldOnlyAnswerable, the watermark is held for every writer's    *)
(* mention, so a role whose `allow` lacks `comment` pins it below a        *)
(* mention it never answers.                                               *)
(*                                                                         *)
(* TLC found that the spec lacked this watermark rule;                     *)
(* negative/NoHoldUnanswered.cfg, where TLC finds                          *)
(* MovesBackOnlyWithinMargin violated, shows the rule is needed.           *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
    MaxTime,        \* the last tick
    Margin,         \* the source reads from this many ticks below its watermark
    Cap,            \* the most candidates triage takes in one cycle
    CanComment,     \* the role's `allow` has `comment`
    MaxCrashes, MaxFails, MaxSpends,
    MentionTime,    \* a mention's candidate carries its mention's posted time as `updatedAt`
    SkipOnlyAnswered, \* the source skips by id only a mention already answered, not every one it handed on
    SkipIfReplied,  \* "answered" is read from the replies, not from the end record
    HoldOnlyAnswerable, \* the watermark is held only for a mention the role would answer
    HoldUnanswered, \* the watermark is held below every mention handed on until it is answered
    RunLimit,       \* the longest an `igor run` may last, in ticks
    MaxIgorRuns,    \* the most `igor run`s started on another host
    IgorStartBy,    \* the last tick one may start, leaving time for RunLimit to pass
    IgorDeadline,   \* the serving process holds an `igor run`'s mention until its end record, or
                    \* until RunLimit ticks have passed since its start
    HoldIgorRun,    \* the watermark is held below a mention an `igor run` holds
    RecheckAtStart  \* triage reads the mention's records again as it starts a run

\* Four mentions. m1 and m2 are on one item, by two writers, and m2 is listed
\* two ticks late. m3 is on another item, posted in the same tick as m2. s1
\* is a stranger's. The writers "a" and "b" each have a `requester_share`.
Mentions == {"m1", "m2", "m3", "s1"}
Item == [m \in Mentions |-> IF m \in {"m1", "m2"} THEN "i1" ELSE "i2"]
Writer == [m \in Mentions |-> m # "s1"]
Author == [m \in Mentions |-> CASE m = "m2" -> "b" [] m = "s1" -> "s" [] OTHER -> "a"]
Post == [m \in Mentions |-> CASE m = "m1" -> 0 [] m = "s1" -> 1 [] OTHER -> 3]
Lag == [m \in Mentions |-> IF m = "m2" THEN 2 ELSE 0]

ASSUME /\ Cap \in 1..3 /\ Margin \in Nat
       /\ \A m \in Mentions : Post[m] + Lag[m] < MaxTime

Authors == {Author[m] : m \in {k \in Mentions : Writer[k]}}

VARIABLES
    now,        \* the current tick
    wm,         \* the source's watermark
    phase,      \* "idle", or "triage" during a cycle
    readAt,     \* the tick the current cycle read at
    queue,      \* candidates handed on this cycle and not yet taken (in memory)
    taken,      \* candidates triage took this cycle (in memory)
    handedOn,   \* every mention the source has handed on, and with HoldIgorRun every one it
                \* skipped for an `igor run` (the hold set, and the skip set of NoSkipOnlyAnswered)
    held,       \* mentions triage held back for a spent bound (in memory)
    run,        \* run[m]: "none", "started" or "replied", the run answering m now
    rec,        \* rec[m]: <<state, pid>>, state "none", "open" or "closed"
    endReplied, \* endReplied[m]: an end record says m's run replied
    replies,    \* replies[m]: replies that answer m
    failed,     \* mentions whose run ended without a reply
    pid,        \* the serving process's id
    spent,      \* a bound that holds every mention back is spent
    reqSpent,   \* authors whose `requester_share` is spent
    crashes, fails, spends,
    irun,       \* irun[m]: "none", "started", "replied", "done" or "dead", an `igor run` answering m
    irRec,      \* irRec[m]: "none", "open" or "closed", that run's start and end records
    irStart,    \* irStart[m]: the tick its start record names
    irn         \* `igor run`s started so far

ivars == <<irun, irRec, irStart, irn>>
vars == <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
          endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends,
          irun, irRec, irStart, irn>>

Init ==
    /\ now = 0 /\ wm = 0 /\ phase = "idle" /\ readAt = 0
    /\ queue = {} /\ taken = {} /\ handedOn = {} /\ held = {}
    /\ run = [m \in Mentions |-> "none"]
    /\ rec = [m \in Mentions |-> <<"none", 0>>]
    /\ endReplied = [m \in Mentions |-> FALSE]
    /\ replies = [m \in Mentions |-> 0]
    /\ failed = {}
    /\ pid = 0 /\ spent = FALSE /\ reqSpent = {}
    /\ crashes = 0 /\ fails = 0 /\ spends = 0
    /\ irun = [m \in Mentions |-> "none"]
    /\ irRec = [m \in Mentions |-> "none"]
    /\ irStart = [m \in Mentions |-> 0]
    /\ irn = 0

Max(S) == CHOOSE x \in S : \A y \in S : y <= x
Min(S) == CHOOSE x \in S : \A y \in S : x <= y

Visible(m) == now >= Post[m] + Lag[m]
Answered(m) == replies[m] >= 1
\* The role answers a writer's mention only where it may comment
\* (*A role that may not comment does nothing for a mention*).
WouldAnswer(m) == Writer[m] /\ CanComment
\* *A tracker adapter finds the comments that mention the Igor*: the
\* candidate's `updatedAt`. Without MentionTime it is the item's latest
\* listed change, here its latest visible mention.
Stamp(m) == IF MentionTime THEN Post[m]
            ELSE Max({Post[n] : n \in {k \in Mentions : Item[k] = Item[m] /\ Visible(k)}})
\* Task 3.3: a start record with no end record blocks the mention only while
\* the process that wrote it still serves the role.
RunActive(m) == rec[m][1] = "open" /\ rec[m][2] = pid
\* Task 3.3: an `igor run`'s start record names its run and host. A serving
\* process on another host cannot read the run's lock, so it holds the
\* mention until the end record appears or RunLimit has passed since the
\* start. Without IgorDeadline it reads the lock as a local file, finds
\* none, and takes the run for gone.
IgorHeld(m) == irRec[m] = "open" /\ IgorDeadline /\ now < irStart[m] + RunLimit
AnsweredForSkip(m) == IF SkipIfReplied THEN Answered(m) ELSE endReplied[m]
\* Task 1.1 and 1.2c.
Skip(m) == IF SkipOnlyAnswered
           THEN AnsweredForSkip(m) \/ RunActive(m) \/ IgorHeld(m) \/ m \in queue
           ELSE m \in handedOn \/ RunActive(m) \/ IgorHeld(m) \/ m \in queue

(* ------------------------------- time ---------------------------------- *)

Tick ==
    /\ now < MaxTime
    /\ now' = now + 1
    /\ UNCHANGED <<wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends>>

(* ------------------------------ a cycle -------------------------------- *)

\* The source checks write access before it hands a mention on.
Read ==
    /\ phase = "idle"
    /\     LET listed == {m \in Mentions : Visible(m) /\ Post[m] + Margin >= wm}
           new == {m \in listed : Writer[m] /\ ~Skip(m)}
           igor == IF HoldIgorRun THEN {m \in listed : Writer[m] /\ IgorHeld(m)} ELSE {}
       IN /\ queue' = new
          /\ handedOn' = handedOn \cup new \cup igor
    /\ readAt' = now /\ phase' = "triage" /\ taken' = {}
    /\ UNCHANGED <<now, wm, held, run, rec, endReplied, replies, failed, pid,
                   spent, reqSpent, crashes, fails, spends>>

Take(m) ==
    /\ phase = "triage" /\ m \in queue /\ Cardinality(taken) < Cap
    /\ queue' = queue \ {m} /\ taken' = taken \cup {m}
    /\ IF ~CanComment \/ (RecheckAtStart /\ (IgorHeld(m) \/ AnsweredForSkip(m)))
         THEN UNCHANGED <<held, run, rec>>
       ELSE IF spent \/ Author[m] \in reqSpent
         THEN /\ held' = held \cup {m} /\ UNCHANGED <<run, rec>>
       ELSE /\ run' = [run EXCEPT ![m] = "started"]
            /\ rec' = [rec EXCEPT ![m] = <<"open", pid>>]
            /\ held' = held \ {m}
    /\ UNCHANGED <<now, wm, phase, readAt, handedOn, endReplied, replies, failed,
                   pid, spent, reqSpent, crashes, fails, spends>>

\* What the watermark is held below at the end of a cycle. With
\* HoldUnanswered, every mention handed on and not yet answered. Without it,
\* as the change once said: a candidate left untriaged unless it ties on
\* `updatedAt` with one taken this cycle (work-triage), a mention held back
\* for a spent bound, and a mention whose run ended without its reply or
\* whose run's process no longer serves the role (task 3.3). Either way,
\* only a mention the role would answer is held; with HoldOnlyAnswerable
\* FALSE, every writer's mention is, and still never a stranger's.
Holdable(m) == IF HoldOnlyAnswerable THEN WouldAnswer(m) ELSE Writer[m]
HoldSet ==
    LET left == {m \in queue : ~\E t \in taken : Stamp(t) = Stamp(m)}
        crashed == {m \in Mentions : rec[m][1] = "open" /\ rec[m][2] # pid}
        once == left \cup held \cup failed \cup crashed
    IN {m \in (IF HoldUnanswered THEN handedOn ELSE once) :
            Holdable(m) /\ ~Answered(m)}

EndCycle ==
    /\ phase = "triage"
    /\ queue = {} \/ Cardinality(taken) = Cap
    /\ wm' = Min({readAt} \cup {Stamp(m) : m \in HoldSet})
    /\ phase' = "idle" /\ queue' = {} /\ taken' = {}
    /\ UNCHANGED <<now, readAt, handedOn, held, run, rec, endReplied, replies,
                   failed, pid, spent, reqSpent, crashes, fails, spends>>

(* ------------------------------ a run ---------------------------------- *)

Reply(m) ==
    /\ run[m] = "started"
    /\ run' = [run EXCEPT ![m] = "replied"]
    /\ replies' = [replies EXCEPT ![m] = @ + 1]
    /\ failed' = failed \ {m}
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, rec,
                   endReplied, pid, spent, reqSpent, crashes, fails, spends>>

End(m) ==
    /\ run[m] = "replied"
    /\ run' = [run EXCEPT ![m] = "none"]
    /\ rec' = [rec EXCEPT ![m] = <<"closed", pid>>]
    /\ endReplied' = [endReplied EXCEPT ![m] = TRUE]
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, replies,
                   failed, pid, spent, reqSpent, crashes, fails, spends>>

\* *A mention being answered counts as being acted on* says that a run that
\* failed because its seat's budget ran out leaves the mention to a later
\* cycle.
BudgetFail(m) ==
    /\ run[m] = "started" /\ fails < MaxFails
    /\ run' = [run EXCEPT ![m] = "none"]
    /\ rec' = [rec EXCEPT ![m] = <<"closed", pid>>]
    /\ failed' = failed \cup {m}
    /\ fails' = fails + 1
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, endReplied,
                   replies, pid, spent, reqSpent, crashes, spends>>

Crash ==
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1
    /\ pid' = pid + 1
    /\ run' = [m \in Mentions |-> "none"]
    /\ phase' = "idle" /\ queue' = {} /\ taken' = {} /\ held' = {}
    /\ UNCHANGED <<now, wm, readAt, handedOn, rec, endReplied, replies, failed,
                   spent, reqSpent, fails, spends>>

(* ---------------------- an `igor run` on another host ------------------- *)

\* A person starts `igor run` for a mention on a host other than the serving
\* process's. It reads the records triage reads, the start and end records
\* and the replies, with run[m] standing for the serving process's start
\* record, and writes a start record naming the tick it started; the check
\* and the write are one step here.
IgorStart(m) ==
    /\ irn < MaxIgorRuns /\ now <= IgorStartBy /\ Visible(m) /\ WouldAnswer(m)
    /\ ~AnsweredForSkip(m) /\ ~RunActive(m) /\ run[m] = "none" /\ irun[m] = "none"
    /\ irun' = [irun EXCEPT ![m] = "started"]
    /\ irRec' = [irRec EXCEPT ![m] = "open"]
    /\ irStart' = [irStart EXCEPT ![m] = now]
    /\ irn' = irn + 1
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends>>

\* The guard on now: task-execution's absolute ceiling kills the run before
\* RunLimit passes, so it cannot reply after. IgorEnd has no such guard: an
\* end record written later changes nothing, since the reply already counts.
IgorReply(m) ==
    /\ irun[m] = "started" /\ now < irStart[m] + RunLimit
    /\ irun' = [irun EXCEPT ![m] = "replied"]
    /\ replies' = [replies EXCEPT ![m] = @ + 1]
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, failed, pid, spent, reqSpent, crashes, fails, spends,
                   irRec, irStart, irn>>

IgorEnd(m) ==
    /\ irun[m] = "replied"
    /\ irun' = [irun EXCEPT ![m] = "done"]
    /\ irRec' = [irRec EXCEPT ![m] = "closed"]
    /\ endReplied' = [endReplied EXCEPT ![m] = TRUE]
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   replies, failed, pid, spent, reqSpent, crashes, fails, spends,
                   irStart, irn>>

\* The run crashes or is killed at the ceiling, leaving its start record open.
IgorDie(m) ==
    /\ irun[m] \in {"started", "replied"}
    /\ irun' = [irun EXCEPT ![m] = "dead"]
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends,
                   irRec, irStart, irn>>

(* --------------------------- the budget -------------------------------- *)

Spend ==
    /\ spends < MaxSpends /\ ~spent
    /\ spent' = TRUE /\ spends' = spends + 1
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, reqSpent, crashes, fails>>

SpendRequester(a) ==
    /\ spends < MaxSpends /\ a \notin reqSpent
    /\ reqSpent' = reqSpent \cup {a} /\ spends' = spends + 1
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, spent, crashes, fails>>

Restore ==
    /\ spent \/ reqSpent # {}
    /\ spent' = FALSE /\ reqSpent' = {}
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, crashes, fails, spends>>

Serving ==
    \/ Tick \/ Read \/ EndCycle \/ Crash \/ Spend \/ Restore
    \/ \E m \in Mentions : Take(m) \/ Reply(m) \/ End(m) \/ BudgetFail(m)
    \/ \E a \in Authors : SpendRequester(a)

Next ==
    \/ Serving /\ UNCHANGED ivars
    \/ \E m \in Mentions : IgorStart(m) \/ IgorReply(m) \/ IgorEnd(m) \/ IgorDie(m)

\* Time passes until MaxTime, cycles keep running, the serving process's
\* runs finish, and a spent bound is restored. Crashes, failed runs and
\* spending are bounded and need no fairness, and an `igor run` need not
\* reply, end or die.
Fairness ==
    /\ WF_vars(Tick /\ UNCHANGED ivars) /\ WF_vars(Read /\ UNCHANGED ivars)
    /\ WF_vars(EndCycle /\ UNCHANGED ivars) /\ WF_vars(Restore /\ UNCHANGED ivars)
    /\ \A m \in Mentions : WF_vars(Take(m) /\ UNCHANGED ivars)
                          /\ WF_vars(Reply(m) /\ UNCHANGED ivars)
                          /\ WF_vars(End(m) /\ UNCHANGED ivars)

Spec == Init /\ [][Next]_vars /\ Fairness

(* ---------------------------- properties ------------------------------- *)

TypeOK ==
    /\ now \in 0..MaxTime /\ wm \in 0..MaxTime
    /\ phase \in {"idle", "triage"}
    /\ queue \subseteq Mentions /\ taken \subseteq Mentions /\ held \subseteq Mentions
    /\ \A m \in Mentions : run[m] \in {"none", "started", "replied"}
    /\ \A m \in Mentions : irun[m] \in {"none", "started", "replied", "done", "dead"}

\* *An answered mention is not answered again*, with task 3.3's start and end
\* records and 1.2c's skip: no mention gets two replies that answer it, even
\* across a crash between a reply and its end record.
NoDoubleAnswer == \A m \in Mentions : replies[m] <= 1

\* *An Igor learns it was addressed by being mentioned*: between cycles the
\* watermark is not past a mention triage held back that is still unanswered.
WatermarkHoldsHeld ==
    phase = "idle" => \A m \in held : Answered(m) \/ wm <= Post[m]

\* Every mention from someone with write access is eventually answered,
\* where the role may comment. TLC checks this property with all of these
\* rules in place: *A run a mention starts ends with a reply*; the watermark
\* rule of *An Igor learns it was addressed by being mentioned*; "until
\* neither holds" in *A mention waiting for a seat is told when one
\* returns*; and "SHALL be answered later" in *Conversation is bounded by
\* budget, not by a count of exchanges* and *One requester's answers are
\* bounded by spend*. A run that fails on anything but a spent seat budget
\* replies that it could not answer, and a decline is a reply too; the model
\* represents both as an ordinary Reply, so "answered" covers them.
EveryWriterAnswered ==
    \A m \in {k \in Mentions : Writer[k] /\ CanComment} : <>Answered(m)

\* *An Igor learns it was addressed by being mentioned*: the watermark is
\* held only for a mention "that the role would answer", so a mention the
\* role never answers never pins it, and each mention it would answer is
\* answered (EveryWriterAnswered) and then holds it no longer. So every
\* mention's posted time is eventually behind the watermark.
WatermarkAdvances ==
    \A m \in Mentions : <>(wm > Post[m])

\* *An Igor learns it was addressed by being mentioned*: a cycle moves the
\* watermark back only to a mention its own read listed, never below that
\* read's lower bound, the watermark less the margin. A mention handed on
\* holds the watermark from the cycle that first listed it until it is
\* answered, so no later cycle passes it, and only a newly listed mention,
\* which is within the margin, can pull the watermark back.
MovesBackOnlyWithinMargin ==
    [][wm' + Margin >= wm]_vars
=============================================================================
