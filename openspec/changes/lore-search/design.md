## Open Questions

### For the owner

- **How does a lore review use citations when it proposes entries as unused?** A *fire count* is
  how often an entry was injected into a run; a *citation* records that an agent found an entry
  answered a question, so no person was asked. The rule put to the owner: a review picks the
  entries it proposes as unused by fire count alone, and a citation can only keep an entry from
  being proposed, never cause it to be; the review reads citations from the lore repository's
  questions branch. No capability's spec defines a review that proposes entries as unused yet. The owner answered on 2026-10-20
  that the rule holds (commit f5f9fe8a) and is reconsidering that answer, so until he decides this change says nothing about how a review uses citations. If the owner, after reconsidering, keeps the rule, it goes either into this change, as a requirement of `lore-review` with a
  Rationale entry in that capability's decision record, or into the later change that specifies
  the review. If the owner drops it, nothing is written.

- **Does a flagged-held item get answer runs?** `directed-interaction` (#140), which archives before this change, answers a mention by someone
  with write access on any item with a model run that does not claim the item and posts a reply.
  On a flagged-held item that run can meet the sensitive question that put the item on hold, and
  no flagged-run rule limits a reply's text. Until the owner decides, nothing keeps such runs off
  a flagged-held item. The alternatives: a flagged-held item gets no answer run until released, a
  rule this change adds to `work-triage` and #140 cites; or answer runs go ahead under the
  flagged-run rules.
- **Is a flagged question safe on a host where workers run as the Igor's user?** Under `igor run`
  the worker is the Igor's own user, so a later worker, on any item, can read every file under
  `flagged-questions` and `handbacks/` on that host, with the questions, session-log copies and
  private repository names they hold. Until the owner decides, those files are kept as on any
  host. The alternatives: under `igor run`, keep no question or session-log copy on the host, saying only, in the handoff and the ledger
  row, that a question was not kept; or refuse flagged work under `igor run`.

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

### Known limits

- **A lost or reset state branch releases every flagged hold.** Holds are read from the ledger on
  the state branch, so losing that branch releases them all, and a hold whose question was not
  kept and that left no session-log copy leaves no file for the `hold mismatch` notice to find.
  It is accepted as rare and mostly self-healing: a rerun of the item meets the same question
  and is flagged-held again.
- **A steered worker can get a question file about a personal or secret matter pushed.** The
  Igor sees a category only in the run's flag, and a flagged run pushes nothing to a questions
  branch. A worker steered by its item's text, a prompt injection, that omits the flag gets such a file pushed from an
  unflagged run, for every role whose search reads that branch to find; `credential-redaction` (#217) still refuses one holding a
  credential.
- **A marker file is not used to flag a run cut short.** A worker could write a marker in its
  workspace when it meets a question with a category (vulnerability, secret or personal), which the Igor could read even from a run
  cut short. It would be written by the same worker as its report, so it would add a second
  place to read without being any more trustworthy; a run without its completed report counts
  as flagged instead.
