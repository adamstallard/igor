## MODIFIED Requirements

### Requirement: Watermarks reduce reconsideration without governing it

Discovery SHALL keep a watermark per role and source, for efficiency only, so seen items are not
reconsidered forever. A cycle that could not act, such as a preview, SHALL NOT advance it. One that
acted moves it past skipped items, but SHALL NOT pass an item triage chose and the cycle did not
take because: budget, worker slots or seats ran out; a condition (a recurring Igor configuration
fault) stopped the cycle; or the claim got no answer. A claim the tracker
refused SHALL count as taken.

#### Scenario: Seen items not re-triaged

- **WHEN** discovery runs twice with no intervening tracker activity
- **THEN** the second run performs no triage calls

#### Scenario: New items picked up

- **WHEN** an item is created after the last watermark
- **THEN** it appears in the next discovery run

#### Scenario: A preview leaves the mark where it found it

- **WHEN** a cycle runs to show what it would claim, and claims nothing
- **THEN** the stored watermark is unchanged
- **AND** a later cycle that acts still finds every item the preview examined

#### Scenario: An item chosen and never taken is seen again

- **WHEN** a cycle decides to work two items and stops after the first, because its budget ran out
  or a condition stopped the cycle
- **THEN** the next cycle reconsiders the second

#### Scenario: An item whose claim got no answer is seen again

- **WHEN** a cycle decides to work an item and its claim fails because the tracker gave no answer,
  such as a server error or a request that never arrived, so nothing is posted on the item
- **THEN** the next cycle reconsiders that item

#### Scenario: An item whose claim the tracker refused is passed

- **WHEN** a cycle decides to work an item and the tracker answers its claim with a refusal: it
  rejects the request, or accepts it and the claim is not on the item when read back
- **THEN** the watermark advances past that item as past one the cycle took, since a retry would
  be refused the same way until the item or the Igor's permission changed

#### Scenario: An item left for want of a slot or seat is seen again

- **WHEN** a cycle decides to work three items and has two free worker slots
- **THEN** it claims two, and the next cycle reconsiders the third

#### Scenario: An item a role's lane skipped is passed

- **WHEN** a cycle that acted skips an item because the role's lane rejects it
- **THEN** the watermark advances past that item

## ADDED Requirements

### Requirement: A role's watermark is its own

A watermark SHALL be identified by the role's name and the source, never by a seat that pays for the
role's model calls, nor by when the process started. A role with no watermark of its own for a
source SHALL be on its first run there, which *A first run does not face the whole backlog* bounds,
even where another role has a watermark for that source.

#### Scenario: One role's lane rejection does not hide the item from another

- **WHEN** two roles poll the same source and differ only by lane, and the narrower role's lane
  rejects an item
- **THEN** the other role still finds that item fresh on its next cycle
- **AND** nothing about the item has to change for it to be found

#### Scenario: A role added later does not inherit what it never considered

- **WHEN** a second role is configured against a source an existing role has been polling
- **THEN** the new role's cycle is a first run, bounded by the look-back window, rather than one
  that considers only items newer than the existing role's mark

#### Scenario: A renamed role starts again, and only it

- **WHEN** a role is renamed and its sources are unchanged
- **THEN** it is a first run for that role, bounded by the look-back window
- **AND** the marks of every other role polling those sources are unaffected

#### Scenario: A restarted process continues its mark

- **WHEN** a process running a role restarts
- **THEN** it continues its role's mark for each source, the one saved before the restart

#### Scenario: A role's mark does not follow its seat

- **WHEN** the seats a role's model calls are paid from change
- **THEN** it reads and advances the same mark for each of its sources as before

### Requirement: Each role's watermarks are in a file of its own

The Igor SHALL keep a role's watermarks on the state branch in `discovery/<role>.json`, `<role>`
being the role's name. A role's cycles SHALL write no other role's file, and SHALL leave in place a
watermark that nothing configured uses. A cycle that fails to read its role's file, which is not the
same as finding that there is none, SHALL save no watermark.

#### Scenario: Two roles save their watermarks at once

- **WHEN** cycles of the `backend` and `frontend` roles have each read their own watermarks, one
  saves, and the other then saves
- **THEN** `discovery/backend.json` and `discovery/frontend.json` each hold the watermarks their own
  role saved

#### Scenario: A renamed role's old file is left alone

- **WHEN** a role that has saved watermarks is renamed, and cycles then run under the new name
- **THEN** the file under the old name is still on the state branch, unchanged

#### Scenario: A watermark for a source the role no longer lists is left alone

- **WHEN** a source is removed from a role's configuration, and a later cycle of the role saves its
  watermarks
- **THEN** the role's watermark for that source is still stored, unchanged

#### Scenario: A failed read saves nothing

- **WHEN** a cycle has decided on every item it found, and the code host answers with a server error
  when the cycle reads the role's file just before saving
- **THEN** the role's file is unchanged
- **AND** the role's next cycle considers those items again
