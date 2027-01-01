-------------------------- MODULE ClosedPullRequests --------------------------
(***************************************************************************)
(* How an Igor finds that its own pull requests were closed without        *)
(* merging, asks on each one's item what the close meant, and starts work  *)
(* again only after an answer that counts, as the OpenSpec change          *)
(* `defer-a-closed-pull-request` specifies it.                             *)
(*                                                                         *)
(* One role works a repository of two items, i1 and i2. Every item has one *)
(* pull request of the role's Igor, which can be closed without merging,   *)
(* reopened, and closed again. A run on an answered item opens a new pull  *)
(* request, which the model treats as the item's pull request opening      *)
(* again. The waiting items are the open items with a closed pull request. *)
(*                                                                         *)
(* The state branch holds the items that the role's triage turned down on  *)
(* an answer.                                                              *)
(*                                                                         *)
(* A cycle has these steps, and a crash can fall between any two:          *)
(*  - Begin reads the state branch and searches for the role's waiting     *)
(*    items. The search may fail, which ends the cycle.                    *)
(*  - Consider reads one of those items, which may fail. It finds a        *)
(*    question due, or sends an answered item to triage: triage starts     *)
(*    work, declines, or fails.                                            *)
(*  - Post posts the question. It may fail, with the question posted or    *)
(*    not. The case that posts nothing also stands for a question that     *)
(*    waits: no model account has usage left, an open condition stops the  *)
(*    role, a person told the Igor to stop, a second pull request for the  *)
(*    item, which the model leaves out, is open, or a run of the Igor's is *)
(*    at work on the item.                                                 *)
(*  - Save writes the items whose answer triage turned down.               *)
(*                                                                         *)
(* What people do can fall between any two of those steps: answer a close, *)
(* answer again after triage turned an answer down, reopen a pull request, *)
(* and close or reopen an item. The state branch can also be lost.         *)
(*                                                                         *)
(* NoWorkUnanswered and AskedOnce hold at every moment. The other          *)
(* properties say what holds in the end, once the failures, crashes,       *)
(* losses and what people do stop, since a constant bounds each.           *)
(*                                                                         *)
(* Each rule the properties depend on is a constant that is TRUE in the    *)
(* change as specified. Each file in negative/ must make TLC find the      *)
(* violation its comment names: TwoProcesses.cfg by running a second       *)
(* process of the role, and each of the others by turning off one rule.    *)
(*                                                                         *)
(* Left out:                                                               *)
(*  - Who may answer. Answer stands for a writer's reply or edit, or a     *)
(*    hand-over. A comment or an edit that answers nothing changes nothing *)
(*    here, so it has no step of its own.                                  *)
(*  - A run that `igor run --claim` starts, which works an item whatever   *)
(*    its close, and leaves the close as it was where it opens no pull     *)
(*    request.                                                             *)
(*  - A run's claim, its branch and its worker. Reading an answered item   *)
(*    and starting work on it is one step. So the model doesn't cover a    *)
(*    close made between that read and the claim comment.                  *)
(*  - A change that GitHub shows late, which can hide an answer (#252),    *)
(*    and an item that a search leaves out.                                *)
(*  - A second role. Each role has waiting items and verdicts of its own,   *)
(*    and no role reads another's.                                         *)
(*  - A `--plan` preview, which posts and saves nothing.                   *)
(*  - A merged pull request, which ends every deferral from before it.    *)
(*    A random walk (test/closed-pull-request-walk.test.ts) checks merges. *)
(*  - A bot's hand-over, which answers nothing. Tests check it, in         *)
(*    test/closed-pull-request.test.ts.                                    *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
    Procs,
    MaxCloses,      \* the most closes, over both pull requests
    MaxFails,       \* the most searches, reads, posts and triage calls that fail
    MaxCrashes, MaxLosses,
    MaxAgain,       \* the most new answers after a turned-down one
    MaxItemCloses,  \* the most times an item is closed
    LooksEveryCycle, \* a cycle looks at each waiting item, not only at those updated since the last look
    ReadsItemFirst, \* a cycle acts on what a read of the item shows, not on the search's result
    FailedReadWorksNothing, \* no work starts on an item whose read failed
    FailedReadAsksNothing,  \* no question is posted on an item whose read failed
    SkipDeclined,   \* an answer that triage turned down does not go to triage again
    ReadFromItem    \* whether a close was asked about is read from the item, not from a record

Items == {"i1", "i2"}

VARIABLES
    pr,         \* pr[i]: "open" or "closed", the pull request of item i
    asked,      \* asked[i]: questions posted since that close
    ans,        \* ans[i]: "no", "yes" once something answered since the latest close, "triaged" once triage turned the answer down
    item,       \* item[i]: "open" or "closed"
    declined,   \* the items triage turned down on an answer
    askedRec,   \* without ReadFromItem, the items whose question a record holds
    looked,     \* without LooksEveryCycle, the items not updated since a cycle looked at them
    pc, mem,    \* the step each process is at, and what its cycle holds in memory
    badWork,    \* TRUE once work has started on an item with an unanswered close
    closes, fails, crashes, losses, again, itemCloses

world == <<pr, asked, ans, item>>
state == <<declined, askedRec>>
counters == <<closes, fails, crashes, losses, again, itemCloses>>
vars == <<world, state, looked, pc, mem, badWork, counters>>

\* What a cycle holds in memory:
\*  - todo: the items it has still to consider
\*  - seen: each item's answer as the search returned it
\*  - turned: the items the state branch listed as turned down when the cycle began
\*  - down: the items that triage turned down in this cycle
\*  - cur: the item whose question it is posting
NoMem == [todo |-> {}, seen |-> [i \in Items |-> "none"], turned |-> {}, down |-> {}, cur |-> ""]

Init ==
    /\ pr = [i \in Items |-> "open"] /\ asked = [i \in Items |-> 0]
    /\ ans = [i \in Items |-> "no"] /\ item = [i \in Items |-> "open"]
    /\ declined = {} /\ askedRec = {} /\ looked = {}
    /\ pc = [p \in Procs |-> "idle"] /\ mem = [p \in Procs |-> NoMem]
    /\ badWork = FALSE
    /\ closes = 0 /\ fails = 0 /\ crashes = 0 /\ losses = 0 /\ again = 0 /\ itemCloses = 0

First(S) == CHOOSE x \in S : TRUE
Unanswered(i) == pr[i] = "closed" /\ ans[i] = "no"
Updated(i) == looked' = looked \ {i}

(* --------------------------- people and losses ------------------------- *)

\* Every pull request here only mentions its item, as `Answers #n` does, so
\* closing one does not update the item. The code counts a question only where it
\* was posted after the newest close. So a new close starts with none, even where
\* one was posted while the pull request was open. ans[i] is already "no": opening
\* the pull request set it, and nobody answers while it is open.
Close(i) ==
    /\ pr[i] = "open" /\ closes < MaxCloses /\ closes' = closes + 1
    /\ pr' = [pr EXCEPT ![i] = "closed"] /\ asked' = [asked EXCEPT ![i] = 0]
    /\ askedRec' = askedRec \ {i}
    /\ UNCHANGED <<ans, item, declined, looked, pc, mem, badWork, fails, crashes, losses,
                   again, itemCloses>>

\* When a pull request opens, asked[i] and ans[i] go back to their first values,
\* which keeps the states few.
Opened(i) ==
    /\ pr' = [pr EXCEPT ![i] = "open"] /\ asked' = [asked EXCEPT ![i] = 0]
    /\ ans' = [ans EXCEPT ![i] = "no"]

Reopen(i) ==
    /\ pr[i] = "closed" /\ Opened(i)
    /\ UNCHANGED <<item, state, looked, pc, mem, badWork, counters>>

Answer(i) ==
    /\ Unanswered(i) /\ item[i] = "open"
    /\ ans' = [ans EXCEPT ![i] = "yes"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, item, state, pc, mem, badWork, counters>>

\* A writer answers again after triage turned the item down.
AnswerAgain(i) ==
    /\ pr[i] = "closed" /\ ans[i] = "triaged" /\ item[i] = "open"
    /\ again < MaxAgain /\ again' = again + 1
    /\ ans' = [ans EXCEPT ![i] = "yes"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, item, state, pc, mem, badWork, closes, fails, crashes, losses,
                   itemCloses>>

CloseItem(i) ==
    /\ item[i] = "open" /\ itemCloses < MaxItemCloses /\ itemCloses' = itemCloses + 1
    /\ item' = [item EXCEPT ![i] = "closed"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, ans, state, pc, mem, badWork, closes, fails, crashes, losses, again>>

ReopenItem(i) ==
    /\ item[i] = "closed" /\ item' = [item EXCEPT ![i] = "open"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, ans, state, pc, mem, badWork, counters>>

LoseState ==
    /\ losses < MaxLosses /\ losses' = losses + 1
    /\ askedRec' = {} /\ declined' = {}
    /\ UNCHANGED <<world, looked, pc, mem, badWork, closes, fails, crashes, again, itemCloses>>

(* ------------------------------ a cycle -------------------------------- *)

\* The search returns the open items whose pull request is closed. Without
\* LooksEveryCycle, the cycle drops those not updated since it last looked.
Begin(p) ==
    LET got == {i \in Items : item[i] = "open" /\ pr[i] = "closed" /\ i \notin looked}
    IN /\ pc[p] = "idle"
       /\ \/ /\ mem' = [mem EXCEPT ![p] =
                   [NoMem EXCEPT !.todo = got, !.seen = [i \in Items |-> ans[i]],
                                 !.turned = declined]]
             /\ pc' = [pc EXCEPT ![p] = "consider"] /\ UNCHANGED fails
          \/ /\ fails < MaxFails /\ fails' = fails + 1 /\ UNCHANGED <<pc, mem>>
       /\ UNCHANGED <<world, state, looked, badWork, closes, crashes, losses, again, itemCloses>>

Consider(p) ==
    /\ pc[p] = "consider" /\ mem[p].todo # {}
    /\ LET i == First(mem[p].todo)
           rest == [mem[p] EXCEPT !.todo = @ \ {i}]
           shows == IF ReadsItemFirst THEN ans[i] ELSE mem[p].seen[i]
           wasAsked == IF ReadFromItem THEN asked[i] > 0 ELSE i \in askedRec
           Keep == UNCHANGED <<pr, asked, ans, badWork>>
           Skip == mem' = [mem EXCEPT ![p] = rest] /\ Keep /\ UNCHANGED pc
           Ask == /\ mem' = [mem EXCEPT ![p] = [rest EXCEPT !.cur = i]]
                  /\ pc' = [pc EXCEPT ![p] = "post"] /\ Keep
           \* The item was on the turned-down list when this cycle began, and
           \* nothing has answered since.
           wasDown == ans[i] = "triaged" /\ i \in mem[p].turned
           \* Work opens a new pull request.
           Work == /\ mem' = [mem EXCEPT ![p] = rest] /\ UNCHANGED pc
                   /\ badWork' = (badWork \/ ans[i] = "no" \/ wasDown) /\ Opened(i)
           Decline == /\ mem' = [mem EXCEPT ![p] = [rest EXCEPT !.down = @ \cup {i}]]
                      /\ ans' = [ans EXCEPT ![i] = "triaged"]
                      /\ UNCHANGED <<pc, pr, asked, badWork>>
       IN /\ looked' = IF LooksEveryCycle THEN looked ELSE looked \cup {i}
          /\ \/ /\ UNCHANGED fails
                /\ IF (ReadsItemFirst /\ pr[i] = "open") \/ item[i] = "closed" THEN Skip
                   ELSE IF shows # "no" THEN
                        IF SkipDeclined /\ wasDown THEN Skip ELSE Work \/ Decline
                   ELSE IF wasAsked THEN Skip ELSE Ask
             \* The read of the item fails.
             \/ /\ fails < MaxFails /\ fails' = fails + 1
                /\ \/ Skip
                   \/ ~FailedReadAsksNothing /\ pr[i] = "closed" /\ Ask
                   \/ ~FailedReadWorksNothing /\ pr[i] = "closed" /\ Work
             \* The triage call about an answered item fails.
             \/ /\ fails < MaxFails /\ fails' = fails + 1
                /\ pr[i] = "closed" /\ item[i] = "open" /\ ans[i] # "no"
                /\ ~(SkipDeclined /\ wasDown) /\ Skip
    /\ UNCHANGED <<item, state, closes, crashes, losses, again, itemCloses>>

\* The question. It is posted, or posted with GitHub's answer lost, or not
\* posted. A failed post needs no record: the next cycle finds the close again.
Post(p) ==
    /\ pc[p] = "post"
    /\ LET i == mem[p].cur
           posted == asked' = [asked EXCEPT ![i] = @ + 1] /\ Updated(i)
       IN \/ /\ posted /\ UNCHANGED fails
             /\ askedRec' = IF ReadFromItem THEN askedRec ELSE askedRec \cup {i}
          \/ /\ fails < MaxFails /\ fails' = fails + 1 /\ UNCHANGED askedRec
             /\ (posted \/ UNCHANGED <<asked, looked>>)
    /\ pc' = [pc EXCEPT ![p] = "consider"] /\ mem' = [mem EXCEPT ![p].cur = ""]
    /\ UNCHANGED <<pr, ans, item, declined, badWork, closes, crashes, losses, again, itemCloses>>

\* The save adds its own items to what the state branch holds at the time, so
\* it keeps what another process stored there since this cycle began.
Save(p) ==
    /\ pc[p] = "consider" /\ mem[p].todo = {}
    /\ declined' = declined \cup mem[p].down
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ mem' = [mem EXCEPT ![p] = NoMem]
    /\ UNCHANGED <<world, askedRec, looked, badWork, counters>>

\* A crash, or a write that fails, ends the cycle with nothing saved.
Crash(p) ==
    /\ pc[p] # "idle" /\ crashes < MaxCrashes /\ crashes' = crashes + 1
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ mem' = [mem EXCEPT ![p] = NoMem]
    /\ UNCHANGED <<world, state, looked, badWork, closes, fails, losses, again, itemCloses>>

Cycle(p) == Begin(p) \/ Consider(p) \/ Post(p) \/ Save(p)

Next ==
    \/ LoseState
    \/ \E i \in Items : Close(i) \/ Reopen(i) \/ Answer(i) \/ AnswerAgain(i)
                        \/ CloseItem(i) \/ ReopenItem(i)
    \/ \E p \in Procs : Cycle(p) \/ Crash(p)

\* Only cycles are sure to keep running. People may do nothing, and no crash or
\* loss need happen.
Spec == Init /\ [][Next]_vars /\ \A p \in Procs : WF_vars(Cycle(p))

(* ----------------------------- properties ------------------------------ *)

TypeOK ==
    /\ \A i \in Items : /\ pr[i] \in {"open", "closed"} /\ item[i] \in {"open", "closed"}
                        /\ ans[i] \in {"no", "yes", "triaged"}
    /\ declined \subseteq Items
    /\ \A p \in Procs : pc[p] \in {"idle", "consider", "post"}

\* *A pull request closed without merging defers its item, and asks why*:
\* "The Igor SHALL NOT work a waiting item [...] until somebody answers after
\* the newest close of the Igor's pull request for the item".
\* Also *An answer that could not be read starts nothing* and *A search
\* result alone starts nothing*. Work on an answer that the
\* cycle read as turned down also violates this property, because of *Only a
\* new answer reopens a declined item*, a requirement of the change
\* `item-comments`.
NoWorkUnanswered == ~badWork

\* *A pull request closed without merging defers its item, and asks why*:
\* the "once" in "the Igor SHALL ask on the item, once, what that close meant"
\* holds through a crash after the question is posted, a post for which
\* GitHub's response was lost, and a lost state branch (*The item itself shows whether a close was answered*).
\* Two processes of one role may each ask, as *The question about a closed
\* pull request needs no claim* accepts, so this is checked only with one
\* process.
AskedOnce == \A i \in Items : asked[i] <= 1

\* Every close is in the end asked about, answered, reopened or left on a
\* closed item, also after the state branch is lost: *Every cycle looks at
\* each waiting item*.
EveryCloseHandled ==
    \A i \in Items : <>[]~(Unanswered(i) /\ asked[i] = 0 /\ item[i] = "open")

\* While its pull request stays closed and its item open, every answer reaches
\* triage, also after the state branch is lost: *Every cycle looks at each
\* waiting item*.
EveryAnswerTriaged ==
    \A i \in Items : <>[]~(pr[i] = "closed" /\ item[i] = "open" /\ ans[i] = "yes")
================================================================================
