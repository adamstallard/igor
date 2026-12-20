## ADDED Requirements

### Requirement: A role file accepts each key a capability declares

The keys a role file may set, which *A role file refuses a key nobody reads* calls the set it
declares, SHALL include each key any capability's requirement declares for role files. Inheritance
SHALL merge such a key by the kind its declaring requirement names, one of those *Merge semantics
differ by field kind* defines.

#### Scenario: A key another capability declares is accepted

- **WHEN** a role file sets `conversation_share: 0.2`, which `directed-interaction` declares
- **THEN** the role loads, with that share merged as `directed-interaction` says
