## 1. Spec

- [x] 1.1 One modified `work-discovery` requirement, *Watermarks reduce reconsideration without
      governing it*: a watermark records how far one role has considered a source, kept per
      role as well as per source (#104)
- [x] 1.2 Modified rather than added beside it: the block carries the text before it, since
      `MODIFIED` replaces the whole body on archive (task 1.6)
- [x] 1.3 What follows from keeping a mark per role, settled in *A role's watermark is its own* and
      *Each role's watermarks are in a file of its own* rather than left to the code: the role is
      its name, so a rename starts with no mark, and a mark that nothing configured uses is left in
      place
- [x] 1.4 No requirement this change adds shares its name with one in force or in another open change
- [x] 1.5 One mark per role and source; no mark is kept per process start or per seat
- [x] 1.6 This change's block is #242's copy of *Watermarks reduce reconsideration without
      governing it*, with the edits proposal decision 6 lists
- [ ] 1.7 Before archive, compare the two `MODIFIED` blocks with the archived text of #242's and
      #217's copies, and bring in whatever they changed since this change copied it. #173 and #99 also create
      `openspec/specs/work-discovery/decisions.md`; where either has reached `main`, keep its entries beside this
      change's.
      Then make #217's Rationale for *A watermark
      is looked up by its source's redacted key*, in `openspec/specs/task-execution/decisions.md`,
      say that the key is looked up in the role's own file, `discovery/<role>.json`
- [x] 1.8 *A role's watermark is its own* states what identifies a mark and the first run of a role
      with no mark for a source
- [x] 1.9 *Each role's watermarks are in a file of its own* states where a role's marks are kept, and
      that a role's cycles write no other role's file (decision 7)
- [x] 1.10 `work-discovery`'s Purpose speaks of the watermarks, no longer of per-source ones

## 2. Documentation

- [x] 2.1 `docs/architecture.md` §5.0.2 says what holds once this merges: each role keeps its own
      mark for a source, so one role's lane rejection leaves an item fresh to another (`b08becd`)
- [x] 2.2 `docs/deployment.md`'s list of what is on the state branch names `discovery/`, one file per
      role

## 3. Loading and saving a role's file

- [ ] 3.1 `loadDiscoveryState` and `saveDiscoveryState` take the role's name and use
      `discovery/<role>.json` in place of `discovery.json`, percent-encoding the name in the request
      path. `planCycle` already holds `role.name`
- [ ] 3.2 `sourceKey` stays as #217 leaves it: the key names the source, not the role
- [ ] 3.3 Nothing prunes a mark: `advance` keeps every entry of the role's file rather than
      rebuilding it from the role's sources, and nothing deletes another role's file
- [ ] 3.4 A save the state branch refuses goes through the retry that #242's tasks 2.6 and 6.7 add
      to state writes. The marks the watermark block works out (`src/loop.ts:1200-1222`) stay as they
      are
- [ ] 3.5 `loadDiscoveryState` tells a missing file (404) from a failed read, with the
      `readStateForUpdate` that #207 adds, or with a function like it where #207 has not merged.
      Where the read at the cycle's start or the one before the save fails, the cycle saves no mark
- [ ] 3.6 Rewrite the comments that a file per role makes untrue: the one inside the watermark block
      (`src/loop.ts:1218-1220`), which says why the file is read a second time. The reason is now that
      the save would otherwise drop the role's own marks for sources this cycle did not poll. The other
      two, at `src/loop.ts:121` and `:1173`, call the watermark one timestamp per source; it is one
      per role and source

## 4. Tests

- [ ] 4.1 Two roles differing only by lane against one source: the narrow role's lane rejection
      leaves the item fresh to the other, with nothing about the item changed
- [ ] 4.2 Asserted in the other direction — one role's own second cycle does not re-triage what
      it already considered — so the fix cannot be satisfied by never advancing the mark
- [ ] 4.3 A role added to a source another role has been polling is a cold start bounded by the
      look-back window, not a role that sees nothing
- [ ] 4.4 A save writes `discovery/<role>.json` and no other path, with a second role's file present
      and unchanged
- [ ] 4.5 An entry for a source the role no longer lists survives a cycle (*A watermark for a source
      the role no longer lists is left alone*), and after a rename the file under the old name is
      unchanged (*A renamed role's old file is left alone*)
- [ ] 4.6 A restarted process continues the mark it wrote before the restart, and a role whose
      model calls move to another seat, the subscription that pays for them, keeps its marks
- [ ] 4.7 Two roles polling one source look up the same key in different files, and each finds its
      own mark; the key tests in `test/discovery.test.ts` stay as they are
- [ ] 4.8 Two roles' cycles both read their marks before either saves, then one saves and then the
      other, and each role's file holds what that role saved (*Two roles save their watermarks at once*)
- [ ] 4.9 A renamed role is a first run for that role, and every other role's marks on those
      sources are unchanged
- [ ] 4.10 Each test in this section names the scenario it checks with
      `@scenario work-discovery: <Scenario name>`, or `@scenario task-execution: <Scenario name>` for
      4.12, as `AGENTS.md` requires
- [ ] 4.11 A role's cycle that acted, whose lane rejects an item, advances that role's mark past
      the item, as past one triage skipped (*An item a role's lane skipped is passed*)
- [ ] 4.12 A source whose repository name holds a value credential redaction matches: the role that
      stored its mark finds it on its next cycle (*A watermark is found for a source whose repository
      name was redacted*)
- [ ] 4.13 Two cases, each leaving the role's file unchanged: only the read at the cycle's start
      fails with a server error, and only the read before the save does. A 404 is a first run that does save (*A failed
      read saves nothing*)
