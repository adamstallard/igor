# surface-adapter: constraints, rejected alternatives and rationale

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
