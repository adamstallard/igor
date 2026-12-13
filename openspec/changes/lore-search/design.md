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
  7.9) If not, the Igor counts every write under `flagged-questions` and `handbacks/` as failed:
  no flagged run's question is kept, and the Igor opens the `question not kept` notice for each.
  A question about a repository more private than the lore repository keeps its repository and
  hash only under `handbacks/`, so with that write failed, the run's ledger row says no process can
  check the question's miss check or answer.
- **How does the Igor read the uid of the process that connects to a run's search channel?**
  (task 7.13) The Igor checks that uid so it answers only the run's own worker, and Node's `net`
  gives no way to read it. If neither `node:ffi` nor a native addon can read it on a platform,
  the Igor can answer no worker's search there. Before anything is built on that requirement, *A
  run's search channel is kept to its worker* is then changed to say what a worker under `igor
  serve` on that platform is told instead of search results.
- **Is the state-directory id created only once by two processes starting together?** (task
  7.10) If not, a directory can get two ids, one from each process. The flagged-hold entries the
  first process writes then name an id the second does not have, so the second finds those files
  named by no entry and opens the `hold mismatch` notice until creation is fixed.
- **Does a refused run, or any run, reliably end with the worker's completed report?** (tasks
  7.5 and 7.6) Each run that ends without that report counts as flagged: no transcript, no pull
  request summary, and a flagged-held item wherever the run stopped on a question.

### Decisions for a person

- **Which of a flagged run's withheld outputs has a two-phase run flagged in its fix round
  already published?** Under #150 (at 9be5a113), a two-phase run's first worker writes the
  change, then a consistency read checks it and a fix round answers the read. By the fix round
  the run has already written to the state branch its first worker's transcript, the paths it
  left out of its commit (listed in the row it writes when it pushes) and the consistency read's
  report, and has opened its pull request with a body. The scenario of *Every rule for a flagged
  run SHALL cover the whole execution* says a flag in the fix round keeps every transcript of the
  execution unwritten, which the first worker's transcript already contradicts, and the other
  three are out as well. A person picks one of three fixes, each trading #150's resume, which
  reads that transcript, against the flagged-run guarantee: hold those writes until the run ends,
  judge the flag per phase, or record the gap as a Known limit and narrow that scenario. Until
  then, that scenario overstates what a two-phase run withholds.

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

- **An answer to a Linear question whose file fails to push reaches no later run.** The Igor
  pushes a question's file only after posting the handback, whose URL the file links, so when
  posting it cannot tell that a push its checks allow will then fail, as on a network error or a
  branch that kept moving. Such a question carries no line saying its answer cannot be read, so
  the handback sends people to the answer service, and nothing tells them that answers given there
  never reach a later run. igor #251 lifts this if its rule lets a Linear comment count as an
  answer, since the Igor would then write the answer to the question's file from the comment
  itself, where a later run reads it.
- **Only `igor release` releases a flagged-held Linear item.** A writer's edit releases a hold only
  where the editor's write access can be read, and nothing maps a Linear user to a repository's write access, so an edit on
  Linear releases nothing until igor #251's rule covers it.

- **Under `igor run` a worker can read entries outside its role's scope or withheld for
  visibility.** It runs as the Igor's own user, so it can read the lore checkout without
  searching (task 7.2). The scope rule and the visibility rules cover the searches the Igor makes
  for a run and what it fires; such a worker on a public item can still read an entry drawn from
  a private repository and publish the entry's text in the public item's repository. Task 7.2
  files an issue to close this.

- **Copying a used state directory is unsupported.** Each copy holds an identical id file, so a
  process on each takes the other's flagged-hold entries for its own, and nothing detects the
  shared id, though the `hold mismatch` notice may show what it causes.
- **A lost or reset state branch releases every flagged hold.** Holds are read from the ledger on
  the state branch, so losing that branch releases them all, and a hold whose question was not
  kept and that left no session-log copy leaves no file for the `hold mismatch` notice to find.
  It is accepted as rare and mostly self-healing: a rerun of the item meets the same question
  and is flagged-held again.
- **In a run given an answer more private than the item's repository, the worker's own rewording of it is not caught.** When
  `file-answer` has given a run an answer from a repository more private than the item's
  repository, the worker itself writes the run's commits, its comments and the work its handback
  reports. The Igor refuses to publish any of them that holds a line of the answer copied whole,
  comparing against the output each answer line with 6 or more characters left once markup and
  whitespace are removed, other than one the item's repository's readers can already read (*The loop publishes no line of an answer more private than the item's repository*),
  and leaves the run's result out of the
  pull request body. The worker can still restate the answer in its own words in the item's
  repository, whose readers may not see the repository the answer came from. Against that stands only
  the note passed with the answer, that it comes from a more private repository and is not to be
  quoted in anything the run publishes. The note does not forbid restating, since the answer is
  given so that the work in the item's repository can use it. With output that repeats a compared answer line refused, and the result left out of the pull
  request body, the risk left is the worker restating private detail in its own words, whether
  or not the item's text steered it. Why
  the run gets the answer, and why such runs are not held for a person, is in the Rationale and
  Rejected entries of `lore-firing`'s decision record.
- **A steered worker can get a question file about a personal or secret matter pushed.** The
  Igor sees a category only in the run's flag, and a flagged run pushes nothing to a questions
  branch. A worker steered by its item's text, a prompt injection, that omits the flag gets such a file pushed from an
  unflagged run, for every role whose search reads that branch to find; `credential-redaction` (#217) still refuses one holding a
  credential.
