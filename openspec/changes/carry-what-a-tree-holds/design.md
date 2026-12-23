## Open Questions

- **Does GitHub accept a commit on a tree that holds a symbolic link's entry or a submodule's,
  and a branch pointing at that commit?** The Igor publishes with three requests: it creates a
  tree, then a commit on the tree, then points a branch at the commit, by creating the branch
  or by moving it. The tree request is measured: GitHub creates a tree holding an entry at
  mode `120000`, and one holding an entry at mode `160000` that names a commit the repository
  does not hold. On such a tree, the commit request and both forms of the branch request have
  not been measured. Task 4.1 measures all three before the publishing code of tasks 4.2 and
  4.3 is built. The fallback, if GitHub refuses any of the three for an entry of one kind: the
  Igor publishes nothing for a run whose changes hold an entry of that kind. It hands off the
  issue or pull request the run was working, as the `graceful-handoff` capability specifies,
  naming the path, its kind, and that the code host refused it.
