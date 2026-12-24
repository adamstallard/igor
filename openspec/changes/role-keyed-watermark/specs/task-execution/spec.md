## MODIFIED Requirements

### Requirement: A watermark is looked up by its source's redacted key

The Igor SHALL keep a role's watermark for a source in `discovery.json`, and look it up, under one
redacted key: the text that identifies the role and the source, with credential redaction run over
that text. Credential redaction runs over every key written to the state branch, so where it
changes a key, a lookup under the key before redaction would miss the stored watermark.

#### Scenario: A watermark is found for a source whose repository name was redacted

- **WHEN** a source's repository name holds a value that credential redaction matches, and a
  role's cycle has stored its watermark for that source
- **THEN** the same role's next cycle finds the watermark and is not a first run, which has no
  watermark and looks back over a bounded window

#### Scenario: A watermark is found for a role whose name was redacted

- **WHEN** a role's name holds a value that credential redaction matches, and a cycle of that role
  has stored its watermark for a source
- **THEN** the role's next cycle finds that watermark and is not a first run for the source
