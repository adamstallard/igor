# The artifact carries only what happened

Builds on: carry-what-a-tree-holds (adamstallard/igor#137)

## Why

On darwin, git can report a tracked file as a new file, under the other Unicode normalisation form
of its name. If the worker never touched the file, the artifact the Igor publishes adds a file
nobody added. If the worker edited it, the artifact carries the file twice. On every platform,
where a `.gitattributes` line such as `* text` covers a file stored with CRLF line endings, git
can report that file as modified though nobody touched it, and staging it rewrites every line.
Nothing refuses such an artifact.

## What Changes

- The commit published as an artifact writes or removes a path only where the worker changed that
  path, or where a merge of the base branch, made by execution, changed it.
- A file that the worker left alone keeps the blob that git's index held for it after any merge
  and before the worker started, even where git would refuse to store the file, or would store it
  with other line endings. This is an exception to two requirements of `carry-what-a-tree-holds`:
  *An artifact carries a changed path as the tree holds it* and *A path git cannot store as the
  tree holds it is unreadable*. The requirement *A filtered file left alone keeps its blob*, also
  in `carry-what-a-tree-holds`, states this same rule for the files whose attributes name a
  filter. *What counts as an untouched file*, a requirement added here, says which files the
  worker left alone.
- A resolution is published only where the worker kept the merge. Where it cancelled the merge, or
  dropped the branch's own commits, as a rebase does, nothing is published and the item is handed
  off. A resolution that changes no file is published.
- Where the merge changed a file without a conflict, and the resolution would publish the version
  that the artifact's branch has, the base's change to the file counts as undone. So nothing is
  published unless the worker declared it.
- On macOS, git in the Igor's clone no longer converts the names it reads from disk
  (`core.precomposeunicode`).
