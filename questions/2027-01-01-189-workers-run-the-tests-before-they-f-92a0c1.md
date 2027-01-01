---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-189-workers-run-the-tests-before-they-f-92a0c1.md"
---
## Question
#189 (workers run the tests before they finish): a slow test run could lose a worker's finished change. Should we prevent that now?

Claude Code gives each command 2 minutes, or up to 10 if the worker asks for more. By default, a command that runs longer isn't stopped. It moves to the background, and the worker can end its turn while the tests still run.

In a simulated worker, Igor then did one of two things. Either it gave up after 5 quiet minutes and published nothing, or the pull request said only "Waiting for the suite to end" and the test results were lost. Nobody has seen a real worker do this yet, but telling workers to run tests makes it likelier.

The fix is one setting for workers, CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1. A command that runs too long is then stopped, and the worker reports that it could not finish. #189's instructions already assume this. The cost is that workers can no longer run anything in the background.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> we need to let igor workers run things in the background. if the final round of tests should be run in the foreground so the igor worker doesn't get cut-off, can't we advise them not to run the tests in the background? All their other work should be done before they start the tests, right?
