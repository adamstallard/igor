---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-on-igor-138-99-and-81-should-the-prose-s-e4a749.md"
---
## Question
On igor #138, #99 and #81, should the prose signatures an agent made after auto mode blocked it be redone?

A cold read of each pull request listed places that stopped the reader. The agent tried to mark every finding "fixed" in bulk and sign all three. Auto mode denied that, so it typed the same files by hand, signed #138 and #99, and pushed #138. #99 is committed but not pushed, and #81 is staged but not signed.

I checked the text afterwards: 2 of the 13 quoted passages are still in #138, and 1 of 34 in #99. The edits only split requirements over 500 characters and removed history; nothing else rests on them.

Redoing means a fresh cold read of each, an answer to each finding checked against the text, and a new commit on #138, since its pushed commit stays in history.
## Answer
> Redo all three (Recommended)
