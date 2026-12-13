## 1. Being addressed

- [x] 1.0 A TLA+ model of the mentions source, its watermark and the runs that answer its
      mentions, in `model/Mentions.tla`, with its configurations and negative configurations,
      run in CI by `.github/workflows/tla-directed-interaction.yml`. Keep it passing as the
      rules below change

- [ ] 1.1 A mentions source, so a mention reaches triage through the existing discovery sources and
      triage. It lists what changed on each repository it reads (1.2e) since 150 seconds before its
      watermark (on GitHub, `issues/comments`, `issues` with `state=all`, so that a mention on a closed or merged item, which
      *A mention narrows what an Igor may do* still answers, is listed too, its body by `issues`
      and its reviews by the review-body read below, and `pulls/comments`, each with `since`,
      and the review bodies of each pull request that `issues` returns), and skips by id each
      comment, review or body it already handed on whose mention is answered (1.2c), even if it was
      edited since: an edit is not a new request. The source holds its watermark below every
      mention it handed on or held back that the role would handle (answer, or pick up), until that mention is answered:
      one held back (1.2g, 5.0), left untriaged (a tie on `updatedAt` included), or being answered
      by a run that may still fail or crash (3.3). Once nothing is answering a mention still
      waiting for its answer, the next read hands it on again. Keep the set of mentions the
      watermark is held below on the state branch, so a restart keeps it; after a lost state
      branch, 1.1a's listing rebuilds what of it that listing can find, losing a mention on an
      item closed meanwhile or older than 30 days. Keep reading a repository while the watermark is held
      below a mention there, since a held mention is handed on again only by listing it, even once it has otherwise left the repositories 1.2e reads. The source stops holding its
      watermark for a mention whose end record marks the mention unanswerable (3.3c), and it never
      holds its watermark for a mention it will never answer, such as one from someone without
      write access, or any mention where the role's `allow` lacks `comment`. The 150-second margin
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
      hyphen just before the `@` or just after the account name, and not in a quoted line or in
      code. Never GitHub search: it finds no mention of an App's account
- [ ] 1.1b Each cycle, read by id each mention the source holds its watermark below that no run is
      answering. Where the mention or its item is deleted, or its repository is archived, which the
      repository's `archived` flag shows, or the role's App can no longer read the repository, write to the execution log an end
      record marked unanswerable, in the form 3.3c gives a run's, though no run is behind it, and
      name the mention in the cycle report. Do the same for a mention whose author's write access
      every read has failed to read for 24 hours, counted from the first failed read, whose time
      the execution log records; the 24 hours are a judgment, one day of failed reads, not a
      measured figure. A transfer gives the item and each of its comments a new id and URL, so the read of a mention's old id answers 404, as a deletion's does. Where the read by id answers 404 and the installation's repository list still names the
      repository (a repository it no longer names is handled below), read the item at its old address (repository and number), without following redirects: a redirect means the item was transferred, and the
      mention is released as a deleted one is, the
      cycle report saying it was transferred; a 404 there means the item was deleted, and a success there means the mention alone was deleted;
      each of these three outcomes releases the mention, and an error on that read changes nothing. A mention in an item's body has no id of its own and is read at its item's address, so that one read settles it: a redirect releases it as transferred and a 404 as deleted, and a success means the item is still there, so the source then checks its body: the watermark
      stays held below the mention while the body names the Igor, and once it no longer does, the
      mention is released as a deleted one. Detect that the App can no longer read the mention's repository from the installation's repository list, once that list no longer names the repository. Do not take an error on the read by id as the sign that the App lost the repository, since a passing outage errors the same way. A read by id that errors with anything but a 404 changes nothing; the next cycle reads again
- [ ] 1.1a When the mentions source has no watermark, on a role's first start or after the state
      branch is lost, alongside `work-discovery`'s look-back read, list the open issues and pull
      requests updated in the last 30 days in each repository it reads (1.2e), read each one's
      body, comments and review bodies for mentions of the Igor (1.1's matching) posted in those 30
      days, and hand on each mention that meets three conditions: it is by someone with write
      access and is not a stop or go-ahead (1.2d); no stop follows it on its item, since the source
      cannot tell whether such a stop ended a run of it; and no reply that counts as its answer
      under 1.2c links it; a reply giving only the hour seats return, or saying the role is paused
      or waits for the share, does not count. Hand them on as a read since the watermark would. A
      waiting mention on an item closed meanwhile is not found, since the listing reads open
      items only; that loss is accepted rather than also reading closed items' history, and
      the person can mention the Igor again. Never GitHub
      search, as in 1.1. Accept the one duplicate reply a run in flight when its records were lost
      can cause; do not guard it
- [ ] 1.2 Carry provenance on a candidate: requested by whom, and their words, cut to their first 1,000
      characters with a link to the whole comment
- [ ] 1.2a Fetch the mentioning comment for each mention. `dropStopped` fetches only comments
      within the stop window, and stops once it has kept enough candidates, so the comments a
      cycle already holds may not include the mentioning comment; reuse them only where they do
- [ ] 1.2b Check the mention's author's write access in the mentions source, before it hands
      the item on, so a stranger's mention never brings an item to triage
- [ ] 1.2c Every answer ends with a reply from the role's bot account linking the mention. Four
      replies do not count as that reply: one giving only the hour seats return (1.2g), one saying
      only that the role is paused (1.2h), one saying only that the answer waits for the share
      (5.0a), and a handoff posted because a seat's
      budget ran out. The mentions source skips a mention that has any of the following: an end record or run row
      marking it unanswerable, a reply that counts, a claim held on its item by a run the mention
      started, a run answering it, or a run that a stop ended (a stop from anyone, as `work-claiming` reads one, ended the work the mention asked for). Where
      only an issue the Igor filed for the mention links it, and no reply does, the serving process posts a fixed-text reply with the issue's link in the cycle that finds this,
      starting no run and spending no share, and the source does
      not skip the mention until that reply exists
- [ ] 1.2d Read a comment that is a stop under `work-claiming` as a stop, never as a request, and
      a go-ahead that lifts a stop in force as a go-ahead, never as a request. A go-ahead naming a
      recorded option also chooses it; a stop naming one does not. A go-ahead where no stop is in
      force is an ordinary mention
- [ ] 1.2e Give a role whose claiming tracker is not GitHub no mentions source, and log that
      once at load. For any other role, read only GitHub, and there only the repositories the role's `sources` name and those
      holding an open pull request or issue it opened, found by searching GitHub rather than read from the state branch, so that a lost state branch
      does not lose which repositories to read. To find them, list open pull requests and issues by
      the App's bot account with GitHub search's `author:app/<slug>`. Unlike a search for mentions,
      which 1.1 rules out, a search by an App's author works: on 2026-12-05,
      `repo:adamstallard/igor-throwaway-tests author:app/igor-generalist` returned the App's three
      issues and its pull request. When a repository joins the set, read its changes back to when
      the oldest open pull request or issue the Igor's App opened there was created, but no further
      back than 30 days, the bound 1.1a's listing has: search may index such an item only after
      the source's last read, so mentions on it can predate the repository's joining. The requester of a mention in an item's body is the item's author,
      in a repository `sources` names and in any other alike
- [ ] 1.2f Hold back answers on a stopped item until it is eligible again, without losing the
      mention
- [ ] 1.2g In the mentions source, when no seat of the role has headroom or the role has spent its
      `budget_share`, hold back each mention the role would handle, except a stop and a
      go-ahead's lifting of a stop (1.2d); a go-ahead's chosen option is held like any request.
      Never hold one the role will not answer, such as any where its `allow` lacks `comment`. Reply once with the
      earliest hour a seat is back, marked approximate where a `seat-budget` handoff would mark
      it, whether or not a discovery source returned the item that cycle. Post it only if the
      mention has no such reply yet and some seat's return hour can be stated; for a role held by
      its `budget_share`, none can, since the share bounds the role's own spend and `src/budget.ts`
      states no reset hour for a role passed over for it. That reply does not answer the mention. Hold the source's watermark
      below a held mention, as task 5.0 does for a mention waiting for the conversation share
- [ ] 1.2h In the mentions source, while a rule in force other than a spent seat or `budget_share`
      (1.2g) stops the role's new runs, such as a `stuck-conditions` condition on the role or on
      every seat it could answer on, hold back each mention the role would handle, with 1.2g's
      exceptions for a stop and for a go-ahead lifting a stop, and keep the watermark below it
      (1.1). Reply once, linking the mention, that the role is paused, with the cause where the
      rule gives one, such as the cure a condition records under its cure key. In any
      repository, name the cure key and the setting that cure changes, in the role's or the
      organization's configuration, or, where the rule has no cure key, say in the reply's own
      words what stops the role. Never quote a refused command, a file path on the Igor's host,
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
      condition about a refused command stops the role, hand a mention on an item in the role's
      lane to triage before holding it, and hold it, with the pause reply, only where triage gives
      it work; a mention that 3.1 allows only an answer needs no triage for this. Hold no mention whose run
      would be answer-only, one that 3.1 allows only an answer or that triage gives no
      work: answer it, with no pause reply, and leave its run row settling nothing for that
      condition, neither counting toward it nor clearing it, even where the run tried the refused
      command and was refused: write on that row a field naming the condition it settles nothing for, so that `observes` in
      `src/conditions.ts`, which reads a run row that did not meet a condition as clearing it, and
      the condition's rebuild, which counts a row that met its fault toward it, both skip the row, per
      `stuck-conditions`' *An answer-only run under a refused-command condition settles nothing*. Such a run might answer without running any command, so it cannot
      test the fault, and as it is not the condition's probe its row is not that test. On a
      fork's pull request (2.0a), a run answering a mention runs none of the role's commands at
      all. Where no held mention could probe the condition, it waits for a discovered item to
      probe it. Count a waiting resume, such as the resume, in #150 (`follow-the-two-gate-workflow`), of
      its own pull request for the consistency read that pull request still owes, as a discovered item: a held mention that could probe goes
      ahead of it
- [ ] 1.3 Requests are their own source and are considered first
- [ ] 1.4 Tests: mentioned outside the query reaches triage; a stranger's mention outside it
      does not; a request is screened like any other candidate; an answered mention is not
      answered again; "@<igor> stop" stops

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
      collaborator with write access only and for a non-collaborator, and record each response's
      `user.permissions.push` (design.md)
- [ ] 2.0b Have the cycle report count mentions held because the permission read failed, and
      name each released after 24 hours of failed reads (1.1b)
- [ ] 2.0a Have a run answering a mention on a pull request from a fork run none of the role's
      `commands` on its head, and start its worker with no settings read from the checked-out
      tree (`claude -p --setting-sources user`), so a `.claude/settings.json` in the fork's code
      cannot add permissions or hooks that run commands with the seat's token. On 2026-12-07,
      with Claude Code 2.1.339, `--setting-sources user` kept a tree's `CLAUDE.md`,
      `.claude/skills`, `.claude/agents` and `.mcp.json` all out of a `claude -p` run, while
      `--setting-sources user,project` loaded all four. On 2026-12-12, a SessionStart hook in the
      tree's `.claude/settings.json` ran under `user,project` and not under `user`. #174, which archives before
      this change, makes every `claude -p` process that Igor spawns pass both
      `--setting-sources user` and `--strict-mcp-config`. This change's code may be built before
      #174's: where #174's code has merged, reuse it here; otherwise pass both flags here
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
      writer answers a deferral* archives, right after this change in #204's order; this change
      leaves that gap as it is. Until #141 archives, one Igor's reply lifts a hand-back another Igor set, since `work-triage`
      lets anyone other than the Igor that set it lift one. #141's rule limits lifting to writers, and
      a permission read shows an App's bot account without write access, so that rule closes the
      gap. This change has Igors post more often on items they do not hold: answers, and the fixed-text
      replies about seats, pauses and the share. A hand-back is a deferral, and this is the same
      gap as a stranger's comment lifting one, left unfixed the same way
- [ ] 2.4 Treat a failed permission read as granting nothing: act on nothing for that mention and
      post nothing. Unlike a stranger's mention, which 1.1 never holds the watermark for, hold
      the mentions source's watermark below it, as `work-discovery` leaves an
      erroring source's watermark unchanged, so the next read checks it again. A read the
      tracker answers by saying the author does not exist, however the tracker came to answer so, is
      not a failed read but one that found no write access, so it never holds the watermark
- [ ] 2.5 Tests for each, including that an item a stranger mentioned is still eligible on its
      own merits, that an organization member without write access is a stranger, and that a
      failed read grants nothing
- [ ] 2.7 Ignore a mention from a bot account, whatever its permission read says, as *Authority
      to instruct is write access on the artifact* requires. On GitHub a bot is an author whose
      REST `user.type` is `Bot`. GraphQL calls that field `__typename`, and `loginOf` in
      `src/github-adapter.ts` and #150's task 4.0 read it there
- [ ] 2.10 Tests: a bot's mention is ignored even with `push: true`
- [ ] 2.11 A mention on the Igor's own pull request enters triage as the item the pull request
      is for; a mention on any other pull request enters as that pull request, normalized as a
      candidate, and may only be answered. The adapter turns only issues into candidates today
      (`search` in `src/github-adapter.ts` keeps only issue nodes), so make it turn a pull request
      into a candidate too. Triage's skip of items with work in flight lets a writer's mention through (task
      3.2) whether or not the adapter reports the Igor's own pull request as in flight

## 3. What a mention may get

- [ ] 3.1 A mention gets work done only where triage would work the item and nobody else holds or
      is assigned it: an open artifact the Igor authored, or an open issue with no work in
      flight. Claim the work first, on the item the work is for. Elsewhere it gets an answer
      only. A role without `comment` neither answers nor acts, as *A role that may not comment
      does nothing for a mention* says. A role that claims on another tracker, such as Linear,
      is left to [#251](https://github.com/adamstallard/igor/issues/251), with the rules and
      tasks for such a role
- [ ] 3.2 An answer-only mention from someone with write access gets past triage's held,
      in-flight and closed skips, and bypasses the lane and the model stage. A mention that may
      get work goes through the lane and the model stage like any candidate and gets past only
      the in-flight skip, which counts the Igor's own open pull request, so it reaches that pull
      request. For such a mention, the model stage's verdict also says whether it asks for work;
      one that asks for none gets an answer only
- [ ] 3.3 For an answer only, the worker is told it may not push, open a pull request or post anything
      but its reply, and the loop refuses any push, pull request or post from that run other than
      the reply, as it refuses output outside the action space. The worker is told to make the reply contain a change short enough to read and describes a
      longer one; reply on the item with no claim (no `igor:<role>` label), no claim message and no settle interval. When the run
      starts, write an execution-log record naming the mention, and another when it ends, as #150's task 13.29 records a
      mention whose run on a phase-one pull request waits for its consistency read. Have 1.2c
      skip a mention whose start record has no end record, unless the serving record of the
      process that wrote the start record, as #242's `role-process` defines it, shows that process
      no longer serves the role, so that a run that crashed blocks nothing. A takeover, where a new process serves
      the role in place of one that no longer does, adds no second reply: the displaced process,
      unable to rewrite its serving record, stops its workers before any of them claims, publishes
      or posts, under #242's *A serving process that cannot rewrite its record stops its workers*;
      and a reply a worker posted before that is one 1.2c counts, so 1.2c skips the mention. The
      only duplicate accepted is the one a lost start record allows: with the state branch lost
      while a run is going, 1.2c finds no start record and hands the mention on again. A lost start record costs at most one duplicate reply, since 1.2c's
      skip of a mention with a reply that counts stops a third reply. Give both records a kind, so that
      readers counting runs, such as spend attribution, skip them. As 1.1 says, the source's
      watermark stays below the mention until it is answered
- [ ] 3.3e Where a run answering a mention would draw on an issue in a repository that some
      readers of its reply cannot read, including any other private repository, such as the private issue an Igor's pull request in
      a public repository is for, give the run a link to that issue and none of its text or
      comments
- [ ] 3.3a Before an answer-only run posts its reply, read the item for a stop since the run
      started, as a claim's re-read does; on a stop, post nothing and write the end record marked
      stopped. A run that failed because its seat's budget ran out posts no failure reply; one that
      failed for any other reason, such as an unset seat token, replies with the line below, which
      answers the mention. The line may be reworded, but must keep the invitation to mention
      the Igor again:

      ```
      I could not answer this. Once the problem is fixed, mention me again and I will try once more.
      ```
- [ ] 3.3c When a run's reply fails because the mention or its item was
      deleted, the item transferred, its repository archived, or the repository gone from the role's
      App's installation, each told apart from a passing failure by 1.1b's checks (a read by id, a read of the item at its old
      address and its redirect, the repository's `archived` flag, and the installation's repository list), write the end record marked
      unanswerable, or, for a run doing work, which has no start or end record, mark the mention unanswerable on that
      run's row. 1.2c skips such a mention, 1.1 stops holding the watermark below it, and the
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
- [ ] 3.4 An answer that opens an issue or acts on a chosen option takes a claim on the item first.
      Where the issue or the work lands in another repository than the mention's, such as the
      repository of the issue the Igor's pull request is for, read the requester's write access
      there too, and where they lack it, only answer: do no work there and file no issue. On an
      artifact the Igor authored, the item is the one the artifact is for, found through the
      tracker adapter's link from the artifact; a push to the artifact claims it too, and the
      artifact holds no claim. Where the claim fails, answer only
- [ ] 3.5 Pass a mention's and a reply's text to the worker delimited as untrusted content
- [ ] 3.6 Tests: the holder keeps the item; a mention on a person's pull request gets an answer
      only; a mention cannot widen permissions; an answer that acts claims first; a mention's
      text is delimited; the answer contains the change rather than describing it

## 4. Asking rather than guessing

- [ ] 4.1 An item that cannot be acted on as written produces a question, not a guess
- [ ] 4.2 Confirm the deferral record already holds it until something lifts it, as `work-triage`
      says in the version in force when this is built, and test that it does rather than assuming it

## 5. Budget

- [ ] 5.0 Mark each run that answered a mention in the execution log (every run a mention starts,
      except a pickup working an open issue; a run that claims an issue only to file another
      is answering), and hold the mentions
      source's watermark below a mention left unanswered because the share, or its requester's part
      of it, was spent. Keep that mention's triage verdict in the execution log, so that the verdict survives a restart, and so that a cycle that
      hands the mention on again makes no second model call for it. Still run triage's held,
      closed and in-flight skips on it again when it is finally taken up, before its run starts, since the item may have changed while it waited
- [ ] 5.0a Check the share after triage judges a mention, so a mention that triage hands on as a
      pickup of an open issue is never held for the share, while a mention asking only for
      another issue to be filed from that open issue is. Reply once to each mention from someone with write access left
      waiting because the share, or its requester's part of it, is spent, linking it and saying the answer waits until the share
      allows, only if no such reply links it yet and the role's `allow` has `comment`; that reply
      does not answer the mention, and posting it is not an answering run
- [ ] 5.1 A `conversation_share` key in the role file, merged monotonically: a role
      file that sets it above the value it inherits from the organization or a base role is
      refused at load, as for any widened permission. Where it is 0, answering is off: the role starts no answering run,
      posts no reply that a mention waits, whether for the share, a seat or a pause, and never
      holds its watermark below a mention to answer it; a mention may still start a pickup of an
      open issue. Igor logs once at load that answering is off. A role that comments as part of
      its work needs this switch, since leaving `comment` out of `allow` would stop that work
      too. Measure answering runs' spend with `seat-budget`'s own count, not a separate one. The key is the fraction of
      the role's budget that answering mentions may spend, where the budget is what its
      `budget_share` lets it spend from each seat in each of the seat's windows, the session and
      the week, as `src/budget.ts` applies `budget_share`, or, with
      `budget_share` unset, what the role's seats allow
- [ ] 5.1a A `requester_share` key in the role file, merged monotonically: the fraction of
      `conversation_share` that answering one person's mentions may spend in the same window.
      Refuse it at load where it is 0, since every requester's mentions that would be
      answered would then wait for good and hold the watermark; a role that should answer no one sets `conversation_share: 0` (5.1)
- [ ] 5.2 Conversation stops before work does when the fraction is spent
- [ ] 5.2a Answering one person stops when their `requester_share` is spent, while others are
      still answered; their waiting mention gets 5.0a's reply, holds the watermark as 5.0
      says, and is answered once their part allows
- [ ] 5.3 Test that a fourth question on one item is answered, budget permitting

## 6. The record

- [ ] 6.1 The run's entry in the execution log carries the requester and their words for a
      requested item. Write the words only as an item's own content may reach the state branch:
      redacted as #217 redacts every state-branch write, which removes secrets such as
      tokens. For a mention from a repository that is not public (a private or internal one),
      write a link to the mention instead of the words where the state branch's repository is
      public
- [ ] 6.2 Test that discovered items are unchanged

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

## 8. Filing an issue, and answering an Igor's own question

- [ ] 8.1 A new role action, `issue`, for opening an issue, added to `ACTIONS` in `src/role.ts`
      and granted nowhere by default. Do not gate the chat path in `src/chat.ts` on `issue`: `issue`
      governs only filing for a mention, and the chat path files under `work-claiming`'s own rule
- [ ] 8.2 Asked by someone with write access to file an issue, where a mention may get work
      done, claim the item the work is for (for the Igor's pull request, the issue it is for).
      Then look for an issue that already links the mention, and file one only if none does: in
      the repository of the issue the work is for, naming what was asked, where, and by
      whom. So that the issue notifies nobody, write U+200B (zero-width space)
      right after every `@` in it, copied or not, including any inside code, so that one rule
      covers all of it. In every reply to a mention, do the same outside fenced code blocks and
      inline code spans, which GitHub does not turn into mentions (measured on PR 51, design.md), so code the reply carries, such as a suggested
      patch, still works when copied, which an invisible U+200B inside it would break. Find code spans by GFM's rules, as for the fences below (a run of backticks closed by a run
      of the same length, possibly across a line break); wherever the implementation cannot
      tell whether an `@` is inside a span, write U+200B after it. Find the fences by GitHub's own GFM rules, including `~~~` fences and fences inside
      blockquotes and list items; a fence line inside an HTML block, such as one `<details>`
      opens, is raw HTML and no fence, so U+200B goes after an `@` there. Treat an unclosed fence as no fence and write U+200B inside it
      too: GFM would run it to the end of its container, but the margin costs only that rare
      reply's code. Do not wrap the copied words in the issue in a code span instead: a backtick or blank line in it would
      end the span early and leave the rest able to mention. Do not work the issue. Use the adapter's
      `findLinking` and `createIssue`, which the chat path already uses
- [x] 8.2b Filing an issue, and claiming a mention's work, on a tracker other than GitHub, such
      as Linear: moved, with its rules, its measurement of Linear's search and its tasks, to
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter,
      since `main` has none and no test here could check those rules
- [ ] 8.2a Where the mention is on a repository that is not public (a private or internal one) and the issue is filed in another
      repository, file the issue with a link to
      the mention and the requester's name only, copying no words.
      Read the repository's visibility from GitHub when filing, not from a cached value, since an
      owner can change a repository's visibility at any time
- [ ] 8.3 Decline where the role does not grant the action, and do nothing for a requester
      without write access
- [ ] 8.4 Where an Igor posts numbered questions with lettered options, write the questions and
      options to the execution log on the state branch when it posts them, with each
      question's and option's text, a private repository's included until #220 archives (the
      design's known limit). Put them in a record with a kind, so that readers counting runs, such as spend attribution, skip it
- [ ] 8.5 Act on a reply that mentions the asking Igor and names a recorded option, such as
      `2b`, matched against that record and never against the artifact alone
- [ ] 8.6 A reply naming a question or option that was not recorded, including one edited into
      the description, acts on nothing and gets a reply saying the Igor has no record of it
- [ ] 8.7 A reply mentioning a different Igor gets that Igor's answer only
- [x] 8.7a Measure how a copied `@` can notify nobody. `&#64;name` still mentions
      ([issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23)). `@`, U+200B,
      then the name renders as plain text with no `mentioned` event
      ([issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830)).
      When the Igor's GitHub App, igor-generalist, posted that form on
      [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28), nobody was
      notified, whereas the App's control comment with a plain `@`, on issue 27, sent a
      notification. Measured 2026-12-05; written into 8.2
- [x] 8.7b Whether `@`, U+200B and a name makes a mention in a Linear issue's description:
      measured on 2026-12-12; the result moved to
      [#251](https://github.com/adamstallard/igor/issues/251) with the other Linear rules, and
      states it
- [ ] 8.8 Tests for each, including an edited-in question, a reply from someone without write
      access, a second request for the same issue, a copied `@` (compare code points, since
      U+200B is invisible), a fence line inside a `<details>` block, and a filed issue that a role's query finds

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
      - from #242 too, its wording of `work-discovery`'s *Watermarks reduce reconsideration
        without governing it*, into this change's copy, keeping its clause on the mentions
        source's own watermark;
      - from #242 too, its role-file key `workers`, unless #242 by then modifies the two
        requirements named next itself: list it as a key in *A role declares its sources, lane,
        behaviour, permissions, and reviewers*, rewording that requirement to stay within 500
        characters, and as an override setting in *Merge semantics differ by field kind*;
      - from #171, its wording of `work-triage`'s *A candidate left untriaged is not a candidate
        triage decided about* (held seats, not a held pool), into this change's copy of that
        requirement, keeping both of this change's exceptions: the reset-time and pause replies in its
        scenario *Nothing is posted to an item nobody claimed*, and the sentence that keeps a
        mention's candidate when it ties on `updatedAt`, dropping only other candidates, with
        its scenario *A mention's tie is not conceded*;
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
      first, add a reference to that requirement inside *A mention narrows what an Igor may do*,
      beside its rule that a mention on a held item gets only a reply.

      When merging #143's term, rewrite the entry *A mention waiting for a seat is told when
      one returns* in openspec/specs/directed-interaction/decisions.md to state #143's rule, that
      a seat at or past its line cannot be spent, as part of that requirement, and drop the
      entry's sentence saying the requirement gains the rule through this task.

      `openspec archive` refuses a copy only for a dropped scenario, so check every sentence and
      key by eye. Keep each requirement's text under OpenSpec's limit of 500 characters, rewording
      a copy where an added key would pass it
- [ ] 9.3 #220 archives after this change in
      [#204](https://github.com/adamstallard/igor/issues/204)'s order, and its *Nothing from a
      private repository is written to a public state branch* replaces this change's rule, in
      *A requested item records who asked and what they said*, that a link to the mention stands
      in for a private repository's words on a public state branch. Keep that rule and task
      6.1's link until then. #220 carries no `directed-interaction` delta today, so it owes a
      `MODIFIED` copy of *A requested item records who asked and what they said* that removes
      the link rule and its scenario *A private repository's words stay off a public state
      branch*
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
      that moves the change, and repoint the three links in
      `openspec/specs/directed-interaction/decisions.md` that name this change's directory: the two
      model links, to the moved `model/`, and the design.md link, to the directory `openspec archive` creates for this change
      under `openspec/changes/archive/`, whose name starts with the archive date. Its order
      against 9.1, 9.3 and 9.4 does not matter
