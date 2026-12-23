## Open Questions

- **Does GitHub's tree API accept a symbolic link's entry and a submodule's as the Igor sends
  them?** GitHub documents the modes `120000` and `160000` for a tree entry. Whether the API
  accepts them has not been measured for a tree that holds a symbolic link's blob at mode
  `120000`, or, at mode `160000`, a commit that the repository receiving the tree does not
  hold, which is what a submodule's commit is. Task
  4.1 measures both, on a repository made for the measurement, before the publishing code of
  tasks 4.2 and 4.3 is built. The fallback, if the API refuses an entry: the Igor publishes
  nothing for a run whose changes hold an entry of that kind, and hands the run's item off, as
  the `graceful-handoff` capability specifies, naming the path, its kind, and that the code
  host refused it.
