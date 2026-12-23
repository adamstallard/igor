## Why

When Igor cannot read a path the worker added or modified, the artifact it publishes leaves that
path out, and nothing says so: a rename whose destination cannot be read is published as the
removal of its source alone.

## What Changes

- `task-execution` gains four requirements for a run whose worker added or modified a path Igor
  cannot read. If such a run holds its claim when it comes to publish, it publishes nothing and hands
  the item off, naming the path. If it lost its claim on the item to another party, it follows
  the lost-claim requirements, and the message it leaves on the item names the path. The handoff and that message each name the
  path so that markup characters in the path, such as backticks, show as written. The path is
  recorded among what the run changed.
