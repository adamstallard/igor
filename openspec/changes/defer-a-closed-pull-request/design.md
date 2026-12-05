# Design

## Open Questions

- **Does closing a pull request bring its issue back to triage?** Task 4.1 measures whether
  closing a pull request that references an open issue moves the issue's `updatedAt` past the
  watermark. If it does not, the item is still never worked unanswered, since the close alone
  defers it, but the Igor asks only once something else brings the item back, and says nothing
  until then. Delete this question once task 4.1 is done. If closing does not bring the item
  back, write into *A pull request closed without merging defers its item, and asks why* that
  the question waits until something else does.
