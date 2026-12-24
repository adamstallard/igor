# work-discovery: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A recorded failure carries what a reader who was not there can act on.**
  An Igor runs where nobody is watching, so the cycle record is all that survives a failure. A record
  that held only the caught error's message, such as `triage: fetch failed`, would give a later
  reader no error code, no cause and no place to look. The error object is gone by then, so nothing
  could recover them.
  Evidence: ten places in the code reduced a caught error to one sentence, [#90](https://github.com/adamstallard/igor/issues/90)
- **Rationale: A failed triage call leaves the candidate in the pool.**
  Discovery offers only items updated after their source's mark. If a candidate whose call failed were
  not carried, the mark would pass it, and nothing about the item would change to bring it back.
  Evidence: a triage call that threw put its candidate only in the cycle's failure list, and the mark passed it, [#78](https://github.com/adamstallard/igor/issues/78)
- **Rationale: A failed candidate is carried by its identity.**
  The alternative is to hold the source's mark below the failed candidate. Triage takes
  candidates oldest first, so those decided after the failed one are newer than it, and a mark below
  it is below them too. The next cycle would then triage them again, which uses up its calls.
  Evidence: a mark held below candidates already decided cost every cycle as many triage calls as it is allowed, and the backlog never drained, measured in the comment above `survivors.sort(byAge)` in [src/loop.ts](../../../src/loop.ts)
