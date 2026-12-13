## 1. Being addressed

- [x] 1.0 A TLA+ model of the mentions source, its watermark and the runs that answer its
      mentions, in `model/Mentions.tla`, with its configurations and negative configurations,
      run in CI by `.github/workflows/tla-directed-interaction.yml`. Keep it passing as the
      rules below change
- [ ] 1.0a Before building 1.1, edit the body of a review that mentions no one, adding a mention,
      and, 30 seconds after the edit, twice the longest lag measured, read `issues?since=` from
      just before the edit, as design.md's open question on review edits asks; record whether the pull request is listed and its `updated_at`

- [ ] 1.1 A mentions source, so a mention reaches triage through the existing discovery sources and
      triage. It lists what changed on each repository it reads (1.2e) since 150 seconds before its
      watermark (on GitHub, four reads, each with `since`: `issues/comments`; `issues` with `state=all`,
      which also lists a closed or merged item and its body, since the Igor still answers a
      mention on one; the review bodies of each pull request `issues` returns; and
      `pulls/comments`), and skips by id each
      comment, review or body it already handed on whose mention is answered (1.2c), even if it was
      edited since: an edit is not a new request. The source keeps as waiting every mention
      it handed on or held back that the role would handle, until that mention is answered. That
      covers a mention held back (1.2g, 1.2h, 5.0), one being answered by a run that may still
      fail or crash (3.3), one whose author's write access could not be read (2.4), and, with the role's lore store
      private, one whose repository `visibility-guard` left unworked that cycle because the
      repository's visibility read failed.
      Once nothing is answering a waiting mention, the next cycle's read of it by id (1.1b) hands
      it on again. Its watermark moves to each cycle's read, as `work-discovery`'s does, held below
      no waiting mention. Keep the set of waiting mentions on the state branch, so a restart keeps
      it, writing it with the watermark in one commit at the cycle's end, the whole set as the cycle
      holds it in memory: written apart, a state branch lost between the two writes leaves a watermark past
      mentions the lost set held (`model/negative/NoOneWrite.cfg`); after a lost state branch, 1.1a's listing rebuilds what of it that listing can find,
      losing a mention on an item closed meanwhile or older than 30 days. A mention stops waiting
      once its end record marks it unanswerable (3.3c), and a mention the role will never answer,
      such as one from someone without write access, or any mention where the role's `allow` lacks
      `comment`, never waits. The 150-second margin
      is there because a review in the comment state, by the pull request's own author, moved its
      pull request's `updated_at`, but the new value showed 10 to 12 seconds after the review,
      stamped with the review's earlier `submitted_at`; 4 seconds after the review, `issues?since=`
      still left the pull request out. By the time the value shows, the watermark may already be
      past that stamp ([PR 35](https://github.com/adamstallard/igor-throwaway-tests/pull/35),
      2026-12-05). Discovery's own watermark has the same gap, which
      [#252](https://github.com/adamstallard/igor/issues/252) fixes separately; this task does not.
      On 2026-12-12, on [PR 51](https://github.com/adamstallard/igor-throwaway-tests/pull/51), on a
      pull request one GitHub App opened, a second App's approval showed in `issues?since=` 14
      seconds late, and that second App's line comment 13 seconds late, so the margin is 150
      seconds, ten times the longest lag, rounded up; each was measured once, accurate to about 1.5
      seconds. A comment edit showed in `issues?since=` 4 seconds late, stamped with the edit's
      own time, so it needs no more margin. The source matches
      `@<account>`, the account's `[bot]` suffix dropped, ignoring case, with no letter, digit or
      `_` just before the `@` and no letter, digit or hyphen just after the account name, and not in a quoted line or in
      code. On 2026-12-13 GitHub treated as a mention an account written after `.` or `-`, and
      not one written after a letter, digit or `_` (issues 55 and 57 of igor-throwaway-tests). Never use GitHub search to find mentions: a search for mentions of an App's bot account finds none
- [ ] 1.1b Each cycle, read by id each waiting mention that no run is answering, and hand it on from that read, whether or not its repository is still one 1.2e
      reads, handing it on a single time even where a listing also returns it; read a mention in an item's body, which has no id of its own, at its item's
      address. Do not follow redirects, and count a redirect as a failed read: a transferred issue
      answers its old address with `301`, and its comments' old ids answer `404` (design.md). Where
      every read of the mention, every read of its author's write access, or every read of its
      repository's visibility has failed for 24
      hours, counted for each kind on its own from that kind's first failed read, whose time the
      execution log records, with no read of that kind succeeding since, write to the execution log an end record marked unanswerable, in the
      form 3.3c gives a run's, though no run is behind it, and name the mention in the cycle
      report. The 24 hours are a judgment, one day of failed reads, not a measured figure. Do not
      tell why a read fails: a deleted mention or item, a transfer and the role's App leaving the
      repository are each released the same way, after the same 24 hours. Also release, the same way, a waiting mention
      whose author, when the author's write access is read again, has none, with no 24-hour wait. Also release, the same way and with no wait,
      a waiting mention whose text, read by id, no longer mentions the Igor (1.1's matching), whether
      an edit removed it from a comment, a review or an item's body. Where the role's lore store
      is public and a waiting mention's repository is private or internal, as when the store was
      made public while the mention waited, drop the mention from the waiting set with no
      execution-log record: the execution log lives on the state branch, which is then public, and
      `visibility-guard` writes nothing there about such a repository except the `stuck-conditions`
      condition on its visibility. Name the mention in the cycle report instead, which is written
      to the host's output, not the state branch. Its earlier records stay in the branch's
      history; dropping it stops any further one. With the store public, a mention whose
      repository's visibility cannot be read is neither dropped nor kept waiting: hold the mentions
      source's watermark back below it, as `visibility-guard` holds a candidate's, write nothing
      about it to the state branch, and read it again each cycle. Keep the time of its first failed
      visibility read in the process's memory, since the public execution log must not hold it, and after
      24 hours of failed reads move the watermark past it with no execution-log record, naming it
      in the cycle report; a restart starts the 24 hours again. A mention already waiting whose
      repository's visibility read fails while the store is public stays in the waiting set, read
      by id each cycle: its id is already in the branch's history, so rewriting it reveals only
      that it still waits, and dropping it would lose it. Unlike 1.1b's general 24-hour release,
      which writes an end record timed from the log, time its 24 hours in memory as for a new
      mention, then drop it from the waiting set with no execution-log record, naming it in the
      cycle report. Where the
      read of the store's own visibility fails at a cycle, hand on no mention, leave the watermark
      where it was and write nothing to the state branch that cycle; it releases nothing that
      cycle, and the in-memory 24-hour clocks keep running through it
- [ ] 1.1a When the mentions source has no watermark, on a role's first start or after the state
      branch is lost, alongside `work-discovery`'s look-back read, list the open issues and pull
      requests updated in the last 30 days in each repository it reads (1.2e), read each one's
      body, comments, review bodies and pull request line comments (`pulls/comments`, as 1.1
      reads) for mentions of the Igor (1.1's matching) posted in those 30
      days, and hand on each mention that meets three conditions: it is by someone with write
      access and is not a stop or go-ahead (1.2d); no stop follows it on its item, since the source
      cannot tell whether such a stop ended a run of it; and no reply that counts as its answer
      under 1.2c links it; a reply giving only the hour seats return, or saying the role is paused
      or waits for the share, does not count. Hand them on as a read since the watermark would. A
      waiting mention on an item closed meanwhile is not found, since the listing reads open
      items only; that loss is accepted rather than also reading closed items' history, and
      the person can mention the Igor again. Never GitHub
      search, as in 1.1.
- [ ] 1.2 Carry provenance on a candidate: requested by whom, and their words, cut to their first 1,000
      characters with a link to the whole comment. Keep the words in memory, to give to the run's worker; triage's
      record names the requester and links the mention, and carries none of the words, so a
      private repository's words do not reach the state branch through it. The requester of a
      mention in an item's body is the item's author, whatever repository the item is in
- [ ] 1.2a Fetch the mentioning comment for each mention. `dropStopped` fetches only comments
      within the stop window, and stops once it has kept enough candidates, so the comments a
      cycle already holds may not include the mentioning comment; reuse them only where they do
- [ ] 1.2b Check the mention's author's write access in the mentions source, before it hands
      the item on, so a stranger's mention never brings an item to triage
- [ ] 1.2c The reply that answers a mention is one from the role's bot account linking it. Three
      replies the mentions source posts while a mention waits do not count as that reply: one giving only the hour a seat returns, from 1.2g; one saying only that the role is
      paused (1.2h); and one saying only that the answer waits for `conversation_share` (5.0a). At each cycle the mentions source hands on no mention that has any of the following: an end record marking it unanswerable, a reply that answers it as defined above, a run answering it (a start record with no end record, while the process that wrote it serves the role), or a run that a stop ended (an end record marked stopped). An unanswerable end record, an answering reply and a run a stop ended each end the mention's wait; a run answering it only keeps it from being handed on. A stop is any comment `work-claiming` reads as one, whoever posted it, write access or not: a stop only withholds work, so it needs no authority, and a stop that ended the mention's own run tells the Igor to leave that work, so the mention gets nothing more. So someone without write access can end the wait of a mention by someone with write access. The source does not skip a mention whose end record says a condition ended its run: once the condition clears, a new run can answer it
- [ ] 1.2d Read a comment that is a stop under `work-claiming` as a stop, never as a request, and
      a go-ahead that lifts a stop in force as a go-ahead, never as a request. A go-ahead where no
      stop is in force is an ordinary mention
- [ ] 1.2e Read only GitHub, and there only the repositories the role's `sources` name and those holding an open pull request or issue the role's App opened, found by searching GitHub rather than read from the state branch, so that a lost state branch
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
      back than 30 days, the bound 1.1a's listing has, as *A repository that joins the mentions
      source's reads is read back* requires: search may list such an item late, so mentions on it
      can predate the repository's joining
- [ ] 1.2f Hold back answers on a stopped item until it is eligible again, without losing the
      mention
- [ ] 1.2g In the mentions source, when no seat of the role has headroom or the role has spent its
      `budget_share`, hold back each mention the role would handle, except a stop and a
      go-ahead's lifting of a stop (1.2d).
      Never hold one the role will not answer, such as any where its `allow` lacks `comment`. Reply once,
      only to a mention whose author a read showed to have write access (one waiting because that
      read failed gets nothing, 2.4), with the earliest hour a seat is back, marked approximate where a `seat-budget` handoff would mark
      it, whether or not a discovery source returned the item that cycle. Post it only if the
      mention has no such reply yet, the mention is not also held back for a pause (such a mention gets
      1.2h's pause reply instead), and some seat's return hour can be stated; for a role held by
      its `budget_share`, none can, since the share bounds the role's own spend and `src/budget.ts`
      states no reset hour for a role passed over for it. That reply does not answer the mention. Keep a held mention
      waiting (1.1), as task 5.0 does for a mention waiting for the conversation share
- [ ] 1.2h In the mentions source, while a rule in force stops the role's new runs, other than a
      spent seat, a spent `budget_share` (1.2g), or the lack of a free worker slot or seat for the
      mention's run (3.3), such as a `stuck-conditions` condition on the role or on every seat it
      could answer on, hold back each mention the role would handle, with 1.2g's
      exceptions for a stop and for a go-ahead lifting a stop, and keep it waiting
      (1.1). Reply once, linking the mention, that the role is paused, with the cause where the
      rule gives one; post it only where a read showed the mention's author to have write access
      (2.4). In any repository, name what is stuck only by its kind, such as a seat's
      token, and whose configuration the cure changes, the role's or the organization's, never a
      cure key or a seat's id (*A fixed-text reply names no cure key*); name the cure key in the cycle
      report. Where the rule has no cure key, say in plain words what stops the role. Never quote a refused command, a file path on the Igor's host,
      or the command a seat runs to get its token. Write nothing more to the execution log for
      this: the failing run's row there already holds the full cause.
      Never post a second such reply to that mention. Where the rule is a stuck condition, once its probe is due,
      answer the held mention posted earliest whose run could hit the condition's fault, such as an
      unset seat token, as the condition's probe item: bid for it with a probe row naming the
      mentioned item, take it under `stuck-conditions`' *Exactly one Igor takes a due probe,
      decided by the log after it writes*, with no claim where the run is answer-only (*An
      answer-only probe item is taken without a claim*), and have its run row name each of its
      probe rows. Allow a second probe item where *Exactly one Igor takes a due probe…* lets one
      through: at midnight, when the execution log starts a new day's partition, a probe row whose append its own Igor gave up on as timed out can still
      land, ahead of a row another Igor already read as deciding; and where every keepalive of a
      live probe row fails, the row lapses and another Igor may probe. Keep the probe row alive
      through the answer-only run, its re-read for a stop (3.3a) and its reply, until its run row
      lands and so ends it, as `stuck-conditions`' *An Igor keeps its probe row alive until the row
      ends* says. Do not write the code as if a condition had only one probe item. An answer-only run that
      fails on a fault with a cure key puts that key on its run row, since the rebuild of a
      condition reads its cure key from run rows, and not on its start or end record, which carry a
      kind that every reader counting runs, that rebuild included, skips. That way the fault counts
      as recurring and the condition stays. A probe run that fails on its own condition's fault
      posts no reply saying that it could not answer, and its mention stays held, to be answered once the
      condition clears. As an exception to holding back each mention the role would handle: while a
      condition about a refused command stops the role, do not hold a mention whose run would only
      answer it; answer that mention, with no pause reply. Write `claimless: true` on every run row
      of a run that claims no item, such as an answer-only run, and have `observes` and `conditionOf`
      in `src/conditions.ts` skip a row so marked for every refused-command key, whether or not a
      condition on that key is open, so the row neither counts toward the condition, nor resets its
      count of recurrences, nor clears it (`stuck-conditions`'
      *No refused-command condition applies to a run that claims nothing*). A run row that
      does not meet a key ends that key's count in `conditionOf`, so without the skip an answer would
      reset a refused command's count. On a
      fork's pull request (2.0a), a run answering a mention runs none of the role's commands at
      all, nor on a pull request holding a commit by a bot other than the role's own App. Where no held mention could probe the condition, the condition waits for a discovered item to probe it.
- [ ] 1.3 Requests are their own source and are considered first
- [ ] 1.4 Tests: mentioned outside the query reaches triage; a stranger's mention outside it
      does not; a mention is answered without the lane or the model stage; an answered mention is not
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
      non-collaborator were not, and whether `user.permissions.push` came back was not recorded,
      so 2.0c is open. On 2026-12-07, read with a person's token instead, the endpoint on
      igor-throwaway-tests returned `permission: none` and `push: false` for `octocat`, a
      non-collaborator, and HTTP 404 with "is not a user" for a login that does not exist
- [ ] 2.0c Before relying on 2.1, read the endpoint once with the installation token for a
      collaborator with write access only, and record the response's `user.permissions.push`
      (design.md). The non-collaborator was read on 2026-12-13: the token got `push: false`
- [ ] 2.0b Have the cycle report count mentions held because the permission read failed, and
      name each released after 24 hours of failed reads (1.1b)
- [ ] 2.0a Where a run answers a mention on a pull request that is from a fork, or that holds a
      commit whose REST `author` or `committer` is a user of `type` `Bot` other than the role's own
      App, such as Dependabot's, or is `null` because GitHub links that git identity to no account,
      have the run execute none of the role's `commands` on its head, and start its worker with no settings read from the checked-out
      tree (`claude -p --setting-sources user`), so a `.claude/settings.json` in the fork's code
      cannot add permissions or hooks that run commands with the seat's token. A person may push
      to a bot's branch; the pull request, still holding the bot's commit, stays untrusted, which
      costs only an answer that runs no commands. On 2026-12-07,
      with Claude Code 2.1.339, `--setting-sources user` kept a tree's `CLAUDE.md`,
      `.claude/skills`, `.claude/agents` and `.mcp.json` all out of a `claude -p` run, while
      `--setting-sources user,project` loaded all four. On 2026-12-12, a SessionStart hook in the
      tree's `.claude/settings.json` ran under `user,project` and not under `user`. #174, which archives before
      this change, makes every `claude -p` process that Igor spawns pass both
      `--setting-sources user` and `--strict-mcp-config`. #174's code is built before this
      change's, so reuse #174's passing of both flags here; `--strict-mcp-config` also keeps out an
      MCP server a user's own settings name, which `--setting-sources user` still loads
- [ ] 2.1 Read write access from `user.permissions.push`, never from the coarse `permission`
      string — it reports `admin` for an admin and `write` for a maintainer, so a string
      comparison excludes the people with the most authority. Put the read and its cache
      (2.2) in `src/github.ts`, not the adapter file, so that #150's task 4.1, which reads
      whether a review's author has write access, calls the same read
- [ ] 2.2 Cache per requester for the cycle, so one person asking twice costs one request
- [ ] 2.3 A mention without write access, other than a stop or a go-ahead, which `work-claiming`
      reads as it always does, is no signal: no reply, no checkout, no worker run,
      and the item unaffected either way. A stranger's comment, mention or not, still lifts a
      hand-back (an item deferred until someone answers) under `work-triage`, until #141's *Only a
      writer answers a deferral* archives, after this change and #257 in the archive order issue #204 sets; this change
      leaves that gap as it is. Until #141 archives, one Igor's reply lifts a hand-back another Igor set, since `work-triage`
      lets anyone other than the Igor that set it lift one. #141's rule limits lifting to writers, and
      a permission read shows an App's bot account without write access, so that rule closes the
      gap. This change has Igors post more often on items they do not hold: answers, and the fixed-text
      replies about seats, pauses and the share. A hand-back is a deferral, and this is the same
      gap as a stranger's comment lifting one, left unfixed the same way
- [ ] 2.4 Treat a failed permission read as granting nothing: act on nothing for that mention and
      post nothing. Unlike a stranger's mention, which never waits (1.1), it waits, as 1.1 says,
      so the next cycle's read by id (1.1b) checks it again. A read the
      tracker answers by saying the author does not exist, however the tracker came to answer so, is
      not a failed read but one that found no write access, so it never waits
- [ ] 2.5 Tests for each, including that an item a stranger mentioned is still eligible on its
      own merits, that an organization member without write access is a stranger, and that a
      failed read grants nothing
- [ ] 2.7 Ignore a mention from a bot account, whatever its permission read says, as *Authority
      to instruct is write access on the artifact* requires. On GitHub a bot is an author whose
      REST `user.type` is `Bot`. GraphQL calls that field `__typename`, and `loginOf` in
      `src/github-adapter.ts` and #150's task 4.0 read it there
- [ ] 2.10 Tests: a bot's mention is ignored even with `push: true`
- [ ] 2.11 A mention on a pull request enters triage as that pull request, normalized as a
      candidate. The adapter turns only issues into candidates today (`search` in
      `src/github-adapter.ts` keeps only issue nodes), so make it turn a pull request into a
      candidate too

## 3. What a mention may get

- [ ] 3.1 A mention gets an answer only. A role without `comment` answers nothing, as *A role that may not comment
      answers no mention* says
- [ ] 3.2 An answer-only mention from someone with write access gets past triage's held,
      in-flight and closed skips, bypasses the lane and the model stage, and is recorded as a
      skip, with why
- [ ] 3.3 For an answer only, the worker is told it may not push, open a pull request or post anything
      but its reply, and the loop refuses any push, pull request or post from that run other than
      the reply, as it refuses output outside the action space. The worker is told to make the reply contain a change short enough to read and describes a
      longer one; reply on the item with no claim (no `igor:<role>` label), no claim message and no settle interval. When the run
      starts, write a start record, an execution-log record naming the mention, and when it ends
      an end record saying how it ended. Have 1.2c
      skip a mention whose start record has no end record, unless the serving record of the
      process that wrote the start record, as #242's `role-process` defines it, shows that process
      no longer serves the role, so that a run that crashed blocks nothing. A takeover, where a new process serves
      the role in place of one that no longer does, adds no second reply: the displaced process,
      unable to rewrite its serving record, stops its workers before any of them claims, publishes
      or posts, under #242's *A serving process that cannot rewrite its record stops its workers*;
      and a reply a worker posted before that is one 1.2c counts, so 1.2c skips the mention. Before starting a run, check the process's own runs in memory, those going and those ended
      since the cycle read the mention, and start none for a mention one of them answered or is
      answering, so that when a state branch lost while a run is going removes
      that run's start record, no later cycle starts a second run for that mention
      (`model/negative/NoInMemoryCheck.cfg`). Have the run take a free worker slot and a seat as any
      worker run does under #242's `role-process`, and leave the mention waiting, with no reply,
      where no free slot or no seat is available for its run; never pass the mention over because a worker of the process is
      working its item. Give the start and end records a kind, so that
      readers counting runs, such as spend attribution, skip them. As 1.1 says, the mention
      waits until it is answered
- [ ] 3.3e Where a run answering a mention would draw on an issue in a repository other than the
      one its reply is posted in, such as the issue in another repository that an Igor's pull
      request is for, give the run a link to that issue and none of its text or comments, unless a
      read from GitHub shows that repository public. A failed read counts as not public. An
      internal repository is not public: only the members of the enterprise that owns it can read
      it, and a private repository's outside collaborators may not be among them
- [ ] 3.3a Before an answer-only run posts its reply, read the item for a stop said since the
      item was read by the cycle that handed the mention on, as a claim's re-read looks for one
      said since the item was read by the cycle that chose it; on a stop, post nothing and write the end record marked
      stopped. A run that failed because its seat's budget ran out posts no failure reply; one that
      failed for any other reason, such as an unset seat token, replies with the line below, which
      answers the mention. The line may be reworded, but must keep three things. First, what is
      stuck: where the failure has a cure key, named only by its kind, such as `a seat's token is
      unset`, never by its cure key or a seat's id, and otherwise said in plain words. Second,
      where there is a cure key, whose configuration holds the cure, the role's or the
      organization's (*A fixed-text reply names no cure key*); with no cure key, leave out the
      "fixed in" clause. Third, the invitation to mention the Igor again. Name the cure key in the
      cycle report:

      ```
      I could not answer this (cause: <what is stuck>, fixed in <the role's or the organization's> configuration). Once that is fixed, mention me again for an answer.
      ```
- [ ] 3.3f While an answer-only run is under way, read the execution log at least once per
      `stuck-conditions` keepalive interval and again just before posting its reply, as `stuck-conditions`' *A run
      under way rereads the log once per keepalive interval* and *A run rechecks the stop just
      before each write outside the execution log* say. Where a read shows that a condition stops
      any scope the run is in (its seat, its role, the instance serving it, or the whole Igor), and
      that condition clears by a probe item, end the run without posting and write its end record marked ended by a
      condition, writing no run row, as `stuck-conditions`' *A stop ends the runs under way in its
      scope, unpublished, and they start over* has it. A condition that takes no probe, such as the
      App-credential condition, ends no run under that requirement; a run under way through the
      App-credential condition goes on, and its reply fails while the credential is refused. Do not end the run for a
      refused-command condition, which never ends an answer-only run, nor for the condition the run
      is the probe of. 1.2c does not skip a mention whose run a condition ended; the mention keeps waiting
      for a new run
- [ ] 3.3c When a run's reply fails, for any reason, write the end record marked
      unanswerable. 1.2c skips such a mention, it stops waiting (1.1), and the
      cycle's report names it
- [ ] 3.3d `igor run` takes, triages and replies to no mention; under `--plan` it lists the
      mentions the source would hand on or hold back, with each holding reply `igor serve` would post for
      them (the hour seats return, that the role is paused, or that the answer waits for the
      share); it starts no run and posts nothing (#242's decision 3 keeps `igor run` a
      dev tool not coordinated with a served role)
- [ ] 3.3b Before posting a reply to a mention, check it with `work-claiming`'s own stop and
      go-ahead reading, which looks at a comment's opening and at "stop" beside an Igor's name; if
      either matches, reword the reply until neither does, for instance by putting "Answer:"
      before an opening "stop"
- [ ] 3.4 Before an answer-only run starts, drop from its fired lore every entry with a
      provenance item from a repository other than the answered item's own that is not public,
      an internal one included, as task 3.3e does for issues and as *An answer-only run gets lore
      only from its item's repository or a public one* says. Take each
      provenance item's repository from its `source` (`github:<owner>/<name>`, from
      `provenance-names-its-source`), never from its `url`, and read from GitHub the visibility of
      each such repository other than the item's own; a `source` naming no GitHub
      repository counts as unreadable, unless configuration declares that repository public, as
      `lore-review` allows (#100). Count a provenance item with no `source` as from the
      repository holding the role's lore store. Where a provenance item's repository's visibility
      cannot be read, drop that entry. The answered item's own repository's visibility is never read for
      this. Test a public item's answer (no entry with a private source; entries with only public
      sources kept), a private item's answer (no entry from another private or an internal
      repository; entries from its own kept), a provenance item whose `source` is private while
      its link is missing or public, and a failed read
- [ ] 3.5 Pass a mention's and a reply's text to the worker delimited as untrusted content
- [ ] 3.6 Tests: the holder keeps the item; a mention on a person's pull request gets an answer
      only; a mention cannot widen permissions; a mention's
      text is delimited; the answer contains the change rather than describing it

## 4. Asking rather than guessing

- [x] 4.1 Moved, with its requirement *Ambiguity is asked about rather than guessed at* and task
      4.2, to `mention-work` (#257): asking rather than guessing governs a run that works an item
      and hands it back, and this change has only answer-only runs

## 5. Budget

- [ ] 5.0 Mark each run that answered a mention in the execution log (every run a mention
      starts), and keep waiting (1.1) a mention left unanswered because the share, or its requester's part
      of it, was spent
- [ ] 5.0a Reply once to each mention from someone a read showed to have write access (not one
      whose read failed, 2.4) left
      waiting because the share, or its requester's part of it, is spent, linking it and saying the answer waits until the share
      has room again, only if no such reply links it yet, the mention is not held back for a pause (1.2h's reply goes
      instead), and the role's `allow` has `comment`; that reply
      does not answer the mention, and posting it is not an answering run
- [ ] 5.1 A `conversation_share` key in the role file, merged monotonically: a role
      file that sets it above the value it inherits from the organization or a base role is
      refused at load, as for any widened permission. Where it is 0, answering is off: the role starts no answering run,
      posts no reply that a mention waits, whether for the share, a seat or a pause, and keeps no
      mention waiting to answer it. Igor logs once at load that answering is off. A role that comments as part of
      its work needs this switch, since leaving `comment` out of `allow` would stop that work
      too. Measure answering runs' spend with `seat-budget`'s own count, not a separate one. The key is the fraction of
      the role's budget that answering mentions may spend, where the budget is what its
      `budget_share` lets it spend from each seat in each of the seat's windows, the session and
      the week, as `src/budget.ts` applies `budget_share`, or, with
      `budget_share` unset, what the role's seats allow
- [ ] 5.1a A `requester_share` key in the role file, merged monotonically: the fraction of
      `conversation_share` that answering one person's mentions may spend in the same window.
      Refuse it at load where it is 0, since every requester's mentions that would be
      answered would then wait for good; a role that should answer no one sets `conversation_share: 0` (5.1)
- [ ] 5.2 Conversation stops before work does when the fraction is spent
- [ ] 5.2a Answering one person stops when their `requester_share` is spent, while others are
      still answered; their waiting mention gets 5.0a's reply, waits as 5.0
      says, and is answered once their part allows
- [ ] 5.3 Test that a fourth question on one item is answered, budget permitting
- [ ] 5.4 Hold the mentions source's 150-second margin, its 24-hour release and its 30-day
      look-back as constants in code, with no role-file key for any of them, as `role-config`'s
      *The mentions source's timing is fixed in code* requires

## 7. Documentation

- [ ] 7.1 `README.md`: how to ask an Igor for something, and who it listens to
- [x] 7.1a Where `docs/architecture.md` §5.4 states rules this change replaces, rewrite those rules
      to this change's: no cap on exchanges per thread or on clarifying questions, authority as
      write access on the artifact (a lore store's `reviewers` without write access are not
      authority), bot accounts ignored rather than bounded like people, and an out-of-lane request
      answered rather than declined
- [ ] 7.2 Record in `docs/architecture.md` that GitHub's moderation cannot restrain an Igor,
      which holds write access, so locking a conversation does not reach it, and that on GitHub
      nothing but `conversation_share` and a stop limits how many comments an exchange posts,
      linking [#254](https://github.com/adamstallard/igor/issues/254), which leaves open whether
      anything should

## 8. Replies that notify nobody

- [ ] 8.1 Build an escaper in the GitHub adapter that every reply to a mention goes through, as
      `surface-adapter`'s *A reply or issue a tracker adapter posts notifies nobody* says;
      `mention-work` puts the issues it opens through the same escaper. It first turns every HTML entity GitHub decodes to `@`, such
      as `&#64;`, `&#x40;` and `&commat;`, outside code into `@` (`&#64;name` still mentions,
      8.2), then write U+200B (zero-width space) right after every `@`
      outside fenced code blocks and inline code spans, since GitHub does not turn an `@` inside code into a mention
      (measured on PR 51, design.md), so code the reply carries, such as a suggested patch, still
      works when copied, which an invisible U+200B inside it would break. Leave as written also an
      `@` inside a URL, as GFM's autolink extension finds one, or right after a letter, digit or
      `_`, as in `git@github.com`: GitHub reads no mention there (issues 55 and 57 of
      igor-throwaway-tests, 2026-12-13), and a reader may copy it. Where unsure whether an `@` is
      in a URL, write U+200B. Find code spans by GFM's
      rules, as for the fences below (a run of backticks closed by a run of the same length,
      possibly across a line break). A run that no such run closes is literal backticks, as GFM's
      section 6.1, Code spans, says (https://github.github.com/gfm/#code-spans). Wherever the implementation cannot tell whether an `@` is
      inside a span, write U+200B after it. Find the fences by GitHub's own GFM rules, including
      `~~~` fences and fences inside blockquotes and list items; a fence line inside an HTML
      block, such as one `<details>` opens, is raw HTML and no fence, so U+200B goes after an `@`
      there. Treat an unclosed fence as no fence and write U+200B inside it too: GFM would run it
      to the end of its container, and writing U+200B inside such a fence costs only that rare reply's code
- [x] 8.2 Measure how a copied `@` can notify nobody. `&#64;name` still mentions
      ([issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23)). `@`, U+200B,
      then the name renders as plain text with no `mentioned` event
      ([issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830)).
      When the Igor's GitHub App, igor-generalist, posted that form on
      [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28), nobody was
      notified, whereas the App's control comment with a plain `@`, on issue 27, sent a
      notification. Measured 2026-12-05; written into 8.1
- [ ] 8.3 Tests: a reply's `@` notifies nobody (compare code points, since U+200B is invisible),
      an `@` inside a reply's code is left as written, a fence line inside a `<details>`
      block gets U+200B after an `@` that follows that line, and each scenario of *A reply or issue a tracker adapter posts notifies nobody*

## 9. Archiving

- [ ] 9.1 Just before archiving, take the text of three changes that archive before this one in
      [#204](https://github.com/adamstallard/igor/issues/204)'s order and touch what this change
      writes, and merge it by hand into this change's `MODIFIED` copies and its `ADDED`
      requirement *A mention waiting for a seat is told when one returns*, as listed:
      - from #143, the `reserve` key, into `role-config`'s *Merge semantics differ by field kind*
        and *A role declares its sources, lane, behaviour, permissions, and reviewers*;
      - from #143 too, its term "a seat it can spend", into the `ADDED` *A mention waiting for
        a seat is told when one returns*, in place of "no seat of the role has headroom". A
        mention then waits while every seat of the role is at or past its line, the limit #143
        sets from the share of the seat its owner keeps back, as for a spent seat. That line
        rises through the window, so the reply gives the earlier of a seat's reset and the
        instant its line rises past its reading, marked approximate as #143's *A handoff for a
        window the line shut states its crossing, marked approximate* does;
      - from #242, its wording of the scenario *An item the Igor itself holds is still a
        candidate*, into `work-triage`'s *An item held by another party is never a candidate*;
      - from #242 too, its role-file key `workers`, unless #242 by then modifies the two
        requirements named next itself: list it as a key in *A role declares its sources, lane,
        behaviour, permissions, and reviewers*, rewording that requirement to stay within 500
        characters, and as an override setting in *Merge semantics differ by field kind*;
      - from #171, its wording of `work-triage`'s *A candidate left untriaged is not a candidate
        triage decided about* (held seats, not a held pool), into this change's copy of that
        requirement, keeping this change's exception in that requirement's scenario *Nothing is posted to an item
        nobody claimed*: the fixed replies `directed-interaction` posts;
      - from #171 too, its wording of `stuck-conditions`' *A condition that recurs stops the
        affected scope from taking new work*, into this change's copy: #171's read-cleared
        condition, an exception the requirement gains, which becomes active after as many
        failing reads in a row as its rule sets, stops no scope and clears on a good read; and
        #171's four scenarios, *A seat file that fails to decrypt opens at once*, *A
        malformed seat file opens at once*, *A good read clears the decryption condition* and *A
        seat under a read-cleared condition is observed only by reading*.
      - from #171 too, its rewording of two scenarios already in this change's copy of that
        requirement: *A first occurrence is not a condition*, whose WHEN excepts a refused App
        credential and a read-cleared condition, and *The record says which kind of idle this
                is*, which adds holding back at a seat's line, #143's term, to the kinds it tells apart.

      #216 adds a `work-triage` requirement, *No run works a flagged-held item until it is
      released*: an item held for a question that #216 flags gets no run, this change's answer
      run included, until that hold is released. The requirement's text names this change's
      answer run. #216 archives after this change in #204's order, so its text is not in force
      when this change archives, and nothing of it merges here. If #204's order ever puts #216
      first, add a reference to that requirement inside `work-triage`'s *An item held by another
      party is never a candidate*, beside its rule that a mention gets past that skip to be
      answered.

      When merging #143's term, rewrite the entry *A mention waiting for a seat is told when
      one returns* in openspec/specs/directed-interaction/decisions.md to state #143's rule, that
      a seat at or past its line cannot be spent, as part of that requirement, and drop the
      entry's sentence saying the requirement gains the rule through this task.

      `openspec archive` refuses a copy only for a dropped scenario, so check every sentence and
      key by eye. Keep each requirement's text under OpenSpec's limit of 500 characters, rewording
      a copy where an added key would pass it
- [ ] 9.4 #228 archives before this change in
      [#204](https://github.com/adamstallard/igor/issues/204)'s order. Its *Exactly one Igor
      takes a due probe, decided by the log after it writes* takes an item only where its claim
      holds, and an answer-only run takes none. This change leaves that rule untouched and adds,
      in `stuck-conditions`, *An answer-only probe item is taken without a claim*, with its two
      scenarios, from #228's task 4.4: #228 supplies the words because the requirement sets aside
      a clause of #228's rule, whose wording #228 owns. The requirement and its scenarios are
      copied verbatim from #228's task 4.4 at commit 37b5fcf7 of #228's branch. Add the
      requirement's Rationale entry, also from #228's task 4.4, to
      `openspec/specs/stuck-conditions/decisions.md`. Just before archiving, check that the added
      requirement's wording still matches #228's text at that time, including its name for the
      take rule and for the claim clause it sets aside
- [ ] 9.2 When archiving, move this change's `model/` directory to
      `openspec/specs/directed-interaction/model/`, where spec-check keeps a capability's models,
      as #228 does for its own. Point `.github/workflows/tla-directed-interaction.yml` there,
      both its path filters and its working directory, so the workflow does not fail on the push
      that moves the change, and repoint every link in
      `openspec/specs/directed-interaction/decisions.md` that names this change's directory, each
      model link to the moved `model/` and each design.md link to the directory `openspec archive` creates for this change
      under `openspec/changes/archive/`, whose name starts with the archive date. Its order
      against 9.1 and 9.4 does not matter
