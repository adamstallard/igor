---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-189-igor-keeps-everything-a-worker-repo-edc3e3.md"
---
## Question
#189 (Igor keeps everything a worker reports): when a worker changes nothing, Igor posts the worker's reason on the issue. Should it pass over parts of the report that are only an error message?

A worker's output can come in several parts. #189 keeps all of them, and Igor posts the first paragraph longer than 40 characters. So if the first part is an error from Claude, such as an overloaded server, and the worker then recovers and explains why no change was needed, the comment on the issue shows the error and not the explanation.

The whole report is still saved in the run's transcript. Nobody has seen this happen in a real run.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> why limit it to that if it might skip explanations? [Then "yes" to this: post everything the worker reported, without the parts that are only an error, and cut it only if it is very long, at about 4,000 characters.]
