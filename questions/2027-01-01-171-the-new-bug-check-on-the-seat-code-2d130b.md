---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-171-the-new-bug-check-on-the-seat-code-2d130b.md"
---
## Question
#171: the new bug check on the seat code also reached its limit of three rounds. It fixed 22 more bugs, and the fixes from each of the first two rounds had bugs of their own. The agent traced most of them to two causes. Several places each work out for themselves when a seat with a problem can be tried again, and they disagreed. And the message for a refused run works out a seat's state separately from the code that picks seats. The simpler design is to work out each answer in one place, and have the rest of the code use it. The last three fixes have had no bug check. What should happen before you review the code?
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Simplify it now, then check it
