## Why

To build an artifact, Igor reads each path a run changed from the checkout, as if it were a
regular file of UTF-8 text. A symbolic link, a submodule and a binary file are therefore each
published wrong or refused, and so is a file whose stored blob differs from its checkout
because git converts line endings between the two.

## What Changes

- `task-execution` gains seven requirements: (1) an artifact carries each changed path as git
  stores it once `git add` has staged it, whether it is a file, a symbolic link or a
  submodule; (2) a run's changed paths are those `git status` reports, and a nested repository is
  an untracked directory that it reports as one path because the directory holds a repository of
  its own; (3) a nested repository and an unmerged submodule are never staged or published; (4) a
  run that holds its claim and changed either of those two publishes nothing and hands the item
  off; (5) where a merge left a submodule unmerged, or where nested repositories are all a run
  changed, a run that lost its claim publishes nothing and leaves a message on the item; (6) the
  handoff, the lost-claim message and the recorded outcome of a run that changed either name
  its path and say which of the two it is; (7) where `git add` refuses a path, a run that holds its
  claim publishes nothing and hands the item off, and a run that lost its claim leaves the path
  out and names it in its message on the item.
