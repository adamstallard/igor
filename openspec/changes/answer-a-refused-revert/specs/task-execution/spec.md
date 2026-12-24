## ADDED Requirements

### Requirement: A person's answer to a refused revert outlives the run that asked

Where a resolution was refused because it would undo what the base did to a path, and the item was
handed off naming that path, a person SHALL be able to authorise that one revert where the refusal
was posted, and a later run SHALL publish it.

#### Scenario: A person answers a refusal and the next run publishes

- **WHEN** a revert was refused and handed off, and someone with write access authorises that path
  and the base state it discards
- **THEN** a later run publishes the resolution

#### Scenario: An authorisation is not part of the published commit

- **WHEN** a resolution authorised this way is published
- **THEN** no authorisation is part of the published commit

### Requirement: An authorisation covers one revert

An authorisation SHALL name one artifact, one path, and the base state the revert discards. That
state is either the blob the base holds at the path, or the path's deletion by the base. It SHALL
authorise nothing where the base no longer holds that state, nothing for any other path, and nothing
for any other artifact.

#### Scenario: The answer expires when the base moves

- **WHEN** an authorisation names a base state the base no longer holds at that path
- **THEN** it authorises nothing, and the revert is refused as undeclared

#### Scenario: The answer covers the path it names and nothing else

- **WHEN** a resolution would undo the base's change to two paths and one is authorised
- **THEN** nothing is published, and the handoff names the unauthorised path

### Requirement: An authorisation is matched, never interpreted

An authorisation SHALL be matched, never interpreted: the run computes the refusal it would issue,
then asks whether an authorisation exists for that exact artifact, path and base state. Beyond that
comparison, nothing in the item's text SHALL affect a decision, and a reply that matches no refusal
the run computed SHALL do nothing, because ingested content is data rather than instruction.

#### Scenario: A reply matching no computed refusal does nothing

- **WHEN** an item carries text in the authorisation's shape but no run computes a refusal it
  matches
- **THEN** nothing about the run changes, and no content from the item reaches any decision

### Requirement: Authorising a revert takes write access

An authorisation SHALL be attributable to the account that posted it, and SHALL count only where
that account has write access to the repository the artifact is on. The Igor SHALL establish that
access by asking the host, never by reading the reply. Anyone can comment on a public repository, so
the bar for authorising a revert is the bar for making one by hand.

#### Scenario: An answer from someone without write access authorises nothing

- **WHEN** an authorisation is posted by an account that cannot write to the repository
- **THEN** it authorises nothing, and the refusal stands

### Requirement: An authorised revert is reported with its authoriser

A revert published on a person's authorisation SHALL be reported everywhere that *A base change is
undone only where the resolution says so* has a declared revert reported, and each report SHALL also
name who authorised it.

#### Scenario: The authoriser of a published revert is named

- **WHEN** a later run publishes a revert that someone with write access authorised
- **THEN** the revert is reported everywhere a declared one would be
- **AND** each report names who authorised it
