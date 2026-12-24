## Why

On darwin, git can report a tracked file as a new file, under the other Unicode normalisation
form of its name. If the worker never touched the file, the artifact the Igor publishes adds a
file nobody added. If the worker edited it, the artifact carries the file twice. Neither the
Igor's code nor the code host refuses either artifact.

## What Changes

- `task-execution` gains three requirements: (1) the commit published as an artifact writes a
  file or removes a path only where the worker changed that path, or where a merge of the base
  branch, made by execution, changed it; (2) a file that the read of the working tree reports
  under two names that differ only in Unicode normalisation is written once in that commit,
  under the name git's index holds; (3) a file that the worker left alone keeps the blob
  git's index held for it when the worker started, even where git would now store it with other
  line endings. The third is an exception to *An artifact carries a changed path as the tree
  holds it*, a requirement that another OpenSpec change, `carry-what-a-tree-holds` (pull
  request #137), adds.
