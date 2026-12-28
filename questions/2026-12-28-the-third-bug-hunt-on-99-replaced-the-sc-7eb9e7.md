---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-28"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-28-the-third-bug-hunt-on-99-replaced-the-sc-7eb9e7.md"
---
## Question
The third bug hunt on #99 replaced the scattered choices of which copy of an item to judge with a single one, and fixed nine bugs. It too stopped at its limit, with one fix of about ten lines unread by a fresh bug finder: `keepingMergeability` in `src/discovery.ts`. When GitHub answers "unknown" to whether a pull request still merges, that function keeps the answer from a moment earlier. The session that ran the hunts has since read it and found no bug; its worst case looks like one unneeded update of a pull request. What should happen now?
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> One more hunt, on that function
