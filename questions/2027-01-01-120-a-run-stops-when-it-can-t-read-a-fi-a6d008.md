---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-120-a-run-stops-when-it-can-t-read-a-fi-a6d008.md"
---
## Question
#120 (a run stops when it can't read a file): what should Igor do when there are too many unreadable files to name in one comment?

Today the comment names every one. At about 1,500 files it's longer than GitHub allows (65,536 characters), so posting it fails and nobody is told why the run stopped.

The rule I'd add to "An unreadable path is named in a form markup cannot alter":

"Where naming every path would pass the host's limit, it SHALL name as many as fit and give the number left out."

Example: a worker leaves 2,000 unreadable files. The comment names as many as fit, then says how many more there are.
Recorded: adamstallard/igor questions branch (public)
## Answer
> Name as many as fit
