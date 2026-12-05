## Open Questions

### For the owner

- **Does the `--in-scope` filter stay, when no searched file yet names a lore entry?** Under
  shared-skills #25 and #128, only a citation file holds an entry id, as `entry`, and a search
  never shows a citation file; a log file never holds one. So *The Igor passes branch-search the
  run's in-scope entries*, which drops a hit whose YAML names an id the run may not see, drops
  nothing today. Until the owner decides, the requirement stands, asking of #128 only that
  `branch-search` take the flag and apply it to a top-level `entry` key. The alternative: cut the
  requirement and the flag, and add the filter when some searched file first names an entry.
- **Do the rules for a private question on a public lore repository stay, once `visibility-guard`
  (#220) refuses that setup?** Under #220, an Igor never works a private repository while its lore
  store is public, so a handback question cannot concern a repository more private than the lore
  repository. Until the owner decides, the rules for that case stand, as a defence should #220's
  check be bypassed: *A more private question's repository stays on the host*, which keeps such a
  question's repository in a `handbacks/` file on the Igor's host, and *Only the process holding a
  private question's repository checks it*. The alternative: cut them.
- **Do rules stay for runs no Igor can make yet?** igor works no Linear item until the Linear
  adapter (#161) exists, and starts no inquisitor run of its own until #211 decides how. Until the
  owner decides, the Linear rules (`--linear`, the Linear comment URL form, task 7.11) and the
  rules for the Igor's own inquisitor run, which `IGOR_RUN=igor` marks, stand, so the changes for
  #161 and #211 inherit them. The alternative: cut them and leave each to the change that makes
  the run possible.
- **Does *A duplicate check during a run keeps to the role's scope* stay with no caller?** Nothing
  in this change runs a duplicate check during a run; the rule binds a later change that does.
  Until the owner decides, it stands. The alternative: cut it and leave it to that change.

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
