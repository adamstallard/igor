## 1. Being addressed

- [x] 1.0 A TLA+ model of the mentions source, its watermark and the runs that answer its
      mentions, in `model/Mentions.tla`, with its configurations and negative configurations,
      run in CI by `.github/workflows/tla-directed-interaction.yml`. Keep it passing as the
      rules below change
- [x] 1.0a Before building 1.1, edit the body of a review that mentions no one, adding a mention,
      and read `issues?since=` from just before the edit; record whether the pull request is listed
      and its `updated_at`. Done on 2026-12-20: the edit moved the pull request's `updated_at` to
      its own time and `issues?since=` listed it (design.md, *A review edit*)

- [x] 1.1 A mentions source, a source of its own (1.3 puts it ahead of the discovery sources in triage). It lists what changed on each repository it reads (1.2e) since 150 seconds before its
      watermark (on GitHub, three reads with `since`: `issues/comments`; `issues` with `state=all`,
      which also lists a closed or merged item and its body, since the Igor still answers a
      mention on one; and `pulls/comments`; and, for each pull request `issues` returns, a read
      of its review bodies), and skips by id each
      comment, review or body it already handed on whose mention is answered (1.2c), even if it was
      edited since: an edit is not a new request. The source keeps as waiting every mention
      it handed on or held back that the role would handle, until a path *A mention waits until it is answered* names takes it out of the set. That
      covers a mention held back (1.2g), one being answered by a run that may still
      fail or crash (3.3), one whose author's write access could not be read (2.4), one on a lore-store pull request
      where the read of the pull request's files failed, one whose item's comments could not be read (3.3h), and, with the role's lore store
      private, one whose repository's visibility read failed that cycle.
      Once nothing is answering a waiting mention, the next cycle's read of it by id (1.1b) hands
      it on again. Its watermark is its own, not governed by `work-discovery`'s or
      `visibility-guard`'s watermark rules: it moves to the time each cycle's listing reads began, held below no waiting
      mention, save that it stays put in a cycle where any read listing a repository's changes,
      or the read of the lore store's own visibility, fails. While the store is public or internal, the watermark also stays, for up to 24 hours, below a
      new mention whose repository's visibility cannot be read (1.1b). Keep the set of waiting mentions on the state branch, so a restart keeps
      it, writing it with the watermark in one commit at the cycle's end, the whole set as the cycle
      holds it in memory: written apart, a crash or loss between the two writes can leave the branch
      holding a watermark past mentions its set lacks (`model/negative/NoOneWrite.cfg`); after a lost state branch, 1.1a's listing rebuilds what of it that listing can find,
      losing a mention on an item closed meanwhile or older than 30 days. A mention stops waiting
      once a row marks it unanswerable (3.3c, 1.1b), and a mention the role will never answer
      never waits: one from someone without write access, any mention where the role's `allow`
      lacks `comment`, and one on an open lore pull request about a seat file, on which
      `seat-budget` lets no Igor comment. The 150-second margin the source reads below its
      watermark is there because GitHub lists some changes late,
      for the reasons and measurements in the Rationale entry *An Igor learns it was addressed by
      being mentioned* of `openspec/specs/directed-interaction/decisions.md`. Discovery's own
      watermark misses changes GitHub lists late in the same way, with no such margin, which [#252](https://github.com/adamstallard/igor/issues/252)
      fixes separately; this task does not. The source matches
      `@<account>`, the account's `[bot]` suffix dropped, ignoring case, with no letter, digit or
      `_` just before the `@` (save where underscores open italics or bold, *A mention in italics or bold counts*) and no letter, digit or hyphen just after the account name, which would continue a longer account name, and not in a
      URL, a quoted line (one starting `>`), or inline or fenced code. On 2026-12-13 GitHub treated `@<account>` as a mention where `.` or `-` came just
      before the `@`, and not where a letter, digit or `_` did (issues 55 and 57 of igor-throwaway-tests). Never use GitHub search to find mentions: a search for mentions of an App's bot account finds none
- [x] 1.1b Each cycle, read by id each waiting mention, and choose its path under *Each cycle takes a mention down one path* from what that read returns, whether or not its repository is still one the source reads (1.2e), and where that path hands the mention on, hand it on only once even if a listing also returns it; read a mention in an item's body, which has no id of its own, at its item's
      address. Keep each waiting mention's repository id from the read that found it; follow a
      redirect, and keep what it reads only where the item reached is in a repository with that
      id, as after a rename. Count a read that reaches another repository as failed: a
      transferred issue answers its old address with `301` to its new repository, and its
      comments' old ids, read directly, fail with `404` (design.md). Where
      any one of these kinds of read has failed for 24 hours: of the mention, of its author's write
      access, of its item's comments (3.3h), of the files of its lore-store pull request,
      or, with that store private, of its repository's visibility; counted for each kind on its own
      from that kind's first failed read, with no read of that kind succeeding since (keep the time of each kind's
      first failed read beside the mention in the waiting set), write to the execution log a
      record marking the mention unanswerable, of a kind that readers counting runs skip, since no
      run is behind it, and name the mention in the cycle
      report. The 24 hours are a judgment, one day of failed reads, not a measured figure. Do not
      tell why a read fails: a deleted mention or item, a transfer and the role's App leaving the
      repository are each released the same way, after the same 24 hours. Also release the same way, marking it unanswerable in
      the execution log and cycle report but with no 24-hour wait, a waiting mention no run is
      answering whose author, on a read after it began waiting, has no write access, or whose text, read by id, no longer mentions the Igor (1.1's matching), whether
      an edit removed it from a comment, a review or an item's body; or whose text has become a
      stop or a go-ahead; or whose pull request has become an open seat-file pull request in the
      lore store. Where a mention's repository ranks below the role's lore store, #220's *mismatch*
      (a private or internal repository under a public store, a private one under an internal
      store), do not hand the mention on or keep it waiting, and write no execution-log record of it:
      the execution log lives on the state branch, whose readers may not be allowed to read that
      repository. Use the code #220 builds to compare the repository's
      visibility with the store's. A mention that already waits is dropped too, as when the store was made public meanwhile. A dropped mention opens no condition and gets no triage
      decision either (*A dropped mention opens no condition*). Name the mention in the cycle report instead, which is written
      to the host's output, not the state branch. Its earlier records stay in the branch's
      history; dropping it stops any further one. With the store public or internal, a new mention whose
      repository's visibility cannot be read is neither dropped nor kept waiting: hold the mentions
      source's watermark back below it, as `visibility-guard` holds a candidate's, write nothing
      about it to the state branch, and read it again each cycle. Keep the time of its first failed
      visibility read in the process's memory, since writing that time to the execution log would record the mention there, and after
      24 hours of failed reads move the watermark past it with no execution-log record, naming it
      in the cycle report; a restart starts the 24 hours again. A mention already waiting whose
      repository's visibility read fails while the store is public or internal stays in the waiting set, read
      by id each cycle: its id is already in the branch's history, so rewriting it reveals only
      that it still waits, and dropping it would lose it. Unlike the general 24-hour release earlier in this task,
      which writes an execution-log record and times its 24 hours from the waiting set, time its 24 hours in memory as for a new
      mention, then drop it from the waiting set with no execution-log record, naming it in the
      cycle report. Where the
      read of the store's own visibility fails at a cycle, hand on no mention, leave the watermark
      where it was and write nothing to the state branch that cycle; it releases nothing that
      cycle, and the in-memory 24-hour clocks keep running through it
- [ ] 1.1c Give the mentions source #220's code for a repository's visibility and for a *mismatch*
      (1.1b), as the `visibility` and `mismatch` its interface takes. Waits for #220
- [x] 1.1a When the mentions source has no watermark, on a role's first start or after the state
      branch is lost, alongside `work-discovery`'s look-back read, list the open issues and pull
      requests updated in the last 30 days in each repository it reads (1.2e), read each one's
      body, comments, review bodies and pull request line comments (`pulls/comments`, as 1.1
      reads) for mentions of the Igor (1.1's matching) posted in those 30
      days, and choose a path under 1.1's rules for each mention that meets four conditions: it is not a
      stop or go-ahead (1.2d); no read shows that its author lacks write access; after it, nobody
      stopped the Igor on its item, and nobody but the Igor took the Igor's label off, since the
      source cannot tell whether that ended a run of it; and no reply that counts as its answer
      under 1.2c links it; a reply that says only when seats return, that the role is paused,
      or that the mention waits for the share, does not count. Treat each such mention as one that a cycle with a watermark finds. A
      waiting mention on an item closed meanwhile is not found, since the listing reads open
      items only; that loss is accepted rather than also reading closed items' history, and
      the person can mention the Igor again. Never GitHub
      search, as in 1.1.
- [x] 1.2 Carry provenance on a candidate: requested by whom, and their words, cut to their first 8,000 characters
      with a link to the whole comment. Keep the words in memory, to give to the run's worker; triage's
      record names the requester and links the mention, and carries none of the words, so a
      private repository's words do not reach the state branch through it. The requester of a
      mention in an item's body is the item's author, whatever repository the item is in
- [x] 1.2a Fetch the mentioning comment for each mention. `dropStopped`, which drops candidates that a comment stops, fetches only comments
      within the stop window, and stops once it has kept enough candidates, so the comments a
      cycle already holds may not include the mentioning comment; reuse them only where they do
- [x] 1.2b Check the mention's author's write access in the mentions source, before it hands
      the item on, so a stranger's mention never brings an item to triage
- [x] 1.2c The reply that answers a mention is one from the role's bot account linking it. Three
      replies the mentions source posts while a mention waits do not count as that reply: one giving only the hour a seat returns, one saying only that the role is paused, and
      one saying only that the answer waits for `conversation_share` or `requester_share`, all from 1.2h. At each cycle the mentions source leaves out two kinds of mention: one already answered, as *An answered mention is not answered again* has it, and one that a run of the `igor serve` process serving the role is answering now (3.3's in-memory check). Being answered ends the mention's wait for good; while a run is answering it, the source does not hand it on again. In the rest of this task, a stop is a `work-claiming` stop aimed at the Igor: a comment, or the removal of its `igor:<role>` label by anyone but the Igor while a run of the Igor is at work on the item (1.2k). Where a run is answering the mention when the stop is made, the run finds the stop in its one read just before posting and posts nothing, and the mention's wait ends for good, whoever made the stop, since a stop tells the Igor to leave the item's work, answering included. Where no run is answering it, the stop holds the mention until the item is eligible again (1.2f, *A held mention is held for the highest-ranked of its causes*). A stop only withholds work and so needs no authority, so a person without write access can stop a run answering a mention, which ends that mention's wait, and the mention's author is not told: an accepted cost. A run that a `stuck-conditions` condition ended records the mention waiting in its run row (3.3f), and once the condition clears a new run can answer it
- [x] 1.2d Read a comment that is a stop under `work-claiming` as a stop, never as a request, and
      a go-ahead that lifts a stop in force as a go-ahead, never as a request. A go-ahead where no
      stop is in force is an ordinary mention
- [x] 1.2e Read only GitHub, and there only the repositories the role's `sources` name and those holding an open pull request or issue the role's App opened. Find the second kind by searching GitHub, and don't read them from the state branch, so that a lost state branch
      does not lose which repositories to read. To find them, list open pull requests and issues by
      the App's bot account with GitHub search's `author:app/<slug>`, scoped with `user:<account>`
      to the accounts the role's `sources` are on, since `surface-adapter`'s *An Igor that cannot
      act as its App does not start* checks the App's access only on the repositories the role
      works. Check the App can act on each repository the search adds, as that start check does,
      before reading it, and leave out one where it cannot. Unlike a search for mentions,
      which 1.1 rules out, a search by an App's author works: on 2026-12-05,
      `repo:adamstallard/igor-throwaway-tests author:app/igor-generalist` returned the App's three
      issues and its pull request. When a repository joins the set, read its changes back to when
      the oldest open pull request or issue the Igor's App opened there was created, but no further
      back than 30 days, the same 30-day bound as 1.1a's listing, so neither reads further back than the other, as *A repository joining or leaving the mentions source's reads is read with no gap* requires: search may list such an item late, so mentions on it
      can predate the repository's joining
- [x] 1.2f Hold back answers on a stopped item until it is eligible again, without losing the
      mention
- [x] 1.2g In the mentions source, hold back each mention the role would handle, except a stop, a
      go-ahead lifting a stop (1.2d) and a mention taken as a condition's probe item, while
      any cause of *A held mention is held for the highest-ranked of its causes* holds it, and keep it
      waiting (1.1). Write the causes as one ranked list in code, in the requirement's order: a
      stop on its item (1.2f); any other rule that would stop
      its run from starting, such as a `stuck-conditions` condition on the Igor, on what starts its worker (#175) or on every seat
      it could answer on; no seat the role can spend (`seat-budget`, which covers a role at its
      `budget_share` on every seat); a spent `conversation_share`, or its requester's spent part
      (5.0); every worker slot, or every seat the role can spend, taken by runs under way (3.3). A condition on what the role
      may do as work, `role:<name>:commands` or `role:<name>:allow`, stops no answer-only run
      (`stuck-conditions`' *A claimless run is governed by what it uses*), so it holds no mention.
      Don't take it for a cause where you build `holds`: `roleConditions` (`src/conditions.ts`) returns
      the role's conditions beside the Igor's, and the gate that `src/wiring.ts` gives the loop reports
      the role stopped for either.
      Never hold one the role will not
      answer, such as any where its `allow` lacks `comment`
- [x] 1.2h Reply to a held mention as *A held mention is told why it waits, once for each cause* says: only where
      a read showed its author to have write access (2.4), linking it, with the reply of the first
      cause holding it, unless that reply already links it. For a condition, say the role is
      paused and name the kind of fault, never its cure key, as *A fixed-text reply names no cure
      key* says; for any other rule, which has no cure key, say in plain words what stops the role. For no
      seat, give the earliest hour the role will have a seat it can spend, marked approximate
      where a `seat-budget` handoff would mark it, whether or not a discovery source returned the
      item that cycle, and post nothing where no hour can be stated. For a spent share, say the
      answer waits until the share has room again; posting it is not an answering run. The other
      causes get no reply. None of these replies answers the mention. Write nothing more to the
      execution log for this: the cycle report names the cause, and where the rule is a condition,
      the run rows that opened it already hold it in full.
- [x] 1.2k Build *A label taken off holds an answer only where a run was at work*, *The item shows whether a
      run had claimed it when its label was taken off* and *The serving process remembers when its
      answer-only runs were at work*. `readDiscussion` (`src/github-mentions.ts`) marks a removal
      `unclaimed` where the label's events and the Igor's comments show no claim held then.
      `AnswerRuns` (`src/mentions.ts`) says whether a removal fell in an answer-only run on the item.
      `stopInForce` skips a removal that is `unclaimed` and fell in no such run. The listing with no
      watermark (1.1a) treats every removal made after the mention as a stop, and the run's own read just before posting counts every removal
      made since the cycle read the item
- [ ] 1.2j Work out, for each mention, which causes of 1.2g other than a stop hold it, and give them
      to the mentions source as the `holds` its interface takes, with what 1.2h's replies say: the
      kind of fault of a condition, and the hour a seat is back. Waits for #228 (conditions), #143
      (a seat the role can spend, and its hour), #242 (worker slots) and 5.2 (the shares)
- [ ] 1.2i (Built: `observes` and `conditionOf` skip an answering run's row, as the end of this task says. The rest waits for #228 and #242.) Where stuck conditions hold mentions, choose the conditions' probe item among the held
      mentions as *A held mention probes the condition that paused its role* and *Which held mention
      probes, and when* say: the earliest-posted one that passes two tests on some one seat: (a)
      only conditions whose probes are due, and the lack of seat they make, keep its run from
      starting there; (b) that run could hit each of those conditions' faults (an unset seat token,
      for one). A condition on another seat does not count against the mention. Take it under
      `stuck-conditions`' rules for a probe item as they stand, with no claim where its run is
      answer-only (*An answer-only probe item is taken without a claim*). Take it after an adopted
      item that waits (#242) and before a discovered item, but let the code #228 builds decide which
      item comes last: where a run on an item opened a condition now due a probe, that code puts
      last both the item and any mention on it. Where no held mention could probe the condition, a
      discovered item probes it. Have `observes` and `conditionOf` in `src/conditions.ts` skip, for
      every `role:` key, the run row of a run that claims no item, whether or not a
      condition on that key is open: a run row that does not meet a key ends that key's count in
      `conditionOf`, so without the skip an answer would reset such a key's count
- [ ] 1.3 Have triage consider the mentions source (1.1) before the discovery sources. Waits for #220 and #242
- [ ] 1.3a Tests of 1.3 and 3.2: a mention outside the role's query reaches triage; a mention is
      answered without the lane or the model stage. Wait for 1.3
- [x] 1.4 Tests: a stranger's mention outside the role's query is not handed on; an answered mention is not
      answered again; "@<igor> stop" stops; a held mention is handed on from its read by id after
      its repository has left those 1.2e reads; a held mention edited to drop the Igor is released;
      a pause reply and a failure reply name no cure key and no seat's id

## 2. Authority

- [x] 2.0 Confirm once that an App installation token can read the collaborator permission
      endpoint. Done on 2026-12-05, in the run that tested edit attribution on
      [issue 29 of igor-throwaway-tests](https://github.com/adamstallard/igor-throwaway-tests/issues/29):
      the igor-generalist App's installation token called
      `GET /repos/adamstallard/igor-throwaway-tests/collaborators/adamstallard/permission` and got
      `permission: admin`. Only an admin was read; a collaborator with write access only and a
      non-collaborator were not, and whether `user.permissions.push` came back was not recorded;
      2.0c read a collaborator with write access only. On 2026-12-07, read with a person's token instead, the endpoint on
      igor-throwaway-tests returned `permission: none` and `push: false` for `octocat`, a
      non-collaborator, and HTTP 404 with "is not a user" for a login that does not exist
- [x] 2.0c Read the endpoint once with the installation token for a collaborator with write
      access only. Done on 2026-12-19: the igor-generalist App's token read such a collaborator on
      adamstallard/shared-skills as `permission: write` and `user.permissions.push: true`
      (design.md). The non-collaborator was read on 2026-12-13: the token got `push: false`
- [x] 2.0b Have the cycle report count mentions held because the permission read failed, and
      name each released after 24 hours of failed reads (1.1b)
- [x] 2.0a Where a run answers a mention on a pull request that is from a fork, or that holds an
      untrusted commit, have the run execute none of the role's `commands` on its head, and start its worker with no settings read from the checked-out
      tree (`claude -p --setting-sources user`), so a `.claude/settings.json` in the fork's code
      cannot add permissions or hooks that run commands with the seat's token. A person may push
      to a bot's branch; the pull request, still holding the bot's commit, stays untrusted, which
      costs only an answer that runs no commands. Judge every commit the checked-out head holds that is
      not on the default branch, so that a base branch's commits are judged with the pull request's own:
      read every page of GitHub's `compare/<tip of the default branch>...<head>`. Run no commands where
      that gives fewer commits than its `total_commits`, or where `total_commits` is 10,000, the most
      GitHub counts. A commit is untrusted
      where its REST `author` or its `committer` is neither the role's own App nor an account a
      permission read (2.0) shows to have write access, a failed read counting as no access. Where
      the committer is `web-flow`, GitHub's own account, the author must still pass that test, but the
      committer need not in two cases: where the role's App is the author, since GitHub names
      `web-flow` on every commit the App makes through the Git Data API; and where the listing's
      `commit.verification.verified` is true, as for a commit made on GitHub's website. Every bot except the role's own App is
      untrusted by its account's type, `Bot`, and its access is not read, since what GitHub reports
      there doesn't show what the bot can do. So Dependabot's commits are untrusted, as are those whose
      `author` is `null` because GitHub links that git identity to no account. On 2026-12-07,
      with Claude Code 2.1.339, `--setting-sources user` kept a tree's `CLAUDE.md`,
      `.claude/skills`, `.claude/agents` and `.mcp.json` all out of a `claude -p` run, while
      `--setting-sources user,project` loaded all four. On 2026-12-12, a SessionStart hook in the
      tree's `.claude/settings.json` ran under `user,project` and not under `user`. #174, which archives before
      this change, makes every `claude -p` process that Igor spawns pass both
      `--setting-sources user` and `--strict-mcp-config`. #174's code is built before this
      change's, so reuse #174's passing of both flags here; `--strict-mcp-config` also keeps out an
      MCP server a user's own settings name, which `--setting-sources user` still loads
- [ ] 2.0d Start the worker of 2.0a with the two flags #174 passes, `--setting-sources user` and
      `--strict-mcp-config`, which 2.0a's rule on the tree's settings needs. Waits for #174
- [x] 2.1 Read write access with `mayWrite` (`src/github.ts`). #141 (`defer-a-closed-pull-request`)
      adds both that function and the requirement it meets, `surface-adapter`'s *A tracker adapter
      reads whether a party may write to a repository*
- [x] 2.2 Cache each requester's write access (2.1) for the cycle with #141's `readOnce`
      (`src/github.ts`), so one person asking twice in one repository costs one request
- [x] 2.3 A mention whose author has no write access, other than a stop or a go-ahead, which `work-claiming`
      reads as it always does, is no signal: no reply, no checkout, no worker run,
      and the item stays as eligible as it was
- [x] 2.4 Treat a failed permission read as granting nothing: act on nothing for that mention and
      post nothing. Unlike a stranger's mention, which never waits (1.1), it waits, as 1.1 says,
      so the next cycle's read by id (1.1b) checks it again. A read the
      tracker answers by saying the author does not exist, however the tracker came to answer so, is
      not a failed read but one that found no write access, so it never waits
- [x] 2.5 Tests for each task above in this section, including that an item a stranger mentioned is still eligible on its
      own merits, that an organization member without write access is a stranger, and that a
      failed read grants nothing
- [x] 2.7 Ignore a mention from a bot account, whatever its permission read says, as *A mention the role would handle* requires. On GitHub a bot is an author whose
      REST `user.type` is `Bot`. GraphQL calls that field `__typename`, and `loginOf` in
      `src/github-adapter.ts` and #150's task 4.0 read it there
- [x] 2.10 Tests: a bot's mention is ignored even with `push: true`
- [x] 2.11 A mention on a pull request enters triage as that pull request, normalized as a
      candidate. The adapter turns only issues into candidates today (`search` in
      `src/github-adapter.ts` keeps only issue nodes), so make it turn a pull request into a
      candidate too

## 3. What a mention may get

- [x] 3.1 A mention gets a reply only, never a claim, a push or a pull request. A role without
      `comment` in its `allow` answers no mention, since *A mention the role would handle*
      counts no mention as one such a role would handle
- [ ] 3.2 (Waits for 1.3.) A mention from someone with write access gets past triage's skips of held,
      in-flight and closed items. It also bypasses triage's deferral gate, the lane and the model stage, and is recorded as a
      skip of work, with why
- [x] 3.3 In a run that only answers, the worker is told it may not push, open a pull request or post
      anything, and hands its reply to the loop, which posts it through the adapter (8.1); the loop
      refuses any push, pull request or post from that run, as it refuses output outside the action
      space. The worker is told to make the reply contain a change short enough to read and
      describe a longer one; reply on the item with no claim (no `igor:<role>` label), no claim
      message and no claim settle interval. Run the worker in a checkout of the item's repository,
      at a pull request's head or else at the default branch, set up as any worker run's is. The
      run's row names the mention and records it answered, unanswerable or waiting, as *How
      an answer-only run ends* says. Before starting a run, check
      the process's own runs in memory, those going and those ended since the cycle read the
      mention, and start none for a mention one of them answered or is answering; one process
      serves a role under #242, and a process that another has replaced, or that cannot rewrite its
      serving record, stops its workers before the loop posts any of their replies.
      So no other process can answer the mention, and the check of the process's own runs in memory
      needs no record on the state branch to keep a mention to one run, even when that branch is lost
      (`model/negative/NoInMemoryCheck.cfg`). Have the run take a free worker slot and a seat as
      any worker run does under #242's `role-process`, and leave the mention waiting where no
      free slot or no seat is available for its run, with the reply 1.2h gives for want of a
      seat, and none for full slots; never pass the mention over
      because a worker of the process is working its item or because its item is an adopted one that
      waits for a slot or a seat (#242), and never pass discovery's candidate
      for an item over because an answer-only run is answering a mention on it. As 1.1 says, the
      mention waits until it is answered
- [ ] 3.3j Have the run take a worker slot and a seat as 3.3 says, skipping no mention because a run
      works its item, and no item because a run answers a mention on it. Have a process that is
      replaced, or cannot rewrite its serving record, end its answering runs, so that their replies
      are never posted, by aborting the `signal` in `AnswerOptions`. Waits for #242
- [x] 3.3e Where a run answering a mention would draw on an issue in a repository other than the
      one its reply is posted in, such as the issue in another repository that an Igor's pull
      request is for, give the run a link to that issue and none of its text or comments, unless a
      read from GitHub shows that repository public. A failed read counts as not public. An
      internal repository is not public: only the members of the enterprise that owns it can read
      it, and a private repository's outside collaborators may not be among them
- [x] 3.3h Each cycle, for each unanswered mention the role would handle that no run is answering,
      read every page of its item's comments and, on a pull request, of its reviews and line
      comments, and the item's label events, since removing the `igor:<role>` label can be a stop too
      (1.2c, 1.2k). Leave out a mention on the untouched, dropped or kept-off path. Make these reads
      before judging what holds the mention, since a stop on its item is found in them. Where any of
      these reads fails, leave the mention waiting, unhanded, with no wait reply; the first failure
      starts the 24 hours of 1.1b. Keep the comments in memory, and write none of them to the state
      branch; a run's transcript carries those its worker was given, as it carries the mention's
      words (design.md, *No mention is taken up before #220*). Test each scenario of *A mention's item is read for its
      comments and any stop*, and the scenario *A mention whose item's comments stay unreadable is
      released*
- [x] 3.3i In an answer-only run's prompt, put the comments that 3.3h read, inside the `<item>` block of
      `workerPrompt` (`src/execute.ts`), with `commentLines` from `src/comments.ts`, the module #290
      (`item-comments`) builds. Call it with `handoff` unset and `answers` empty: the handoff and its
      answers are then shown as any comment is, with no mark. Omit from the worker's system
      prompt the paragraph that explains the marks. Leave the comment holding the mention out of the call,
      since 1.2 gives its words. Cut those words, then pass them through the module's `defused`, and
      where they were cut say so, with the link. Have the module also show a review's verdict and a
      line comment's file and line. Pass a file name through its `attribute`, since whoever opens a
      pull request chooses the name and could otherwise end the comment's tag with it. The verdict, file and line count toward
      the 8,000 characters the module allows for comments. For a mention in a line comment, have the module place
      the other comments of that thread first. Test each scenario of *An answer-only run gets
      comments as item-comments says* and *What an answer-only run gets on a pull request*.

      Below the `<item>` block, outside it, put one of the two texts below. Choose it by looking at
      the process's own runs in memory, skipping answer-only runs. Where a run that does the item's
      work is under way, use this one, with the time that run began:

      ```
      When you were started, a run of this Igor, <role>, was at work on <this item>. It began at <time>.
      ```

      Where none is, use this one:

      ```
      When you were started, the server that runs this Igor, <role>, had no run at work on <this item>, whatever the labels say. A run that has ended may have worked on it, and may have opened a pull request that you are not shown. You only answer the comment below: you are not at work on the item, and answering does not start work on it.
      ```

      `<this item>` is `this item`, or on a pull request the Igor opened, `this pull request, or on
      the issue it is for`. Use both texts word for word, since the trials used
      them as they stand, and the model answered worse with other wordings of the second (design.md, *What an
      Igor answers when asked if it is working*). Test each scenario of *An answer-only run is told whether work on its item is under
      way*
- [x] 3.3a Before an answer-only run posts anything, its reply or a failure reply, read the item for
      a stop aimed at the Igor, counting only one made after the read of the item by which a cycle
      handed the mention on: a comment posted since, an earlier comment edited into a stop since, or
      the Igor's label taken off since by anyone but the Igor. On such a stop, post nothing and have
      the run's row record the mention answered, since the stop tells
      the Igor to leave the item's work, answering included. Record on that row who made the stop and when
      (*A stopped answer's row says who stopped it and when*). Also mark on that row that a stop ended the run, so that the run changes no condition's count: `stuck-conditions`' *A run row
      marked as ended by a stop counts as nothing* requires the mark for a person's stop too. Where that read fails, post nothing
      and have the row record the mention waiting. A run that failed because its seat's budget ran out,
      one whose worker was ended because its seat's file was removed,
      or a run on a condition's probe item (the item a role stopped by a `stuck-conditions`
      condition takes to test whether the condition's fault is gone) that failed on that fault, posts no failure reply,
      and its row records the mention waiting; one that failed for any other reason, such as an
      unset seat token, or a worker killed for producing no event for too long or at its time ceiling before it reported its result, replies with the line below, and its row records the mention answered. The line may be reworded, but must keep two things. First, what is
      stuck: where the failure has a cure key, named only by its kind, such as `a seat's token is
      unset`, as *A fixed-text reply names no cure key* says, and otherwise only as `a run failed`. In neither case quote the failure's own words,
      which can carry a cure key, a refused command or a host path.
      Second, the invitation to mention the Igor again:

      ```
      I could not answer this (cause: <what is stuck>). Once that is fixed, mention me again for an answer.
      ```
- [ ] 3.3k Have a run on a condition's probe item that fails on that condition's fault post nothing
      and leave its mention waiting (3.3a). Waits for #228
- [ ] 3.3l Keep the instruction to run tests out of the answer-only prompt. Pull request #189
      (`worker-checks-its-change`) adds to `workerSystemPrompt`, right after the list of commands, a
      text that tells the worker to run those that test or lint the code. This change moves that list
      into `commandLines`, which `answerSystemPrompt` also uses, so the two conflict there. Whichever
      merges second resolves it with the text in `workerSystemPrompt` and not in `commandLines`,
      since a worker that only answers a mention changes nothing
- [ ] 3.3m In the same pull request as 3.3l, test that the prompt `answerSystemPrompt` returns for a
      role with `commands` lacks that text
- [ ] 3.3f (Waits for #228.) Hold an answer-only run to `stuck-conditions`' rules for a run under way, as
      *A claimless run is governed by what it uses* says: reread the log as *A run under
      way rereads the log once per keepalive interval* says, read the log
      again for a condition's stop just before posting its reply or its failure reply as
      *A run rechecks the stop just before each write that publishes its work* says, and end it
      as *A stop ends the runs under way in its scope as handoffs* says, but with no handoff. A condition on the role ends no
      answer-only run. Reuse the code that rereads, rechecks and ends
      a claimed run rather than writing a second path. An ended run posts nothing, and its run row, marked as ended
      by a stop (a condition's, not a person's), records its cost and its mention waiting for a new run (1.2c), as *A mention whose
      run a condition ends waits for a new run* says
- [x] 3.3c When posting a run's reply fails, for any reason, mark the run's row unanswerable. The source then skips the mention as it does an answered one, it stops waiting (1.1), and the
      cycle's report names it
- [ ] 3.3d (Waits for #220, #242 and 1.2j.) `igor run` takes, triages and replies to no mention; under `--plan` it lists the
      mentions the source would hand on or hold back, with each holding reply `igor serve` would post for
      them (the hour seats return, that the role is paused, or that the answer waits for the
      share); it starts no run and posts nothing (#242's decision 3 keeps `igor run` a
      dev tool not coordinated with a served role)
- [x] 3.3b Before posting a reply to a mention, check it with `work-claiming`'s own stop and
      go-ahead reading, which looks at a comment's opening and at "stop" beside an Igor's name; if
      either matches, reword the reply until neither does, for instance by putting "Answer:"
      before an opening "stop"
- [ ] 3.3g (Waits for 10.1.) Once answering runs exist, measure how long answer-only runs last, from their run rows'
      start and end, and record the result in this change's design.md, or in its archived copy.
      Task 3.3a checks for a stop only once, just before posting, on the judgment that such runs
      are short. If the longest lasts more than one of `surface-adapter`'s claim checkpoint intervals,
      at which a claimed run looks for a `work-claiming` stop on its item, file an issue to have
      answer-only runs look at those checkpoints too
- [ ] 3.4 (Waits for #100, which adds an entry's `source`.) Before an answer-only run starts, drop, from the lore chosen for it, every entry with even one
      source that is neither the answered item's repository nor public, an internal one counting as
      not public, as
      task 3.3e does for issues and as *An answer-only run gets lore only from its item's
      repository or a public one* says. Take an entry's sources from its provenance items'
      `source`s (`github:<owner>/<name>`, from `provenance-names-its-source`), never from their
      `url`s; for an answer on an item in a public repository, also add the lore repository, which
      holds every entry's wording. The lore
      repository is the lore store, whose visibility the cycle reads. Read from GitHub the
      visibility of every other GitHub source except the item's own repository; a failed read counts
      as not public, and a source on no GitHub repository counts as not public unless the Igor's
      configuration declares it public, as `lore-review` allows (#100). The answered item's own
      repository's visibility is never read for this. Test these cases:
      - An answer on an item in a public repository: no entry with a private source; under a
        public lore repository, entries with only public sources given; under a private one, no
        entry given, whether or not it has a `source` (*Lore whose wording sits in a private lore
        repository stays out of a public answer*).
      - An answer on an item in private repository A, under a private lore repository: no entry
        from another private or an internal repository; entries all from A, and entries with no
        `source`, given. Under a public or internal lore repository 1.1b drops the mention before any run.
      - An answer on an item in an internal repository, under a private lore repository: the same
        entries given and withheld as for an item in A, an entry with no `source` among those given.
      - A provenance item whose `source` is private while its link is missing or public.
      - A declared-public source outside GitHub.
      - A failed visibility read.
- [x] 3.5 Pass a mention's text to the worker delimited as untrusted content
- [x] 3.6 Tests: the holder keeps the item; a mention on a person's pull request gets an answer
      only; a mention cannot widen permissions; a mention's
      text is delimited; the answer contains the change rather than describing it

## 4. Asking rather than guessing

- [x] 4.1 Moved, with its requirement *Ambiguity is asked about rather than guessed at* and task
      4.2, to `mention-work` (#257): asking rather than guessing governs a run that works an item
      and hands it back, and this change has only answer-only runs

## 5. Budget

- [x] 5.0 Mark each run that answered a mention in the execution log (every run a mention
      starts), and keep waiting (1.1) a mention left unanswered because the share, or its requester's part
      of it, was spent
- [x] 5.1 A `conversation_share` key in the role file, merged monotonically: a role
      file that sets it above the value it inherits from the organization or a base role is
      refused at load, as for any widened permission. Where it is 0, answering is off: the role starts no answering run,
      posts no reply that a mention waits, whether for the share, a seat or a pause, and drops any
      mention already waiting from the waiting set, naming it only in the cycle report. Igor logs once at load, to the host's output, that answering is off. A role that comments as part of
      its work needs this switch, since leaving `comment` out of `allow` would stop that work
      too. Measure answering runs' spend with `seat-budget`'s own count, not a separate one. The key is the fraction of
      the role's budget that answering mentions may spend, where the budget is what its
      `budget_share` lets it spend from each seat in each of the seat's windows, the session and
      the week, as `src/budget.ts` applies `budget_share`, or, with
      `budget_share` unset, what the role's seats allow
- [x] 5.1a A `requester_share` key in the role file, merged monotonically: the fraction of
      `conversation_share` that answering one person's mentions may spend in the same window.
      Refuse it at load where it is 0, since every requester's mentions that would be
      answered would then wait for good; a role that should answer no one sets `conversation_share: 0` (5.1)
- [x] 5.1b Add `conversation_share` and `requester_share` to `ROLE_KEYS` in `src/role.ts`, and
      their monotonic merge to `capabilitiesOf` there, beside `budget_share`'s. Test for each key
      that a role file setting it loads, that a role may lower the value it inherits, and that a
      role raising that value is refused at load
- [ ] 5.2 Answering stops when `conversation_share` is spent, and work goes on. Waits for #143 and #242
- [ ] 5.2a (Waits for 5.2.) Answering one person stops when their `requester_share` is spent, while others are
      still answered; their waiting mention gets 1.2h's reply, waits as 5.0
      says, and is answered once their part allows
- [ ] 5.3 Test that a fourth question on one item is answered, budget permitting. Waits for 5.2
- [x] 5.4 Hold the mentions source's 150-second margin, its 24 hours of failed
      reads and its 30-day look-back as constants in code (it looks back where it has no watermark or a
      repository joins its reads), with no role-file key, environment variable or other
      configuration for any of them, as *The mentions source's timings are fixed in code* requires

## 7. Documentation

- [ ] 7.1 (Waits for 10.1.) `README.md`: how to ask an Igor for something, and who it listens to
- [x] 7.1a Where `docs/architecture.md` §5.4 states rules this change replaces, rewrite those rules
      to this change's: no cap on exchanges per thread or on clarifying questions, authority as
      write access on the artifact (a lore store's `reviewers` without write access are not
      authority), bot accounts ignored rather than bounded like people, and an out-of-lane request
      answered rather than declined
- [x] 7.2 Record in `docs/architecture.md` that GitHub's moderation cannot restrain an Igor,
      which holds write access, so locking a conversation does not reach it, and that on GitHub
      only two things limit how many comments an exchange, a back-and-forth on one item between
      people and an Igor, has the Igor post: a stop, and the Igor's spend, which
      `requester_share`, `conversation_share` and the role's budget bound,
      linking [#254](https://github.com/adamstallard/igor/issues/254), which leaves open whether
      anything should

## 8. Replies that notify nobody

- [x] 8.1 Build an escaper in the GitHub adapter that every reply to a mention goes through, as
      `surface-adapter`'s *A reply or issue a tracker adapter posts notifies nobody* says;
      Put the chat workflow's issue body (`chatIssueBody` in `src/chat.ts`), which may quote
      a person's message, through it too; `mention-work` will put the issues it opens through it.
      The escaper first turns every HTML entity GitHub decodes to `@`, such
      as `&#64;`, `&#x40;` and `&commat;`, outside code into `@` (`&#64;name` still mentions,
      8.2), then write U+200B (zero-width space) right after every `@`
      outside fenced code blocks and inline code spans, since GitHub does not turn an `@` inside code into a mention
      (measured on PR 51, design.md), so code the reply carries, such as a suggested patch, still
      works when copied, which an invisible U+200B inside it would break. Leave as written also an
      `@` inside a URL, or right after a letter or digit with no other `@` between it and the space
      before it, as in `git@github.com`: GitHub reads no mention there
      (issues 55 and 57 of igor-throwaway-tests, 2026-12-13), and a reader may copy it. An `@` after
      `_` does get U+200B: in `_@alice_` the underscores are italics, and the mention stands. Where
      unsure whether an `@` is in a URL, write U+200B. Use no Markdown parser, since GitHub's own
      parser and others disagree on where code is (design.md, *Why the escaper uses no Markdown parser*).
      Write U+200B by default, and leave an `@` in code or a URL as written only where one of these
      holds:
      - It is in a fence. A fence opens with a line of 3 to 255 backticks, indented at most three
        spaces, and ends at the first line of only backticks, at least as many. That line has the
        opening line's indent, and no line between them that isn't blank has less. GitHub counts no more than 255
        backticks, and ends a longer fence at a shorter line.
      - Nothing in the rest of the text is code or a URL after a line outside these fences that holds
        three backticks or tildes in a row, or after a `<` outside code that a letter, `/`, `!` or
        `?` follows: raw HTML can hold what looks like a fence, and its end is in doubt.
      - It is in a code span of single backticks on one line, in a paragraph where each
        line holds an even number of backticks, and none holds a double backtick, an escaped one or a
        `|`. The paragraph has no `<` or `[` outside its spans, and no span touches an email or web
        address.
      - It is in an `http(s)://` URL made only of letters, digits and `-._~/@:%?#=&+,`, in a
        paragraph that meets the conditions the code span rule sets for a paragraph.
      Where one of these leaves an `@` that GitHub reads as a mention, make the rule narrower or drop
      it: checks added beside a rule, one for each text that got through, kept missing others
- [x] 8.2 Measure how a copied `@` can notify nobody. `&#64;name` still mentions
      ([issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23)). `@`, U+200B,
      then the name renders as plain text with no `mentioned` event
      ([issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830)).
      When the Igor's GitHub App, igor-generalist, posted that form on
      [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28), nobody was
      notified, whereas the App's control comment with a plain `@`, on issue 27, sent a
      notification. Measured 2026-12-05; written into 8.1
- [x] 8.3 Tests: a reply's `@` notifies nobody (compare code points, since U+200B is invisible),
      an `@` inside a reply's code is left as written, a fence line inside a `<details>`
      block gets U+200B after an `@` that follows that line, and each scenario of *A reply or issue a tracker adapter posts notifies nobody*

## 10. Switching it on

- [ ] 10.0 Before 10.1, build the fix that `design.md` gives in its section *Known gap*. While the
      source has no watermark, as at a role's first start, it lists open items only, so a new mention
      is lost if its item closes before the next cycle and nothing holds the mention. That happens
      where the store is public or internal and the visibility of the mention's repository can't be
      read: `MentionsSource` (`src/mentions.ts`) then keeps just one thing, in its in-memory map
      `unseen`, which is the time the visibility reads began to fail. Store the whole mention in that
      map beside the time. In each later cycle, read the mention by its id, whether or not a listing
      returns it, until its visibility is read. After 24 hours of failed visibility reads, name it in
      the cycle report and drop it, as the source does today. Test it with no watermark: the
      visibility read fails in one cycle, the item closes, the read succeeds in the next cycle, and
      that cycle hands the mention on to be answered. Then delete the section *Known gap*, and add
      the sentence below, which may be reworded, to the decision record *A public store's mention of
      unknown visibility is kept off the state branch* in
      `openspec/specs/directed-interaction/decisions.md`, just before its evidence:

      ```
      The source keeps such a mention only in memory. If the source has no watermark, a restart
      therefore loses the mention when its item has closed.
      ```
- [ ] 10.1 Call the mentions source from the serving loop (`src/serve.ts`, `src/loop.ts`) each cycle,
      start the answering runs, and put the source's report lines and each run whose reply failed
      in the cycle report. Call it only once the cycle has read the record of deferrals, as *A cycle that
      cannot read the deferrals takes up no mention* needs. Until this task is done, no cycle takes up a mention. This task waits for:
      - 10.0, without which a mention can be lost while the source has no watermark;
      - 3.3d, which keeps `igor run` from answering mentions: it runs beside the serving process, so both
        could answer one mention;
      - #220 and 1.1c, which keep a private repository's mentions off a public state branch;
      - #242 and 3.3j, which give each role one process, without which two could answer one mention;
      - #174 and 2.0d, which keep a tree's own settings out of the worker;
      - 1.3 and 3.2, without which triage would skip a mention on a held or closed item;
      - #228, 1.2j, 3.3f and 3.3k: what holds answers back while the role is paused, and a read of the execution
        log that fails aloud. While a failed read looks like an empty log, mentions already settled
        would be answered again;
      - 1.2i, without which a paused role whose only work is mentions has nothing to probe with;
      - #217, which redacts secrets from what Igor posts and writes to the state branch;
      - 3.4, the filter of the lore an answer may use, which waits for #100;
      - 5.2 and 5.2a, the limits on what answering may spend.
- [ ] 10.2 With 10.1, say in `README.md` (7.1) and in `docs/architecture.md` §5.4 that Igor answers mentions

## 9. Archiving

- [ ] 9.0 At each review round, read the section *What the change still owes before it archives* in
      the body of [#265](https://github.com/adamstallard/igor/issues/265), this change's tracking
      issue, and do or check each thing it lists, so that a duty another change places on this one
      is met before archiving
- [ ] 9.1 This change's *A held mention is told why it waits, once for each cause* and *How a
      held mention's causes are read* use #143's phrase *a seat it can spend*. Both requirements are
      written against main as it will stand once every change ahead of this one in the order the open changes archive in
      has archived. This change
      carries no `MODIFIED` copy of `role-config`'s *Timing values are configurable with stated
      defaults*, nor of any other capability's requirement: its fixed intervals are an exception
      stated in *The mentions source's timings are fixed in code*. Just before archiving, take a scratch copy of main, run
      `openspec archive` there for each change ahead of this one that main does not yet hold
      archived, and check that *a seat it can spend* still means there what the two held-mention
      requirements assume, and that *Timing values are configurable with stated defaults* there
      still has the title the exception names
- [ ] 9.4 #228 is ahead of this change in the order the open changes archive in. Its *Exactly one Igor
      takes a due probe, decided by the log after it writes* takes an item only where its claim
      holds, and an answer-only run takes none. This change leaves that rule untouched and adds,
      in `stuck-conditions`, *An answer-only probe item is taken without a claim*, whose Rationale
      entry is in `openspec/specs/stuck-conditions/decisions.md`. Just before archiving, read
      #228's rule as it then stands, and check three things: the added requirement still cites
      that rule by its title; it sets aside only that rule's claim clause; and its scenario of a
      probe item that is taken checks the log for the same probe run rows as that rule does: those from the condition's current cooldown that met the condition
      again or counted as clearing
- [ ] 9.2 When archiving, move this change's `model/` directory to
      `openspec/specs/directed-interaction/model/`, where spec-check keeps a capability's models,
      as #228 does for its own. Point `.github/workflows/tla-directed-interaction.yml` there,
      both its path filters and its working directory, so the workflow does not fail on the push
      that moves the change, and repoint every link in
      `openspec/specs/directed-interaction/decisions.md` and `openspec/specs/surface-adapter/decisions.md`
      that names this change's directory, each
      model link to the moved `model/`, each link to this change's `specs/directed-interaction/spec.md` to
      `openspec/specs/directed-interaction/spec.md`, and each design.md link to the design.md
      inside the directory `openspec archive` creates for this change
      under `openspec/changes/archive/`, whose name starts with the archive date. Its order
      against 9.1 and 9.4 does not matter
