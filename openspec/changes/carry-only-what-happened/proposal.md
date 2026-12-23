Builds on: carry-what-a-tree-holds (adamstallard/igor#137)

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
  under the name git's index holds; (3) a file whose bytes on disk nobody changed has no
  entry in that commit, even where git would store it with other line endings. The third is
  an exception to a requirement that `carry-what-a-tree-holds` adds, another OpenSpec change,
  which the open pull request #137 carries.
