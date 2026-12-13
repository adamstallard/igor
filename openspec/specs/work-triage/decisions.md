# work-triage: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A proceed on a mention's candidate names the work it gets.**
  What runs after triage depends on what the mention asks for, and only the model stage reads
  what it asks: the earlier stages judge an item's fields, not a comment's words. The outcome
  stays proceed or skip with no score, so the kind of work rides on the proceed.
  Evidence: triage's earlier stages, the universal skips and the lane predicates, read an item's fields, and its outcome is binary with no confidence score, [work-triage spec](spec.md)
