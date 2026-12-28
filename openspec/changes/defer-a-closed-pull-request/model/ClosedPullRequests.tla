-------------------------- MODULE ClosedPullRequests --------------------------
(***************************************************************************)
(* How one Igor role finds its own pull requests closed without merging,   *)
(* asks on the item of each what the close meant, and starts work again    *)
(* only once something answers, as the OpenSpec change                     *)
(* `defer-a-closed-pull-request` specifies it.                             *)
(*                                                                         *)
(* One process runs the role's cycles, as the change `one-process-per-     *)
(* role` (#242) has it for `igor serve`; this change builds on that one. A *)
(* person can still run `igor run` beside it, which the configurations     *)
(* with two processes cover.                                               *)
(*                                                                         *)
(* One repository holds two items, i1 and i2, each with one pull request   *)
(* of the Igor's. A pull request can be closed without merging, then       *)
(* opened again and closed a second time. A run on an answered item opens  *)
(* a new pull request, which the model treats as the item's pull request   *)
(* opening again. Closing i2's pull request moves the item's `updatedAt`,  *)
(* as one that says `Closes #n` does; closing i1's leaves it alone, as one *)
(* that says `Answers #n` does. GitHub may show a close some ticks after   *)
(* it was made, stamped with the time it was made.                         *)
(*                                                                         *)
(* A cycle has these steps, and a crash can fall between any two:          *)
(*  - Begin reads the state branch, asks discovery for the items updated   *)
(*    since the watermark, and searches for closes. The search may fail,   *)
(*    having read some closes or none; a cycle that skips the search       *)
(*    because a visibility read failed is the case that read none.         *)
(*  - Consider takes one candidate and reads its item, which may fail. It  *)
(*    drops a close with nothing left to ask, starts work on an answered   *)
(*    item or has triage turn it down, or finds a question due.            *)
(*  - Post posts the question. It may fail, with the question posted or    *)
(*    not. The case that posts nothing also stands for the reasons the     *)
(*    spec has a question wait: no seat, a stop, or somebody else's open   *)
(*    pull request.                                                        *)
(*  - Save writes the search mark, the closes found and not yet handled,   *)
(*    and discovery's watermark, all in one write.                         *)
(*                                                                         *)
(* What people do can fall between any two of those steps: answer a close, *)
(* touch an item in a way that answers nothing, reopen a pull request, and *)
(* close or reopen an item. The state branch can also be lost, with the    *)
(* record of closes and the watermark on it.                               *)
(*                                                                         *)
(* NoWorkUnanswered and AskedOnce hold at every moment. The other          *)
(* properties say what holds in the end, once the failures, crashes,       *)
(* losses and what people do stop, since a constant bounds each.           *)
(*                                                                         *)
(* Each rule the properties depend on is a constant: TRUE in the change as *)
(* specified, "nothing" for SavedApart, or a number for Margin. Each file  *)
(* in negative/ must make TLC find the violation its comment names.        *)
(* TwoProcesses.cfg does it by running a second process,                   *)
(* NoKeepOthersCloses.cfg by a second process with one rule off, and each  *)
(* of the others by turning off one rule or setting Margin to 0.           *)
(*                                                                         *)
(* Left out:                                                               *)
(*  - Who may answer. Answer stands for a writer's reply or edit, a        *)
(*    hand-over, or the claim of a run that `igor run --claim` started,    *)
(*    and Touch for everything that answers nothing. A stop that cancels   *)
(*    an answer is left out too.                                           *)
(*  - Several repositories, which of them are searched, and visibility.    *)
(*  - A run's claim, its branch and its worker. Reading an answered item   *)
(*    and starting work on it is one step, since `work-claiming` has the   *)
(*    claim check the item again.                                          *)
(*  - An item update that GitHub shows late to discovery, which can hide   *)
(*    an answer (#252), and an item that no source's query returns, on     *)
(*    which the spec lets a reply go unseen.                               *)
(*  - Two events GitHub stamps with the same second. The model always      *)
(*    knows whether an answer or a question came after a close.            *)
(*  - A read of the state branch that gets no answer.                      *)
(*  - A source whose query fails, so that its watermark stays as stored.   *)
(*  - A `--plan` preview, and a run with `--since`. Neither changes the    *)
(*    closes, search marks or watermarks that the state branch holds.      *)
(***************************************************************************)
EXTENDS Naturals, Sequences

CONSTANTS
    Procs,          \* the processes serving the role
    MaxTime,        \* the last tick
    Margin,         \* a search starts this many ticks before the search mark
    MaxLag,         \* GitHub shows a close before this many ticks have passed
    Window,         \* the look-back window, in ticks
    MaxCloses,      \* the most closes, over both pull requests
    MaxFails,       \* the most searches, reads and posts that fail
    MaxCrashes, MaxLosses,
    MaxTouches,     \* the most updates that answer nothing
    MaxItemCloses,  \* the most times an item is closed
    MoveOnlyComplete, \* only a complete search moves the search mark
    HoldOnFailedRead, \* an item whose read failed holds the watermark
    FailedReadWorksNothing, \* no work starts on an item whose read failed
    FailedReadAsksNothing,  \* no question is posted on an item whose read failed
    ReadFromItem,   \* whether a close was asked about is read from the item, not from a record
    KeepUntilHandled, \* a close a search found stays in the record until it is handled
    KeepFoundOnItem, \* a close first found on a candidate's item enters the record too
    KeepOthersCloses, \* where the record has changed since a cycle read it, its save drops no close
    SavedApart      \* "nothing": one write saves the search mark, the closes found and the
                    \* watermark; "closes": the closes are saved after the other two;
                    \* "watermark": the watermark is saved before the other two

Items == {"i1", "i2"}
\* The items whose pull request says `Closes #n`, so that closing it moves
\* the item's `updatedAt`.
Closing == {"i2"}
\* One item, for a configuration whose states would otherwise be too many.
OneItem == {"i1"}
None == MaxTime + 1     \* no search mark, or no watermark, is stored

VARIABLES
    now,
    pr,         \* pr[i]: "open" or "closed", the pull request of item i
    closedAt,   \* closedAt[i]: when it was last closed
    shown,      \* shown[i]: GitHub shows that close
    asked,      \* asked[i]: questions posted since that close
    ans,        \* ans[i]: "no", "yes" once something answered since that close, "triaged" once triage took the answer up
    item,       \* item[i]: "open" or "closed"
    upd,        \* upd[i]: the item's `updatedAt`
    mark, found, \* the record of searches: the search mark, and the items of the closes not yet handled
    askedRec,   \* without ReadFromItem, the items whose question a record holds
    wm,         \* discovery's watermark
    pc,         \* pc[p]: the step process p is at
    mem,        \* mem[p]: what process p's cycle holds in memory
    excused,    \* closes older than the window, left out while the search mark or the watermark was missing
    lostAns,    \* answers that discovery with no watermark left out as older than the window
    badWork,    \* TRUE once work has started on an item with an unanswered close
    closes, fails, crashes, losses, touches, itemCloses

env == <<now, pr, closedAt, shown, ans, item>>
counters == <<closes, crashes, losses, touches, itemCloses>>
vars == <<now, pr, closedAt, shown, asked, ans, item, upd, mark, found, askedRec, wm,
          pc, mem, excused, lostAns, badWork, closes, fails, crashes, losses, touches,
          itemCloses>>

\* `read` is the search mark, closes and watermark the cycle read at its start.
NoMem == [todo |-> {}, disc |-> {}, keep |-> {}, mark |-> None, held |-> {}, cur |-> "", at |-> 0,
          read |-> <<None, {}, None>>]

Init ==
    /\ now = 0
    /\ pr = [i \in Items |-> "open"]
    /\ closedAt = [i \in Items |-> 0] /\ shown = [i \in Items |-> FALSE]
    /\ asked = [i \in Items |-> 0] /\ ans = [i \in Items |-> "no"]
    /\ item = [i \in Items |-> "open"] /\ upd = [i \in Items |-> 0]
    /\ mark = None /\ found = {} /\ askedRec = {} /\ wm = None
    /\ pc = [p \in Procs |-> "idle"] /\ mem = [p \in Procs |-> NoMem]
    /\ excused = {} /\ lostAns = {} /\ badWork = FALSE
    /\ closes = 0 /\ fails = 0 /\ crashes = 0 /\ losses = 0 /\ touches = 0
    /\ itemCloses = 0

Max(S) == CHOOSE x \in S : \A y \in S : x >= y
Min(S) == CHOOSE x \in S : \A y \in S : x <= y
Less(a, b) == IF a > b THEN a - b ELSE 0
First(S) == CHOOSE x \in S : TRUE
Unanswered(i) == pr[i] = "closed" /\ ans[i] = "no"

(* ------------------------- people, GitHub, time ------------------------ *)

\* GitHub shows a close before the tick MaxLag ticks after it begins.
Tick ==
    /\ now < MaxTime /\ now' = now + 1
    /\ \A i \in Items : pr[i] = "closed" /\ ~shown[i] => now' < closedAt[i] + MaxLag
    /\ UNCHANGED <<pr, closedAt, shown, asked, ans, item, upd, mark, found, askedRec, wm, pc,
                   mem, excused, lostAns, badWork, closes, fails, crashes, losses, touches,
                   itemCloses>>

\* A close leaves time for GitHub to show it before the last tick.
Close(i) ==
    /\ pr[i] = "open" /\ closes < MaxCloses /\ now + MaxLag <= MaxTime
    /\ closes' = closes + 1
    /\ pr' = [pr EXCEPT ![i] = "closed"]
    /\ closedAt' = [closedAt EXCEPT ![i] = now]
    /\ shown' = [shown EXCEPT ![i] = FALSE]
    /\ asked' = [asked EXCEPT ![i] = 0] /\ ans' = [ans EXCEPT ![i] = "no"]
    /\ upd' = IF i \in Closing THEN [upd EXCEPT ![i] = now] ELSE upd
    /\ excused' = excused \ {i} /\ lostAns' = lostAns \ {i}
    /\ askedRec' = askedRec \ {i}
    /\ UNCHANGED <<now, item, mark, found, wm, pc, mem, badWork, fails, crashes, losses,
                   touches, itemCloses>>

Show(i) ==
    /\ pr[i] = "closed" /\ ~shown[i] /\ shown' = [shown EXCEPT ![i] = TRUE]
    /\ UNCHANGED <<now, pr, closedAt, asked, ans, item, upd, mark, found, askedRec, wm, pc,
                   mem, excused, lostAns, badWork, fails>> /\ UNCHANGED counters

\* While a pull request is open, the variables about its close hold their
\* first values, which keeps the states few.
Opened(i) ==
    /\ pr' = [pr EXCEPT ![i] = "open"] /\ closedAt' = [closedAt EXCEPT ![i] = 0]
    /\ shown' = [shown EXCEPT ![i] = FALSE] /\ asked' = [asked EXCEPT ![i] = 0]
    /\ ans' = [ans EXCEPT ![i] = "no"] /\ excused' = excused \ {i} /\ lostAns' = lostAns \ {i}

Reopen(i) ==
    /\ pr[i] = "closed" /\ Opened(i)
    /\ UNCHANGED <<now, item, upd, mark, found, askedRec, wm, pc, mem, badWork, fails>>
    /\ UNCHANGED counters

Answer(i) ==
    /\ Unanswered(i) /\ item[i] = "open"
    /\ ans' = [ans EXCEPT ![i] = "yes"] /\ upd' = [upd EXCEPT ![i] = now]
    /\ UNCHANGED <<now, pr, closedAt, shown, asked, item, mark, found, askedRec, wm, pc, mem,
                   excused, lostAns, badWork, fails>> /\ UNCHANGED counters

\* An update that answers nothing, which makes the item a candidate again.
Touch(i) ==
    /\ item[i] = "open" /\ touches < MaxTouches /\ touches' = touches + 1
    /\ upd' = [upd EXCEPT ![i] = now]
    /\ excused' = excused \ {i} /\ lostAns' = lostAns \ {i}
    /\ UNCHANGED <<now, pr, closedAt, shown, asked, ans, item, mark, found, askedRec, wm, pc,
                   mem, badWork, closes, fails, crashes, losses, itemCloses>>

CloseItem(i) ==
    /\ item[i] = "open" /\ itemCloses < MaxItemCloses /\ itemCloses' = itemCloses + 1
    /\ item' = [item EXCEPT ![i] = "closed"] /\ upd' = [upd EXCEPT ![i] = now]
    /\ UNCHANGED <<now, pr, closedAt, shown, asked, ans, mark, found, askedRec, wm, pc, mem,
                   excused, lostAns, badWork, closes, fails, crashes, losses, touches>>

ReopenItem(i) ==
    /\ item[i] = "closed"
    /\ item' = [item EXCEPT ![i] = "open"] /\ upd' = [upd EXCEPT ![i] = now]
    /\ excused' = excused \ {i} /\ lostAns' = lostAns \ {i}
    /\ UNCHANGED <<now, pr, closedAt, shown, asked, ans, mark, found, askedRec, wm, pc, mem,
                   badWork, fails>> /\ UNCHANGED counters

LoseState ==
    /\ losses < MaxLosses /\ losses' = losses + 1
    /\ mark' = None /\ found' = {} /\ askedRec' = {} /\ wm' = None
    /\ lostAns' = lostAns \cup {i \in Items : pr[i] = "closed" /\ ans[i] = "yes"
                                              /\ upd[i] < Less(now, Window)}
    /\ UNCHANGED env
    /\ UNCHANGED <<asked, upd, pc, mem, excused, badWork, closes, fails, crashes,
                   touches, itemCloses>>

(* ------------------------------ a cycle -------------------------------- *)

\* The search mark, or where none is stored, the start of the window. A
\* complete search moves it to the newest update it read: that of the newest
\* close it found, or `now`, where it read somebody else's closed pull
\* request that was updated just then.
Begin(p) ==
    /\ pc[p] = "idle"
    /\ LET base == IF mark = None THEN Less(now, Window) ELSE mark
           hits == {i \in Items : shown[i] /\ closedAt[i] >= Less(base, Margin)}
           floor == IF wm = None THEN Less(now, Window) ELSE wm
           disc == {i \in Items : item[i] = "open" /\ upd[i] >= floor}
           newest == {Max({base} \cup {closedAt[i] : i \in hits}), now}
           stored == IF KeepUntilHandled THEN found ELSE {}
           Start(got, newMark) ==
               /\ mem' = [mem EXCEPT ![p] =
                     [todo |-> disc \cup stored \cup got, disc |-> disc,
                      keep |-> stored \cup got, mark |-> newMark, held |-> {}, cur |-> "",
                      at |-> now, read |-> <<mark, found, wm>>]]
               /\ pc' = [pc EXCEPT ![p] = "consider"]
               /\ lostAns' = IF wm = None
                             THEN lostAns \cup {i \in Items \ (disc \cup stored \cup got) :
                                                 pr[i] = "closed" /\ ans[i] = "yes"}
                             ELSE lostAns
               /\ excused' = IF wm = None \/ (mark = None /\ newMark # None)
                             THEN excused \cup {i \in Items \ (disc \cup stored \cup got) :
                                     Unanswered(i) /\ asked[i] = 0
                                     /\ closedAt[i] < Less(now, Window + Margin)}
                             ELSE excused
       IN \/ /\ \E m \in newest : Start(hits, m)
             /\ UNCHANGED fails
          \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ \E got \in SUBSET hits :
                  \E m \in (IF MoveOnlyComplete THEN {mark} ELSE newest) : Start(got, m)
    /\ UNCHANGED env /\ UNCHANGED counters
    /\ UNCHANGED <<asked, upd, mark, found, askedRec, wm, badWork>>

\* The rest of a cycle's steps leave these alone.
still == <<now, item, closes, losses, touches, itemCloses>>
\* A run's new pull request changes these too.
prVars == <<pr, closedAt, shown, ans, excused, lostAns>>

\* A close with nothing left to ask leaves the record: *A close is
\* considered each cycle until it is handled*.
Consider(p) ==
    /\ pc[p] = "consider" /\ mem[p].todo # {}
    /\ LET i == First(mem[p].todo)
           rest == [mem[p] EXCEPT !.todo = @ \ {i}, !.disc = @ \ {i}]
           handled == [rest EXCEPT !.keep = @ \ {i}]
           wasAsked == IF ReadFromItem THEN asked[i] > 0 ELSE i \in askedRec
           Ask == /\ mem' = [mem EXCEPT ![p] = [rest EXCEPT !.cur = i]]
                  /\ pc' = [pc EXCEPT ![p] = "post"] /\ UNCHANGED prVars /\ UNCHANGED <<asked, badWork>>
           \* Work opens a new pull request.
           Work == /\ mem' = [mem EXCEPT ![p] = handled] /\ UNCHANGED pc
                   /\ badWork' = (badWork \/ ans[i] = "no") /\ Opened(i)
           Decline == /\ mem' = [mem EXCEPT ![p] = handled]
                      /\ ans' = [ans EXCEPT ![i] = "triaged"]
                      /\ UNCHANGED <<pc, pr, closedAt, shown, excused, lostAns, asked, badWork>>
           Drop == /\ mem' = [mem EXCEPT ![p] = handled]
                   /\ UNCHANGED prVars /\ UNCHANGED <<pc, asked, badWork>>
       IN \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ \/ /\ mem' = [mem EXCEPT ![p] =
                           [rest EXCEPT !.held = IF HoldOnFailedRead /\ i \in mem[p].disc
                                                 THEN @ \cup {i} ELSE @]]
                   /\ UNCHANGED prVars /\ UNCHANGED <<pc, asked, badWork>>
                \/ ~FailedReadAsksNothing /\ pr[i] = "closed" /\ Ask
                \/ ~FailedReadWorksNothing /\ pr[i] = "closed" /\ Work
          \/ /\ UNCHANGED fails
             /\ CASE pr[i] = "open" \/ item[i] = "closed" -> Drop
                  [] pr[i] = "closed" /\ item[i] = "open" /\ ans[i] # "no" -> Work \/ Decline
                  [] pr[i] = "closed" /\ item[i] = "open" /\ ans[i] = "no" ->
                       IF wasAsked THEN Drop ELSE Ask
    /\ UNCHANGED still /\ UNCHANGED <<upd, mark, found, askedRec, wm, crashes>>

\* The question. It is posted, or posted with GitHub's answer lost, or not
\* posted. In the last two the close stays in the record, and
\* KeepFoundOnItem puts there one that discovery alone brought in.
Post(p) ==
    /\ pc[p] = "post"
    /\ LET i == mem[p].cur
           idle == [mem[p] EXCEPT !.cur = ""]
           unsure == IF KeepFoundOnItem THEN [idle EXCEPT !.keep = @ \cup {i}] ELSE idle
           posted == /\ asked' = [asked EXCEPT ![i] = @ + 1]
                     /\ upd' = [upd EXCEPT ![i] = now]
       IN \/ /\ posted /\ mem' = [mem EXCEPT ![p] = [idle EXCEPT !.keep = @ \ {i}]]
             /\ askedRec' = IF ReadFromItem THEN askedRec ELSE askedRec \cup {i}
             /\ UNCHANGED fails
          \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ mem' = [mem EXCEPT ![p] = unsure]
             /\ (posted \/ UNCHANGED <<asked, upd>>)
             /\ UNCHANGED askedRec
    /\ pc' = [pc EXCEPT ![p] = "consider"]
    /\ UNCHANGED still /\ UNCHANGED prVars
    /\ UNCHANGED <<badWork, mark, found, wm, crashes>>

\* What each of the cycle's writes saves, each write a step.
Writes ==
    CASE SavedApart = "nothing" -> <<{"mark", "found", "wm"}>>
      [] SavedApart = "closes" -> <<{"mark", "wm"}, {"found"}>>
      [] SavedApart = "watermark" -> <<{"wm"}, {"mark", "found"}>>

\* What process memory `m` saves. Where the record is no longer the one the
\* cycle read, another process has saved or the state branch was lost. The save
\* then keeps the stored closes beside its own, and the earlier search mark. It
\* writes its own watermark, since a close that this passes is in the closes or
\* after the search mark. Without KeepOthersCloses it writes only its own closes,
\* and sets the search mark and the watermark each to the later of its own value
\* and the stored one.
Saved(m, ownWm) ==
    LET pick(own, stored, F(_)) ==
            IF stored = None THEN own ELSE IF own = None THEN stored ELSE F({own, stored})
    IN IF ~KeepOthersCloses
       THEN [mark |-> pick(m.mark, mark, Max), found |-> m.keep, wm |-> pick(ownWm, wm, Max)]
       ELSE IF m.read = <<mark, found, wm>>
       THEN [mark |-> m.mark, found |-> m.keep, wm |-> ownWm]
       ELSE [mark |-> pick(m.mark, mark, Min), found |-> found \cup m.keep, wm |-> ownWm]

Save(p) ==
    /\ \/ pc[p] = "consider" /\ mem[p].todo = {}
       \/ pc[p] = "second write"
    /\ LET n == IF pc[p] = "consider" THEN 1 ELSE 2
           last == n = Len(Writes)
           \* An item whose read failed keeps the watermark from passing it.
           new == Saved(mem[p], Min({mem[p].at} \cup {upd[i] : i \in mem[p].held}))
       IN /\ mark' = IF "mark" \in Writes[n] THEN new.mark ELSE mark
          /\ found' = IF "found" \in Writes[n] THEN new.found ELSE found
          /\ wm' = IF "wm" \in Writes[n] THEN new.wm ELSE wm
          /\ pc' = [pc EXCEPT ![p] = IF last THEN "idle" ELSE "second write"]
          /\ mem' = IF last THEN [mem EXCEPT ![p] = NoMem] ELSE mem
    /\ UNCHANGED still /\ UNCHANGED prVars
    /\ UNCHANGED <<asked, upd, askedRec, badWork, fails, crashes>>

\* A crash, or a write that fails, ends the cycle with nothing more saved.
Crash(p) ==
    /\ pc[p] # "idle" /\ crashes < MaxCrashes /\ crashes' = crashes + 1
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ mem' = [mem EXCEPT ![p] = NoMem]
    /\ UNCHANGED still /\ UNCHANGED prVars
    /\ UNCHANGED <<asked, upd, mark, found, askedRec, wm, badWork, fails>>

Cycle(p) == Begin(p) \/ Consider(p) \/ Post(p) \/ Save(p)

Next ==
    \/ Tick \/ LoseState
    \/ \E i \in Items : Close(i) \/ Show(i) \/ Reopen(i) \/ Answer(i) \/ Touch(i)
                        \/ CloseItem(i) \/ ReopenItem(i)
    \/ \E p \in Procs : Cycle(p) \/ Crash(p)

\* Time passes until MaxTime and cycles keep running. Nothing else needs to
\* happen.
Spec ==
    /\ Init /\ [][Next]_vars
    /\ WF_vars(Tick) /\ \A i \in Items : WF_vars(Show(i))
    /\ \A p \in Procs : WF_vars(Cycle(p))

(* ----------------------------- properties ------------------------------ *)

TypeOK ==
    /\ now \in 0..MaxTime /\ mark \in 0..None /\ wm \in 0..None
    /\ found \subseteq Items /\ askedRec \subseteq Items
    /\ excused \subseteq Items /\ lostAns \subseteq Items
    /\ \A i \in Items : /\ pr[i] \in {"open", "closed"} /\ item[i] \in {"open", "closed"}
                        /\ ans[i] \in {"no", "yes", "triaged"} /\ upd[i] \in 0..MaxTime
    /\ \A p \in Procs : pc[p] \in {"idle", "consider", "post", "second write"}

\* *A pull request closed without merging defers its item, and asks why*:
\* "the Igor SHALL NOT work the item until something answers the deferral
\* after the close". Also *An answer that could not be read starts nothing*.
NoWorkUnanswered == ~badWork

\* *A pull request closed without merging defers its item, and asks why*:
\* "it SHALL ask on the item what the close meant, once per close", through
\* a crash after the question is posted, a post whose answer was lost, and
\* a lost record (*The item itself shows whether a close was answered*).
\* Two processes at once may each ask, as *The question about a closed pull
\* request needs no claim* accepts, so this holds for one process only.
AskedOnce == \A i \in Items : asked[i] <= 1

\* A close that still needs a question: its item is open and nothing has
\* answered it. `excused` holds closes older than the look-back window that
\* the spec allows to go unasked until the item next becomes a candidate
\* (*The record of searches for closes*, *Losing the record of closes may
\* leave one unasked*). A close enters it where a search with no search mark
\* leaves the close out, or where discovery with no watermark leaves out the
\* close's item, last updated before the window.
Due(i) == Unanswered(i) /\ asked[i] = 0 /\ item[i] = "open" /\ i \notin excused

\* Every close is in the end asked about, or answered, reopened or left on
\* a closed item. *A closed pull request brings its item back to triage*,
\* *A search for closes starts just before the search mark*, *Only a
\* complete search moves the search mark*, *A close is considered each cycle
\* until it is handled*, *One write saves a cycle's closes and watermark*,
\* and *Losing the record of closes may leave one unasked*. An excused close
\* counts again once its item is a candidate.
EveryCloseHandled == \A i \in Items : <>[]~Due(i)

\* While no cycle runs, and a search mark and a watermark are both stored, the
\* saved state is enough to find each close that still needs a question: the
\* record holds the close, or the next search or discovery reaches it. *A save
\* over a changed record drops no close*, with *One write saves a cycle's closes
\* and watermark*.
DueCloseInReach ==
    (\A p \in Procs : pc[p] = "idle") /\ mark # None /\ wm # None =>
        \A i \in Items : Due(i) => \/ i \in found
                                    \/ closedAt[i] >= Less(mark, Margin)
                                    \/ upd[i] >= wm

\* Every answer to a close reaches triage: *An answer that could not be read
\* is looked for again*. `lostAns` holds the answers older than the window
\* where discovery has no watermark, which `work-discovery`'s *A first run
\* does not face the whole backlog* leaves out.
EveryAnswerTriaged ==
    \A i \in Items : <>[]~(pr[i] = "closed" /\ item[i] = "open" /\ ans[i] = "yes"
                           /\ i \notin lostAns)

\* A handled close leaves the record, so that it no longer brings its item
\* back each cycle: *A close is considered each cycle until it is handled*.
RecordDrains == <>[](found = {})
================================================================================
