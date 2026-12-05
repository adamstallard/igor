# Design

## Open Questions

- **Does closing a pull request bring its issue back to triage?** Task 4.1 measures whether
  closing a pull request that references an open issue moves the issue's `updatedAt` past the
  watermark. If it does not, the item is still never worked unanswered, since the close alone
  defers it, but the Igor asks only once something else brings the item back, and says nothing
  until then. Delete this question once task 4.1 is done. If closing does not bring the item
  back, write into *A pull request closed without merging defers its item, and asks why* that
  the question waits until something else does.
- **On a Linear item, whose write access counts: Linear's or the code repository's?** *On
  Linear, a workspace member who is not a guest is a writer* lets any such member answer a
  deferral. An answer sets the Igor working again, much as an instruction does, and
  `directed-interaction`'s *Authority to instruct is write access on the artifact* takes
  instructions only from someone with write access to the repository holding the artifact. A
  Linear item's pull request sits in a GitHub repository, where that member may have none. The
  owner chooses whether a deferral on a Linear item follows Linear membership or write access to
  the repository holding the item's pull request.
