# work-discovery: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: a state file per role instead of a composite key.**
  Facing: how to store one mark per role and source.
  Lost because: per-role files buy no concurrency, since a write to the state branch conflicts on that branch's ref whichever path it writes, and one file whose keys carry the role keeps the marks where `advance` already writes them, #242 (design, decision 9).
  Instead: one `discovery.json` whose keys carry the role.
  Paths: src/discovery.ts

- **Rejected: normalizing query strings so a reordered query keeps its mark.**
  Facing: `sourceKey` hashes the raw query string, so reordering a query leaves the source with no mark.
  Lost because: a normalizer would have to parse each tracker's query syntax, when Igor keeps no query language of its own (no DSL for remote queries), and all it would save is one first run, bounded by the look-back window, [docs/architecture.md](https://github.com/adamstallard/igor/blob/0c6e9f2/docs/architecture.md#L697)
  Instead: a reordered query costs one first run.
  Paths: src/discovery.ts

## Rationale
- **Rationale: Watermarks reduce reconsideration without governing it.**
  A cycle that acted advances a role's mark past an item its lane rejected, as past any item triage skipped, because deciding not to act on an item is still having considered it. Holding the mark below anything a lane rejected would leave a narrow role's mark stuck below the first item its lane rejected: every cycle would screen again, and pay to triage again, every item above that mark, and the role whose lane rejects most of what its query returns would pay that most. Another role polling the same source finds the item through its own mark.
  Evidence: a held item pulls its source's mark back below the oldest held item, so a mark held below every lane rejection stops at the oldest one, https://github.com/adamstallard/igor/blob/0c6e9f2/src/discovery.ts#L150-L175

- **Rationale: A role's watermark is its own.**
  A mark records how far one role has considered a source, so a role that moves to another seat, the subscription its model calls are paid from, has considered the same items and keeps its mark, and a mark per process would start every restarted process from the look-back window. A role with no mark for a source is on its first run even where another role has one, because the other role's mark also moved past the items its lane rejected, and taking it over would claim that the new role considered items it never saw.
  A renamed role has no mark either, the same cost editing a query already has, accepted as the consequence of keying by name. An item the role had still to reconsider when it was renamed, and that nothing has updated within the look-back window, then waits until something updates it.
  Marks are kept under redacted keys (`task-execution`'s *A watermark is looked up by its source's redacted key*), so two roles whose names differ only inside values that credential redaction matches share one mark. That limit is accepted, as `task-execution`'s record accepts it for two sources whose names differ only that way.
  Scoping roles by query instead of by lane, leaving the mark shared, would not do: GitHub's issue search has no qualifier for the paths a pull request touches, so a lane's `paths.under` cannot be written as a query.
  Evidence: `sourceKey` hashes the query into the mark's key, so an edited query has no mark, https://github.com/adamstallard/igor/blob/0c6e9f2/src/discovery.ts#L32-L33
  Evidence: a lane's skip carries no `held` flag, so the shared mark advanced past a lane rejection, https://github.com/adamstallard/igor/blob/0c6e9f2/src/loop.ts#L989-L990
  Evidence: GitHub's search qualifiers for issues and pull requests include none for paths, https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests

- **Rationale: A cycle changes only its own role's watermarks.**
  Every role's marks are in one file, `discovery.json`, and each save writes the whole file. GitHub accepts a write that names the file's current version, its `sha`. A save that reads the content, and then fetches the `sha` in a second request, can therefore write over a mark another role saved between the two: it puts back that mark's older value, and the write is accepted because the `sha` is current. So the write must name the version whose content the cycle read.
  A mark no configured role and source uses is kept, because a cycle runs one role and cannot tell another role's live mark from a dead one: removing it would let every cycle delete the marks of every other role, so each of those roles would be on a first run at its own next cycle. A command that removes such marks, run from the CLI where it could see every role file, is not built either: each unused mark is one timestamp string under its key, and nothing reads it.
  Evidence: a `writeState` that fetches the `sha` in a request of its own, just before it writes, https://github.com/adamstallard/igor/blob/cb0e0cff/src/state.ts#L117-L138
  Evidence: a cycle that reads `discovery.json` before it calls that save, https://github.com/adamstallard/igor/blob/cb0e0cff/src/loop.ts#L1218-L1222
  Evidence: GitHub's API takes the `sha` of the file being replaced, https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents
  Evidence: `planCycle` takes a single role, https://github.com/adamstallard/igor/blob/0c6e9f2/src/loop.ts#L916-L920
  Evidence: `advance` copies the stored map and overwrites only the keys it has, https://github.com/adamstallard/igor/blob/0c6e9f2/src/discovery.ts#L177-L179
  Evidence: a mark is one `Watermark`, a `lastSeen` timestamp string, per key in `discovery.json`, https://github.com/adamstallard/igor/blob/0c6e9f2/src/discovery.ts#L20-L26
