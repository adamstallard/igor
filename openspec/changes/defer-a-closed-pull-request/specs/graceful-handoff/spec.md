## ADDED Requirements

### Requirement: A handoff that defers its item says how to restart it

Where a run started because a person added the Igor's label, a handoff that defers the item SHALL
say to add the label again. After any other run, a handoff that defers the item SHALL say that
someone with write access, as `work-triage`'s *Only a writer answers a deferral* counts one, can
reply on the item to have the Igor try again. A handoff that defers nothing SHALL NOT offer a reply
as the way to restart the item.

#### Scenario: A failure the Igor will not retry asks for a reply

- **WHEN** a run that no person's label started fails, and its handoff defers the item
- **THEN** the handoff gives the reason, then says that someone with write access can reply on the
  item to have the Igor try again

#### Scenario: A run that found nothing to do asks for a reply

- **WHEN** a run that no person's label started ends with nothing to do, and its handoff defers the
  item
- **THEN** the handoff gives the worker's reason, then says that someone with write access can reply
  on the item to have the Igor try again

#### Scenario: An unresolved conflict asks for a reply, even on a labelled item

- **WHEN** a run that the Igor started because its own open pull request has a conflict cannot
  resolve it, and its handoff defers the item, which carries the `igor:<role>` label a person added
- **THEN** the handoff says that someone with write access can reply on the item to have the Igor
  try again
- **AND** it does not say to add the label again: a label starts no work while that pull request is
  open, but a reply lets the Igor try the conflict again

#### Scenario: An item handed over by label keeps its label instruction

- **WHEN** a run started because a person added the `igor:<role>` label, it fails or finds nothing to
  do, and its handoff defers the item
- **THEN** the handoff says to add the label again

#### Scenario: An item that is not deferred asks for no reply

- **WHEN** a handoff defers nothing, because the budget ran out, because a setting of the Igor's own
  has to change, or because the Igor tries again next cycle
- **THEN** the handoff does not say that someone can reply to have the Igor try again

#### Scenario: A published pull request asks for no reply

- **WHEN** a run that no person's label started publishes its pull request and then cannot finish,
  and its handoff defers nothing
- **THEN** the handoff says that what the run published stands, and that the Igor brings the
  pull request up to date if that pull request can no longer merge
- **AND** it does not say that someone can reply to have the Igor try again
