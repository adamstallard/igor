## ADDED Requirements

### Requirement: An Igor's own artifact is work in flight by its author and branch

The tracker adapter SHALL report an item as having work in flight where an open pull request
authored by this Igor's own App, in the item's own repository, is on a branch whose name
fits the loop's naming for that item. On GitHub a name fits where it begins with the loop's
branch prefix (`igor` by default), `/`, any text without a `/`, `/`, the item's number and a
hyphen, whatever follows. This holds whether or not the adapter counts a pull request that
only mentions the item.

#### Scenario: A phase-two artifact on the suffixed branch counts

- **WHEN** the Igor's own open pull request is on a branch that starts with the item's prefix
  and ends in `-build`, the name `two-phase-workflow` gives a build after a merged spec
- **THEN** the item reports work in flight

#### Scenario: A retitled item's artifact still counts

- **WHEN** an item was retitled after the Igor opened its artifact, so that the loop now derives
  a different branch name from the item
- **THEN** the item reports work in flight, through the artifact on the branch made under the
  earlier title

#### Scenario: The artifact counts where a mention does not

- **WHEN** the adapter does not count a bare mention as work in flight, and the Igor's own
  phase-one artifact is open on the item's branch
- **THEN** the item reports work in flight, so triage skips it

## MODIFIED Requirements

### Requirement: Linkage between artifact and item is adapter-supplied

Each adapter SHALL supply the convention linking an artifact to its item, because that
convention varies by tracker. The loop MUST NOT hardcode any linkage form. Each adapter
SHALL also supply a non-closing reference: a form that links an artifact to its item without
closing the item when the artifact merges.

#### Scenario: Linkage convention differs by tracker

- **WHEN** one tracker links by a reference in the artifact body and another links by branch name
- **THEN** each adapter applies its own convention
- **AND** the loop's behaviour is identical in both cases

#### Scenario: A non-closing reference closes nothing

- **WHEN** an artifact refers to its GitHub issue by the adapter's non-closing reference, and
  merges
- **THEN** the issue stays open
