---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-22"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-22-a-prose-cold-read-of-igor-s-ci-pin-updat-c62a86.md"
---
## Question
A prose cold read of igor's CI pin update (new branch ci/update-shared-skills-pins) raised 11 findings, all in the header comment of .github/workflows/spec-check.yml, which setup-ci copies byte-for-byte from shared-skills' spec-check template at 57619780: terms used before they are defined (decision record, evidence, setup-ci, the template), unclear references (whose, Without that line, makes the draft), and whether the pin-choosing rules cover every case. Editing them in igor would put the file out of sync with its pin and be overwritten by the next setup-ci --force. Keep all 11 as they are, per your 2026-11-11 rule for copied pinned text?
Inquisitor: a person must decide this (required by prose).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Keep as is
