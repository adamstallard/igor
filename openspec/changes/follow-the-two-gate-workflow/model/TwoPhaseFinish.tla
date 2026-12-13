--------------------------- MODULE TwoPhaseFinish ---------------------------
(***************************************************************************)
(* A model of one two-phase pull request that an Igor opened, and of the  *)
(* processes of that Igor's role that may work it. It covers the steps    *)
(* the OpenSpec change `follow-the-two-gate-workflow` specifies for after *)
(* a worker has finished: the record, the push, the consistency read,     *)
(* the archive step, the body, the reply, marking ready, the review       *)
(* request and the entry that closes the record.                          *)
(*                                                                         *)
(* A process can be killed between any two of those steps, and the budget *)
(* gate can refuse the read or the archive step. A later cycle of any     *)
(* process of the role then resumes the run for its read, or finishes it. *)
(* The write of a run's record can also fail. That run pushes nothing.    *)
(* The model then lets a new run take the item, and leaves out the        *)
(* handoff and whatever holds the item back until it is answered.         *)
(* The model checks that every run whose work was pushed is finished      *)
(* once: one reply, one archive, a review request, a closed record, and   *)
(* a new request to a reviewer whose review was ended by a commit the     *)
(* loop made for the run, whether the run's process or a later cycle      *)
(* made it. The loop writes each read's report before the read's commit,  *)
(* and that write can fail too: the read's commit is made all the same,   *)
(* and the body that a later cycle writes without having made the read    *)
(* itself then says that the findings are not shown.                      *)
(*                                                                         *)
(* Kind is the kind of run the record names: "first", "revision",         *)
(* "phase2" or "mention". A run is numbered, and its number stands for    *)
(* the commit its record names.                                           *)
(*                                                                         *)
(* What the model does not check. A claim is one atomic step: the race    *)
(* inside `work-claiming` is that capability's own. A claim lost by a     *)
(* process still running, a stop said by a person, and a deferred item    *)
(* are left out; each ends the run where it stands under requirements     *)
(* this model does not cover. A kill releases the claim at once. A real   *)
(* claim of a dead process is freed later, by whatever rule frees it, and *)
(* until then no later cycle resumes or finishes the run, since both need *)
(* the item unclaimed.                                                    *)
(* A refusal by the budget gate that never ends is left out, so the       *)
(* model says nothing of a read that waits for ever. One person outside   *)
(* the role's reviewers submits at most MaxReviews reviews. The change    *)
(* also specifies stuck conditions for a role that may open only drafts   *)
(* and for a spec-check script that cannot run, each with a probe of its  *)
(* own, and this model leaves both out, because what the change adds to   *)
(* `stuck-conditions`' probes involves no race between processes: which   *)
(* item is the probe, when the condition clears, at which step the probe  *)
(* item's run writes the run row that ends the probe rows that run's Igor *)
(* bid with, and what that row carries. The race over which process takes *)
(* a probe, and the lapse of a probe row whose process dies or whose      *)
(* keepalives fail, are `stuck-conditions`' own and checked by its model. *)
(* The model also leaves out the order in which rows land after a drafts  *)
(* probe: the probe's end row or void row, and other processes' rows      *)
(* meeting the condition in the cooldown the probe followed, that         *)
(* cooldown's own occurrence row aside, even where they land after its    *)
(* wait has run out. That order decides which of them starts the next     *)
(* cooldown: the first stored starts it and the rest start none, as       *)
(* `stuck-conditions` has it.                                             *)
(* A run whose step row (the run row it writes at the step that observes  *)
(* its probe's key) fails voids its probe rows and goes on. That run's    *)
(* later rows count as continuing the probe item's run, so while the      *)
(* condition stays open they settle nothing for the keys those probe rows *)
(* bid for. They take no part in the race over the next probe, which      *)
(* `stuck-conditions`' model checks after a void row, so this model       *)
(* leaves them out.                                                       *)
(*                                                                         *)
(* The model includes the stop on a role's new runs after a refused       *)
(* record write, with                                                     *)
(* one flag for another item the stop kept from starting and one for the  *)
(* watermark passing it. The deferral of the item whose write was refused *)
(* and the reply that tells a mention the role is paused are left out.    *)
(*                                                                         *)
(* Also left out: what a body that opens with the line for a run cut      *)
(* short says of the read; the reply that tells a mention its answer      *)
(* waits, which is not the reply the model counts; the texts a run stores before its push where its role's *)
(* words must pass a step, which a later cycle publishes with no model    *)
(* call; the bounds on what answering a mention may spend (a call   *)
(* that such a bound refuses waits, as does a call the gate refuses); a   *)
(* report that is written and cannot be fetched later; a lost race on any *)
(* state-branch write but the record's, a write the code host does not    *)
(* answer, a failed write of an entry that closes a record, and more lost *)
(* races than the change's tries allow; the fix round,                                   *)
(* whose edit is part of the read's commit;                               *)
(* a read that falls due again after the archive; a merge of the base or  *)
(* a person's push between a kill and the finish; a kill between the push *)
(* of a first run's branch and the opening of its pull request; the       *)
(* transcript, which is written before the record and read by a later     *)
(* cycle; a revision past phase one, which owes an archive step and a     *)
(* reply together; and the stuck conditions under which a finish skips    *)
(* its archive step or is not tried. The model takes it that the role's   *)
(* `allow` lists `pr` and that a reviewer of the role has authority.      *)
(* Every configuration sets MaxReviews to 1. With more, `asked` would     *)
(* still hold the outside person from the first new request, so the model *)
(* cannot show a second ended review whose author was not asked again.    *)
(*                                                                         *)
(* Each rule the change adopts is a constant, TRUE in the change as       *)
(* specified. Each configuration under negative/ sets one FALSE, and TLC  *)
(* must then find a violation, which shows that rule is needed. Two do    *)
(* less: negative/NoStopRole.cfg and negative/NoHoldWatermark.cfg break   *)
(* invariants that only negate a flag set where their constant is FALSE,  *)
(* so their violations show that the rule is wired into the model, not    *)
(* that it is needed.                                                     *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
    Procs,            \* processes of the role, as model values
    None,             \* no process, as a model value
    Kind,             \* "first", "revision", "phase2" or "mention"
    MaxRuns,          \* runs that may start on the item
    MaxKills,         \* kills of a process between two steps
    MaxRefusals,      \* refusals of a read or an archive step by the budget gate
    MaxFailedWrites,  \* writes of a record to the state branch that fail
    MaxRaces,         \* writes of a record refused because the state branch moved.
                      \* Kept below the four tries the change allows, so that where
                      \* RetryWrite is TRUE each refused write is tried again
    MaxReviews,       \* reviews the outside person submits
    RecordFirst,      \* the record is written before the push
    StopOnFailedRecord, \* a run that cannot write its record pushes nothing
    NamesCommit,      \* the record names its commit, and a later cycle
                      \* acts only where that commit is on the branch
    ClaimFirst,       \* a later cycle claims the item before it acts
    CheckReply,       \* no reply is posted where the artifact already shows one
    BodyMarker,       \* the last body carries the record's commit
    CloseAlways,      \* a run that asks nobody still closes its record
    ReRequest,        \* a reviewer whose review a run's commit ended is asked again
    ReRequestAnyCommit, \* whichever commit ended it: the read's or the archive's,
                      \* made by the run itself or by a later cycle
    ReRequestAnyKind, \* also by a run that otherwise requests no review
    ArchiveBeforeBody, \* a later cycle takes no archive step once the last body is written
    ReportFirst,      \* the read's report is written before the read's commit
    RetryWrite,       \* a write refused because the state branch moved is made again
    StopRole,         \* a process whose record's write failed outright, not by a lost race,
                      \* starts no new run (the action Start) until Lift: a write it makes
                      \* to test the state branch lands
    HoldWatermark     \* an item the stop kept from starting holds its watermark back

Runs == 1..MaxRuns

VARIABLES
    claim,      \* the process holding the item's claim, or None
    pc,         \* each process's next step
    cur,        \* the run each active process works
    later,      \* TRUE where the process is a later cycle, not the run itself
    saw,        \* TRUE where the process looked and found no reply, so it posts one
    runs,       \* runs started so far
    rec,        \* each run's record: "none", "open" or "closed"
    pushed,     \* runs whose commit is on the branch
    readDone,   \* runs whose read is recorded
    archived,   \* the OpenSpec change is archived on the branch
    archives,   \* archive commits made
    body,       \* "old", "full", "cut", or "nofindings" where a later cycle
                \* that did not make the read itself has no report to take
                \* the read's findings from
    mark,       \* the run whose commit the body carries, or 0
    everFull,   \* runs whose full body was written
    replies,    \* replies posted for each run
    ready,      \* the pull request is marked ready
    asked,      \* whom review was requested from: "role", "outsider"
    review,     \* the outside person's review: "none", "current" or "ended"
    reviews,    \* reviews submitted so far
    endedBy,    \* what ended the review: "none", "finish" for a later
                \* cycle's archive commit, "other" for any other commit
    kills, refusals,
    failed,     \* writes of a record that failed
    stale,      \* an archive commit landed after the body that describes the run
    ended,      \* runs that reached their last step and released the claim
    wasted,     \* a later cycle started on a run that had ended
    reports,    \* runs whose read's report is on the state branch
    lost,       \* runs whose read's report could not be written
    own,        \* TRUE where the process made the run's read in this cycle
    races,      \* writes of a record refused because the state branch moved
    discarded,  \* a run ended with nothing pushed because one such write was refused
    refused,    \* processes whose record's write failed outright, not by a lost
                \* race, and that have had no write of their own land since
    waiting,    \* triage chose another item that a stopped process did not start
    passed,     \* the watermark moved past that item
    startedStopped \* a process that was in `refused` started a run

vars == <<claim, pc, cur, later, saw, runs, rec, pushed, readDone, archived,
          archives, body, mark, everFull, replies, ready, asked, review,
          reviews, endedBy, kills, refusals, failed, stale, ended, wasted,
          reports, lost, own, races, discarded, refused, waiting, passed,
          startedStopped>>

Replies == Kind \in {"revision", "mention"}
Requests == Kind # "mention"

Init ==
    /\ claim = None
    /\ pc = [p \in Procs |-> "idle"]
    /\ cur = [p \in Procs |-> 0]
    /\ later = [p \in Procs |-> FALSE]
    /\ saw = [p \in Procs |-> FALSE]
    /\ runs = 0
    /\ rec = [n \in Runs |-> "none"]
    /\ pushed = {}
    /\ readDone = {}
    /\ archived = FALSE
    /\ archives = 0
    /\ body = "old"
    /\ mark = 0
    /\ everFull = {}
    /\ replies = [n \in Runs |-> 0]
    /\ ready = FALSE
    /\ asked = {}
    /\ review = "none"
    /\ reviews = 0
    /\ endedBy = "none"
    /\ kills = 0
    /\ failed = 0
    /\ refusals = 0
    /\ stale = FALSE
    /\ ended = {}
    /\ wasted = FALSE
    /\ reports = {}
    /\ lost = {}
    /\ own = [p \in Procs |-> FALSE]
    /\ races = 0
    /\ discarded = FALSE
    /\ refused = {}
    /\ waiting = FALSE
    /\ passed = FALSE
    /\ startedStopped = FALSE

\* A commit that is not a merge of the base ends a review that was current.
Ended(r) == IF r = "current" THEN "ended" ELSE r

\* The review request also goes to the outside person.
AskAgain ==
    /\ ReRequest /\ review = "ended"
    /\ ReRequestAnyCommit \/ endedBy = "finish"

\* The item is taken for a new run: nothing of an earlier run was pushed.
CanStart == claim = None /\ runs < MaxRuns /\ pushed = {}

\* The newest record is open and, where NamesCommit is TRUE, names a pushed commit.
Owed == runs > 0 /\ rec[runs] = "open" /\ (NamesCommit => runs \in pushed)

CanResume == Owed /\ runs \notin readDone /\ claim = None
CanFinish == Owed /\ runs \in readDone /\ (ClaimFirst => claim = None)

Start(p) ==
    /\ pc[p] = "idle" /\ CanStart
    /\ StopRole => p \notin refused
    /\ startedStopped' = (startedStopped \/ p \in refused)
    /\ claim' = p
    /\ runs' = runs + 1
    /\ cur' = [cur EXCEPT ![p] = runs + 1]
    /\ later' = [later EXCEPT ![p] = FALSE]
    /\ pc' = [pc EXCEPT ![p] = IF RecordFirst THEN "record" ELSE "push"]
    /\ own' = [own EXCEPT ![p] = FALSE]
    /\ UNCHANGED <<saw, rec, pushed, readDone, archived, archives, body, mark,
                   everFull, replies, ready, asked, review, reviews, endedBy, kills, failed,
                   refusals, stale, ended, wasted, reports, lost, races, discarded, refused, waiting, passed>>

\* The record is written, or the write fails. Where StopOnFailedRecord is TRUE,
\* a run whose write failed pushes nothing and ends, and a new run can take
\* the item, though not in the process whose write failed where StopRole is
\* TRUE; where StopOnFailedRecord is FALSE the run pushes all the same. The model
\* leaves out the item's deferral. A deferral only keeps runs from starting, so
\* without it the model allows every run the change allows and some more; each
\* invariant here is a safety property, so one that holds in the model holds
\* with the deferral too. ComesToRest, the liveness property, does not carry over
\* to the change: there a deferral can keep Start from being taken while it
\* stays enabled, which the model's weak fairness rules out. A
\* write fails only where RecordFirst is TRUE, so that the configuration which
\* turns RecordFirst off shows that one fault alone.
\* A write can also be refused because another process moved the state branch.
\* Where RetryWrite is TRUE the run makes the write again. Where RetryWrite is
\* FALSE the run ends with nothing pushed, whatever StopOnFailedRecord is.
Record(p) ==
    /\ pc[p] = "record"
    /\ \/ /\ rec' = [rec EXCEPT ![cur[p]] = "open"]
          /\ pc' = [pc EXCEPT ![p] = IF RecordFirst THEN "push" ELSE "read"]
          /\ UNCHANGED <<claim, failed, races, discarded, refused>>
       \/ /\ RecordFirst /\ failed < MaxFailedWrites
          /\ failed' = failed + 1
          /\ rec' = rec
          /\ IF StopOnFailedRecord
             THEN /\ claim' = IF claim = p THEN None ELSE claim
                  /\ pc' = [pc EXCEPT ![p] = "idle"]
             ELSE /\ pc' = [pc EXCEPT ![p] = "push"]
                  /\ UNCHANGED claim
          /\ refused' = refused \cup {p}
          /\ UNCHANGED <<races, discarded>>
       \/ /\ RecordFirst /\ races < MaxRaces
          /\ races' = races + 1
          /\ IF RetryWrite
             THEN UNCHANGED <<claim, pc, discarded>>
             ELSE /\ claim' = IF claim = p THEN None ELSE claim
                  /\ pc' = [pc EXCEPT ![p] = "idle"]
                  /\ discarded' = TRUE
          /\ UNCHANGED <<rec, failed, refused>>
    /\ UNCHANGED <<cur, later, saw, runs, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked,
                   review, reviews, endedBy, kills, refusals, stale, ended, wasted, reports, lost, own, waiting, passed, startedStopped>>

Push(p) ==
    /\ pc[p] = "push"
    /\ pushed' = pushed \cup {cur[p]}
    /\ review' = Ended(review)
    /\ endedBy' = IF review = "current" THEN "other" ELSE endedBy
    /\ pc' = [pc EXCEPT ![p] = IF RecordFirst THEN "read" ELSE "record"]
    /\ UNCHANGED <<claim, cur, later, saw, runs, rec, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked,
                   reviews, kills, failed, refusals, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

AfterRead == IF Kind = "phase2" THEN "archive" ELSE "body"

\* The read runs, the loop writes its report, and the read's commit records
\* the read; or the budget gate refuses the read and the run releases its
\* claim. The report's write can fail, and the commit is then made
\* without it. Where ReportFirst is TRUE the write and the commit are one step
\* here. That hides only a kill between the two, which is harmless: it leaves
\* a report that no commit names, and the read is made again. Where it is FALSE the report is written in a step of its own
\* after the commit.
Read(p) ==
    /\ pc[p] = "read"
    /\ \/ /\ readDone' = readDone \cup {cur[p]}
          /\ review' = Ended(review)
          /\ endedBy' = IF review = "current" THEN "other" ELSE endedBy
          /\ IF ReportFirst
             THEN /\ pc' = [pc EXCEPT ![p] = AfterRead]
                  /\ \/ reports' = reports \cup {cur[p]} /\ UNCHANGED lost
                     \/ lost' = lost \cup {cur[p]} /\ UNCHANGED reports
             ELSE /\ pc' = [pc EXCEPT ![p] = "report"]
                  /\ UNCHANGED <<reports, lost>>
          /\ own' = [own EXCEPT ![p] = TRUE]
          /\ UNCHANGED <<claim, refusals>>
       \/ /\ refusals < MaxRefusals
          /\ refusals' = refusals + 1
          /\ claim' = IF claim = p THEN None ELSE claim
          /\ pc' = [pc EXCEPT ![p] = "idle"]
          /\ UNCHANGED <<readDone, review, endedBy, reports, lost, own>>
    /\ UNCHANGED <<cur, later, saw, runs, rec, pushed, archived, archives, body,
                   mark, everFull, replies, ready, asked, reviews, kills, failed, stale, ended, wasted, races, discarded, refused, waiting, passed, startedStopped>>

\* The report written after the read's commit, where ReportFirst is FALSE.
Report(p) ==
    /\ pc[p] = "report"
    /\ \/ reports' = reports \cup {cur[p]} /\ UNCHANGED lost
       \/ lost' = lost \cup {cur[p]} /\ UNCHANGED reports
    /\ pc' = [pc EXCEPT ![p] = AfterRead]
    /\ UNCHANGED <<claim, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked, review,
                   reviews, endedBy, kills, refusals, failed, stale, ended, wasted, own, races, discarded, refused, waiting, passed, startedStopped>>

\* The archive step commits, or the gate refuses it and review is requested
\* with the change unarchived. A change already archived is left alone.
Archive(p) ==
    /\ pc[p] = "archive"
    /\ LET skip == archived \/ (ArchiveBeforeBody /\ later[p] /\ mark = cur[p]) IN
       \/ /\ ~skip
          /\ archived' = TRUE
          /\ archives' = archives + 1
          /\ review' = Ended(review)
          /\ endedBy' = IF review # "current" THEN endedBy
                        ELSE IF later[p] THEN "finish" ELSE "other"
          /\ stale' = (stale \/ mark = cur[p])
          /\ UNCHANGED refusals
       \/ /\ ~skip /\ refusals < MaxRefusals
          /\ refusals' = refusals + 1
          /\ UNCHANGED <<archived, archives, review, endedBy, stale>>
       \/ /\ skip
          /\ UNCHANGED <<archived, archives, review, endedBy, refusals, stale>>
    /\ pc' = [pc EXCEPT ![p] = "body"]
    /\ UNCHANGED <<claim, cur, later, saw, runs, rec, pushed, readDone, body,
                   mark, everFull, replies, ready, asked, reviews, kills, failed, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

AfterBody == IF Replies THEN "look" ELSE IF Requests THEN "ready" ELSE "close"

\* The run writes its last body. A later cycle leaves a body that carries the
\* record's commit; otherwise it writes the body from the transcript, or the
\* cut-short line where it cannot read the transcript.
Body(p) ==
    /\ pc[p] = "body"
    /\ \/ /\ \/ /\ BodyMarker /\ mark = cur[p]
                /\ UNCHANGED <<body, mark, everFull>>
             \/ /\ ~(BodyMarker /\ mark = cur[p])
                /\ ~later[p] \/ own[p] \/ cur[p] \in reports
                /\ body' = "full"
                /\ mark' = cur[p]
                /\ everFull' = everFull \cup {cur[p]}
             \/ /\ ~(BodyMarker /\ mark = cur[p])
                /\ later[p] /\ ~own[p] /\ cur[p] \notin reports
                /\ body' = "nofindings"
                /\ mark' = cur[p]
                /\ UNCHANGED everFull
             \/ /\ ~(BodyMarker /\ mark = cur[p])
                /\ later[p]
                /\ body' = "cut"
                /\ mark' = cur[p]
                /\ UNCHANGED everFull
          /\ pc' = [pc EXCEPT ![p] = AfterBody]
    /\ UNCHANGED <<claim, refusals, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, replies, ready, asked, review, reviews, endedBy, kills,
                   failed, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

\* Looking for the reply and posting it are two steps.
Look(p) ==
    /\ pc[p] = "look"
    /\ \/ /\ saw' = [saw EXCEPT ![p] = (replies[cur[p]] = 0) \/ ~CheckReply]
          /\ pc' = [pc EXCEPT ![p] = "reply"]
    /\ UNCHANGED <<claim, refusals, cur, later, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked,
                   review, reviews, endedBy, kills, failed, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

Reply(p) ==
    /\ pc[p] = "reply"
    /\ replies' = IF saw[p] THEN [replies EXCEPT ![cur[p]] = @ + 1] ELSE replies
    /\ pc' = [pc EXCEPT ![p] = IF Requests THEN "ready" ELSE
                               IF ReRequest /\ ReRequestAnyKind THEN "request"
                               ELSE "close"]
    /\ UNCHANGED <<claim, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, ready, asked, review,
                   reviews, endedBy, kills, failed, refusals, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

Ready(p) ==
    /\ pc[p] = "ready"
    /\ ready' = TRUE
    /\ pc' = [pc EXCEPT ![p] = "request"]
    /\ UNCHANGED <<claim, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, asked, review,
                   reviews, endedBy, kills, failed, refusals, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

\* The review request: the role's reviewers, and the outside person where one
\* of the run's commits ended their review.
Request(p) ==
    /\ pc[p] = "request"
    /\ asked' = asked \cup (IF Requests THEN {"role"} ELSE {})
                      \cup (IF AskAgain THEN {"outsider"} ELSE {})
    /\ pc' = [pc EXCEPT ![p] = "close"]
    /\ UNCHANGED <<claim, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, review,
                   reviews, endedBy, kills, failed, refusals, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

\* The entry that closes the record, and the release of the claim.
Close(p) ==
    /\ pc[p] = "close"
    /\ rec' = IF Requests \/ CloseAlways
              THEN [rec EXCEPT ![cur[p]] = "closed"] ELSE rec
    /\ claim' = IF claim = p THEN None ELSE claim
    /\ pc' = [pc EXCEPT ![p] = "idle"]
    /\ ended' = ended \cup {cur[p]}
    /\ UNCHANGED <<cur, later, saw, runs, pushed, readDone, archived, archives,
                   body, mark, everFull, replies, ready, asked, review, reviews, endedBy,
                   kills, failed, refusals, stale, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

\* A later cycle resumes the run for a read that is due.
Resume(p) ==
    /\ pc[p] = "idle" /\ CanResume
    /\ claim' = p
    /\ cur' = [cur EXCEPT ![p] = runs]
    /\ later' = [later EXCEPT ![p] = TRUE]
    /\ pc' = [pc EXCEPT ![p] = "read"]
    /\ own' = [own EXCEPT ![p] = FALSE]
    /\ UNCHANGED <<saw, runs, rec, pushed, readDone, archived, archives, body,
                   mark, everFull, replies, ready, asked, review, reviews, endedBy,
                   kills, failed, refusals, stale, ended, wasted, reports, lost, races, discarded, refused, waiting, passed, startedStopped>>

\* A later cycle finishes a run whose read is recorded.
Finish(p) ==
    /\ pc[p] = "idle" /\ CanFinish
    /\ claim' = IF ClaimFirst THEN p ELSE claim
    /\ cur' = [cur EXCEPT ![p] = runs]
    /\ later' = [later EXCEPT ![p] = TRUE]
    /\ pc' = [pc EXCEPT ![p] = AfterRead]
    /\ wasted' = (wasted \/ runs \in ended)
    /\ own' = [own EXCEPT ![p] = FALSE]
    /\ UNCHANGED <<saw, runs, rec, pushed, readDone, archived, archives, body,
                   mark, everFull, replies, ready, asked, review, reviews, endedBy,
                   kills, failed, refusals, stale, ended, reports, lost, races, discarded, refused, waiting, passed, startedStopped>>

Kill(p) ==
    /\ pc[p] # "idle" /\ kills < MaxKills
    /\ kills' = kills + 1
    /\ pc' = [pc EXCEPT ![p] = "idle"]
    /\ claim' = IF claim = p THEN None ELSE claim
    /\ refused' = refused \ {p}
    /\ UNCHANGED <<cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked,
                   review, reviews, endedBy, refusals, failed, stale, ended, wasted,
                   reports, lost, own, races, discarded, waiting, passed, startedStopped>>

\* *A refused state-branch write stops the role's new runs*: in the cycle that set a
\* process's stop, triage had chosen another item, which the cycle does not start.
Skip(p) ==
    /\ StopRole /\ p \in refused /\ pc[p] = "idle" /\ ~waiting
    /\ waiting' = TRUE
    /\ UNCHANGED <<claim, pc, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked, review,
                   reviews, endedBy, kills, refusals, failed, stale, ended, wasted,
                   reports, lost, own, races, discarded,
                   refused, passed, startedStopped>>

\* The write a stopped process makes to test the state branch lands, and lifts
\* its stop. The model lets that write land whenever it is tried; a process
\* whose test write never lands stays stopped, which the invariants cover. In the same step the cycle advances the watermark, as a cycle that
\* acted does. Where HoldWatermark is FALSE that advance passes the item the
\* stop kept from starting, and no later cycle is offered that item.
Lift(p) ==
    /\ p \in refused /\ pc[p] = "idle"
    /\ refused' = refused \ {p}
    /\ passed' = (passed \/ (waiting /\ ~HoldWatermark))
    /\ UNCHANGED <<claim, pc, cur, later, saw, runs, rec, pushed, readDone, archived,
                   archives, body, mark, everFull, replies, ready, asked, review,
                   reviews, endedBy, kills, refusals, failed, stale, ended, wasted,
                   reports, lost, own, races, discarded,
                   waiting, startedStopped>>

\* The outside person, who has authority, reviews what is on the branch.
Review ==
    /\ pushed # {} /\ reviews < MaxReviews
    /\ reviews' = reviews + 1
    /\ review' = "current"
    /\ endedBy' = "none"
    /\ UNCHANGED <<claim, pc, cur, later, saw, runs, rec, pushed, readDone,
                   archived, archives, body, mark, everFull, replies, ready,
                   asked, kills, failed, refusals, stale, ended, wasted, reports, lost, own, races, discarded, refused, waiting, passed, startedStopped>>

Next ==
    \/ \E p \in Procs :
          Start(p) \/ Record(p) \/ Push(p) \/ Read(p) \/ Report(p) \/ Archive(p)
          \/ Body(p)
          \/ Look(p) \/ Reply(p) \/ Ready(p) \/ Request(p) \/ Close(p)
          \/ Resume(p) \/ Finish(p) \/ Kill(p) \/ Skip(p) \/ Lift(p)
    \/ Review

Fairness ==
    \A p \in Procs :
        WF_vars(Start(p) \/ Record(p) \/ Push(p) \/ Read(p) \/ Report(p) \/ Archive(p)
                \/ Body(p) \/ Look(p) \/ Reply(p) \/ Ready(p) \/ Request(p)
                \/ Close(p) \/ Resume(p) \/ Finish(p) \/ Lift(p))

Spec == Init /\ [][Next]_vars
LiveSpec == Spec /\ Fairness

Symmetry == Permutations(Procs)

-----------------------------------------------------------------------------
TypeOK ==
    /\ claim \in Procs \cup {None}
    /\ runs \in 0..MaxRuns
    /\ pushed \subseteq Runs /\ readDone \subseteq Runs
    /\ body \in {"old", "full", "cut", "nofindings"}
    /\ reports \subseteq Runs /\ lost \subseteq Runs
    /\ own \in [Procs -> BOOLEAN]
    /\ races \in 0..MaxRaces /\ discarded \in BOOLEAN
    /\ refused \subseteq Procs
    /\ waiting \in BOOLEAN /\ passed \in BOOLEAN /\ startedStopped \in BOOLEAN
    /\ review \in {"none", "current", "ended"}
    /\ asked \subseteq {"role", "outsider"}
    /\ failed \in 0..MaxFailedWrites

Idle == \A p \in Procs : pc[p] = "idle"
Quiescent == Idle /\ ~CanStart /\ ~CanResume /\ ~CanFinish

\* *A run that ended between its read and its review request is finished
\* later*, scenario "A reply already posted is not posted twice".
OneReply == \A n \in Runs : replies[n] <= 1

\* The same requirement: the archive step is taken only where the artifact
\* does not show it as done.
OneArchive == archives <= 1

\* *A resume for a read and a late request for review pass the item's gates*
\* ("nobody holds a claim on it, this Igor included"), and the words "SHALL
\* claim the item as a worker's run does" in *A run that ended between its
\* read and its review request is finished later*: no two processes work one
\* artifact.
OneWorker == Cardinality({p \in Procs : pc[p] # "idle"}) <= 1

\* *A run records what it still owes when it pushes its work*, and the words
\* "names a commit on its branch" in *A run that ended between its read and
\* its review request is finished later*: nothing is posted or requested for
\* work that never landed.
OnlyForPushedWork ==
    /\ \A n \in Runs : replies[n] > 0 => n \in pushed
    /\ asked # {} => pushed # {}

\* *A run's last body says which push it covers*: a body the run wrote is
\* not replaced by the line for a run cut short.
BodyKept == \A n \in Runs : (n \in everFull /\ mark = n) => body = "full"

\* *A run's last body says which push it covers*, its words "SHALL take no
\* archive step once the body is written": no archive commit lands after the
\* body that says whether the change is archived.
BodyStaysTrue == ~stale

\* *A state-branch write that lost a race is made again*: no run whose worker
\* has ended is ended with nothing pushed because another process moved the
\* state branch before the record's write. MaxRaces is below the change's four
\* tries, so this checks that a lost race is tried again, and not what happens
\* once the tries are used up. The configuration that turns RetryWrite off
\* shows what the rule prevents.
RaceCostsNoRun == ~discarded

\* *A refused state-branch write stops the role's new runs*: a process whose
\* record's write failed outright takes no Start until Lift, where the write it
\* makes to test the branch lands. Resume and Finish are not held back. The spec
\* holds back a finish that owes only its closing entry and makes that entry
\* the test write; the model has neither that hold nor that entry, so Lift
\* closes no record and no invariant here covers a test write that closes one.
\* The spec sets the stop at any refused write `two-phase-workflow` makes, by a run
\* or by a later cycle, in the process making it; the model sets it
\* only at the record's write before the push, the one write after which a
\* push could follow, so NoRunWhileStopped covers that write alone. The
\* requirement *A refused state-branch write stops the role's new runs* gives
\* the stop to the process that made the write, not to every process of the
\* role, and keeps it in memory, so a process killed in a step loses it: once restarted it, like any other
\* process, holds none and can start a run, and sets a stop of its own when that run's record is refused in turn. The
\* configuration that turns StopRole off shows what the rule prevents.
NoRunWhileStopped == ~startedStopped

\* *An item the stop kept from starting holds its watermark back*: the write
\* that lifts the stop is not followed by the watermark passing such an item.
\* A candidate left untriaged under the stop, and an item whose handoff could not
\* be posted, are left out.
HeldItemNotPassed == ~passed

\* *A read's report is written to the state branch*, its words "Before a
\* consistency read's commit": a recorded read has its report on the state
\* branch unless the report's write failed, so a kill never costs a body
\* its findings.
ReportKept == \A n \in readDone : n \in reports \/ n \in lost

\* *A cycle that resumes or finishes a run takes each read's findings from its report*:
\* a body says that a read's findings are not shown only where that read's
\* report is missing, which in the model means that its write failed.
FindingsMissingOnlyWithoutReport ==
    body = "nofindings" => mark \in lost

\* *The review-request entry closes a run's record*: no later cycle starts
\* on a run that reached its last step.
NothingToFinishStartsNothing == ~wasted

\* *A run records what it still owes when it pushes its work* (the record
\* before the push), *A run that cannot write its transcript or its record
\* does not push* (the record's write alone; the transcript is not modelled),
\* *A pull request waiting for its read is resumed for the read* and *A run
\* that ended between its read and its review request is finished later*: once nothing more can happen, every run whose work was
\* pushed has its read, its body and a closed record, and whichever of a
\* reply and a review request a run of its kind owes.
PushedWorkIsFinished ==
    Quiescent => \A n \in pushed :
        /\ rec[n] = "closed"
        /\ n \in readDone
        /\ mark = n
        /\ Replies => replies[n] = 1
        /\ Requests => ready /\ "role" \in asked

\* *A review that a run's own commit ended is requested again*: once nothing
\* more can happen in the model, a review that was submitted and then ended
\* by a commit has had its author asked again. A review still current then
\* needs nothing here: a cycle after the model's end acts on it as on any
\* actionable review.
ReviewAnsweredOrAskedAgain ==
    Quiescent => (review = "ended" => "outsider" \in asked)

\* The requirements named at PushedWorkIsFinished, as a liveness property: under fair scheduling,
\* and after the last kill and the last refusal, the processes come to rest
\* with nothing left that a later cycle would resume or finish. It checks
\* the model's scheduling only. The model leaves out the deferral of an item
\* that a handoff hands back to a person; with it, the change's processes can
\* come to rest with that item's pushed work unfinished, which the deferral
\* rules accept until the person answers.
ComesToRest == <>[]Quiescent
=============================================================================
