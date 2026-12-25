---------------------------- MODULE RunLifecycle ----------------------------
(***************************************************************************)
(* A model of two-phase runs on one item, each run worked from its worker *)
(* to its review request in the process that claimed the item. Two        *)
(* processes may serve the role, and the model lets both run at once,     *)
(* though #242 allows only one process to serve a role at a time; running *)
(* both is a deliberate over-approximation. A run's steps are: its        *)
(* worker, whose commit stays in the run's tree; the read, with its fix   *)
(* round folded in; the run record, which the model calls the entry; one  *)
(* push; opening the pull request where none is open; and the review      *)
(* request, after which the run releases the claim.                       *)
(*                                                                         *)
(* A process can be killed between any two steps. The killed run's claim  *)
(* stays held until it is freed, which stands for `role-process`'s        *)
(* adoption of a dead process's claims. A read the budget refuses for     *)
(* longer than the run waits is a give-up: the run ends without           *)
(* publishing and releases its claim. The write of the entry can fail     *)
(* too, and the run then ends without publishing. A run on the open pull  *)
(* request can lose its claim to another party after its worker ended:    *)
(* its commit then goes onto the branch, read or not, after its entry,    *)
(* and nobody is asked for review; the model leaves out the deferral that *)
(* follows. After any of these ends, either process may start a new run   *)
(* on the item. A run on an open pull request is a revision, started by a *)
(* change request, or a phase two, started by an approval while phase two *)
(* has not published; a run on a head a phase two pushed is counted as a  *)
(* phase two too. With no pull request open, a run is a first run. The    *)
(* entry, written before the push, names the run's commit and whether the *)
(* run is a phase two. Phase two has published once the pull request's    *)
(* head is a commit a phase two's entry names, or once the phase two's    *)
(* last step is done. The model has no commits but runs' commits, and     *)
(* every run after a phase two's push is counted as a phase two, so the   *)
(* head stays a commit a phase two's entry names; that stands for the     *)
(* spec's branch holding such a commit. Phase two's last step is the      *)
(* review request, made together with its rewrite of the title, the body  *)
(* and the linkage (the tracker's closing reference to the item) and the  *)
(* log line, separate from the entry, recording that phase two has        *)
(* published. So after a phase two is killed between its push and that    *)
(* last step, no phase two starts again. Any process, taking no claim,    *)
(* finishes late where the pull request's head is a commit an entry       *)
(* names: it asks for review where nobody was asked for that commit, and  *)
(* for a phase two it makes the rewrite and logs that phase two has       *)
(* published, from the texts the entry holds.                             *)
(*                                                                         *)
(* Left out of the model:                                                 *)
(* - the texts a run holds and how a flagged run's are decided; the model *)
(*   keeps only whether a run that publishes still has its held store.    *)
(* - phase two's archive step, which runs before the push as the read     *)
(*   does.                                                                *)
(* - a step's call refused after the read, since only a refused read is   *)
(*   modelled.                                                            *)
(* - a stop and a handoff as ends of their own; the model treats each as  *)
(*   a kill or a give-up, which requests no review.                       *)
(* - a claim lost on a first run, whose work the spec offers as a draft.  *)
(* - the error spec-check's script finds in a change, after which the     *)
(*   worker's commit is pushed unread and the item waits for a person.    *)
(* - commits a person pushes, and merges of the base, onto the artifact's *)
(*   head.                                                                *)
(* - a pull request merged or closed while a run works on it, after which *)
(*   the run pushes nothing.                                              *)
(* - follow-up issues and their link commit, made after the push.         *)
(* - a failed write of a lost claim's entry, after which nothing is       *)
(*   pushed; and a revision's lost claim writing no entry, where the      *)
(*   model writes one for every run that loses its claim; that adds      *)
(*   behaviours and hides none, since a revision's entry never marks a    *)
(*   head past phase one, and the late finish skips a lost claim's head.  *)
(* - a phase two on a head that already holds its archive, and a phase   *)
(*   two that implements nothing, even where a person pushed an           *)
(*   implementation onto the branch.                                      *)
(* - the reply to an approval of a phase-one artifact whose changes hold  *)
(*   paths outside its specification.                                     *)
(* - a flagged run, which answers an approval with its handoff alone, and *)
(*   the hold on its item.                                                *)
(* - the handoff after repeated unfinished ends (a read that sent no      *)
(*   report, a run record that could not be written). The model allows    *)
(*   fewer of them than the default threshold, so it never reaches it.    *)
(* - mentions.                                                            *)
(*                                                                         *)
(* The model keeps a change request current after a run meant to answer   *)
(* it was killed after its push, though in the spec that push ends the    *)
(* change request and the late finish posts the reply; so the model       *)
(* explores more runs than the spec allows. The model does not track      *)
(* which review a run answers. The late finish waits while a change       *)
(* request is current, though in the spec the late finish comes before    *)
(* any run starts. The run's review request in the model also clears a    *)
(* change request submitted after the run's push, which in the spec       *)
(* starts another run. The model still reaches each such run, through a   *)
(* change request submitted after the review request.                     *)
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
    MaxEntryFails,   \* writes of an entry that fail
    MaxLosses,       \* claims lost to another party after the worker ended
    MaxReviews,      \* change requests a person submits
    MaxApprovals,    \* approvals a person submits
    PushAfterRead,   \* the worker's commit is pushed only after its read
    FreshBranch,     \* a first run starts a branch no earlier run pushed
    InProcess,       \* no process takes up a run another process started
    NothingOnGiveUp, \* a run that ends without publishing pushes nothing
    EntryFirst,      \* the entry is written before the push
    EntryMustLand,   \* a run whose entry write fails pushes nothing
    LateRequest,     \* a later cycle finishes from the entry, asks for review
    LostClaimEntry   \* a lost claim's run writes its entry before its push

ASSUME MaxRuns \in Nat /\ MaxKills \in Nat /\ MaxGiveUps \in Nat
       /\ MaxEntryFails \in Nat /\ MaxLosses \in Nat /\ MaxReviews \in Nat
       /\ MaxApprovals \in Nat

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
    runs, kills, giveUps, entryFails, losses,
    reviews,    \* change requests submitted; approvals are counted apart
    cr,         \* an unanswered change request on the open pull request
    appr,       \* a current, unanswered approval on the open pull request
    approvals,
    published,  \* the log records that phase two has published
    ph2Runs,    \* runs started as a phase two
    wrongPhase, \* a run started as phase one on a head a phase two pushed,
                \* told from ph2Runs, so a head no entry names counts too
    prOpen, prBr, head,
    pushedBr,   \* branches some run pushed
    pushed,     \* commits pushed; a run's commit is its id
    readDone,   \* commits whose read is recorded
    entries,    \* commits an entry names
    ph2Entries, \* commits a phase two's entry names
    asked,      \* commits review was requested for
    lost,       \* commits pushed after a lost claim, with no review asked
    unpub,      \* runs that ended without publishing
    onOld,      \* a first run pushed onto a branch pushed before it started
    foreign,    \* a run was taken up by a process that did not start it
    noHeld      \* a run published without the texts its held store kept

vars == <<claim, dead, run, orphan, runs, kills, giveUps, entryFails, losses,
          reviews, cr, appr, approvals, published, ph2Runs, wrongPhase, prOpen,
          prBr, head, pushedBr, pushed, readDone, entries, ph2Entries, asked,
          lost, unpub, onOld, foreign, noHeld>>

Init ==
    /\ claim = None /\ dead = FALSE
    /\ run = [p \in Procs |-> NoRun] /\ orphan = NoRun
    /\ runs = 0 /\ kills = 0 /\ giveUps = 0 /\ entryFails = 0 /\ losses = 0
    /\ reviews = 0
    /\ cr = FALSE /\ appr = FALSE /\ approvals = 0 /\ published = FALSE
    /\ ph2Runs = {} /\ wrongPhase = FALSE
    /\ prOpen = FALSE /\ prBr = 0 /\ head = 0
    /\ pushedBr = {} /\ pushed = {} /\ readDone = {} /\ entries = {}
    /\ ph2Entries = {}
    /\ asked = {} /\ lost = {} /\ unpub = {} /\ onOld = FALSE /\ foreign = FALSE
    /\ noHeld = FALSE

Max(S) == CHOOSE x \in S : \A y \in S : y <= x

(* Phase two has published: the head is a commit a phase two's entry      *)
(* names, or the log says so.                                             *)
Ph2 == published \/ (prOpen /\ head \in ph2Entries)

(* A run starts where nobody holds the claim and there is work: no pull    *)
(* request open, or on the open one an unanswered change request, or a    *)
(* current approval while phase two has not published. A change request   *)
(* outweighs an approval. A run on a head a phase two pushed is past      *)
(* phase one: it answers a change request as a revision at phase two,     *)
(* and the model counts it among the phase twos.                          *)
Start(p) ==
    /\ claim = None /\ run[p].pc = "idle" /\ runs < MaxRuns
    /\ ~prOpen \/ cr \/ (appr /\ ~Ph2)
    /\ LET n == runs + 1
           two == prOpen /\ (Ph2 \/ (appr /\ ~cr))
           b == IF prOpen THEN prBr
                ELSE IF FreshBranch \/ pushedBr = {} THEN n
                ELSE Max(pushedBr)
       IN /\ run' = [run EXCEPT ![p] = [pc |-> "work", rid |-> n, br |-> b,
                                        before |-> pushedBr, held |-> TRUE,
                                        ph2 |-> two]]
          /\ ph2Runs' = IF two THEN ph2Runs \cup {n} ELSE ph2Runs
          /\ wrongPhase' = (wrongPhase \/ (prOpen /\ head \in ph2Runs /\ ~two))
    /\ claim' = p /\ runs' = runs + 1
    /\ UNCHANGED <<dead, orphan, kills, giveUps, entryFails, reviews, cr, appr,
                   approvals, published, prOpen, prBr, head, pushedBr, pushed,
                   readDone, entries, ph2Entries, asked, unpub, onOld, foreign,
                   noHeld, losses, lost>>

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
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, appr, approvals, published, ph2Runs,
                   wrongPhase, prOpen, prBr, readDone, entries, ph2Entries,
                   asked, unpub, foreign, noHeld, losses, lost>>

Read(p) ==
    /\ run[p].pc = "read"
    /\ readDone' = readDone \cup {run[p].rid}
    /\ run' = [run EXCEPT ![p].pc = "entry"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, appr, approvals, published, ph2Runs,
                   wrongPhase, prOpen, prBr, head, pushedBr, pushed, entries,
                   ph2Entries, asked, unpub, onOld, foreign, noHeld,
                   losses, lost>>

(* The read is refused for longer than the run waits: the run ends without *)
(* publishing and releases its claim.                                      *)
GiveUp(p) ==
    /\ run[p].pc = "read" /\ giveUps < MaxGiveUps
    /\ giveUps' = giveUps + 1
    /\ unpub' = unpub \cup {run[p].rid}
    /\ IF NothingOnGiveUp THEN UNCHANGED <<pushed, pushedBr, head, onOld>>
       ELSE PushVars(run[p])
    /\ run' = [run EXCEPT ![p] = NoRun] /\ claim' = None
    /\ UNCHANGED <<dead, orphan, runs, kills, entryFails, reviews, cr, appr,
                   approvals, published, ph2Runs, wrongPhase, prOpen, prBr,
                   readDone, entries, ph2Entries, asked, foreign, noHeld,
                   losses, lost>>

(* With EntryFirst TRUE, the entry names the run's commit, and whether   *)
(* the run is a phase two.                                                *)
Entry(p) ==
    /\ run[p].pc = "entry"
    /\ entries' = IF EntryFirst THEN entries \cup {run[p].rid} ELSE entries
    /\ ph2Entries' = IF EntryFirst /\ run[p].ph2
                     THEN ph2Entries \cup {run[p].rid} ELSE ph2Entries
    /\ run' = [run EXCEPT ![p].pc = "push"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, appr, approvals, published, ph2Runs,
                   wrongPhase, prOpen, prBr, head, pushedBr, pushed, readDone,
                   asked, unpub, onOld, foreign, noHeld, losses, lost>>

(* The entry's write fails: the run ends without publishing and releases  *)
(* its claim, or, with EntryMustLand FALSE, pushes without its entry.     *)
EntryFail(p) ==
    /\ run[p].pc = "entry" /\ EntryFirst /\ entryFails < MaxEntryFails
    /\ entryFails' = entryFails + 1
    /\ IF EntryMustLand
       THEN /\ unpub' = unpub \cup {run[p].rid}
            /\ run' = [run EXCEPT ![p] = NoRun] /\ claim' = None
       ELSE /\ run' = [run EXCEPT ![p].pc = "push"]
            /\ UNCHANGED <<unpub, claim>>
    /\ UNCHANGED <<dead, orphan, runs, kills, giveUps, reviews, cr, appr,
                   approvals, published, ph2Runs, wrongPhase, prOpen, prBr,
                   head, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, onOld, foreign, noHeld, losses, lost>>

(* The push ends any current approval, since a commit leaves no earlier  *)
(* review current. The model keeps a change request current until the     *)
(* review request, as the opening comment says.                           *)
Push(p) ==
    /\ run[p].pc = "push"
    /\ PushVars(run[p])
    /\ appr' = FALSE
    /\ run' = [run EXCEPT ![p].pc = IF prOpen /\ prBr = run[p].br
                                    THEN "ask" ELSE "open"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, approvals, published, ph2Runs, wrongPhase,
                   prOpen, prBr, readDone, entries, ph2Entries, asked, unpub,
                   foreign, noHeld, losses, lost>>

(* Opening the pull request publishes the run's body, written from its     *)
(* held store.                                                             *)
Open(p) ==
    /\ run[p].pc = "open"
    /\ prOpen' = TRUE /\ prBr' = run[p].br /\ head' = run[p].rid
    /\ noHeld' = (noHeld \/ ~run[p].held)
    /\ run' = [run EXCEPT ![p].pc = "ask"]
    /\ UNCHANGED <<claim, dead, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, appr, approvals, published, ph2Runs,
                   wrongPhase, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, unpub, onOld, foreign, losses, lost>>

(* The review request, with the reply that answers the change request     *)
(* and, for a phase two, phase two's rewrite of the title, body and       *)
(* linkage, written from the held store; the run then releases its claim. *)
(* The review request logs the entry too, which is the only entry where    *)
(* EntryFirst is FALSE.                                                    *)
Ask(p) ==
    /\ run[p].pc = "ask"
    /\ asked' = asked \cup {run[p].rid}
    /\ entries' = entries \cup {run[p].rid}
    /\ ph2Entries' = IF run[p].ph2 THEN ph2Entries \cup {run[p].rid}
                     ELSE ph2Entries
    /\ noHeld' = (noHeld \/ ~run[p].held)
    /\ cr' = FALSE
    /\ appr' = IF run[p].ph2 THEN FALSE ELSE appr
    /\ published' = (published \/ run[p].ph2)
    /\ run' = [run EXCEPT ![p] = NoRun] /\ claim' = None
    /\ UNCHANGED <<dead, orphan, runs, kills, giveUps, entryFails, reviews,
                   approvals, ph2Runs, wrongPhase, prOpen, prBr, head,
                   pushedBr, pushed, readDone, unpub, onOld, foreign,
                   losses, lost>>

(* The claim is lost to another party after the worker ended, on the open *)
(* pull request's branch: the run's commit goes onto that branch, read or *)
(* not, with no review requested, and the run ends. With LostClaimEntry   *)
(* and EntryFirst TRUE the run first writes its entry, which names the    *)
(* commit and whether the run is a phase two. The model frees the claim   *)
(* at once, so it leaves out the time the other party holds it and the    *)
(* deferral the lost claim's message puts on the item.                    *)
LoseClaim(p) ==
    /\ run[p].pc \in {"read", "entry"} /\ losses < MaxLosses
    /\ prOpen /\ prBr = run[p].br
    /\ losses' = losses + 1
    /\ entries' = IF LostClaimEntry /\ EntryFirst
                  THEN entries \cup {run[p].rid} ELSE entries
    /\ ph2Entries' = IF LostClaimEntry /\ EntryFirst /\ run[p].ph2
                     THEN ph2Entries \cup {run[p].rid} ELSE ph2Entries
    /\ PushVars(run[p])
    /\ lost' = lost \cup {run[p].rid}
    /\ appr' = FALSE
    /\ run' = [run EXCEPT ![p] = NoRun] /\ claim' = None
    /\ UNCHANGED <<dead, orphan, runs, kills, giveUps, entryFails, reviews, cr,
                   approvals, published, ph2Runs, wrongPhase, prOpen, prBr,
                   readDone, asked, unpub, foreign, noHeld>>

(* A kill ends the process's run; its held store, the process's memory,    *)
(* ends with it. The claim stays held until it is freed.                  *)
Kill(p) ==
    /\ run[p].pc # "idle" /\ kills < MaxKills
    /\ kills' = kills + 1
    /\ orphan' = run[p]
    /\ run' = [run EXCEPT ![p] = NoRun]
    /\ dead' = TRUE
    /\ UNCHANGED <<claim, runs, giveUps, entryFails, reviews, cr, appr,
                   approvals, published, ph2Runs, wrongPhase, prOpen, prBr,
                   head, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, unpub, onOld, foreign, noHeld, losses, lost>>

(* `role-process`'s adoption frees a dead process's claim.                 *)
Free ==
    /\ dead /\ claim # None
    /\ claim' = None /\ dead' = FALSE /\ orphan' = NoRun
    /\ UNCHANGED <<run, runs, kills, giveUps, entryFails, reviews, cr, appr,
                   approvals, published, ph2Runs, wrongPhase, prOpen, prBr,
                   head, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, unpub, onOld, foreign, noHeld, losses, lost>>

(* Where a process may take up a run another process started, it goes on  *)
(* from the step the run had reached, without the held store that died    *)
(* with the run's process.                                                *)
TakeUp(p) ==
    /\ ~InProcess
    /\ dead /\ orphan.pc \in {"entry", "push", "open", "ask"}
    /\ run[p].pc = "idle"
    /\ run' = [run EXCEPT ![p] = [orphan EXCEPT !.held = FALSE]]
    /\ claim' = p /\ dead' = FALSE /\ orphan' = NoRun /\ foreign' = TRUE
    /\ UNCHANGED <<runs, kills, giveUps, entryFails, reviews, cr, appr,
                   approvals, published, ph2Runs, wrongPhase, prOpen, prBr,
                   head, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, unpub, onOld, noHeld, losses, lost>>

(* The late finish, taking no claim, where an entry names the head and no *)
(* change request or current approval is pending: ask for review where    *)
(* nobody was asked for the head, and, where a phase two's entry names    *)
(* it, make the rewrite from the entry and log that phase two published.  *)
(* A head pushed after a lost claim is left out: its entry asks nobody,   *)
(* and the only write it leaves for later, its follow-up issues, is not   *)
(* in the model.                                                          *)
Late ==
    /\ LateRequest /\ prOpen /\ claim = None /\ ~appr /\ ~cr
    /\ head \in entries /\ head \notin lost
    /\ head \notin asked \/ (head \in ph2Entries /\ ~published)
    /\ asked' = asked \cup {head}
    /\ published' = (published \/ head \in ph2Entries)
    /\ UNCHANGED <<claim, dead, run, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, appr, approvals, ph2Runs, wrongPhase, prOpen,
                   prBr, head, pushedBr, pushed, readDone, entries, ph2Entries,
                   unpub, onOld, foreign, noHeld, losses, lost>>

Review ==
    /\ prOpen /\ ~cr /\ reviews < MaxReviews
    /\ cr' = TRUE /\ reviews' = reviews + 1
    /\ UNCHANGED <<claim, dead, run, orphan, runs, kills, giveUps, entryFails,
                   appr, approvals, published, ph2Runs, wrongPhase, prOpen,
                   prBr, head, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, unpub, onOld, foreign, noHeld, losses, lost>>

(* A person approves the open pull request while phase two has not        *)
(* published.                                                             *)
Approve ==
    /\ prOpen /\ ~appr /\ ~Ph2 /\ approvals < MaxApprovals
    /\ appr' = TRUE /\ approvals' = approvals + 1
    /\ UNCHANGED <<claim, dead, run, orphan, runs, kills, giveUps, entryFails,
                   reviews, cr, published, ph2Runs, wrongPhase, prOpen, prBr,
                   head, pushedBr, pushed, readDone, entries, ph2Entries,
                   asked, unpub, onOld, foreign, noHeld, losses, lost>>

Step(p) == Work(p) \/ Read(p) \/ Entry(p) \/ Push(p) \/ Open(p) \/ Ask(p)

Next ==
    \/ \E p \in Procs : Start(p) \/ Step(p) \/ GiveUp(p) \/ EntryFail(p)
                        \/ LoseClaim(p) \/ Kill(p) \/ TakeUp(p)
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
(* A commit pushed after a lost claim is the exception, as `task-        *)
(* execution`'s lost-claim rules have it.                                 *)
PushedOnlyAfterRead == (pushed \ lost) \subseteq readDone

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
(* answer it. A head pushed after a lost claim waits for a person, so     *)
(* nobody is asked for it.                                                *)
HeadIsAsked ==
    <>[]((prOpen /\ ~((cr \/ appr) /\ runs = MaxRuns))
         => head \in asked \cup lost)

(* *An artifact is at phase one until phase two has published on it* and  *)
(* *A later cycle finishes the writes a run left after its push*: an      *)
(* approval leads to phase two's publishing, unless a change request      *)
(* outweighs it or the runs the model allows are used up. A phase two     *)
(* that lost its claim leaves the head past phase one instead, and its    *)
(* title and body wait for a revision a person's review starts. With      *)
(* EntryFirst or EntryMustLand FALSE, a phase two killed between its push *)
(* and its last step leaves no entry to finish from, and nothing          *)
(* published.                                                             *)
ApprovalLeadsToPublish ==
    appr ~> (published \/ (head \in lost /\ Ph2) \/ cr \/ runs = MaxRuns)

(* *A run logs its record before its push, and a failed write publishes  *)
(* nothing* and *A phase two that loses its claim logs its record before  *)
(* its commit*: no run starts as phase one on a head a phase two pushed.  *)
(* Without the entry, a killed phase two's head is not known to be past   *)
(* phase one.                                                             *)
(* With EntryFirst or EntryMustLand FALSE, a change request after a phase *)
(* two killed after its push starts a phase-one revision on that head;    *)
(* with LostClaimEntry FALSE, a change request after a phase two that     *)
(* lost its claim starts one.                                             *)
NoPhaseOneRunOnPhaseTwoCommit == ~wrongPhase
=============================================================================
