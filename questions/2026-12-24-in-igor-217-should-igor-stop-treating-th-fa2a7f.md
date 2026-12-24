---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-217-should-igor-stop-treating-th-fa2a7f.md"
---
## Question
In igor #217, should Igor stop treating the whole value of `NO_PROXY` as a possible secret?

*A proxy URL in the Igor's environment is registered each time credential redaction runs*: "Each time it runs, credential redaction SHALL read `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` and `NO_PROXY` from the Igor's environment, under each name in capitals and in lower case, and register each value's password, user info and whole URL by the rules of *A proxy user name with no password is registered only with its host*. `NO_PROXY` lists hosts; its whole value is treated as one such value, in case a proxy URL was written into it."

`NO_PROXY` normally holds a list of hosts. The rule helps only if someone put a proxy URL there and nothing else: tested with a host, a comma and then a URL, the password alone was not redacted. Nothing shows that anyone does this.

Splitting the list on commas would close the gap, at the cost of more code for the same unlikely mistake. #217 already holds the code, so either change edits code you will review.
## Answer
> Drop NO_PROXY (Recommended)
