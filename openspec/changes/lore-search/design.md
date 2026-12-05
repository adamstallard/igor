## Open Questions

### For the owner

- **How does a process tell that a requested release cannot finish because no running process
  uses the hold's state directory?** The spec counts a release stuck when its entry names a state directory other
  than the role's serving process's (`work-triage`'s *A requested release that cannot finish opens
  a notice*), and that rule stands until the owner answers. The alternative is to have
  `one-process-per-role` record each serving process's state-directory id in its serving record;
  its weakness is that an `igor run`, which keeps no serving record, would still go unseen.
- **Where does an Igor publish its identity for the answer service?** The spec has each Igor
  write its App id, bot login and bot user id to the state branch (`surface-adapter`'s *An Igor
  records its identity for the answer service*), and that rule stands until the owner answers.
  Its weakness: anyone who can push to the lore repository can also write that branch, and so
  could list an App of their own as an Igor's. The alternatives are a file a person adds by pull
  request at setup, or no record, with the answer service (shared-skills #128) trusting the Apps
  that the lore repository's owner owns.

### Facts a task measures

Each entry's task measures the fact before anything resting on it is built.

- **Can a worker allowed only `Bash(igor lore-search)` pass the command its standard input?**
  (task 7.3) If not, `igor lore-search` is given another way to take the text, and until it has
  one no worker relies on the search. In that case the inquisitor skill's first filter, which
  looks for an answer already recorded, reports lore as not searched.
- **Does Linear keep `<!-- igor:handback -->` as a comment's first line?** (task 7.11) If not,
  Linear handoffs start with a visible marker line instead, and shared-skills #128 reads that
  visible line on Linear.
- **Can a Node program open each path component without following a link, race-free?** (task
  7.9) If not, the Igor counts every write under `flagged-questions` as failed, so each flagged
  run's question is not kept and opens the `question not kept` notice.
- **Is the state-directory id created only once by two processes starting together?** (task
  7.10) If not, a directory can get two ids, one from each process. The flagged-hold entries the
  first process writes then name an id the second does not have, so the second finds those files
  named by no entry and opens the `hold mismatch` notice until creation is fixed.
- **Can the App read who made an edit?** (task 7.7) A writer's edit releases a flagged-held item,
  so igor must know the edit's author. If it cannot, only `igor release` releases one, as the
  operator's runbook already says.
- **Does a refused run, or any run, reliably end with the worker's completed report?** (tasks
  7.5 and 7.6) Each run that ends without that report counts as flagged: no transcript, no pull
  request summary, and a flagged-held item wherever the run stopped on a question.

### Waiting on another change

- **How the Igor runs the inquisitor skill itself, and where that run's report goes** (task 3.6),
  waits on #211. Until then the Igor starts no inquisitor run of its own, so only its workers'
  questions are filtered and asked.
- **How igor picks the repository a Linear item's work runs in** waits on the Linear adapter
  (#161). Until it exists igor works no Linear item.
