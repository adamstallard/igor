---------------------------- MODULE RunLifecycle ----------------------------
(***************************************************************************)
(* A model of the lifecycle table in this change's design.md: the record  *)
(* of a two-phase run on one item, written by the run's own process, by a *)
(* later cycle that finishes it, and by a run that starts it over. The    *)
(* model lets any process finish a run, which allows more than the rule  *)
(* that only the record's holder does, and so still covers it. A run is in "pre" until its push, then "pushed"  *)
(* while its own process works it, "waiting" while nobody holds the claim *)
(* and steps are owed, "finishing" while a later cycle works it, and      *)
(* "closed" once the entry that closes its record is written. A run that  *)
(* ends before its push is "ended".                                       *)
(*                                                                         *)
(* The events are the table's: the last step, a failed write of the       *)
(* closing entry, a failed write to the held store before the push, a     *)
(* kill before or after the push, a follow-up file's handoff, a lost      *)
(* claim, flagged or not, and the loss of the held store's entry while    *)
(* the run waits. A person's stop, which posts nothing, and a removed     *)
(* seat file, whose handoff the model does not track, move a run to       *)
(* "waiting" as a kill does, so the kill stands for all three. Left out:  *)
(* a record's write refused before the push, which TwoPhaseFinish.tla     *)
(* checks, and one that fails after its last try, left out because it    *)
(* would only repeat FailBeforePush without the occurrence; a failed      *)
(* write into the held store after the push, which changes no state; a    *)
(* handoff while a read is due, which moves a run to "waiting" as a kill  *)
(* does; and the test write that closes a record under the stop on        *)
(* refused state-branch writes.                                           *)
(*                                                                         *)
(* A run's pull request is either open when it starts (pr) or opened only *)
(* as it ends, as for a first run or a build on a fresh branch. A         *)
(* deferral holds the item back for the rest of a behaviour, since        *)
(* nothing in the model answers it. FollowUpHandoff stands for the drafts *)
(* handoff as well; where it closes the record, it posts and closes in    *)
(* one step, so a failed closing entry of such a handoff, and the waiting *)
(* run that then owes only the handoff, are left out. Also left out,      *)
(* after the push: #216's rules for a flagged run, save at a lost claim;  *)
(* the reads; the texts a run publishes, its description, reply and body  *)
(* among them; a failed row the run adds to its record; and a model step  *)
(* that stops on a question. Left out before the push: a lost claim, a    *)
(* removed seat file, a step that refuses a text or that the budget gate  *)
(* refuses, and a second work's refused text. TwoPhaseFinish.tla checks   *)
(* the steps between the push and the closing entry.                      *)
(*                                                                         *)
(* Each rule is a constant, TRUE in the change as specified. Each         *)
(* configuration under negative/lifecycle/ sets one FALSE, and TLC must   *)
(* then find a violation, which shows that the rule is needed.            *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
    Procs,                \* processes of the role, as model values
    None,                 \* no process, as a model value
    MaxRuns,              \* runs that may start on the item, start-overs included
    MaxKills,             \* kills, stops, removed seat files and lost claims together
    MaxFaults,            \* failed writes and lost held entries together
    OccurrenceNotBreaker, \* a failed held-store write is an occurrence of the
                          \* state-directory condition, not a failure
                          \* #173's pre-worker breaker counts, and defers
                          \* nothing; FALSE has it defer the item, as that
                          \* breaker would
    KeepOpenWithPR,       \* a follow-up file's handoff with a pull request open
                          \* leaves the record open, and the run goes on
    FreshBranch,          \* a first run, or a start-over with no pull request
                          \* open, starts a fresh branch
    WriteOnce,            \* a finish makes no held write the run already made
    UnopenedInFlight      \* an unopened branch with an open record is work in
                          \* flight, so no new run starts on its item

Runs == 1..MaxRuns
States == {"none", "pre", "pushed", "waiting", "finishing", "closed", "ended"}
Active == {"pre", "pushed", "finishing"}
Open == {"pushed", "waiting", "finishing"}

VARIABLES
    claim,    \* the process holding the item's claim, or None
    runs,     \* runs started so far
    st,       \* each run's state
    pr,       \* TRUE where the run's pull request was open when it started
    br,       \* each run's branch, by number
    branches, \* branches made so far
    prOpen,   \* the item's pull request is open
    prBr,     \* that pull request's branch
    lastBr,   \* the branch of the latest run with no pull request open
    oldOf,    \* for a start-over, the run it starts over, else 0
    held,     \* TRUE where the held store keeps the run's entry
    writes,   \* times the run's held writes were made
    reviewed, \* TRUE where the run's review request was made
    lost,     \* TRUE where the run lost its claim
    handed,   \* TRUE where the run posted a follow-up file's handoff
    dead,     \* branches whose run's record closed with no pull request open
    onDead,   \* TRUE once a run pushed onto such a branch
    retry,    \* TRUE where a handoff said the item will be tried again
    deferred, \* the item is set down or deferred
    count,    \* occurrences under the state-directory cure key; no invariant
              \* reads it, it shows where a failure goes
    kills, faults

vars == <<claim, runs, st, pr, br, branches, prOpen, prBr, lastBr, oldOf, held,
          writes, reviewed, lost, handed, dead, onDead, retry, deferred, count,
          kills, faults>>

Init ==
    /\ claim = None
    /\ runs = 0
    /\ st = [n \in Runs |-> "none"]
    /\ pr = [n \in Runs |-> FALSE]
    /\ br = [n \in Runs |-> 0]
    /\ branches = 0
    /\ prOpen = FALSE
    /\ prBr = 0
    /\ lastBr = 0
    /\ oldOf = [n \in Runs |-> 0]
    /\ held = [n \in Runs |-> FALSE]
    /\ writes = [n \in Runs |-> 0]
    /\ reviewed = [n \in Runs |-> FALSE]
    /\ lost = [n \in Runs |-> FALSE]
    /\ handed = [n \in Runs |-> FALSE]
    /\ dead = {}
    /\ onDead = FALSE
    /\ retry = FALSE
    /\ deferred = FALSE
    /\ count = 0
    /\ kills = 0
    /\ faults = 0

(* A run is superseded while a start-over of it is under way. The entry   *)
(* that closes the start-over's record closes the old record too, and     *)
(* every record the old one was started over for.                         *)
Superseded(n) ==
    \E m \in Runs : oldOf[m] = n /\ st[m] \in {"pre", "pushed", "waiting", "finishing"}

(* The held writes, made once where WriteOnce holds.                      *)
Wrote(n) == IF WriteOnce /\ writes[n] > 0 THEN writes
            ELSE [writes EXCEPT ![n] = @ + 1]

(* A new run's branch: the pull request's where one is open; else a fresh *)
(* branch, or, without FreshBranch, the last one a run without a pull     *)
(* request used.                                                          *)
NewRun(n, p, isPr, old) ==
    /\ runs' = n
    /\ st' = [st EXCEPT ![n] = "pre"]
    /\ pr' = [pr EXCEPT ![n] = isPr]
    /\ IF isPr
         THEN /\ br' = [br EXCEPT ![n] = prBr]
              /\ UNCHANGED <<branches, lastBr>>
         ELSE IF FreshBranch \/ lastBr = 0
           THEN /\ branches' = branches + 1
                /\ br' = [br EXCEPT ![n] = branches + 1]
                /\ lastBr' = branches + 1
           ELSE /\ br' = [br EXCEPT ![n] = lastBr]
                /\ UNCHANGED <<branches, lastBr>>
    /\ oldOf' = [oldOf EXCEPT ![n] = old]
    /\ claim' = p

(* A pull request is open on the run's branch now: from its start, or     *)
(* opened since.                                                          *)
PrNow(n) == pr[n] \/ (prOpen /\ prBr = br[n])

(* Triage takes the item for a new run. A run whose record is open blocks *)
(* it: always where a pull request is open on its branch now, and with    *)
(* its branch unopened only where UnopenedInFlight holds.                 *)
Start(p) ==
    /\ runs < MaxRuns
    /\ claim = None
    /\ ~deferred
    /\ \A n \in Runs : st[n] \notin Active
    /\ \A n \in Runs : st[n] \in Open => (~PrNow(n) /\ ~UnopenedInFlight)
    /\ NewRun(runs + 1, p, prOpen, 0)
    /\ UNCHANGED <<prOpen, prBr, held, writes, reviewed, lost, handed, dead,
                   onDead, retry, deferred, count, kills, faults>>

(* The transcript's write to the held store fails before the push: the    *)
(* run pushes nothing, posts a handoff saying the item will be tried      *)
(* again, and keeps no entry. The writes it makes of what it held are not *)
(* tracked.                                                               *)
FailBeforePush(n) ==
    /\ st[n] = "pre"
    /\ faults < MaxFaults
    /\ faults' = faults + 1
    /\ st' = [st EXCEPT ![n] = "ended"]
    /\ claim' = None
    /\ retry' = TRUE
    /\ IF OccurrenceNotBreaker
         THEN /\ count' = count + 1
              /\ UNCHANGED deferred
         ELSE /\ deferred' = TRUE
              /\ UNCHANGED count
    /\ UNCHANGED <<runs, pr, br, branches, prOpen, prBr, lastBr, oldOf, held,
                   writes, reviewed, lost, handed, dead, onDead, kills>>

(* A kill between the record and the push: nothing is pushed. The model  *)
(* ends the run at once; in the system the next cycle closes its record   *)
(* and deletes its entry.                                                 *)
KillBeforePush(n) ==
    /\ st[n] = "pre"
    /\ kills < MaxKills
    /\ kills' = kills + 1
    /\ st' = [st EXCEPT ![n] = "ended"]
    /\ claim' = None
    /\ UNCHANGED <<runs, pr, br, branches, prOpen, prBr, lastBr, oldOf, held,
                   writes, reviewed, lost, handed, dead, onDead, retry,
                   deferred, count, faults>>

Push(n) ==
    /\ st[n] = "pre"
    /\ st' = [st EXCEPT ![n] = "pushed"]
    /\ held' = [held EXCEPT ![n] = TRUE]
    /\ onDead' = (onDead \/ br[n] \in dead)
    /\ UNCHANGED <<claim, runs, pr, br, branches, prOpen, prBr, lastBr, oldOf,
                   writes, reviewed, lost, handed, dead, retry, deferred, count,
                   kills, faults>>

(* Closing a run's record, and every record it was started over for: each *)
(* entry leaves the held store, and a branch left with no pull request    *)
(* open is dead. `opened` is TRUE where the closing step opened one on    *)
(* the run's branch.                                                      *)
RECURSIVE Chain(_)
Chain(n) == IF oldOf[n] = 0 THEN {n} ELSE {n} \cup Chain(oldOf[n])
Closing(n) == Chain(n)
Left(n, opened) ==
    {br[m] : m \in {k \in Closing(n) : ~PrNow(k) /\ ~(opened /\ br[k] = br[n])}}
CloseRun(n, opened) ==
    /\ st' = [m \in Runs |-> IF m \in Closing(n) THEN "closed" ELSE st[m]]
    /\ held' = [m \in Runs |-> IF m \in Closing(n) THEN FALSE ELSE held[m]]
    /\ dead' = dead \cup Left(n, opened)

(* The last step: the review request, whose entry closes the record and   *)
(* the record of the run this one starts over.                            *)
LastStep(n) ==
    /\ st[n] \in {"pushed", "finishing"}
    /\ writes' = Wrote(n)
    /\ reviewed' = [m \in Runs |-> IF m \in Chain(n) THEN TRUE ELSE reviewed[m]]
    /\ CloseRun(n, TRUE)
    /\ prOpen' = TRUE
    /\ prBr' = br[n]
    /\ claim' = None
    /\ UNCHANGED <<runs, pr, br, branches, lastBr, oldOf, lost, handed, onDead,
                   retry, deferred, count, kills, faults>>

(* The closing entry's write fails after the run's writes and review      *)
(* request: the run waits for a later cycle to write the entry.           *)
CloseFails(n) ==
    /\ st[n] \in {"pushed", "finishing"}
    /\ faults < MaxFaults
    /\ faults' = faults + 1
    /\ writes' = Wrote(n)
    /\ reviewed' = [m \in Runs |-> IF m \in Chain(n) THEN TRUE ELSE reviewed[m]]
    /\ st' = [st EXCEPT ![n] = "waiting"]
    /\ prOpen' = TRUE
    /\ prBr' = br[n]
    /\ claim' = None
    /\ UNCHANGED <<runs, pr, br, branches, lastBr, oldOf, held,
                   lost, handed, dead, onDead, retry, deferred, count, kills>>

(* A kill, a person's stop, or a removed seat file.                      *)
Interrupt(n) ==
    /\ st[n] \in {"pushed", "finishing"}
    /\ kills < MaxKills
    /\ kills' = kills + 1
    /\ st' = [st EXCEPT ![n] = "waiting"]
    /\ claim' = None
    /\ UNCHANGED <<runs, pr, br, branches, prOpen, prBr, lastBr, oldOf, held,
                   writes, reviewed, lost, handed, dead, onDead, retry,
                   deferred, count, faults>>

(* A follow-up file's handoff, made before the review request. With no    *)
(* pull request open it closes the record. With one open the run goes on where KeepOpenWithPR holds, and  *)
(* otherwise the record closes with no review request.                    *)
FollowUpHandoff(n) ==
    /\ st[n] \in {"pushed", "finishing"}
    /\ ~handed[n]
    /\ ~reviewed[n]
    /\ handed' = [handed EXCEPT ![n] = TRUE]
    /\ IF PrNow(n) /\ KeepOpenWithPR
         THEN UNCHANGED <<st, held, dead, writes, claim>>
         ELSE /\ writes' = Wrote(n)
              /\ CloseRun(n, FALSE)
              /\ claim' = None
    /\ UNCHANGED <<runs, pr, br, branches, prOpen, prBr, lastBr, oldOf,
                   reviewed, lost, onDead, retry, deferred, count, kills,
                   faults>>

(* A lost claim closes the record. With no pull request open, an         *)
(* unflagged run offers its work as a draft, which opens one, and a       *)
(* flagged one opens nothing and makes no write, which leaves its branch  *)
(* dead. With one open, the run closes there, and only an unflagged run   *)
(* makes its writes: the ELSE branch below holds both kinds.              *)
LoseClaim(n, flagged) ==
    /\ st[n] \in {"pushed", "finishing"}
    /\ kills < MaxKills
    /\ kills' = kills + 1
    /\ lost' = [m \in Runs |-> IF m \in Chain(n) THEN TRUE ELSE lost[m]]
    /\ IF flagged /\ ~PrNow(n)
         THEN /\ CloseRun(n, FALSE)
              /\ UNCHANGED <<writes, prOpen, prBr>>
         ELSE /\ writes' = IF flagged THEN writes ELSE Wrote(n)
              /\ CloseRun(n, TRUE)
              /\ prOpen' = TRUE
              /\ prBr' = br[n]
    /\ claim' = None
    /\ UNCHANGED <<runs, pr, br, branches, lastBr, oldOf, reviewed, handed,
                   onDead, retry, deferred, count, faults>>

(* The held store loses a waiting run's entry: #216's deletion under      *)
(* `igor run`, or a store that cannot be read.                            *)
LoseHeld(n) ==
    /\ st[n] = "waiting"
    /\ held[n]
    /\ faults < MaxFaults
    /\ faults' = faults + 1
    /\ held' = [held EXCEPT ![n] = FALSE]
    /\ UNCHANGED <<claim, runs, st, pr, br, branches, prOpen, prBr, lastBr,
                   oldOf, writes, reviewed, lost, handed, dead, onDead, retry,
                   deferred, count, kills>>

(* A later cycle takes up a waiting run: it finishes it from the held     *)
(* store, or, where the store keeps nothing, starts it over.              *)
Resume(p, n) ==
    /\ st[n] = "waiting"
    /\ claim = None
    /\ ~Superseded(n)
    /\ ~deferred
    /\ \A m \in Runs : st[m] \notin Active
    /\ IF held[n]
         THEN /\ st' = [st EXCEPT ![n] = "finishing"]
              /\ claim' = p
              /\ UNCHANGED <<runs, pr, br, branches, lastBr, oldOf>>
         ELSE /\ runs < MaxRuns
              /\ NewRun(runs + 1, p, prOpen, n)
    /\ UNCHANGED <<prOpen, prBr, held, writes, reviewed, lost, handed, dead,
                   onDead, retry, deferred, count, kills, faults>>

Next ==
    \/ \E p \in Procs : Start(p)
    \/ \E n \in Runs :
         \/ FailBeforePush(n) \/ Push(n) \/ LastStep(n) \/ CloseFails(n)
         \/ Interrupt(n) \/ FollowUpHandoff(n) \/ LoseHeld(n) \/ KillBeforePush(n)
         \/ \E f \in BOOLEAN : LoseClaim(n, f)
    \/ \E p \in Procs, n \in Runs : Resume(p, n)

Spec == Init /\ [][Next]_vars

Symmetry == Permutations(Procs)

-----------------------------------------------------------------------------

TypeOK ==
    /\ claim \in Procs \cup {None}
    /\ st \in [Runs -> States]
    /\ writes \in [Runs -> 0..MaxFaults + 2]   \* once per closing attempt at most

(* *The held store keeps a run's entry until its record is closed*: a     *)
(* finish makes no held write a second time.                              *)
WritesOnce == \A n \in Runs : writes[n] <= 1

(* *A failed write to the held store is an occurrence on its instance*,   *)
(* and *A transcript the held store refuses, or a record write that       *)
(* failed after its last try, defers nothing*: no behaviour with a        *)
(* handoff saying the item will be tried again holds a deferral. Here the *)
(* only deferral is the one FailBeforePush sets where                     *)
(* OccurrenceNotBreaker is FALSE. Were the follow-up file's deferral      *)
(* modelled too, an earlier retry would make this whole-behaviour         *)
(* invariant fail although that deferral is right, so it would have to be *)
(* stated for each handoff.                                               *)
NoRetryAndDefer == retry => ~deferred

(* *A follow-up file's handoff ends the run as its pull request allows*:  *)
(* a run whose pull request was open, and which did not lose its claim,   *)
(* closes only once it has requested review.                              *)
OpenPullRequestIsReviewed ==
    \A n \in Runs : (st[n] = "closed" /\ pr[n] /\ ~lost[n]) => reviewed[n]

(* *A first run starts a fresh branch where an unopened branch cannot be  *)
(* finished*: no run pushes onto a branch whose record closed with no     *)
(* pull request open.                                                     *)
NoWorkOnDeadBranch == ~onDead

(* *An unopened branch with an open record is work in flight*: an item    *)
(* has at most one open record that no start-over supersedes.             *)
OneOpenRecord ==
    Cardinality({n \in Runs : st[n] \in Open /\ ~Superseded(n)}) <= 1

=============================================================================
