# work-triage: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A proceed on a mention's candidate names the work it gets.**
  What runs after triage depends on what the mention asks for, and only the model stage reads
  what it asks: the earlier stages judge an item's fields, not a comment's words. The outcome
  stays proceed or skip with no score, so the kind of work rides on the proceed.
  Evidence: triage's earlier stages, the universal skips and the lane predicates, read an item's fields, and its outcome is binary with no confidence score, [work-triage spec](spec.md)
- **Rationale: A mention's candidate left untriaged waits by its id.**
  A mention's candidate can be left untriaged by the cap on a cycle's model calls, including one
  that shares its `updatedAt` with a candidate triage judged. The mention stays in the waiting
  set, which is read by id each cycle, so it comes back whatever the watermark passed.
  Evidence: a mention's candidate that work-triage drops on a tie on `updatedAt` is handed on again by the read by id the next cycle: TLC finds every mention triaged with the read on, `model/Ties.cfg`, and `EveryMentionTriaged` violated with it off, `model/negative/Ties/NoReadById.cfg`, both against `model/Ties.tla`, [mention-work model](../../changes/mention-work/model/Ties.tla)
