# work-discovery: constraints, rejected alternatives and rationale

## Rejected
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
  Scoping roles by query instead of by lane, leaving the mark shared, would not do: GitHub's issue search has no qualifier for the paths a pull request touches, so a lane's `paths.under` cannot be written as a query.
  Evidence: `sourceKey` hashes the query into the mark's key, so an edited query has no mark, https://github.com/adamstallard/igor/blob/0c6e9f2/src/discovery.ts#L32-L33
  Evidence: a lane's skip carries no `held` flag, so the shared mark advanced past a lane rejection, https://github.com/adamstallard/igor/blob/0c6e9f2/src/loop.ts#L989-L990
  Evidence: GitHub's search qualifiers for issues and pull requests include none for paths, https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests

- **Rationale: Each role's watermarks are in a file of its own.**
  Every save rewrites a whole file. In a single file shared by all roles, with the role named in each mark's key, a save could put back an older mark of another role or, after a failed read, erase every other role's marks. Preventing that would take a rule to keep other roles' marks, a write conditional on the file as it was read, and proof that GitHub refuses the second of two such writes. With a file per role, no save holds another role's marks, and one serving process serves a role, so no two serving processes write one file. `igor run`, pointed at a role that is being served, can still overwrite that role's marks. That limit is accepted, because the two already claim the same items with nothing coordinating them.
  A file per role does not make the state branch refuse fewer writes, since every write moves the same branch, but a refused write is retried and loses nothing. It makes no more commits either: a save that changes a mark is one commit in either layout. Credential redaction does not cover file paths, so the path shows the role's name even where the name holds text that redaction matches. That reveals nothing new, since the file that defines the role, under `roles/` in the same repository, already shows the name.
  A cycle that fails to read its role's file saves nothing, because it cannot know which marks its save would drop, such as that of a source whose poll failed. The next cycle then considers the same items again, which is what losing a mark costs anyway.
  A mark nothing uses is kept. A cycle runs one role, so it cannot tell a renamed role's file from a live one's, and removing a live one would put that role on a first run. A command that removes unused marks, run from the CLI where it could see every role file, is not built either: each unused mark is one timestamp string under its key, nothing reads it, and a person can delete the file.
  Evidence: `readState` returns nothing for any failed read, and `writeState` writes a whole file and fetches its `sha` in a request of its own just before, https://github.com/adamstallard/igor/blob/cb0e0cff/src/state.ts#L75-L138
  Evidence: a cycle reads the stored marks, and only then calls the function that ends in `writeState`, so another role can save in between, https://github.com/adamstallard/igor/blob/cb0e0cff/src/loop.ts#L1218-L1222
  Evidence: a role is a file under the destination's `roles/`, https://github.com/adamstallard/igor/blob/cb0e0cff/openspec/specs/role-config/spec.md
  Evidence: `planCycle` takes a single role, https://github.com/adamstallard/igor/blob/0c6e9f2/src/loop.ts#L916-L920
  Evidence: a mark is one `Watermark`, a `lastSeen` timestamp string, https://github.com/adamstallard/igor/blob/0c6e9f2/src/discovery.ts#L20-L26
