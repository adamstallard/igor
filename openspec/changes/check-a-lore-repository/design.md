# Design

## Open Questions

Not yet measured, both in one question:

- Which endpoints answer with which permission, and whether a ruleset read without administrative
  access comes back without its bypass list (task 3.1). Where an endpoint refuses the credential, or
  answers with a field left out, `doctor` reports that check as unchecked and names the permission the
  credential lacks.
