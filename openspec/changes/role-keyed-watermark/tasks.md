## 1. Spec

- [x] 1.1 One modified `work-discovery` requirement, *Watermarks reduce reconsideration without
      governing it*: a watermark records how far one role has considered a source, keyed by role
      as well as source (#104)
- [x] 1.2 Modified rather than added beside it: the block carries the text before it, since
      `MODIFIED` replaces the whole body on archive (task 1.6)
- [x] 1.3 What follows from keying a mark by role, settled in *A role's watermark is its own* and *A cycle changes only
      its own role's watermarks* rather than left to the code: the role is its name, so a rename
      starts with no mark, and a mark that no configured role and source matches is left in place
- [x] 1.4 Checked for a name collision against the nine in-force `work-discovery` requirements,
      `concurrent-instances`' two, `preview-persists-nothing`'s two, `structured-failure-record`'s
      two (PR #99), `triage-needs-a-seat`'s four (PR #70) and `guard-silent-reverts`' one (PR
      #103), plus every other requirement outside `openspec/changes/archive/`, on 2026-10-11.
      #70 and #103 have since merged, which moved their requirements into force under the same
      names, so the check still holds. #242 modifies *Watermarks reduce reconsideration
      without governing it*, and this change's `MODIFIED` block starts from #242's text (task 1.6). *A cycle changes only its
      own role's watermarks* has no namesake in `openspec/specs/` or in #173, #217 or #242
- [x] 1.5 One mark per role and source; no mark is kept per process start or per seat
- [x] 1.6 This change's block is #242's copy of *Watermarks reduce reconsideration without
      governing it*, with the edits proposal decision 6 lists
- [ ] 1.7 Before archive, compare the two `MODIFIED` blocks with the archived text of #242's and
      #217's copies, and carry over any difference. Then make #217's Rationale for *A watermark
      is looked up by its source's redacted key*, in `openspec/specs/task-execution/decisions.md`,
      say that the key names the role too
- [x] 1.8 *A role's watermark is its own* states what identifies a mark and the first run of a role
      with no mark for a source
- [x] 1.9 *A cycle changes only its own role's watermarks* states that a save leaves every other
      mark as it is and depends on the version of the file it read (decision 8)
- [x] 1.10 `work-discovery`'s Purpose speaks of the watermarks, no longer of per-source ones

## 2. Documentation

- [x] 2.1 `docs/architecture.md` §5.0.2 says what holds once this merges: each role keeps its own
      mark for a source, so one role's lane rejection leaves an item fresh to another (`b08becd`)

## 3. The key

- [ ] 3.1 `sourceKey` takes the role's name and carries it in the key, inside the text #217's code
      redacts, so `discovery.json` holds one mark per role and source under a redacted key
- [ ] 3.2 `discoverSource` and `discover` take the role's name and pass it through; `planCycle`
      already holds `role.name`
- [ ] 3.3 Nothing prunes an entry the running role's sources do not resolve to: `advance` keeps every stored mark rather than rebuilding from the
      running role's sources
- [ ] 3.4 First read what #242's tasks 2.6 and 2.7 measured. If two writes that carry the same `sha`
      can both land, save `discovery.json` by pushing a commit instead of what follows. Reading
      `discovery.json` returns its `sha` with its content, from one request, and the
      save sends that `sha`, or none where the file was absent. Where GitHub refuses the write,
      because the file changed or because the branch moved, read it again, `advance` it with the
      running role's marks and save again. #242's task 6.7 adds the retry for a moved branch;
      extend it to a changed file for `discovery.json`. What the watermark block computes
      (`src/loop.ts:1200-1222`) stays as it is

## 4. Tests

- [ ] 4.1 Two roles differing only by lane against one source: the narrow role's lane rejection
      leaves the item fresh to the other, with nothing about the item changed
- [ ] 4.2 Asserted in the other direction — one role's own second cycle does not re-triage what
      it already considered — so the fix cannot be satisfied by never advancing the mark
- [ ] 4.3 A role added to a source another role has been polling is a cold start bounded by the
      look-back window, not a role that sees nothing
- [ ] 4.4 Two roles' marks in one `discovery.json`: writing one leaves the other byte-identical,
      asserted after both were set so it distinguishes "unchanged" from "never written"
- [ ] 4.5 An entry no configured source resolves to survives a cycle
- [ ] 4.6 A restarted process continues the mark it wrote before the restart, and a role whose
      model calls move to another seat, the subscription that pays for them, keeps its marks
- [ ] 4.7 The existing key tests in `test/discovery.test.ts` updated rather than deleted: stable
      across runs, independent of declaration order, and different for a different query — each
      now also different for a different role
- [ ] 4.8 Two roles' saves that overlap: both read `discovery.json`, one saves, and the other's
      write is refused, so its cycle reads the file again and writes again, with both marks in the file (*Two roles save their
      watermarks at once*)
- [ ] 4.9 A renamed role is a first run for that role, and every other role's marks on those
      sources are unchanged
- [ ] 4.10 Each test in this section names the scenario it checks with
      `@scenario work-discovery: <Scenario name>`, as `AGENTS.md` requires
- [ ] 4.11 A role's cycle that acted, whose lane rejects an item, advances that role's mark past
      the item, as past one triage skipped (*An item a role's lane skipped is passed*)
- [ ] 4.12 A role whose name holds a value credential redaction matches finds its stored mark on its
      next cycle (*A watermark is found for a role whose name was redacted*)
