-------------------------- MODULE ClosedPullRequests --------------------------
(***************************************************************************)
(* How an Igor finds that its own pull requests were closed without        *)
(* merging, asks on each one's item what the close meant, and starts work  *)
(* again only after an answer that counts, as the OpenSpec change          *)
(* `defer-a-closed-pull-request` specifies it.                             *)
(*                                                                         *)
(* One repository holds two items, i1 and i2. OwnerOf gives the role that  *)
(* works an item. RoleOf gives the role whose cycles a process runs. Every *)
(* item has one pull request of its role's Igor, which can be closed       *)
(* without merging, reopened, and closed again. A run on an answered item  *)
(* opens a new pull request, which the model treats as the item's pull     *)
(* request opening again. Every pull request here only mentions its item,  *)
(* as `Answers #n` does, so closing one leaves the item's `updatedAt` as   *)
(* it was.                                                                 *)
(*                                                                         *)
(* An `updatedAt` is a number that each change to an item raises, so no    *)
(* two changes share one. The state branch holds three things for each     *)
(* role: the watermark of its search for waiting items, which are the      *)
(* items whose pull request is closed; the ids of the items it carries;    *)
(* and the items its triage turned down on an answer. An item is carried   *)
(* when its triage call failed, so that later cycles offer it to triage    *)
(* again.                                                                  *)
(*                                                                         *)
(* A cycle has these steps, and a crash can fall between any two:          *)
(*  - Begin reads the state branch and searches for the role's waiting     *)
(*    items. The search may fail, which ends the cycle.                    *)
(*  - Consider reads one of those items, which may fail. It finds a        *)
(*    question due, or sends an answered item to triage: triage starts     *)
(*    work, declines, or fails.                                            *)
(*  - Post posts the question. It may fail, with the question posted or    *)
(*    not. The case that posts nothing also stands for a question that     *)
(*    waits: no model account has usage left, a person told the Igor to    *)
(*    stop, or somebody else's pull request for the item is open.          *)
(*  - Save writes the watermark, the carried items and the items whose     *)
(*    answer triage turned down, in one write.                             *)
(*                                                                         *)
(* What people do can fall between any two of those steps: answer a close, *)
(* answer again after triage turned an answer down, touch an item in a way *)
(* that answers nothing, reopen a pull request, and close or reopen an     *)
(* item. The state branch can also be lost.                                *)
(*                                                                         *)
(* NoWorkUnanswered and AskedOnce hold at every moment. The other          *)
(* properties say what holds in the end, once the failures, crashes,       *)
(* losses and what people do stop, since a constant bounds each.           *)
(*                                                                         *)
(* Each rule the properties depend on is a constant that is TRUE in the    *)
(* change as specified. Each file in negative/ must make TLC find the      *)
(* violation its comment names: TwoProcesses.cfg by running a second       *)
(* process of one role, and each of the others by turning off one rule.    *)
(*                                                                         *)
(* Left out:                                                               *)
(*  - Who may answer. Answer stands for a writer's reply or edit, a        *)
(*    hand-over, or the claim of a run that `igor run --claim` started,    *)
(*    and Touch for everything that answers nothing.                       *)
(*  - A person stopping a run of `igor run --claim`, which takes back the  *)
(*    answer that run's claim gave.                                        *)
(*  - A run's claim, its branch and its worker. Reading an answered item   *)
(*    and starting work on it is one step. So the model doesn't cover a    *)
(*    close made between that read and the claim comment.                  *)
(*  - A change that GitHub shows late, which can hide an answer (#252),    *)
(*    and an item that a search leaves out.                                *)
(*  - The bound on carried items.                                          *)
(*  - A crash inside Save. The program keeps the turned-down items in one  *)
(*    file, and the watermark and the carried items in another. Either     *)
(*    half alone does no harm. With only the turned-down items written,    *)
(*    the next cycle reads the same updates again and skips those items.   *)
(*    With only the watermark and the carried items written, a later       *)
(*    update sends a turned-down item to triage once more, which costs one *)
(*    model call.                                                          *)
(*  - The first run's look-back window. The model has a cycle after a loss *)
(*    of the state branch find no answer given before the loss.            *)
(*  - A `--plan` preview and a run with `--since`, which save nothing.     *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
    Procs, RoleOf, OwnerOf,
    MaxCloses,      \* the most closes, over both pull requests
    MaxFails,       \* the most searches, reads, posts and triage calls that fail
    MaxCrashes, MaxLosses,
    MaxTouches,     \* the most updates that answer nothing, plus new answers after a turned-down one
    MaxItemCloses,  \* the most times an item is closed
    AsksBelowMark,  \* a close is asked about whatever the watermark says
    ReadsItemFirst, \* a cycle acts on what a read of the item shows, not on the search's result
    HoldOnFailedRead, \* an item whose read failed holds the watermark
    FailedReadWorksNothing, \* no work starts on an item whose read failed
    FailedReadAsksNothing,  \* no question is posted on an item whose read failed
    CarryFailedTriage, \* an answered item whose triage call failed is carried
    SkipDeclined,   \* an answer that triage turned down does not go to triage again
    ReadFromItem,   \* whether a close was asked about is read from the item, not from a record
    MarkPerRole     \* each role has its own watermark

Items == {"i1", "i2"}
Roles == {"r1", "r2"}
\* Values for RoleOf and OwnerOf: every process or item of one role, or one of each.
OneRole == [x \in {"p1", "p2", "i1", "i2"} |-> "r1"]
RolePerItem == [i \in Items |-> IF i = "i1" THEN "r1" ELSE "r2"]
RolePerProcess == [p \in {"p1", "p2"} |-> IF p = "p1" THEN "r1" ELSE "r2"]

VARIABLES
    pr,         \* pr[i]: "open" or "closed", the pull request of item i
    asked,      \* asked[i]: questions posted since that close
    ans,        \* ans[i]: "no", "yes" once something answered since the latest close, "triaged" once triage turned the answer down
    item,       \* item[i]: "open" or "closed"
    upd,        \* upd[i]: the item's `updatedAt`
    clock,      \* the latest `updatedAt` given to any item
    wm,         \* wm[r]: role r's watermark
    carried,    \* carried[r]: the items role r carries
    declined,   \* declined[r]: the items role r's triage turned down on an answer
    askedRec,   \* without ReadFromItem, the items whose question a record holds
    pc, mem,    \* the step each process is at, and what its cycle holds in memory
    lostAns,    \* answers given before the state branch was lost
    badWork,    \* TRUE once work has started on an item with an unanswered close
    closes, fails, crashes, losses, touches, itemCloses

world == <<pr, asked, ans, item, upd, clock, lostAns>>
state == <<wm, carried, declined, askedRec>>
counters == <<closes, fails, crashes, losses, touches, itemCloses>>
vars == <<world, state, pc, mem, badWork, counters>>

\* What a cycle holds in memory:
\*  - todo: the items it has still to consider
\*  - seen: each item's answer as the search returned it
\*  - fresh: the items updated since the watermark
\*  - was: the items the state branch listed as carried when the cycle began
\*  - turned: the items the state branch listed as turned down when the cycle began
\*  - top: the newest `updatedAt` the search returned
\*  - held: the items the saved watermark must stay below
\*  - start: the items this cycle starts to carry
\*  - done: the items triage decided about
\*  - down: those of them that triage turned down in this cycle
\*  - cur: the item whose question it is posting
NoMem == [todo |-> {}, seen |-> [i \in Items |-> "none"], fresh |-> {}, was |-> {},
          turned |-> {}, down |-> {}, top |-> 0, held |-> {}, start |-> {}, done |-> {}, cur |-> ""]

Init ==
    /\ pr = [i \in Items |-> "open"] /\ asked = [i \in Items |-> 0]
    /\ ans = [i \in Items |-> "no"] /\ item = [i \in Items |-> "open"]
    /\ upd = [i \in Items |-> 0] /\ clock = 0
    /\ wm = [r \in Roles |-> 0] /\ carried = [r \in Roles |-> {}] /\ askedRec = {}
    /\ declined = [r \in Roles |-> {}]
    /\ pc = [p \in Procs |-> "idle"] /\ mem = [p \in Procs |-> NoMem]
    /\ lostAns = {} /\ badWork = FALSE
    /\ closes = 0 /\ fails = 0 /\ crashes = 0 /\ losses = 0 /\ touches = 0
    /\ itemCloses = 0

Max(S) == CHOOSE x \in S : \A y \in S : x >= y
Min(S) == CHOOSE x \in S : \A y \in S : x <= y
First(S) == CHOOSE x \in S : TRUE
MarkOf(r) == IF MarkPerRole THEN r ELSE "r1"
Unanswered(i) == pr[i] = "closed" /\ ans[i] = "no"
Updated(i) == clock' = clock + 1 /\ upd' = [upd EXCEPT ![i] = clock + 1]

(* --------------------------- people and losses ------------------------- *)

Close(i) ==
    /\ pr[i] = "open" /\ closes < MaxCloses /\ closes' = closes + 1
    /\ pr' = [pr EXCEPT ![i] = "closed"]
    /\ askedRec' = askedRec \ {i}
    /\ UNCHANGED <<asked, ans, item, upd, clock, lostAns, wm, carried, declined, pc, mem,
                   badWork, fails, crashes, losses, touches, itemCloses>>

\* While a pull request is open, the variables about its close hold their
\* first values, which keeps the states few.
Opened(i) ==
    /\ pr' = [pr EXCEPT ![i] = "open"] /\ asked' = [asked EXCEPT ![i] = 0]
    /\ ans' = [ans EXCEPT ![i] = "no"] /\ lostAns' = lostAns \ {i}

Reopen(i) ==
    /\ pr[i] = "closed" /\ Opened(i)
    /\ UNCHANGED <<item, upd, clock, state, pc, mem, badWork, counters>>

Answer(i) ==
    /\ Unanswered(i) /\ item[i] = "open"
    /\ ans' = [ans EXCEPT ![i] = "yes"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, item, lostAns, state, pc, mem, badWork, counters>>

\* A writer answers again after triage turned the item down.
AnswerAgain(i) ==
    /\ pr[i] = "closed" /\ ans[i] = "triaged" /\ item[i] = "open"
    /\ touches < MaxTouches /\ touches' = touches + 1
    /\ ans' = [ans EXCEPT ![i] = "yes"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, item, lostAns, state, pc, mem, badWork, closes, fails, crashes,
                   losses, itemCloses>>

\* An update that answers nothing. It raises `updatedAt` past the watermark, so
\* an answered item may go to triage again, unless SkipDeclined holds it back.
Touch(i) ==
    /\ item[i] = "open" /\ touches < MaxTouches /\ touches' = touches + 1
    /\ Updated(i) /\ lostAns' = lostAns \ {i}
    /\ UNCHANGED <<pr, asked, ans, item, state, pc, mem, badWork, closes, fails, crashes,
                   losses, itemCloses>>

CloseItem(i) ==
    /\ item[i] = "open" /\ itemCloses < MaxItemCloses /\ itemCloses' = itemCloses + 1
    /\ item' = [item EXCEPT ![i] = "closed"] /\ Updated(i)
    /\ UNCHANGED <<pr, asked, ans, lostAns, state, pc, mem, badWork, closes, fails, crashes,
                   losses, touches>>

ReopenItem(i) ==
    /\ item[i] = "closed" /\ item' = [item EXCEPT ![i] = "open"] /\ Updated(i)
    /\ lostAns' = lostAns \ {i}
    /\ UNCHANGED <<pr, asked, ans, state, pc, mem, badWork, counters>>

\* The next cycle runs as a first run. Setting the watermark to the clock has
\* that run find no answer given before the loss.
LoseState ==
    /\ losses < MaxLosses /\ losses' = losses + 1
    /\ wm' = [r \in Roles |-> clock] /\ carried' = [r \in Roles |-> {}] /\ askedRec' = {}
    /\ declined' = [r \in Roles |-> {}]
    /\ lostAns' = lostAns \cup {i \in Items : ans[i] = "yes"}
    /\ UNCHANGED <<pr, asked, ans, item, upd, clock, pc, mem, badWork, closes, fails,
                   crashes, touches, itemCloses>>

(* ------------------------------ a cycle -------------------------------- *)

\* The search returns the open items of the role whose pull request is closed.
Begin(p) ==
    LET r == RoleOf[p]
        got == {i \in Items : OwnerOf[i] = r /\ item[i] = "open" /\ pr[i] = "closed"}
        fresh == {i \in got : upd[i] > wm[MarkOf(r)]}
    IN /\ pc[p] = "idle"
       /\ \/ /\ mem' = [mem EXCEPT ![p] =
                   [NoMem EXCEPT !.todo = got, !.seen = [i \in Items |-> ans[i]],
                                 !.fresh = fresh, !.was = carried[r] \cap got,
                                 !.turned = declined[r],
                                 !.top = Max({wm[MarkOf(r)]} \cup {upd[i] : i \in got})]]
             /\ pc' = [pc EXCEPT ![p] = "consider"] /\ UNCHANGED fails
          \/ /\ fails < MaxFails /\ fails' = fails + 1 /\ UNCHANGED <<pc, mem>>
       /\ UNCHANGED <<world, state, badWork, closes, crashes, losses, touches, itemCloses>>

Consider(p) ==
    /\ pc[p] = "consider" /\ mem[p].todo # {}
    /\ LET i == First(mem[p].todo)
           rest == [mem[p] EXCEPT !.todo = @ \ {i}]
           offered == i \in mem[p].fresh \cup mem[p].was
           shows == IF ReadsItemFirst THEN ans[i] ELSE mem[p].seen[i]
           wasAsked == IF ReadFromItem THEN asked[i] > 0 ELSE i \in askedRec
           Keep == UNCHANGED <<pr, asked, ans, lostAns, badWork>>
           Skip == mem' = [mem EXCEPT ![p] = rest] /\ Keep /\ UNCHANGED pc
           Ask == /\ mem' = [mem EXCEPT ![p] = [rest EXCEPT !.cur = i]]
                  /\ pc' = [pc EXCEPT ![p] = "post"] /\ Keep
           \* The item was on the turned-down list when this cycle began, and
           \* nothing has answered since.
           wasDown == ans[i] = "triaged" /\ i \in mem[p].turned
           Decided == [rest EXCEPT !.done = @ \cup {i}]
           \* Work opens a new pull request.
           Work == /\ mem' = [mem EXCEPT ![p] = Decided] /\ UNCHANGED pc
                   /\ badWork' = (badWork \/ ans[i] = "no" \/ wasDown) /\ Opened(i)
           Decline == /\ mem' = [mem EXCEPT ![p] = [Decided EXCEPT !.down = @ \cup {i}]]
                      /\ ans' = [ans EXCEPT ![i] = "triaged"]
                      /\ UNCHANGED <<pc, pr, asked, lostAns, badWork>>
       IN \/ /\ UNCHANGED fails
             /\ IF (ReadsItemFirst /\ pr[i] = "open") \/ item[i] = "closed" THEN Skip
                ELSE IF shows # "no" THEN
                     IF offered /\ ~(SkipDeclined /\ wasDown) THEN Work \/ Decline ELSE Skip
                ELSE IF wasAsked \/ (~AsksBelowMark /\ ~offered) THEN Skip ELSE Ask
          \* The read of the item fails.
          \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ \/ /\ mem' = [mem EXCEPT ![p] =
                           [rest EXCEPT !.held = IF HoldOnFailedRead /\ offered
                                                 THEN @ \cup {i} ELSE @]]
                   /\ Keep /\ UNCHANGED pc
                \/ ~FailedReadAsksNothing /\ pr[i] = "closed" /\ Ask
                \/ ~FailedReadWorksNothing /\ pr[i] = "closed" /\ Work
          \* The triage call about an answered item fails.
          \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ pr[i] = "closed" /\ item[i] = "open" /\ ans[i] # "no" /\ offered
             /\ ~(SkipDeclined /\ wasDown)
             /\ mem' = [mem EXCEPT ![p] =
                    [rest EXCEPT !.start = IF CarryFailedTriage THEN @ \cup {i} ELSE @]]
             /\ Keep /\ UNCHANGED pc
    /\ UNCHANGED <<item, upd, clock, state, closes, crashes, losses, touches, itemCloses>>

\* The question. It is posted, or posted with GitHub's answer lost, or not
\* posted. A failed post needs no record: the next cycle finds the close again.
Post(p) ==
    /\ pc[p] = "post"
    /\ LET i == mem[p].cur
           posted == asked' = [asked EXCEPT ![i] = @ + 1] /\ Updated(i)
       IN \/ /\ posted /\ UNCHANGED fails
             /\ askedRec' = IF ReadFromItem THEN askedRec ELSE askedRec \cup {i}
          \/ /\ fails < MaxFails /\ fails' = fails + 1 /\ UNCHANGED askedRec
             /\ (posted \/ UNCHANGED <<asked, upd, clock>>)
    /\ pc' = [pc EXCEPT ![p] = "consider"] /\ mem' = [mem EXCEPT ![p].cur = ""]
    /\ UNCHANGED <<pr, ans, item, lostAns, wm, carried, declined, badWork, closes, crashes, losses,
                   touches, itemCloses>>

\* A carried item never holds the watermark. The save adds and removes its own
\* items in the list of carried items that the state branch holds at the time of
\* the save, so it keeps what another process stored there since this cycle began.
Save(p) ==
    /\ pc[p] = "consider" /\ mem[p].todo = {}
    /\ LET r == RoleOf[p]
           m == mem[p]
           below == {upd[i] - 1 : i \in m.held \ m.was}
       IN /\ wm' = [wm EXCEPT ![MarkOf(r)] = Min({m.top} \cup below)]
          /\ carried' = [carried EXCEPT ![r] = (@ \ m.done) \cup m.start]
          /\ declined' = [declined EXCEPT ![r] = @ \cup m.down]
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ mem' = [mem EXCEPT ![p] = NoMem]
    /\ UNCHANGED <<world, askedRec, badWork, counters>>

\* A crash, or a write that fails, ends the cycle with nothing saved.
Crash(p) ==
    /\ pc[p] # "idle" /\ crashes < MaxCrashes /\ crashes' = crashes + 1
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ mem' = [mem EXCEPT ![p] = NoMem]
    /\ UNCHANGED <<world, state, badWork, closes, fails, losses, touches, itemCloses>>

Cycle(p) == Begin(p) \/ Consider(p) \/ Post(p) \/ Save(p)

Next ==
    \/ LoseState
    \/ \E i \in Items : Close(i) \/ Reopen(i) \/ Answer(i) \/ AnswerAgain(i) \/ Touch(i)
                        \/ CloseItem(i) \/ ReopenItem(i)
    \/ \E p \in Procs : Cycle(p) \/ Crash(p)

\* Only cycles are sure to keep running. People may do nothing, and no crash or
\* loss need happen.
Spec == Init /\ [][Next]_vars /\ \A p \in Procs : WF_vars(Cycle(p))

(* ----------------------------- properties ------------------------------ *)

TypeOK ==
    /\ \A i \in Items : /\ pr[i] \in {"open", "closed"} /\ item[i] \in {"open", "closed"}
                        /\ ans[i] \in {"no", "yes", "triaged"} /\ upd[i] \in 0..clock
    /\ \A r \in Roles : wm[r] \in 0..clock /\ carried[r] \subseteq Items
                        /\ declined[r] \subseteq Items
    /\ \A p \in Procs : pc[p] \in {"idle", "consider", "post"}

\* *A pull request closed without merging defers its item, and asks why*:
\* "the Igor SHALL NOT work the item until something answers the deferral
\* after the close". Also *An answer that could not be read starts nothing*
\* and *A search result alone starts nothing*. Work on an answer that the
\* cycle read as turned down also violates this property, because of *Only a
\* new answer reopens a declined item*, a requirement of the change
\* `item-comments`.
NoWorkUnanswered == ~badWork

\* *A pull request closed without merging defers its item, and asks why*:
\* "it SHALL ask on the item what the close meant, once per close", through
\* a crash after the question is posted, a post whose answer was lost, and a
\* lost state branch (*The item itself shows whether a close was answered*).
\* Two processes of one role may each ask, as *The question about a closed
\* pull request needs no claim* accepts, so this is checked only where each role
\* has one process.
AskedOnce == \A i \in Items : asked[i] <= 1

\* Every close is in the end asked about, answered, reopened or left on a
\* closed item, also after the state branch is lost: *A closed pull request
\* brings its item back to triage*.
EveryCloseHandled ==
    \A i \in Items : <>[]~(Unanswered(i) /\ asked[i] = 0 /\ item[i] = "open")

\* While its pull request stays closed and its item open, every answer reaches
\* triage, except one in `lostAns`: *A waiting item is watched as a source's
\* items are* and *An answer that could not be read is looked for again*.
\* `lostAns` holds the answers given before the state branch was lost,
\* which `work-discovery`'s *A first run does not face the whole backlog* may
\* leave out.
EveryAnswerTriaged ==
    \A i \in Items : <>[]~(pr[i] = "closed" /\ item[i] = "open" /\ ans[i] = "yes"
                           /\ i \notin lostAns)
================================================================================
