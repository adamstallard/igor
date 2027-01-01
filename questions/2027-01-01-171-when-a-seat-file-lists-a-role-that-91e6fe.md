---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-171-when-a-seat-file-lists-a-role-that-91e6fe.md"
---
## Question
#171: when a seat file lists a role that doesn't exist, or a key Igor doesn't know, the spec says Igor's error must name it. If someone pastes their Claude token there by mistake, naming it would print the token. The code already hides it, which the spec doesn't allow yet. Should this requirement be added?

*A refusal prints no token and no control character from a seat file*: As an exception to every rule that a seat file's refusal names a value, the refusal SHALL hide text that begins `sk-ant-`, as a `claude setup-token` token does, and say to revoke it if it is one. It SHALL show control characters as escapes, so that no value can forge a line of output.
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, add it
