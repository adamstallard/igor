## MODIFIED Requirements

### Requirement: A watermark is looked up by its source's redacted key

The Igor SHALL keep a source's watermark, and look it up, under the source's redacted key: the text that
identifies the source, with credential redaction run over that text. Credential redaction runs over every
key written to the state branch, so where it changes a key, a lookup under the key before redaction would
miss the stored watermark. *Each role's discovery state is in its own file* says where the watermark is.

#### Scenario: A watermark is found for a source whose repository name was redacted

- **WHEN** a source's repository name holds a value that credential redaction matches, and a role's
  cycle has stored the source's watermark
- **THEN** the role's next cycle finds the watermark and is not a first run, which has no watermark and looks back over a bounded window
