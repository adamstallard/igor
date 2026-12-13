# directed-interaction: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An answer-only run gets lore only from its item's repository or a public one.**
  A reply can repeat any lore its run was given, and it reaches every reader of the answered
  item at once and cannot be taken back. An entry from the item's own repository reaches only that
  repository's readers. Unless another repository is public, an entry from it can reach readers
  who cannot read it: a public reply reaches everyone, and a private repository's
  outside collaborators may read neither a second private repository nor an internal one, which
  only the enterprise's members read. The Igor cannot tell whether two repositories have the same
  readers, so it gives lore from another repository only where that repository is public.
  `lore-firing` in force filters lore by
  the roles an entry applies to, not by where its sources came from. #216's *No entry reaches a run
  more visible than its sources* withholds lore from any run whose output is seen more widely
  than the lore's sources, but #216 archives well after this change, so until #216's rule is
  built, this rule alone keeps answering from repeating such lore. The cost is that an answer-only run lacks that lore even where it would
  only have used it, not repeated it; an answer can still say less than it could. Task 3.3e draws
  the same line for issues. Each provenance item's repository is read from its `source`, which the
  miner recorded, as #216 reads it; a link can be missing or point elsewhere, so reading it would
  let a private source through. #100 rejects an item with a `url` and no `source`, so an item
  with no `source` is an authorship item, written by hand in the repository holding the role's
  lore store, and as private as that repository.
  Evidence: an outside collaborator added to a private repository can read it without being a member of the organization, [GitHub docs](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-outside-collaborators/adding-outside-collaborators-to-repositories-in-your-organization); an internal repository is readable by the enterprise's members, [GitHub docs](https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories#about-internal-repositories)
  Evidence: #216 archives after this change, #140, in the archive order, [#204](https://github.com/adamstallard/igor/issues/204)
  Evidence: a directly authored entry records provenance with no `url` and no `source`, and `source` names where a mined item came from and is never rebuilt from its `url`, [#100](https://github.com/adamstallard/igor/pull/100)
- **Rationale: A stop is read as a stop, never as a request.**
  An answer-only run checks for a stop only once, just before it posts its reply (task 3.3a), so
  a stop said while it runs does not halt it at once; the run goes on to its end, posts nothing,
  and counts as answered. That is accepted because such a run only reads and writes one reply, so
  it runs on for little time after a stop, and the reply the stop was said against is still never
  posted. How long such runs last was not measured; this is a judgment.
  Evidence: #242's *An item a worker holds is passed over, and a stop on it reaches that worker* has a running worker answer a stop at its next check for one, not at once, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: An answer runs no commands on code from a fork or a bot.**
  A run that answers holds the seat's token, so running the role's commands, or loading settings
  and instructions from the tree, on code nobody with write access wrote would run that code with
  the token. A fork's code comes from its author, who may have no write access. A bot's commits,
  such as Dependabot's dependency updates, bring in code no person wrote, and the bot's own
  permission read shows no write access. The Igor's own App's commits are excluded: they come from
  the role's own runs, whose commands the role already runs.
  Evidence: #174's *No call loads the worked repository's settings* has every `claude -p` call pass `--setting-sources user` and `--strict-mcp-config`, keeping the worked tree's settings, skills, MCP servers and `CLAUDE.md` out, [#174](https://github.com/adamstallard/igor/pull/174)
  Evidence: GitHub runs a workflow that Dependabot triggers as if its pull request came from a fork, with a read-only token and no Actions secrets, [GitHub docs](https://docs.github.com/en/code-security/dependabot/troubleshooting-dependabot/troubleshooting-dependabot-on-github-actions)
- **Rationale: Authority to instruct is write access on the artifact.**
  A bot account's mention is ignored by the account's type, not by its permission read. The
  collaborator record reports an installed App's bot account as having no write access, yet the
  App writes through its installation, so the record says nothing about what the App can do.
  Ignoring bots also keeps one Igor from directing another through a mention. This stands until
  someone needs Igors to question each other.
  Evidence: on 2026-10-04 the collaborator permission endpoint on this repository returned `permission: none` and `push: false` for `dependabot[bot]` and `github-actions[bot]`, two installed Apps, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4)
  Evidence: #156 settles that on GitHub every Igor is a GitHub App, and rules out one Igor's review acting on another Igor's work, [#156](https://github.com/adamstallard/igor/pull/156)
- **Rationale: A run a mention starts ends with a reply.**
  A mention whose run's reply fails, as on a repository archived since the mention, may never take
  a reply. Without an end record marking it unanswerable, it would wait for good, read by id and handed on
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
- **Rationale: A mention waiting for a seat is told when one returns.**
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
  Evidence: a candidate left untriaged holds its source's watermark back, [work-triage spec](../work-triage/spec.md); a seat at or past its line is not one the role can spend, and the line rises through the window, [#143](https://github.com/adamstallard/igor/pull/143)
- **Rationale: A paused role's held mention gets only the pause reply.**
  A pause has no known end, so the hour a seat is back would promise an answer the pause may
  still hold up, and a reply saying the answer waits for the share would name the wrong cause; the pause reply says why the answer waits and gives no time. One
  reply, not both, keeps the mention from getting two fixed replies that disagree.
  Evidence: a condition clears when its probe finds the fault cured or its discriminator changes, at no time known in advance, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: A failed answer-only run says so.**
  A failed run's reply counts as the mention's answer, so the mention stops being acted on once
  it is posted. A run that fails for any reason but a spent seat budget, such as an unset seat
  token, posts that reply, inviting the person to mention the Igor again once the fault is fixed;
  a new mention brings the retry. Retrying the first mention each cycle would fail silently while
  the fault lasts, and the person would never learn of it; retrying it once the fault is gone
  would need the mentions source to tell when that is. It can in two cases: a spent seat budget
  ends at the seat's reset, and a condition's probe finds when the condition's fault is cured. So
  a run that failed on a spent seat, or a probe run that met its condition's fault again, posts
  nothing, and its mention is answered later.
  Evidence: a used-up seat's window resets so it can be spent again, [seat-budget spec](../seat-budget/spec.md)
  Evidence: a condition clears when its probe item no longer meets its fault, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: A mention waits until it is answered.**
  `docs/architecture.md` rejects a floor held behind unfinished work, because a floor held behind
  something that never clears re-reads everything newer every run. The mentions source holds
  none. It keeps the mentions waiting for an answer as a set on the state branch and reads each by
  id every cycle, so its watermark moves as discovery's does. A cycle can move the watermark past a
  mention whose run is still going; if that run crashes, fails on a spent seat or is ended by a
  condition, the mention still waits, and the first cycle after the run ends, as its end record or
  its process's serving record under #242's `role-process` shows, reads it by id and treats it as any waiting mention, handing it on or
  holding it back. A run that fails before posting for any other reason posts a failure reply,
  which answers the mention. A run a stop ended posts nothing, and its end record ends the wait. A
  probe that meets its condition's fault again posts nothing, and its mention stays held until
  the condition clears. A mention held back waits until its cause ends,
  as a seat resets, a pause lifts or the conversation share frees. One that can no longer be
  answered is released: by its run's end record; or, where no run is answering it, by the source,
  once any one kind of read, of the mention, of its author's write access or of its repository's
  visibility, has failed for 24 hours, or once a read shows its author without write access. The 24 hours are a judgment, one day of failed reads, not a measured figure. A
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
  Evidence: with the watermark moved to each cycle's read and held below nothing (the model has no public-store hold), TLC finds every mention by someone with write access answered or released, except one deleted before any read handed it on or one the 30-day listing misses. The model leaves out visibility, so it does not show the two releases with no answer that a public store adds, a private repository's mention and one whose visibility stays unreadable for 24 hours. It checks this through crashes and runs failing on a spent seat in `model/Mentions.cfg`, and through crashes and a state branch lost once in `model/MentionsLost.cfg`, both against `model/Mentions.tla`, [directed-interaction model](../../changes/directed-interaction/model/Mentions.tla)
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
- **Rationale: A mentions source with no watermark finds what still waits.**
  A mentions source with no watermark reads back only `work-discovery`'s look-back window, so a
  mention that waited longer than that, for a seat, a pause or the conversation share, would never
  be answered. Listing the open items in the repositories the source reads finds a mention still
  waiting on an open item: an answered one is linked by a reply that answers it, while a mention
  linked only by a reply saying it waits still counts as waiting, so the listing hands it on. It
  looks back 30 days, not over every open item, because `work-discovery` forbids reading a
  repository's entire open history on a first run. A first start cannot be told from a lost state
  branch, since neither has state to read, so the listing runs on both. The listing also drops a
  mention followed by a person's stop on its item, though a source with a watermark would keep such
  a mention waiting and answer it once the stop lifts. A stop after a mention may have ended a run of it,
  and the listing cannot check, since that run's start record went with the state branch. Rerunning
  that work would act against a person's explicit stop, while dropping the mention costs only a
  second mention, so the drop is the cheaper mistake.
  Evidence: a source with no watermark must not triage a repository's entire open history, [work-discovery spec](../work-discovery/spec.md)
- **Rationale: A process checks its own live runs before starting one for a mention.**
  A lost state branch takes a running answer's start record, so the execution log alone would let
  a later cycle start a second run beside the first, and both would reply. The process's memory
  survives that loss, so checking its own runs there, those going and those ended since the
  current cycle read the mention, leaves no case where a mention gets two answers. Checking only the runs going
  is not enough: TLC found a run that replied and ended after the cycle's read, before the cycle
  started a run, so the cycle, holding a read made before the reply, started a second. A process that replaces a crashed one starts with no run going, since the
  crash ended them all. No other process can start a second run: under #242, which archives before this change, one
  process serves a role, and a displaced process stops its workers before any of them makes a further
  claim, publication or post, and itself makes none once its last landed write to its serving
  record is 20 minutes old, a check it makes before every claim, publication or post. That check
  covers a filing run, which has no worker, since opening an issue is a post.
  A reply a worker posted before the displaced process stopped it answers the mention, so the mentions source skips it. The TLA+ model, which has one serving process, checks the in-memory check:
  with it off, TLC finds two replies to one mention (`model/negative/NoInMemoryCheck.cfg`).
  Evidence: every run's transcript and outcome, the execution log's records among them, are written to the state branch, [task-execution spec](../task-execution/spec.md)
  Evidence: #242's *A serving process that cannot rewrite its record stops its workers* has a displaced process stop its workers, and make no claim, publication or post once its last landed write to its serving record is 20 minutes old, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: A mention of unknown visibility holds a public store's watermark.**
  A visibility read can fail for a moment, as any GitHub read can, and dropping the mention would
  then lose a request from a public repository for good on one bad read. Keeping it in the waiting set would write it to the
  public state branch before anyone knows its repository is public. Holding the mentions source's
  watermark below it, as `visibility-guard` holds a candidate whose repository it cannot read,
  writes nothing and brings the mention back each cycle. A mention already waiting stays waiting: its id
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
  A refused command, a file path or a seat's token command can show a private setup, and a cure
  key can name a person: a seat's id is whatever name the organization's configuration gives the
  seat, which can be its owner's, as in `seat:adam:credential`.
  The people who read a pause reply or a failure reply are mostly not the role's operators: anyone
  in a public repository, every member of the organization in an internal one, and outside
  collaborators in a private one. So in every repository the reply names what is stuck only by its
  kind, such as a seat's token, and whose configuration the cure changes. That tells the person
  who asked why the answer waits or failed, and who can fix it. The cure key and the details, such
  as the refused command itself, are in the cycle report and the execution log on the state
  branch, which the role's operators read.
  Evidence: a public repository is visible to everyone on the internet, [GitHub docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
  Evidence: an outside collaborator added to a private repository can read it without being a member of the organization, [GitHub docs](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-outside-collaborators/adding-outside-collaborators-to-repositories-in-your-organization)
  Evidence: the organization's configuration declares seat identifiers, and a seat's credential key is `seat:<id>:credential`, [seat-budget spec](../seat-budget/spec.md), [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: A conversation share of 0 turns answering off.**
  A `conversation_share` of 0 turns answering off because a role that
  comments as part of its work needs an off switch: leaving `comment` out of `allow` would stop
  its work's own comments too. With answering off, no mention waits for an answer. Igor logs once at load that answering is
  off, so a person who sees mentions go unanswered can find why.
  Evidence: a role's default actions are draft pull requests and comments, [task-execution spec](../task-execution/spec.md)
- **Rationale: A mention waiting while its role is paused is told so.**
  An answering run is a new run, so a rule that stops the role's new runs stops it too, and the
  mention waits. A condition, for one, stops a role because its fault would repeat on every
  item, and an answering run would repeat it. The requirement names any such rule rather than
  conditions alone, so another change's rule that stops new runs can rely on it rather than add
  its own hold. The one reply tells the person why nothing is
  coming and, where the condition names a cure, what would fix it; a second reply each cycle
  would only add noise. A condition without a discriminator, such as which credential failed,
  clears only through a probe item after its cooldown; one with a discriminator also clears
  when its value changes, but the argument below is about a condition without one. The source holds back every mention the role would handle, but for the exceptions *A mention
  waiting while its role is paused is told so* names, such as a stop, and the one the next entry
  gives. A probe item is an item the stopped scope would take, and while the role takes nothing
  else, a role whose only incoming work is mentions has nothing but a held mention to probe with;
  without one, its condition would never clear. So the earliest held mention is the probe,
  provided its run could hit the condition's fault, as a refused command's run, the next entry
  shows, may not. #228 (`probe-claim`), which archives before this change, has a scope take its
  probe item only while the scope's claim on the item is in force, and an answer-only run takes no
  claim, so this change adds *An answer-only probe item is taken without a claim*; its Rationale
  entry in `stuck-conditions`' decisions.md gives the reasoning.
  Evidence: a condition stops its scope, the role or seat it names, from taking new items and says what would cure it, and clears through a probe item after a cooldown, or, where it carries a discriminator, when the discriminator changes, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: No answer-only mention is held for a refused-command condition.**
  A refused-command condition stops the role, yet *No answer-only mention is held for a refused-command
  condition* excepts from the hold a mention whose run would only answer it and claim no
  item, and `stuck-conditions`' *A refused-command condition stops no run that claims nothing*
  lets that run start.
  Such a run may answer, as for "why does this fail?", without running the command, so it cannot
  be relied on to test the fault: as a probe it could clear the condition uncured. Held, it would
  wait until a discovered item probes and clears the condition, since allowing the command does
  not clear the condition, only a probe whose run does not meet the fault again; for a role asked
  mostly questions, such an item may never come. So the mention is answered, and its run's row in
  the execution log is no evidence about the command, as `stuck-conditions`' *A run that claims
  nothing is no evidence about a refused command* says.
  Evidence: `exercisedNothing` treats a run as testing nothing only where it started no worker or its credential was refused, so a worker run with no commands counts as a probe's test of a refused-command condition and would clear it, [src/conditions.ts](../../../src/conditions.ts)
- **Rationale: An answer-only run gets an issue from another repository only as a link unless that repository is public.**
  A run answering a mention on the Igor's pull request draws on the issue the pull request is for,
  which can be in another repository with other readers, so the reply could repeat that issue's
  words to people who cannot read it. The Igor cannot tell that two repositories have the same
  readers, and an internal repository's readers, the enterprise's members, need not include a
  private repository's outside collaborators, so only a public repository's issue is given in
  full. What an answer-only run
  may see is bounded by where its output is published: limiting what the run is given, rather than
  filtering what it writes, keeps the issue's words out of the reply. So this rule does not depend on #216's line check, an output filter that stops a reply repeating a private issue's lines; #216's
  change archives after this one, so its filter is not there for this rule to rely on.
  Evidence: GitHub lets a pull request be linked to, and close, an issue in another repository, with nothing tying the two repositories' visibility, so the issue's repository can be more private than the pull request's, [GitHub docs on linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
- **Rationale: A mention narrows what an Igor may do.**
  A mention gets work only where the Igor would take the work unasked, so a request changes which
  item is taken first, never what the role may do, and an injected request cannot widen the role.
  An assignee counts as a holder because `work-claiming`'s *An item someone else holds is not
  claimed* forbids claiming an item assigned to a person. On GitHub an Igor's claim is its
  `igor:<role>` label, which names no person, while an assignment names one, so the requirement
  names both "holds" and "is assigned". The requirement defines a mention that may get work by
  tests made before triage only, so that which mentions go to triage never depends on what triage
  decides.
  A role whose `allow` lacks `comment` gets no work from a mention: `directed-interaction` keeps no
  mention to such a role waiting, and the role posts nothing for one. Work a mention got from such a role could
  not wait for a seat, since nothing would bring the mention back, and could not be linked to the
  mention, though every run a mention starts ends by linking it. Discovery still works the item
  where its query returns it. A role whose claiming tracker is not GitHub gets no work from a
  mention either. This change has a mention's work claimed first, and a role whose claiming tracker
  is Linear would claim there, through a Linear adapter `main` does not have, so no test could check
  the rules for claiming and filing on Linear. Their text waits in #251 for whoever adds that
  adapter. An answer claims nothing, so it needs no such adapter, and such a role answers a request
  for work as `directed-interaction` answers one on an item somebody else holds: with an answer and
  no work.
  Evidence: the in-force requirement, [work-claiming spec](../work-claiming/spec.md)
  Evidence: `directed-interaction` keeps no mention to such a role waiting, since in its model's negative configuration, where every writer's mention waits, a role without `comment` keeps a mention it never answers waiting for good, `model/negative/NoHoldOnlyAnswerable.cfg` against `model/Mentions.tla`, [directed-interaction model](../../changes/directed-interaction/model/Mentions.tla)
  Evidence: `src/` on `main` holds `github-adapter.ts` and no Linear adapter, [src](../../../src)
  Evidence: #251 holds this change's rules for a role that claims on Linear, [#251](https://github.com/adamstallard/igor/issues/251)
- **Rationale: A waiting filing verdict's title is kept only in memory.**
  Triage's title for a filed issue is drawn from the mention's words, which a waiting verdict's record
  on the state branch never holds, since those words may be private while the branch is public, so
  a filing verdict that waits keeps its title in memory. Keeping only the verdict's kind
  would leave the filing run with no title, and asking triage again on every cycle would spend a
  model call each time; triaging again only after a restart spends one call, and only then.
  Evidence: `visibility-guard` keeps a private repository's text off a public state branch, writing a run's records without their content where it cannot rule that out, [#220](https://github.com/adamstallard/igor/pull/220)
- **Rationale: An issue filed for a mention from a more private repository says only that a mention asked for it.**
  A repository more private than the one the issue lands in keeps out readers that one lets in.
  Copying the mention's words would show them to those readers, and a link or the repository's
  name would still tell them that the private repository exists and that someone there asked for
  this, so the issue says only that a mention asked for it. The reply on the mention links the
  issue, so the person who asked can find it. The issue carries the filing intent's random
  identifier, which names nothing, so a filing run that lost track of its call can still find the
  issue it opened.
  Evidence: a private repository's issues are visible only to people given access to it, and an internal one's to the enterprise's members, [GitHub's repository visibility docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
- **Rationale: An answer to a question the Igor asked may be acted on.**
  A reply chooses an option in a comment that mentions the Igor, not by ticking a checkbox in the
  description. Who ticked a box shows only in GraphQL's edit history, while the mentions source
  lists comments over REST, where each one names the author whose write access the Igor checks.
  A reply that chooses an option but mentions a different Igor gets only that Igor's answer,
  since it did not author the artifact; a person who wants that Igor's role to do the work opens
  an issue for that role, or asks for one to be filed. So no Igor acts on another Igor's artifact
  because a person chose one of its options.
  Evidence: GitHub reports who edited a description only through GraphQL's `userContentEdits`, [GitHub's GraphQL reference](https://docs.github.com/en/graphql/reference/interfaces#comment)
  Evidence: #156 settles that on GitHub every Igor is a GitHub App, and rules out one Igor's review acting on another Igor's work, [#156](https://github.com/adamstallard/igor/pull/156)
- **Rationale: A person with write access can have an Igor file an issue.**
  The issue goes in the repository of the item the work is for, where that work is tracked: for a mention on the Igor's pull request, the repository of the issue the pull request is for. Filing grants nothing, since a person with write access to the repository it lands in could
  open the issue themselves. Where the mention's repository is more private than the one the issue lands in, the issue says
  only that a mention asked for it, as the rationale entry *An issue filed for a mention from a
  more private repository says only that a mention asked for it* explains. No `@` in the issue notifies anybody, which keeps the people a request names from being
  pinged by an issue they did not ask for; the `surface-adapter` entry *A reply or issue a tracker adapter
  posts notifies nobody* says how.
  Evidence: a private repository's issues are visible only to people given access to it, [GitHub's repository visibility docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility); write access includes opening issues, [GitHub's repository roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
  Evidence: `@` followed by U+200B in an issue body the App opened notified nobody, while a bare `@` did, [surface-adapter decisions](../surface-adapter/decisions.md)
- **Rationale: A run doing work gets the issue it works in full.**
  A run acting on an option chosen on the Igor's pull request does the work of the issue that
  pull request is for, and a mention's pickup does its issue's work, each as any pickup of that
  issue does, publishing where any such run publishes. A pickup of an issue in a private
  repository, whose pull request is in a public one, also works on that pull request and posts
  there, so a run doing work exposes nothing a pickup does not. No rule guards what such a run
  posts; that exposure is the one every pickup already has, and `directed-interaction`'s link rule
  covers answer-only runs alone.
  Evidence: GitHub lets a pull request be linked to, and close, an issue in another repository, with nothing tying the two repositories' visibility, [GitHub docs on linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
- **Rationale: Under a refused-command condition a mention is held only once triage gives it work.**
  A mention held under a condition about a refused command is one that triage gives work other
  than filing an issue. The run doing that work runs the role's commands, so it can be the
  condition's probe. A filing run starts no worker and so runs no command, so it cannot test the
  fault; a mention asking
  for one is not held, and its issue is filed and the mention answered. Whether a mention gets
  work is triage's verdict, so triage judges it before anything holds it.
  Evidence: `exercisedNothing` treats a run as testing nothing only where it started no worker or its credential was refused, [src/conditions.ts](../../../src/conditions.ts)
- **Rationale: A mention's triage call is answering spend.**
  A mention that may get work costs a model call before anyone knows whether it asks for work,
  so mentions could spend triage calls without limit. Counting the call as answering spend bounds
  it by `conversation_share`, and one person's calls by their part of it, the same bounds that
  hold answers. A pickup's own run spends as any pickup does, so once triaged it may start
  while the share is spent; only the call that chose it waits for the share. At a share of 0 nothing would
  ever pay for the call, and pickups run with answering off, so there the call counts only toward
  the role's budget, as the triage of any discovered candidate does.
  Evidence: a requester's part is a fraction of `conversation_share`, and a mention's pickup runs with `conversation_share` at 0, [directed-interaction spec](../../changes/directed-interaction/specs/directed-interaction/spec.md), [mention-work spec](../../changes/mention-work/specs/directed-interaction/spec.md)
- **Rationale: A mention on an artifact whose item cannot be worked gets only an answer.**
  Where the role's lore store is public and the item the artifact is for is in a repository that
  is not, `visibility-guard` skips that item before triage every cycle. The mention is on a public
  pull request, since `directed-interaction` hands on no mention from a private repository while
  the store is public, and the mention would then wait for good, since nothing answers or releases it, so it gets only
  an answer. A visibility read that fails is retried each cycle, so that mention waits instead,
  and is released after 24 hours of failed reads, as any mention whose visibility cannot be read.
  Evidence: a candidate whose repository and the store are a mismatch is skipped before triage, [visibility-guard spec](https://github.com/adamstallard/igor/pull/220)
- **Rationale: A run that ends to be started over leaves its mention waiting.**
  A run doing work for a mention can end without publishing in two ways. Its `igor serve` process
  may be unable to take a step, such as #150's consistency read when no seat frees up there within
  #150's wait for one; or a
  `stuck-conditions` stop may end it. Either way, a later run starts that work over and answers
  the mention. A failure
  reply would count as the answer and ask the person to mention the Igor again, though nothing is
  broken and the answer is still coming. So the run posts nothing, and its end record does not count as the mention's
  answer.
  Evidence: a two-phase run that cannot finish in its process ends without publishing, posts only a handoff its cause requires, releases its claim, and is started over by any Igor of the role, [#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A claim taken for a mention holds back a second answer.**
  After a takeover the same item comes back twice: as a claim the new process adopts, and as the
  mention handed on again. The adopted claim's run answers the mention, and the mentions source
  skips the mention while that claim is held, as it does for a claim the process took itself.
  Without the skip, the item would get two pickups; without the adopted run answering, the
  mention would never be answered.
  Evidence: a process taking over adopts each claim the Igor itself set, catching up and giving back one on an item with the Igor's open pull request and triaging any other again, to work it under a fresh claim message or give it back, [#242](https://github.com/adamstallard/igor/pull/242)
- **Rationale: A requested item records who asked and what they said.**
  A requester's words go to the state branch with no check of this change's own. #220's guard
  re-reads the visibility of a run's own repository before writing that run's records. Under a
  public store, `directed-interaction` hands on no mention from a repository that is not public,
  so words from such a repository reach a run only where the store is made public after the cycle that handed
  the mention on. Of the records this change adds, the kept triage verdict holds only the kind of
  work it names and any chosen option. The question record, written by a run that asks the
  person a question, and a filing run's intent record, which keeps triage's title drawn from the
  mention, are written alongside that run's other records, so the guard's re-read of the run's
  repository covers them. One case remains, arising only where the store, the
  repository holding the state branch, is made public after the cycle that handed the mention on:
  a mention on a private pull request for a public issue. The mention is on the private pull
  request, but its run works the public issue, so the guard re-reads only the issue's public
  repository and would write the private words. Closing that needs
  the guard to re-read the mention's repository too, which is `visibility-guard`'s to add. This change adds no guard of its own: the case needs a
  store made public after a mention was handed on, and a second guard here would duplicate that
  change's. One guard then
  keeps private words off a public state branch, rather than this change also writing a link in
  place of the words.
  Evidence: #220's guard keys on the run's repository, [visibility-guard spec](https://github.com/adamstallard/igor/pull/220)
  Evidence: `directed-interaction` hands on no mention from a repository that is not public while the store is public, [directed-interaction spec](../../changes/directed-interaction/specs/directed-interaction/spec.md)
- **Rationale: A filing run records its intent before it files.**
  The run records that it is about to file before it calls `createIssue`, and the issue's URL
  before it replies. A run that stops after filing and before the URL record leaves an intent with
  no URL; the next filing run lists the issues the App opened in that repository since the intent
  and finds the one carrying the intent's identifier, so the stop costs no second issue. Search is not used,
  since nobody measured how soon it indexes a new issue, while the listing showed the App's new
  issue within 12 seconds. The run lists at least 60 seconds, five times that lag, after the
  intent plus `createIssue`'s timeout, so a slow call cannot open the issue after the wait began.
  It takes the intent's time from GitHub's clock, so the host's clock plays no part, and lists
  from 150 seconds before it, a margin judged, not measured, against GitHub's servers' clocks
  differing, that costs only a few more issues listed. So neither the lag nor any clock, the host's or GitHub's, makes the run miss an issue an earlier
  call opened. Each Igor answers only the mention of itself in a comment, so no Igor files for another's
  mention. For one
  Igor, with the intent and the listing, only one case can cost a second issue: the state branch, holding the
  intent, is lost, and the filing run's process stops before the run replies. While the run lives,
  its process starts no second run for the mention (`directed-interaction`'s *A process checks its
  own live runs before starting one for a mention*). That second issue, visible on the tracker and
  closable by hand, is accepted rather than keeping a record that survives the state branch's
  loss. The chat path still finds an earlier issue
  by search; issue [#258](https://github.com/adamstallard/igor/issues/258) is to move it to a
  record of the same kind.
  Evidence: on 2026-12-13 `issues?creator=igor-generalist[bot]&since=…`, read with the App's token, listed issues 53 and 54 of igor-throwaway-tests, opened by the App a minute before (igor-throwaway-tests is a private repository; its links open only for its collaborators), [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53)
  Evidence: on 2026-12-13 the same listing left out issue 57 of igor-throwaway-tests 5 seconds after the App opened it, and showed it 12 seconds after, [issue 57](https://github.com/adamstallard/igor-throwaway-tests/issues/57)
  Evidence: with the listing off, TLC finds `NoSecondIssue` violated, `model/negative/Filing/NoLookUpIntent.cfg` against `model/Filing.tla`, [mention-work model](../../changes/mention-work/model/Filing.tla)
- **Rationale: A filed issue with no reply gets one.**
  The serving process posts the fixed reply only where no run the mention started is under way,
  so the filing run's own reply and the fixed reply never both answer the mention.
  Evidence: without that check, TLC finds `NoSecondReply` violated, `model/negative/Filing/NoSkipLiveRun.cfg` against `model/Filing.tla`, [mention-work model](../../changes/mention-work/model/Filing.tla)
- **Rationale: A filing run is a run that claims nothing.**
  Triage's model call already reads the mention to decide that it asks for an issue, so it also
  gives the title. A worker would add nothing the issue needs, since the issue carries the
  requester's own words, or, from a more private repository, only that a mention asked for it, and it would spend a seat and the share,
  run commands, and read the item's context, including a private issue the filed issue could
  leak. With no worker the run spends nothing after triage, whose model call a seat pays for, waits for no seat, worker
  slot or share once triaged, and cannot test a refused command's fault.
  Within one role, the only use a claim on the mention's item would have is to keep a second run
  for the same mention from starting while the first is under way. The start record an answer-only run already
  writes does that: one process serves a role, so no second process starts a run before reading
  that record. A claim would also
  be blocked in a scope a refused-command condition stops, though filing is not held there, and
  would need a claim comment on the mention's item, and a release of that claim when the run
  ends, though nobody works that item. Across Igors, a claim would also make the item held for a
  second Igor mentioned in the same comment, so that only one of them filed. Without it, such a
  comment gets one issue from each Igor, which is no duplicate, since the person asked each Igor
  for one.
  Evidence: triage's model stage reads each candidate that reaches it, [work-triage spec](../work-triage/spec.md)
  Evidence: one process serves each role, [#242](https://github.com/adamstallard/igor/pull/242)
  Evidence: a condition's scope takes no new items until it clears, [stuck-conditions spec](../stuck-conditions/spec.md); triage skips an item another party holds, [work-triage spec](../work-triage/spec.md)
