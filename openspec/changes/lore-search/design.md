## Open Questions

### For the owner

- **How does a lore review use citations when it proposes entries as unused?** A *fire count* is
  how often an entry was injected into a run; a *citation* records that an agent found an entry
  answered a question, so no person was asked. The rule put to the owner: a review picks the
  entries it proposes as unused by fire count alone, and a citation can only keep an entry from
  being proposed, never cause it to be; the review reads citations from the lore repository's
  questions branch. No capability's spec defines that review yet, and the owner has not decided
  the rule, so until then this change says nothing about how a review uses citations. If the owner
  adopts the rule, it goes either into this change, as a requirement of `lore-review` with a
  Rationale entry in that capability's decision record, or into the later change that specifies
  the review. If the owner rejects it, nothing is written.

### Facts a task measures

Each entry's task measures the fact before anything resting on it is built.

- **Can a worker allowed only `Bash(igor lore-search)` pass the command its standard input?**
  (task 7.3) If not, `igor lore-search` is given another way to take the text, and until it has
  one no worker relies on the search. In that case the inquisitor skill's first filter, which
  looks for an answer already recorded, reports lore as not searched.
- **Does Linear keep `<!-- igor:handback -->` as a comment's first line?** (task 7.11) If not,
  Linear handoffs start with a visible marker line instead, and shared-skills #128 reads that
  visible line on Linear.
- **Does a worker running the inquisitor skill reach filter 1 through `igor lore-search`?** (task
  7.1) If not, an issue is filed against shared-skills #128, and no worker relies on lore search
  until it is fixed.
- **Does Claude Code keep per-user state under `HOME` outside `~/.claude`?** (task 7.8) If it
  does, `pinned-skills` misses that state, and an issue is filed against `pinned-skills`.
- **Can a Node program open each path component without following a link, race-free?** (task
  7.9) If not, the Igor counts every write under `flagged-questions` as failed, so each flagged
  run's question is not kept and opens the `question not kept` notice.
- **Is the state-directory id created only once by two processes starting together?** (task
  7.10) If not, a directory can get two ids, one from each process. The flagged-hold entries the
  first process writes then name an id the second does not have, so the second finds those files
  named by no entry and opens the `hold mismatch` notice until creation is fixed.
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
