## Why

To build an artifact, Igor reads each path a run changed as if it were a regular file of UTF-8
text, so a symbolic link, a submodule, a binary file and a file under a clean filter are each
published wrong or refused.

## What Changes

- `task-execution` gains four requirements. An artifact carries each changed path as git stores
  it, whatever kind of entry it is. A nested repository with no gitlink and an unmerged
  submodule are never staged, and are refused as a path Igor cannot read is. A handoff, message
  or recorded outcome that names such a path names its kind. A run that lost the claim on its
  item publishes nothing, where it would otherwise publish a draft, if it changed a nested
  repository holding a file that repository has not committed.
