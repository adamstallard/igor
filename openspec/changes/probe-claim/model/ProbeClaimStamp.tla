---------------------------- MODULE ProbeClaimStamp ----------------------------
(**************************************************************************)
(* What ends a probe row whose Igor has stopped keeping it alive, in the  *)
(* OpenSpec change `probe-claim`. The other models hold no clock: a row   *)
(* is in the log or it is not. This one separates the time stamped in a   *)
(* row from the moment the row lands in the log. It checks the design the *)
(* change specifies, and two designs it turns down, against rows that     *)
(* land long after their stamps.                                          *)
(*                                                                        *)
(* One Igor, A, holds one probe row, stamped at minute 0 and in the log.  *)
(* A appends keepalive rows and at most one run row, each stamped when A  *)
(* begins its append. An append lands at once, is lost, or stays in       *)
(* flight and lands at any later minute:                                  *)
(*   - with LateLanding TRUE, as in the store the change uses, an append  *)
(*     A gave up at its deadline may still land later;                    *)
(*   - with RunDeadline FALSE a run row's append has no deadline, so A    *)
(*     may go on retrying it, and it lands late with its first stamp.     *)
(* A second Igor, B, whose clock runs Skew minutes ahead of A's, reads    *)
(* the log at any minute. Once a read shows it A's row ended, B acts on   *)
(* that: it bids for the probe itself, or judges the cooldown without A's *)
(* run. The properties say that what B acted on stays true.               *)
(*                                                                        *)
(* With ByStamps FALSE, as specified ("A stale probe row lapses by a void *)
(* row, not by its age"), a row's age ends nothing. B, reading A's row    *)
(* with its newest stamp more than LapseBound minutes old, appends a void *)
(* row naming it, and acts only once a read shows the row ended, by that  *)
(* void row or by A's run row. The row's end is its first run or void row *)
(* in storage order ("A run row settles only as its probe row's end"), so *)
(* a keepalive or run row landing after the void row changes nothing,     *)
(* whatever its stamp.                                                    *)
(*                                                                        *)
(* With ByStamps TRUE the row ends by its stamps, a design the change     *)
(* turns down. A reader reads the row as lapsed once its clock is more    *)
(* than LapseBound minutes past the newest stamp. So that a keepalive     *)
(* landing after such a read cannot revive the row, a gap of Gap minutes  *)
(* between two consecutive stamps ends it for good, and a run row stamped *)
(* after such a gap settles nothing. Gap is 14: a reader 5 minutes ahead  *)
(* reads the lapse 15 minutes after the newest stamp, so a keepalive that *)
(* lands in time after that read is stamped at least 14 minutes after it. *)
(* The design is safe where every row lands as it is stamped or never:    *)
(* ProbeClaimStampOnTime.cfg passes. Where a given-up keepalive lands     *)
(* late it revives a row B read as lapsed, in                             *)
(* negative/NoVoidRowLateKeepaliveStamp.cfg, and where a retried run row  *)
(* lands late it settles a cooldown B judged without it, in               *)
(* negative/NoVoidRowLateRunStamp.cfg.                                    *)
(*                                                                        *)
(* With WriterCancels TRUE, a second design the change turns down, every  *)
(* append has a deadline and A, on giving one up, appends a cancel row    *)
(* naming it, which readers obey by ignoring the given-up row. The cancel *)
(* row is an append like any other, so it can be lost while the row it    *)
(* names lands late: negative/NoVoidRowCancelsStamp.cfg.                  *)
(*                                                                        *)
(* With Reliable TRUE, A's keepalives all land and are at most            *)
(* MaxLiveGap minutes apart, as a live row's are, and LiveRowKept checks  *)
(* that B never voids the row or acts while A works its item.             *)
(*                                                                        *)
(* What the model leaves out. Here every row lands at the end of the log. *)
(* A row filed late into the earlier day's file lands ahead of rows       *)
(* already in the log; ProbeClaimJudge.tla lets a probe row or a          *)
(* judgement row land so, and, with RunsLate TRUE, a run row too, even    *)
(* ahead of the void row that lapsed its probe row. B's void row always   *)
(* lands. If it were lost, A's probe row would go on keeping other Igors  *)
(* out of the scope, which breaks no property here. The 30-second append  *)
(* deadline is under the model's one-minute step, so a row that meets     *)
(* that deadline lands in the same minute as its stamp.                   *)
(**************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
    ByStamps,     \* a probe row ends by its stamps; FALSE, as specified: by a void row
    LateLanding,  \* an append its Igor gave up may land later
    RunDeadline,  \* a run row's append is given up at a deadline, not retried
    WriterCancels,\* A appends a cancel row for each append it gives up
    Reliable,     \* A's keepalives all land, at most MaxLiveGap minutes apart
    Skew,         \* minutes B's clock runs ahead of A's
    LapseBound,   \* the probe lapse bound, in minutes
    Gap,          \* with ByStamps, the gap between stamps that ends a row for good
    MaxLiveGap,   \* the most minutes between a live row's stamps
    MaxTime,      \* the model stops the clock here
    MaxKeeps      \* keepalive appends A begins

VARIABLES now, log, flight, lastKeep, keeps, ran, voided, acted, settledWhenActed

vars == <<now, log, flight, lastKeep, keeps, ran, voided, acted, settledWhenActed>>

Row(t, s) == [t |-> t, stamp |-> s, of |-> "none"]
Cancel(t, s) == [t |-> "cancel", stamp |-> s, of |-> t]
\* A gives up an append of kind t stamped s, which may still land. With
\* WriterCancels, A appends a cancel row for it, which lands at once or is lost.
GiveUp(t, s) ==
    /\ flight' = flight \cup {Row(t, s)}
    /\ \/ log' = log
       \/ WriterCancels /\ log' = Append(log, Cancel(t, s))
Max(S) == CHOOSE m \in S : \A n \in S : n <= m

Idx(lg, t) == {k \in 1..Len(lg) : lg[k].t = t}
\* A row its writer cancelled: a cancel row carries the stamp and kind of the
\* row it names, and readers ignore that row wherever it lands.
Cancelled(lg, k) == \E j \in Idx(lg, "cancel") :
                       lg[j].stamp = lg[k].stamp /\ lg[j].of = lg[k].t
Live(lg, t) == {k \in Idx(lg, t) : ~Cancelled(lg, k)}
\* The stamps a lapse is read from: the probe row's and its keepalives'.
LiveStamps(lg) == {lg[k].stamp : k \in Idx(lg, "probe") \cup Live(lg, "keep")}
Newest(lg) == Max(LiveStamps(lg))
\* A reader whose clock reads c finds the row stale.
Stale(lg, c) == c > Newest(lg) + LapseBound

\* ---- As specified: the row ends at its first run or void row ------------
EndsV(lg) == Idx(lg, "run") \cup Idx(lg, "void")
EndedV(lg) == EndsV(lg) # {}
SettlesV(lg) == \E k \in Idx(lg, "run") : \A j \in EndsV(lg) : k <= j

\* ---- The design turned down: the row ends by its stamps -----------------
\* The stamps S hold a gap: two of them, with none of S between, are Gap or
\* more apart. A stamp landing later between the two closes the gap.
HasGap(S) ==
    \E s, u \in S :
        /\ u >= s + Gap
        /\ ~(\E v \in S : s < v /\ v < u)
RunStamps(lg) == {lg[k].stamp : k \in Live(lg, "run")}
EndedS(lg, c) == \/ Live(lg, "run") # {}
                 \/ Stale(lg, c)
                 \/ HasGap(LiveStamps(lg))
\* A run row settles unless a gap comes before its stamp.
SettlesS(lg) == \E r \in RunStamps(lg) :
                   ~HasGap({s \in LiveStamps(lg) \cup {r} : s <= r})

Ended(lg, c) == IF ByStamps THEN EndedS(lg, c) ELSE EndedV(lg)
Settles(lg) == IF ByStamps THEN SettlesS(lg) ELSE SettlesV(lg)

Init ==
    /\ now = 0 /\ log = <<Row("probe", 0)>> /\ flight = {}
    /\ lastKeep = 0 /\ keeps = 0 /\ ran = FALSE /\ voided = FALSE
    /\ acted = FALSE /\ settledWhenActed = FALSE

Tick ==
    /\ now < MaxTime
    /\ Reliable /\ ~ran => now + 1 <= lastKeep + MaxLiveGap
    /\ now' = now + 1
    /\ UNCHANGED <<log, flight, lastKeep, keeps, ran, voided, acted, settledWhenActed>>

\* A begins a keepalive's append, stamped now. It lands at once, is lost, or
\* is given up and may land later.
Keepalive ==
    /\ ~ran /\ keeps < MaxKeeps /\ now > lastKeep
    /\ lastKeep' = now /\ keeps' = keeps + 1
    /\ \/ log' = Append(log, Row("keep", now)) /\ flight' = flight
       \/ ~Reliable /\ UNCHANGED <<log, flight>>
       \/ ~Reliable /\ LateLanding /\ GiveUp("keep", now)
    /\ UNCHANGED <<now, ran, voided, acted, settledWhenActed>>

\* A begins its run row's append, stamped now. It lands at once; or it stays
\* in flight, retried where the run row has no deadline, or given up at its
\* deadline where LateLanding lets a given-up append land.
Run ==
    /\ ~ran /\ ran' = TRUE
    /\ \/ log' = Append(log, Row("run", now)) /\ flight' = flight
       \/ ~Reliable /\ ~RunDeadline /\ flight' = flight \cup {Row("run", now)} /\ log' = log
       \/ ~Reliable /\ RunDeadline /\ LateLanding /\ GiveUp("run", now)
    /\ UNCHANGED <<now, lastKeep, keeps, voided, acted, settledWhenActed>>

Land ==
    /\ \E r \in flight : log' = Append(log, r) /\ flight' = flight \ {r}
    /\ UNCHANGED <<now, lastKeep, keeps, ran, voided, acted, settledWhenActed>>

\* B, as specified, finds the row stale and unended, and appends a void row.
Void ==
    /\ ~ByStamps /\ ~voided /\ ~EndedV(log) /\ Stale(log, now + Skew)
    /\ voided' = TRUE /\ log' = Append(log, Row("void", now + Skew))
    /\ UNCHANGED <<now, flight, lastKeep, keeps, ran, acted, settledWhenActed>>

\* B's read shows the row ended, and B acts on it.
Act ==
    /\ ~acted /\ Ended(log, now + Skew)
    /\ acted' = TRUE /\ settledWhenActed' = Settles(log)
    /\ UNCHANGED <<now, log, flight, lastKeep, keeps, ran, voided>>

\* The clock has stopped: the model stutters, so that TLC reports no deadlock.
Done == now = MaxTime /\ UNCHANGED vars

Next == Tick \/ Keepalive \/ Run \/ Land \/ Void \/ Act \/ Done

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ now \in 0..MaxTime /\ lastKeep \in 0..MaxTime /\ keeps \in 0..MaxKeeps
    /\ ran \in BOOLEAN /\ voided \in BOOLEAN /\ acted \in BOOLEAN
    /\ settledWhenActed \in BOOLEAN
    /\ \A k \in 1..Len(log) : log[k].t \in {"probe", "keep", "run", "void", "cancel"}
    /\ \A r \in flight : r.t \in {"keep", "run"}

\* Requirement "A stale probe row lapses by a void row, not by its age":
\* once an Igor has acted on a probe row's end, it never again reads the row as
\* holding the scope.
NoRevive == acted => Ended(log, now + Skew)

\* Requirement "A run row settles only as its probe row's end": a run row
\* that had not settled when an Igor acted on its probe row's end never
\* settles afterwards.
NoLateSettle == acted /\ Settles(log) => settledWhenActed

\* Requirement "A stale probe row lapses by a void row, not by its age", with
\* its scenario "A reader's clock within the skew does not lapse a live row":
\* while A's keepalives land, no Igor voids A's row or acts on its end before
\* A's run row lands.
LiveRowKept == Reliable /\ Idx(log, "run") = {} => ~voided /\ ~acted
===============================================================================
