---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-189-workers-run-the-tests-before-they-f-8460bc.md"
---
## Question
#189 (workers run the tests before they finish): where should Igor set the 25-minute limit for commands?

It is set as an environment variable now. Claude Code's documentation says a settings file in the repository being worked on overrides that. So a repository that sets 5 minutes would bring the old problem back, and one that sets more than 30 would make Igor stop a worker whose tests are still running.

Passing the limit on the command line, with claude --settings, outranks those files. It also makes the spec smaller, because the rule about the worker's environment no longer has to change, here or in #171 and #175.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Pass it on the command line
