## MODIFIED Requirements

### Requirement: Watermarks reduce reconsideration without governing it

Discovery SHALL keep a watermark per role and source, for efficiency only, so seen items are not
reconsidered forever. A cycle that decided nothing, such as a preview, SHALL NOT advance it. One that
acted moves it past skipped items, but SHALL NOT pass an item triage chose to work and the cycle did
not take: budget ran out, a condition (an Igor configuration fault recurring on every item) stopped
it, or its claim got no answer. An item whose claim the tracker refused SHALL count as taken.

#### Scenario: Seen items not re-triaged

- **WHEN** one role's discovery runs twice with no intervening tracker activity
- **THEN** the second run performs no triage calls

#### Scenario: New items picked up

- **WHEN** an item is created after the last watermark
- **THEN** it appears in the next discovery run

#### Scenario: A preview leaves the mark where it found it

- **WHEN** a cycle runs to show what it would claim, and claims nothing
- **THEN** the stored watermark is unchanged
- **AND** a later cycle that acts still finds every item the preview examined

#### Scenario: An item chosen and never taken is seen again

- **WHEN** a cycle decides to work two items and stops after the first, because its budget ran
  out or a condition stopped its scope
- **THEN** the next cycle reconsiders the second

#### Scenario: An item whose claim got no answer is seen again

- **WHEN** a cycle decides to work an item and its claim fails because the tracker gave no answer,
  such as a server error or a request that never arrived, so nothing is posted on the item
- **THEN** the next cycle reconsiders that item

#### Scenario: An item whose claim the tracker refused is passed

- **WHEN** a cycle decides to work an item and the tracker answers its claim with a refusal: it
  rejects the request, or accepts it and the claim is not on the item when read back
- **THEN** the watermark advances past that item as past one the cycle took, since a retry would be
  refused the same way until the item or the Igor's permission changed

#### Scenario: An item a role's lane skipped is passed

- **WHEN** a cycle that acted skips an item because the role's lane rejects it, and no other item holds
  back the watermark of the source that item came from
- **THEN** the watermark advances past the skipped item

### Requirement: Losing the carried record loses its candidates

Losing a role's discovery file, or leaving it behind by renaming the role, SHALL cost discovery no more
than repeated triage and a wait. An item that is untriaged, or that triage chose and no cycle has taken,
might wait until it changes if it was last updated before a first run's look-back window. That wait is
an exception to these requirements: *State is a cache and correctness never
depends on it*, *A candidate left untriaged is not a candidate triage decided about*, *A failed triage
call leaves the candidate in the pool* and *Watermarks reduce reconsideration without governing it*.

#### Scenario: All discovery state is lost

- **WHEN** the marks and the carried candidates are deleted from the state branch, and a carried item
  was last updated too long ago for *A first run does not face the whole backlog* to consider it
- **THEN** that candidate is not offered to triage again until its item changes

#### Scenario: A renamed role had left an old item untriaged

- **WHEN** a role's cycle leaves an item untriaged because no subscription had room for the call, the role is then renamed, and the
  item was last updated before the look-back window
- **THEN** the renamed role's cycles do not offer the item to triage until it changes, except a cycle
  run with `--since` reaching back to the item's last update

## ADDED Requirements

### Requirement: A role's watermark is its own

Discovery SHALL know a role by its name. A role with no watermark of its own for a source SHALL be on
its first run there, which *A first run does not face the whole backlog* bounds, even where another role
has a watermark for that source.

#### Scenario: One role's lane rejection does not hide the item from another

- **WHEN** two roles poll the same source and differ only by lane, and the narrower role's lane rejects
  an item that the other role's watermark has not passed
- **THEN** the other role's next cycle still considers that item, though nothing about it has changed

#### Scenario: A role added later does not inherit what it never considered

- **WHEN** a second role is configured with a source that an existing role has been polling
- **THEN** the new role's first cycle considers every item updated within the look-back window, not
  only those newer than the existing role's watermark

#### Scenario: A renamed role starts again, and only it

- **WHEN** a role is given a name that no role has had, and its sources are unchanged
- **THEN** its next cycle is a first run
- **AND** the watermarks of every other role polling those sources are unchanged

### Requirement: Each role's discovery state is in its own file

The Igor SHALL keep the watermark of every source listed in a role's configuration, and the candidates
carried beside it, in one file on the state branch, `discovery/<role>.json`, where `<role>` is the role's
name. A role's cycles SHALL write no other role's file.

#### Scenario: Two roles save at once

- **WHEN** cycles of the `backend` and `frontend` roles have each read their own file, one saves, and
  the other then saves
- **THEN** `discovery/backend.json` and `discovery/frontend.json` each hold the watermarks and carried
  candidates their own role saved

### Requirement: A save applies only its own cycle's changes

A cycle SHALL save by applying its own changes to what its role's file holds at that moment, because
another process of the role, such as `igor run` beside `igor serve`, may have saved since the cycle
began. Its changes, for each source it searched, are the candidates it starts or stops carrying and the
watermark it reached, even where that is below the stored one. Where a first run's save
finds a watermark, the new one SHALL stay below every newer item that was neither offered nor carried.

#### Scenario: Two processes of one role save in turn

- **WHEN** two processes of one role have both read the role's file, each then starts to carry a
  different candidate, and the two are within *The number of carried candidates is bounded*
- **THEN** the file carries both candidates after the two saves

#### Scenario: The cycle that saves later had left an item untaken

- **WHEN** two processes of one role triage the same new item; one skips it and saves; and the other,
  which chose it and ran out of budget before claiming it, saves afterwards
- **THEN** the stored watermark is below the item, and the role's next cycle considers it again

#### Scenario: A cycle stops carrying what another process began to carry

- **WHEN** a cycle has read the role's file, another process of the role then saves, starting to carry
  a candidate, and the cycle skips that candidate and saves
- **THEN** the file no longer carries that candidate

#### Scenario: A first run finds another process's watermark when it saves

- **WHEN** a cycle begins as a first run, and an item was last updated before its look-back window; and
  another process of the role then stores a watermark that is older still, before the cycle saves
- **THEN** the cycle's save leaves the watermark below that item, and the role's next cycle considers it

#### Scenario: A source the role no longer lists keeps its watermark

- **WHEN** a source is removed from a role's configuration, and a later cycle of the role saves
- **THEN** the role's watermark for that source is still stored, unchanged

### Requirement: A save that another write overtakes starts over

Where another process writes the role's file after a save has read it and before the save's own write
lands, the save SHALL write nothing and start over from the new content. After five tries the cycle
SHALL stop trying and report the failure. It then stores no watermark, though *Watermarks reduce
reconsideration without governing it* and *A first run does not face the whole backlog* say that a
cycle does: this is an exception to both.

#### Scenario: Another process saves while a save is under way

- **WHEN** a cycle has read the file to save, and before its write lands another process of the role saves,
  starting to carry a candidate that the cycle did not triage
- **THEN** the file ends with the cycle's changes, and still carries that candidate unless the bound on
  carried candidates sheds it

#### Scenario: Other saves land first every time

- **WHEN** another process writes the role's file during each of a cycle's five tries to save
- **THEN** the file holds what the other process wrote, and the cycle reports the failure

### Requirement: A cycle that fails to read its file saves nothing

A cycle that fails to read its role's file, at its start or when it saves, SHALL write nothing to the
file and report the failure, because its save could drop what the file holds or, after a failed first
read, let decided items whose triage fails push out waiting ones. Writing nothing is an exception to
*Watermarks reduce reconsideration without governing it* and *A first run does not face the whole
backlog*. A missing file, or one that is not valid JSON, SHALL count as empty, not as unread.

#### Scenario: The read at the start of a cycle fails

- **WHEN** the code host answers with a server error when a cycle first reads the role's file
- **THEN** the cycle reports the failure, and otherwise runs as a first run does: it offers recent items to
  triage, and claims and works what triage chooses
- **AND** when the cycle ends, the file's watermarks and carried candidates are as they were

#### Scenario: A failed first read pushes out no carried candidate

- **WHEN** a role's file carries a candidate of a source, and a cycle's first read of that file fails; the
  cycle then offers triage items that the file's watermark has already passed; and the triage calls about
  them that fail are as many as the candidates that a source may carry
- **THEN** the file still carries the candidate, and the role's next cycle offers it to triage
- **AND** the items whose calls failed are not kept for a later cycle, which is an exception to *A failed
  triage call leaves the candidate in the pool*

#### Scenario: The read for a save fails

- **WHEN** a cycle has triaged its items, and the code host answers with a server error when the cycle
  reads the role's file to save
- **THEN** the cycle reports the failure, and the file's watermarks and carried candidates are unchanged
- **AND** the role's next cycle considers the items above those watermarks again

#### Scenario: There is no usable file

- **WHEN** a cycle saves, and the role's file does not exist or its content is not valid JSON
- **THEN** the save writes a file that holds the cycle's own changes
