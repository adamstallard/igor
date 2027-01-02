## ADDED Requirements

### Requirement: Failed runs in a row pause their role

Each failed run that counts under `work-claiming`'s *Three failed runs in a row hand the item back*,
and ended before its worker started, SHALL record the cure key `role:<role>:runs`, and no other run
SHALL. At the recurrence threshold, three by default, the key's condition pauses the role, because a
fault that every item meets, such as a full disk, would otherwise have the Igor hand back one item
after another.

#### Scenario: A full disk pauses the role

- **WHEN** a role has ten items to work, the disk is full, and with no recurrence threshold configured
  its first three runs each fail to clone
- **THEN** the role takes no new item until the condition's cooldown ends, and no item has been handed
  back

#### Scenario: A fault that lasts makes the role try less often

- **WHEN** the cooldown ends, the role takes its probe item, and that run fails to clone too
- **THEN** the role pauses again for a longer cooldown, and the failed run counts toward its item

#### Scenario: One item's broken clone does not pause the role

- **WHEN** one item's clone fails in every cycle, and in each cycle another item's run does its work
- **THEN** the role is not paused, and the one item is handed back at its third failed run

#### Scenario: An item alone in its cycles

- **WHEN** the clone for a role's only item fails in three cycles in a row, and no recurrence threshold is
  configured
- **THEN** the third run hands the item back, and the role pauses
- **AND** after the cooldown the next item to arrive is the probe, and the role resumes if that item's
  run does its work

#### Scenario: A call that got no answer pauses nothing

- **WHEN** three of a role's runs in a row, on different items, end because the tracker does not answer
- **THEN** none of them is an occurrence of this condition

### Requirement: The key of failed runs is an exception to two rules

The cure key `role:<role>:runs` SHALL count toward its condition also where its run posted no handoff,
an exception to *A condition that recurs stops the affected scope from taking new work*. The condition
SHALL stop that role alone, even where the fault affects other roles too. This is an exception to *A
condition's scope is its cure's scope*, because a failed run does not show which roles share its fault.

#### Scenario: Refused claims that post nothing

- **WHEN** the tracker refuses the claim of three different items in a row, none of those runs posts
  anything, and no recurrence threshold is configured
- **THEN** the role takes no new item until the condition's cooldown ends

#### Scenario: Another role on the same machine

- **WHEN** a full disk pauses one role, and another role runs on the same machine
- **THEN** the other role is paused only once its own failed runs reach the threshold

### Requirement: A run row written late opens and clears no condition

Where an Igor could not write a run row as its run ended, and writes it later, the row SHALL neither be
an occurrence of a condition nor clear one, because the rows of later runs may come before it in the
log. It SHALL end a condition's probe only where its run ended after the probe was taken.

#### Scenario: A success written late

- **WHEN** an Igor's run does its work and its row cannot be written, three runs of another Igor of the
  role then fail before their workers start, and the first Igor writes its row
- **THEN** the role stays paused

#### Scenario: A failure written late, during a probe

- **WHEN** one Igor cannot write the row of an item's failed run, another Igor takes that item as the
  role's probe, and the first Igor writes its row while the probe runs
- **THEN** no Igor takes another item as the probe until the probe's own run ends
