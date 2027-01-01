-------------------------------- MODULE Filing --------------------------------
(***************************************************************************)
(* One mention asking an Igor to file an issue, under the OpenSpec change  *)
(* `mention-work`'s rules for a filing: the steps by which the process     *)
(* serving a role opens the issue itself, starting no run.                 *)
(*                                                                         *)
(* A filing writes its intent record, naming the mention, the repository   *)
(* and an identifier, then opens the issue, carrying that identifier,      *)
(* through `createIssue`, then records the issue's URL, then replies with  *)
(* its link. Each is a separate step, so a crash can fall between any two. *)
(* The process keeps track of its filings under way only in memory, so a   *)
(* crash ends the filing, and the process that restarts holds none under   *)
(* way. The process's cycles read the same records to decide whether to go *)
(* on with a filing or to post the reply with the link. Only one process   *)
(* serves a role at a time (`role-process`). A `createIssue` call may also *)
(* fail, before or after GitHub opened the issue; the filing then lists the  *)
(* issues opened by the GitHub App the Igor acts as, as below.             *)
(*                                                                         *)
(* A filing that finds an intent record with no URL record lists the issues *)
(* the App opened in that repository since the intent, and where one       *)
(* carries the intent's identifier, records its URL instead of filing      *)
(* again. GitHub listed an issue the App had just opened 12 seconds after  *)
(* opening it, measured on 2026-12-13; the filing lists at least 60 seconds *)
(* after the intent plus `createIssue`'s timeout, and the model takes that *)
(* listing as complete: it holds every issue the App opened by then.       *)
(*                                                                         *)
(* A person's stop before the issue is opened ends the filing with nothing *)
(* written to the tracker, so the model leaves it out.                     *)
(*                                                                         *)
(* Each rule the model showed the change must have is a TRUE/FALSE         *)
(* constant, TRUE in the change as specified. Each file in negative/ turns *)
(* one off, and TLC run on it finds the violation the file's comment       *)
(* names.                                                                  *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS
    MaxCrashes,
    LookUpIntent,   \* a filing lists what the App opened: before filing, where it finds an intent
                    \* with no URL, and after a failed `createIssue` call
    SkipLiveFiling  \* the cycle posts no reply while the filing that wrote the URL is still going

VARIABLES
    intent,     \* an intent record names the mention
    url,        \* a URL record names the mention
    issues,     \* issues opened that carry the mention's intent identifier
    replies,    \* replies that answer the mention
    step,       \* the filing's next step, or "none" where the process's memory holds none under way
    crashes,
    tries       \* failed tries recorded for the mention

vars == <<intent, url, issues, replies, step, crashes, tries>>

Init ==
    /\ intent = FALSE /\ url = FALSE
    /\ issues = 0 /\ replies = 0 /\ step = "none" /\ crashes = 0
    /\ tries = 0

(* A cycle of the serving process. It checks its own filings in memory:
   while one is under way for the mention, the cycle takes no step, as *One
   filing at a time for a mention* has it. Cycle always skips a filing under
   way. Setting SkipLiveFiling to FALSE enables a separate action,
   CycleBeside, below, which acts beside one. Where a URL record names the mention
   and no reply answers it, the cycle posts the reply with the issue's link
   (*A filed issue's link is posted once, despite a stop*). Otherwise, where
   no reply answers the mention, it starts a filing or goes on with an
   unfinished one. A cycle here sees every reply already posted, which *One
   filing at a time for a mention* ensures for a process's own filings by
   waiting 60 seconds after one ends. The model leaves out the one case it
   does not cover, a process that stops within those 60 seconds, whose
   successor may repeat the reply. *)
LiveFiling == step # "none"

Cycle ==
    /\ ~LiveFiling /\ replies = 0
    /\ IF url
         THEN /\ replies' = replies + 1
              /\ UNCHANGED step
         ELSE /\ step' = "check"
              /\ UNCHANGED replies
    /\ UNCHANGED <<intent, url, issues, crashes, tries>>

(* The filing's first step: with an intent and no URL, look for the issue
   that the process may have opened before it stopped. *)
Check ==
    /\ step = "check"
    /\ IF LookUpIntent /\ intent /\ issues > 0
         THEN /\ url' = TRUE /\ step' = "reply"
         ELSE /\ step' = "intent" /\ UNCHANGED url
    /\ UNCHANGED <<intent, issues, replies, crashes, tries>>

WriteIntent ==
    /\ step = "intent"
    /\ intent' = TRUE /\ step' = "create"
    /\ UNCHANGED <<url, issues, replies, crashes, tries>>

Create ==
    /\ step = "create"
    /\ issues' = issues + 1 /\ step' = "url"
    /\ UNCHANGED <<intent, url, replies, crashes, tries>>

(* The call fails, by a timeout or otherwise, whether or not GitHub opened
   the issue. The filing lists what the App opened since its intent: where an
   issue carries the intent's identifier it records the URL and replies with
   the link. Where none does and the failure has a cure key, the mention's first
   two failed tries are recorded with no reply, and a later cycle starts the
   filing again. The third, and any failure without a cure key, gets a reply
   that the Igor could not file, which also answers the mention (*A filing
   that fails says so*). The model does not count the third, since nothing
   reads the count after the reply. *)
CreateTimesOut ==
    /\ step = "create"
    /\ issues' \in {issues, issues + 1} /\ step' = "recheck"
    /\ UNCHANGED <<intent, url, replies, crashes, tries>>

Recheck ==
    /\ step = "recheck"
    /\ IF LookUpIntent /\ issues > 0
         THEN /\ url' = TRUE /\ step' = "reply" /\ UNCHANGED tries
         ELSE /\ UNCHANGED url
              /\ \/ /\ step' = "reply"  \* no cure key, or the third try
                    /\ UNCHANGED tries
                 \/ tries < 2 /\ tries' = tries + 1 /\ step' = "none"
    /\ UNCHANGED <<intent, issues, replies, crashes>>

WriteUrl ==
    /\ step = "url"
    /\ url' = TRUE /\ step' = "reply"
    /\ UNCHANGED <<intent, issues, replies, crashes, tries>>

Reply ==
    /\ step = "reply"
    /\ replies' = replies + 1 /\ step' = "end"
    /\ UNCHANGED <<intent, url, issues, crashes, tries>>

End ==
    /\ step = "end"
    /\ step' = "none"
    /\ UNCHANGED <<intent, url, issues, replies, crashes, tries>>

(* The process stops and restarts. Its filing ends where it was, and the new
   process's memory holds none. *)
Crash ==
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1 /\ step' = "none"
    /\ UNCHANGED <<intent, url, issues, replies, tries>>

(* Without SkipLiveFiling, a cycle can read the records while the filing is
   still going in the same process. The model lets a cycle act beside the
   filing to show what that costs. *)
CycleBeside ==
    /\ ~SkipLiveFiling /\ step # "none" /\ replies = 0 /\ url
    /\ replies' = replies + 1
    /\ UNCHANGED <<intent, url, issues, step, crashes, tries>>

Next ==
    \/ Cycle \/ Check \/ WriteIntent \/ Create \/ CreateTimesOut \/ Recheck
    \/ WriteUrl \/ Reply \/ End
    \/ Crash \/ CycleBeside

Spec == Init /\ [][Next]_vars /\ WF_vars(Cycle) /\ WF_vars(Check) /\ WF_vars(WriteIntent)
                              /\ WF_vars(Create) /\ WF_vars(WriteUrl) /\ WF_vars(Reply)
                              /\ WF_vars(End) /\ WF_vars(Recheck)

(* ---------------------------- properties ------------------------------- *)

TypeOK ==
    /\ tries \in 0..2
    /\ step \in {"none", "check", "intent", "create", "recheck", "url", "reply", "end"}

\* *A filing looks for an issue it may already have opened*: a crash between
\* `createIssue` and the URL record files no second issue.
NoSecondIssue == issues <= 1

\* *One filing at a time for a mention*, the rule that SkipLiveFiling TRUE
\* keeps and its negative file turns off: the filing and a cycle beside it
\* never both reply.
NoSecondReply == replies <= 1

\* The mention is answered, however the crashes fall.
Answered == <>(replies >= 1)
=============================================================================
