# lore-firing: constraints, rejected alternatives and rationale

## Rejected

- **Rejected: A salt or keyed hash for the question hashes in a handback record.**
  Facing: a reader of the state branch could learn a short, predictable question by hashing
  likely questions.
  Lost because: no hash sits on a branch less private, by visibility level, than its question's
  repository: a question about a repository more private than the lore repository keeps its hash on
  the host, and `visibility-guard`, the capability #220 adds, which must archive before this change,
  never works a private repository through a public lore store,
  [igor PR #220's *A private repository is never worked through a public lore store*](https://github.com/adamstallard/igor/pull/220).
  Instead: the record keeps each question's plain hash, and accepts that a private lore
  repository's readers can see hashes of questions about private repositories they cannot read,
  the trade-off every visibility comparison in igor makes by comparing levels, not readers.
  Paths: src/handoff.ts
- **Rejected: Holding every run given an answer more private than the item's repository for a person before it publishes.**
  Facing: a worker restating, in the item's repository, an answer it was given from a more private
  repository, which the line check (*The loop publishes no line of an answer more private than the item's repository*) does not
  catch.
  Lost because: after the line check and the dropped excerpt ([lore-firing's *A run given an answer from a repository more private than its item's publishes no excerpt of its result*](spec.md)), the risk left is the worker
  restating private detail in its own words, while a hold would stop
  every such run, even one that restates nothing.
  Instead: the run publishes, under the line check and with no excerpt of its result.
  Paths: src/execute.ts

## Rationale

- **Rationale: The Igor sets an answer's authority from its author's access.**
  The Igor reads the commenter's permission with its own App installation token, so it needs no
  person's credential: GitHub serves its endpoint for a collaborator's permission to installation
  tokens under the Metadata read permission every App holds.
  Evidence: [GitHub's permissions required for GitHub Apps, Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-github-apps?apiVersion=2022-11-28#repository-permissions-for-metadata)
- **Rationale: The loop publishes no line of an answer more private than the item's repository.**
  The check compares each answer line with at least 6 characters left once Markdown markup and
  whitespace are removed, except a line already in the item's repository at the run's base
  commit or in a GitHub item's own thread. What the item's repository's readers can already read
  cannot leak to them, so publishing it again reveals nothing new. A Linear item counts as
  private as a source, so a line found only in its thread is not exempt. Any other line of 6 or more
  characters can be a real excerpt, such as a private host and port. A line of markup alone,
  such as `---` or `- [ ]`, carries no text of the answer, and a line under 6 characters, such as
  `Yes.`, carries too little to be one. The floor of 6 is a judgment, not a measurement.
  Evidence: [CommonMark's thematic breaks](https://spec.commonmark.org/0.31.2/#thematic-breaks) and [GitHub Flavored Markdown's task list items](https://github.github.com/gfm/#task-list-items-extension-), where `---` and `- [ ]` are markup with no text of their own
- **Rationale: A run given an answer from a repository more private than its item's publishes no excerpt of its result.**
  lore-firing's *The Igor withholds every hit from a more private questions branch* keeps from a
  run what its work repository's readers may not see, but covers only `branch-search` hits.
  `file-answer` gives a later run the answer to a question the Igor asked on a repository more
  private than the item's repository, the work repository where the run publishes its pull
  request, comments and handback. So the run holds text the item's repository's readers may not see.
  *The loop publishes no line of an answer more private than the item's repository* refuses only a line of the answer copied
  whole, so the Igor's excerpt of the worker's result could carry it reworded. This follows a flagged run, whose
  pull request carries no excerpt because its result may hold a sensitive question's text.
  Evidence: [lore-firing's *A later run gets only the answer to a question on a more private repository*](spec.md)
  Evidence: [lore-firing's *The Igor withholds every hit from a more private questions branch*](spec.md)
  Evidence: [task-execution's *A flagged run's records and posts hold none of its text*](../task-execution/spec.md)
- **Rationale: A later run gets only the answer to a question on a more private repository.**
  The run gets the answer, not a refusal, because the item's work waits on that answer: a run
  denied it would work without the decision the item waited on. It gets nothing else of that
  repository's questions branch, which its item's readers may not see.
  Evidence: [lore-firing's *A question about a more private repository is asked on its own questions branch*](spec.md), whose handback says the work waits on a question recorded elsewhere
- **Rationale: No entry reaches a run more visible than its sources.**
  What a run may be shown is bounded by where its output is published, so an entry drawn from a
  private repository must not reach a run whose work repository is public, whatever the entry's
  scope. Scope says which roles an entry is for, not who may read where it came from. The
  repositories an entry was drawn from are those its provenance items' `source`s name; whatever
  mined a provenance item recorded its `source`, and no `url` is parsed for one. For a run on an item in a
  public repository, the lore repository is among every entry's sources too: an entry's claim and
  body live as a file there, and whoever can push to it, or review a proposal there, can reword the
  entry, so wording written in a private lore repository by people who read private matter could
  reach a public reply. For a run on an item that is not public it is not counted, as
  `directed-interaction` rules for an answer, since that rule decides which sources are public.
  This comparison is by visibility level, so counting it on a private item's run would change
  nothing, while on an internal item's run it would withhold every entry under a private lore
  repository. Not counting it means a run on an internal or private item may be given wording its
  item's readers cannot trace; the leak this closes is the one into a public reply, which anyone
  can read.
  Evidence: [lore-review's *A public destination refuses privately-sourced entries*](../lore-review/spec.md), the same bound applied where an entry is proposed
  Evidence: [lore-review's *Which run entries the Igor does not propose*](../lore-review/spec.md), under which the Igor proposes no run entry to a lore repository more visible than the entry's sources
  Evidence: [#100](https://github.com/adamstallard/igor/pull/100), whose `lore-store` delta adds the `source` field and forbids reconstructing it from the `url`
  Evidence: [lore-review's spec](../lore-review/spec.md), whose reviewers amend an entry by editing its file in the lore repository
- **Rationale: A branch search that fails is named as not searched.**
  The Igor itself starts the inquisitor skill's Python script `branch-search`, with its own
  credentials, rather than the worker. A host may lack Python, though the deployment guide's
  prerequisites list it, or may lack the skill. A search must then say the branch was not read rather than report it as empty.
  Evidence: [the deployment guide's prerequisites](../../../docs/deployment.md)
- **Rationale: An Igor runs its worker's lore searches.**
  The inquisitor skill's scripts search with credentials, and a worker holds none but its seat's
  token, a model-provider credential that reads no repository, while its Bash runs only its role's `commands`. So the Igor runs the scripts with its own
  credentials and hands the worker their results.
  Evidence: [`allowedTools` built from `role.commands` in `src/execute.ts`](../../../src/execute.ts)
  Evidence: [task-execution's *The worker is given an explicit environment holding no credential but its seat's*](../task-execution/spec.md)
- **Rationale: A Linear item takes its work repository's visibility as a destination and stays private as a source.**
  What a run may see is bounded by where its output is published. A Linear item's run publishes
  its pull request, and the pull request's comments, in its work repository, so what the run is
  shown or given and what its line check compares with take that repository's visibility. Its
  handback, posted on the Linear item, asks no more than the run may see, so a question never
  shows the item's readers more than the run's own output, published in the work repository, may. igor reads no visibility for a Linear item, so where it compares the item as a
  source, for the log and miss files a run on it writes, their `asked_in` links and a run entry's
  sources, igor gives the item the most private level, and a file holding the item's words goes to
  no public branch. The item's words reaching a transcript or published text are left to #220,
  whose `visibility-guard` keeps a private repository's text off a public state branch, and whose
  Open Question 8 takes up such text from a Linear item on the state branch. Nothing here limits
  the item's words in the text the run publishes in its work repository.
  Evidence: [lore-firing's *The item's repository is where its work runs*](spec.md)
  Evidence: [lore-review's *A public destination refuses privately-sourced entries*](../lore-review/spec.md), archived and in force: a lore entry is published only where its sources may be seen, the bound that output's destination limits what it may hold
  Evidence: [lore-firing's *The Igor withholds every hit from a more private questions branch*](spec.md): a run is shown no hit that comes from a questions branch, the branch of questions and answers about a repository, more private than the item's repository, where the run publishes, the bound this entry applies to a Linear item as a destination
