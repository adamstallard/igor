# Design

## Open Questions

- **Does a writer's reply of "leave it" restart the item?** Any reply from someone with write
  access lifts the deferral, and the reply's words are not read. The question in task 2.1 offers
  "leave it" as an option but tells the reader to reply to restart, so a writer who replies
  "leave it" restarts work. Nor does it say that only someone with write access can restart, so
  the issue's own author may reply and be ignored without a word. The owner chooses between
  rewording the question to "Should it try a different approach? Someone with write access can
  reply here to restart it, or close this issue to drop it."; keeping the wording, so that a
  writer's "leave it" restarts work and a non-writer's reply goes unanswered; or having the
  reply's words read. The same silence meets an issue's reporter who answers an ordinary
  handoff (the Igor handing an item back with a message) or a clarifying question without write access, so the owner may also want every handoff
  to say who can restart it. Task 2.1's wording changes only with the owner's agreement.
- **Does a person's label, still on the issue when the Igor's own pull request is closed
  unmerged, restart work?** A person hands an issue to an Igor by adding its `igor:<role>`
  label. `work-claiming`'s *A hand-over that waited for work in flight takes effect once it
  closes* has the Igor start work once the pull request closes while that label is still on the
  issue. Its *Giving a claim back never takes back a person's hand-over* keeps the label on
  through a run that only brought the Igor's own pull request up to date. This change defers the
  item instead, until a writer answers the question; a writer adding the label anew is an edit,
  so it answers. The owner chooses whether the label wins, in which case nothing is asked, or
  the close does, in which case this change adds an exception to the hand-over rule.
- **What answers a deferral on a tracker with no repository, such as Linear?** *Only a writer
  answers a deferral* reads write access on the repository holding the item. A Linear issue has
  none, so as written nothing can answer a handed-back Linear item. The owner chooses who
  counts as a writer there, such as any workspace member who is not a guest.
- **Is another role's successful run an answer?** The open change `pre-worker-breaker` sets an
  item down, deferring it, after repeated failures before the worker, and lifts that set-down
  when another role's run on the item succeeds. That run is made by another Igor's App, a bot
  account, and *Only a writer answers a deferral* lets no bot answer. The same change also
  lifts a set-down on a reply or an edit from anyone but an Igor, writer or not. The owner
  chooses whether `pre-worker-breaker` keeps the run as an exception of its own or drops it;
  either way its non-writer replies and edits answer nothing, since *Only a writer answers a
  deferral* covers every deferral, a set-down included.
- **Does closing a pull request bring its issue back to triage?** Task 4.1 measures whether
  closing a pull request that references an open issue moves the issue's `updatedAt` past the
  watermark. If it does not, the item is still never worked unanswered, since the close alone
  defers it, but the Igor asks only once something else brings the item back, and says nothing
  until then. Delete this question once task 4.1 is done. If closing does not bring the item
  back, write into *A pull request closed without merging defers its item, and asks why* that
  the question waits until something else does.
