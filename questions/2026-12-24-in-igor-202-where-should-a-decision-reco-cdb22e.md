---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-202-where-should-a-decision-reco-cdb22e.md"
---
## Question
In igor #202, where should a decision record go when its discussion is more private than the repository the decision concerns?

*A record goes to no repository more visible than its discussion*: "The scribe SHALL write no record of a discussion into a repository more visible than the discussion's home repository, where public is more visible than internal and internal than private. A repository whose visibility cannot be read SHALL count as more visible. A MADR this keeps out of the repository its decision concerns SHALL be written in the home repository, and names the repository it concerns."

The last sentence is new, and an exception to decision 5 in #202's proposal: records live in the repository the decision concerns. Before, such a record was not written anywhere.

With the exception, the decision is kept, but someone looking only in the repository it concerns won't find it.
## Answer
> In the home repository (Recommended)
