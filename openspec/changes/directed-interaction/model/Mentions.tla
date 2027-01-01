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
(* adapter finds the comments that mention the Igor*). Triage takes      *)
(* every candidate handed on: an answer-only candidate never reaches       *)
(* work-triage's model stage, so that stage's cap on model calls and its   *)
(* rule for a candidate left untriaged never apply to it, and this TLA+   *)
(* model leaves both out. A taken mention is dropped, with                 *)
(* no run and no hold, where the role may not comment; it is held back     *)
(* where a budget bound is spent, and otherwise starts an answering run.   *)
(* One flag, `spent`, stands for every bound that holds every mention      *)
(* back: no seat the role can spend, or a spent `conversation_share`. A   *)
(* set of authors, `reqSpent`, stands for those                            *)
(* whose `requester_share` is spent. The reply such a bound posts, which   *)
(* answers nothing, is not modelled. The cycle ends by setting its         *)
(* watermark.                                                              *)
(*                                                                         *)
(* Triage starts a run, which the process holds in memory; the run then   *)
(* posts its reply and writes its run row, each a separate step, so a      *)
(* crash can fall after the start or after the reply. A run may instead    *)
(* fail because its                                                        *)
(* seat's budget ran out, writing its run row with no reply. A crash ends  *)
(* every run and loses what the process holds in memory, and the process   *)
(* restarts at once. No record says a run is going: only the process's    *)
(* memory does (task 3.3).                                                 *)
(*                                                                         *)
(* A mention's reply can also fail for good: its item is deleted or        *)
(* transferred, its repository is archived, or the repository is gone from *)
(* the App's installation. The model keeps one state for all of these, a   *)
(* mention that can take no reply, since the spec releases each alike. A   *)
(* run for such a mention cannot reply. With ReleaseUnanswerable it writes *)
(* a run row marking the mention unanswerable; the source then skips      *)
(* that mention, which waits no longer. Some of these mentions, such as   *)
(* one on a deleted item, are also listed by no later read and fail every  *)
(* read by id, so no run can start for one that was waiting. With          *)
(* ReleaseDeleted, where no run is answering such a mention, the source    *)
(* itself marks it unanswerable once its reads have failed for 24 hours,   *)
(* which the model takes as one step (*A waiting mention no run can answer *)
(* is released*).                                                          *)
(*                                                                         *)
(* The source keeps, on the state branch, the mentions waiting for an     *)
(* answer: each one it handed on or held back that the role would answer,  *)
(* until it is answered or marked unanswerable (*A mention waits until it  *)
(* is answered*). Each cycle it reads them by id and hands on each that no *)
(* run is answering (*A waiting mention is read by its id*). Since that    *)
(* read finds them however far the watermark has moved, the watermark      *)
(* moves to the time of each read, held below no mention.                  *)
(*                                                                         *)
(* The state branch can be lost, with the watermark, the waiting set and   *)
(* every run row on it. The source then starts with no                    *)
(* watermark and lists the mentions posted on open items in the last      *)
(* Window ticks, handing on each writer's one that no reply answers (*A    *)
(* mentions source with no watermark finds what still waits*). A mention   *)
(* that rebuild misses, on an item closed meanwhile or older than Window,  *)
(* is a loss that requirement accepts. EveryWriterAnswered allows that    *)
(* loss and a mention deleted before any read handed it on; TLC finds no   *)
(* other mention lost. Since only the process's memory says a run is      *)
(* going, a later cycle could start a second run for a mention whose first *)
(* run is still going, with or without a lost state branch; the process's *)
(* check                                                                   *)
(* of its own live runs (*A process checks its own live runs before        *)
(* starting one for a mention*) prevents that, and without it TLC finds    *)
(* NoDoubleAnswer violated                                                 *)
(* (negative/NoInMemoryCheck.cfg). The model starts with a watermark of 0, *)
(* so the listing with no watermark runs only after a loss, and a role's   *)
(* first start, which also has no watermark, is not modelled.              *)
(*                                                                         *)
(* Each rule the model showed that the change needs is a TRUE/FALSE        *)
(* constant, TRUE in the change as specified, and Margin is a number. Each *)
(* file in negative/ turns off one rule, or sets Margin to 0, and TLC run  *)
(* on it finds the violation that the file's comment names.                *)
(*                                                                         *)
(* HoldOnlyAnswerable switches on the rule that only a mention fitting     *)
(* *A mention the role would handle* waits, from *A mention waits until it *)
(* is answered*. Without it, the source keeps every writer's mention in a  *)
(* role whose `allow` lacks `comment` waiting for good,                    *)
(* read again every cycle (negative/NoHoldOnlyAnswerable.cfg, where TLC    *)
(* finds WaitingDrains violated).                                          *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
    MaxTime,        \* the last tick
    Margin,         \* the source reads from this many ticks below its watermark
    CanComment,     \* the role's `allow` has `comment`
    MaxCrashes, MaxFails, MaxSpends,
    SkipOnlyAnswered, \* the source skips by id only a mention already answered, not every one it handed on
    SkipIfReplied,  \* "answered" is read from the replies, not from the run row
    HoldOnlyAnswerable, \* the waiting set holds only a mention the role would answer
    MaxGone,        \* the most mentions whose item stops taking replies
    ReleaseUnanswerable, \* a run row marking a mention unanswerable ends its wait
    ReleaseDeleted, \* the source marks unanswerable a waiting mention that has been deleted
    MaxLosses,      \* the most times the state branch is lost
    MaxCloses,      \* the most items closed
    Window,         \* a source with no watermark lists mentions this many ticks old or newer
    InMemoryCheck,  \* the source skips, and triage starts no run for, a mention one of the process's runs is answering or has answered since the read
    OneWrite,       \* the source writes its watermark and its waiting set in one commit at a
                    \* cycle's end; a loss during a cycle then leaves the state a loss just
                    \* after it does, so the model takes losses only between cycles
        PathRulesOff    \* the rules of *Each cycle takes a mention down one path* turned off:
                    \* a path's name turns that path off, and "publicPathsFirst" turns
                    \* off the rule that the dropped and kept-off paths come before
                    \* release, so release is tried first; {} in the change as
                    \* specified; only PathSpec reads it

\* Four mentions. m1 and m2 are on one item, by two writers, and m2 is listed
\* two ticks late. m3 is on another item, posted in the same tick as m2. s1
\* is a stranger's. The writers "a" and "b" each have a `requester_share`.
Mentions == {"m1", "m2", "m3", "s1"}
Item == [m \in Mentions |-> IF m \in {"m1", "m2"} THEN "i1" ELSE "i2"]
Writer == [m \in Mentions |-> m # "s1"]
Author == [m \in Mentions |-> CASE m = "m2" -> "b" [] m = "s1" -> "s" [] OTHER -> "a"]
Post == [m \in Mentions |-> CASE m = "m1" -> 0 [] m = "s1" -> 1 [] OTHER -> 3]
Lag == [m \in Mentions |-> IF m = "m2" THEN 2 ELSE 0]

Items == {"i1", "i2"}

ASSUME /\ Margin \in Nat /\ Window \in Nat
       /\ \A m \in Mentions : Post[m] + Lag[m] < MaxTime

Authors == {Author[m] : m \in {k \in Mentions : Writer[k]}}

VARIABLES
    now,        \* the current tick
    wm,         \* the source's watermark
    fresh,      \* the source has no watermark, since the state branch was lost
    phase,      \* "idle", or "triage" during a cycle
    readAt,     \* the tick the current cycle read at
    queue,      \* candidates handed on this cycle and not yet taken (in memory)
    taken,      \* candidates triage took this cycle (in memory)
    handedOn,   \* every mention the source has handed on since the state branch was last
                \* lost, from which Waiting is drawn, and the skip set of NoSkipOnlyAnswered
    held,       \* mentions triage held back for a spent bound (in memory)
    run,        \* run[m]: "none", "started" or "replied", the run answering m now
    endReplied, \* endReplied[m]: a run row says m's run replied
    replies,    \* replies[m]: replies that answer m
    failed,     \* mentions whose run ended without a reply
    doneSince,  \* mentions whose run in this process ended since the cycle's read
    spent,      \* a bound that holds every mention back is spent
    reqSpent,   \* authors whose `requester_share` is spent
    crashes, fails, spends,
    gone,       \* mentions whose item no longer takes a reply
    deleted,    \* the mentions in gone that no read lists any more
    unans,      \* mentions a row marks unanswerable
    closed,     \* closed items
    losses, closes,
    excused     \* mentions a rebuild did not list, a loss the spec accepts

\* The variables only Read, LoseState, Vanish, GiveUp and Close may change;
\* every other action leaves them unchanged.
gvars == <<gone, deleted, unans, closed, losses, closes, excused>>
vars == <<now, wm, fresh, phase, readAt, queue, taken, handedOn, held, run,
          endReplied, replies, failed, doneSince, spent, reqSpent, crashes, fails, spends,
          gone, deleted, unans, closed, losses, closes, excused>>

Init ==
    /\ now = 0 /\ wm = 0 /\ fresh = FALSE /\ phase = "idle" /\ readAt = 0
    /\ queue = {} /\ taken = {} /\ handedOn = {} /\ held = {}
    /\ run = [m \in Mentions |-> "none"]
    /\ endReplied = [m \in Mentions |-> FALSE]
    /\ replies = [m \in Mentions |-> 0]
    /\ failed = {}
    /\ doneSince = {} /\ spent = FALSE /\ reqSpent = {}
    /\ crashes = 0 /\ fails = 0 /\ spends = 0
    /\ gone = {} /\ deleted = {} /\ unans = {}
    /\ closed = {} /\ losses = 0 /\ closes = 0 /\ excused = {}

\* Triage takes a cycle's candidates one at a time in a fixed order. Each is
\* handled on its own, so the order changes no result, and pinning it to one
\* choice keeps TLC from checking every order.
First(S) == CHOOSE x \in S : TRUE

Visible(m) == now >= Post[m] + Lag[m]
Answered(m) == replies[m] >= 1
\* Of the definition in *A mention the role would handle*, Spec keeps two
\* conditions: Writer, that the author has write access, and CanComment,
\* that the role's `allow` has `comment` and its `conversation_share` is not
\* 0. A bot author and a seat-file pull request leave a mention unhandled
\* as a non-writer's does, so Writer = FALSE stands for them; every mention
\* in Spec names the Igor and is no stop or go-ahead; and a failed access
\* read, like a failed read of the item's comments, is checked by PathSpec,
\* below, not by Spec.
WouldAnswer(m) == Writer[m] /\ CanComment
\* Task 3.3: a run the process holds in memory is answering the mention.
\* With InMemoryCheck, the source skips such a mention, keeping it waiting.
Going(m) == run[m] # "none"
RunActive(m) == InMemoryCheck /\ Going(m)
AnsweredForSkip(m) == IF SkipIfReplied THEN Answered(m) ELSE endReplied[m]
\* Only a mention the role would answer waits; with HoldOnlyAnswerable FALSE,
\* every writer's mention does, and still never a stranger's.
Holdable(m) == IF HoldOnlyAnswerable THEN WouldAnswer(m) ELSE Writer[m]
\* Task 1.1 and 1.2c.
Skip(m) == IF SkipOnlyAnswered
           THEN AnsweredForSkip(m) \/ m \in unans \/ RunActive(m) \/ m \in queue
           ELSE m \in handedOn \/ RunActive(m) \/ m \in queue

(* ------------------------------- time ---------------------------------- *)

Tick ==
    /\ now < MaxTime
    /\ now' = now + 1
    /\ UNCHANGED <<doneSince, fresh, wm, phase, readAt, queue, taken, handedOn, held, run,
                   endReplied, replies, failed, spent, reqSpent, crashes, fails, spends>>

(* ------------------------------ a cycle -------------------------------- *)

\* The source checks write access before it hands a mention on. A mention
\* a run of the process is answering is skipped, and still waits, so a crash
\* that ends the run leaves it to a later cycle. It reads
\* by id each mention in its waiting set; with ReleaseDeleted, where one has
\* been deleted and no run is answering it, it marks it unanswerable. With no
\* watermark, in place of the listing from the watermark, it lists the open
\* items' mentions no older than Window that no reply answers, and a writer's
\* mention that this misses is excused.
Waiting == {m \in handedOn : Holdable(m) /\ ~Answered(m) /\ m \notin unans}

Read ==
    /\ phase = "idle"
    /\ LET listed == IF fresh
                     THEN {m \in Mentions \ deleted : Visible(m) /\ Item[m] \notin closed
                              /\ Post[m] + Window >= now /\ ~Answered(m)}
                     ELSE {m \in Mentions \ deleted : Visible(m) /\ Post[m] + Margin >= wm}
           byId == Waiting \ deleted
           new == {m \in listed \cup byId : Writer[m] /\ ~Skip(m)}
           lost == {m \in Waiting \cap deleted : ~Going(m)}
           answering == {m \in listed \cup byId : Writer[m] /\ RunActive(m)}
           missed == {m \in Mentions : Writer[m] /\ Visible(m) /\ ~Answered(m)} \ listed
       IN /\ queue' = new
          /\ handedOn' = handedOn \cup new \cup answering
          /\ unans' = IF ReleaseDeleted THEN unans \cup lost ELSE unans
          /\ excused' = IF fresh THEN excused \cup missed ELSE excused
    /\ readAt' = now /\ phase' = "triage" /\ taken' = {} /\ doneSince' = {}
    /\ UNCHANGED <<now, wm, fresh, held, run, endReplied, replies, failed,
                   spent, reqSpent, crashes, fails, spends, gone, deleted, closed,
                   losses, closes>>

\* Task 3.3's in-memory check (InMemoryCheck): triage starts no run for a
\* mention one of the process's runs is answering, or answered since the
\* cycle's read. The read's skip cannot catch the second case, since the read
\* listed the mention before the reply was posted.
Take(m) ==
    /\ phase = "triage" /\ m \in queue /\ m = First(queue)
    /\ queue' = queue \ {m} /\ taken' = taken \cup {m}
    /\ IF ~CanComment \/ (InMemoryCheck /\ (run[m] # "none" \/ m \in doneSince))
         THEN UNCHANGED <<held, run>>
       ELSE IF spent \/ Author[m] \in reqSpent
         THEN /\ held' = held \cup {m} /\ UNCHANGED run
       ELSE /\ run' = [run EXCEPT ![m] = "started"]
            /\ held' = held \ {m}
    /\ UNCHANGED <<doneSince, now, wm, fresh, phase, readAt, handedOn, endReplied, replies, failed,
                    spent, reqSpent, crashes, fails, spends>>

EndCycle ==
    /\ phase = "triage"
    /\ queue = {}
    /\ wm' = readAt /\ fresh' = FALSE
    /\ phase' = "idle" /\ queue' = {} /\ taken' = {}
    /\ UNCHANGED <<doneSince, now, readAt, handedOn, held, run, endReplied, replies,
                   failed, spent, reqSpent, crashes, fails, spends>>

(* ------------------------------ a run ---------------------------------- *)

Reply(m) ==
    /\ run[m] = "started" /\ m \notin gone
    /\ run' = [run EXCEPT ![m] = "replied"]
    /\ replies' = [replies EXCEPT ![m] = @ + 1]
    /\ failed' = failed \ {m}
    /\ UNCHANGED <<doneSince, fresh, now, wm, phase, readAt, queue, taken, handedOn, held,
                   endReplied, spent, reqSpent, crashes, fails, spends>>

End(m) ==
    /\ doneSince' = doneSince \cup {m}
    /\ run[m] = "replied"
    /\ run' = [run EXCEPT ![m] = "none"]
    /\ endReplied' = [endReplied EXCEPT ![m] = TRUE]
    /\ UNCHANGED <<fresh, now, wm, phase, readAt, queue, taken, handedOn, held, replies,
                   failed, spent, reqSpent, crashes, fails, spends>>

\* *A failed answer-only run says so* says that a run that
\* failed because its seat's budget ran out leaves the mention to a later
\* cycle.
BudgetFail(m) ==
    /\ doneSince' = doneSince \cup {m}
    /\ run[m] = "started" /\ fails < MaxFails
    /\ run' = [run EXCEPT ![m] = "none"]
    /\ failed' = failed \cup {m}
    /\ fails' = fails + 1
    /\ UNCHANGED <<fresh, now, wm, phase, readAt, queue, taken, handedOn, held, endReplied,
                   replies, spent, reqSpent, crashes, spends>>

Crash ==
    /\ doneSince' = {}
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1
    /\ run' = [m \in Mentions |-> "none"]
    /\ phase' = "idle" /\ queue' = {} /\ taken' = {} /\ held' = {}
    /\ UNCHANGED <<fresh, now, wm, readAt, handedOn, endReplied, replies, failed,
                   spent, reqSpent, fails, spends>>

(* ------------------- an item that stops taking replies ------------------ *)

Vanish(m) ==
    /\ Cardinality(gone) < MaxGone /\ ~Answered(m)
    /\ gone' = gone \cup {m}
    /\ deleted' \in {deleted, deleted \cup {m}}
    /\ UNCHANGED <<doneSince, fresh, closed, losses, closes, excused, now, wm, phase, readAt, queue, taken, handedOn, held, run,
                   endReplied, replies, failed, spent, reqSpent, crashes, fails, spends, unans>>

\* The run's reply fails for good. With ReleaseUnanswerable its run row
\* marks the mention unanswerable; without, the run ends as BudgetFail's
\* does, adding the mention to failed, though no MaxFails caps it,
\* and the source hands the mention on again.
GiveUp(m) ==
    /\ doneSince' = doneSince \cup {m}
    /\ run[m] = "started" /\ m \in gone
    /\ run' = [run EXCEPT ![m] = "none"]
    /\ IF ReleaseUnanswerable
         THEN /\ unans' = unans \cup {m} /\ UNCHANGED failed
         ELSE /\ failed' = failed \cup {m} /\ UNCHANGED unans
    /\ UNCHANGED <<fresh, closed, losses, closes, excused, now, wm, phase, readAt, queue, taken, handedOn, held, endReplied,
                   replies, spent, reqSpent, crashes, fails, spends, gone, deleted>>

(* ------------------------ the state branch ----------------------------- *)

\* The state branch is lost, with the watermark, the waiting set and every
\* run row. What the process holds in memory, and the replies on GitHub,
\* stay. With OneWrite, a cycle writes its watermark and the whole waiting
\* set it holds in memory together, at its end. A loss during the cycle
\* then leaves the same state as a loss just after it: that write puts back
\* everything but the run rows, and both losses take those. So the model
\* takes only losses between cycles, after which the next read is the
\* rebuild. Without
\* OneWrite, a loss can fall during a cycle, after it read the waiting set
\* and before it ends; EndCycle then writes a watermark, so the rebuild
\* never runs, while the waiting set stays empty.
LoseState ==
    /\ OneWrite => phase = "idle"
    /\ losses < MaxLosses
    /\ losses' = losses + 1
    /\ fresh' = TRUE /\ wm' = 0 /\ handedOn' = {}
    /\ endReplied' = [m \in Mentions |-> FALSE]
    /\ failed' = {} /\ unans' = {}
    /\ UNCHANGED <<doneSince, now, phase, readAt, queue, taken, held, run, replies, spent,
                   reqSpent, crashes, fails, spends, gone, deleted, closed, closes, excused>>

Close(i) ==
    /\ closes < MaxCloses /\ i \notin closed
    /\ closed' = closed \cup {i} /\ closes' = closes + 1
    /\ UNCHANGED <<doneSince, now, wm, fresh, phase, readAt, queue, taken, handedOn, held, run,
                   endReplied, replies, failed, spent, reqSpent, crashes, fails, spends,
                   gone, deleted, unans, losses, excused>>

(* --------------------------- the budget -------------------------------- *)

Spend ==
    /\ spends < MaxSpends /\ ~spent
    /\ spent' = TRUE /\ spends' = spends + 1
    /\ UNCHANGED <<doneSince, fresh, now, wm, phase, readAt, queue, taken, handedOn, held, run,
                   endReplied, replies, failed, reqSpent, crashes, fails>>

SpendRequester(a) ==
    /\ spends < MaxSpends /\ a \notin reqSpent
    /\ reqSpent' = reqSpent \cup {a} /\ spends' = spends + 1
    /\ UNCHANGED <<doneSince, fresh, now, wm, phase, readAt, queue, taken, handedOn, held, run,
                   endReplied, replies, failed, spent, crashes, fails>>

Restore ==
    /\ spent \/ reqSpent # {}
    /\ spent' = FALSE /\ reqSpent' = {}
    /\ UNCHANGED <<doneSince, fresh, now, wm, phase, readAt, queue, taken, handedOn, held, run,
                   endReplied, replies, failed, crashes, fails, spends>>

Serving ==
    \/ Tick \/ EndCycle \/ Crash \/ Spend \/ Restore
    \/ \E m \in Mentions : Take(m) \/ Reply(m) \/ End(m) \/ BudgetFail(m)
    \/ \E a \in Authors : SpendRequester(a)

Next ==
    \/ Serving /\ UNCHANGED gvars
    \/ Read \/ LoseState
    \/ \E m \in Mentions : Vanish(m) \/ GiveUp(m)
    \/ \E i \in Items : Close(i)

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

\* *An answered mention is not answered again*, which TLC checks given task
\* 3.3's run row and in-memory check, and 1.2c's skip: no mention gets two replies that answer it, even
\* across a crash between a reply and its run row, or a lost state branch
\* while a run is going.
NoDoubleAnswer == \A m \in Mentions : replies[m] <= 1

\* Every mention from someone with write access is eventually answered,
\* where the role may comment, or marked unanswerable once its item stops
\* taking replies, unless it was deleted before any read handed it on, or a
\* rebuild after a lost state branch missed it, a loss *A mentions source
\* with no watermark finds what still waits* accepts. TLC checks this
\* property with all of these rules in place:
\* - *A run a mention starts ends with a reply*, with its rule on a mention
\*   that can no longer take a reply;
\* - *A waiting mention no run can answer is released*;
\* - *A mention waits until it is answered* and *A waiting mention is read
\*   by its id*;
\* - *A held mention is held for the highest-ranked of its causes*: the model
\*   stands every cause in for one, the role having no seat it can spend,
\*   and a held mention waits until it has one;
\* - *Conversation is bounded by budget, not by a count of exchanges*: "wait
\*   for room";
\* - *One requester's answers are bounded by spend*: "SHALL be answered
\*   later". A run that fails replies that it could not answer, unless its
\* seat's budget is spent or its seat file is removed; the model treats a
\* removed file as a spent budget. It represents the reply as an ordinary
\* Reply, so "answered" covers it. A probe run that meets its own condition's fault
\* posts no reply and leaves its mention held; the model has no conditions,
\* so that mention is answered later as one held for a spent seat is.
EveryWriterAnswered ==
    \A m \in {k \in Mentions : Writer[k] /\ CanComment} :
        <>(Answered(m) \/ m \in unans \/ m \in (deleted \ handedOn) \/ m \in excused)

\* *A mention waits until it is answered*: only a mention
\* the role would answer waits, and each is answered or marked unanswerable
\* (EveryWriterAnswered) and then waits no longer, so no mention stays in the
\* waiting set, read again every cycle, for good.
WaitingDrains ==
    \A m \in Mentions : <>[](m \notin Waiting)

(* ------------------------- a cycle's paths ------------------------------ *)
(***************************************************************************)
(* PathSpec checks what one cycle does with one mention, over every case   *)
(* a cycle can meet once it has read the record of deferrals. Where that   *)
(* read fails, the cycle takes up no mention.                              *)
(*                                                                         *)
(* The rest of this module checks a mention's life over                    *)
(* time for a few fixed mentions; this part checks, in its one initial     *)
(* state, every combination of what a cycle can read about a mention:      *)
(* whether it is a plain mention or a `work-claiming` stop or go-ahead      *)
(* naming the Igor; its author; the role's `allow`; the visibility of the  *)
(* lore store, whose repository holds the state branch, and its read;      *)
(* the visibility of the mention's repository and its read; whether the   *)
(* mention already waits; how its read by id went; whether the read of its *)
(* item's comments failed; which kind of read, if any,                     *)
(* has failed for 24 hours; whether a run of the process is answering it   *)
(* or a reply has answered it; the highest-ranked cause holding it; and    *)
(* whether it is taken as a `stuck-conditions` condition's probe item, the *)
(* item a stopped scope takes to test whether its fault is cured.          *)
(*                                                                         *)
(* PathOf is *Each cycle takes a mention down one path*: the first path    *)
(* that applies, in the requirement's order. Each invariant below states   *)
(* one other requirement on its own terms, without that order, and TLC     *)
(* checks that the path PathOf picks satisfies it in every case. So no     *)
(* case falls between the path list and a requirement that forbids or     *)
(* demands an outcome. Each file negative/NoPath*.cfg turns one path off   *)
(* and names the invariant TLC then finds violated.                        *)
(***************************************************************************)

\* `kind` "stop" is a `work-claiming` stop, which names the Igor but is no
\* mention the role answers; "goahead" is a go-ahead lifting a stop in
\* force; a go-ahead where no stop is in force is kind "mention".
Visibility == {"private", "internal", "public"}
Cases ==
    {c \in [kind : {"mention", "stop", "goahead"}, bot : BOOLEAN, comment : BOOLEAN,
            access : {"write", "none", "failed"},
            storeVis : Visibility, storeRead : {"ok", "failed"},
            repoVis : Visibility, visRead : {"ok", "failed"},
            waiting : BOOLEAN, byId : {"ok", "failed", "dropsIgor"},
            comments : {"ok", "failed"},
            failed24 : {"none", "mention", "access", "visibility", "comments"},
            running : BOOLEAN, answered : BOOLEAN,
            cause : {"none", "stop", "rule", "seat", "share", "slots"},
            lower : BOOLEAN, probe : BOOLEAN] :
                \* a mention not yet waiting has had no read by id and no 24-hour
        \* failure, which byId = "ok" and failed24 = "none" stand for;
        \* `lower` says a cause ranked below the top cause also holds the
        \* mention, not counting a lack of seat the top cause itself makes; and only a mention held by a
        \* rule that stops its run, "rule" (a condition, say), is taken as a
        \* probe item
        /\ ~c.waiting => c.byId = "ok" /\ c.failed24 = "none"
        /\ c.probe => c.cause = "rule"
        /\ c.cause = "none" => ~c.lower
        \* a read failed for 24 hours fails this cycle too
        /\ c.failed24 = "mention" => c.byId = "failed"
        /\ c.failed24 = "access" => c.access = "failed"
        /\ c.failed24 = "visibility" => c.visRead = "failed"
        /\ c.failed24 = "comments" => c.comments = "failed"
        \* only a visibility read that succeeded shows a repository's
        \* visibility, so where the read failed the model sets repoVis
        \* "public", a placeholder that shows no mismatch
        /\ c.visRead = "failed" => c.repoVis = "public"}

\* `visibility-guard`'s *The lore store is no more visible than a worked
\* repository*: a mismatch is a repository that ranks below the store.
Rank(v) == CASE v = "private" -> 0 [] v = "internal" -> 1 [] v = "public" -> 2
Mismatch(c) == Rank(c.repoVis) < Rank(c.storeVis)
\* A repository of unknown visibility could be a mismatch under any store
\* but a private one.
MayMismatch(c) == c.storeVis # "private"

\* *A mention the role would handle*.
\* An author whose write access read failed counts; one a read shows has no
\* write access counts only while the mention already waits, as does a
\* waiting mention a read by id shows would not be handled were it new:
\* it no longer names the Igor, has become a stop or go-ahead, or
\* its pull request has become a seat-file pull request. `byId` =
\* "dropsIgor" stands for each of these, and Cases allows it only for a
\* waiting one. The
\* requirement keeps a waiting mention one the role would handle until it
\* leaves the waiting set, so that the release path can reach it. `comment`
\* stands for a role whose `allow` has `comment` and whose
\* `conversation_share` is not 0. A new mention on a seat-file pull request is
\* left out: like a bot's, it is never handled, so `bot` stands for it too.
Handled(c) ==
    /\ c.kind = "mention" /\ ~c.bot /\ c.comment
    /\ (c.access # "none" \/ c.waiting)

On(path) == path \notin PathRulesOff

\* The release path's condition, from *A waiting mention no run can answer
\* is released*. Visibility reads failed for 24 hours make a mention
\* releasable only under a private store. Under a public or internal store
\* the dropped path takes such a mention.
Releasable(c) ==
    /\ c.waiting /\ ~c.running /\ ~c.answered
    /\ (c.access = "none" \/ c.byId = "dropsIgor"
        \/ c.failed24 \in {"mention", "access", "comments"}
        \/ (c.failed24 = "visibility" /\ ~MayMismatch(c)))

\* *Each cycle takes a mention down one path*, in its order, with the
\* conditions *Where the later paths of a mention apply* gives.
\* With "publicPathsFirst" in PathRulesOff, the release path is tried before the
\* dropped and kept-off paths rather than after them, to show that the order
\* matters.
PathOf(c) ==
    IF On("storeFailed") /\ c.storeRead = "failed" THEN "nothing"
    ELSE IF On("ignored") /\ ~Handled(c) THEN "ignored"
    ELSE IF "publicPathsFirst" \in PathRulesOff /\ Releasable(c) THEN "released"
    ELSE IF On("dropped")
            /\ ((c.visRead = "ok" /\ Mismatch(c))
                \/ (MayMismatch(c) /\ c.waiting /\ c.failed24 = "visibility"))
         THEN "dropped"
    \* A mention of unknown visibility under a store that is not private: a
    \* new one is kept off the state branch, and a waiting one stays waiting,
    \* unhanded, until 24 hours of failed reads drop it, so that release, which writes to the execution log on the
    \* state branch, never reaches it. Both take the spec's kept-off path;
    \* PathOf calls the waiting one's outcome "unhanded", since that path
    \* leaves it waiting and unhanded, and each invariant that tests
    \* "unhanded" holds of both.
    ELSE IF On("keptOff") /\ MayMismatch(c) /\ c.visRead = "failed"
         THEN IF c.waiting THEN "unhanded" ELSE "keptOff"
    ELSE IF On("released") /\ Releasable(c) THEN "released"
    ELSE IF On("skipped") /\ (c.running \/ c.answered) THEN "skipped"
    ELSE IF On("unhanded")
            /\ (c.access = "failed" \/ c.byId = "failed" \/ c.visRead = "failed"
                \/ c.comments = "failed")
         THEN "unhanded"
    ELSE IF On("held") /\ c.cause # "none" /\ (~c.probe \/ c.lower) THEN "held"
    ELSE "handedOn"

Outcomes == {"nothing", "ignored", "dropped", "keptOff", "released", "skipped",
             "unhanded", "held", "handedOn"}

\* *A held mention is told why it waits, once for each cause*: the only
\* posts a cycle makes for a mention it does not hand on. A stop on the item
\* and full slots get no reply, and only an author a read shows has write
\* access gets one.
Posts(c) == PathOf(c) = "held" /\ c.access = "write" /\ c.cause \in {"rule", "seat", "share"}
\* After the cycle, the mention is in the waiting set.
WaitsAfter(c) ==
    /\ PathOf(c) \in {"skipped", "unhanded", "held", "handedOn"}
    /\ ~c.answered
\* The cycle writes an execution-log record of the mention.
Logged(c) == PathOf(c) = "released"

\* InState makes each invariant below a state predicate, which TLC checks
\* as an invariant, rather than a constant one, which it checks only as an
\* assumption.
InState == phase \in {"idle", "triage"}

\* Every case takes one path.
OneOutcome == InState /\ \A c \in Cases : PathOf(c) \in Outcomes

\* *A cycle that cannot read its lore store's visibility leaves every mention untouched*, its
\* first sentence: a failed read of the lore store's own visibility hands on,
\* posts and writes nothing.
StoreFailWritesNothing ==
    InState /\ \A c \in Cases : c.storeRead = "failed" => PathOf(c) = "nothing"

\* *Authority to instruct is write access on the artifact* and *A stop is
\* read as a stop, never as a request*: no answer, hold or post for a
\* stranger, a bot, a stop or a go-ahead, nor where the role may not
\* comment.
OnlyHandledGoOn ==
    InState /\ \A c \in Cases :
        (c.kind # "mention" \/ c.bot \/ ~c.comment \/ (c.access = "none" /\ ~c.waiting))
            => PathOf(c) \notin {"handedOn", "held", "skipped", "unhanded"} /\ ~Posts(c)

\* *A mention from a repository a public store must not record is not held*.
\* It lists the mismatched pairs rather than using Rank, so that a wrong
\* ranking is found too.
PrivateUnderPublicStoreDropped ==
    InState /\ \A c \in Cases :
        (Handled(c) /\ c.storeRead = "ok"
            /\ <<c.repoVis, c.storeVis>> \in {<<"private", "public">>, <<"internal", "public">>,
                                             <<"private", "internal">>})
            => PathOf(c) = "dropped" /\ ~Logged(c) /\ ~Posts(c)

\* *A public store's mention of unknown visibility is kept off the state
\* branch*: a new one never waits; a waiting one stays waiting until 24
\* hours of failed reads, then is dropped; neither gets an execution-log
\* record or a post. Each conjunct below is an implication of its own.
UnknownUnderPublicStoreOffBranch ==
    InState /\ \A c \in Cases :
        (Handled(c) /\ c.storeVis \in {"public", "internal"} /\ c.visRead = "failed"
            /\ c.storeRead = "ok")
            => /\ (~c.waiting => (PathOf(c) = "keptOff" /\ ~WaitsAfter(c)))
               /\ ((c.waiting /\ ~c.answered /\ c.failed24 # "visibility") => WaitsAfter(c))
               /\ ((c.waiting /\ c.failed24 = "visibility") => PathOf(c) = "dropped")
               /\ ~Logged(c) /\ ~Posts(c)

\* *A waiting mention no run can answer is released* and *A waiting mention
\* is read by its id*.
WaitingReleased ==
    InState /\ \A c \in Cases :
        (Handled(c) /\ c.waiting /\ ~c.running /\ ~c.answered /\ c.storeRead = "ok"
            /\ ~Mismatch(c) /\ ~(MayMismatch(c) /\ c.visRead = "failed")
            /\ (c.access = "none" \/ c.byId = "dropsIgor"
                \/ c.failed24 \in {"mention", "access", "visibility", "comments"}))
            => PathOf(c) = "released" /\ Logged(c) /\ ~Posts(c)

\* *A process checks its own live runs before starting one for a mention*
\* and *An answered mention is not answered again*.
NoSecondAnswer ==
    InState /\ \A c \in Cases : (c.running \/ c.answered) => PathOf(c) # "handedOn" /\ ~Posts(c)

\* *A cycle that cannot read its lore store's visibility leaves every mention untouched*, and
\* the failed permission read of *A mention waits until it is answered*, the
\* failed read by id of *A waiting mention is read by its id* and the failed
\* read of comments of *A mention's item is read for its comments and any
\* stop*: no hand-on and no post on a failed read, whatever cause would hold
\* the mention.
FailedReadHandsNothingOn ==
    InState /\ \A c \in Cases :
        (c.access = "failed" \/ c.byId = "failed" \/ c.visRead = "failed"
            \/ c.comments = "failed")
            => PathOf(c) # "handedOn" /\ ~Posts(c)

\* *A held mention is held for the highest-ranked of its causes*: a mention
\* a cause holds is not handed on; a condition's probe item is exempt only
\* from that condition and the lack of seat it makes, so any other lower
\* cause still holds it. PathOf's held line tests the same thing, so this
\* fails where a path before that line hands such a mention on, or where the
\* line is gone, as NoPathHeld.cfg shows.
HeldNotHandedOn ==
    InState /\ \A c \in Cases :
        (c.cause # "none" /\ (~c.probe \/ c.lower)) => PathOf(c) # "handedOn"

\* *A mention waits until it is answered*: where the store read succeeds, an
\* unanswered mention the role would handle keeps waiting unless it is
\* released, dropped or kept off the state branch; a mention the role
\* would handle never takes the ignored path. UnknownUnderPublicStoreOffBranch
\* checks that a mention kept off the state branch never starts waiting.
HandledKeepsWaiting ==
    InState /\ \A c \in Cases :
        (Handled(c) /\ ~c.answered /\ c.storeRead = "ok"
            /\ PathOf(c) \notin {"released", "dropped", "keptOff"})
            => WaitsAfter(c)

PathSpec == Init /\ [][FALSE]_vars
=============================================================================
