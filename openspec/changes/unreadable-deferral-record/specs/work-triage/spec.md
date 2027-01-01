## ADDED Requirements

### Requirement: Only a 404 means there is no record of deferrals

The record of deferrals is the file `deferred.json` on the state branch, which lists the items handed
back. The Igor SHALL go on as with an empty record only where GitHub answers its request for the file
with a 404. The record is *unreadable* where the request fails in any other way, where the answer leaves
out the file's content, or where the content is not JSON.

#### Scenario: Content that is not JSON

- **WHEN** a cycle or a handoff requests the record, and the file's content is not JSON
- **THEN** the record is unreadable, and not empty
- **AND** it stays so until a person repairs or deletes the file

### Requirement: A failed read of the record of deferrals fails the cycle

Where the record of deferrals is unreadable, a cycle SHALL fail with a reason that names the record, and
SHALL work no item, because without the record it would work again every item that still waits for an
answer. Nor SHALL it work an item that a person directed to the Igor through its label or another holder
field, an exception to `work-claiming`'s *A person can direct an Igor through the holder field*.

#### Scenario: A cycle that can't read the record

- **WHEN** GitHub answers a cycle's request for the record with a server error
- **THEN** the cycle fails with a reason that names the record, and works no item

### Requirement: No handoff overwrites an unreadable record of deferrals

Where the record of deferrals is unreadable, a handoff SHALL leave it as it is, because a write would
erase the deferrals in it. The handoff is then not recorded, so its item can be worked again with no
answer, an exception to *An item handed back is not re-worked until something answers*.

#### Scenario: A handoff made while the record can't be read

- **WHEN** a run hands its item back, the Igor requests the record so as to add the handoff to it, and
  GitHub answers that request with a server error
- **THEN** the record keeps every deferral it held, and the new handoff is missing from it

## MODIFIED Requirements

### Requirement: An item handed back is not re-worked until something answers

Where an Igor has handed an item back rather than producing something, that outcome SHALL be
recorded, and the item SHALL NOT be worked again while nothing has answered it. An answer is a
reply from anyone other than the Igor, or an edit to the item itself. The item SHALL NOT be
suppressed where the cause was a fact about the Igor rather than the item, such as a seat whose
token is unset, a command its allowlist refuses, a capacity never observed, or an exhausted budget.

#### Scenario: A handed-back item does not return unanswered

- **WHEN** an item was handed back and nothing has been said on it since, and the item itself
  is unchanged
- **THEN** it is not worked again

#### Scenario: The Igor's own handoff does not make an item fresh

- **WHEN** the only activity since the handoff is the Igor's own message
- **THEN** that alone does not make the item workable again

#### Scenario: A reply lifts the suppression

- **WHEN** anyone other than the Igor comments on a handed-back item
- **THEN** it is worked again

#### Scenario: An edit lifts the suppression

- **WHEN** a handed-back item is retitled, rewritten, relabelled, or its holder changes
- **THEN** it is worked again, whether or not anyone commented

#### Scenario: Running out of budget is not a decision about the item

- **WHEN** an item was handed back because the budget was exhausted
- **THEN** it is not suppressed, because nothing about the item produced that outcome

#### Scenario: A seat that could not be read is no more a decision about the item

- **WHEN** an item was handed back because the worker could not start, its seat's token unset
- **THEN** it is not suppressed, on the same grounds: the Igor's configuration produced that
  outcome, and the next item would meet it identically

#### Scenario: The record is a cache, not a source of truth

- **WHEN** the record does not exist
- **THEN** the item is worked again rather than the cycle failing, because no later cycle
  could read it either, and its loss costs at most one repeated handoff per item
