## Open Questions

### Facts still to measure

- **Unmeasured: one review per author** (task 1.2). The design assumes `latestOpinionatedReviews`
  returns one decisive review per author and names the commit each was submitted against. If it
  does not, task 3.1 reads the reviews from REST instead and keeps each author's latest decisive
  one.
- **Unmeasured: `Answers #n` closes nothing on merge** (task 1.3). The event it creates was
  measured; the merge was not. If merging closes the issue, the adapter's non-closing reference
  becomes a plain mention of the issue's URL, and task 1.3 measures that form instead.
- **Unmeasured: the cost of review data in discovery** (task 3.4). Task 3.4 records the
  figures before and after, and the owner decides from them. The fallback reads reviews only for
  an Igor's own open artifacts, in a second request.
- **Measured, and not what the spec assumes: a read after the archive** (2026-12-05). The spec
  has the archive's commit follow the last read with no read of its own (*A change its last
  read still covers gets no new read*). On this change's branch, a read was recorded and
  `openspec archive` then run. Asked what was due, spec-check's script (`spec_check.py sign`)
  answered that the decision record this branch edits needs a read. The recorded read had
  named the change, which the archive removed, and a record with no open change is read under
  its own path. So on a branch that edits a decision record, that script reports unread work
  after every archive. The owner decides whether the loop then runs a second read or the
  requirement stays as it is; until then tasks 9.3 and 13.3 build the requirement as written.
