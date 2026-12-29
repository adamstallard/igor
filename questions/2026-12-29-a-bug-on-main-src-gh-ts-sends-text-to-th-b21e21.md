---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-29"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-29-a-bug-on-main-src-gh-ts-sends-text-to-th-b21e21.md"
---
## Question
A bug on main: `src/gh.ts` sends text to the `gh` program without handling the error Node raises if `gh` exits before reading it. That unhandled error can stop the whole `igor serve` process. #288, which changes the same function and awaits your code review, doesn't fix it. Where should the fix go?
Recorded: adamstallard/igor questions branch (public)
## Answer
> Add it to #288
