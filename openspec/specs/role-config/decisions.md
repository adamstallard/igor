# role-config: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A role file accepts each key a capability declares.**
  A change that adds a role key declares it, with its merge kind, in one of the change's own
  requirements, and this requirement accepts every key so declared. Listing every key in *A role
  declares its sources, lane, behaviour, permissions, and reviewers* instead makes each change
  that adds one carry a whole copy of that requirement and of *Merge semantics differ by field
  kind*, since OpenSpec changes a requirement only by restating all of
  it. Each copy is written against whatever other copies its author last read, so when
  one change archives after another, its copy drops the other's keys, and a role file setting them
  is then refused as an unknown key. A key declared in the requirement that uses it is not lost that
  way, at the cost that no one place lists every key; `igor role explain` reports the effective
  value of each.
  Evidence: lore-search and signed-publishing, two open changes, each carried a whole copy of *A role declares its sources, lane, behaviour, permissions, and reviewers* that left out keys other open changes add. lore-search's copy left out `requester_share`, which `directed-interaction` adds, and `workers`, which `one-process-per-role` (#242) adds. signed-publishing's copy left out `requester_share`, `workers` and `conversation_share`, which `directed-interaction` also adds. A whole copy replaces its requirement when its change archives, so each of these copies would drop those keys wherever the change adding them had archived first, [lore-search's copy at commit a9a4644c](https://github.com/adamstallard/igor/blob/a9a4644c586cd66fc48ccd0a5822ac1ca6849251/openspec/changes/lore-search/specs/role-config/spec.md#L5), [signed-publishing's copy at commit 140c50b8](https://github.com/adamstallard/igor/blob/140c50b88199beb3b7b1e88b7942f60e779c29ce/openspec/changes/signed-publishing/specs/role-config/spec.md#L83)
