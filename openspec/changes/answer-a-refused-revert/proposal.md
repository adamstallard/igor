# A person's answer to a refused revert outlives the run that asked

## Why

Where a worker's conflict resolution undoes what the base branch did to a path, and the worker does
not declare it, the Igor, the agent that runs the worker, publishes nothing and hands the item to a
person. A person who agrees to the revert can say so only in words. The next worker reads those
words, but nothing makes it declare the revert, so the Igor can refuse again what the person already
agreed to.

## What Changes

- In `task-execution`, a handoff for a refused revert prints, for each path, a short text that a
  person can post on the item to authorise that revert. Once someone with write access has posted it,
  a later run publishes a resolution that holds that revert, even where its worker does not declare
  it.
