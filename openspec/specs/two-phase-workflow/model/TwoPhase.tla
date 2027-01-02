------------------------------ MODULE TwoPhase ------------------------------
(***************************************************************************)
(* One item of a two-phase role, from its open specification on. Runs can  *)
(* die between any two steps, while a person reviews, pushes, merges, or   *)
(* moves the base so that the pull request conflicts. A person may also    *)
(* hand the item over, twice at most: enough for one hand-over before a    *)
(* merge and one after it. After a merge, a hand-over starts a new pull    *)
(* request that builds what merged. The model then follows that one only,  *)
(* and its head and its count of builds both start at 1. The model assumes *)
(* that nobody takes the merged change off the base.                       *)
(*                                                                         *)
(* The model starts when the first run opens its pull request. Before      *)
(* that, a dead run leaves at most a branch that no pull request shows. A  *)
(* run's push, its edit of title and body, and its review request are one  *)
(* step each. A head is a number that grows with each commit.              *)
(*                                                                         *)
(* Each rule below is a constant. A file in negative/ switches one off,    *)
(* and TLC must then find a violation.                                     *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
  MaxHead, MaxKills, MaxReviews, MaxConflicts,
  MarkGivesPhase,   \* FALSE: the title gives the phase, not the commits
  ApprovalCurrent,  \* FALSE: an approval outlives a later commit
  HeadChecked,      \* FALSE: a run pushes without looking at the head
  TitleCorrected,   \* FALSE: no cycle corrects a dead run's title and body
  RequestMade,      \* FALSE: no cycle makes a dead run's review request
  AnswerNamed       \* FALSE: any push of the Igor's ends a change request

VARIABLES
  head,       \* the pull request's newest commit
  built,      \* how many phase twos have pushed onto the pull request
  title,      \* "spec": title and body say a specification; "code": not
  asked,      \* review was requested, or given, since the Igor's last push
  approved,   \* the heads that a person approved
  current,    \* the head of the approval that stands, 0 for none
  change,     \* a change request stands
  conflict,   \* the pull request conflicts with its base
  merged,
  run,        \* its field `given`: the change request that stands is the one
              \* that started this run
  kills, reviews, conflicts,
  unapproved, \* a phase two pushed onto a head nobody approved
  lost,       \* a run pushed over a commit it had not seen, or after a merge
  orders      \* hand-overs. `made`: how many; `after`: how many while merged;
              \* `stands`: one waits to be acted on; `used`: how many have
              \* started a build

vars == <<head, built, title, asked, approved, current, change, conflict,
          merged, run, kills, reviews, conflicts, unapproved, lost, orders>>

Idle == [kind |-> "none", step |-> "none", from |-> 0, given |-> FALSE]

Init ==
  /\ head = 1 /\ built = 0 /\ title = "spec" /\ asked = FALSE
  /\ approved = {} /\ current = 0 /\ change = FALSE /\ conflict = FALSE
  /\ merged = FALSE
  /\ run = [kind |-> "first", step |-> "ask", from |-> 1, given |-> FALSE]
  /\ kills = 0 /\ reviews = 0 /\ conflicts = 0
  /\ unapproved = FALSE /\ lost = FALSE
  /\ orders = [made |-> 0, after |-> 0, stands |-> FALSE, used |-> 0]

PhaseOne == IF MarkGivesPhase THEN built = 0 ELSE title = "spec"

-----------------------------------------------------------------------------
(* A person. One person reviews, so a new review replaces the one before.   *)

Approve ==
  /\ ~merged /\ reviews < MaxReviews
  /\ reviews' = reviews + 1
  /\ approved' = approved \cup {head} /\ current' = head
  /\ change' = FALSE /\ asked' = TRUE
  /\ UNCHANGED <<head, built, title, conflict, merged, run, kills, conflicts,
                 unapproved, lost, orders>>

RequestChanges ==
  /\ ~merged /\ reviews < MaxReviews
  /\ reviews' = reviews + 1
  /\ change' = TRUE /\ current' = 0 /\ asked' = TRUE
  /\ run' = [run EXCEPT !.given = FALSE]
  /\ UNCHANGED <<head, built, title, approved, conflict, merged, kills,
                 conflicts, unapproved, lost, orders>>

PersonPush ==
  /\ ~merged /\ head < MaxHead
  /\ head' = head + 1
  /\ UNCHANGED <<built, title, asked, approved, current, change, conflict,
                 merged, run, kills, reviews, conflicts, unapproved, lost, orders>>

BaseConflicts ==
  /\ ~merged /\ ~conflict /\ conflicts < MaxConflicts
  /\ conflict' = TRUE /\ conflicts' = conflicts + 1
  /\ UNCHANGED <<head, built, title, asked, approved, current, change, merged,
                 run, kills, reviews, unapproved, lost, orders>>

Merge ==
  /\ ~merged /\ ~conflict /\ merged' = TRUE
  /\ orders' = [orders EXCEPT !.stands = FALSE]
  /\ UNCHANGED <<head, built, title, asked, approved, current, change,
                 conflict, run, kills, reviews, conflicts, unapproved, lost>>

HandOver ==
  /\ orders.made < 2   \* enough for one before a merge, one after
  /\ orders' = [orders EXCEPT !.made = @ + 1, !.stands = TRUE,
                              !.after = IF merged THEN @ + 1 ELSE @]
  /\ UNCHANGED <<head, built, title, asked, approved, current, change,
                 conflict, merged, run, kills, reviews, conflicts, unapproved,
                 lost>>

-----------------------------------------------------------------------------
(* Runs. *)

ApprovalStands == current # 0 /\ (ApprovalCurrent => current = head)

Kind ==
  CASE conflict                                  -> "catchup"
    [] ~conflict /\ change                       -> "revision"
    [] ~conflict /\ ~change /\ PhaseOne /\ ApprovalStands -> "build"
    [] OTHER                                     -> "none"

Start ==
  /\ ~merged /\ run = Idle /\ Kind # "none"
  /\ run' = [kind |-> Kind, step |-> "push", from |-> head,
             given |-> Kind = "revision"]
  /\ UNCHANGED <<head, built, title, asked, approved, current, change,
                 conflict, merged, kills, reviews, conflicts, unapproved, lost, orders>>

StartMerged ==
  /\ merged /\ run = Idle /\ orders.stands
  /\ run' = [kind |-> "merged", step |-> "open", from |-> head, given |-> FALSE]
  /\ UNCHANGED <<head, built, title, asked, approved, current, change,
                 conflict, merged, kills, reviews, conflicts, unapproved, lost, orders>>

(* The new pull request opens with a title and body of its own, and uses    *)
(* the hand-over up. `unapproved` checks that a merge came first.           *)
OpenMerged ==
  /\ run.step = "open"
  /\ head' = 1 /\ approved' = {} /\ built' = 1 /\ title' = "code" /\ asked' = FALSE
  /\ current' = 0 /\ change' = FALSE /\ merged' = FALSE
  /\ unapproved' = (unapproved \/ ~merged)
  /\ orders' = [orders EXCEPT !.used = @ + 1, !.stands = FALSE]
  /\ run' = [run EXCEPT !.step = "ask"]
  /\ UNCHANGED <<conflict, kills, reviews, conflicts, lost>>

MayPush == ~merged /\ head = run.from

GiveUp ==
  /\ run.step = "push" /\ HeadChecked /\ ~MayPush
  /\ run' = Idle
  /\ UNCHANGED <<head, built, title, asked, approved, current, change,
                 conflict, merged, kills, reviews, conflicts, unapproved, lost, orders>>

Push ==
  /\ run.step = "push" /\ (HeadChecked => MayPush)
  /\ head' = head + 1
  /\ lost' = (lost \/ ~MayPush)
  /\ unapproved' = (unapproved \/ (run.kind = "build" /\ head \notin approved))
  /\ built' = IF run.kind = "build" THEN built + 1 ELSE built
  /\ change' = IF run.given \/ ~AnswerNamed THEN FALSE ELSE change
  /\ conflict' = IF run.kind = "catchup" THEN FALSE ELSE conflict
  /\ asked' = FALSE
  /\ run' = [run EXCEPT !.step = "title"]
  /\ UNCHANGED <<title, approved, current, merged, kills, reviews, conflicts,
                 orders>>

WriteTitle ==
  /\ run.step = "title"
  /\ title' = IF run.kind = "build" THEN "code" ELSE title
  /\ run' = [run EXCEPT !.step = "ask"]
  /\ UNCHANGED <<head, built, asked, approved, current, change, conflict,
                 merged, kills, reviews, conflicts, unapproved, lost, orders>>

Ask ==
  /\ run.step = "ask"
  /\ asked' = TRUE /\ run' = Idle
  /\ UNCHANGED <<head, built, title, approved, current, change, conflict,
                 merged, kills, reviews, conflicts, unapproved, lost, orders>>

Kill ==
  /\ run # Idle /\ kills < MaxKills
  /\ kills' = kills + 1 /\ run' = Idle
  /\ UNCHANGED <<head, built, title, asked, approved, current, change,
                 conflict, merged, reviews, conflicts, unapproved, lost, orders>>

-----------------------------------------------------------------------------
(* The corrections each cycle makes, while no run works the item. *)

CorrectTitle ==
  /\ TitleCorrected /\ run = Idle /\ ~merged
  /\ built > 0 /\ title = "spec"
  /\ title' = "code"
  /\ UNCHANGED <<head, built, asked, approved, current, change, conflict,
                 merged, run, kills, reviews, conflicts, unapproved, lost, orders>>

MakeRequest ==
  /\ RequestMade /\ run = Idle /\ ~merged
  /\ ~asked /\ (TitleCorrected /\ built > 0 => title = "code")
  /\ asked' = TRUE
  /\ UNCHANGED <<head, built, title, approved, current, change, conflict,
                 merged, run, kills, reviews, conflicts, unapproved, lost, orders>>

-----------------------------------------------------------------------------
RunStep == GiveUp \/ Push \/ WriteTitle \/ Ask \/ OpenMerged

Next ==
  \/ Approve \/ RequestChanges \/ PersonPush \/ BaseConflicts \/ Merge
  \/ HandOver \/ Start \/ StartMerged \/ RunStep \/ Kill \/ CorrectTitle \/ MakeRequest

(* A start or a correction is possible only between runs, so it can be       *)
(* switched off again and again. Strong fairness says that it still happens  *)
(* in the end; weak fairness would not.                                      *)
Spec ==
  /\ Init /\ [][Next]_vars
  /\ WF_vars(RunStep)
  /\ SF_vars(Start) /\ SF_vars(CorrectTitle) /\ SF_vars(MakeRequest)

-----------------------------------------------------------------------------
(* Proves *A mark in each commit gives the phase*. *)
OneBuild == built <= 1

(* Each build has an approval, or a merge in its place where it opens a    *)
(* new pull request. Proves part of *An approval covers only the           *)
(* specification it was given on*: a commit by a person or a run ends the  *)
(* approval. Two parts of that requirement are not modelled, so nothing    *)
(* here proves them: merging the base into the pull request without a      *)
(* conflict keeps the approval, and a changed file that is no part of a    *)
(* specification stops the build.                                          *)
BuildIsApproved == ~unapproved

(* Proves part of *After a merge only a new hand-over starts work*: builds *)
(* of merged changes never outnumber the hand-overs made while the item's  *)
(* newest pull request was merged. Mentions, the rules of other            *)
(* capabilities and a pull request closed unmerged are not modelled.       *)
OneBuildPerOrder == orders.used <= orders.after

(* Proves *A run pushes once, onto the head it started from*. *)
NothingOverwritten == ~lost

(* Proves *Each cycle corrects a title and body left from phase one*. *)
TitleBecomesRight == (built > 0 /\ title = "spec") ~> (title = "code" \/ merged)

(* Proves *Each cycle makes a missing review request*. *)
ReviewIsAsked == ~asked ~> (asked \/ merged)

(* Proves *A change request stands until the Igor answers it*: only a run  *)
(* that was given it, a later approval by the person who made it, or the   *)
(* merge ends it.                                                          *)
ChangeRequestKept ==
  [][(change /\ ~change') => (run.given \/ current' # current \/ merged)]_vars

(* Proves *A change request is answered on the same branch*. *)
ChangeRequestEnds == change ~> (~change \/ merged)
=============================================================================
