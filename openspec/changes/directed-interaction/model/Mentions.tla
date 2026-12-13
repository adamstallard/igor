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
(* most Cap candidates a cycle. Cap, and the tie rule that HoldSet's       *)
(* `left` models further down, apply only to a candidate that reaches the  *)
(* model stage. An answer-only candidate never does; the `mention-work`    *)
(* change, which builds on this one and lets a mention get work, adds      *)
(* candidates that do. For an answer-only candidate they never fire, so    *)
(* they add states and change no result. A taken mention is dropped, with  *)
(* no run and no hold, where the role may not comment; it is held back     *)
(* where a budget bound is spent, and otherwise starts an answering run.   *)
(* One flag, `spent`, stands for every bound that holds every mention      *)
(* back: no seat with headroom, a spent `budget_share`, a spent            *)
(* `conversation_share`. A set of authors, `reqSpent`, stands for those    *)
(* whose `requester_share` is spent. The reply such a bound posts, which   *)
(* answers nothing, is not modelled. The cycle ends by setting its         *)
(* watermark.                                                              *)
(*                                                                         *)
(* Triage writes a run's start record as it starts the run; the run then   *)
(* posts its reply and writes its end record, each a separate step, so a   *)
(* crash can fall between any two. A run may instead fail because its      *)
(* seat's budget ran out, writing its end record with no reply. A crash    *)
(* ends every run and loses what the process holds in memory; the process  *)
(* restarts at once with a new id, so a start record of the old id belongs *)
(* to a process that no longer serves the role (task 3.3).                 *)
(*                                                                         *)
(* A mention's reply can also fail for good: its item is deleted or        *)
(* transferred, its repository is archived, or the repository is gone from *)
(* the App's installation. The model keeps one state for all of these, a   *)
(* mention that can take no reply, since the spec releases each alike. A   *)
(* run for such a mention cannot reply. With ReleaseUnanswerable it writes *)
(* an end record marking the mention unanswerable; the source then skips   *)
(* that mention and no longer holds its watermark for it. Some of these    *)
(* mentions, such as one on a deleted item, are also listed by no later    *)
(* read, so no run can start for one that was waiting. With                *)
(* ReleaseDeleted, where no run is answering such a mention, the source    *)
(* itself marks it unanswerable once its reads have failed for 24 hours,   *)
(* which the model takes as one step (*A waiting mention no run can answer *)
(* is released*).                                                          *)
(*                                                                         *)
(* Each rule the model showed that the change needs is a TRUE/FALSE        *)
(* constant, TRUE in the change as specified, and Margin is a number. Each *)
(* file in negative/ turns off one rule, or sets Margin to 0, and TLC run  *)
(* on it finds the violation that the file's comment names.                *)
(*                                                                         *)
(* HoldUnanswered and HoldOnlyAnswerable together are *A mention           *)
(* waiting for its answer holds the mentions source's watermark*:          *)
(* the watermark stays at or below every mention the source handed on,     *)
(* which in the model covers one later held back, that the role would      *)
(* answer, until it is answered or marked                                  *)
(* unanswerable; "at or below" is the model's stand-in for the             *)
(* requirement's "below". Without HoldUnanswered the model holds the       *)
(* watermark only below a mention held back, one left untriaged that ties  *)
(* on `updatedAt` with no candidate taken that cycle, or one whose run     *)
(* ended without its reply or whose process stopped. That fails two ways.  *)
(* First, a cycle can pass a mention whose run is still going, so when     *)
(* that run crashes or fails on a spent seat budget the watermark has to   *)
(* move back below the read's lower bound to bring the mention back.       *)
(* Second, work-triage's tie rule drops a candidate left untriaged that    *)
(* shares its `updatedAt` with one its source triaged that cycle, and the  *)
(* watermark then passes that mention for good. With HoldUnanswered and    *)
(* without HoldOnlyAnswerable, the watermark is held for every writer's    *)
(* mention, so a role whose `allow` lacks `comment` pins it below a        *)
(* mention it never answers.                                               *)
(*                                                                         *)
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
    MaxGone,        \* the most mentions whose item stops taking replies
    ReleaseUnanswerable, \* an end record marking a mention unanswerable releases the watermark
    ReleaseDeleted  \* the source marks unanswerable a waiting mention that has been deleted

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
    handedOn,   \* every mention the source has handed on: the hold set under HoldUnanswered,
                \* and the skip set of NoSkipOnlyAnswered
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
    gone,       \* mentions whose item no longer takes a reply
    deleted,    \* the mentions in gone that no read lists any more
    unans       \* mentions an end record marks unanswerable

\* The variables only Read, Vanish and GiveUp may change; every other action
\* leaves them unchanged.
gvars == <<gone, deleted, unans>>
vars == <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
          endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends,
          gone, deleted, unans>>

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
    /\ gone = {} /\ deleted = {} /\ unans = {}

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
AnsweredForSkip(m) == IF SkipIfReplied THEN Answered(m) ELSE endReplied[m]
\* Task 1.1 and 1.2c.
Skip(m) == IF SkipOnlyAnswered
           THEN AnsweredForSkip(m) \/ m \in unans \/ RunActive(m) \/ m \in queue
           ELSE m \in handedOn \/ RunActive(m) \/ m \in queue

(* ------------------------------- time ---------------------------------- *)

Tick ==
    /\ now < MaxTime
    /\ now' = now + 1
    /\ UNCHANGED <<wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends>>

(* ------------------------------ a cycle -------------------------------- *)

\* The source checks write access before it hands a mention on. A waiting
\* mention is one it holds the watermark for; where that mention has been
\* deleted, which a read by id finds, and no run is answering it, the source
\* marks it unanswerable.
Read ==
    /\ phase = "idle"
    /\ LET listed == {m \in Mentions \ deleted : Visible(m) /\ Post[m] + Margin >= wm}
           new == {m \in listed : Writer[m] /\ ~Skip(m)}
           lost == {m \in handedOn \cap deleted :
                       WouldAnswer(m) /\ ~Answered(m) /\ ~RunActive(m)}
       IN /\ queue' = new
          /\ handedOn' = handedOn \cup new
          /\ unans' = IF ReleaseDeleted THEN unans \cup lost ELSE unans
    /\ readAt' = now /\ phase' = "triage" /\ taken' = {}
    /\ UNCHANGED <<now, wm, held, run, rec, endReplied, replies, failed, pid,
                   spent, reqSpent, crashes, fails, spends, gone, deleted>>

Take(m) ==
    /\ phase = "triage" /\ m \in queue /\ Cardinality(taken) < Cap
    /\ queue' = queue \ {m} /\ taken' = taken \cup {m}
    /\ IF ~CanComment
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
\* only these: a candidate left untriaged unless it ties on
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
            Holdable(m) /\ ~Answered(m) /\ m \notin unans}

EndCycle ==
    /\ phase = "triage"
    /\ queue = {} \/ Cardinality(taken) = Cap
    /\ wm' = Min({readAt} \cup {Stamp(m) : m \in HoldSet})
    /\ phase' = "idle" /\ queue' = {} /\ taken' = {}
    /\ UNCHANGED <<now, readAt, handedOn, held, run, rec, endReplied, replies,
                   failed, pid, spent, reqSpent, crashes, fails, spends>>

(* ------------------------------ a run ---------------------------------- *)

Reply(m) ==
    /\ run[m] = "started" /\ m \notin gone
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

(* ------------------- an item that stops taking replies ------------------ *)

Vanish(m) ==
    /\ Cardinality(gone) < MaxGone /\ ~Answered(m)
    /\ gone' = gone \cup {m}
    /\ deleted' \in {deleted, deleted \cup {m}}
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
                   endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends, unans>>

\* The run's reply fails for good. With ReleaseUnanswerable its end record
\* marks the mention unanswerable; without, the run ends as BudgetFail's
\* does, adding the mention to failed, though no MaxFails caps it,
\* and the source hands the mention on again.
GiveUp(m) ==
    /\ run[m] = "started" /\ m \in gone
    /\ run' = [run EXCEPT ![m] = "none"]
    /\ rec' = [rec EXCEPT ![m] = <<"closed", pid>>]
    /\ IF ReleaseUnanswerable
         THEN /\ unans' = unans \cup {m} /\ UNCHANGED failed
         ELSE /\ failed' = failed \cup {m} /\ UNCHANGED unans
    /\ UNCHANGED <<now, wm, phase, readAt, queue, taken, handedOn, held, endReplied,
                   replies, pid, spent, reqSpent, crashes, fails, spends, gone, deleted>>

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
    \/ Tick \/ EndCycle \/ Crash \/ Spend \/ Restore
    \/ \E m \in Mentions : Take(m) \/ Reply(m) \/ End(m) \/ BudgetFail(m)
    \/ \E a \in Authors : SpendRequester(a)

Next ==
    \/ Serving /\ UNCHANGED gvars
    \/ Read
    \/ \E m \in Mentions : Vanish(m) \/ GiveUp(m)

\* Time passes until MaxTime, cycles keep running, runs finish, and a spent
\* bound is restored, and a run whose reply fails for good gives up. Crashes,
\* failed runs, spending and items that stop taking replies are bounded and
\* need no fairness.
Fairness ==
    /\ WF_vars(Tick /\ UNCHANGED gvars) /\ WF_vars(Read)
    /\ WF_vars(EndCycle /\ UNCHANGED gvars) /\ WF_vars(Restore /\ UNCHANGED gvars)
    /\ \A m \in Mentions : /\ WF_vars(Take(m) /\ UNCHANGED gvars)
                          /\ WF_vars(Reply(m) /\ UNCHANGED gvars)
                          /\ WF_vars(End(m) /\ UNCHANGED gvars)
                          /\ WF_vars(GiveUp(m))

Spec == Init /\ [][Next]_vars /\ Fairness

(* ---------------------------- properties ------------------------------- *)

TypeOK ==
    /\ now \in 0..MaxTime /\ wm \in 0..MaxTime
    /\ phase \in {"idle", "triage"}
    /\ queue \subseteq Mentions /\ taken \subseteq Mentions /\ held \subseteq Mentions
    /\ \A m \in Mentions : run[m] \in {"none", "started", "replied"}

\* *An answered mention is not answered again*, with task 3.3's start and end
\* records and 1.2c's skip: no mention gets two replies that answer it, even
\* across a crash between a reply and its end record.
NoDoubleAnswer == \A m \in Mentions : replies[m] <= 1

\* *A mention waiting for its answer holds the mentions source's watermark*: between cycles the
\* watermark is not past a mention triage held back that is still unanswered
\* and not marked unanswerable.
WatermarkHoldsHeld ==
    phase = "idle" => \A m \in held : Answered(m) \/ m \in unans \/ wm <= Post[m]

\* Every mention from someone with write access is eventually answered,
\* where the role may comment, or marked unanswerable once its item stops
\* taking replies, unless it was deleted before any read handed it on. TLC checks this property with all of these rules in
\* place: *A run a mention starts ends with a reply*, including its rule on a
\* mention that can no longer take a reply; *A waiting mention no run can
\* answer is released*; the watermark
\* rule of *A mention waiting for its answer holds the mentions source's watermark*;
\* "until a seat has headroom and the share is unspent", the share being
\* `budget_share`, in *A mention waiting for a seat is told when one returns*; "wait for room" in *Conversation is
\* bounded by budget, not by a count of exchanges*; and "SHALL be answered
\* later" in *One requester's answers are bounded by spend*. A run that fails
\* on anything but a spent seat budget replies that it could not answer; the
\* model represents that as an ordinary Reply, so "answered" covers it. A
\* probe run that meets its own condition's fault posts no reply and leaves
\* its mention held; the model has no conditions, so that mention is answered
\* later as one held for a spent seat is.
EveryWriterAnswered ==
    \A m \in {k \in Mentions : Writer[k] /\ CanComment} : 
        <>(Answered(m) \/ m \in unans \/ m \in (deleted \ handedOn))

\* *A mention waiting for its answer holds the mentions source's watermark*: the watermark is
\* held only for a mention "that the role would handle", a writer's mention
\* where the role may comment, so a mention the role never handles never pins it, and each mention it would answer is
\* answered or marked unanswerable (EveryWriterAnswered) and then holds it
\* no longer. So every
\* mention's posted time is eventually behind the watermark.
WatermarkAdvances ==
    \A m \in Mentions : <>(wm > Post[m])

\* *A mention waiting for its answer holds the mentions source's watermark*: a cycle moves the
\* watermark back only to a mention its own read listed, never below that
\* read's lower bound, the watermark less the margin. No read reaches further
\* back than that, so a mention the watermark passed by more than the margin
\* is listed by no later read; this property fails exactly when bringing such
\* a mention back would need a longer move. A mention handed on holds the
\* watermark from the cycle that first listed it until the mention is
\* answered or marked unanswerable, so no later cycle passes it, and only a
\* newly listed mention, which is within the margin, can pull the watermark
\* back.
MovesBackOnlyWithinMargin ==
    [][wm' + Margin >= wm]_vars
=============================================================================
