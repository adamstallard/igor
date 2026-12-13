-------------------------------- MODULE Filing --------------------------------
(***************************************************************************)
(* One mention asking an Igor to file an issue, under the OpenSpec change  *)
(* `mention-work`'s rules for the filing run and for the serving process   *)
(* that finds a filed issue with no reply.                                 *)
(*                                                                         *)
(* Two writers share the execution log's records of the mention: the       *)
(* filing run, and the cycle of the process serving the role, which reads  *)
(* those records to decide whether to start a filing run or to post the    *)
(* fixed reply with the issue's link. The run writes its start record,     *)
(* then its intent record naming the mention, the repository and an        *)
(* identifier, then opens the issue, carrying that identifier, through     *)
(* `createIssue`, then records the issue's URL, then replies, then writes  *)
(* its end record, each a separate step, so a crash can fall between any   *)
(* two. A crash ends the run; the process restarts at once with a new id,  *)
(* so a start record of the old id belongs to a process that no longer     *)
(* serves the role. Only one process serves a role at a time               *)
(* (`role-process`). A `createIssue` call may also fail, before or after   *)
(* GitHub opened the issue; the run then lists what the App opened, as     *)
(* below.                                                                  *)
(*                                                                         *)
(* A filing run that finds an intent record with no URL record lists the   *)
(* issues the App opened in that repository since the intent, and where    *)
(* one carries the intent's identifier, records its URL instead of filing  *)
(* again. GitHub listed an issue the App had just opened 12 seconds after  *)
(* opening it, measured on 2026-12-13; the run lists at least 60 seconds   *)
(* after the intent plus `createIssue`'s timeout, and the model takes that *)
(* listing as complete: it holds every issue the App opened by then.       *)
(*                                                                         *)
(* Each rule the model showed the change must have is a TRUE/FALSE         *)
(* constant, TRUE in the change as specified. Each file in negative/ turns *)
(* one off, and TLC run on it finds the violation the file's comment       *)
(* names.                                                                  *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
    MaxCrashes,
    LookUpIntent,   \* a run lists what the App opened: before filing, where it finds an intent
                    \* with no URL, and after a failed `createIssue` call
    SkipLiveRun     \* the cycle posts no fixed reply while the filing run that wrote the URL is still going

VARIABLES
    pid,        \* the serving process's id
    start,      \* <<state, pid>> of the latest start record: state "none", "open" or "closed"
    intent,     \* an intent record names the mention
    url,        \* a URL record names the mention
    issues,     \* issues opened that carry the mention's intent identifier
    replies,    \* replies that answer the mention
    step,       \* the run's next step, or "none" where no run is going in this process
    crashes

vars == <<pid, start, intent, url, issues, replies, step, crashes>>

Init ==
    /\ pid = 0 /\ start = <<"none", 0>> /\ intent = FALSE /\ url = FALSE
    /\ issues = 0 /\ replies = 0 /\ step = "none" /\ crashes = 0

(* A cycle of the serving process. It reads the start record: while one is
   open under the serving process's own id, a run is still going and the
   cycle takes no step; one under an older id belongs to a process that no
   longer serves the role, and the cycle treats it as no run. SkipLiveRun
   acts only through CycleBeside, below, which is enabled only with it off.
   Where a URL record names the mention and
   no reply answers it, it posts the fixed reply with the issue's link and
   starts no run (*A filed issue with no reply gets one*). Otherwise, where
   no reply answers the mention, it starts a filing run. *)
LiveRun == start[1] = "open" /\ start[2] = pid

Cycle ==
    /\ ~LiveRun /\ replies = 0
    /\ IF url
         THEN /\ replies' = replies + 1
              /\ UNCHANGED <<start, step>>
         ELSE /\ start' = <<"open", pid>> /\ step' = "check"
              /\ UNCHANGED replies
    /\ UNCHANGED <<pid, intent, url, issues, crashes>>

(* The run's first step: with an intent and no URL, look for the issue an
   earlier run may have opened. *)
Check ==
    /\ step = "check"
    /\ IF LookUpIntent /\ intent /\ issues > 0
         THEN /\ url' = TRUE /\ step' = "reply"
         ELSE /\ step' = "intent" /\ UNCHANGED url
    /\ UNCHANGED <<pid, start, intent, issues, replies, crashes>>

WriteIntent ==
    /\ step = "intent"
    /\ intent' = TRUE /\ step' = "create"
    /\ UNCHANGED <<pid, start, url, issues, replies, crashes>>

Create ==
    /\ step = "create"
    /\ issues' = issues + 1 /\ step' = "url"
    /\ UNCHANGED <<pid, start, intent, url, replies, crashes>>

(* The call fails, by a timeout or otherwise, whether or not GitHub opened
   the issue. The run lists
   what the App opened since its intent: where an issue carries the intent's
   identifier it
   records the URL and replies as for a filed issue, and otherwise replies
   that it could not file, which also answers the mention. *)
CreateTimesOut ==
    /\ step = "create"
    /\ issues' \in {issues, issues + 1} /\ step' = "recheck"
    /\ UNCHANGED <<pid, start, intent, url, replies, crashes>>

Recheck ==
    /\ step = "recheck"
    /\ IF LookUpIntent /\ issues > 0
         THEN /\ url' = TRUE /\ step' = "reply"
         ELSE /\ step' = "reply" /\ UNCHANGED url
    /\ UNCHANGED <<pid, start, intent, issues, replies, crashes>>

WriteUrl ==
    /\ step = "url"
    /\ url' = TRUE /\ step' = "reply"
    /\ UNCHANGED <<pid, start, intent, issues, replies, crashes>>

Reply ==
    /\ step = "reply"
    /\ replies' = replies + 1 /\ step' = "end"
    /\ UNCHANGED <<pid, start, intent, url, issues, crashes>>

End ==
    /\ step = "end"
    /\ start' = <<"closed", pid>> /\ step' = "none"
    /\ UNCHANGED <<pid, intent, url, issues, replies, crashes>>

(* The process stops and restarts with a new id. Its run ends where it was. *)
Crash ==
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1 /\ pid' = pid + 1 /\ step' = "none"
    /\ UNCHANGED <<start, intent, url, issues, replies>>

(* Without SkipLiveRun, a cycle can read the records while the run is still
   going in the same process, as a second process could if two served the
   role. The model lets a cycle run beside the run to show what that costs. *)
CycleBeside ==
    /\ ~SkipLiveRun /\ step # "none" /\ replies = 0 /\ url
    /\ replies' = replies + 1
    /\ UNCHANGED <<pid, start, intent, url, issues, step, crashes>>

Next ==
    \/ Cycle \/ Check \/ WriteIntent \/ Create \/ CreateTimesOut \/ Recheck
    \/ WriteUrl \/ Reply \/ End
    \/ Crash \/ CycleBeside

Spec == Init /\ [][Next]_vars /\ WF_vars(Cycle) /\ WF_vars(Check) /\ WF_vars(WriteIntent)
                              /\ WF_vars(Create) /\ WF_vars(WriteUrl) /\ WF_vars(Reply)
                              /\ WF_vars(End) /\ WF_vars(Recheck)

(* ---------------------------- properties ------------------------------- *)

TypeOK ==
    /\ step \in {"none", "check", "intent", "create", "recheck", "url", "reply", "end"}
    /\ start[1] \in {"none", "open", "closed"}

\* *A filing run records its intent before it files*: a crash between
\* `createIssue` and the URL record files no second issue.
NoSecondIssue == issues <= 1

\* *A filed issue with no reply gets one*, with the rule that SkipLiveRun TRUE
\* keeps and its negative file turns off: the fixed reply and the run's own reply never both answer the mention.
NoSecondReply == replies <= 1

\* The mention is answered, however the crashes fall.
Answered == <>(replies >= 1)
=============================================================================
