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
- **AND** it does not say to add the label again, since the label did not start this run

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
- **THEN** the handoff does not say that someone can reply to have the Igor try again

### Requirement: A handoff after a bot's label names a person's label

Where a run started because a bot added the Igor's label, a handoff that defers the item SHALL say
that a person can add the label again, and SHALL offer no reply as a way to restart it, whatever the
item. A bot can label an item outside the role's sources or lane, or one assigned to somebody, and a
reply on such an item does nothing. *A handoff that defers its item says how to restart it* does not
apply to such a run.

#### Scenario: A bot's label ends in a handoff that names a person's label

- **WHEN** a run started because a bot added the `igor:<role>` label, it fails or finds nothing to
  do, and its handoff defers the item
- **THEN** the handoff says that a person can add the label again, and does not say that someone can
  reply

### Requirement: A handoff after `igor run --claim` names the command

Where a person started the run with `igor run --claim` and the run published nothing, its handoff
SHALL say to run that command on the item again. It SHALL NOT say that a reply restarts the item or
that the Igor tries again by itself, because neither is sure to happen: where no source of the role
returns the item and it is not a waiting item (`work-triage`), no cycle looks at it. This is an
exception to *A handoff that defers its item says how to restart it*.

#### Scenario: A named item's handoff asks for the command, not a reply

- **WHEN** a run that `igor run --claim` started fails or finds nothing to do, and its handoff defers
  the item
- **THEN** the handoff gives the reason, then says to run the command on the item again
- **AND** it does not say that someone can reply to have the Igor try again

#### Scenario: A named item's early failure promises no next cycle

- **WHEN** a run that `igor run --claim` started fails before its worker starts, a failure that
  defers nothing because it cost no model call
- **THEN** the handoff says to run the command on the item again
- **AND** it does not say that the Igor tries again next cycle
