## 0. Order

- [ ] 0.1 Build this change after `review-evidence` (#190) has merged, and archive it after
      #190 is archived: #190 defines the Files changed row whose scope part this change fills.
      #190 is itself built after `keep-action-log` (#188), so waiting for #190 covers #188
- [ ] 0.2 Measure how many of an Igor's recent issues name anything under these rules: a file
      as `extractPaths` reads it, a directory with a trailing `/`, a glob, or a capability or
      change by whole word, a hyphen counting as part of a word. Record the share in design.md, *To measure*;
      if most name nothing, bring that to the reviewer before building, since the check would then
      mostly report "not checked"

## 1. The comparison

- [ ] 1.1 Read the named set from the item's title and body: files as `extractPaths` reads them,
      plus directories written with a trailing `/` and globs. Leave `extractPaths` itself
      unchanged, because lane routing uses it and a wider reading would change which items a role
      takes
- [ ] 1.2 Drop a directory or glob whose first segment is not literal
- [ ] 1.3 For each capability or open change the item names by directory name, as a whole word with a
      hyphen counting as part of it, add that directory and the paths its scope files name by the reading in 1.1: a capability's
      `spec.md` and `decisions.md`, a change's `proposal.md`, `tasks.md`, `design.md` and
      `specs/**`. Read them from the working tree before the worker runs, following no link, as
      #175 reads files the worker wrote. `archive` under `openspec/changes/` is not a change
- [ ] 1.4 Count a carried path as named when its file name has the same non-empty stem as a file
      named as a file in 1.1 or 1.3
- [ ] 1.5 Compare every path `carried` returns, written and removed, where a run opens a new pull request
      and on phase two's push, there over every commit it pushes: the worker's, a fix round's and the archive's. A resolution and a revision are not checked
- [ ] 1.6 For a `two-phase` role (after `follow-the-two-gate-workflow`, #150, ships): at phase one,
      the named set is the one change directory the artifact adds and each
      `openspec/specs/<capability>/decisions.md`; with no such directory, or more than one,
      the result is not checked. At phase two, add to the item's named set each change directory
      the pull request's diff held before the worker ran, the paths its scope files name as in
      1.3, each file sharing a stem with a file they name as in 1.4, and the paths of the commit that archives the change (#150's task 9.3)
- [ ] 1.7 On a push that is not checked, read the pull request's latest scope result from
      `executions.ndjson`, for the body only; record no new result

## 2. Where the result goes

- [ ] 2.1 Fill the scope part of #190's Files changed row with this result, in the wording
      #190's task 2.1 gives, including the earlier-push form for a push that is not checked.
      Write nothing else into the body
- [ ] 2.2 The execution row gains `scope: { checked: boolean, basis, reason, change, compared:
      number, outside: string[] }`: `basis` says what the paths were compared with: `issue` for a one-phase
      role's pull request, `phase-one` or `phase-two` for those phases' rules; `reason` names
      why it was not checked; `change` is phase one's change directory; `compared` is how many
      paths were compared. With these, the table after a later push that is not checked can
      state the same result again

## 3. Tests

- [ ] 3.1 One test per scenario in the spec delta
- [ ] 3.2 A path outside the named set leaves `draft` and `reviewers` exactly as they were
- [ ] 3.3 A resolution and a revision record no `scope` field, and the table built after either
      states the last recorded result as an earlier push's
- [ ] 3.4 Mutation-check 3.1 and 3.2: remove the comparison, confirm each goes red
