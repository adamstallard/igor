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
- **Unmeasured: telling a clean merge of the base from one with a resolved conflict** (task 3.5).
  The design assumes the loop can tell by merging the commit's two parents again in its own
  clone and comparing the result with the commit's tree. If it cannot, every merge of the base
  supersedes a review, and the reviewer approves again after each catch-up. That costs the
  reviewer time, and it never starts phase two on a spec nobody approved.
