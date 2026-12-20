# work-triage: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: A mention on a flagged-held item gets no reply.**
  A flagged hold applies to one item, and is set because a run on it met a sensitive question,
  such as one about a secret or a vulnerability. Any reply to a mention on that item, even a canned
  one saying only that the item is held for a person, would tell every reader of the item that such
  a question came up there; on a public item that is anyone, and on a private one it is readers the
  question may not have been meant for. So no flagged-held item gets one. The person who mentioned
  the Igor can learn why nothing happened only from someone who can see the hold, such as the
  operator, and the mention is answered once the hold is released.
  Evidence: [igor PR #140's *Some held causes get no reply*, at 85a3ca26](https://github.com/adamstallard/igor/blob/85a3ca26/openspec/changes/directed-interaction/specs/directed-interaction/spec.md)
