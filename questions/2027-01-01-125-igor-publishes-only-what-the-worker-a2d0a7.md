---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-125-igor-publishes-only-what-the-worker-a2d0a7.md"
---
## Question
#125 (Igor publishes only what the worker changed): should we cut the requirement that only matters on macOS?

The requirement: "Where execution's read of the working tree reports a file under a second name that differs only in Unicode normalisation from the name git's starting index holds for it, the artifact SHALL carry at most one entry for the file, under the held name."

Example: a repository stores a file named with an é written as two characters (e plus an accent). On macOS, git also reports it under the one-character é, so Igor would publish it twice. This can't happen on the file systems Linux servers normally use.

Instead of the requirement, Igor would change one git setting in its own clone (core.precomposeunicode=false). In tests that fixed every case except one: a worker on macOS deletes such a file and creates it again under the other spelling. It also doesn't work on HFS+, the older Mac disk format.
Recorded: adamstallard/igor questions branch (public)
## Answer
> Cut it and use the setting
