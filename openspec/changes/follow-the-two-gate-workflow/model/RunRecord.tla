------------------------------ MODULE RunRecord ------------------------------
(***************************************************************************)
(* What an ended run still owes, and who makes it. RunLifecycle.tla models *)
(* a whole run and takes the writes after its push as one step; this model *)
(* starts at the steps just before the push and follows each of those      *)
(* writes until the run record that lists them is closed.                  *)
(*                                                                         *)
(* One item, with a pull request that starts at phase one or none at all.  *)
(* A run is a first run, a revision, or a phase two, on the open pull      *)
(* request or on a fresh branch after a merge. Just before its push it     *)
(* checks that its pull request is open, logs its record and pushes; the   *)
(* claim may be found lost before the check. A run with no pull request    *)
(* then opens one. After that it makes the writes `Makes` gives it, each   *)
(* in two steps: the write on the code host, then a row in the record. The *)
(* process can be killed between any two steps, and a later cycle goes on  *)
(* from the record by the same operator `Makes`, which is the table of the *)
(* requirement *What is still written depends on the pull request*.        *)
(*                                                                         *)
(* Meanwhile a person may approve, request changes, merge, close or rebase *)
(* the pull request, or answer the message a lost claim left. One kind of  *)
(* write may start to fail and never work again.                           *)
(*                                                                         *)
(* At most one process serves the role (#242), so a run and a cycle's work *)
(* on a record are both one process's, and a kill ends both. An `igor run` *)
(* beside that process is left out, save one case: a person names the item *)
(* to `igor run --claim` at a moment when no other run or write is under   *)
(* way. That run is a revision here. In the model, while any run holds its *)
(* claim, the cycle leaves that run's record alone unless the pull request *)
(* is merged or closed. The change is stricter: there too, the run's work  *)
(* entry has the cycle leave the record alone (RunsAtWork.tla). A run that *)
(* lost its claim in the cycle's own process has a work entry as well,     *)
(* which the model does not hold: the constant SkipsLiveRun stands for the *)
(* entry. A run killed while it held its claim leaves the claim standing.  *)
(* The process that takes over gives it back only after bringing the pull  *)
(* request up to date, which may need a run. No run starts while a record  *)
(* is open, so here the claim is given                                     *)
(* back only while none is.                                                *)
(*                                                                         *)
(* Left out: the consistency read, budget and seats (RunLifecycle.tla); a  *)
(* failed write of the record, which ends the run before its push; a       *)
(* mention itself, though a run it started is here, as a revision; a       *)
(* person's stop, which drops such a run's reply; who is asked for         *)
(* review; a run                                                           *)
(* that pushes after an error in its change, whose handoff is made only    *)
(* while the pull request is open, and so is the lost claim's message; a   *)
(* run made only for a read whose change has an error, which pushes        *)
(* nothing and logs no record; a phase two that implemented nothing, which *)
(* owes only a reply; the message a lost claim's run posts itself where    *)
(* nothing was published; a read of the log that fails or shows a stop,    *)
(* which leaves the record as a kill at the same step does; the stop and   *)
(* deferral gates; and a spec merged with no approval, which waits for a   *)
(* person.                                                                 *)
(*                                                                         *)
(* Each rule is a constant, TRUE in the change as specified. Each file in  *)
(* negative/record/ sets one FALSE, and TLC must then find a violation.    *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
    MaxRuns, MaxKills, MaxLosses, MaxReviews, MaxApprovals, MaxRebases,
    CheckOpen,      \* a run whose pull request is not open logs nothing
    RecordFirst,    \* the record is logged before the push
    LostRecord,     \* a run that lost its claim logs a record too
    LandedTest,     \* writes wait until the pull request has held the commit
    SeesForcePush,  \* a commit a force push replaced still counts as held
    LooksFirst,     \* a cycle looks at the code host before it writes
    OneRecord,      \* no run starts on an item whose record is open
    SkipsLiveRun,   \* a cycle leaves the record of a run still going alone
    HoldsForAnswer, \* a lost claim's follow-up issues wait for an answer
    HandsOff,       \* what cannot be written is handed off to a person
    PassesLeftClaim, \* a claim a killed run left holds no late finish back
    NamedRefuses       \* `igor run --claim` refuses while a write is owed

Runs == 1..MaxRuns
PRs == 0..MaxRuns          \* a pull request is named by the run opening it
Writes == {"issue", "link", "text", "reply", "line", "message", "request",
           "handoff"}
NoRun == [pc |-> "idle", id |-> 0, kind |-> "none", ap |-> 0, on |-> 0,
          own |-> FALSE, lost |-> FALSE, mid |-> "none", gone |-> FALSE]
NoRec == [st |-> "none", kind |-> "none", ap |-> 0, on |-> 0, lost |-> FALSE,
          owes |-> {}, rows |-> {}, tired |-> FALSE]

VARIABLES
    pr,        \* per pull request: its state, and the commits it has held
    cur,       \* the item's newest pull request, or None
    head,      \* the commit at its head; 0 for one no run pushed
    onBr,      \* run commits still in its branch
    run, rec,
    hist,      \* what each run was, for the properties alone
    late,      \* the write a cycle has made and not logged: <<run, write>>
    host,      \* how often each write of each record was made
    appr, cr,  \* the current approval's number, or 0; a change request
    msg,       \* the lost claim's message: none, waiting or answered
    broken,    \* the kind of write that no longer works
    stale,     \* a killed run's claim still stands on the item
    runs, kills, losses, reviews, approvals, rebases,
    badClose, badWrite, badPush, earlyIssue

vars == <<pr, cur, head, onBr, run, rec, hist, late, host, appr, cr, msg,
          broken, stale, runs, kills, losses, reviews, approvals, rebases,
          badClose, badWrite, badPush, earlyIssue>>
counts == <<hist, runs, kills, losses, reviews, approvals, rebases>>

NoPR == MaxRuns + 1
NoWrite == <<0, "none">>

Init ==
    /\ \/ cur = 0 /\ pr = [p \in PRs |-> [st |-> IF p = 0 THEN "open"
                                                ELSE "none", held |-> {}]]
       \/ cur = NoPR /\ pr = [p \in PRs |-> [st |-> "none", held |-> {}]]
    /\ head = 0 /\ onBr = {} /\ run = NoRun /\ late = NoWrite
    /\ rec = [r \in Runs |-> NoRec] /\ hist = [r \in Runs |-> NoRun]
    /\ host = [r \in Runs |-> [w \in Writes |-> 0]]
    /\ appr = 0 /\ cr = FALSE /\ msg = "none" /\ broken = "none"
    /\ stale = FALSE /\ runs = 0 /\ kills = 0 /\ losses = 0 /\ reviews = 0 /\ approvals = 0
    /\ rebases = 0
    /\ badClose = FALSE /\ badWrite = FALSE /\ badPush = FALSE
    /\ earlyIssue = FALSE

CurSt == IF cur = NoPR THEN "none" ELSE pr[cur].st

(* A record's commit has landed once its pull request has held it: as its  *)
(* head or below it, or under a head that a force push replaced.           *)
Held(r) == r \in pr[rec[r].on].held
Landed(r) == /\ pr[rec[r].on].st # "none"
             /\ Held(r)
             /\ SeesForcePush \/ r \in onBr
TwoLanded == \E r \in Runs : rec[r].st # "none" /\ rec[r].kind = "two"
                             /\ rec[r].on = cur /\ Landed(r)

(* ------------------------------- the table ----------------------------- *)
Unmade(r) == rec[r].owes \ rec[r].rows
(* Once one write has failed for a day, a cycle counts each write still    *)
(* unmade as one it cannot make.                                           *)
CannotMake(r) == IF rec[r].tired THEN Unmade(r) ELSE {}
Answered == msg = "answered"
(* This record's review request is dropped where the head has moved, or    *)
(* where a review is there that a run will act on: the next run asks. Past *)
(* phase one a run acts on a change request and not on an approval.        *)
RequestDrops(r) == head # r \/ cr \/ (appr # 0 /\ ~TwoLanded)

Gives(r) ==   \* the unmade writes the pull request's state still calls for
    LET s == pr[rec[r].on].st IN
    IF LandedTest /\ ~Landed(r) THEN {}
    ELSE CASE s = "open" ->
                IF rec[r].lost /\ "message" \in Unmade(r)
                THEN IF "line" \in Unmade(r) THEN {"line"} ELSE {"message"}
                ELSE IF rec[r].lost /\ "reply" \in Unmade(r) THEN {"reply"}
                ELSE IF rec[r].lost /\ HoldsForAnswer /\ ~Answered THEN {}
                ELSE Unmade(r) \ (IF RequestDrops(r) THEN {"request"} ELSE {})
           [] s = "merged" -> Unmade(r) \cap {"issue"}
           [] s = "none" -> IF LandedTest THEN {} ELSE Unmade(r)
           [] OTHER -> {}

(* The message defers the item, which holds back the late finish until     *)
(* somebody answers. The reply to a mention is never held back.            *)
Waits(r) == /\ pr[rec[r].on].st = "open" /\ rec[r].lost /\ Landed(r)
            /\ Unmade(r) \cap {"message", "reply"} = {} /\ ~Answered

(* The handoff has failed for a day too, as on a locked pull request; the  *)
(* cycle's report then names the writes left.                              *)
NoWords(r) == broken = "handoff" /\ rec[r].tired

(* The order: what the table gives, a link after its issue, the review     *)
(* request last; then one handoff for what cannot be made.                 *)
Makes(r, live) ==
    LET g == Gives(r)
        can == (g \ CannotMake(r))
               \ (IF live /\ broken \in g THEN {broken, "request"} ELSE {})
        a == IF "issue" \in g THEN can \ {"link"} ELSE can
        b == IF a \ {"request"} # {} THEN a \ {"request"} ELSE a
    IN IF b # {} THEN b
       ELSE IF HandsOff /\ ~live /\ g \cap CannotMake(r) # {}
               /\ "handoff" \notin rec[r].rows /\ ~NoWords(r)
            THEN {"handoff"} ELSE {}

(* ---------------------------------- a run ------------------------------ *)
NoOpenRecord == \A r \in Runs : rec[r].st # "open"
Free == /\ run.pc = "idle" /\ late = NoWrite /\ msg # "waiting" /\ ~stale
        /\ OneRecord => NoOpenRecord

Begin(kind, ap, on, own) ==
    /\ runs < MaxRuns /\ runs' = runs + 1
    /\ run' = [NoRun EXCEPT !.pc = "check", !.id = runs + 1, !.kind = kind,
                            !.ap = ap, !.on = on, !.own = own]
    /\ hist' = [hist EXCEPT ![runs + 1] = run']
    /\ UNCHANGED <<pr, cur, head, onBr, rec, late, host, appr, cr, msg,
                   broken, stale, kills, losses, reviews, approvals, rebases,
                   badClose, badWrite, badPush, earlyIssue>>

Start ==
    /\ Free
    /\ \/ CurSt = "none" /\ Begin("first", 0, runs + 1, TRUE)
       \/ CurSt = "open" /\ cr /\ Begin("rev", 0, cur, FALSE)
       \/ CurSt = "open" /\ ~cr /\ appr # 0 /\ ~TwoLanded
          /\ Begin("two", appr, cur, FALSE)
       \/ CurSt = "merged" /\ appr # 0 /\ ~TwoLanded
          /\ Begin("two", appr, runs + 1, TRUE)

LoseClaim ==
    /\ run.pc = "check" /\ ~run.lost /\ losses < MaxLosses
    /\ losses' = losses + 1 /\ run' = [run EXCEPT !.lost = TRUE]
    /\ UNCHANGED <<hist, pr, cur, head, onBr, rec, late, host, appr, cr, msg,
                   broken, stale, runs, kills, reviews, approvals, rebases,
                   badClose, badWrite, badPush, earlyIssue>>

Rest == UNCHANGED <<hist, late, broken, stale, runs, kills, losses, reviews,
                    approvals, rebases>>

Check ==
    /\ run.pc = "check"
    /\ LET gone == ~run.own /\ pr[run.on].st # "open" IN
       run' = IF gone /\ CheckOpen THEN NoRun
              ELSE [run EXCEPT !.pc = "record", !.gone = gone]
    /\ UNCHANGED <<pr, cur, head, onBr, rec, host, appr, cr, msg, badClose,
                   badWrite, badPush, earlyIssue>> /\ Rest

(* `self` is the run's own record, `run`; `arch` says that it archived the *)
(* change, and `asked` that a mention started it.                          *)
Owes(self, arch, asked) ==
    IF self.lost
    THEN {"message"} \cup (IF asked THEN {"reply"} ELSE {})
         \cup (IF self.kind = "two" /\ ~self.own THEN {"line"} ELSE {})
         \cup (IF arch THEN {"issue", "link"} ELSE {})
    ELSE {"request"} \cup (IF self.kind = "two" THEN {"text"} ELSE {})
         \cup (IF self.kind = "rev" THEN {"text", "reply"} ELSE {})
         \cup (IF arch THEN {"issue", "link"} ELSE {})

(* A phase two, or a revision past phase one, may have archived the        *)
(* change, which leaves issues to file. Where a mention asked for a        *)
(* revision, a run that lost its claim owes the mention a reply, besides   *)
(* the message about the lost claim.                                       *)
Record ==
    /\ run.pc = "record"
    /\ \E arch \in {FALSE, run.kind = "two"
                             \/ (run.kind = "rev" /\ TwoLanded)},
          asked \in {FALSE, run.kind = "rev" /\ run.lost} :
         rec' = IF RecordFirst /\ (LostRecord \/ ~run.lost)
                THEN [rec EXCEPT ![run.id] =
                       [NoRec EXCEPT !.st = "open", !.kind = run.kind,
                          !.ap = run.ap, !.on = run.on, !.lost = run.lost,
                          !.owes = Owes(run, arch, asked)]]
                ELSE rec
    /\ msg' = IF run.lost THEN "none" ELSE msg
    /\ run' = [run EXCEPT !.pc = "push"]
    /\ UNCHANGED <<pr, cur, head, onBr, host, appr, cr, badClose, badWrite,
                   badPush, earlyIssue>> /\ Rest

(* A push reaches the pull request only while it is open, and ends the     *)
(* approval and the change request on it.                                  *)
Push ==
    /\ run.pc = "push"
    /\ badPush' = (badPush \/ run.gone)
    /\ IF ~run.own /\ pr[run.on].st = "open"
       THEN /\ pr' = [pr EXCEPT ![run.on].held = @ \cup {run.id}]
            /\ head' = run.id /\ onBr' = onBr \cup {run.id}
            /\ appr' = 0 /\ cr' = FALSE
       ELSE UNCHANGED <<pr, head, onBr, appr, cr>>
    /\ run' = [run EXCEPT !.pc = IF run.own THEN "open" ELSE "write"]
    /\ UNCHANGED <<cur, rec, host, msg, badClose, badWrite, earlyIssue>>
    /\ Rest

Open ==
    /\ run.pc = "open"
    /\ pr' = [pr EXCEPT ![run.on] = [st |-> "open", held |-> {run.id}]]
    /\ cur' = run.on /\ head' = run.id /\ onBr' = {run.id}
    /\ appr' = 0 /\ cr' = FALSE
    /\ run' = [run EXCEPT !.pc = "write"]
    /\ UNCHANGED <<rec, host, msg, badClose, badWrite, badPush, earlyIssue>>
    /\ Rest

(* ------------------------------- the writes ---------------------------- *)
Made(r, w) ==   \* the write reaches the code host
    /\ w # broken
    /\ host' = [host EXCEPT ![r][w] = @ + 1]
    /\ badWrite' = (badWrite \/ (w \in {"text", "line", "issue"} /\ ~Held(r)))
    /\ earlyIssue' = (earlyIssue \/ (w = "issue" /\ rec[r].lost
                        /\ msg # "answered" /\ pr[rec[r].on].st = "open"))
    /\ msg' = IF w = "message" /\ msg = "none" THEN "waiting" ELSE msg

Row(r, w) == rec' = [rec EXCEPT ![r].rows = @ \cup {w}]

(* A record closes rightly where every write it owes was made, is named in *)
(* the handoff or in the cycle's report, or has nothing left to be written *)
(* on. `Held` is the truth on the code host, which the rules may misread.  *)
RightClose(r) ==
    LET p == pr[rec[r].on]
        left == {w \in rec[r].owes : host[r][w] = 0}
    IN \/ host[r]["handoff"] > 0 \/ NoWords(r)
       \/ p.st \in {"none", "closed"} \/ ~Held(r)
       \/ p.st = "merged" /\ "issue" \notin left
       \/ p.st = "open" /\ left \subseteq
                             (IF RequestDrops(r) THEN {"request"} ELSE {})

Close(r) == /\ rec' = [rec EXCEPT ![r].st = "closed"]
            /\ badClose' = (badClose \/ ~RightClose(r))

RunWrites ==
    /\ run.pc = "write" /\ rec[run.id].st = "open"
    /\ LET r == run.id IN
       IF run.mid # "none"
       THEN /\ Row(r, run.mid) /\ run' = [run EXCEPT !.mid = "none"]
            /\ UNCHANGED <<host, badWrite, earlyIssue, msg, badClose>>
       ELSE IF Makes(r, TRUE) # {}
       THEN /\ \E w \in Makes(r, TRUE) :
                  Made(r, w) /\ run' = [run EXCEPT !.mid = w]
            /\ UNCHANGED <<rec, badClose>>
       ELSE /\ run' = NoRun
            /\ IF Waits(r) \/ Gives(r) # {} THEN UNCHANGED <<rec, badClose>>
               ELSE Close(r)
            /\ UNCHANGED <<host, badWrite, earlyIssue, msg>>
    /\ UNCHANGED <<pr, cur, head, onBr, appr, cr, badPush>> /\ Rest

(* With no record before the push, the run ends here, and what it owed is  *)
(* known to nobody.                                                        *)
RunWithoutRecord ==
    /\ run.pc = "write" /\ rec[run.id].st = "none" /\ run' = NoRun
    /\ badClose' = TRUE
    /\ UNCHANGED <<pr, cur, head, onBr, rec, host, appr, cr, msg, badWrite,
                   badPush, earlyIssue>> /\ Rest

(* -------------------------- a cycle's late finish ---------------------- *)
Newest(r) == rec[r].st = "open" /\ \A q \in Runs : q > r => rec[q].st = "none"
Settled(r) == {w \in Makes(r, FALSE) : host[r][w] > 0}

LateIdle == run.pc = "idle" \/ (~SkipsLiveRun /\ run.lost /\ run.pc = "write")
Late ==
    /\ LateIdle
    /\ IF late # NoWrite
       THEN /\ Row(late[1], late[2]) /\ late' = NoWrite
            /\ UNCHANGED <<host, badWrite, earlyIssue, msg, badClose>>
       ELSE \E r \in Runs :
            /\ Newest(r) /\ ~Waits(r)
            /\ PassesLeftClaim \/ ~stale \/ pr[rec[r].on].st # "open"
            /\ IF LooksFirst /\ Settled(r) # {}
               THEN /\ \E w \in Settled(r) : Row(r, w)
                    /\ UNCHANGED <<host, badWrite, earlyIssue, msg, badClose,
                                   late>>
               ELSE IF Makes(r, FALSE) # {}
               THEN /\ \E w \in Makes(r, FALSE) :
                          Made(r, w) /\ late' = <<r, w>>
                    /\ UNCHANGED <<rec, badClose>>
               ELSE /\ Close(r)
                    /\ UNCHANGED <<host, badWrite, earlyIssue, msg, late>>
    /\ UNCHANGED <<pr, cur, head, onBr, run, appr, cr, broken, stale, badPush,
                   counts>>

(* A person names the item to `igor run --claim` while its record is open. *)
(* The run refuses while the table calls for a write now, or, after a lost *)
(* claim, would call for one once the message is answered. Otherwise it    *)
(* closes the record and goes ahead, even with that message unanswered.    *)
(* The step is modelled only while the item's newest pull request is open  *)
(* and no killed run's claim is left. The record can be of an older one.   *)
StillOwed(r) ==
    IF ~Landed(r) THEN {}
    ELSE CASE pr[rec[r].on].st = "open" ->
                Unmade(r) \ (IF RequestDrops(r) THEN {"request"} ELSE {})
           [] pr[rec[r].on].st = "merged" -> Unmade(r) \cap {"issue"}
           [] OTHER -> {}
OpenRecs == {r \in Runs : rec[r].st = "open"}
Named ==
    /\ run.pc = "idle" /\ late = NoWrite /\ ~stale /\ runs < MaxRuns
    /\ CurSt = "open" /\ OpenRecs # {}
    /\ NamedRefuses => \A r \in OpenRecs : StillOwed(r) = {}
    /\ rec' = [r \in Runs |-> IF r \in OpenRecs
                              THEN [rec[r] EXCEPT !.st = "closed"] ELSE rec[r]]
    /\ badClose' = (badClose \/ \E r \in OpenRecs : ~RightClose(r))
    /\ runs' = runs + 1
    /\ run' = [NoRun EXCEPT !.pc = "check", !.id = runs + 1, !.kind = "rev",
                            !.on = cur]
    /\ hist' = [hist EXCEPT ![runs + 1] = run']
    /\ UNCHANGED <<pr, cur, head, onBr, late, host, appr, cr, msg, broken,
                   stale, kills, losses, reviews, approvals, rebases,
                   badWrite, badPush, earlyIssue>>

(* The process that takes over gives a left claim back. The catch-up it    *)
(* makes first is not modelled: since that may need a run, which an open   *)
(* record forbids, the claim stands while a record is open.                *)
GiveBack ==
    /\ stale /\ run.pc = "idle" /\ late = NoWrite /\ NoOpenRecord
    /\ stale' = FALSE
    /\ UNCHANGED <<pr, cur, head, onBr, run, rec, late, host, appr, cr, msg,
                   broken, counts, badClose, badWrite, badPush, earlyIssue>>

(* A write that has failed for a day.                                      *)
Tire(r) ==
    /\ run.pc = "idle" /\ late = NoWrite /\ Newest(r) /\ ~rec[r].tired
    /\ broken \in Makes(r, FALSE)
    /\ rec' = [rec EXCEPT ![r].tired = TRUE]
    /\ UNCHANGED <<pr, cur, head, onBr, run, late, host, appr, cr, msg, broken,
                   stale, counts, badClose, badWrite, badPush, earlyIssue>>

(* --------------------------- the world outside ------------------------- *)
Same == UNCHANGED <<hist, run, rec, late, host, stale, badClose, badWrite,
                    badPush, earlyIssue>>
Kill ==
    /\ run.pc # "idle" \/ late # NoWrite
    /\ kills < MaxKills /\ kills' = kills + 1
    /\ run' = NoRun /\ late' = NoWrite
    /\ stale' = (stale \/ (run.pc # "idle" /\ ~run.lost))
    /\ UNCHANGED <<hist, pr, cur, head, onBr, rec, host, appr, cr, msg,
                   broken, runs,
                   losses, reviews, approvals, rebases, badClose, badWrite,
                   badPush, earlyIssue>>
Break ==
    /\ broken = "none"
    /\ \E r \in Runs : rec[r].st = "open"
                       /\ broken' \in Unmade(r) \cup {"handoff"}
    /\ Same /\ UNCHANGED <<pr, cur, head, onBr, appr, cr, msg, counts>>
Approve ==
    /\ CurSt = "open" /\ appr = 0 /\ approvals < MaxApprovals
    /\ approvals' = approvals + 1 /\ appr' = approvals + 1
    /\ msg' = IF msg = "waiting" THEN "answered" ELSE msg
    /\ Same /\ UNCHANGED <<pr, cur, head, onBr, cr, broken, runs, kills,
                           losses, reviews, rebases>>
RequestChanges ==
    /\ CurSt = "open" /\ ~cr /\ reviews < MaxReviews
    /\ reviews' = reviews + 1 /\ cr' = TRUE
    /\ msg' = IF msg = "waiting" THEN "answered" ELSE msg
    /\ Same /\ UNCHANGED <<pr, cur, head, onBr, appr, broken, runs, kills,
                           losses, approvals, rebases>>
Answer ==
    /\ msg = "waiting" /\ msg' = "answered"
    /\ Same /\ UNCHANGED <<pr, cur, head, onBr, appr, cr, broken, counts>>
End(s) ==
    /\ CurSt = "open" /\ pr' = [pr EXCEPT ![cur].st = s]
    /\ Same /\ UNCHANGED <<cur, head, onBr, appr, cr, msg, broken, counts>>
Rebase ==
    /\ CurSt = "open" /\ rebases < MaxRebases /\ rebases' = rebases + 1
    /\ head' = 0 /\ onBr' = {} /\ appr' = 0 /\ cr' = FALSE
    /\ Same /\ UNCHANGED <<pr, cur, msg, broken, runs, kills, losses, reviews,
                           approvals>>

RunStep == Start \/ Check \/ Record \/ Push \/ Open \/ RunWrites
           \/ RunWithoutRecord
Next == \/ RunStep \/ LoseClaim \/ Late \/ GiveBack \/ Named
        \/ (\E r \in Runs : Tire(r))
        \/ Kill \/ Break \/ Approve \/ RequestChanges \/ Answer
        \/ End("merged") \/ End("closed") \/ Rebase

Spec == Init /\ [][Next]_vars /\ WF_vars(RunStep) /\ WF_vars(Late)
        /\ WF_vars(GiveBack)
        /\ WF_vars(\E r \in Runs : Tire(r))

(* ------------------------------ what must hold --------------------------*)
(* *Each write a run record lists is made once*                            *)
MadeOnce == \A r \in Runs, w \in Writes : host[r][w] <= 1
(* *What is still written depends on the pull request* and *What cannot be *)
(* written is handed off*: every write a run owes that still has somewhere *)
(* to go is made or handed off before the run's record closes, and every   *)
(* run that pushes has a record.                                           *)
NothingDropped == ~badClose
(* *What is still written depends on the pull request*: no title, body or  *)
(* opening line tells of a commit the pull request does not hold, and no   *)
(* issue is filed for one.                                                 *)
TextsAreTrue == ~badWrite
(* *What is still written depends on the pull request*: a lost claim's     *)
(* follow-up issues wait for an answer while the pull request is open.     *)
IssuesWait == ~earlyIssue
(* *Just before its push a run checks its pull request and logs its        *)
(* record*: no push follows a merge or close the check could see.          *)
NoPushWhenGone == ~badPush
(* *An artifact is at phase one until phase two has published on it*: an   *)
(* item's pull request holds at most one phase two's work, and no approval *)
(* is built twice.                                                         *)
Twos == {r \in Runs : hist[r].kind = "two" /\ r \in pr[hist[r].on].held}
BuiltOnce == \A q, r \in Twos : q # r =>
                 hist[q].on # hist[r].on /\ hist[q].ap # hist[r].ap
(* A spec merged with its approval comes to be built, unless the runs the  *)
(* model allows are used up or a lost claim's message defers the item.     *)
MergedIsBuilt == (CurSt = "merged" /\ appr # 0 /\ ~TwoLanded)
                 ~> (Twos # {} \/ runs = MaxRuns \/ msg = "waiting")
(* *What is still written depends on the pull request* and *What cannot be *)
(* written is handed off*: every record comes to be closed, or waits for an*)
(* answer to its message.                                                  *)
RecordsClose == \A r \in Runs :
    (rec[r].st = "open") ~> (rec[r].st = "closed" \/ msg = "waiting")
=============================================================================
