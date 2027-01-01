---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-125-igor-publishes-only-what-the-worker-50e77f.md"
---
## Question
#125 (Igor publishes only what the worker changed): the bug check found one more way to fool the new merge check. Should we fix it now?

It takes four git commands in a row. The worker cancels the merge, moves the branch back to an older commit, starts the same merge again, and leaves it unfinished. Igor then sees a merge in progress and publishes it, without the pull request commits that were dropped.

main has the same gap today. Your roles in igor-lore allow none of those commands, and a worker would have no normal reason to do this.

The rule now says the clone "still has the merge in progress". The fix would make it "still has the merge in progress on a HEAD that contains the branch", with a small code change and another bug check.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Leave it
