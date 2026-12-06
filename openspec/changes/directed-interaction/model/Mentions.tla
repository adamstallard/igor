------------------------------- MODULE Mentions -------------------------------
(***************************************************************************)
(* The mentions source of one role and the runs that answer its mentions,  *)
(* as the OpenSpec change `directed-interaction` specifies them.           *)
(*                                                                         *)
(* A mention is a comment that mentions the Igor. Each has a posted time,  *)
(* an item, an author who has write access or not, and a lag: GitHub lists *)
(* it only that many ticks after its posted time, stamped with the posted  *)
(* time (#252, PR 35 in igor-throwaway-tests).                             *)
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
(* Each rule the model showed that the change needs is a TRUE/FALSE        *)
(* constant, TRUE in the change as specified, and Margin is a number. Each *)
(* file in negative/ turns off one rule, or sets Margin to 0, and TLC run  *)
(* on it finds the violation that the file's comment names.                *)
(*                                                                         *)
(* HoldUnanswered is not a rule of the change but an earlier one, FALSE    *)
(* here: it held the watermark below every unanswered mention handed on.   *)
(* Under it, a role whose `allow` lacks `comment` pinned the watermark for *)
(* good, and HoldOnlyAnswerable is the rule that prevents that.            *)
(* negative/NoHoldOnlyAnswerable.cfg turns HoldOnlyAnswerable off and      *)
(* HoldUnanswered on, the one file that changes two constants; under the   *)
(* change's own rules, MentionsNoComment.cfg shows the watermark is never  *)
(* pinned.                                                                 *)
(*                                                                         *)
(* TLC found one rule the spec lacked. work-triage's tie rule drops a      *)
(* candidate left untriaged that shares its `updatedAt` with one its       *)
(* source triaged that cycle, and the watermark passes it. For a mention   *)
(* that is never listed again once the read's lower bound, the watermark   *)
(* less the margin, is above its posted time. *An Igor learns it was       *)
(* addressed by being mentioned* now says the source holds the watermark   *)
(* below such a mention, which is TieHeld, and negative/NoTieHeld.cfg      *)
(* shows the rule is needed.                                               *)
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
    HoldUnanswered, \* not a rule of the change: the watermark is held below every unanswered mention handed on
    TieHeld         \* a mention candidate tied on `updatedAt` with one taken is held, not dropped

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
    handedOn,   \* every mention the source has handed on (ghost, and the skip set of NoSkipOnlyAnswered)
    held,       \* mentions triage held back for a spent bound (in memory)
    run,        \* run[m]: "none", "started" or "replied", the run answering m now
    rec,        \* rec[m]: <<state, pid>>, state "none", "open" or "closed"
    endReplied, \* endReplied[m]: an end record says m's run replied
    replies,    \* replies[m]: replies that answer m
    failed,     \* mentions whose run ended without a reply
    pid,        \* the serving process's id
    spent,      \* a bound that holds every mention back is spent
    reqSpent,   \* authors whose `requester_share` is spent
    crashes, fails, spends

vars == <<now, wm, phase, readAt, queue, taken, handedOn, held, run, rec,
          endReplied, replies, failed, pid, spent, reqSpent, crashes, fails, spends>>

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
           THEN AnsweredForSkip(m) \/ RunActive(m) \/ m \in queue
           ELSE m \in handedOn \/ RunActive(m) \/ m \in queue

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
    /\ LET listed == {m \in Mentions : Visible(m) /\ Post[m] + Margin >= wm}
           new == {m \in listed : Writer[m] /\ ~Skip(m)}
       IN /\ queue' = new
          /\ handedOn' = handedOn \cup new
    /\ readAt' = now /\ phase' = "triage" /\ taken' = {}
    /\ UNCHANGED <<now, wm, held, run, rec, endReplied, replies, failed, pid,
                   spent, reqSpent, crashes, fails, spends>>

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

\* What the watermark is held below at the end of a cycle.
\* - A candidate left untriaged (work-triage), unless it ties on `updatedAt`
\*   with one taken this cycle and TieHeld is FALSE.
\* - A mention held back for a spent bound (*An Igor learns it was addressed
\*   by being mentioned*, tasks 1.2g and 5.0).
\* - A mention whose run ended without its reply, or whose run's process no
\*   longer serves the role (task 3.3).
\* - With HoldUnanswered, every handed-on mention not yet answered.
\* HoldOnlyAnswerable FALSE holds for a writer's mention whatever the role
\* may do.
Holdable(m) == IF HoldOnlyAnswerable THEN WouldAnswer(m) ELSE Writer[m]
HoldSet ==
    LET left == {m \in queue : TieHeld \/ ~\E t \in taken : Stamp(t) = Stamp(m)}
        crashed == {m \in Mentions : rec[m][1] = "open" /\ rec[m][2] # pid /\ ~Answered(m)}
        unanswered == IF HoldUnanswered
                      THEN {m \in handedOn : ~Answered(m)}
                      ELSE {}
    IN {m \in left \cup held \cup failed \cup crashed \cup unanswered :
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

Next ==
    \/ Tick \/ Read \/ EndCycle \/ Crash \/ Spend \/ Restore
    \/ \E m \in Mentions : Take(m) \/ Reply(m) \/ End(m) \/ BudgetFail(m)
    \/ \E a \in Authors : SpendRequester(a)

\* Time passes until MaxTime, cycles keep running, runs finish, and a spent
\* bound is restored. Crashes, failed runs and spending are bounded and need
\* no fairness.
Fairness ==
    /\ WF_vars(Tick) /\ WF_vars(Read) /\ WF_vars(EndCycle) /\ WF_vars(Restore)
    /\ \A m \in Mentions : WF_vars(Take(m)) /\ WF_vars(Reply(m)) /\ WF_vars(End(m))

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

\* *An Igor learns it was addressed by being mentioned*: "held below any
\* mention it holds back". Between cycles the watermark is not past a mention
\* triage held back that is still unanswered.
WatermarkHoldsHeld ==
    phase = "idle" => \A m \in held : Answered(m) \/ wm <= Post[m]

\* *A run a mention starts ends with a reply* and *An answered mention is not
\* answered again*: every mention from someone with write access is
\* eventually answered, where the role may comment. A run that fails on
\* anything but a spent seat budget replies that it could not answer, and a
\* decline is a reply too; the model's runs either reply or fail on a budget,
\* so "answered" covers both.
EveryWriterAnswered ==
    \A m \in {k \in Mentions : Writer[k] /\ CanComment} : <>Answered(m)

\* Task 1.1: the watermark is never pinned by a mention the role will never
\* answer: every mention's posted time is eventually behind the watermark.
\* It holds because each mention the role would answer is answered.
WatermarkAdvances ==
    \A m \in Mentions : <>(wm > Post[m])
=============================================================================
