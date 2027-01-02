---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-189-igor-keeps-everything-a-worker-repo-406d10.md"
---
## Question
#189 (Igor keeps everything a worker reports): the bug check used up its three rounds, and the last round's fix, one condition, was not checked again. Should an agent check it?

The condition is `onlyAnError` in `src/execute.ts`, for a worker that ends with a failure. If all it reported was an error message, Igor saves no transcript, because the error is recorded elsewhere. If it reported anything else, Igor keeps it. Before the fix, a worker that gave a good report and then failed lost that report.

If the condition were wrong, a failed run's report could be lost, or an error message could replace the issue's earlier transcript. It doesn't affect code or pull requests.

I read the condition and found nothing wrong. Tests cover a lone error, a lone good report, and a report in two parts. All tests pass.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> why are we losing a good report just because there's an error? [Then "yes" to this: the bug check of the new rule for the posted reason also covers this condition.]
