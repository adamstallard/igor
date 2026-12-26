# surface-adapter: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: lore-search's exception to *A command that takes no role is a person's* stays in a requirement of its own, *igor lore-search is the worker's command*, which says "an exception to" that rule. The rule gets no `MODIFIED` copy, though consistency reads, the spec-check skill's reads of a change against every other spec, will keep reporting that it still reads as unconditional in its own spec. That cost is accepted, and such a report needs no action, since what the report flags is already settled by the exception requirement.**
  Because: archiving a change replaces a rule in `openspec/specs/` with that change's whole copy of it. Where two changes each copy one rule, the copy archived last drops what the other added. A requirement no other change copies is never replaced.
  Evidence: [read-seat-windows-from-the-stream at d9a1c01b](https://github.com/adamstallard/igor/blob/d9a1c01be772cf0b8e6019e0aa6d47e53d638119/openspec/changes/read-seat-windows-from-the-stream/specs/surface-adapter/spec.md#L3), #143, carries its own whole copy of that rule, and #143 itself drops `observe` from the rule's list of commands that take no role. Until this Constraint, lore-search carried a copy too: [lore-search's copy at 18c6f840](https://github.com/adamstallard/igor/blob/18c6f840b5f7dff3a38a3a848e3813e4e245c3b9/openspec/changes/lore-search/specs/surface-adapter/spec.md#L3) dropped `observe` to match #143 and added `igor lore-search`. Had #143 archived after lore-search, #143's copy would have dropped the `igor lore-search` exception
  Holds while: consistency reads report nothing about the exception but the overridden rule still reading as unconditional.
  Paths: openspec/specs/surface-adapter/spec.md

## Rationale

- **Rationale: The identity file has one exact form.**
  The inquisitor skill's answer service reads the identity file with no YAML library, so a form
  other than one fixed text could be read differently there than by a YAML parser such as npm
  `yaml`, which igor uses for its other files. When the answer service read a subset of YAML by
  hand, the bug-hunter skill, an automated bug finder, fixed five gaps between it and igor's parser
  in three rounds and stopped with the reader still diverging. So igor and the answer service both
  accept only the text `igor identity` prints, and igor compares the file's whole text with it.
  Evidence: shared-skills commit [3bda845a](https://github.com/adamstallard/shared-skills/commit/3bda845a090885a8aa44689d3072ce5217c7cff1), whose `Bug-hunter` trailer reads "aborted after iteration 3 (5 bugs fixed; iteration 3's fixes never got a finder pass, and the hand-written YAML subset keeps diverging from igor's parser)", and whose tests pin the reader's handling of cases where a subset reader can part from a YAML parser: `null` and `true`, a `: ` inside a value and U+00A0
  Evidence: [shared-skills #128's *An identity file names an account only in igor's form*](https://github.com/adamstallard/shared-skills/pull/128), which replaced that reader with a comparison of text in commit [7930d5dc](https://github.com/adamstallard/shared-skills/commit/7930d5dc715b4a9f12fcbab0918b9eaa6a6b4159)
