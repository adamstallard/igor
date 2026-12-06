## Open Questions

### Facts a task measures

Each entry's task measures the fact before anything resting on it is built.

- **Can a worker allowed only `Bash(igor lore-search)` run `igor lore-search --miss-check` and
  pass the command its standard input?** (task 7.3) If `--miss-check` is refused, miss checks get
  a form the permission admits; if standard input cannot be passed safely, `igor lore-search` is
  given another way to take it. Until both are measured and any form they call for is built, no worker relies on the search or
on miss checks, and
  the inquisitor skill's first filter, which looks for an answer already recorded, reports lore
  as not searched.
- **What form does a Linear comment's URL take?** (task 7.12) *The Igor links each asked
  question's file to its handback* assumes one; if the measured form differs, that requirement is
  corrected before #161 builds the Linear adapter.
- **Does a worker running the inquisitor skill reach filter 1 through `igor lore-search`?** (task
  7.1) If not, an issue is filed against shared-skills #128, and no worker relies on lore search
  until it is fixed.
- **Does Claude Code keep per-user state under `HOME` outside `~/.claude`?** (task 7.8) If it
  does, `pinned-skills` misses that state, and an issue is filed against `pinned-skills`.
- **Can a Node program open each path component without following a link, race-free?** (task
  7.9) If not, the Igor counts every write under `flagged-questions` as failed, so each flagged
  run's question is not kept and opens the `question not kept` notice.
- **How does the Igor read the uid of the process that connects to a run's search channel?**
  (task 7.13) The Igor checks that uid so it answers only the run's own worker, and Node's `net`
  gives no way to read it. On a platform where neither `node:ffi` nor a native addon can read it,
  no worker under `igor serve` there is offered `igor lore-search` until the Igor answers only
  that worker some other way.
- **Is the state-directory id created only once by two processes starting together?** (task
  7.10) If not, a directory can get two ids, one from each process. The flagged-hold entries the
  first process writes then name an id the second does not have, so the second finds those files
  named by no entry and opens the `hold mismatch` notice until creation is fixed.
- **Does a refused run, or any run, reliably end with the worker's completed report?** (tasks
  7.5 and 7.6) Each run that ends without that report counts as flagged: no transcript, no pull
  request summary, and a flagged-held item wherever the run stopped on a question.

### Waiting on another change

- **Which lore entries a review proposes to retire or promote**, and how that review reads fire
  counts and citations, are igor issue #250's, which plans the proposal step that reads the
  citation files this change publishes. This change adds no rule about *disuse*, an entry that is
  never fired or cited.
- **How the Igor runs the inquisitor skill itself, and where that run's report goes** (task
  3.6), waits on #211. Until then the Igor starts no inquisitor run of its own, so only its
  workers' questions are filtered and asked.
- **How igor picks the repository a Linear item's work runs in** waits on the Linear adapter
  (#161). Until it exists igor works no Linear item.
- **Where igor's scribe writes its decision records** waits on igor PR #202 (task 7.4). Until
  then `igor lore-search` searches lore entries only, and filter 1 finds no decision record.

### Known limits

- **Some answers to a Linear item's questions reach no later run.** Such an answer reaches a run
  only as an answer file `branch-search` returns, and `branch-search` reads only the item's
  repository's and the lore repository's questions branches. So the answer is lost for a question
  whose file is on another repository's branch, whose file was withheld or not pushed, or that was
  asked under `igor run`, where no branch search runs. The handback's fixed line still sends
  people to the answer service in those cases, and nothing tells them the answer was lost. igor
  #251 lifts this if its rule lets a Linear comment count as an answer, since the Igor would then
  write the answer from the comment itself.
- **Only `igor release` releases a flagged-held Linear item.** A writer's edit releases a hold only
  where the editor's write access can be read, and nothing maps a Linear user to a repository's write access, so an edit on
  Linear releases nothing until igor #251's rule covers it.

- **Under `igor run` a worker can read entries outside its role's scope.** It runs as the Igor's
  own user, so it can read the lore checkout without searching (task 7.2). The scope rule covers
  the searches the Igor makes for a run.

- **Copying a used state directory is unsupported.** Each copy holds an identical id file, so a
  process on each takes the other's flagged-hold entries for its own, and nothing detects the
  shared id, though the `hold mismatch` notice may show what it causes.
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
