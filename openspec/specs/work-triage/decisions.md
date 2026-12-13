# work-triage: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A proceed on a mention's candidate names the work it gets.**
  A pickup, acting on an option and filing differ in claim, spend and records, so what runs
  after triage depends on which one the mention asks for, and only the model stage reads what it
  asks. The outcome stays proceed or skip with no score; the kind of work is part of the proceed.
  Evidence: the triage outcome is proceed or skip, [work-triage spec](spec.md)
- **Rationale: A mention's candidate left untriaged on a tie is not dropped.**
  `work-triage` drops a candidate left untriaged that shares its `updatedAt` with one its source
  triaged that cycle, and the watermark passes it. A mention's candidate carries the time its
  mention last changed, so two mentions posted or edited in the same second tie; dropping one would lose a request,
  which `directed-interaction`'s watermark hold exists to prevent.
  Evidence: with the tie dropped, TLC finds `EveryMentionTriaged` violated, `model/negative/Ties/NoKeepMentionTies.cfg` against `model/Ties.tla`, [mention-work model](../../changes/mention-work/model/Ties.tla)
