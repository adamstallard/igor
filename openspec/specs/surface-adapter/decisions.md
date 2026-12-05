# surface-adapter: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: The identity file has one exact form.**
  The inquisitor skill's answer service reads the identity file with no YAML library, so a form
  other than one fixed text could be read differently there than by a YAML parser such as npm
  `yaml`, which igor uses for its other files. The answer service's hand-written reader diverged
  from npm `yaml` on comments, `null` and `true`, a `: ` inside a value and Unicode whitespace, so
  both sides accept only the text `igor identity` prints, and igor compares text.
  Evidence: [shared-skills #128's *An identity file names an account only in igor's form*](https://github.com/adamstallard/shared-skills/pull/128)
