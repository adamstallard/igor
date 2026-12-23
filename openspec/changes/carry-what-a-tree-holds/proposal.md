## Why

To build an artifact, Igor reads each path a run changed from the checkout, as if it were a
regular file of UTF-8 text. A symbolic link, a submodule and a binary file are therefore each
published wrong or refused, and so is a file whose stored blob differs from its checkout
because git converts line endings between the two.

## What Changes

- `task-execution` gains five requirements. An artifact carries each changed path as git stores
  it, whatever kind of entry it is. A nested repository with no gitlink and an unmerged
  submodule are never staged or published, and a run that holds its claim and changed a path of
  either kind publishes nothing and hands the item off. Each handoff, lost-claim message and
  recorded outcome of a run that changed such a path, its claim held or lost, names the path
  and its kind. A run that lost the claim on its
  item publishes nothing, where it would otherwise publish a draft, if it changed a nested
  repository holding a file that repository has not committed.
