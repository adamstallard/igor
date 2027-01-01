## ADDED Requirements

### Requirement: A tracker adapter supplies a non-closing reference

Beside its linkage, the reference that closes an item when the artifact merges, each tracker adapter SHALL supply a *non-closing reference*: a form that refers to
an item from an artifact without closing the item when the artifact merges. On GitHub it is
`Answers #<n>`.

#### Scenario: A merge leaves the issue open

- **WHEN** a pull request whose body refers to its GitHub issue only by the non-closing reference merges
- **THEN** the issue stays open

### Requirement: An Igor finds its own pull requests by author and branch

For an item, the adapter SHALL report this Igor's own pull requests, open, merged or closed, newest
first: each one that its App opened, in the item's repository, on a branch named as the Igor names its
branches for that item. On GitHub that is `igor/<role>/<number>-` followed by anything. An open one
SHALL count as work in flight, whatever else refers to the item.

#### Scenario: A retitled item's pull request still counts

- **WHEN** an issue is retitled after the Igor opened a pull request for it
- **THEN** the issue reports work in flight, and the work is that pull request

#### Scenario: Somebody else's pull request does not hide the Igor's own

- **WHEN** another person's open pull request mentions an issue for which the Igor has one open
- **THEN** the adapter still reports the Igor's own pull request for the issue
