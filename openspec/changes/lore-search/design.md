## Open Questions

### For the owner

- **How does a process tell that a requested release cannot finish because no running process
  uses the hold's state directory?** The spec counts a release stuck when its entry names a
  state directory other than the role's serving process's (`work-triage`'s *A requested release
  that cannot finish opens a notice*), and that rule stands until the owner answers. The
  alternative is to have `one-process-per-role` record each serving process's state-directory id
  in its serving record; its weakness is that an `igor run`, which keeps no serving record,
  would still go unseen.
- **Where does an Igor publish its identity for the answer service?** The spec has each Igor
  write its App id, bot login and bot user id to the state branch (`surface-adapter`'s *An Igor
  records its identity for the answer service*), and that rule stands until the owner answers.
  Its weakness: anyone who can push to the lore repository can also write that branch, and so
  could list an App of their own as an Igor's. The alternatives are a file a person adds by pull
  request at setup, or no record, with the answer service (shared-skills #128) trusting the Apps
  that the lore repository's owner owns.
- **Does `propose-lore` cover every lore entry a run reports?** `lore-from-corrections` defines
  it as turning a person's correction into a candidate entry; this change also gates a run's
  promotions and lessons from misses on it (`lore-review`'s *The Igor proposes a run's lore
  entries as provisional*), and that rule stands until the owner answers. The alternatives are a
  separate action for a run's own entries, or proposing only corrections. Whichever stands, the
  entry's provenance must name an author: the lore-review spec in force opens one pull request
  per dominant author.
- **May the handback record name a private repository on a public state branch?** It keeps each
  question's repository so a later run can find its file (`lore-firing`'s *The Igor records each
  handback's questions without their text*), and that rule stands until the owner answers. A
  question about a private repository then has that repository's name on the lore repository's
  state branch. Where the role works that repository, igor #220 keeps the lore repository
  private; where it does not, the state branch may be public. The alternatives are keeping such
  a question's repository only on the host, or asking no such question.
- **May a questions-branch hit show what an out-of-scope entry says?** The lore repository's
  questions branch serves every role, and igor passes `branch-search`'s output on unchanged
  (`lore-firing`'s *igor holds no copy of the questions-branch rules*), so a hit may quote an
  answer that cites an entry outside the run's role's scope. Passing the output on unchanged
  stands until the owner answers. The alternatives are having the skill filter hits by a scope
  igor passes it, or searching only the item's repository's questions branch.
- **Must the model steps igor runs itself send a completed report?** Every model step after an
  execution's first worker run counts as a worker run (`task-execution`'s *Every model step of
  an execution counts as a worker run*), so a step that sends no whole-marked report flags the
  run. The steps #153 and #175 add, such as the first call of the prose skill and the calls that
  sign a commit's trailers, send none, so every execution that runs them is flagged: no
  transcript and no pull request summary. Counting every step stands until the owner answers.
  The alternatives are having those steps send one, or exempting steps that run igor's own fixed
  prompts.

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
