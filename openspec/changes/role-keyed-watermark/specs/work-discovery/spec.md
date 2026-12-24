## MODIFIED Requirements

### Requirement: Watermarks reduce reconsideration without governing it

Discovery SHALL keep a watermark per role and source, for efficiency only, so seen items are not
reconsidered forever. A cycle that does not act, such as a preview, SHALL NOT advance it. One that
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
- **THEN** the watermark advances past that item, as past any other skipped item

## ADDED Requirements

### Requirement: A role's watermark is its own

A watermark SHALL be identified by the role's name and the source, never by a seat that pays for the
role's model calls, nor by when the process started. A role with no watermark of its own for a
source SHALL be on its first run there, which *A first run does not face the whole backlog* bounds,
even where another role has a watermark for that source. Two roles whose names differ only in text
that credential redaction replaces SHALL share one per source, an accepted limit of redacted keys.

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

### Requirement: A cycle changes only its own role's watermarks

A cycle that saves watermarks SHALL change only the running role's, and keep every other one in
`discovery.json`, even one that no configured role and source uses. Its write SHALL be conditional on
the file still being as the cycle read it. Where GitHub refuses the write,
because the file changed or the branch moved, the cycle SHALL do what `role-process`' *A state write
refused because the branch moved is retried* says for either.

#### Scenario: Two roles save their watermarks at once

- **WHEN** two roles' cycles have each read `discovery.json`, one saves its watermark, and the
  other then sends its own write
- **THEN** the second write is refused, and that cycle reads the file again and saves onto it
- **AND** `discovery.json` then holds the watermark each cycle saved

#### Scenario: A watermark nothing uses is left alone

- **WHEN** a cycle saves its watermarks to a `discovery.json` that also holds one no configured role
  and source uses
- **THEN** that one is still there afterwards, unchanged
