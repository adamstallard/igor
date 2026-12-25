## Why

When Igor cannot read a path the worker added or modified, the artifact it publishes leaves that
path out, and nothing says so: a rename whose destination cannot be read is published as the
removal of its source alone.

## What Changes

- `task-execution` gains four requirements for a run with a path that Igor cannot read, which
  the worker or a merge of the base branch added or modified, or with a directory that Igor
  cannot list or enter. If such a run holds its claim when it comes to publish, it publishes
  nothing and hands the item off, naming the path. If it lost its claim on the item to another
  party, it follows the lost-claim requirements, and the message it leaves on the item names
  the path. Unless it merged the base branch, it also leaves out every removal, and the message
  names each one. The handoff and that message each name a path so that markup characters in
  it, such as backticks, show as written. The path is recorded among what the run changed.
