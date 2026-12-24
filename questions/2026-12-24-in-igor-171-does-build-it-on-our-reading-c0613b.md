---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-171-does-build-it-on-our-reading-c0613b.md"
---
## Question
In igor #171, does "Build it on our reading" still stand for seat lending, now that Anthropic's Consumer Terms turn out to forbid sharing credentials?

You answered from the Claude Code legal page alone. My question left out the Consumer Terms, which cover Free, Pro, Max and Ultra plans (effective October 8, 2025). They say:

"You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else."

They also bar access "through automated or non-human means" except with an API key or "where we otherwise explicitly permit it". Source: https://www.anthropic.com/legal/consumer-terms

In #171 a teammate gives the team's server a token for their own account, which the first clause seems to forbid as written. The Commercial Terms, which cover Team and Enterprise plans, showed no matching clause in a keyword search; nobody has read them in full for this.

#171 is now written your way: lenders see the sharing clause, that Anthropic hasn't confirmed our reading, and that enforcement would fall on their account.
## Answer
> Let's go with "keep building it" (option 3) but what parts of igor would still be fully functionally without seat lending? How would it work? Eventually we also want to support other platforms beside anthropic, so having a generalized solution for agents spending a pool of tokens and potentially using many kinds of models from different labs/companies is ideal.
