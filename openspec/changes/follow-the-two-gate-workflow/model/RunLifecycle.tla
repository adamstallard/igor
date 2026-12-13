---------------------------- MODULE RunLifecycle ----------------------------
(***************************************************************************)
(* A model of two-phase runs on one item, each run worked from its worker *)
(* to its review request in the process that claimed the item. Two        *)
(* processes may serve the role, and the model lets both run at once,     *)
(* though #242 allows only one process to serve a role at a time; running *)
(* both is a deliberate over-approximation. A run's steps are: its        *)
(* worker, whose commit stays in the run's tree; the read, with its fix   *)
(* round folded in; the review-request entry; one push; opening the pull  *)
(* request where none is open; and the review request, which releases the *)
(* claim.                                                                 *)
(*                                                                         *)
(* A process can be killed between any two steps. The killed run's claim  *)
(* stays held until it is freed, which stands for `role-process`'s        *)
(* adoption of a dead process's claims. A read the budget refuses for     *)
(* longer than the run waits is a give-up: the run ends without           *)
(* publishing and releases its claim. Either process may then start a new *)
(* run on the item. A run on an open pull request is a revision, started  *)
(* by a change request, or a phase two, started by an approval while      *)
(* phase two has not published; with none open it is a first run. Phase   *)
(* two has published once its last step is done: the review request, made *)
(* together with its rewrite of the title, the body and the linkage (the  *)
(* tracker's closing reference to the item) and the execution-log entry   *)
(* recording that phase two has published; the spec reads the phase from  *)
(* that entry. An approval stays current through a phase two's own push,  *)
(* so after a phase two is killed between its push and that last step,    *)
(* either process starts a new phase two, and a change request on that    *)
(* head starts a phase two too, since that head already carries phase     *)
(* two's code. Any process asks for review late, taking no claim, where   *)
(* the pull request's head is a commit a review-request entry (the        *)
(* execution-log entry naming the commit and whom to ask) names and       *)
(* nobody was asked for it.                                               *)
(*                                                                         *)
(* Left out: the texts a run holds and how a flagged run's are decided;   *)
(* the model keeps only whether a run that publishes still has its held   *)
(* store. Also left out: phase two's archive step, which runs before the  *)
(* push as the read does; a step's call refused after the read, since     *)
(* only a refused read is modelled; a lost claim, a stop and a handoff as *)
(* ends of their own, which the model folds into the ends that request no *)
(* review, as a kill or a give-up; the error spec-check's script finds in *)
(* a change, after which the worker's commit is pushed unread and the     *)
(* item waits for a person; merges of the base onto the artifact's head;  *)
(* follow-up issues filed before the push; a phase two's worker finding   *)
(* its implementation already on the head; the archive step's work on an  *)
(* archived head; a phase two that implements nothing; the reply to an    *)
(* approval of a phase-one artifact that changes paths outside its        *)
(* specification; a flagged run, which ends an approval with nothing      *)
(* published, and the hold on its item; and mentions. The model also      *)
(* leaves a change request current after a revision meant to answer it    *)
(* was killed after its push, though in the spec that push ends the       *)
(* change request, so the model explores more revisions than the spec     *)
(* allows. The model also does not track which review a run answers. In   *)
(* the spec, a phase two answering a change request marks its commits     *)
(* with that change request rather than the approval, so under *A review  *)
(* stays current through merges of the base and is answered only by name* *)
(* its push ends the approval; the model keeps the approval current       *)
(* through any phase two's push. The model keeps a change request current *)
(* after a phase two meant to answer it was killed after its push, as it  *)
(* does after such a revision. The run's review request in the model also *)
(* clears a change request submitted after the run's push, which in the   *)
(* spec starts another run. So the model explores more phase twos than    *)
(* the spec allows, and none of the runs such a change request would      *)
(* start.                                                                 *)
(*                                                                         *)
(* Each lifecycle rule is a constant, TRUE in the change as specified.    *)
(* Each configuration under negative/lifecycle/ sets one FALSE, and TLC   *)
(* must then find a violation, which shows that the rule is needed.       *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
    Procs,           \* processes of the role, as model values
    None,            \* no process, as a model value
    MaxRuns,         \* runs that may start on the item, start-overs included
    MaxKills,        \* kills of a process, over the whole behaviour
    MaxGiveUps,      \* reads refused for longer than the run waits
    MaxReviews,      \* change requests a person submits
    MaxApprovals,    \* approvals a person submits
    PushAfterRead,   \* the worker's commit is pushed only after its read
    FreshBranch,     \* a first run starts a branch no earlier run pushed
    InProcess,       \* no process takes up a run another process started
    NothingOnGiveUp, \* a run that ends without publishing pushes nothing
    EntryFirst,      \* the review-request entry is written before the push
    LateRequest,     \* a later cycle asks for review from the entry
    ApprovalOutlivesOwnPush, \* a phase two's push leaves its approval current
    ChangeRequestGetsPhaseTwo \* on a phase-two head, answered by a phase two

ASSUME MaxRuns \in Nat /\ MaxKills \in Nat /\ MaxGiveUps \in Nat
       /\ MaxReviews \in Nat /\ MaxApprovals \in Nat

Runs == 1..MaxRuns
Branches == 1..MaxRuns
Steps == {"idle", "work", "read", "entry", "push", "open", "ask"}
NoRun == [pc |-> "idle", rid |-> 0, br |-> 0, before |-> {}, held |-> FALSE,
          ph2 |-> FALSE]

VARIABLES
    claim,      \* the process holding the item's claim, or None
    dead,       \* whether the claim is held by a process that was killed
    run,        \* per process: its run's step, id, branch, the branches
                \* pushed when it started, and whether it has its held store
    orphan,     \* the run a killed process left, NoRun where none
    runs, kills, giveUps, reviews,
    cr,         \* an unanswered change request on the open pull request
    appr,       \* a current, unanswered approval on the open pull request
    approvals,
    published,  \* the log records that phase two has published
    ph2Head,    \* the open pull request holds a phase two's pushed commit
    revOnPh2,   \* a phase-one revision started where ph2Head held
    prOpen, prBr, head,
    pushedBr,   \* branches some run pushed
    pushed,     \* commits pushed; a run's commit is its id
    readDone,   \* commits whose read is recorded
    entries,    \* commits a review-request entry names
    asked,      \* commits review was requested for
    unpub,      \* runs that ended without publishing
    onOld,      \* a first run pushed onto a branch pushed before it started
    foreign,    \* a run was taken up by a process that did not start it
    noHeld      \* a run published without the texts its held store kept

vars == <<claim, dead, run, orphan, runs, kills, giveUps, reviews, cr, appr,
          approvals, published, ph2Head, revOnPh2, prOpen, prBr, head,
          pushedBr, pushed, readDone, entries, asked, unpub, onOld, foreign,
          noHeld>>

Init ==
    /\ claim = None /\ dead = FALSE
    /\ run = [p \in Procs |-> NoRun] /\ orphan = NoRun
    /\ runs = 0 /\ kills = 0 /\ giveUps = 0 /\ reviews = 0
    /\ cr = FALSE /\ appr = FALSE /\ approvals = 0 /\ published = FALSE
    /\ ph2Head = FALSE /\ revOnPh2 = FALSE
    /\ prOpen = FALSE /\ prBr = 0 /\ head = 0
    /\ pushedBr = {} /\ pushed = {} /\ readDone = {} /\ entries = {}
    /\ asked = {} /\ unpub = {} /\ onOld = FALSE /\ foreign = FALSE
    /\ noHeld = FALSE

Max(S) == CHOOSE x \in S : \A y \in S : y <= x

(* A run starts where nobody holds the claim and there is work: no pull    *)
(* request open, or on the open one an unanswered change request, or a    *)
(* current approval while phase two has not published. A change request   *)
(* outweighs an approval. Before phase two has published, a change       *)
(* request on a head holding a phase two's commit starts a phase two.     *)
Start(p) ==
    /\ claim = None /\ run[p].pc = "idle" /\ runs < MaxRuns
    /\ ~prOpen \/ cr \/ (appr /\ ~published)
    /\ LET n == runs + 1
           two == prOpen /\ ~published
                  /\ \/ appr /\ ~cr
                     \/ cr /\ ph2Head /\ ChangeRequestGetsPhaseTwo
           b == IF prOpen THEN prBr
                ELSE IF FreshBranch \/ pushedBr = {} THEN n
                ELSE Max(pushedBr)
       IN run' = [run EXCEPT ![p] = [pc |-> "work", rid |-> n, br |-> b,
                                     before |-> pushedBr, held |-> TRUE,
                                     ph2 |-> two]]
          /\ revOnPh2' = (revOnPh2 \/ (prOpen /\ cr /\ ph2Head /\ ~published
                                       /\ ~two))
    /\ claim' = p /\ runs' = runs + 1
    /\ UNCHANGED <<dead, orphan, kills, giveUps, reviews, cr, appr, approvals,
                   published, prOpen, prBr, head, pushedBr, pushed, readDone,
                   entries, asked, unpub, onOld, foreign, noHeld, ph2Head>>

(* Pushing the run's commit onto its branch, and onto the pull request     *)
(* where the branch is the open one's.                                     *)
PushVars(r) ==
    /\ pushed' = pushed \cup {r.rid}
    /\ pushedBr' = pushedBr \cup {r.br}
    /\ head' = IF prOpen /\ prBr = r.br THEN r.rid ELSE head
    /\ onOld' = (onOld \/ (r.br \in r.before /\ ~(prOpen /\ prBr = r.br)))

Work(p) ==
    /\ run[p].pc = "work"
    /\ run' = [run EXCEPT ![p].pc = "read"]
    /\ IF PushAfterRead THEN UNCHANGED <<pushed, pushedBr, head, onOld>>
       ELSE PushVars(run[p])
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, reviews, cr,
                   appr, approvals, published, prOpen, prBr, readDone,
                   entries, asked, unpub, foreign, noHeld, ph2Head, revOnPh2>>

Read(p) ==
    /\ run[p].pc = "read"
    /\ readDone' = readDone \cup {run[p].rid}
    /\ run' = [run EXCEPT ![p].pc = "entry"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, reviews, cr,
                   appr, approvals, published, prOpen, prBr, head, pushedBr,
                   pushed, entries, asked, unpub, onOld, foreign, noHeld,
                   ph2Head, revOnPh2>>

(* The read is refused for longer than the run waits: the run ends without *)
(* publishing and releases its claim.                                      *)
GiveUp(p) ==
    /\ run[p].pc = "read" /\ giveUps < MaxGiveUps
    /\ giveUps' = giveUps + 1
    /\ unpub' = unpub \cup {run[p].rid}
    /\ IF NothingOnGiveUp THEN UNCHANGED <<pushed, pushedBr, head, onOld>>
       ELSE PushVars(run[p])
    /\ run' = [run EXCEPT ![p] = NoRun] /\ claim' = None
    /\ UNCHANGED <<dead, orphan, runs, kills, reviews, cr, appr, approvals,
                   published, prOpen, prBr, readDone, entries, asked, foreign,
                   noHeld, ph2Head, revOnPh2>>

Entry(p) ==
    /\ run[p].pc = "entry"
    /\ entries' = IF EntryFirst THEN entries \cup {run[p].rid} ELSE entries
    /\ run' = [run EXCEPT ![p].pc = "push"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, reviews, cr,
                   appr, approvals, published, prOpen, prBr, head, pushedBr,
                   pushed, readDone, asked, unpub, onOld, foreign, noHeld,
                   ph2Head, revOnPh2>>

Push(p) ==
    /\ run[p].pc = "push"
    /\ PushVars(run[p])
    /\ appr' = IF run[p].ph2 /\ ApprovalOutlivesOwnPush THEN appr ELSE FALSE
    /\ ph2Head' = (ph2Head \/ (run[p].ph2 /\ prOpen /\ prBr = run[p].br))
    /\ run' = [run EXCEPT ![p].pc = IF prOpen /\ prBr = run[p].br
                                    THEN "ask" ELSE "open"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, reviews, cr,
                   approvals, published, prOpen, prBr, readDone, entries,
                   asked, unpub, foreign, noHeld, revOnPh2>>

(* Opening the pull request publishes the run's body, written from its     *)
(* held store.                                                             *)
Open(p) ==
    /\ run[p].pc = "open"
    /\ prOpen' = TRUE /\ prBr' = run[p].br /\ head' = run[p].rid
    /\ noHeld' = (noHeld \/ ~run[p].held)
    /\ run' = [run EXCEPT ![p].pc = "ask"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, reviews, cr,
                   appr, approvals, published, pushedBr, pushed, readDone,
                   entries, asked, unpub, onOld, foreign, ph2Head, revOnPh2>>

(* The review request, with the reply that answers the change request     *)
(* and, for a phase two, phase two's rewrite of the title, body and       *)
(* linkage, written from the held store; the run then releases its claim. *)
Ask(p) ==
    /\ run[p].pc = "ask"
    /\ asked' = asked \cup {run[p].rid}
    /\ entries' = entries \cup {run[p].rid}
    /\ noHeld' = (noHeld \/ ~run[p].held)
    /\ cr' = FALSE
    /\ appr' = IF run[p].ph2 THEN FALSE ELSE appr
    /\ published' = (published \/ run[p].ph2)
    /\ run' = [run EXCEPT ![p] = NoRun] /\ claim' = None
    /\ UNCHANGED <<dead, orphan, runs, kills, giveUps, reviews, approvals,
                   prOpen, prBr, head, pushedBr, pushed, readDone, unpub,
                   onOld, foreign, ph2Head, revOnPh2>>

(* A kill ends the process's run; its held store, the process's memory,    *)
(* ends with it. The claim stays held until it is freed.                  *)
Kill(p) ==
    /\ run[p].pc # "idle" /\ kills < MaxKills
    /\ kills' = kills + 1
    /\ orphan' = run[p]
    /\ run' = [run EXCEPT ![p] = NoRun]
    /\ dead' = TRUE
    /\ UNCHANGED <<claim, runs, giveUps, reviews, cr, appr, approvals,
                   published, prOpen, prBr, head, pushedBr, pushed, readDone,
                   entries, asked, unpub, onOld, foreign, noHeld, ph2Head,
                   revOnPh2>>

(* `role-process`'s adoption frees a dead process's claim.                 *)
Free ==
    /\ dead /\ claim # None
    /\ claim' = None /\ dead' = FALSE /\ orphan' = NoRun
    /\ UNCHANGED <<run, runs, kills, giveUps, reviews, cr, appr, approvals,
                   published, prOpen, prBr, head, pushedBr, pushed, readDone,
                   entries, asked, unpub, onOld, foreign, noHeld, ph2Head,
                   revOnPh2>>

(* Where a process may take up a run another process started, it goes on  *)
(* from the step the run had reached, without the held store that died    *)
(* with the run's process.                                                *)
TakeUp(p) ==
    /\ ~InProcess
    /\ dead /\ orphan.pc \in {"entry", "push", "open", "ask"}
    /\ run[p].pc = "idle"
    /\ run' = [run EXCEPT ![p] = [orphan EXCEPT !.held = FALSE]]
    /\ claim' = p /\ dead' = FALSE /\ orphan' = NoRun /\ foreign' = TRUE
    /\ UNCHANGED <<runs, kills, giveUps, reviews, cr, appr, approvals,
                   published, prOpen, prBr, head, pushedBr, pushed, readDone,
                   entries, asked, unpub, onOld, noHeld, ph2Head, revOnPh2>>

(* The late request: taking no claim, ask for review of the head where an *)
(* entry names it, nobody was asked for it, and no change request or      *)
(* current approval is pending.                                           *)
Late ==
    /\ LateRequest /\ prOpen /\ claim = None /\ ~appr /\ ~cr
    /\ head \in entries /\ head \notin asked
    /\ asked' = asked \cup {head}
    /\ UNCHANGED <<claim, dead, run, orphan, runs, kills, giveUps, reviews,
                   cr, appr, approvals, published, prOpen, prBr, head,
                   pushedBr, pushed, readDone, entries, unpub, onOld, foreign,
                   noHeld, ph2Head, revOnPh2>>

Review ==
    /\ prOpen /\ ~cr /\ reviews < MaxReviews
    /\ cr' = TRUE /\ reviews' = reviews + 1
    /\ UNCHANGED <<claim, dead, run, orphan, runs, kills, giveUps, appr,
                   approvals, published, prOpen, prBr, head, pushedBr, pushed,
                   readDone, entries, asked, unpub, onOld, foreign, noHeld,
                   ph2Head, revOnPh2>>

(* A person approves the open pull request while phase two has not        *)
(* published.                                                             *)
Approve ==
    /\ prOpen /\ ~appr /\ ~published /\ approvals < MaxApprovals
    /\ appr' = TRUE /\ approvals' = approvals + 1
    /\ UNCHANGED <<claim, dead, run, orphan, runs, kills, giveUps, reviews,
                   cr, published, prOpen, prBr, head, pushedBr, pushed,
                   readDone, entries, asked, unpub, onOld, foreign, noHeld,
                   ph2Head, revOnPh2>>

Step(p) == Work(p) \/ Read(p) \/ Entry(p) \/ Push(p) \/ Open(p) \/ Ask(p)

Next ==
    \/ \E p \in Procs : Start(p) \/ Step(p) \/ GiveUp(p) \/ Kill(p) \/ TakeUp(p)
    \/ Free \/ Late \/ Review \/ Approve

Fairness ==
    /\ \A p \in Procs : WF_vars(Step(p)) /\ WF_vars(Start(p))
    /\ WF_vars(Free) /\ WF_vars(Late)

Spec == Init /\ [][Next]_vars
LiveSpec == Spec /\ Fairness

Symmetry == Permutations(Procs)

TypeOK ==
    /\ claim \in Procs \cup {None} /\ dead \in BOOLEAN
    /\ appr \in BOOLEAN /\ published \in BOOLEAN
    /\ \A p \in Procs : run[p].pc \in Steps
    /\ orphan.pc \in Steps
    /\ pushed \subseteq Runs /\ pushedBr \subseteq Branches
    /\ readDone \subseteq Runs /\ entries \subseteq Runs /\ asked \subseteq Runs

(* *The worker's work is pushed after its read*: no commit reaches the     *)
(* code host before its read is recorded.                                 *)
PushedOnlyAfterRead == pushed \subseteq readDone

(* *A first run starts a fresh branch where a pushed branch has no pull   *)
(* request*: no run with no pull request open pushes onto a branch that   *)
(* an earlier run pushed.                                                 *)
NoWorkOnOldBranch == ~onOld

(* *A run that ends without publishing is started over*: a run that ended *)
(* without publishing pushed nothing.                                     *)
UnpublishedPushedNothing == unpub \cap pushed = {}

(* *A two-phase run ends in the process that started it* and *The held    *)
(* store lives only in the run's process*: nothing a run publishes from   *)
(* its held store is published by a process that no longer has it. With  *)
(* InProcess FALSE the run taken up elsewhere publishes without it.       *)
PublishedWithHeldTexts == ~noHeld

(* *A request for review that could not be made is made on a later        *)
(* cycle*: the open pull request's head comes to be a commit review was   *)
(* requested for, whichever process asks. Where a change request or an    *)
(* approval is pending, the run answering it asks for review, and no late *)
(* request is made. So the property leaves out the states where one is    *)
(* pending and the model's runs are used up, since no run is left to      *)
(* answer it.                                                             *)
HeadIsAsked ==
    <>[]((prOpen /\ ~((cr \/ appr) /\ runs = MaxRuns)) => head \in asked)

(* *An artifact is at phase one until phase two has published on it* and  *)
(* *An approval stays current through its own phase two's commits*: an    *)
(* approval leads to phase two's publishing, unless a                     *)
(* change request outweighs it or the runs the model allows are used up.  *)
(* With ApprovalOutlivesOwnPush FALSE, a phase two killed between its     *)
(* push and its last step leaves the approval spent and nothing           *)
(* published.                                                             *)
ApprovalLeadsToPublish == appr ~> (published \/ cr \/ runs = MaxRuns)

(* *A change request on a head holding phase two's commits is answered by *)
(* phase two*: while phase two has not published, no phase-one revision   *)
(* starts on an open pull request that holds a phase two's pushed commit. *)
(* With ChangeRequestGetsPhaseTwo FALSE, a change request after a phase   *)
(* two killed after its push starts such a revision.                      *)
NoPhaseOneRevisionOverPhaseTwoCommit == ~revOnPh2
=============================================================================
