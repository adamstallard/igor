## Open Questions

### For the owner

- **Who is the author of a lore entry a run proposes?** Proposing groups candidates by their
  *dominant author*, the person who contributed most of an entry's provenance, and assigns each
  pull request to that person (`lore-review`'s *Candidates are proposed as pull requests, one
  per dominant author*). `lore-from-corrections` makes the correcting party a correction's
  author, but a promotion or a lesson drawn from miss files has no correcting party. Until the owner answers, the pull request of a lore entry a run proposes goes to the store-level
  `reviewers`, the fallback the proposing step already has for an author it cannot assign. The
  alternatives: the person whose answer the entry records, with an entry that records no
  person's answer going to the assignee of the item whose run reported it; or the store-level
  `reviewers` for good.
- **Is the worker trusted to keep a more private answer out of the item?** For a question the
  Igor pushed to a repository more private than the item, `file-answer` gives a later run the
  answer, marked not to be quoted in the item (`lore-firing`'s *A later run gets only the answer
  to a question on a more private repository*). Only the worker's compliance keeps it out of a public pull request or comment, though
  `task-execution` otherwise has igor's code, not the worker's instructions, enforce what a run
  may publish. Giving the answer, marked, stands until the owner answers. The alternatives: the loop refuses to
  publish text holding any line of that answer; or the later run gets only that an answer exists
  elsewhere, not the answer.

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
