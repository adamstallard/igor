## Why

To build an artifact, Igor reads each path a run changed from the checkout, as if it were a
regular file of UTF-8 text. A symbolic link, a submodule and a binary file are therefore each
published wrong or refused, and so is a file whose stored blob differs from its checkout
because git converts line endings between the two.

## What Changes

- `task-execution` gains four requirements. (1) An artifact carries each changed path as git
  stores it once staged, whether it is a file, a symbolic link or a submodule. (2) A path that
  git cannot store as the tree holds it counts as one that execution cannot read. The
  requirements of `rename-arrives-whole` (#120), the open change this one is built after, then
  apply to it: a run that holds its claim publishes nothing and hands the item off, naming the
  path. Such a path is a nested repository, a submodule's directory with files but no checkout,
  one that git refuses to stage, or a path in a conflict that has no conflict markers and that
  the worker left alone. (3) A file whose attributes name a filter, such as Git LFS's or one
  that encrypts, counts as one too once the worker creates or changes it, because the Igor runs
  no filter. (4) A run that lost its claim leaves out a path that execution cannot read. If
  there is such a path, and the run merged the base branch or has nothing else to publish, it
  publishes nothing.
