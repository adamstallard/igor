## Open Questions

### For the owner

- **Who is the provenance author of a lesson drawn from miss files?** A run's lore entry that
  records no person's answer has its pull request assigned to the assignee of the item whose run reported it, as decided.
  `lore-store` makes provenance the sole source of authorship and of an entry's support, the count
  of authors backing it, so naming that assignee as author would credit them with a lesson they never stated and count
  it as their support. Until the owner answers, the author is the Igor's own `bot_login` (*A
  lesson from misses names the Igor as its provenance author*). The alternatives: the item's
  assignee; or the reviewer who merges the entry's pull request, written as its author when it merges.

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
- **Can the App read who made an edit?** (task 7.7) A writer's edit releases a flagged-held
  item, so igor must know the edit's author. If it cannot, only `igor release` releases one, as
  the operator's runbook already says.
- **Does a refused run, or any run, reliably end with the worker's completed report?** (tasks
  7.5 and 7.6) Each run that ends without that report counts as flagged: no transcript, no pull
  request summary, and a flagged-held item wherever the run stopped on a question.

### Waiting on another change

- **How the Igor runs the inquisitor skill itself, and where that run's report goes** (task
  3.6), waits on #211. Until then the Igor starts no inquisitor run of its own, so only its
  workers' questions are filtered and asked.
- **How igor picks the repository a Linear item's work runs in** waits on the Linear adapter
  (#161). Until it exists igor works no Linear item.
- **Where igor's scribe writes its decision records** waits on igor PR #202 (task 7.4). Until
  then `igor lore-search` searches lore entries only, and filter 1 finds no decision record.
