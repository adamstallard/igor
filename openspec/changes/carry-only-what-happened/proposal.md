# The artifact carries only what happened

Builds on: carry-what-a-tree-holds (adamstallard/igor#137)

## Why

On darwin, git can report a tracked file as a new file, under the other Unicode normalisation
form of its name. If the worker never touched the file, the artifact the Igor publishes adds a
file nobody added. If the worker edited it, the artifact carries the file twice. On every
platform, where a `.gitattributes` line such as `* text` covers a file stored with CRLF line
endings, git can report that file as modified though nobody touched it, and staging it rewrites
every line. Nothing refuses such an artifact.

## What Changes

- `task-execution` gains three requirements: (1) the commit published as an artifact writes or
  removes a path only where the worker changed that path, or where a merge of the base branch,
  made by execution, changed it; (2) a file that the read of the working tree reports under a
  name that differs only in Unicode normalisation from the one git's index held, whether or not
  it reports the indexed name too, is written at most once in that commit, under the name the
  index held after any merge and before the worker started; (3) a file that the worker left
  alone keeps the blob git's index held for it after any merge and before the worker started,
  even where git would refuse to store the file, or would store it with other line endings. The
  third is an exception to two requirements of
  `carry-what-a-tree-holds`: *An artifact carries a changed path as the tree holds it* and *A
  path git cannot store as the tree holds it is unreadable*.
