# Design

## Open Questions

- **How late does GitHub show a pull request's close?** Task 1.5 searches from 120 seconds before
  the time it recorded when its last search finished, ten times the delay measured for a review
  (#252); task 4.2 measures a close's delay before building. If a close shows up later than
  that, the search misses it, and the item comes back only when something else moves its
  `updatedAt`, as before this change. Then the timeline check of task 1.1 still finds the close,
  so the item is deferred and the question is asked, late. Delete this question once task 4.2 is
  done, widening the overlap if the measurement calls for it.
