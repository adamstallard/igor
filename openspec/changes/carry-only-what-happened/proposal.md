## Why

On darwin, git can report a tracked file as a new file, under the other Unicode normalisation
form of its name. If the worker never touched the file, the artifact the Igor publishes adds a
file nobody added. If the worker edited it, the artifact carries the file twice. Neither the
Igor's code nor the code host refuses either artifact.

## What Changes

- `task-execution` gains three requirements: (1) the commit published as an artifact writes or
  removes a path only where the worker changed that path, or where a merge of the base branch,
  made by execution, changed it; (2) a file that the read of the working tree reports under a
  name that differs only in Unicode normalisation from the one git's index held, whether or not
  it reports the indexed name too, is written at most once in that commit, under the name the
  index held after any merge and before the worker started; (3) a file that the worker left
  alone keeps the blob git's index held for it after any merge and before the worker started,
  even where git would store it with other line endings, as after a new `.gitattributes` line,
  or refuse to store it. The third is an exception to two requirements that another OpenSpec
  change, `carry-what-a-tree-holds` (pull request #137), adds: *An artifact carries a changed
  path as the tree holds it* and *A path git cannot store as the tree holds it is unreadable*.
