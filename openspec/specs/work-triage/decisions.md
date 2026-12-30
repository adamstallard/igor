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
- **Rationale: Discovery's copy of an item follows the mention's verdict.**
  A mention with a verdict can wait for days, for a seat, a share or a condition. Were discovery's
  watermark held below the mention's item until a run claimed it, each cycle would read every newer
  item again, and could pay to triage it again. The mention needs no such hold, since the mentions
  source reads each waiting mention by its id.
  Discovery needs no hold either, since the item comes back to it when the mention ends with a reply.
  On an issue, a run's claim, its handoff and an answer are each a comment, which moves the issue's
  `updatedAt` past the watermark. A reply on the Igor's pull request moves nothing on the issue, but
  discovery skips that issue anyway while the pull request is open.
  A mention can also stop waiting with nothing posted, and its issue then stays unworked until
  something updates it. There are three ways. The mention is released, as when its author loses write
  access, it is deleted, or it cannot be read for 24 hours. The role stops answering. Or, at a
  `conversation_share` of 0, one of triage's skips stops the pickup, and would have stopped
  discovery's copy as well. This is accepted: each is rare, and any later comment, edit or label
  brings the issue back.
  Evidence: a floor held behind unfinished work is rejected because it re-reads everything newer on every run, the [architecture](../../../docs/architecture.md)
  Evidence: the igor-generalist App's comment of 2026-12-29T04:54:37Z set issue 53's `updated_at` to that same second, [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: discovery considers the candidates whose `updatedAt` is after the watermark, whoever updated them, [src/discovery.ts](../../../src/discovery.ts)
