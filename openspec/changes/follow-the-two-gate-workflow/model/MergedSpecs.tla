----------------------------- MODULE MergedSpecs -----------------------------
(***************************************************************************)
(* How one Igor role finds its own specification merged before phase two,  *)
(* and builds it or posts its notice on the item, as `two-phase-workflow`  *)
(* has it. The notice asks for a reply of "build", so "asked" in the names *)
(* below means that the notice was posted.                                 *)
(* ClosedPullRequests.tla, in the change `defer-a-closed-pull-request`     *)
(* (#141), models the same search for pull requests closed without         *)
(* merging. The Igor asks about such a close, and a person's answer goes   *)
(* to triage. This model covers what differs for a merge: the build, the   *)
(* run records and the role's `workflow`.                                  *)
(*                                                                         *)
(* One item has one phase-one pull request. A person merges it, with an    *)
(* approval or without. The Igor stores nothing about the merge, so each   *)
(* cycle looks at the item again.                                          *)
(*                                                                         *)
(* A cycle has these steps, and a crash can fall between any two:          *)
(*  - Begin reads the role's `workflow` and the run records, and searches  *)
(*    for the item. The read of the run records may fail, and so may the   *)
(*    search, which ends the cycle.                                        *)
(*  - Consider reads the item, which may fail, and then starts the build,  *)
(*    finds a notice due, or does neither. A build that cannot start       *)
(*    stands for a cycle in which no model account has usage left.         *)
(*  - Post posts the notice. The call may fail after GitHub has posted the *)
(*    notice, or before. The case that posts nothing also stands for a     *)
(*    cycle in which no model account has usage left, since the Igor then  *)
(*    holds the notice back.                                               *)
(* A build runs beside later cycles. It opens its pull request, hands off  *)
(* having implemented nothing, or ends without publishing. A crash of its  *)
(* process ends it too.                                                    *)
(*                                                                         *)
(* Between any two steps a person can answer, close the item or open it    *)
(* again, hold it or give it up, merge the build, or change the role's     *)
(* `workflow`.                                                             *)
(*                                                                         *)
(* NoBuildWithoutGo, AskedOnce, AskedOnlyWhenDue and BuiltOnce hold at     *)
(* every moment. EveryMergeHandled says what holds in the end, once        *)
(* failures, crashes, blocks, switches and handoffs have stopped. They do  *)
(* stop, because a constant bounds the number of each.                     *)
(*                                                                         *)
(* Each rule the properties depend on is a constant that is TRUE in the    *)
(* change as specified. Each file in negative/merged/ must make TLC find   *)
(* the violation its comment names: TwoProcesses.cfg by running a second   *)
(* process, and each of the others by turning off one rule.                *)
(*                                                                         *)
(* Left out:                                                               *)
(*  - Several items, repositories and roles, and visibility.               *)
(*  - Whether a commenter has write access, how a comment's words are      *)
(*    read, and edits. In the model, "reply" is a writer's comment that    *)
(*    says "build" or that answers a build's handoff, "hand-over" is a     *)
(*    hand-over or a run of `igor run --claim`, and OtherReply is any      *)
(*    other comment after the notice.                                      *)
(*  - A person stopping a run of `igor run --claim`, which takes back the  *)
(*    answer that run's claim gave.                                        *)
(*  - The role's lane, which holds back the build and not the notice.      *)
(*  - A closed build, which ClosedPullRequests.tla covers, and claims and  *)
(*    the run's steps, which RunLifecycle.tla and RunRecord.tla cover.     *)
(*  - What a role does with the item while its `workflow` is `one-phase`.  *)
(*  - A lost execution log, after which no pull request counts as          *)
(*    two-phase, and a lost record of handed-back items, after which       *)
(*    `work-triage` has an item worked again.                              *)
(*  - A change that GitHub shows late, and an item a search leaves out.    *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
    Procs,          \* the processes serving the role
    MaxFails,       \* the most reads, posts, searches, starts and builds that fail
    MaxCrashes,
    MaxBlocks,      \* the most times the item is closed or held
    MaxSwitches,    \* the most changes of the role's `workflow`
    MaxHandoffs,    \* the most builds that implement nothing
    EachCycle,      \* each cycle considers the item, whatever the watermark says
    NewestOnly,     \* once the build's pull request has opened, the merge no longer makes
                    \* its item a candidate
    UnreadLogStartsNothing,  \* a cycle that could not read the run records starts nothing
    UnreadItemBuildsNothing, \* no build starts on an item whose read failed
    UnreadItemAsksNothing,   \* no notice is posted on an item whose read failed
    ReadsItemFirst, \* a cycle acts on what a read of the item shows, not on the search's result
    ReadFromItem,   \* whether the notice was posted is read from the item, not from a record
    OnlyReplyBuildStarts \* a reply to the notice that does not say "build" starts no build

VARIABLES
    st,         \* "open" or "merged": the specification's pull request
    go,         \* what calls for the build: "no", "approval", "reply" or "hand-over"
    asked,      \* how often the notice was posted
    other,      \* whether a reply that does not say "build" is on the item
    deferred,   \* a build's handoff waits for an answer
    block,      \* "none", "closed": the item is closed, or "held": a stop holds on it, or
                \* somebody else holds it or has an open pull request for it
    role,       \* the role's `workflow`: "two-phase" or "one-phase"
    run,        \* the process whose build is under way, or "none"
    built,      \* how many builds have opened a pull request
    buildMerged, \* whether the newest build's pull request was merged
    askedRec,   \* without ReadFromItem, whether a record says the notice was posted
    changed,    \* without EachCycle, whether the item changed since the watermark
    pc,         \* pc[p]: the step process p is at
    mem,        \* mem[p]: what the search showed process p: what called for the build, and
                \* whether the notice was posted
    badBuild,   \* TRUE once a build started that nothing called for
    badAsk,     \* TRUE once a notice was found due on a merge that needs none
    fails, crashes, blocks, switches, handoffs

item == <<st, go, asked, other, deferred, block, built, buildMerged>>
bad == <<badBuild, badAsk>>
counters == <<fails, crashes, blocks, switches, handoffs>>
vars == <<item, role, run, askedRec, changed, pc, mem, bad, counters>>

NoMem == [go |-> "no", asked |-> FALSE]

Init ==
    /\ st = "open" /\ go = "no" /\ asked = 0 /\ other = FALSE /\ deferred = FALSE /\ block = "none"
    /\ built = 0 /\ buildMerged = FALSE /\ role = "two-phase" /\ run = "none"
    /\ askedRec = FALSE /\ changed = FALSE
    /\ pc = [p \in Procs |-> "idle"] /\ mem = [p \in Procs |-> NoMem]
    /\ badBuild = FALSE /\ badAsk = FALSE
    /\ fails = 0 /\ crashes = 0 /\ blocks = 0 /\ switches = 0 /\ handoffs = 0

Changed == changed' = ~EachCycle
Fail == fails < MaxFails /\ fails' = fails + 1

(* ------------------------------- people -------------------------------- *)

\* A merge leaves the item's `updatedAt` as it was, so `changed` stays.
Merge(g) ==
    /\ st = "open" /\ st' = "merged" /\ go' = g
    /\ UNCHANGED <<asked, other, deferred, block, built, buildMerged, role, run, askedRec, changed,
                   pc, mem, bad, counters>>

Answer(g) ==
    /\ st = "merged" /\ block # "closed" /\ Changed
    /\ deferred \/ (go = "no" /\ (g = "hand-over" \/ asked > 0))
    /\ go' = (IF go = "no" THEN g ELSE go) /\ deferred' = FALSE
    /\ UNCHANGED <<st, asked, other, block, built, buildMerged, role, run, askedRec, pc, mem, bad,
                   counters>>

\* A reply after the notice that does not say "build". With each rule on,
\* no cycle acts on it, and a later "build" still counts.
OtherReply ==
    /\ st = "merged" /\ block # "closed" /\ asked > 0 /\ ~other /\ other' = TRUE /\ Changed
    /\ UNCHANGED <<st, go, asked, deferred, block, built, buildMerged, role, run, askedRec, pc,
                   mem, bad, counters>>

Block(b) ==
    /\ block = "none" /\ blocks < MaxBlocks /\ blocks' = blocks + 1 /\ block' = b /\ Changed
    /\ UNCHANGED <<st, go, asked, other, deferred, built, buildMerged, role, run, askedRec, pc, mem,
                   bad, fails, crashes, switches, handoffs>>

Unblock ==
    /\ block # "none" /\ block' = "none" /\ Changed
    /\ UNCHANGED <<st, go, asked, other, deferred, built, buildMerged, role, run, askedRec, pc, mem,
                   bad, counters>>

MergeBuild ==
    /\ built > 0 /\ ~buildMerged /\ buildMerged' = TRUE
    /\ UNCHANGED <<st, go, asked, other, deferred, block, built, role, run, askedRec, changed, pc,
                   mem, bad, counters>>

Switch ==
    /\ switches < MaxSwitches /\ switches' = switches + 1
    /\ role' = IF role = "two-phase" THEN "one-phase" ELSE "two-phase"
    /\ UNCHANGED <<item, run, askedRec, changed, pc, mem, bad, fails, crashes, blocks,
                   handoffs>>

(* ------------------------------ a cycle -------------------------------- *)

\* The run records tell a merged specification from a merged implementation.
\* Without them, a merged build looks the same as the specification does.
LooksMerged(logRead) ==
    st = "merged" /\ (built = 0 \/ ~NewestOnly \/ (~logRead /\ buildMerged))

\* A cycle that finds nothing to consider ends in this step. A failed search
\* ends the cycle too, and changes nothing but the count of failures.
Begin(p) ==
    /\ pc[p] = "idle"
    /\ LET Look(logRead) ==
               IF /\ role = "two-phase" /\ block # "closed" /\ LooksMerged(logRead)
                  /\ EachCycle \/ changed
                  /\ logRead \/ ~UnreadLogStartsNothing
               THEN /\ pc' = [pc EXCEPT ![p] = IF logRead THEN "consider" ELSE "consider unread"]
                    /\ mem' = [mem EXCEPT ![p] = [go |-> go, asked |-> asked > 0]]
               ELSE UNCHANGED <<pc, mem>>
       IN \/ Look(TRUE) /\ changed' = FALSE /\ UNCHANGED fails
          \/ Look(FALSE) /\ changed' = FALSE /\ Fail
          \/ Fail /\ UNCHANGED <<pc, mem, changed>>
    /\ UNCHANGED <<item, role, run, askedRec, bad, crashes, blocks, switches, handoffs>>

Consider(p) ==
    /\ pc[p] \in {"consider", "consider unread"}
    /\ LET Goto(step) == pc' = [pc EXCEPT ![p] = step]
           Skip == Goto("idle") /\ UNCHANGED <<run, bad>>
           Ask == /\ Goto("post") /\ badAsk' = (badAsk \/ go # "no")
                  /\ UNCHANGED <<run, badBuild>>
           Build == /\ Goto("idle") /\ run' = p
                    /\ badBuild' = (badBuild \/ go = "no" \/ deferred) /\ UNCHANGED badAsk
           shows == IF ReadsItemFirst THEN go ELSE mem[p].go
           wasAsked == IF ~ReadFromItem THEN askedRec
                       ELSE IF ReadsItemFirst THEN asked > 0 ELSE mem[p].asked
           free == /\ block = "none" /\ run = "none" /\ ~deferred
                   /\ LooksMerged(pc[p] = "consider")
       IN \/ /\ UNCHANGED fails
             /\ IF ~free THEN Skip
                ELSE IF shows # "no" \/ (other /\ ~OnlyReplyBuildStarts) THEN Build
                ELSE IF wasAsked THEN Skip ELSE Ask
          \* The read of the item fails, or the build cannot start.
          \/ /\ Fail
             /\ \/ Skip
                \/ ~UnreadItemBuildsNothing /\ run = "none" /\ Build
                \/ ~UnreadItemAsksNothing /\ run = "none" /\ Ask
    /\ UNCHANGED <<item, role, askedRec, changed, mem, crashes, blocks, switches, handoffs>>

\* The notice is posted, or posted with GitHub's response lost, or not posted.
\* The Igor records none of these. Where nothing was posted, the next cycle
\* finds the notice due again.
Post(p) ==
    /\ pc[p] = "post" /\ pc' = [pc EXCEPT ![p] = "idle"]
    /\ \/ asked' = asked + 1 /\ Changed /\ askedRec' = ~ReadFromItem /\ UNCHANGED fails
       \/ asked' = asked + 1 /\ Changed /\ Fail /\ UNCHANGED askedRec
       \/ Fail /\ UNCHANGED <<asked, changed, askedRec>>
    /\ UNCHANGED <<st, go, other, deferred, block, built, buildMerged, role, run, mem, bad, crashes,
                   blocks, switches, handoffs>>

\* A crash ends the process's cycle and its build.
Crash(p) ==
    /\ pc[p] # "idle" \/ run = p
    /\ crashes < MaxCrashes /\ crashes' = crashes + 1
    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ run' = IF run = p THEN "none" ELSE run
    /\ UNCHANGED <<item, role, askedRec, changed, mem, bad, fails, blocks, switches, handoffs>>

RunEnd(p) ==
    /\ run = p /\ run' = "none"
    /\ \/ /\ built' = built + 1 /\ buildMerged' = FALSE
          /\ UNCHANGED <<deferred, changed, fails, handoffs>>
       \/ /\ handoffs < MaxHandoffs /\ handoffs' = handoffs + 1 /\ deferred' = TRUE /\ Changed
          /\ UNCHANGED <<built, buildMerged, fails>>
       \/ Fail /\ UNCHANGED <<built, buildMerged, deferred, changed, handoffs>>
    /\ UNCHANGED <<st, go, asked, other, block, role, askedRec, pc, mem, bad, crashes, blocks,
                   switches>>

Cycle(p) == Begin(p) \/ Consider(p) \/ Post(p)

Next ==
    \/ Merge("no") \/ Merge("approval") \/ Answer("reply") \/ Answer("hand-over")
    \/ OtherReply
    \/ Block("closed") \/ Block("held") \/ Unblock \/ MergeBuild \/ Switch
    \/ \E p \in Procs : Cycle(p) \/ Crash(p) \/ RunEnd(p)

\* Cycles keep running and builds end. Nothing else needs to happen.
Spec ==
    /\ Init /\ [][Next]_vars
    /\ \A p \in Procs : WF_vars(Cycle(p)) /\ WF_vars(RunEnd(p))

(* ----------------------------- properties ------------------------------ *)

TypeOK ==
    /\ st \in {"open", "merged"} /\ go \in {"no", "approval", "reply", "hand-over"}
    /\ block \in {"none", "closed", "held"} /\ role \in {"two-phase", "one-phase"}
    /\ {askedRec, changed, deferred, buildMerged, other} \subseteq BOOLEAN
    /\ run \in Procs \cup {"none"}
    /\ \A p \in Procs : pc[p] \in {"idle", "consider", "consider unread", "post"}

\* No build starts without an approval at the merge, a writer's reply of
\* "build", a hand-over after the merge or a run of `igor run --claim`, nor
\* while a build's handoff waits for an answer: *A spec pull request merged
\* without an approval defers its item*, *A writer's reply of "build" starts
\* the build of a spec merged unapproved*, *What could not be read about a
\* merged specification starts nothing* and *A phase two on a fresh branch
\* that implements nothing hands off on the item*.
NoBuildWithoutGo == ~badBuild

\* *A spec pull request merged without an approval defers its item*: the Igor
\* posts its notice at most once, even where a cycle crashes or GitHub's response to a post is
\* lost. Two cycles at once may each post it, as *The merged-spec notice takes no claim and can be
\* held back* accepts, so this is checked only where the role has one process.
AskedOnce == asked <= 1

\* *A spec pull request merged with its approval is built unasked*, and *A
\* hand-over is the go for a spec merged unapproved*: no notice is
\* found due after an approval or after a hand-over.
AskedOnlyWhenDue == ~badAsk

\* A merge whose build has opened a pull request is not built again: *The
\* Igor finds a merged specification's item on the tracker*.
BuiltOnce == built <= 1

\* A merged specification that the Igor still has to build, or on whose item it still
\* has to post its notice.
Due ==
    /\ st = "merged" /\ block = "none" /\ role = "two-phase"
    /\ built = 0 /\ run = "none" /\ ~deferred /\ (go # "no" \/ asked = 0)

\* No merge is lost, whatever failed, however long nothing changed the item,
\* and also after the role was `one-phase` for a while: *The Igor finds a
\* merged specification's item on the tracker*.
EveryMergeHandled == <>[]~Due
==============================================================================
