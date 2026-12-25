## Why

When Igor cannot read a path the worker added or modified, the artifact it publishes leaves that
path out, and nothing says so: a rename whose destination cannot be read is published as the
removal of its source alone.

## What Changes

- `task-execution` gains three requirements for a run with an unreadable path: one that the
  worker or a merge of the base branch added or modified and that Igor cannot read, or a
  directory that Igor cannot list or cannot enter. (1) Such a run publishes nothing, whether it
  holds its claim on the item or lost it to another party. (2) It names each such path, in the
  handoff if it holds its claim and otherwise in a message on the item. Either gives the path
  in a form that shows markup characters in it, such as backticks, as written. (3) The path is
  recorded among what the run changed.
