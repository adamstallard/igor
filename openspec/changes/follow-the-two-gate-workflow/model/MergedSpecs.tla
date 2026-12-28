----------------------------- MODULE MergedSpecs -----------------------------
(***************************************************************************)
(* How one Igor role finds its own specification merged before phase two,  *)
(* and builds it or asks whether to, as `two-phase-workflow` has it.       *)
(* ClosedPullRequests.tla, in the change `defer-a-closed-pull-request`     *)
(* (#141), models the search, the record and the question for a pull       *)
(* request closed without merging. This model has the same search and      *)
(* record, and covers what differs for a merge: what counts as handled,    *)
(* the build, the run records and the role's `workflow`.                   *)
(*                                                                         *)
(* One item has one phase-one pull request. A person merges it, with an    *)
(* approval or without. The merge leaves the item's `updatedAt` alone, and *)
(* GitHub's list of closed pull requests may show it a tick late, while    *)
(* the item itself shows it at once.                                       *)
(*                                                                         *)
(* A cycle has these steps, and a crash can fall between any two:          *)
(*  - Begin reads the state branch, the role's `workflow` and the run      *)
(*    records, asks discovery for the item if it was updated since the     *)
(*    watermark, and searches for merges. The search can fail, and so can  *)
(*    the read of the run records.                                         *)
(*  - Consider reads the item, which can fail, and then starts the build,  *)
(*    finds a question due, or drops a handled merge. A build that cannot  *)
(*    start stands for a cycle with no seat, a stop, and somebody else's   *)
(*    open pull request.                                                   *)
(*  - Post posts the question. It can fail, with the question posted or    *)
(*    not. The case that posts nothing also stands for no seat, a stop and *)
(*    somebody else's open pull request.                                   *)
(*  - Save writes the search mark, the merge if it is found and not yet    *)
(*    handled, and discovery's watermark, all in one write.                *)
(* A build runs beside later cycles. It opens its pull request, hands off  *)
(* having implemented nothing, or ends without publishing; a crash of its  *)
(* process ends it too.                                                    *)
(*                                                                         *)
(* Between any two steps a person can reply, hand the item over, change it *)
(* in a way that answers nothing, close it or take it, open it again or    *)
(* give it up, or change the role's `workflow`. The state branch can be    *)
(* lost. No cycle has to run before the last tick, so the model covers an  *)
(* Igor stopped for longer than the look-back window.                      *)
(*                                                                         *)
(* NoBuildWithoutGo, AskedOnce, AskedOnlyWhenDue and BuiltOnce hold at     *)
(* every moment. The other properties say what holds in the end. Failures, *)
(* crashes, losses, touches, blocks, switches and handoffs each have a     *)
(* constant that bounds them, so they stop, and replies and hand-overs     *)
(* stop with them.                                                         *)
(*                                                                         *)
(* Each rule the properties depend on is a constant: TRUE in the change as *)
(* specified, or "nothing" for SavedApart. Each file in negative/merged/   *)
(* must make TLC find the violation its comment names.                     *)
(*                                                                         *)
(* Left out:                                                               *)
(*  - Configurations that switch off two rules #141's model already shows  *)
(*    are needed: that a search starts just before the search mark, and    *)
(*    that a search that failed leaves the mark. Both rules are on here.   *)
(*  - Several items, repositories and roles, and visibility.               *)
(*  - Who may answer. Reply stands for a comment by someone with write     *)
(*    access, and Touch for every edit, stop and comment that starts       *)
(*    nothing.                                                             *)
(*  - The role's lane. A label the lane excludes would act as "held" does  *)
(*    here: the merge counts as handled until the label is taken off. A    *)
(*    lane changed in the role's file moves no `updatedAt`, so the merge   *)
(*    waits for the item's next change.                                    *)
(*  - A closed build and a merged one, claims, and the run's steps, which  *)
(*    RunLifecycle.tla and RunRecord.tla cover.                            *)
(*  - What a role does with the item while its `workflow` is `one-phase`.  *)
(*  - A lost execution log, after which no pull request counts as          *)
(*    two-phase.                                                           *)
(*  - How two processes' saves combine. TwoProcesses.cfg checks only the   *)
(*    question.                                                            *)
(***************************************************************************)
EXTENDS Naturals, Sequences

CONSTANTS
    Procs,          \* the processes serving the role
    MaxTime,        \* the last tick
    Margin,         \* a search starts this many ticks before the search mark
    MaxLag,         \* the search shows a merge before this many ticks have passed
    Window,         \* the look-back window, in ticks
    MaxFails,       \* the most reads, posts, searches, starts and builds that fail
    MaxCrashes, MaxLosses,
    MaxTouches,     \* the most changes to the item that answer nothing
    MaxBlocks,      \* the most times the item is closed, or taken by someone else
    MaxSwitches,    \* the most changes of the role's `workflow`
    MaxHandoffs,    \* the most builds that implement nothing
    UnreadLogKeepsMark, \* a search that could not read the run records leaves the search mark
    UnreadLogHolds, \* an item left alone because the run records were unread holds the watermark
    UnreadItemHolds, \* an item whose read failed holds the watermark
    UnreadItemBuildsNothing, \* no build starts on an item whose read failed
    UnreadItemAsksNothing,   \* no question is posted on an item whose read failed
    KeepUntilHandled, \* a merge a search found stays in the record until it is handled
    KeepFoundOnItem,  \* a merge first found on a candidate item enters the record too
    KeepWhileOnePhase, \* a cycle under a one-phase role leaves the record's merge in it
    FindOnItem,     \* a merge is found on an item discovery returned, not only by a search
    ReadFromItem,   \* whether the question was asked is read from the item, not from a record
    SavedApart      \* "nothing": one write saves the search mark, the merge found and the
                    \* watermark; "merges": the merge is saved after the other two;
                    \* "watermark": the watermark is saved before the other two

None == MaxTime + 1     \* no search mark, or no watermark, is stored

VARIABLES
    now,
    st,         \* "open" or "merged": the specification's pull request
    mergedAt, shown, \* when it merged, and whether the search can see that
    go,         \* what calls for the build: "no", "approval", "reply" or "hand-over"
    asked,      \* how often the question was posted
    deferred,   \* a build's handoff waits for an answer
    block,      \* "none", "closed": the item is closed, or "held": someone else holds it
    role,       \* the role's `workflow`: "two-phase" or "one-phase"
    upd,        \* the item's `updatedAt`
    run,        \* the process whose build is under way, or "none"
    built,      \* how many builds have opened a pull request
    mark, found, \* the record of closes: the search mark, and whether it holds the merge
    askedRec,   \* without ReadFromItem, whether a record holds the question
    wm,         \* discovery's watermark
    pc,         \* pc[p]: the step process p is at
    mem,        \* mem[p]: what process p's cycle holds in memory
    excused,    \* the spec lets the merge wait until the item changes
    badBuild,   \* TRUE once a build started that nothing called for
    badAsk,     \* TRUE once a question was found due on a merge that needs none
    fails, crashes, losses, touches, blocks, switches, handoffs

merge == <<st, mergedAt, shown>>
people == <<block, role>>
counters == <<crashes, losses, touches, blocks, switches>>
state == <<mark, found, askedRec, wm>>
bad == <<badBuild, badAsk>>
vars == <<now, merge, go, asked, deferred, people, upd, run, built, state, pc, mem, excused,
          bad, fails, counters, handoffs>>

NoMem == [todo |-> FALSE, disc |-> FALSE, keep |-> FALSE, mark |-> None, held |-> FALSE,
          at |-> 0, role |-> "two-phase", base |-> None]

Init ==
    /\ now = 0 /\ st = "open" /\ mergedAt = 0 /\ shown = FALSE
    /\ go = "no" /\ asked = 0 /\ deferred = FALSE
    /\ block = "none" /\ role = "two-phase" /\ upd = 0 /\ run = "none" /\ built = 0
    /\ mark = None /\ found = FALSE /\ askedRec = FALSE /\ wm = None
    /\ pc = [p \in Procs |-> "idle"] /\ mem = [p \in Procs |-> NoMem]
    /\ excused = FALSE /\ badBuild = FALSE /\ badAsk = FALSE
    /\ fails = 0 /\ crashes = 0 /\ losses = 0 /\ touches = 0 /\ blocks = 0
    /\ switches = 0 /\ handoffs = 0

Max(a, b) == IF a > b THEN a ELSE b
Min(a, b) == IF a < b THEN a ELSE b
Less(a, b) == IF a > b THEN a - b ELSE 0

(* ------------------------- people, GitHub, time ------------------------ *)

Tick ==
    /\ now < MaxTime /\ now' = now + 1
    /\ st = "merged" /\ ~shown => now' < mergedAt + MaxLag
    /\ UNCHANGED <<merge, go, asked, deferred, people, upd, run, built, state, pc, mem, excused,
                   bad, fails, counters, handoffs>>

\* A merge leaves time for the search to see it before the last tick.
Merge(g) ==
    /\ st = "open" /\ now + MaxLag <= MaxTime
    /\ st' = "merged" /\ mergedAt' = now /\ go' = g /\ UNCHANGED shown
    /\ UNCHANGED <<now, asked, deferred, people, upd, run, built, state, pc, mem, excused, bad,
                   fails, counters, handoffs>>

Show ==
    /\ st = "merged" /\ ~shown /\ shown' = TRUE
    /\ UNCHANGED <<now, st, mergedAt, go, asked, deferred, people, upd, run, built, state, pc,
                   mem, excused, bad, fails, counters, handoffs>>

\* Whatever changes the item moves its `updatedAt`, so discovery returns it.
Changed == upd' = now /\ excused' = FALSE

Answer(g) ==
    /\ st = "merged" /\ block = "none" /\ Changed
    /\ \/ deferred
       \/ go = "no" /\ (g = "hand-over" \/ asked > 0)
    /\ go' = (IF go = "no" THEN g ELSE go) /\ deferred' = FALSE
    /\ UNCHANGED <<now, merge, asked, people, run, built, state, pc, mem, bad, fails, counters,
                   handoffs>>

Touch ==
    /\ block # "closed" /\ touches < MaxTouches /\ touches' = touches + 1 /\ Changed
    /\ UNCHANGED <<now, merge, go, asked, deferred, people, run, built, state, pc, mem, bad,
                   fails, crashes, losses, blocks, switches, handoffs>>

Block(b) ==
    /\ block = "none" /\ blocks < MaxBlocks /\ blocks' = blocks + 1 /\ block' = b /\ Changed
    /\ UNCHANGED <<now, merge, go, asked, deferred, role, run, built, state, pc, mem, bad,
                   fails, crashes, losses, touches, switches, handoffs>>

Unblock ==
    /\ block # "none" /\ block' = "none" /\ Changed
    /\ UNCHANGED <<now, merge, go, asked, deferred, role, run, built, state, pc, mem, bad,
                   fails, counters, handoffs>>

Switch ==
    /\ switches < MaxSwitches /\ switches' = switches + 1
    /\ role' = IF role = "two-phase" THEN "one-phase" ELSE "two-phase"
    /\ UNCHANGED <<now, merge, go, asked, deferred, block, upd, run, built, state, pc, mem,
                   excused, bad, fails, crashes, losses, touches, blocks, handoffs>>

LoseState ==
    /\ losses < MaxLosses /\ losses' = losses + 1
    /\ mark' = None /\ found' = FALSE /\ askedRec' = FALSE /\ wm' = None
    /\ UNCHANGED <<now, merge, go, asked, deferred, people, upd, run, built, pc, mem, excused,
                   bad, fails, crashes, touches, blocks, switches, handoffs>>

(* ------------------------------ a cycle -------------------------------- *)

\* A complete search moves the search mark to the newest update it read: that
\* of the merge, or `now`, where it read another closed pull request that was
\* updated just then. A cycle under a one-phase role searches for closes as
\* ever and passes over the merge.
Begin(p) ==
    /\ pc[p] = "idle"
    /\ LET base == IF mark = None THEN Less(now, Window) ELSE mark
           hit == shown /\ mergedAt >= Less(base, Margin)
           disc == block # "closed" /\ upd >= (IF wm = None THEN Less(now, Window) ELSE wm)
           newest == {IF hit THEN Max(base, mergedAt) ELSE base, now}
           two == role = "two-phase"
           stored == found /\ KeepUntilHandled /\ (two \/ KeepWhileOnePhase)
           Start(got, m, read) ==
               /\ mem' = [mem EXCEPT ![p] =
                     [todo |-> two /\ read /\ (stored \/ got \/ (disc /\ FindOnItem)),
                      disc |-> disc, keep |-> stored \/ got, mark |-> m,
                      held |-> disc /\ two /\ ~read /\ UnreadLogHolds,
                      at |-> now, role |-> role, base |-> mark]]
               /\ pc' = [pc EXCEPT ![p] = "consider"]
       IN \/ /\ \E m \in newest : Start(two /\ hit, m, TRUE)
             /\ UNCHANGED fails
          \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ \/ Start(FALSE, mark, TRUE)       \* the search failed
                \/ /\ two                         \* the run records were not read
                   /\ \E m \in (IF UnreadLogKeepsMark THEN {mark} ELSE newest) :
                          Start(FALSE, m, FALSE)
    /\ UNCHANGED <<now, merge, go, asked, deferred, people, upd, run, built, state, excused, bad,
                   counters, handoffs>>

\* *A merge is considered each cycle until it is handled* lists what handles
\* a merge. A handled one leaves the record.
Consider(p) ==
    /\ pc[p] = "consider"
    /\ LET Goto(step, m) == pc' = [pc EXCEPT ![p] = step] /\ mem' = [mem EXCEPT ![p] = m]
           quiet == UNCHANGED <<run, bad>>
           Keep == Goto("save", [mem[p] EXCEPT !.keep = @ \/ KeepFoundOnItem]) /\ quiet
           Drop == Goto("save", [mem[p] EXCEPT !.keep = FALSE]) /\ quiet
           wasAsked == IF ReadFromItem THEN asked > 0 ELSE askedRec
           Ask == /\ Goto("post", mem[p]) /\ badAsk' = (badAsk \/ go # "no")
                  /\ UNCHANGED <<run, badBuild>>
           Build == /\ Goto("save", [mem[p] EXCEPT !.keep = @ \/ KeepFoundOnItem])
                    /\ run' = p /\ badBuild' = (badBuild \/ go = "no" \/ deferred)
                    /\ UNCHANGED badAsk
           \* `blind` is all that a cycle whose read failed can still know.
           blind == st = "merged" /\ run = "none"
           free == st = "merged" /\ block = "none" /\ built = 0 /\ run = "none"
       IN IF ~mem[p].todo THEN Goto("save", mem[p]) /\ quiet /\ UNCHANGED fails
          ELSE \/ /\ fails < MaxFails /\ fails' = fails + 1
                  /\ \/ /\ Goto("save", [mem[p] EXCEPT !.held = @ \/ (mem[p].disc
                                                                      /\ UnreadItemHolds)])
                        /\ quiet
                     \/ ~UnreadItemBuildsNothing /\ blind /\ Build
                     \/ ~UnreadItemAsksNothing /\ blind /\ Ask
                     \/ free /\ ~deferred /\ go # "no" /\ Keep    \* the build cannot start
               \/ /\ UNCHANGED fails
                  /\ CASE st = "open" \/ built > 0 \/ block # "none" \/ deferred -> Drop
                       [] free /\ ~deferred /\ go # "no" -> Build
                       [] free /\ ~deferred /\ go = "no" -> IF wasAsked THEN Drop ELSE Ask
                       [] OTHER -> Keep          \* its build is under way
    /\ UNCHANGED <<now, merge, go, asked, deferred, people, upd, built, state, excused, counters,
                   handoffs>>

\* The question is posted, or posted with GitHub's answer lost, or not posted.
Post(p) ==
    /\ pc[p] = "post" /\ pc' = [pc EXCEPT ![p] = "save"]
    /\ LET posted == asked' = asked + 1 /\ Changed
       IN \/ /\ posted /\ mem' = [mem EXCEPT ![p].keep = FALSE]
             /\ askedRec' = ~ReadFromItem /\ UNCHANGED fails
          \/ /\ fails < MaxFails /\ fails' = fails + 1
             /\ mem' = [mem EXCEPT ![p].keep = @ \/ KeepFoundOnItem]
             /\ (posted \/ UNCHANGED <<asked, upd, excused>>)
             /\ UNCHANGED askedRec
    /\ UNCHANGED <<now, merge, go, deferred, people, run, built, mark, found, wm, bad, counters,
                   handoffs>>

\* What each of the cycle's writes saves, each write a step.
Writes ==
    CASE SavedApart = "nothing" -> <<{"mark", "found", "wm"}>>
      [] SavedApart = "merges" -> <<{"mark", "wm"}, {"found"}>>
      [] SavedApart = "watermark" -> <<{"wm"}, {"mark", "found"}>>

\* Neither a later search nor discovery brings the merge back unless the item
\* changes.
Unreachable(m) ==
    /\ st = "merged" /\ ~m.keep /\ mark' # None /\ mergedAt < Less(mark', Margin) /\ upd < wm'

\* The cases in which the spec has the merge wait until the item changes.
Excuses(m) ==
    \* *The record of searches for closes*, *Losing the record of closes may
    \* leave one unasked*: the merge is older than the window, and no search
    \* mark was stored.
    \/ m.base = None /\ ~m.todo /\ mergedAt < Less(m.at, Window + Margin)
    \* *A search under a one-phase role passes over merged specs*,
    \* *Discovery under a one-phase role passes over merged specs*
    \/ /\ m.role = "one-phase"
       /\ \/ mergedAt >= Less(IF m.base = None THEN Less(m.at, Window) ELSE m.base, Margin)
          \/ m.disc

Save(p) ==
    /\ pc[p] \in {"save", "second write"}
    /\ LET n == IF pc[p] = "save" THEN 1 ELSE 2
           last == n = Len(Writes)
           m == mem[p]
       IN /\ mark' = IF "mark" \in Writes[n] THEN m.mark ELSE mark
          /\ found' = IF "found" \in Writes[n] THEN m.keep ELSE found
          /\ wm' = IF "wm" \in Writes[n] THEN (IF m.held THEN Min(m.at, upd) ELSE m.at) ELSE wm
          /\ pc' = [pc EXCEPT ![p] = IF last THEN "idle" ELSE "second write"]
          /\ mem' = IF last THEN [mem EXCEPT ![p] = NoMem] ELSE mem
          /\ excused' = (excused \/ (last /\ Unreachable(m) /\ Excuses(m)))
    /\ UNCHANGED <<now, merge, go, asked, deferred, people, upd, run, built, askedRec, bad,
                   fails, counters, handoffs>>

\* A crash ends the cycle, with nothing more saved, and the process's build.
Crash(p) ==
    /\ pc[p] # "idle" \/ run = p
    /\ crashes < MaxCrashes /\ crashes' = crashes + 1
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ mem' = [mem EXCEPT ![p] = NoMem]
    /\ run' = IF run = p THEN "none" ELSE run
    /\ UNCHANGED <<now, merge, go, asked, deferred, people, upd, built, state, excused, bad,
                   fails, losses, touches, blocks, switches, handoffs>>

RunEnd(p) ==
    /\ run = p /\ run' = "none"
    /\ \/ built' = built + 1 /\ UNCHANGED <<deferred, upd, excused, fails, handoffs>>
       \/ /\ handoffs < MaxHandoffs /\ handoffs' = handoffs + 1 /\ deferred' = TRUE
          /\ Changed /\ UNCHANGED <<built, fails>>
       \/ /\ fails < MaxFails /\ fails' = fails + 1
          /\ UNCHANGED <<built, deferred, upd, excused, handoffs>>
    /\ UNCHANGED <<now, merge, go, asked, people, state, pc, mem, bad, counters>>

Cycle(p) == Begin(p) \/ Consider(p) \/ Post(p) \/ Save(p)

Next ==
    \/ Tick \/ Show \/ Merge("no") \/ Merge("approval")
    \/ Answer("reply") \/ Answer("hand-over") \/ Touch
    \/ Block("closed") \/ Block("held") \/ Unblock \/ Switch \/ LoseState
    \/ \E p \in Procs : Cycle(p) \/ Crash(p) \/ RunEnd(p)

\* Time passes until MaxTime, cycles keep running and builds end. Nothing
\* else needs to happen.
Spec ==
    /\ Init /\ [][Next]_vars
    /\ WF_vars(Tick) /\ WF_vars(Show)
    /\ \A p \in Procs : WF_vars(Cycle(p)) /\ WF_vars(RunEnd(p))

(* ----------------------------- properties ------------------------------ *)

TypeOK ==
    /\ now \in 0..MaxTime /\ mark \in 0..None /\ wm \in 0..None /\ upd \in 0..MaxTime
    /\ st \in {"open", "merged"} /\ go \in {"no", "approval", "reply", "hand-over"}
    /\ block \in {"none", "closed", "held"} /\ role \in {"two-phase", "one-phase"}
    /\ {found, askedRec, deferred, shown, excused} \subseteq BOOLEAN
    /\ run \in Procs \cup {"none"}
    /\ \A p \in Procs : pc[p] \in {"idle", "consider", "post", "save", "second write"}

\* No build starts without an approval at the merge, a writer's reply to the
\* question or a hand-over after the merge, nor while a build's handoff waits
\* for an answer: *A spec pull request merged without an approval defers its
\* item*, *A reply to the merged-spec question needs write access*, *A
\* hand-over is the go for a spec merged unapproved*, *An unread answer holds
\* back the merged-spec question* and *A phase two on a fresh branch that
\* implements nothing hands off on the item*.
NoBuildWithoutGo == ~badBuild

\* *A spec pull request merged without an approval defers its item*: the Igor
\* asks once, through a crash, a post whose answer was lost and a lost
\* record. *Two cycles at once may each ask about a merged spec*, so this
\* holds for one process only.
AskedOnce == asked <= 1

\* *A spec pull request merged with its approval is built unasked*, and *A
\* hand-over is the go for a spec merged unapproved*: "it SHALL NOT ask".
AskedOnlyWhenDue == ~badAsk

\* *A merge is considered each cycle until it is handled*: a merge whose
\* build has opened a pull request is handled, and is not built again.
BuiltOnce == built <= 1

\* A merge the Igor still has to build or to ask about.
Due ==
    /\ st = "merged" /\ block = "none" /\ role = "two-phase" /\ ~excused
    /\ built = 0 /\ run = "none" /\ ~deferred /\ (go # "no" \/ asked = 0)

\* No merge is lost: *A merged specification brings its item back as a close
\* does*, *The record of closes holds merged specifications too*, *A merge
\* the search cannot classify is read again*, *A merge is considered each
\* cycle until it is handled*, *A handled merge is found again when its item
\* changes*, *An item left unread for a merge holds the watermark back* and
\* *The record keeps its merged specs under a one-phase role*. `excused`
\* holds where the spec has the merge wait for the item's next change: see
\* Excuses.
EveryMergeHandled == <>[]~Due

\* A handled merge leaves the record: *A merge is considered each cycle until
\* it is handled*. Under a one-phase role the record keeps what it holds.
RecordDrains == <>[](found => role = "one-phase")
==============================================================================
