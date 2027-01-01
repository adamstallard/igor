# A person can agree to a revert that a run refused

Builds on: defer-a-closed-pull-request (adamstallard/igor#141)
Builds on: handoff-operator (adamstallard/igor#292)
Builds on: carry-only-what-happened (adamstallard/igor#125)

## Why

When a worker resolving a merge conflict undoes what the base branch did to a file, it can say that it
meant to, by writing a declaration for the Igor. Without one, the Igor publishes nothing and hands the
item to a person, naming the change that would be undone. If the person replies "yes, undo it", the next worker reads that reply. But it isn't
told which files the refusal was about, and it is told to leave alone any file the merge did not
conflict on. It may leave the file alone despite the answer, or undo the change without declaring it
and be refused again.

## What Changes

- In `task-execution`, the handoff asks whether to undo the base's change to each file that the refused
  resolution would revert. The next worker is given those files and told to declare each revert that
  the person agreed to.
- The Igor then makes each revert that the worker declared from that list: it publishes the file as the pull request's branch
  has it, whatever the worker left there.
- Also in `task-execution`, that handoff mentions the item's assignees and its creator. It leaves out the
  operator, the person who runs the Igor, unless they are one of those.
