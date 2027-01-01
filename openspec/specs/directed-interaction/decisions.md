# directed-interaction: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: The waiting-set rules (*Each cycle takes a mention down one path*, *Where the later paths of a mention apply*, *A mention waits until it is answered*, *An answered mention is not answered again*, *The waiting mentions are kept on the state branch*, *A lost state branch may cost a waiting mention or one more run*, and *A mentions source with no watermark finds what still waits*) stay spread across those requirements, the list in *Each cycle takes a mention down one path* giving only the paths' order and each other requirement stating one path or how the waiting set is kept, though consistency reads draw findings on them asking to gather each path's effect on the waiting set, or what a lost state branch costs, into one requirement.**
  Because: each of the two shapes tried drifted: first, with each path's condition split across several requirements, the parts drifted from each other; second, with the conditions also copied into the path list, the copies drifted from the requirements defining them. One requirement holding every path's effect would be such a copy again, and TLC, the TLA+ model checker, already checks through the PathSpec property of directed-interaction's `model/Mentions.tla` that the paths combine correctly, whichever requirement states each.
  Evidence: the round-8 consistency read found a path's condition split across requirements drifting, so each condition was copied into the path list, [commit 1d8ece09](https://github.com/adamstallard/igor/commit/1d8ece09d0e76eb0f36baaf048dd55a2455080cc); the round-10 read found those copies drifting from the requirements defining them, so the list was cut back to the order, [commit f5aab1f4](https://github.com/adamstallard/igor/commit/f5aab1f41c854dd688fdb951073d45326a2882ec)
  Holds while: no read finds a new kind of finding in it, the set of rules the title names, a new kind being one the title does not list.
  Paths: openspec/specs/directed-interaction/spec.md
- **Constraint: The exceptions to other capabilities' rules stay stated in the directed-interaction requirements listed below. Each such requirement says which rule it excepts, by title or by describing it, with the words "an exception to", in the excepting requirement's own text or in one of that requirement's scenarios. No exception is written into the excepted rule itself, because an OpenSpec change can edit another capability's rule only by carrying a whole copy of it under `MODIFIED`, and the copy in a change archived later replaces that one. The exceptions are these. *An answer-only run reads for a stop once, just before posting* is an exception to `surface-adapter`'s *Claim verification also reports a stop*. *An answer-only run's run row says how it ended* is an exception to `task-execution`'s *Transcripts and outcomes are captured to the state branch* and to `seat-budget`'s *Every invocation records which role spent from which seat*. *An answer-only run gets lore only from its item's repository or a public one* is an exception to `lore-firing`'s *The whole in-scope store is injected while it fits*. *A mention's candidate is not passed over for a worker on its item* is an exception to `role-process`'s *An item a worker holds is passed over, and a stop on it reaches that worker* and *A role's workers run at once, each in a slot of its own*. *A mention whose run a condition ends waits for a new run* is an exception to `stuck-conditions`' *A stop ends the runs under way in its scope as handoffs*. *A mention's item is answered where it would be skipped for work* is an exception to `work-claiming`'s *An Igor claims before it starts*, and to `work-triage`'s rules that skip an item another party holds, one already being worked and a closed one. *A held mention is told why it waits, once for each cause* is an exception to `work-triage`'s ban on commenting on a candidate while the role has no seat. *A lost state branch may cost a waiting mention or one more run* is an exception to `work-discovery`'s *State is a cache and correctness never depends on it*. *How a held mention's causes are read* is an exception to how `seat-budget` defines a seat that a role can spend. *The mentions source keeps a watermark of its own* is an exception to `visibility-guard`'s *An unanswered visibility read at a cycle leaves its repository unworked*. *A dropped mention opens no condition* is an exception to `visibility-guard`'s *A visibility mismatch at a cycle opens a read-cleared condition* and *A candidate less visible than the lore store is skipped*. *An answer-only run gets comments as item-comments says* is an exception to four of `item-comments`' rules, and follows the rest: *A handoff and its answers are marked*, *The worker is told how to weigh an answer*, *A prompt holds at most 8,000 characters of comments* and *A run reads the comments just before its claim*. The same requirement is an exception to `work-triage`'s *The question and the answers to a close are marked*, *Another Igor's close is marked too* and *A close is marked even if the record can't be read*. *What an answer-only run gets on a pull request* is an exception to `item-comments`' *A prompt holds at most 8,000 characters of comments*. *The mentions source's timings are fixed in code* is an exception to `role-config`'s *Timing values are configurable with stated defaults*. Consistency reads, spec-check's checks of a change against every other spec, draw two kinds of finding because exceptions are stated this way: that an excepted rule reads as unconditional in its own spec, and that another change's `MODIFIED` copy of an excepted rule does not mention the exception. Whoever acts on a read's findings declines both kinds by pointing to this entry.**
  Because: a whole copy of another capability's requirement is overwritten by any change archived later that carries its own copy, so the exception would be lost, as the evidence shows for keys other changes added to role-config's list, while the excepting requirement's reference to the excepted rule would not.
  Also covers: *How an answer-only run ends*, an exception to `work-claiming`'s *On GitHub, a label removed by anyone but the Igor is a stop*
  Evidence: lore-search and signed-publishing, two open changes, each carried a whole copy of *A role declares its sources, lane, behaviour, permissions, and reviewers*, the requirement listing role-config's keys, that left out keys other open changes add. A whole copy replaces its requirement when its change archives, so each of these copies would drop the keys of every change archived before it, and a copy would drop an exception written into the requirement it replaces in the same way, [lore-search's copy at commit a9a4644c](https://github.com/adamstallard/igor/blob/a9a4644c586cd66fc48ccd0a5822ac1ca6849251/openspec/changes/lore-search/specs/role-config/spec.md#L5), [signed-publishing's copy at commit 140c50b8](https://github.com/adamstallard/igor/blob/140c50b88199beb3b7b1e88b7942f60e779c29ce/openspec/changes/signed-publishing/specs/role-config/spec.md#L83)
  Also covers: eight more exceptions, in requirements that the OpenSpec change `mention-work` adds to directed-interaction. This constraint holds for them as for those above. Each line gives the requirement that makes the exception, then in parentheses the rule it excepts:
  - *A lost state branch may cost a second issue* (`work-discovery`'s *State is a cache and correctness never depends on it*)
  - *A lost question record costs its options* (the same `work-discovery` rule)
  - *The issue's and the pull request's threads have a limit each* (`item-comments`' *A prompt holds at most 8,000 characters of comments*)
  - *An answer of no on the issue does not turn down a request on the Igor's pull request* (`item-comments`' *Triage is told how to weigh an answer*)
  - *A run on the Igor's pull request does not stop at an answer of no on the issue* (`item-comments`' *The worker is told how to weigh an answer*)
  - *Triage of a request hides no pull request comment for its author* (`work-triage`'s *Triage isn't shown comments that can't answer the question*)
  - *Taking the Igor's label off stops a filing* (`work-claiming`'s *On GitHub, a label removed by anyone but the Igor is a stop*)
  - *A failed run's handoff may ask for a new mention* (`graceful-handoff`'s *A handoff that defers its item says how to restart it*)
  Holds while: no read finds a new kind of finding in it, the set of exceptions listed beside its title, a new kind being one that list leaves out.
  Paths: openspec/specs/directed-interaction/spec.md

## Rationale
- **Rationale: An answer-only run gets lore only from its item's repository or a public one.**
  A reply can repeat any lore its run was given, and it reaches every reader of the answered
  item at once and cannot be taken back. An entry from the item's own repository reaches only that
  repository's readers. Unless another repository is public, an entry from it can reach readers
  who cannot read it: a public reply reaches everyone, and a private repository's
  outside collaborators may read neither a second private repository nor an internal one, which
  only the enterprise's members read. The Igor cannot tell whether two repositories have the same
  readers, so it gives lore from another repository only where that repository is public.
  `lore-firing` in force filters lore by the roles an entry applies to, not by where its sources
  came from, and #216, which withholds lore from a run more visible than its sources, archives
  after this change, so until #216 is built this rule alone keeps an answer from repeating lore
  whose sources some of its readers cannot read. The cost is that an answer-only run lacks that lore even where it would only have used it,
  not repeated it. Task 3.3e draws the same line for issues. Each provenance item's repository is
  read from its `source`, which the miner recorded; a link can be missing or point elsewhere, so
  reading it would let a private source through. For an answer on a public item, the lore
  repository counts among every entry's sources too, an entry with no `source` included: an entry's claim and body live as a file
  there, and whoever can push to it, or review a proposal there, can reword the entry, so wording written in a private
  lore repository by people who read private matter can restate that matter, and the Igor cannot
  tell a harmless edit from a revealing one. An answer on a private item does not count it, so
  keeps the lore its provenance sources allow, and a hand-written entry with no `source`. An
  answer on a private item comes only under a private lore repository, since *A mention from a
  repository a public store must not record is not held* drops such a mention under a public or an
  internal one, whose state branch has readers who may not be allowed to read the item. Counting the lore repository for answers on private items would withhold
  every entry from them, since a private lore repository is neither their item's repository nor
  public, and those entries include the lore drawn from private repositories, which lore-review
  proposes only to a private lore repository. As the cost of not counting it, the rule accepts
  that wording a lore-repository writer added may reach a private item's readers who cannot read
  the lore repository; the leak it closes is the one into
  a public reply, which anyone can read.
  An answer on an internal item doesn't count the lore repository either, since counting it would
  withhold every entry of a private lore repository from such answers. The cost is that wording from
  a private lore repository may reach members of the enterprise who cannot read that repository. An
  answer on a private item carries the same kind of cost, and it is accepted here too: internal
  repositories are taken to be rare, and to be used much as private ones are, by the people who work
  in them. That is a judgment, not a measurement.
  Evidence: an outside collaborator added to a private repository can read it without being a member of the organization, [GitHub docs](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-outside-collaborators/adding-outside-collaborators-to-repositories-in-your-organization); internal repositories are not visible to people outside the enterprise, including outside collaborators on organization repositories, [GitHub Enterprise Cloud docs](https://docs.github.com/en/enterprise-cloud@latest/repositories/creating-and-managing-repositories/about-repositories#about-internal-repositories)
  Evidence: the `lore-firing` delta of lore-search, the change pull request #216 carries, cites the requirement this entry explains, and only `directed-interaction`, the change pull request #140 carries, adds that requirement. So lore-search archives after `directed-interaction`, since its delta would otherwise name a requirement not in force, [lore-search's citation at commit b64b256f](https://github.com/adamstallard/igor/blob/b64b256f816d262d6401bd67426136fccc99d56c/openspec/changes/lore-search/specs/lore-firing/spec.md#L157)
  Evidence: `source` names where a mined item came from and is never rebuilt from its `url`, [#100](https://github.com/adamstallard/igor/pull/100)
  Evidence: lore-review in force has a proposal's reviewers edit an entry's file in the lore repository to amend it, [lore-review spec](../lore-review/spec.md)
  Evidence: lore-review in force refuses an entry drawn from a private repository into a public lore repository and accepts it into a private one, [lore-review spec](../lore-review/spec.md)
- **Rationale: An answer-only run reads for a stop once, just before posting.**
  An answer-only run checks for a stop only once, just before it posts its reply (task 3.3a), so
  a stop said while it runs does not halt it at once; the run goes on to its end, posts nothing,
  and counts as answered. That is accepted because such a run only reads and writes one reply, so
  it runs on for little time after a stop, and the reply the stop was said against is still never
  posted. How long such runs last was not measured, so that they are short is a judgment. The
  one stop check stays unless task 3.3g, measuring answer-only runs once they exist, finds one
  longer than a claim checkpoint interval, at which a claimed run looks for a stop on its item.
  Evidence: #242's *An item a worker holds is passed over, and a stop on it reaches that worker* has a running worker answer a stop at its next check for one, not at once, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: The item shows whether a run had claimed it when its label was taken off.**
  The source reads the claim, which is on the item from the run's start, and does not rely on the
  Igor's stop receipt alone. The receipt is posted only at the run's next check of its claim, so a
  mention read before that would be answered in spite of a real stop. Where posting the receipt
  fails, it is not tried again, and every later mention would be answered in spite of the stop.
  Where a run's end left no mark, a removal counts as a stop although none was meant, which costs an
  answer one cooldown.
  Evidence: the Igor posts its stop receipt once, and drops the error where the post fails, [src/loop.ts](../../../src/loop.ts)
- **Rationale: The serving process remembers when its answer-only runs were at work.**
  A run that answers posts nothing on the item where a stop ends it, so only the process can tell that
  the label went during that run. The memory ends with the process. The mention that the run was
  answering stays settled after a restart, since the run's row in the execution log says so. A restart
  thus costs only the hold on the item's other mentions.
  Evidence: a stopped answer's row records its mention answered, which the source reads from the log, [src/mention-store.ts](../../../src/mention-store.ts)
- **Rationale: An answer runs no commands on code from a fork or a bot.**
  A run that answers holds the seat's token, so running the role's commands, or loading settings
  and instructions from the tree, on code nobody with write access wrote would run that code with
  the token. A fork's code comes from its author, who may have no write access. A bot's commits,
  such as Dependabot's dependency updates, bring in code no person wrote. Every
  bot except the Igor's own App is refused by its account's type, not by a permission read: GitHub
  can report no write access for an App's bot while the App writes through its installation, so the
  read doesn't show what a bot can do, as the measurement under *A mention the role would handle*
  shows. The Igor's own App's commits do not make a pull request
  untrusted: they come from the role's own runs, whose commands the role already runs. GitHub
  names `web-flow` as committer of every commit the App makes through the Git Data API, which is
  how the Igor publishes, so a commit the App authored and `web-flow` committed counts as the
  App's.
  Every commit the head holds beyond the default branch is judged, not only the pull request's own,
  because the checkout holds the base branch's commits too, and commands run on all of it. The
  default branch's commits are not judged, because the role's other work already runs commands on them.
  A commit made on GitHub's website, such as an "Update branch" merge, also names `web-flow` as
  committer. It is judged by its author where GitHub's signature on it is valid, so that such a
  merge by somebody with write access doesn't stop the commands. The signature shows that GitHub made
  the commit; the committer's name alone does not, since whoever pushes a commit can write
  `web-flow` into it. But the signature doesn't show that the author wrote the code. An agent
  working for a person through GitHub, such as Copilot, gets signed commits that name the person as
  author. Where that person has write access, those commits are trusted, as are the commits an agent
  pushes under such a person's name with git: the agent acts with access that person gave it, and the
  person answers for what it puts on the branch.
  GitHub finds a commit's accounts by the email addresses in it, which whoever makes the commit can
  set, so a commit can name somebody with write access who did not make it. A commit is not refused
  for being unsigned, unless it names a person as author and `web-flow` as committer. A pull request
  from a fork gets no commands run, so somebody with write access put the commit on the repository's
  own branch, and by that vouches for it. The same holds for an unsigned commit that names the Igor's
  App as author. Requiring signed commits
  would keep answers from running commands wherever people don't sign.
  Evidence: GitHub uses the email address in a commit's header to link the commit to an account, [GitHub docs](https://docs.github.com/en/pull-requests/committing-changes-to-your-project/troubleshooting-commits/why-are-my-commits-linked-to-the-wrong-user)
  Evidence: on 2026-12-30 GitHub's REST listing of a pull request's commits gave "Update branch" merges as authored by the person, committed by `web-flow` and validly signed; for a commit somebody else had written `web-flow` into, it reported no signature. On 2026-12-19 a permission read of `web-flow` gave `push: false`, [directed-interaction design](../../changes/directed-interaction/design.md)
  Evidence: on 2026-12-30 GitHub's listing of the commits of a pull request based on another branch left out that branch's commits, and comparing the default branch with that pull request's head gave them too; of three longer comparisons, one gave all its 8,783 commits and the other two ended at exactly 10,000, [directed-interaction design](../../changes/directed-interaction/design.md)
  Evidence: on 2026-12-30 commits that Copilot and v0 made for a person were authored by the person, committed by `web-flow` and validly signed, [directed-interaction design](../../changes/directed-interaction/design.md)
  Evidence: #174's *No call loads the worked repository's settings* has every `claude -p` call pass `--setting-sources user` and `--strict-mcp-config`, keeping the worked tree's settings, skills, MCP servers and `CLAUDE.md` out, [#174](https://github.com/adamstallard/igor/pull/174)
  Evidence: GitHub runs a workflow that Dependabot triggers as if its pull request came from a fork, with a read-only token and no Actions secrets, [GitHub docs](https://docs.github.com/en/code-security/dependabot/troubleshooting-dependabot/troubleshooting-dependabot-on-github-actions)
  Evidence: on 2026-10-04 a Git Data API commit the igor-generalist App made with an installation token, its request setting no `author` or `committer`, read by REST as authored by `igor-generalist[bot]` and committed by `web-flow`, [app-identity design](../../changes/archive/2026-10-13-app-identity/design.md)
- **Rationale: A mention the role would handle.**
  A bot account's mention is ignored by the account's type, not by its permission read, because
  the collaborator record says nothing reliable about a bot: it reports an installed App's bot
  account as having no write access, yet the App writes through its installation. The type holds
  whatever the record says.
  Ignoring bots also keeps one Igor from directing another through a mention. This stands until
  someone needs Igors to question each other.
  Evidence: on 2026-10-04 the collaborator permission endpoint on this repository returned `permission: none` and `push: false` for `dependabot[bot]` and `github-actions[bot]`, two installed Apps, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4)
  Evidence: a reply an Igor posts is a bot's, since #156 settles that on GitHub every Igor is a GitHub App, [#156](https://github.com/adamstallard/igor/pull/156)
- **Rationale: A run a mention starts ends with a reply.**
  A mention whose run's reply fails, as on a repository archived since the mention, may never take
  a reply. Without its run row marking it unanswerable, it would wait for good, read by id and handed on
  to a run that fails every cycle. Once it is marked, the cycle's report names
  it so a person learns of it. The run does not tell a lasting failure from a passing one: telling
  them apart takes reads of the item, the repository and the App's installation whose answers
  were not measured, and no measurement shows these cases to be common. A mention whose reply was
  lost to a passing failure is named in the cycle report like any other released mention.
  Evidence: an archived repository is read-only, so nothing can reply on it, [GitHub docs](https://docs.github.com/en/repositories/archiving-a-github-repository/archiving-repositories)
- **Rationale: An Igor learns it was addressed by being mentioned.**
  The mentions source reads from 150 seconds before its watermark, because GitHub lists a pull
  request's new update time some seconds after a review or line comment, stamped with that
  event's earlier time, so a read from the watermark exactly would pass over it for good. The
  longest delay measured was 14 seconds, one sample accurate to about 1.5 seconds either way;
  150 seconds is ten times that, rounded up. The factor of ten is not fitted to data, since each
  lag was measured once; it is a starting value that leaves room for delays longer than the few
  seen. The wide margin costs only re-reading two and a half minutes of changes, and among them
  the source drops by id each mention it already handed on that is answered. The margin covers the slowest listing the source reads, `issues?since=`, though `pulls/comments?since=` listed a line comment sooner. A comment edit is stamped with its own time and listed within seconds, so an edit needs no more margin.
  Evidence: on 2026-12-05 a comment-only review moved its pull request's `updated_at` in REST, GraphQL and search, but the new value showed 10 to 12 seconds after the review, stamped with the review's `submitted_at`, and `issues?since=` still left the pull request out 4 seconds after, [PR 35 in igor-throwaway-tests](https://github.com/adamstallard/igor-throwaway-tests/pull/35) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: on 2026-12-12, on a draft pull request opened by one GitHub App, another App's approval showed in the pull request's `updated_at` 12 seconds late and in `issues?since=` 14 seconds late, and its line comment showed in `updated_at` 11 seconds late and in `issues?since=` 13 seconds late, though `pulls/comments?since=` listed that comment after 3 seconds, [PR 51 in igor-throwaway-tests](https://github.com/adamstallard/igor-throwaway-tests/pull/51) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: on 2026-12-12 an edit to a comment on that pull request moved the pull request's `updated_at` to the edit's own time, and `issues?since=` listed the pull request 4 seconds after the edit, [PR 51 in igor-throwaway-tests](https://github.com/adamstallard/igor-throwaway-tests/pull/51) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
- **Rationale: A held mention is told why it waits, once for each cause.**
  The reply giving the hour a seat is back is posted even on an item a discovery query returns,
  as an exception to `work-triage`'s ban on commenting on a candidate while every seat serving the
  role is held.
  Without that exception, the ban would block the reply on every cycle for an item in the role's
  query and lane: triage cannot judge such an item without a seat, so it holds discovery's
  watermark below it and is a candidate again each cycle. The person who mentioned the Igor
  there would hear nothing until a seat was back and the reply no longer mattered.
  The requirement uses #143's *a seat it can spend*, since #143 archives before this change. A
  seat's owner, the person whose subscription it is, keeps back a share of it, and a seat at or
  past the line that share sets is not one the role can spend. While every seat of the role is at
  or past its line, a mention waits as for a spent seat, with the same reply, since answering
  would spend the share the owners keep back. The line rises through the seat's usage window, so a
  seat can be spent again before its reset, and the hour in that reply can come before it.
  A pause ranks above a seat and the share because it has no known end: the hour a seat is back
  would promise an answer the pause may still hold up, and a reply saying the answer waits for the
  share would name the wrong cause. Only the reply of the cause a mention is held for is posted at
  a time, so a mention never gets, at once, two fixed replies that disagree about why it waits.
  Evidence: a candidate left untriaged holds its source's watermark back, [work-triage spec](../work-triage/spec.md); a seat at or past its line is not one the role can spend, and the line rises through the window, [#143](https://github.com/adamstallard/igor/pull/143)
  Evidence: a condition clears when its probe finds the fault cured or its discriminator changes, at no time known in advance, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: A failed answer-only run says so.**
  A failed run's reply counts as the mention's answer, so the mention stops being acted on once
  it is posted. A run that *How an answer-only run ends* gives a failure reply, such as one that
  failed on an unset seat token, posts that reply, inviting the person to mention the Igor again once the fault is fixed;
  a new mention brings the retry. Retrying the first mention each cycle would fail silently while
  the fault lasts, and the person would never learn of it; retrying it once the fault is gone
  would need the mentions source to tell when that is. It can in three cases: a spent seat budget
  ends at the seat's reset, a removed seat file leaves the role's other seats to answer on, and a
  condition's probe finds when the condition's fault is cured. So
  a run that failed on a spent or removed seat, or a probe run that met its condition's fault again, posts
  nothing, and its mention is answered later.
    Evidence: a used-up seat can be spent again once its window resets, [seat-budget spec](../seat-budget/spec.md)
  Evidence: a condition clears when its probe item no longer meets its fault, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: Each cycle takes a mention down one path.**
  The path list gives only the order of the paths, and each path's condition and effect are stated
  once, in the requirement that names the path. A list that restated those conditions would need
  every restatement kept in step with the requirement it copied. TLC checks the order, rather than a
  reviewer reading the requirements: `model/Mentions.tla`'s PathSpec takes every case a cycle can meet
  except two failed reads. One is of the record of deferrals, triage's list of the items it skips until
  someone answers, since a cycle in which that read fails takes up no mention. The other is of the files
  of a mention's lore-store pull request, since no case in the model records that read. The tests in
  `test/mentions.test.ts` go through what path a mention takes for each result of it. TLC checks that the path the
  list picks satisfies each requirement, stated on its own terms. The order matters where two paths apply at once: under a public or internal store, a waiting mention
  of unknown visibility whose author has lost write access must take the kept-off path, which
  leaves it waiting, since release would write the mention to the execution log on the store's
  state branch. The kept-off and dropped paths write no
  execution-log record, so both come before release.
  Evidence: with release tried before the dropped and kept-off paths, TLC finds a violation of UnknownUnderPublicStoreOffBranch, the invariant that under a public or internal store a mention of unknown visibility gets no execution-log record: release writes one for a waiting such mention whose author has lost write access, [NoPublicPathsFirst.cfg](../../changes/directed-interaction/model/negative/NoPublicPathsFirst.cfg)
  Evidence: TLC finds no case where the path the model's PathOf picks breaks another requirement, [MentionsPaths.cfg](../../changes/directed-interaction/model/MentionsPaths.cfg); and each `model/negative/NoPath*.cfg` configuration turns off one path, and TLC then finds violated the invariant that configuration names, such as [NoPathHeld.cfg](../../changes/directed-interaction/model/negative/NoPathHeld.cfg)
- **Rationale: A mention waits until it is answered.**
  `docs/architecture.md` rejects a floor held behind unfinished work, because a floor held behind
  something that never clears re-reads everything newer every run. The mentions source holds
  one in a single case, for at most 24 hours: below a new mention that *A public store's mention of
  unknown visibility is kept off the state branch* keeps out of the waiting set. Every other
  mention that waits for an answer is in a set on the state branch, and the source reads each by id
  every cycle, so in every other case its watermark moves to each
  cycle's read, unless the cycle fails to list what changed, to read the lore
  store's visibility or to read the record of deferrals. A cycle can move the watermark past a
  mention whose run is still going; if that run ends in a way for which *How an answer-only run ends* leaves the mention waiting, such
  as a crash or a spent seat, the mention still waits, and the first cycle after the run ends reads it by id and
  treats it as any waiting mention, handing it on or holding it back. Where that requirement has a failed run post a failure reply, the reply
  answers the mention. A run a `work-claiming` stop
  ended posts nothing, and its run row ends the wait. A
  probe that meets its condition's fault again posts nothing, and its mention stays held until
  the condition clears. A mention held back waits until its cause ends,
  as a seat resets, a pause lifts or the conversation share frees. One that can no longer be
  answered is released: by its run's row; or, where no run is answering it, by the source,
  once any one kind of read, of the mention, of its author's write access, of its item's comments,
  of its lore-store pull request's files or, with that store private, of its repository's visibility,
  has failed for 24 hours, or once a read gives another reason that *A waiting
  mention no run can answer is released* names, such as its author losing write access. The 24 hours are a judgment, one day of failed reads, not a measured figure. A
  mention whose item was transferred fails every read, since the transfer gives the comment
  holding it a new id, and is released the same way; the author is not told, and design.md's
  transfer entry gives what that costs. Reading by id, not from a listing of the repository, keeps
  a mention whose repository leaves the read set, and releases one edited so that it no longer
  mentions the Igor, which no listing would find again. A restart loses no waiting mention; after
  a lost state branch, the 30-day listing for a source with no watermark rebuilds what of the set
  it can find, losing a waiting mention older than 30 days or on an item closed since it was
  posted. A pause from a condition nobody cures can last a long time, and its mentions wait as
  long, each read once a cycle. That cost is accepted because releasing a mention would drop a
  request nobody had answered, while the pause reply has told its author why the answer waits.
  Evidence: a watermark held below unfinished work, a floor, is rejected, since work that never clears would make every run re-read everything newer, [architecture](../../../docs/architecture.md)
  Evidence: with the watermark moved to each cycle's read and held below nothing, TLC finds every mention by someone with write access answered or released, except one deleted before any read handed it on or one the 30-day listing misses. Spec, the model's run-over-time specification, leaves out visibility, and with it the kept-off path, so it does not show the mentions that *A mention from a repository a public store must not record is not held* drops with no record. PathSpec, a second specification in the same module, checks which path every mention takes in one cycle, a dropped one included. TLC checks Spec through crashes and runs failing on a spent seat in `model/Mentions.cfg`, and through crashes and a state branch lost once in `model/MentionsLost.cfg`, both against `model/Mentions.tla`, [directed-interaction model](../../changes/directed-interaction/model/Mentions.tla)
  Evidence: on 2026-12-13 a REST read of a transferred issue at its old address answered `301` with its new one, and its comment got a new id and URL, [directed-interaction design](../../changes/directed-interaction/design.md)
- **Rationale: A waiting mention no run can answer is released.**
  A mention held back, such as for a seat, starts no run until its cause ends. If the mention or
  its item is deleted or transferred meanwhile, or the App leaves its repository, no later read
  lists it and every read of it by id fails, so no run starts that could mark it unanswerable, and
  it would wait for good. A mention whose author's write access the source cannot read also
  waits, so that it can check again, yet the source hands that mention to no run, so no run could mark it
  unanswerable either. The source releases on 24 hours of failed reads, whatever the failure,
  rather than tell deletion, transfer and a lost installation apart: none is shown to be common, each is named
  in the cycle report, and the read cannot tell the first two apart, since a deleted comment and a
  transferred issue's comment answer alike at their old id.
  Evidence: on 2026-12-13 a transferred issue's comment answered `404` at its old id in REST and resolved to nothing in GraphQL, and so did a comment the App deleted, [directed-interaction design](../../changes/directed-interaction/design.md)
  Evidence: with that release off, TLC finds `WaitingDrains` violated, a deleted mention waiting for good, `model/negative/NoReleaseDeleted.cfg` against `model/Mentions.tla`, [directed-interaction model](../../changes/directed-interaction/model/Mentions.tla)
- **Rationale: An answer-only run gets comments as item-comments says.**
  A question such as "what do you think of the last suggestion?" can be answered only from the
  comments before it. The worker is not left to fetch them, since it holds no GitHub credential and
  so could read no private repository's. Comments by
  people without write access are given too, since everything an Igor reads is data, not
  instruction, whoever wrote it. As `task-execution` requires, each is delimited as untrusted
  content.
  Evidence: "Issue bodies, comments, linked pages, code — all untrusted and delimited as such when passed to the worker", section 5.4 of the [architecture](../../../docs/architecture.md)
  Evidence: the scenario *Ingested content delimited as data* covers "an item's body or comments", and the worker's environment holds no credential but its seat's token, [task-execution spec](../task-execution/spec.md)
- **Rationale: An answer-only run is told whether work on its item is under way.**
  People ask an Igor whether it is working on an item. The item cannot answer that: a claim message
  stays there after the run has ended, and the `igor:<role>` label can stay too: a run that only
  brings an open pull request up to date leaves on a label that a person added. The process serving
  the role knows which of its runs are at work, so it tells the worker that answers. Claim messages
  stay hidden from that worker, as `item-comments` has them.
  Evidence: on 2026-12-29 Claude Sonnet 5 was asked "are you working on this?". It was first shown the claim messages and told nothing about runs. It then wrongly said yes in 10 of 10 answers about an item whose run had ended without posting a handoff there. Given the two texts of task 3.3i and no claim messages, it was right in 50 of 50 about whether a run was at work, though 5 of those answers wrongly added that no run had started yet, [directed-interaction design](../../changes/directed-interaction/design.md)
- **Rationale: A mentions source with no watermark finds what still waits.**
  A mentions source with no watermark reads back only `work-discovery`'s look-back window, so a
  mention that waited longer than that, for a seat, a pause or the conversation share, would never
  be answered. Listing the open items in the repositories the source reads finds a mention still
  waiting on an open item: an answered one is linked by a reply that answers it, while a mention
  linked only by a reply saying it waits still counts as waiting, so the listing hands it on. It
  looks back 30 days, not over every open item, because `work-discovery` forbids reading a
  repository's entire open history on a first run. A first start cannot be told from a lost state
  branch, since neither has state to read, so the listing runs on both. The listing also drops a
  mention followed by a person's stop on its item, or by a removal of the Igor's label. A source
  with a watermark would do otherwise: after a stop that ended no run of the mention, it would keep
  the mention waiting until the stop lifts, and after a removal that was no stop, it would answer at
  once. A stop after a mention may have ended a run of it, and the listing cannot check, since that
  run's row, which would say a stop ended it, went with the state branch. Rerunning that work would
  act against a person's explicit stop, while dropping the mention costs only a second mention, so
  the drop is the cheaper mistake.
  Evidence: a source with no watermark must not triage a repository's entire open history, [work-discovery spec](../work-discovery/spec.md)
- **Rationale: A process checks its own live runs before starting one for a mention.**
  The execution log records a run only once it ends, and a lost state branch can take even that,
  so the log cannot tell a later cycle that a run is still answering a mention. The process's
  memory survives that loss, so checking its own runs there, those going and those ended since the
  current cycle read the mention, leaves no case where a mention gets two answers. Checking only the runs going
  is not enough: a run can reply and end after the cycle's read and before the cycle starts a run,
  and the cycle, holding a read made before the reply, would start a second. A process that replaces a crashed one has no run in its memory, yet no run of its predecessor can still reply: a worker never posts, since the loop posts each reply (task 3.3) and the crashed process's loop is gone. #242's *A process that takes over ends its predecessor's surviving workers* also ends, before the new process starts a run, any worker a killed predecessor left running on the new process's host, so no such worker keeps spending a seat. No other process can start a second run: under #242, which archives before this change, one
  process serves a role, and a process stops its workers, before anything more is posted for them, in
  two cases: it finds that another process has replaced it, or its last landed write of its serving
  record is 20 minutes old, while a process on another host takes over only after it has
  watched that record for 30 minutes and seen no write. A reply that a process posted before it stopped its workers answers the mention, so the mentions
  source skips it. The TLA+ model, which has one serving process, checks the in-memory check:
  with it off, TLC finds two replies to one mention (`model/negative/NoInMemoryCheck.cfg`).
  Evidence: every run's transcript and outcome, the execution log's records among them, are written to the state branch, [task-execution spec](../task-execution/spec.md)
  Evidence: #242's *A serving process that cannot rewrite its record stops its workers* requires that, before every claim, publication or post, a serving process checks how old its last landed record write is, and *A serving process another has replaced stops at once* requires a replaced one to stop its workers and post nothing, [#242](https://github.com/adamstallard/igor/pull/242)
  Evidence: #242's *A process that takes over ends its predecessor's surviving workers* ends, before the process taking over starts a run, any worker its killed predecessor left running on the new process's host, so no such worker keeps spending a seat, [#242](https://github.com/adamstallard/igor/pull/242)
  Evidence: the in-memory check is needed: with it off, TLC finds two replies to one mention, [NoInMemoryCheck.cfg](../../changes/directed-interaction/model/negative/NoInMemoryCheck.cfg)
- **Rationale: A public store's mention of unknown visibility is kept off the state branch.**
  A visibility read can fail for a moment, as any GitHub read can, and dropping the mention would
  then lose a request from a public repository for good on one bad read. Keeping it in the waiting set would write it to a state
  branch whose readers may not be allowed to read its repository. The same holds under an internal store, since
  the repository can be private. No repository is less visible than a private store, so under one the mention joins the waiting set. Holding the mentions source's
  watermark below it writes nothing and brings the mention back each cycle. A mention already waiting stays waiting: its id
  is already in the branch's history, so writing it again publishes only that it still waits,
  while keeping it only in memory would lose it on a restart. The source otherwise holds no floor,
  because a floor behind something that never clears re-reads everything newer for good; the
  24-hour release bounds that re-reading here, as it bounds every other failed read.
  Evidence: a visibility read GitHub does not answer leaves its repository unworked for the cycle and holds the candidate's source watermark back, [#220](https://github.com/adamstallard/igor/pull/220)
- **Rationale: `igor run` answers no mention.**
  `igor run` is a dev tool. Letting it answer mentions would mean coordinating it with a served
  role: a start record naming the host `igor run` runs on, an `igor serve` process on another host
  waiting for that run to finish or for a bound on how long it can last, and a re-read of the
  records before every run starts. Those cost rules, and state in the TLA+ model, for no user,
  since the mentions of a role `igor serve` runs are already answered by that process.
  Evidence: #242's decision 3, which archives before this change, makes `igor run` a dev tool, has the docs say not to point it at a served role, and adds no other coordination between `igor run` and a serving process, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: A fixed-text reply names no cure key.**
  A refused command, a file path or an environment variable's name can show a private setup, and a cure
  key can name a person: a seat's id is whatever name the organization's configuration gives the
  seat, which can be its owner's, as in `seat:adam:credential`.
  The people who read a pause reply or a failure reply are mostly not the role's operators: anyone
  in a public repository, every member of the enterprise in an internal one, and outside
  collaborators in a private one. So in every repository the reply names what is stuck only by its
  kind, such as a seat's token, which tells the person who asked why the answer waits or failed.
  The cure key and the details, such as the refused command itself, go to the cycle report, which
  the role's operators read; the reply adds nothing to what the execution log already holds.
  Evidence: a public repository is visible to everyone on the internet, [GitHub docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
  Evidence: an outside collaborator added to a private repository can read it without being a member of the organization, [GitHub docs](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-outside-collaborators/adding-outside-collaborators-to-repositories-in-your-organization)
  Evidence: the organization's configuration declares seat identifiers, and a seat's credential key is `seat:<id>:credential`, [seat-budget spec](../seat-budget/spec.md), [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: A conversation share of 0 turns answering off.**
  A `conversation_share` of 0 turns answering off because a role that
  comments as part of its work needs an off switch: leaving `comment` out of `allow` would stop
  its work's own comments too. With answering off, no mention waits for an answer. Igor logs once at load that answering is
  off, so a person who sees mentions go unanswered can find why.
  Evidence: a role's default actions are draft pull requests and comments, [task-execution spec](../task-execution/spec.md)
- **Rationale: A held mention is held for the highest-ranked of its causes.**
  An answering run is a new run, so a rule that stops the role's new runs stops it too, and the
  mention waits. A condition, for one, stops a role because its fault would repeat on every
  item, and an answering run would repeat it. The requirement names any such rule rather than
  conditions alone, so another change's rule that stops new runs can rely on it rather than add
  its own hold. Ranking every cause in one list gives each held mention one cause at a time, so
  overlapping causes, such as a condition on every seat, which also leaves no seat to spend, never
  leave a mention held for two causes at once. A condition without a discriminator, such as which credential failed,
  clears only through a probe item after its cooldown; one with a discriminator also clears
  when its value changes, but the probe argument at the end of this entry is about a condition
  without one. A condition on what the role may do as work, such as a refused command, does not stop an
  answer-only run, so it does not hold that run's mention.
  A probe item is an item the stopped scope would take, and while the role takes nothing
  else, a role whose only incoming work is mentions has nothing but a held mention to probe with;
  without one, its condition would never clear. So the earliest held mention is the probe,
  provided its run could hit the condition's fault. An adopted item that waits comes first, as #242
  has it worked before any new item. #228 alone says which item comes last, the one whose run opened
  a condition now due a probe, since a fault that lies in that item would
  fail the probe even where the condition's cause is cured; that item still probes where nothing else can, so the condition can always clear. #228 (`probe-claim`), which archives before this change, has a scope take its
  probe item only while the scope's claim on the item is in force, and an answer-only run takes no
  claim, so this change adds *An answer-only probe item is taken without a claim*; its Rationale
  entry in `stuck-conditions`' decisions.md gives the reasoning.
  Evidence: a condition stops its scope, the role or seat it names, from taking new items and says what would cure it, and clears through a probe item after a cooldown, or, where it carries a discriminator, when the discriminator changes, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: An answer-only run gets an issue from another repository only as a link unless that repository is public.**
  A run answering a mention on the Igor's pull request draws on the issue the pull request is for,
  which can be in another repository with other readers, so the reply could repeat that issue's
  words to people who cannot read it. The Igor cannot tell that two repositories have the same
  readers, and an internal repository's readers, the enterprise's members, need not include a
  private repository's outside collaborators, so only a public repository's issue is given in
  full. What an answer-only run
  may see is bounded by where its output is published: limiting what the run is given, rather than
  filtering what it writes, keeps the issue's words out of the reply, and needs no check of the
  reply.
  Evidence: GitHub lets a pull request be linked to, and close, an issue in another repository, with nothing tying the two repositories' visibility, so the issue's repository can be more private than the pull request's, [GitHub docs on linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
- **Rationale: A mention narrows what an Igor may do.**
  A mention picks among the work the Igor may already do, and adds nothing to it. A pickup takes an issue that triage would let
  the Igor work anyway, a chosen option is one the Igor itself offered, and filing an issue needs `issue` in the role's
  `allow`. So a request never changes what the role may do, and an injected request cannot widen the role.
  An assignee counts as a holder because `work-claiming`'s *An item someone else holds is not
  claimed* forbids claiming an item assigned to a person. On GitHub an Igor's claim is its
  `igor:<role>` label, which names no person, while an assignment names one, so the requirement
  names both "holds" and "is assigned". The requirement defines a mention that may get work by
  tests made before triage only, so that which mentions go to triage never depends on what triage
  decides.
  A role whose `allow` lacks `comment` gets no work from a mention: `directed-interaction` keeps no
  mention to such a role waiting, and the role posts nothing for one. Work a mention got from such a role could
  not wait for a seat, since nothing would bring the mention back. Every run that replies links its mention in the
  reply, which a role without `comment` cannot post. Where the role's discovery query returns the item, the role still
  works it as it would any other. A role whose claiming tracker is not GitHub gets no work from a
  mention either. This change has a mention's work claimed first, and a role whose claiming tracker
  is Linear would claim there, through a Linear adapter `main` does not have, so no test could check
  the rules for claiming and filing on Linear. Their text waits in #251 for whoever adds that
  adapter. An answer claims nothing, so it needs no such adapter, and such a role answers a request
  for work as `directed-interaction` answers one on an item somebody else holds: with an answer and
  no work.
  Evidence: `work-claiming`'s *An item someone else holds is not claimed* is in force, [work-claiming spec](../work-claiming/spec.md)
  Evidence: `directed-interaction` keeps no mention to such a role waiting, since in its model's negative configuration, where every writer's mention waits, a role without `comment` keeps a mention it never answers waiting for good, `model/negative/NoHoldOnlyAnswerable.cfg` against `model/Mentions.tla`, [directed-interaction model](../../changes/directed-interaction/model/Mentions.tla)
  Evidence: `src/` on `main` holds `github-adapter.ts` and no Linear adapter, [src](../../../src)
  Evidence: #251 holds this change's rules for a role that claims on Linear, [#251](https://github.com/adamstallard/igor/issues/251)
- **Rationale: An answer to a question the Igor asked may be acted on.**
  A reply chooses an option in a comment that mentions the Igor, not by ticking a checkbox in the
  description. Who ticked a box shows only in GraphQL's edit history, while the mentions source
  lists comments over REST, where each one names the author whose write access the Igor checks.
  A reply that chooses an option but mentions a different Igor gets only that Igor's answer,
  since it did not author the artifact; a person who wants that Igor's role to do the work opens
  an issue for that role, or asks for one to be filed. So a person's choice of an option never makes an Igor act on another Igor's artifact.
  Evidence: GitHub reports who edited a description only through GraphQL's `userContentEdits`, [GitHub's GraphQL reference](https://docs.github.com/en/graphql/reference/issues)
  Evidence: #156 settles that on GitHub every Igor is a GitHub App, and rules out one Igor's review acting on another Igor's work, [#156](https://github.com/adamstallard/igor/pull/156)
- **Rationale: A person with write access can have an Igor file an issue.**
  The issue goes in the mention's repository, whose readers can already read the mention. Filing grants nothing, since a person with write access to the repository it lands in could
  open the issue themselves. No `@` in the issue notifies anybody, which keeps the people a request names from being
  pinged by an issue they did not ask for; the `surface-adapter` entry *A reply or issue a tracker adapter
  posts notifies nobody* says how.
  Evidence: write access includes opening issues, [GitHub's repository roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
  Evidence: `@` followed by U+200B in an issue body the App opened notified nobody, while a bare `@` did, [surface-adapter decisions](../surface-adapter/decisions.md)
- **Rationale: A run doing work on a pull request gets its thread.**
  A request on a pull request often points at something said there, such as "do what Alice suggested
  above". The run doing the work, and the triage call that decides whether there is work, can follow
  it only with the thread in hand. `item-comments` gives the run and the call only the comments of
  the issue the pull request is for. The two threads have a limit each, so
  a long review does not push out the issue's discussion. The prompt then holds at most 16,000
  characters of comments, where any other holds 8,000.
  Evidence: `item-comments`' scenario *Comments on a pull request are not the item's* keeps them out of a run's prompt, [#290](https://github.com/adamstallard/igor/pull/290)
- **Rationale: A condition on the role's work holds no mention before triage.**
  A mention held under a condition on what the role may do as work is one that triage gives work other
  than filing an issue. The run doing that work runs the role's commands and publishes on a pull request, so it could meet the fault that
  opened the condition. The mention is held, and its run can later serve as the condition's probe, the one run that tests whether the fault is cured. Filing starts no run, runs no command and opens no pull request, so it cannot meet or test
  the fault; a mention asking
  for an issue to be filed is not held, and its issue is filed and the mention answered. Whether a mention gets
  work is triage's verdict, so triage judges it before such a condition can hold it.
  A held mention gets no pause reply at a `conversation_share` of 0, where the role answers no mention. Nor does it get one after
  a reply about the share that was posted while the condition was already open, since its author already knows that it waits.
  Evidence: the run of a held mention can test the fault, since `exercisedNothing` counts a run as no test only for one that started no worker or was refused its credential, [src/conditions.ts](../../../src/conditions.ts)
- **Rationale: An edited mention is triaged again before its work.**
  A mention can wait days for a seat or a share, and its author can change what it asks for in that
  time. A run that acted on the old verdict could push the option that the mention's author had chosen
  first and then replaced. Triage has to
  judge the new text, since only its model stage reads what a mention asks for. The execution log
  keeps when the text that triage read was last changed. GitHub gives that time with each read of the mention, so
  a later read with another time shows an edit, and the log needs none of the mention's words. An edit
  that changes nothing about the request costs one more triage call.
  A filing that was cut off and is taken up later is triaged again too if its mention was edited, as *An unfinished filing that
  cannot go on is triaged again* says, unless its issue is already open.
  A run doesn't look for edits once it has started. The mention's author can still end the run
  by telling the Igor to stop, and the Igor's work reaches people as commits on a pull request, which they can review and undo.
  Evidence: the mentions source already reads each waiting mention again in every cycle, with the time its text last changed, `readMention` and `changedAt`, [src/mentions.ts](../../../src/mentions.ts)
- **Rationale: A mention's triage call is answering spend.**
  A mention that may get work costs a model call before anyone knows whether it asks for work,
  so mentions could spend triage calls without limit. Counting the call as answering spend bounds
  it by `conversation_share`, and one person's calls by their part of it, the same bounds that
  hold answers. A pickup's own run spends as any pickup does, so once triaged it may start
  while the share is spent; only the call that chose it waits for the share. At a share of 0 nothing would
  ever pay for the call, and pickups run with answering off, so there the call counts only toward
  the role's budget, as the triage of any discovered candidate does.
  Evidence: `triageBatch` calls the model once for each candidate in its batch, one after another, [src/triage.ts](../../../src/triage.ts)
  Evidence: a requester's part is a fraction of `conversation_share`, and a mention's pickup runs with `conversation_share` at 0, [directed-interaction spec](../../changes/directed-interaction/specs/directed-interaction/spec.md), [mention-work spec](../../changes/mention-work/specs/directed-interaction/spec.md)
- **Rationale: A mention on an artifact whose item cannot be worked gets only an answer.**
  The Igor opens each pull request in the repository of the issue it works, so a pull request in
  another repository than its issue takes a person's act afterwards, such as transferring the issue.
  Working there would need rules that no other case needs: whether the requester may write to the
  issue's repository, which of the two repositories' private text the run may be given, and what a
  filed issue may say. An answer needs none of them, and the person can ask on the issue instead.
  Evidence: `execute` passes the item's own repository to `codeHost.produce`, which opens the pull request there, [src/execute.ts at baaa4649](https://github.com/adamstallard/igor/blob/baaa4649/src/execute.ts#L2028)
  Evidence: a person can transfer an open issue to another repository, [GitHub docs on transferring an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/administering-issues/transferring-an-issue-to-another-repository)
- **Rationale: How a run doing work ends.**
  A failure reply counts as the mention's answer and asks the person to mention the Igor again. Where
  the item is not at fault, there is nothing for that person to fix, and the Igor can do the work
  once its own problem is gone. So the mention waits, and the handoff does not link it, since a
  handoff that links a mention ends its wait. The tests in *What counts as a problem on the Igor's
  side* name no cause, so a cause that another change adds needs no edit here. What
  limits repeated runs depends on the kind of cause. While a cause that holds mentions lasts, such as the lack of
  a seat, no new run starts for the mention. A seat whose file was removed is offered to no later run. A fault with a cure key ends the wait at the
  mention's third failed try, by a row of the requirement's table. A rule
  that has a run started over sets its own limit.
  One run can fit several rows, such as one that a stop ends after it met a fault, so the first row
  that fits decides. A person's stop comes first: it ends the wait whatever else happened, and the mention is
  recorded answered, as *How an answer-only run ends* records it after a stop. The cut-offs
  come before the faults, so a run that was cut off never uses up a try.
  `work-triage` treats items the same way as mentions that ask for work: it does not suppress an item
  handed back for a fact about the Igor, so the next run is free to work it.
  A question is treated differently: under *How an answer-only run ends*, a run answering one that
  fails on an unset seat token, say, replies at once and ends the wait. That is on purpose. A question
  costs its author one comment to ask again, and a reply at once tells them that no answer is coming.
  Evidence: *An item handed back is not re-worked until something answers* excepts an unset seat token, a refused command and a spent budget, [work-triage spec](../work-triage/spec.md)
  Evidence: a two-phase run that cannot finish in its process ends without publishing and is started over by any Igor of the role, with a limit on repeated unfinished ends, [#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: Cut-offs and failed tries.**
  A condition does not limit one mention's runs. It opens at the third occurrence of a fault in a row,
  and a run of the same scope that does not meet the fault sets the count back to zero, so while other
  items' runs succeed, one mention could fail without end, each time leaving a handoff on the item.
  After three failures the person learns what is stuck, and can ask again once it is fixed. Three is
  also the count that opens a condition by default.
  A fault with a cure key, such as an unset token, lasts until somebody changes the Igor's
  configuration, so the person should hear of it. The causes left out pass without that. A stop or a
  stopped process only cuts a run off. A run whose seat runs out does leave a handoff, but
  the next run takes another seat with room, so a role with three nearly spent seats could use up
  three tries in one ordinary shortage; once no seat has room, the shortage holds the mention.
  A failed run that was a condition's probe is a failed try too. Without that, a mention whose every run is the probe of a condition on what the role may do as work
  would wait for as long as the fault lasts, though three tries are meant to be enough for its author to hear of the fault. The reply changes nothing about the condition, which a later probe can still clear.
  Evidence: a condition opens at the third occurrence in a row of its cure key, and a run of its scope that does not meet the key ends the count, `CONDITION_DEFAULTS` and `conditionOf`, [src/conditions.ts](../../../src/conditions.ts)
  Evidence: a run takes only a seat in the pool that has room, `chooseSeat`, [src/budget.ts](../../../src/budget.ts)
  Evidence: a run's row holds its `outcome`, `budget` where its seat ran out, and its `cures`, [src/execute.ts](../../../src/execute.ts)
- **Rationale: A claim taken for a mention holds back a second answer.**
  After a takeover the same item comes back twice: as a claim the new process adopts, and as the
  mention handed on again. The adopted claim's run answers the mention, and the mentions source
  skips the mention while that claim is held, as it does for a claim the process took itself.
  Without the skip, the item would get two pickups; without the adopted run answering, the
  mention would never be answered.
  Evidence: a process taking over adopts each claim the Igor itself set: a claim on an item with the Igor's open pull request it catches up and gives back, and the item of any other claim it triages again, to work it under a fresh claim message or give the claim back, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: A requested item records who asked and what they said.**
  The record lets a later reader of the log see who asked for a run's work, and in what words. The
  words go to the state branch with no check of this change's own, because #220's guard covers them.
  Just before it writes a run's records, the guard reads again the visibility of the repository
  that holds the item the run works. Where the lore store, the repository that holds the state
  branch, is more visible than that one, it leaves the content out. That repository is always
  the mention's own, since a mention on an artifact in another repository than its item gets no work.
  Of the records this change adds, the kept triage verdict holds only the kind of work it names, any chosen option and when the mention's text was last changed. The question record is written with the records of the run that asks. A filing's
  intent record keeps two things: triage's title, which can draw on the mention's thread, and the time the mention's text was last changed. The guard covers the title as it covers
  any content written to the state branch.
  Evidence: *Visibilities are read again before records are written* and *Nothing from a private repository is written to a public state branch* in `visibility-guard`, [#220](https://github.com/adamstallard/igor/pull/220)
- **Rationale: A filing looks for an issue it may already have opened.**
  A process that stops after filing and before the URL record leaves an intent with no URL. The next
  cycle lists the issues the App opened in that repository since the intent and finds the one
  carrying the intent's identifier, so the stop costs no second issue. Search is not used, since
  nobody measured how soon it indexes a new issue, while the listing showed the App's new issue
  within 12 seconds. The filing lists no sooner than 60 seconds, five times that lag, after the
  intent's time plus `createIssue`'s timeout, when no earlier call can still open its issue. Its
  times come from GitHub's clock, so the host's clock plays no part. It lists from 150 seconds before
  the intent in case GitHub's servers' clocks differ, a margin that is judged, not measured, and costs
  only a few more issues listed.
  Only one case can cost a second issue: the state branch, holding the intent, is lost, and the
  process stops before it replies. That second issue, visible on the tracker and closable by hand, is
  accepted rather than keeping a record that survives the state branch's loss. This change
  leaves alone how chat finds an issue it already filed, which is by search; issue
  [#258](https://github.com/adamstallard/igor/issues/258) is to give chat an intent record too.
  Evidence: on 2026-12-13 `issues?creator=igor-generalist[bot]&since=…`, read with the App's token, listed issues 53 and 54 of igor-throwaway-tests, opened by the App a minute before (igor-throwaway-tests is a private repository; its links open only for its collaborators), [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53)
  Evidence: on 2026-12-13 the same listing left out issue 57 of igor-throwaway-tests 5 seconds after the App opened it, and showed it 12 seconds after, [issue 57](https://github.com/adamstallard/igor-throwaway-tests/issues/57) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: on 2026-12-29 the issue listing with `creator=` and `state=all` answered 200 for torvalds/linux, where issues are turned off (`has_issues` is false), so in a repository like that a filing whose `createIssue` call is refused can still list before it replies that it failed, [torvalds/linux through GitHub's API](https://api.github.com/repos/torvalds/linux)
  Evidence: with the listing off, TLC finds `NoSecondIssue` violated, `model/negative/Filing/NoLookUpIntent.cfg` against `model/Filing.tla`, [mention-work model](../../changes/mention-work/model/Filing.tla)
- **Rationale: One filing at a time for a mention.**
  A filing can wait a minute before it lists, long enough for the next cycle to read the mention. That
  cycle finds the URL record, or an intent without one, and would post the link a second time or file
  again. The same can happen just after a filing ends, while a read does not show its reply yet, so
  the check also covers the 60 seconds after it, the margin *A filing looks for an issue it may
  already have opened* uses. The process checks its own memory, since one process serves a role. If it
  stops within those 60 seconds, the next process has no such memory and may repeat the reply once,
  which is accepted, as it costs one repeated comment.
  Evidence: without that check, TLC finds `NoSecondReply` violated, `model/negative/Filing/NoSkipLiveFiling.cfg` against `model/Filing.tla`, [mention-work model](../../changes/mention-work/model/Filing.tla)
  Evidence: one process serves each role, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: Filing an issue for a mention is not a run.**
  Triage's model call already reads the mention to decide that it asks for an issue, so it also gives
  the title, and the issue carries the requester's own words. Nothing is left for a worker to do. What
  remains is one tracker write, with a record before and after it. Were it a run, each rule about runs
  would need an exception for it: slots, seats, shares, claims, run rows, a condition's stop, handoffs.
  A claim on the mention's item would also leave one of two Igors mentioned in the same comment
  unable to file, though the person asked both.
  A filing that a fault ends uses up one of the mention's three tries,
  as a run does, so the person hears of the fault at the third. A refused App credential uses up none, because the filing's listing is refused too and the
  filing ends before it can tell whether an issue was opened. Where GitHub refuses that credential or answers none of the App's
  calls, the mentions source's reads of the mention fail too, so *A waiting mention no run can answer
  is released* ends the wait after 24 hours. Where GitHub refuses only to open the issue and the refusal has no cure key,
  as where issues are turned off in the repository, the filing
  replies to the person at once that it could not. Where the filing has opened the issue and cannot post its reply, the wait ends
  whatever the cause, as it does for a run whose reply cannot be posted. That keeps a
  mention from waiting on a post that may never succeed.
  The person then gets no link, but the next cycle's report names the mention for whoever runs the Igor. Before it opens an issue, a filing lists the App's
  recent issues, if an earlier try may have opened one, and reads the comments for a person telling the Igor to stop. Where only the
  comments can't be read, the mention is released after 24 hours too, since the mentions source reads the same
  comments. The source doesn't make the listing, so where only that fails, the filing
  tries again each cycle until the listing works. Each try costs a request and no model call, and nothing is posted meanwhile.
  Evidence: triage's model stage reads each candidate that reaches it, [work-triage spec](../work-triage/spec.md)
  Evidence: triage skips an item another party holds, [work-triage spec](../work-triage/spec.md)
