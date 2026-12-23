---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-when-the-worker-leaves-a-commit-s-goals-162d8e.md"
---
## Question
When the worker leaves a commit's goals file missing or empty, what does the Igor do? (igor #153, signed-publishing)

Requirement *Igor reads every goals file, and a commit message goes through prose check*: "Igor SHALL read every goals file a model step writes, for a post or a commit ... and SHALL count a missing or empty goals file as a failed attempt. Which step a commit's failed goals file goes back to is open."

The goals file names the readers prose writes the commit message for; the worker writes it. #153's general rule returns a failed check to the model step that wrote the text, at most twice. But #153 has no path that starts the worker again, #189 forbids a third worker start for checks, and #150's run steps are model-checked in order, so sending it back to the worker adds a re-entry path to fit into each. Failing the item needs no new path but discards a whole worker run for a missing side file and waits for a person. Nothing measured says how often a worker omits the file.
## Answer
> Back to the worker, once (Recommended)
