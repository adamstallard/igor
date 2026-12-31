Code is cited by file and name; line numbers drift.

## 1. Measure before building

- [x] 1.1 *An approval counts on a draft and with the item untouched*: find out, on a scratch
      repository, whether GitHub accepts an `APPROVE` review on a draft pull request.
      Measured 2026-10-04: accepted, so a phase-one pull request can be approved while it is
      still a draft
- [ ] 1.2 Confirm `latestOpinionatedReviews` returns one review per author, excluding comment-only
      and dismissed reviews, and that `commit { oid }` names the commit each review was submitted
      against. The `commit { oid }` half was measured on 2026-12-05 (`design.md`, *Measured*);
      the rest needs an approval by someone other than the pull request's author
- [x] 1.3 Confirm that `Answers #n` in a pull request body closes nothing on merge, and still
      produces the `CROSS_REFERENCED_EVENT` that `inFlightFrom` reads. The event was measured on
      2026-09-28 (issue #139 ← PR #140), and the merge on 2026-12-05 (igor-throwaway-tests
      issue #24 ← PR #25); `openspec/specs/two-phase-workflow/decisions.md` holds both
- [x] 1.4 Measure how a pull request's head behaves around a push, which 13.25 relies on to tell whether a
      run's commit reached its pull request. Measured on 2026-12-25 in the private repository
      `adamstallard/igor-throwaway-tests`, pull requests #58 to #77. In ten tries, a commit pushed just
      after a merge, or while GitHub was merging, left `headRefOid` at the merged head. In ten more, `headRefOid`
      showed the new commit within 1.6 seconds of a push to an open pull request. `design.md`, *Measured*,
      gives each result

## 2. The role setting

- [ ] 2.1 Add `workflow` to `ROLE_KEYS` and to the `Role` interface in `src/role.ts`, with
      `WORKFLOWS = ['one-phase', 'two-phase'] as const`
- [ ] 2.2 Parse it with override semantics, the merge kind *A role may opt into the two-phase workflow* names for it, the way `seat` is parsed in `src/role.ts`,
      defaulting to `one-phase`, and refuse other values naming the accepted ones
- [ ] 2.3 Show it in `role explain` with its provenance (`src/role.ts`). `role-config`'s
      requirement in force for that command covers every key, so this change adds no
      requirement or scenario for it
- [ ] 2.4 Tests: opt in, unset, override from base, unknown value refused, explained

## 3. Reading the artifact

- [ ] 3.1 Extend the `pr` fragment (`src/github-adapter.ts`) and `RawPr`
      (`src/github-adapter.ts`) with `headRefOid` and `latestOpinionatedReviews(first: 20)
      { nodes { author { login __typename } state submittedAt commit { oid } } }`
- [ ] 3.2 Carry the head, the decisive reviews, and each review's commit on `InFlight`
      (`src/adapter.ts`), set by `inFlightFrom` (`src/github-adapter.ts`)
- [ ] 3.3 `Candidate` carries one time: when the issue's title, body or labels last changed,
      whichever change is latest. Phase two's body uses it to say that the issue was edited
      after the approval (9.5, *Phase two rewrites the artifact's title and body*). Title and
      label changes are read from the issue's REST timeline, and body edits from GraphQL's
      `lastEditedAt`. Measured on 2026-12-05 (igor-throwaway-tests issue #29): REST's
      timeline and events record no edit of a body or a comment; only GraphQL's
      `userContentEdits`, `editor` and `lastEditedAt` show one. Do not count `userContentEdits` nodes to
      tell whether a body was edited: the oldest node is the original text
- [ ] 3.4 Measure the GraphQL cost of the discovery query that 3.1 extends, before and after
      3.1, on a real query. Record both figures in `design.md`, in this task's entry under
      *Open Questions*
- [ ] 3.5 A code-host read, only for an own open artifact on a two-phase role with a decisive
      review, of three things: the paths the pull request changes, which tell whether a
      specification holds other paths (the phase itself is read from the execution log, 13.25); the
      commits since each review, which tell whether each review is still current (only a
      two-parent merge of the base with no resolved conflict leaves it current); and the Igor's own replies on the artifact, each
      naming the review ids it answers in a fixed, machine-readable line that the loop writes,
      which gives "answered". No other post counts, and the loop strips any such line from the
      worker's text. Tell a merge with no resolved conflict by merging the commit's parents again
      (`git merge-tree --write-tree`) and comparing the result with the commit's tree.
      Measured 2026-12-05: the trees are equal for a clean merge and differ where a conflict
      was resolved
- [ ] 3.6 Tests against fixtures: current, superseded by a revision, not superseded by a
      merge, answered, not answered by an unrelated Igor post or someone else's comment,
      dismissed, comment-only, several authors
- [ ] 3.7 *An Igor's own artifact is work in flight by its author and branch*: add to
      `inFlightFrom` a match that counts an open pull request authored by the Igor's App on
      any branch whose name begins `<prefix>/<role>/<n>-`, where `<prefix>` is the one
      `branchFor` is called with (`igor` by default), for any role's name and the item's
      number, whether or not GitHub links the pull request to the issue. Issue #151 proposes that the adapter stop counting a pull
      request that only mentions the issue; if that is done, this match keeps the Igor's
      artifact counted. The
      match compares the name up to the hyphen after the number and nothing after it, because
      `branchFor` builds the rest from the item's title, which may change. So it needs no
      separate case for the branch ending in `-build`, on which phase two opens its artifact
      after a merged spec (10.2)
## 4. Authority

- [ ] 4.0 A review whose author's `__typename` is `Bot` has no authority, and is excluded
      before any permission read. It covers every Igor, since every Igor is a GitHub App
- [ ] 4.1 One permission read per distinct review author per cycle,
      `GET /repos/{repo}/collaborators/{login}/permission`, reading `user.permissions.push` and
      never the `permission` string. #141's code has this read, `mayWrite` in the tracker adapter
      (`src/adapter.ts`), and #140's reuses it: call that one, once per author and cycle. Build this
      after #141's code is on `main`
- [ ] 4.2 Authority is write access by task 4.1's `user.permissions.push`, and nothing else.
      Neither the store's `reviewers` (`src/config.ts`) nor a role's (`src/role.ts`) confers
      it; a role's `reviewers` only says whom to ask
- [ ] 4.3 A read that fails is no authority, for that author, for that cycle
- [ ] 4.4 Tests: writer, store reviewer without write (no authority), unreadable, admin (whose
      `permission` string is `admin` and not `write`), and a `Bot` author with write access

## 5. Deciding what to resume

- [ ] 5.1 A pure `actionableReview(candidate, as, authority)`, where `as` is the Igor's own App
      login, beside `staleOwnArtifact`
      (`src/predicate.ts`). It returns `revise`, `go` or nothing, following *An approving
      review from someone with authority is the go signal* and *A review stays current through
      merges of the base and is answered only by name*: an actionable change request outweighs an
      actionable approval
- [ ] 5.2 `universalSkip` (`src/predicate.ts`) admits an own phase-one artifact with an
      actionable review, alongside an own artifact that cannot merge; 11.1 admits one past phase
      one with a change request, and 13.15 one whose read is due
- [ ] 5.3 `planCycle` finds these by scanning every result, next to the catch-up scan
      (`src/loop.ts`). They go into a `toResume` list beside `toCatchUp`
      (`src/loop.ts`), carrying whether they are to be revised or implemented. An item that belongs in `toResume`, in `toCatchUp` or in the build of 10.2 goes there even where a
      mention that waits has a verdict for work on that item, though task 2.4 of #257's change has the
      cycle pass over the same item as discovery returned it (*A mention's verdict does not hold back a resume*, `work-triage`, with a
      test for its scenario). A conflicting
      artifact goes to `toCatchUp` first and is resumed on a later cycle
- [ ] 5.4 *A resumed item passes the stop gate and the deferral gate*, *A resumed item gets no
      triage call* and *A resumed item does not hold its source's watermark back*: put `toResume` through
      the stop gate and the deferral gate as `toCatchUp` goes (`src/loop.ts`), then through the
      lane. The lane's `age` constraint is not applied to a resumed item;
      every other lane constraint is. A resumed item does not hold its source's watermark back, not even after a build that ended without publishing,
      and no triage call is made for it. Change #242's adoption of a left claim to make none
      either where the item's next run is phase two on a fresh branch: it then takes the item through the gates and
      the lane as above, with #242's own step for a stop in place of the stop gate, and starts phase two under a fresh claim message where they pass, or gives the claim back
      with a comment where any of them holds the item back. Build that part after #242's code is on `main`
- [ ] 5.5 Record a resume decision with a stage of its own, `resume`, as `recordDecisions`
      records a catch-up with `stage: 'catch-up'` (`src/loop.ts`)
- [ ] 5.6 Tests: approved → resumed; approved while a draft → resumed; changes requested →
      resumed; awaiting review → skipped; an approval after phase two published → skipped; somebody else's → skipped;
      stopped, held by another party or excluded by the lane → not resumed; an item older than
      the lane's `age` constraint allows → resumed; approval found with
      the item's `updatedAt` untouched
- [ ] 5.7 *Only a handoff made since the artifact opened holds work on it* (`work-triage`): #141's code
      has a deferral gate, `dropDeferred`. Its caller hands it a function that says whether an item is
      deferred, which for `toCatchUp` is `catchUpStanding` (`src/answers.ts`). Hand it `catchUpStanding` for `toResume` (5.4) too, for the resume of a due
      read (13.15) and for a late finish on an open pull request (13.25), and write no second function.
      *A decisive review answers a handoff* (`work-triage`): in `catchUpStanding`, for the open artifact of a two-phase
      role, count the handoff as answered where a person whom 4.1 finds to have authority approved or requested
      changes after it. 3.1 reads those reviews, and leaves out any that was dismissed, so a dismissed one answers nothing. Do not ask whether the
      review is still current, or whether the Igor has replied to it
- [ ] 5.8 Tests for each scenario of *A decisive review answers a handoff*, *Only a handoff made since the artifact opened holds work on it* and *A two-phase reply on the pull request defers
      nothing* (all requirements of `work-triage`), and for the scenarios *A specification of one's own
      whose read is due is a candidate* and *A change request past phase one is a candidate* of
      *An own two-phase artifact with a review or a read waiting is not skipped as in flight*
- [ ] 5.9 *The phase rules bind only while the role's workflow is two-phase*: `planCycle`
      (`src/loop.ts`) passes the effective `workflow` of the Igor's role, as task 2.2 parses it
      (`src/role.ts`), to `actionableReview` (5.1). Unless the value is `two-phase`,
      `actionableReview` returns nothing. `universalSkip` (5.2) then lets no item through on
      account of a review, and the deferral lift of 5.7 never applies. Do not change
      `staleOwnArtifact` or the catch-up. Tests for each of that requirement's scenarios
- [ ] 5.10 *What answers the notice about a merged specification*
      (`work-triage`): the deferral gate (`src/loop.ts`) keeps an item deferred by the notice
      of task 10.3 until one of three things happens: a reply of "build" comes from a person whom task
      4.1's permission read finds to have write access (10.4), any person hands the item to the Igor as
      10.3 reads a hand-over, or a run of `igor run --claim` opens a pull request for the build. Before it opens one, that run
      works the item and lifts nothing.
      No other comment lifts that deferral, and no
      edit does except the label that hands the item over.
      Tests for each of the requirement's scenarios

## 6. Phase one

- [ ] 6.1 For a two-phase role, `workerSystemPrompt` (`src/execute.ts`) asks for an OpenSpec
      change under `openspec/changes/` in the trusted channel: proposal, design, spec deltas,
      tasks, and nothing outside that path
- [ ] 6.2 *Phase one publishes a specification and nothing else*, *Phase one keeps
      worker-user's stops on a path it drops* and *A phase-one run that lost its claim commits
      only the specification*: in `src/execute.ts`, filter the result of `carried(changed)`
      (`src/worktree.ts`) to the specification path, as a second filter after the carry rule;
      each dropped path becomes a `Refusal`, named where *Phase one names each change it does
      not carry* (`task-execution`) says. #175's path checks run on every changed path
      before this filter, and so does #137's staging, which marks a path git cannot store as unreadable. #120's
      `publishing` step stops the run on an unreadable path, so the filter keeps every entry that
      `changes()` marks unreadable and passes it on, after a lost claim too. Test
      each scenario of those requirements, of *Phase one names each change it does not carry*,
      and of the scenario *Catching up a spec carries the base's own changes*
- [ ] 6.3 Nothing left after the filter is a handoff naming what was dropped, and not
      `nothing-to-do`
- [ ] 6.4 A non-closing reference on `Tracker` beside `linkage` (`src/adapter.ts`). GitHub's
      is `Answers #n` (`src/github-adapter.ts`). `workerPrompt` (`src/execute.ts`) shows
      the worker the non-closing form at phase one
- [ ] 6.5 `prBody` (`src/execute.ts`) at phase one opens with the first text of task 14.2.
      Where paths were dropped, the second text of 14.2 follows, then the dropped paths, one to
      a line, each as a code span whose delimiter is longer than any run of backticks in the
      path. Then come the non-closing reference of 6.4 and the excerpt of the run's transcript.
      Strip every closing keyword from the excerpt, for the item or for any other issue,
      leaving the issue's number, and not only the linkage
      line (`stripLinkage`, `src/execute.ts`)
- [ ] 6.6 The call to `codeHost.produce` in `src/execute.ts` builds the pull request's title as the specification
      marker of task 14.1 followed by the issue's title, and writes the commit message from the
      issue's title as it does for any role. In both it first strips from the issue's title every closing keyword,
      for the item or for any other issue, leaving the issue's number
- [ ] 6.7 Phase one releases the claim as any finished run does (`complete` in
      `src/execute.ts`), leaving the item open
- [ ] 6.8 Tests for each scenario in *Phase one publishes a specification and nothing else*, *A
      phase one with nothing to publish hands off*, *Phase one ends with a release, not a
      completion* and *A phase-one artifact says it is a specification and closes nothing*, the
      last including a `Fixes #n` in the transcript and a closing keyword in the item's title
- [ ] 6.9 *A decision record counts as a path under the specification path*: three pieces of
      code each treat `openspec/specs/<capability>/decisions.md` as a path under
      `openspec/changes/`, and no other path under `openspec/specs/`: the filter of 6.2, the
      read in 3.5 of the paths a pull request changes, which tells whether a specification
      holds other paths, and the check in
      9.4 that decides whether phase two implemented anything. Tests for each of that
      requirement's scenarios

## 7. Committing onto an existing branch

- [ ] 7.1 A `CodeHost` operation for a one-parent commit on an artifact's branch, laid over its
      head (`src/adapter.ts`), built on `commitOnBranch` (`src/github.ts`)
- [ ] 7.2 A `CodeHost` operation that edits a pull request's title and body
      (`PATCH /repos/{repo}/pulls/{n}`), beside `openPullRequest` (`src/github.ts`). The new operation
      passes the title and body, where #217 is on `main`, through #217's `redact`, as `openPullRequest` does, with a test
      like #217's tests for each posting path
- [ ] 7.3 Re-request review from named people through `requestReviewers` (`src/github.ts`),
      and build *A person the code host refuses to ask is listed as refused*, with tests for
      its scenarios, a 502 that lists nobody as refused among them.
      The run requests each login in a call of its own, so that a refusal names one person. A
      request the code host answers with a 4xx refusal, other than the 408, 429 and rate-limit
      403 that 13.38 counts as no answer, still counts as made, so no later cycle
      repeats it, since the host would refuse it again, as it refuses a person who cannot
      review; a call that gets no answer in 13.38's sense counts as not made. The run adds each
      login so refused to a row of its run record, which 13.25 reads. Where pull
      request #205, which makes this `requestReviewers` return the host's reason for a
      refusal, is on `main`, that reason goes in the cycle's report. This task needs
      the host's status to tell a refusal from no answer, but `requestReviewers` on `main`
      swallows every error and #205's returns only a message. So whichever of the two this
      task builds on returns the status as well: `GhError.status`, or none where no answer came
- [ ] 7.4 Tests, including that neither operation creates a branch
## 8. Revising on a change request

- [ ] 8.1 A `resumeItem` beside `catchUpItem` (`src/loop.ts`). It claims through `runItem`
      (`src/loop.ts`) with a `resume` option on `ExecuteOptions`, next to `catchUp`
      (`src/execute.ts`). It provisions at the artifact's branch and publishes through 7.1,
      never through `produce`
- [ ] 8.2 The worker is given the review body and inline comments inside the untrusted-data
      delimiters, and phase one's filter applies. Its prompts also hold what 9.2 gives
      on an earlier "no": the changed sentence of the system prompt, and the line that names a
      change request
- [ ] 8.3 After a commit: reply on the pull request naming the change requests answered and
      saying what changed, request review as 13.25 has it, and release
- [ ] 8.4 With nothing to commit: a reply on the pull request naming the change requests it
      answers, and only those, saying why (the reply is what marks them answered), and a release
      that does not defer the item (`graceful-handoff`'s *A two-phase run with nothing to publish
      hands off on its pull request*)
- [ ] 8.5 Call `resumeItem` wherever `catchUpItem` is called: once in `serve` (`src/serve.ts`),
      and at both `catchUpItem` calls inside the `run` command in `src/cli.ts`
- [ ] 8.6 Tests, including that a revision which changes nothing is not retried on the next
      cycle
- [ ] 8.7 *A phase-one revision rewrites the artifact's body*: in 8.3, between the commit and
      the reply, and before the release, build a new body with `prBody` as 6.5 does and replace
      the pull request's body through the operation of 7.2. The excerpt is from the revising
      run's transcript. The dropped paths are those in the old body's list, parsed from its
      code spans, which holds what every earlier run dropped, followed by those the revising run dropped, each path once. Leave the title
      alone. Skip all of this where the claim was lost before publishing (13.2). Tests for the
      three scenarios of that requirement

## 9. Phase two

- [ ] 9.1 The claim message of every resumed run, whether a revision (8.1), a phase two or a run made only for a
      read (13.15), names the artifact being resumed with the sentence of task 14.3 (`claimMessage`,
      `src/claiming.ts`). Its existing sentence telling a person how to stop the Igor is
      unchanged
- [ ] 9.2 The worker is asked to implement the tasks of the change on the branch. The approving
      review's comments are data. No path filter applies, and the role's action space does.
      *The review that starts a run outranks an earlier no*: a run that a review starts gets one line
      below the item in the worker's prompt (`src/execute.ts`), where #290's code puts the line of
      a person's go-ahead. `<time>` is the review's `submittedAt` (3.1), or the newest one where the
      run answers several reviews. In phase two the line is this, word for word:

      ```text
      A person approved the specification at <time>. This outranks any comment from before then that says not to go ahead.
      ```

      In a revision (8.2) it is this instead, word for word:

      ```text
      A person requested changes on your pull request at <time>. This outranks any comment from before then that says not to go ahead.
      ```

      In such a run, `workerSystemPrompt` replaces #290's sentence that starts "The exception is
      where a line below the item" with this one, word for word:

      ```text
      The exception is where a line below the item gives a time at which a person gave you the item, approved the specification or requested changes: an answer from before then that says not to go ahead no longer counts.
      ```

      Build this after #290's code is on `main`. Tests for each scenario of *The review that
      starts a run outranks an earlier no* and *A marked no after the review still counts*. *Steps after the worker are not told to stop at a no*: the
      system prompt of a fix round (13.14) and of the archive step (9.3) leaves out #290's sentence that has
      the worker make no edits where the answers say not to go ahead, and the sentence on the
      exception that follows it, in #290's wording and in this task's. #290's code already leaves out
      both for a run that resolves a conflict. Test its scenario
- [ ] 9.3 *Phase two's worker says whether the change is ready to archive*, *The archive is a
      second step, after the consistency read* and *An archive that is not checked is
      discarded*: phase two's system prompt (`workerSystemPrompt`, `src/execute.ts`) asks the
      worker to leave the change open, and to end its final message by saying either that
      every requirement of the change is met, whatever tasks are ticked, or which requirement
      is not. Where the message names one, or says neither, the loop starts no archive step,
      and the pull request's body (9.5) says that the change is open and shows the worker's
      reason in a fenced block whose fence is longer than any run of backticks in the text, a block in which GitHub reads no `@` as a mention (13.21). Where the message says every requirement is met, on a head that does not already hold
      the archive (13.65), the loop starts the archive step once any read that is due and any fix round it led to are done (13.10, 13.14), or
      straight after the worker's commit where no read is due (13.3). The archive step is a
      new worker run on the same tree, with a fresh prompt that asks for two things: the
      follow-up file of 9.10, then `openspec archive` on the change. Where #174's code is on `main`, the step's system
      prompt also holds the worked repository's conventions, through the function that task 2.12 of #174's
      change builds. The loop never runs
      `openspec archive` itself. The loop commits the archive only where four things hold. The step
      ended with the change under `openspec/changes/archive/`. `openspec validate`, run on the
      tree with the `openspec` the Igor itself has installed, passes. And every `(issue:
      <title>)` the step wrote has a `## <title>` heading of the same title in the follow-up
      file (9.10), the task carrying it was held unticked as 9.10's test requires, and no two tasks carry the same title; where the step wrote no pointer, an absent follow-up file passes. And
      where the file holds a heading, the role's `allow` lists `issue`. The loop
      checks all four before it files any issue, and puts the commit after the read's commit.
      Where one does not hold, the loop resets the tree to the branch's head as it was when the
      step began, and the pull request's body (9.5) gives the reason, and names each task whose
      pointer had no heading or shared its title with another task's. *The archive step is budgeted and confined to `openspec/`*:
      the step and the read after the archive go through the budget gate as calls admitted
      with the run before them (13.38). Where the gate refuses the
      archive step, or it is cut off, 13.37 governs it as any step. Where it changed a path outside `openspec/`, the loop
      commits nothing from the step, resets the tree as above, and has the body name each such
      path
- [ ] 9.10 *Work a change leaves undone becomes an issue before the archive*: phase two's
      archive step's prompt (9.3) asks the worker, before it archives, to write `follow-up-issues.md` in
      the run's outbox (the directory #175's *A declaration is read only from the run's own outbox* reads declarations from, though this file is no declaration), with a `## <title>` heading and a body for each unticked task it
      wants carried on, to tick each such task with `(issue: <title>)` appended, and to delete
      each unticked task it judges no longer needed. The file is outside the tree, so it is never committed. No issue is filed where the worker did not
      archive, where `openspec validate` failed (9.3), or where the role's `allow` does not
      list `issue` and the file holds an entry (*Follow-up issues are filed only where the
      role allows opening an issue*). In each of those cases the change is published open,
      each task ticked with `(issue: <title>)` loses its tick and that pointer, and in the
      last case the body lists each entry's title. The word `issue` in `allow` is the action
      #257 adds; build this task after #257's code is on `main`. Where none of those cases
      holds, the loop lists in 13.25's record
      one issue for each heading whose title a ticked task carries, where `tasks.md` held that task (matched by its task number)
      unticked at two commits: the one this run's archive step began on, and the one the artifact's first phase two
      started on. That first phase two is the earliest whose record's commit has landed, and its record names its
      starting commit; where no phase two has landed, it is this run. After the push the loop
      files each listed issue through the tracker adapter and replaces that task's `(issue:
      <title>)` in the archived `tasks.md` with the issue's link, in a commit of the loop's own,
      which it pushes and then logs. The row it logs in the record names this link commit. Where a task's pointer names a
      heading that fails that test, the archive is discarded as in 9.3 and the body names the
      task. A heading no task carries is left unfiled and named in the body. This serves *A follow-up issue is filed for a task,
      after the archive is checked* and *A follow-up issue is filed only for a task the approved
      specification held*. For *A follow-up issue notifies nobody and is filed
      once* and *Each follow-up issue a run record lists is filed exactly once*, the loop opens each issue through the tracker adapter's `createIssue`, under which no `@` notifies
      anybody (`surface-adapter`'s *A tracker adapter opens an issue*), and ends
      each issue's body with the non-closing reference to the item (6.4). Just
      before filing, the loop logs a row of 13.25's record kind, naming the record's commit, the task's
      number and a random identifier, puts that identifier in the issue's body as #257's code does, and just
      after logs a row with the issue's URL; where that first row cannot be written, it files nothing.
      Where a late finish finds the first row and not the second, it calls the function with which
      #257's filing looks for an issue it may already have opened.
      That function waits until an issue filed at that moment would be listed, then lists the issues
      the App opened. The late finish logs the URL of the one that carries the identifier, or files
      the issue where none does, as *A late finish files a follow-up issue from the pushed tasks* has
      it: titled by the `(issue: <title>)` of the task whose number the record gives, read from the archived
      `tasks.md` at the record's commit, with 14.25's body.
      The link commit follows the last filing. Where `createIssue` fails, the run makes its other
      writes but requests no review, and a later cycle's late finish (13.25) files the issue,
      pushes the link commit and requests review
- [ ] 9.11 Tests for each scenario of the requirements that 9.3 and 9.10 name
- [ ] 9.4 Where nothing outside `openspec/changes/` differs between the worker's tree and the
      head the run started on, so that files a person pushed count for nothing, the run makes
      no commit, leaves the title and body unchanged, and, before its reply, logs a 13.25 record
      naming that head, no push and nobody to ask; where that write fails, it posts nothing,
      releases its claim and counts as failed in the cycle's report. Otherwise it replies on the
      pull request naming the review it answers, and releases; the reply is its handoff, and,
      unlike a handoff on the item, defers nothing
      (`graceful-handoff`'s *A two-phase run with nothing to publish hands off on its pull
      request*)
- [ ] 9.5 *Phase two rewrites the artifact's title and body*: after the commit and any read that is due (13.3), drop the specification marker from
      the title and rewrite the body to describe the code and the spec, with `linkage`. Every check of
      an artifact's phase in this change uses 13.25's phase test. Note a change to the item's title, body or labels after the approval
      (3.3). Request review as 13.25 has it, and release
- [ ] 9.6 The budget gate is consulted exactly as `runItem` does. No seat means no claim, and
      the item is not deferred
- [ ] 9.7 Tests for each scenario of the requirements that 9.2, 9.4 and 9.5 build: *Phase two
      implements on the same branch*, *Phase two rewrites the artifact's title
      and body*, *A phase two that implements nothing hands off* and *A phase two that implements
      nothing replies only once its record is logged*
- [ ] 9.8 *A change request after the archive is answered where the requirements now sit*: where
      the change's directory is under `openspec/changes/archive/` on the artifact's branch, the
      Igor's prompt for a revision tells the worker that the change's requirements now sit in
      `openspec/specs/`
- [ ] 9.9 Tests for each scenario of the requirement that 9.8 names

## 10. Closed and merged specifications

- [ ] 10.1 A test that a closed phase-one artifact is never resumed, whatever reviews it carries
- [ ] 10.2 *A spec pull request merged with its approval is built unasked*: when the Igor finds
      its own merged phase-one artifact on the timeline that `inFlightFrom` already walks, it
      starts no second phase one. Change that walk to read every page of the issue's
      timeline, for every item. The code now on the `main` branch reads only the first 20
      cross-reference and connected events, so, once this change is built, an artifact further down would be missed and a second
      phase one would start. The Igor
      then reads the artifact's reviews as they stood at the merge,
      using the part of task 3.5's read that tells whether each review is current and whether
      it is unanswered. Where
      the artifact carried an actionable approval, the next run is phase two on a fresh branch
      from the merged artifact's base branch, named as `branchFor`'s result for the item with `-build`
      added at the end, implementing the merged change's tasks, and no notice is posted
- [ ] 10.3 *A spec pull request merged without an approval defers its item* and *A hand-over
      is the go for a spec merged unapproved*: where the merged artifact carried no actionable
      approval, read the item's holder field as `work-claiming`'s hand-over check reads it,
      and read who made the hand-over, and when, from the item's timeline. Do not check whether
      that person has write access. Where the field names the Igor, a person put it there, and
      the timeline dates the hand-over after the artifact's merge (before the Igor's notice or after it),
      the Igor posts no notice from then on, and the item is no longer deferred: the next run is phase two on the fresh `-build` branch that 10.2 describes,
      implementing the merged change's tasks. Where the artifact carried no actionable
      approval, look for such a hand-over (a label older than the merge does not count) and for a reply that
      starts the build (10.4). Where there is neither, defer the item and post the notice of task
      14.4. Reuse #141's code for deferring and commenting, and build this after that code is on `main`.
      *The merged-spec notice takes no claim and can be held back* and *The merged-spec notice waits while a condition stops the role*: post
      the notice without a claim. Before posting, read the item, its pull requests and its comments
      again, as task 1.5 of #141's change does, and make the same
      checks that tasks 1.2 and 1.3 of #141's change make before #141's question. Those look for a
      stop, another holder, somebody else's open pull request, and a budget gate that names no
      seat. Look also for an open condition that stops the role, as #141's code does for its *The question waits while a condition
      stops the role*. Where one of these holds the notice back, the item is not worked either. The role's lane
      does not hold the notice back. The loop writes a fixed, machine-readable line in the
      notice, the second block of 14.4, which names the merged pull request. Before posting, look for that line, holding this
      pull request's `<owner>/<repo>#<number>`, among the item's comments authored by this
      Igor's own App account. Where it is found, post no second notice; the item is still
      deferred. A line that names another pull request does not count. This check and 10.4's test of a reply build *A reply of "build" answers the
      newest notice before it*. So that text a worker wrote cannot carry the line, remove it, whatever pull request it names, from every other
      text the Igor posts on an item or a pull request, as task 3.5 removes the line that
      marks a review answered
- [ ] 10.4 *A writer's reply of "build" starts the build of a spec merged unapproved*,
      *Which reply says "build"* and
      *Neither a stop nor an edit restarts an item whose spec merged unapproved*: a comment posted on
      the item after the notice starts the build only where it says "build" and its author is not a `Bot`
      account and has write access, read by the permission read of task 4.1. Of the notices this Igor posted earlier than the comment, take the
      newest: the comment counts only where that notice's hidden line names the merged pull request. To tell that it says
      "build", add a function beside `isStop` (`src/signals.ts`) that tests a pattern built by the `verb`
      helper there, which already reads the word in emphasis or alone in a code span. `isStop` and
      `isGoAhead` use that helper too, and what they read must not change. So give the helper an option that only
      the new function turns on. With it, quotation marks around the word are ignored, and the word
      in a code span is accepted whatever text comes after the span. The new function looks only for the word at the
      comment's opening. A name after "build"
      makes no difference, so "build @igor-backend" counts for every Igor that posted the notice. `isStop`
      differs there: it reads a name after "stop" to see which Igor the stop is for. A comment that opens with a mention, of
      this Igor or of anyone else, does not say "build". Read each comment's text as the cycle finds it. A comment that starts the build makes the
      next run phase two, on a fresh branch from the merged artifact's base branch, implementing
      the merged change's tasks. A comment that `work-claiming`'s stop check reads as a stop is
      left to that check, which stops the item, and is never counted as a reply of "build".
      An edit to the item's title or body starts nothing. A label edit starts
      the build only where it is the hand-over that 10.3 reads. Any other comment leaves the
      item deferred with no triage call, with two exceptions. An answer to a later handoff on the item is read
      as 10.6 has it. A comment that mentions the Igor goes to
      the code that answers mentions, which starts no work for it while 13.74's hold lasts. Where a comment says "build" and mentions
      the Igor after the word, the reply starts the build, and that code answers the mention without 14.29's text, since the reply ended the hold.

      *`igor run --claim` is the go for a spec merged
      unapproved*: a run of `igor run --claim` on the item is phase two, and its claim answers
      nothing, as #141's *`igor run --claim` works a deferred item* has it. While that run is at
      work, post no notice: use the check that #141's change builds for its *No question while the
      Igor's own run is at work*
- [ ] 10.5 Tests for each scenario of the requirements that 10.2 to 10.4 name, and for
      the scenario *A review on a merged artifact is judged as it stood at the merge*
- [ ] 10.6 *A phase two on a fresh branch that implements nothing hands off on the item*: where
      phase two on the fresh `-build` branch ends with nothing outside `openspec/changes/`
      changed, open no pull request, post a handoff on the item saying that nothing was
      implemented, release the claim, and make the record `work-triage` keeps for a handed-back
      item. That record holds back each way phase two starts on that branch (10.2, 10.3 and
      10.4) until the handoff is answered
- [ ] 10.7 Tests for the scenario of the requirement that 10.6 names
- [ ] 10.8 *The Igor finds a merged specification's item on the tracker* and
      *A merged specification's item is a waiting item*: extend the search that task 1.5
      of #141's change builds, and add no second one. Build this after #141's code is on `main`.
      - **Which results count.** #141's code keeps an item on which a pull request of the role's was
        closed unmerged and none of the role's was merged after the newest such close. Add a second filter on
        everything the search returned: while the role's effective `workflow` is `two-phase`, keep also each item whose
        newest pull request of the role is a merged specification. The rest of task 1.5 then holds
        for these items as for the others, save what the last bullet below says, and save
        the read that #141's code makes just before a claim. That code claims only where the read finds that
        somebody has answered the newest close. An item that only the second filter keeps has no close that still
        waits for an answer, so for it the read checks instead whether 10.2 to 10.4 and 10.6 still
        call for the build. Both filters keep an item where an older pull request of the role's was closed unmerged after
        the merge. Claim that one only where the read finds the close answered and the build still called for, since an
        unanswered close holds the item at the deferral gate (5.4).
      - **What a merged specification is.** Task 13.25 builds both tests used here, and both use the
        run records the cycle has already read. The first says whether a commit that a run record
        names has reached the pull request. Pass over a merged pull request that no such commit
        reached. Only one-phase runs worked on that one, because a two-phase run records its commit
        before it pushes, and a one-phase run records none. The second gives the phase. Pass over a pull request past
        phase one, since it is an implementation. The first test asks the code host nothing where the
        log already holds a row saying that a commit has reached that pull request.
      - **Each cycle.** Offer these items whatever the watermark says, as #141's code offers an
        item whose close the Igor has not asked about. Offer them also while the notice or a handoff waits for an answer: 10.2 to 10.4
        and 10.6 tell whether something calls for the build. Store nothing about the merge
- [ ] 10.9 Tests for each scenario of the requirements that 10.8 names. Test also that the search
      makes no request to classify a merged pull request on which the log already says a record's
      commit has landed
- [ ] 10.10 *What could not be read about a merged specification starts nothing*: where a read that 10.2 to
      10.4 or 10.8 needs fails (the run records, the at-work file, the item, its comments, its timeline, the merged pull
      request with its reviews, or a commenter's permission) and what was read does not already settle
      whether to build or to post the notice, post nothing and start nothing. 10.8 offers the item
      again in the next cycle. Tests for each scenario of that requirement

## 11. Phase-two change requests

- [ ] 11.1 `actionableReview` applies past phase one too, returning `revise-implementation` for
      a change request only, and `universalSkip` admits it
- [ ] 11.2 Revise without the filter, then update the title and body
- [ ] 11.3 Tests

## 12. Documentation

- [ ] 12.1 `README.md`: a paragraph after "An Igor does not forget a pull request once it has
      opened one" (`README.md`) on the two phases, and `workflow` in the Roles list
      (`README.md`)
- [ ] 12.2 `docs/architecture.md` §5.0.4: the exceptions to the in-flight skip, and why the
      phase is read from the run records and the commits the pull request has held (13.25's phase test). In §5.4, where "authorized" is defined, add that a role's
      `reviewers` say whom to ask, and that a `Bot` account's review, another Igor's included, has no authority
- [ ] 12.3 `docs/architecture.md`, the passage on how a tracker and a code host are linked
      ("GitHub Issues reads `Closes #123` in a pull request body"): add that a two-phase
      role's specification pull request refers to its issue with `Answers #123`, which
      closes nothing, and that phase two's rewritten body of that pull request (or the body
      of the `-build` pull request) carries `Closes #123`
- [ ] 12.4 `docs/seats.md`, wherever it tells a seat's owner how much of a window an Igor
      leaves them (`(1 − reserve)` on `main`; under #143 and #171, the part of the window their rewrites of
      that page say an Igor leaves the owner), and `docs/architecture.md` §6.5 and §6.5.1, where they say a person's reserve is
      never spent, that a role may never consume more than its share, and that the reserve is
      checked first: add that a read's fix round, the archive step, the read after either and a
      step's calls before a push may spend past a reserve and the role's `budget_share`: the fix round and the read
      after it on the seat of the read before the fix round, the archive step and the read after
      it on the seat of the call before each, and a step's calls on the seat of the
      last read, fix round, archive step or worker before the step, as `two-phase-workflow`'s *A call admitted with the run before it may spend into the
      reserve* has it

- [ ] 12.5 `docs/architecture.md` §6.4 and §5.0.2: add to §6.4 that where the budget refuses a
      two-phase run's read, fix round, archive step or other step after its worker, the run waits in its process
      for at most an hour, and otherwise ends without publishing: it releases its claim with no handoff, and a later run,
      by any process serving the role, starts the item over. A run refused
      for a cause that needs a person ends at once instead, whichever step was refused, and posts the handoff
      that cause requires; the text cites `two-phase-workflow`'s
      *The cause table decides how a run goes on* rather than repeating its rows. Write the
      release with no handoff as the exception to §6.4's rule that exhaustion produces a posted
      state-of-work. In §5.0.2, which says correctness never depends on state, add that a
      two-phase run takes every step up to its push in the process that started it and keeps
      what it holds back in that process's memory. Add the run records on the state branch as a second
      exception to §5.0.2, beside the serving record that #242's task 8.3 adds there. Two facts make the run records an exception: read with the commits the pull request has held, they give
      each artifact's phase; and the run logs 13.25's record, naming each write it will make and holding no text,
      before its push, so that a later cycle can make, in fixed words, each write a run killed after its push left (a late
      finish); a failed write of the record stops the push, so no push goes without one. A late finish and a read-due
      resume are acts of their own that take up no run. Add the at-work file as a third exception: it keeps two runs of a role off one item, and
      a file that is lost would let a second run in
- [ ] 12.6 `docs/deployment.md`, in the table of symptoms: the row "an item was claimed and nothing
      happened" says that every path that holds a claim posts before releasing. Keep the causes that other
      changes have added to the row before this task is built, such as #242's (its task 8.4), replace what the row still says
      of every path, and add this cause, which may be reworded:

      ```text
      A run of a role with `workflow: two-phase` that ends before it could publish can give its claim back without a comment, and a later run starts the item over. Where the cause was a spent seat, it clears by itself. Where the cause was that spec-check's script or `openspec` is missing, somebody has to install the missing one; after a few such runs, `igor conditions` lists a condition that says so.
      ```

- [ ] 12.7 `docs/architecture.md` §6.7.2, the paragraph that opens "Age is the only safe signal": it
      says that the sweep's threshold sits above the longest a tree can be in use. Say that a
      two-phase run can use one tree for longer than that, through several model steps and up to an hour's
      wait, and that it renews the tree's age before each step and through the wait (13.62), so the threshold
      only has to sit above the longest time between two renewals
- [ ] 12.8 `docs/deployment.md`: replace the sentence of #242's task 8.2 that begins "Do not point `igor run`" with the text below, which may be
      reworded. Build this after #242's docs are on `main`

      ```text
      Do not point `igor run` at a one-phase role a process serves: the two claim with the same label and cannot tell their claims apart. A two-phase role's runs keep off each other's items through the at-work file on the state branch.
      ```

## 13. Hand-over, lost claims and review requests

- [ ] 13.1 A resumed revision or phase two claims as a catch-up does when a person's holder entry
      names the Igor, and its release leaves that entry in place. *A hand-over during an open
      two-phase artifact is told what a close does*: in place of the wait comment, post one
      comment on a hand-over made while the Igor's own two-phase artifact is open, naming the
      artifact and saying only what #141 adds to the wait comment, that a close without merging
      is asked about rather than started again: through #141's code where #141 is on `main`, else built here with #141's
      wording. Tests for its scenario
- [ ] 13.2 *A claim lost during a revision or phase two commits onto the open artifact*
      (`task-execution`): commit what exists onto the branch, request no review, leave a message
      on the item naming what exists, and leave the title, body and draft state alone, save the
      body's opening line after a phase two. *Unreviewed phase-two work stops the body promising a build*: a phase two that lost its claim puts 14.21's line in place of the first text of 14.2, or
      first in the body where that text is gone, before it posts its message. Where `changes()`
      marks an entry unreadable, #120's code has the run publish nothing: it makes no commit, logs no run
      record (13.25), and its message names the path. *The message a lost claim
      leaves on a two-phase item defers it*: the message gets the deferral record of 10.6. Where
      phase two runs on a fresh `-build` branch with no pull request open, this task gives way
      to `task-execution`'s *Work finished before a claim is lost is offered, not discarded*.
      *Just before its push a run checks its pull request and logs its record* and *A run owes each
      write a requirement gives it*: a run of any kind that lost its claim goes through 13.25's
      check and record before it pushes, onto its open pull request or as a draft. Its record lists the
      message, 14.21's line for a phase two on an open pull request, the reply of 14.30 where a mention on the pull
      request started the run, and the follow-up issues and link
      commit of an archive the commit holds, and names nobody to ask. Where the check or the record's
      write fails, the run pushes nothing, its message says that nothing was published, and the cycle's
      report counts the run as failed. After its push the run makes the line, the message and the reply; 13.25's
      late finish files the issues once the message is answered or the pull request is merged. *A phase two that lost its claim with
      nothing built commits nothing*: where 9.4's test finds nothing implemented, that run makes no commit,
      record or reply, and its message says that nothing was implemented. Tests for each scenario of those requirements
- [ ] 13.3 *Each review request follows a consistency read* and *A change its last read still covers
      gets no new read*: before each review request (phase one, each revision, phase two), run
      `scripts/spec_check.py sign --read subagent`, from the Igor's own installation of
      the spec-check skill and with 13.10's guards, on the tree. Run before a read, the command
      writes nothing and records no read: the value it prints names
      each thing a read must still cover, or says `no read due`. That is its output where
      something is staged. With nothing staged and no read due, as on a pushed branch, it
      prints no value and exits 1, saying `nothing waits for its consistency read` on
      stderr; the loop takes that message to mean no read is due, an exit with status 2, which the script gives where it could not start its checks at all, as 13.11's script that cannot run, and any other exit
      without a value as an error in the change. Where no read is due, the loop
      starts no read, adds no commit, and may request review; otherwise review is requested
      only after each read is recorded. Task 13.28 runs the reads due after the archive
- [ ] 13.4 A non-closing reference in each tracker adapter's `Tracker` implementation
      (`surface-adapter`, 6.4),
      with a test for the scenario *A non-closing reference closes nothing*
- [ ] 13.5 Tests for every scenario of *An artifact is at phase one until phase two has published on
      it* and *A specification that holds other paths is still a specification* (the execution log gives
      the phase, 13.25, and 3.5's changed paths tell whether other paths are held), *An item's
      first run is one with no artifact of the Igor's open or merged*, *A resumed
      run commits onto the artifact's head* and *Each review request follows a consistency read*,
      and of the requirements this change adds to `work-claiming`, `task-execution` and
      `graceful-handoff`. Task 5.8 tests those it adds to `work-triage`
- [ ] 13.6 Tests for every scenario of *An Igor's own artifact is work in flight by its author
      and branch* (`surface-adapter`)
- [ ] 13.7 Write a dropped path's name as code wherever the Igor posts it: in the handoff and
      any other message on the item and in replies on the pull request, as well as in the body.
      Cover a name holding a backtick or a line break
- [ ] 13.8 Where task 1.2 measures something other than its entry under
      `design.md`'s *Open Questions* assumes, rewrite each requirement that rests on that fact
      to the fallback the entry gives, before building on it. Task 3.4's figures change no
      requirement by themselves
- [x] 13.9 Measure the permission endpoint's `permission` string and `user.permissions.push`
      for an admin. Measured 2026-12-05 on `adamstallard/igor`: the string is `admin` and
      `push` is true. A maintainer's string is not measured, and nothing is built on it. The
      rule that rests on this is `surface-adapter`'s *A tracker adapter reads whether a party
      may write to a repository*, which #141 adds, along with the rule's entry in
      `openspec/specs/surface-adapter/decisions.md`
- [ ] 13.10 *The loop starts a separate run for the consistency read*: the loop commits the
      worker's work in the run's tree, pushes nothing yet and requests no review; the run's one
      push follows its last read (13.16). Where a read is due (13.3), it then starts a run whose
      only instructions are spec-check's consistency read of the change, told to report and edit
      nothing, on the committed tree. After the last read before the push (the second where
      13.14's fix round ran, otherwise the first), the loop stages the tree in a git index of its
      own and, once #175's check that no changed path lies beneath a link has passed the tree,
      runs `scripts/spec_check.py sign`. So that nothing a worker wrote can forge the value, the
      script is the one in the Igor's own installation of the spec-check skill, never a copy
      in the tree; and git is run with `GIT_DIR` set to a repository the loop keeps outside
      the worker's tree, through the function #175 builds for running git on a worker's
      tree, so that no hook or
      setting from the worker's tree takes part. The loop puts the printed `Spec-check:` value as a
      trailer on a commit of its own, after the worker's commit. That commit holds only what
      the fix round changed, or is empty
- [ ] 13.11 *A read that could not be made is retried by a new run*,
      *The handoff about an error in the change names it and quotes no file*
      and *Work whose read found an error in the change waits for a person, unreviewed*: in
      both cases the loop resets the tree to the worker's commit, adds no read commit and
      requests no review. After an error in the change, a phase two whose pull request is open
      puts 14.21's line in the body as 13.2 does, listed in its 13.25 record with the handoff, the one
      change this task makes to an open pull request's body. With no pull request open, the record lists
      no write, and the run pushes and then posts the handoff itself. Where the read's run ends without its findings (where #216's code is on `main` and flags the item's run for that, #216's
      rules for a flagged run apply instead), for a cause other than the budget (13.15) or a cut-off
      from outside (13.70), or the script cannot run, the run ends without publishing (13.59): it
      pushes nothing, posts and defers nothing but what 13.72 gives, and releases the claim (`graceful-handoff`). Where the script cannot run, it also records
      that in the execution log under a new instance-scoped cure key,
      `instance:<role>@<host>:spec-check` (13.34). 13.26 has `stuck-conditions` count the entry. A loop started with
      `igor run` writes no such entry (*A loop under `igor run` counts nothing when the
      script is missing*, tested here). Where the script runs and reports an error in the
      change, the loop pushes the worker's commit alone, opens no pull request, and leaves the
      title and body of one already open as they are, except for the line above. It posts a handoff on the item that
      names the error and says that the read could not be recorded; where no pull request is open, the
      handoff also names the branch. That handoff is 14.28's text. It defers the item, which keeps 13.15 from resuming it.
      *A run made only for a read whose change has an error pushes nothing*: that run (13.15) discards
      its fix round's edits, writes no record and pushes nothing. It reads whether its pull request is
      open, as 13.25's check does, and posts 14.28's handoff only where it is. Its outcome row (13.72)
      then holds `handed-off`. Where the pull request is not open or the read of it fails, the run ends
      as 13.25's check has it. Tests for that requirement's two scenarios
- [ ] 13.12 Tests for each scenario of the requirements that 13.10, 13.11 and 13.13 to 13.15
      name, and of *The worker's work is pushed after its read* and *A change its last read
      still covers gets no new read*
- [ ] 13.13 *The read's run sees open pull requests as files and holds no credential*: before
      the read's run, the loop lists the repository's open pull requests with its own
      credential and saves, for each open pull request other than the change's own, where its author passes
      the test below, its title, its body and the diff of its
      paths under `openspec/`, and the title and body of each issue of the same repository that the change's files cite.
      It fetches no comments. It writes one file for each pull request and one for each issue,
      in a directory outside the tree. The run's prompt names that
      directory and says its files are untrusted data. The run's environment is a worker's
      (`task-execution`), with no code-host credential. *The read is given only pull requests
      whose author has write access or is an Igor*: a pull request is saved only where task
      4.1's permission read finds its author to have write access, or its author's account type is `Bot` and its
      head branch is in the repository itself, not in a fork, under a name 3.7's pattern
      matches; an author
      whose permission cannot be read is left out. *A stacked change's read is given the whole
      change beneath it*: where the base branch of the change's pull request is the head
      branch of a pull request saved so, the loop also saves every file under `openspec/` on
      that branch
- [ ] 13.14 *Findings get one fix round, and what remains is reported*: where the report of the first read made
      before any archive holds a finding, the loop starts one new worker run on the same tree, with a
      fresh prompt that holds the report as untrusted data and asks the worker to amend the
      change. Where #174's code is on `main`, that run's system prompt also holds the worked repository's conventions, as the archive step's does (9.3). The loop keeps of the run's edits only what the phase's path rule publishes. It then
      starts the read again (13.10) and puts every finding of that second report in the pull
      request's body, in a fenced block whose fence is longer than any run of backticks in the text, a block in which GitHub reads no `@` as a mention (13.21). It starts no second fix round
      after one that finished; one that 13.15 discarded does not count
- [ ] 13.15 *A fix round refused or cut off discards its read* and *A pull request waiting for its read
      is resumed for the read*: the read's run and the fix round each
      consult the budget gate as `runItem` does (`src/loop.ts`). Where the gate refuses the read
      or fix round of a run, or a seat's limit ends one early, the loop resets its tree to the
      commits made before that step and goes on as 13.37 has it. Where that was a fix round, it also
      discards the read the round answers, and makes that read again where the run gets a seat. `planCycle` treats an own open two-phase
      artifact as resumable for a read where a read is due by the test of 13.3, nobody holds a
      claim on its item, and its item is not deferred. The resume asks the gate before it takes
      its claim, and where the gate refuses it claims nothing and posts no handoff. Otherwise it
      does not run any worker's work again: it runs the read, and the fix round where the read
      reports findings and the change is not archived, on whichever of the role's seats the gate admits, records the read
      (13.10), pushes, and requests review as 13.25 has it

- [ ] 13.16 *The worker's work is pushed after its read*, *A run's pull request opens after its
      push* and *A two-phase run holds back its texts
      until its last model step*: for a two-phase role only, `src/execute.ts` pushes the run's branch once, after its last read that is due is recorded, carrying the worker's, the read's and any
      archive commit, and calls `codeHost.produce`, which opens the pull request (10.2's `-build` pull request too)
      right after the push, before 9.10's filing, with `draft: true` where `allow` lacks `pr`
      and with no reviewers; review is then requested separately, through 7.3, as 13.25 has it. `runItem` makes its held writes (13.63) after its last model step
      and before its push. At an earlier end it makes them at a stop; at a lost claim, where its pull
      request is not yet open pushing its commits and opening the pull request as `main`'s
      lost-claim rule publishes work; at a handoff that ends it; or as it ends without
      publishing (13.59). *A run that loses its claim before its pull request opens offers its
      work as a draft*: a first run or build whose pull request is not yet open opens that pull
      request as a draft with no reviewers, even where a read is due or `allow` lists `pr`, with
      a body built from the held store; tests for its scenarios. *A lost claim's draft carries
      only text that passed its steps*: the code writes that body as any body is built, taking the worker's words only from the passed
      texts the held store keeps where the role has a step, and from the transcript where it has none; a test for each of its scenarios
- [ ] 13.17 *A review is not acted on while a read is due*: `planCycle` puts the read-due
      resume of 13.15 ahead of `actionableReview` (5.1), so that no revision and no phase two
      starts on an artifact while a read is due on it, save the revision 13.31 lets a change
      request start to fix an error the script found
- [ ] 13.18 *A revision after the archive says that no read covers it*: after a revision's or an upkeep run's
      commit, where the change is archived and the commit edits a file
      `openspec/specs/*/spec.md`, the loop starts no read of that file. An upkeep run says so in the body (13.38). The reply that answers the
      change request (11.2) ends with a sentence saying that no consistency read covers the
      edit
- [ ] 13.19 *A two-phase run that ends without publishing posts only its cause's handoff*
      (`graceful-handoff`) and *A run that ends without publishing releases without a message* (`work-claiming`): where a
      two-phase run ends without publishing, the run releases its claim, posts nothing about
      the release, and posts a handoff only where 13.37 or 13.72 gives one. Tests for each scenario of the two requirements
- [ ] 13.20 *A two-phase artifact is the Igor's own pull request on a two-phase role's item*:
      one predicate, used by 5.1, 5.2 and 13.15, that is true for an open pull request
      authored by the Igor's own App on a branch 3.7 matches, where 13.25's *Landed* function answers that one of the item's records has landed
      and gives this pull request as the one it landed on, while the
      `workflow` that `role-config` gives the role after inheritance is `two-phase`. The merged
      artifacts of 10.2 are found by 10.2's own walk, not by this predicate, and that walk makes
      the same test of the records. Tests for its scenarios
- [ ] 13.21 *Text a run wrote is shown in a body as text*: one function that returns a fenced
      block whose fence is longer than any run of backticks in the text. It leaves each `@` as written, adding no zero-width character after it: GitHub
      turns no `@` inside a fenced block into a mention, as #140's design.md measured, and such a
      character inside the block would break code copied out of it. `prBody` uses it for
      the worker's reason for leaving a change open (9.3), the read's findings (13.14), the
      titles of unfiled follow-up entries (9.10), and the text of each task the body names
      where an archive is discarded (9.3)
- [ ] 13.22 *The follow-up file is a file read from the worker*: the loop reads
      `follow-up-issues.md` through the check that #175's code makes on every file read from
      the worker, before it tests the four conditions
      under which 9.3 keeps an archive. Where the check stops the run, the loop discards the
      archive step's changes, commits no archive, files no issue, and posts a handoff on the
      item naming the file; the run's 13.25 record does not list that handoff, because the run posts it
      itself; a run killed before it is started over, or finished without it. *A follow-up file's handoff ends the run as its
      pull request allows*: with no pull request open, the run pushes its commits but the
      archive step's and only then posts the handoff, which also names the branch; it opens no pull request, requests no
      review and releases its claim, and where it ends before the push it posts no such handoff. With one
      open, it goes on as after a discarded archive, its body naming the file, and posts the handoff as its last act, only where
      its record is closed: the handoff defers the item, so posted sooner it would hold
      back the record's late finish, or leave the item deferred after a run that ended without publishing. Build this after #175's code is on `main`. Tests
      for every scenario of those two requirements
- [ ] 13.23 Tests for each scenario of the requirements that 13.17, 13.18 and 13.20 to 13.22
      name. Task 13.12 tests
      the requirements that 13.16 names, and 13.19 its own
- [ ] 13.24 Tests for each scenario of *The loop's own checks run nothing from the worker's
      tree*: 13.10 builds its guard on spec-check's script and on git, and 9.3 its guard on
      `openspec validate`. Task 9.11 tests *The archive step is budgeted and confined to
      `openspec/`*
- [ ] 13.25 *Just before its push a run checks its pull request and logs its record*, *A run ended by its check before the push posts no handoff about an error*, *A run record names its commit and
      each write the run owes*, *A run owes each write a requirement gives it*, *A lost
      claim's message says when nothing was published*, *A run record's
      commit has landed once its pull request held it*, *What is still written depends on the pull
      request*, *No run starts on an item whose run record is open*, *`igor run --claim` refuses an item that is owed a
      write*, *`igor run --claim` closes a record that owes nothing*, *Each write a run record lists is
      made once*, *A late finish writes in fixed words*, *A late finish keeps the title and body it
      finds*, *A left claim waits for its item's late finish*, *A left claim is given back where a gate holds the late finish*, *A run record is finished whatever its role's workflow becomes*, *What counts as a two-phase run*, *The read of the log before the push can
      end the run*, *Whom a run asks to review*, *Some runs ask nobody to review*, *The review request is a record's last write*, *A review request asks each
      person not yet asked*, *What cannot be written is handed off*, *A cycle that cannot read the run records acts
      on no two-phase item* and *An artifact is at phase one until phase two has published on it*.
      Every two-phase run that pushes takes one path through this task, whatever its kind and whether or not it
      holds its claim. A test for each scenario.
      **The check.** After its last check of the claim, a run that will push onto a pull request reads
      that pull request's state from the code host. Where it is merged or closed, or the read fails on
      its last try, the run writes no record, pushes nothing and ends as 13.59's runs end without
      publishing. After a lost claim (13.2) its message then says that nothing was published, as it
      does where the function below answers that the commit has not landed; the run posts that message itself, in place of
      the one its record lists. After
      an error in the change (13.11) it posts no handoff about the error.
      **The record.** Next the run writes a run record to the execution log, with a row kind of its
      own that code counting runs skips. It names the item, the commit the run started on, the commit about to be pushed, the pull
      request's number where one is open, whether the run is a phase two, the ids of the reviews or
      mention it answers, the people to ask, and each write the run will make, by its kind: `title`,
      `body`, `reply`, `message` (a lost claim's), `line` (14.21's opening line), `handoff` (an error in the change), `issue` with its task's number,
      `link` and `request`. It holds no text that the run wrote or read. It does not hold the
      branch's name either, since `branchFor` builds that from the item's title. So #220's *Nothing from a private
      repository is written to a public state branch* takes nothing out of the record. The run
      makes its own writes from the texts in its held store (13.63). 9.4's record names the head the run
      started on and no push.
      **The people to ask.** One function applies the table of *Whom a run asks to review*, and no other
      code decides whom to ask. It takes the run's kind, the ids of the reviews the run answers, the pull
      request's decisive reviews and the role's record rows. It returns only people whom tasks 4.0 to 4.3
      accept, and nobody after a lost claim, an error in the change, or a phase two that implemented
      nothing (9.4). It returns:
      - for every run, the author of each decisive review that is current before the push and that the run's
        commits end, even one given before the run started, save a review the run answers;
      - for every run, the people whom a lapsed request named, save each who has given a
        decisive review after the push that the request was for. A record whose request was made has a row
        saying so. The function takes each closed record that is newer than the last one with that row and
        whose list of writes holds `request`. In each of them the request was due and never made, whether it
        lapsed or was handed off. The function returns the people they name. It needs no older record, since
        the request last made already asked for those;
      - the people the run's own row of the table adds, such as the authors of the change requests a revision
        answers.

      The run calls the function to fill its record. At the review request, the run or a late finish calls it
      again, to add each person who reviewed between the record and the push, or whose review the link commit
      ended.
      **A failed write.** Where the write of the record fails after the tries *An unanswered state-branch write is made again*
      allows, a refusal included, the run pushes nothing, ends without publishing (13.59) and counts
      as failed in the cycle's report; where the last try was unanswered in the sense 13.38 gives,
      the run also counts toward `work-claiming`'s *Two runs in a row that the surface failed stop a cycle*.
      **The read of the log.** Between the record and the push the run makes the read #228's code makes
      before a write that publishes. Where that read fails or shows a stop, the run pushes nothing and
      ends as 13.37's function has a condition's stop end it, with #228's handoff, or, after a lost
      claim, with its message saying that nothing was published. Its record's commit never lands, so a
      later cycle closes the record.
      **Landed.** One function answers whether a record's commit has landed. It reads the pull
      request's `headRefOid` and the `beforeCommit` of each `HEAD_REF_FORCE_PUSHED_EVENT` on its
      timeline, and asks the code host's comparison whether one of them is the commit or descends
      from it. It never reads the branch, which can move on after a merge. Where the record
      has no pull request number, the function asks this of each pull request, open, merged or closed, that the
      Igor's App opened on a branch 3.7 matches to the record's item, and takes the lowest numbered one that holds the commit.
      Where no pull request holds it, as after a kill between the push and the opening, the commit has not landed.
      Do not narrow the search to pull requests opened after the record's time: the clock of the Igor's machine can
      run ahead of GitHub's, and the right one would be missed.
      Right after a push that the code host accepted, an open
      pull request may still give its old head, so the run reads again for up to a minute before it takes
      the answer as no. In task 1.4's tries the new head took under two
      seconds. Once the answer is yes, the caller logs a row with the pull
      request's number, and from then on the function
      answers from that row and asks the code host nothing. `design.md`, *Measured*, holds what GitHub answers.
      **The phase test.** An own artifact is past phase one where a phase two's record names a commit
      that has landed on it, and otherwise at phase one.
      **The writes.** One function takes a record, its rows and the pull request's state and returns
      the writes to make now, as the table of *What is still written depends on the pull request* and
      `Makes` in `model/RunRecord.tla` give them. The run calls it after its push and after each
      write; a late finish calls it on each cycle. The order is: a lost claim's opening line, then its
      message, then the reply of 14.30; then the title and body, the reply of any other run or the handoff about an error in the change, and each follow-up issue with its two
      rows (9.10); then the link commit; then the review request. Whatever answers a handoff under
      `work-triage` answers a lost claim's message too, and that includes a review (*A decisive review answers a handoff*). Each write is followed by
      its row. Where the table then has the record close, a row closing it follows. The record of a run
      that lost its claim stays open on an open pull request until its message is answered, even with
      no write left to make.
      Each comment the loop posts for a record's write, and each body it writes for one, ends with the
      line below, which GitHub does not show, and a body carries only the newest such line.
      `<commit>` is the record's commit and `<write>` is `message`, `reply`, `handoff` or `body`. The loop strips such
      a line from every text a worker wrote, and it may not be reworded once a comment carries it:

      ```
      <!-- igor: <write> of run <commit> -->
      ```

      **The late finish.** Each cycle reads the records once, before `planCycle` acts, and uses that
      read together with the rows the cycle itself adds; where it fails, the cycle starts no two-phase
      run, read or late finish and posts nothing on a two-phase item. Then, before `planCycle` starts
      any run, it takes each record that is not closed. It skips the record of an item on which
      a run is at work (13.76). Where the pull request is open, it also skips an item that is claimed or that the stop or
      deferral gate holds, save for the reply that 13.77 has it post there. The
      late finish runs the same whether the role's `workflow` is now `one-phase` or `two-phase` (*A run record is finished whatever its role's
      workflow becomes*). A claim that this process found left when it took over (#242's left claim) is
      no claim here, and #242's code adopts it or gives it back only after its item's record is closed,
      or, where a gate holds the item, gives it back once no run is at work there. Before the late finish makes a write that has no row it looks for that write on the code
      host: the line above in a comment by the Igor's App or in the body, 14.21's line in the body, a title with no
      specification marker, for an issue, the list of issues the App opened, as 9.10 searches it, or, for the review request, the timeline. For the link
      commit, it looks for a commit of the Igor's App that changes only the archived `tasks.md`, anywhere on the branch after the record's commit. Where
      it finds the write it logs the row alone. `planCycle` starts no run, a catch-up that needs a worker included, on an item of which the role
      has a record not closed.
      **A named item.** Before `igor run --claim` claims the item (`src/cli.ts`), it refuses where the check that
      #141's code makes for a run at work (`runAtWork`, `src/loop.ts`, as 13.76 changes it) finds one on the item, and prints the text below, which may be
      reworded:

      ```text
      <item> was not claimed. Another run of this role is at work on it: at <time> it started its <what>. If that run has crashed, the item frees itself at <time the entry grows too old>. To free it sooner, and only if you know that the run has ended, delete the item's entry from at-work/<role>.json on the state branch.
      ```

      Otherwise it reads the item's open record and works out
      every write that the table of *What is still written depends on the pull request* still calls for, taking a lost claim's message as answered. It leaves out a review request
      that would lapse by *The review request is a record's last write*. Where a write is left, it
      claims nothing and prints the first of the texts below, or the second where all that is left waits for an answer to a
      message already posted. Both may be reworded. `<writes>` names each write in words, such as
      `one follow-up issue`. Where no write is called for, the run claims the item and then logs the row that closes the record. Where the
      records or the at-work file cannot be read, or 13.75's first entry cannot be written, it claims nothing and says so.

      ```text
      <item> was not claimed. An earlier run still has to write: <writes>. The role's next cycle goes on with that.
      ```

      ```text
      <item> was not claimed. An earlier run still has to write: <writes>. The role does that once somebody answers the run's message on the item.
      ```

      **A late finish's words.** A late finish calls no model. The title loses its specification marker after a phase two and
      otherwise stays. The body keeps its text and gains 14.23's, with `linkage` after a phase two.
      The reply is 14.24's, an error's handoff 14.26's, and an issue's body 14.25's. The lost claim's message and the opening line
      are the same whether the run or a late finish writes them, since they hold nothing but fixed words, names and links.
      Each text a late finish posts passes, where #217 is on `main`, through #217's `redact`, as any post does.
      **What cannot be written.** Where a write fails, log a row of the failure. Where a write
      is still unmade 24 hours after its first such row, make the
      other writes that can be made, post 14.18's handoff on the artifact, log its row and close the
      record. Where that handoff is still unmade 24 hours after the first row of its own failure, name the
      writes left in the cycle's report and close the record.
      **The review request.** The people to ask are those the record names and those whom **The people to ask**'s
      function adds. Leave out each one whom a row lists as refused (7.3), and each one for whom the timeline shows, after the push of the record's commit, a review request or a review of the pull request's present head. Read each
      one's permission (4.1), and request review from each whom tasks 4.0 to 4.3 accept, one login to a
      call. For each login the code host refuses, log a row of the record's kind, which run-counting
      code skips. The row names the record's commit and, where #99 is on `main`, carries the refusal's
      status and the place it came from, as #99 has a failure record carry them. The request lapses,
      and the record closes, where the head is neither the record's commit nor its logged link commit
      with the record's commit as its parent, where a read is due by 13.3, or where `actionableReview`
      finds a review. Take no claim and start no run for a late finish
- [ ] 13.26 `stuck-conditions`' *A spec-check script that cannot run is an occurrence without a
      handoff*, *A cycle on which the script runs ends the spec-check key's count*, *An open
      spec-check condition clears on a passing check at a cycle's start* and *While a condition
      stops the role, a resume is tried only as its probe*.
      In `src/conditions.ts`: `keysOf` and `conditionOf` count 13.11's entries under the
      spec-check key; `probeAt` gives that key no probe and no cooldown, and the code for #228's *In a
      stopped scope, only probe runs settle its condition* leaves the key alone, since that rule
      binds only a condition that probes clear; 13.40's passing check, and
      while no condition is open a cycle whose call of the script ran, append a `check` row with
      `met: false` under the key, which `conditionOf` reads as the clear while the condition is
      open and as the end of the instance's count while it is not. In `planCycle` (`src/loop.ts`): the offering and
      holding back of 13.15's resumes and of revisions and phase two while a condition stops
      the role. Correct each comment in `src/conditions.ts` and `src/budget.ts` that these
      requirements make false, in the version on `main` when this is built. Tests for every
      scenario of those four requirements
- [ ] 13.27 *A stop publishes nothing, a lost claim offers earlier commits*:
      each model step after the worker checks the claim and the stop as
      `runItem` does between steps (`src/loop.ts`); on either, the loop ends the step and resets
      the tree to the commits made before it. After a stop the run pushes nothing and requests
      no review; after a lost claim it goes on as 13.2 and 13.16 have a lost claim go on. *A resume for a read and a late finish
      pass the item's gates* and *A resume for a read and a late finish need no lane and no triage*:
      the read-due resume of 13.15 and 13.25's late finish on an open pull request go through the stop
      gate and the deferral gate, start only where nobody holds a claim on the item, this
      Igor included (13.25 says how a left claim is the late finish's exception), and go through no lane predicate, no triage call and no watermark
      hold. *Each worker's commit under
      `openspec/` carries a `Spec-check:` trailer*: where a worker's commit changes a path
      under `openspec/`, the loop runs the installed script's `sign --read deferred` on the
      staged tree, with 13.10's guards, and puts the value on the commit. *An item whose
      implementation merged starts again only on a new hand-over* and *No triage and no old label
      restarts a merged implementation*: `planCycle` starts no two-phase run on an item whose phase-two pull
      request merged, unless the item's timeline dates a hand-over after that merge. While the Igor has opened no pull request for
      the item since that merge, such a
      hand-over starts a first run, and the phase and review checks that tasks 3.5 and 5.1 build then ignore
      every pull request of the Igor's for the item that was opened before it. *`igor run --claim` starts anew after a merged
      implementation* and *A left claim after a merged implementation is given back*: once 13.25's check of a named item has let the run go on, `src/cli.ts` starts a first run on such an item, and
      that run ignores every pull request the Igor opened for the item before the run. A later cycle knows such a new start by a pull
      request that the Igor opened for the item after the implementation merged: `planCycle` then starts whatever run that pull request
      calls for, and ignores each one the Igor opened before it. From then on that pull request also decides what a new hand-over does. A named run that opened
      none leaves nothing that starts a run: where no hand-over since the merge calls for a run either, change #242's adoption of a left claim to give the claim back with a comment and no triage call. The rule that an old hand-over starts nothing after a merged implementation, and 10.3 for a merged specification, also build `work-claiming`'s *A hand-over made before a two-phase artifact's merge starts nothing*. *A closed build is not
      started again unanswered* and *The answer to a closed build starts a new phase two*: where a `-build` pull request
      was closed unmerged, #141's code defers the item, asks, and tells an answer: a writer's reply or edit goes
      through triage, and a hand-over made after the close starts work without it. This task adds that `planCycle` starts no
      build of its own before such an answer, and that the run which then starts is phase two. Tests
      for each scenario of the requirements of `two-phase-workflow` this task names. Task 13.5 tests each requirement this
      change adds to `work-claiming`
- [ ] 13.28 *A read follows the archive wherever spec-check's script reports one due*: after
      the archive step's commit, and after the commit of each later run, a catch-up and a run made only for a read included, where the script names anything as due (a decision record
      the branch edits, or another open change it edits), the loop starts a read's run for it
      as 13.10 does (for a record, the section *A record read on its own* of the skill's
      `consistency-read.md`), goes through the budget gate as 13.15 has any read do, and
      records the read with a commit of its own. It starts no fix round after this read;
      `prBody` lists its findings (13.14, 13.21). *A script error after the archive discards the archive*: where the script reports an error when asked, after the archive step's
      commit, what is due, or when recording a read then due, the loop resets the tree to the commit before the archive step's, goes on as 9.3 does after a
      discarded archive, and `prBody` names the error. Tests for that requirement's scenario, for both scenarios of the first, and for the
      scenario *After the archive, review is requested at once where the script names
      nothing*
- [ ] 13.29 *A mention on a phase-one artifact gets work that changes only the
      specification*: where #257's code starts a run from a mention on the Igor's own
      two-phase pull request at phase one (by 13.25's phase test), `runItem` publishes the run's work through the phase-one path filter of
      6.2, runs the read of 13.10, then posts the reply to the mention, which names each dropped path. It never starts phase two. The mention's run takes every step in its process; where it ends without
      publishing (13.59), it posts no reply, and #140's mentions source offers the mention again
      as unanswered, save where 13.72 has the run hand the item off, which answers the mention. What becomes of the mention once the run has pushed is 13.77's. Build this after #257's code is on `main`. Tests for the
      scenarios of the requirements this task names
- [ ] 13.32 *A fix round answers again whether every requirement is met*:
      the loop parses the answer line of task 14.5 from the worker's final message; the fix round's
      prompt (13.14) asks for the same line only where the run's worker was asked for that line. A message that ends with neither line of
      14.5 answers not met. 9.3 decides on the newest answer the run's own worker or fix round gave.
      *A branch pushed with no pull request takes a free name*: a first run or a build creates its
      new branch, under `branchFor`'s name or the `-build` name of 10.2, with the numbering of taken
      names that task 2.4 of #141's change builds. It does so where it opens a pull request, as
      #141 has it, and where it opens none. Build this after #141's code is on `main`. 3.7's
      pattern needs no change to match a numbered name, since it compares nothing after the hyphen
      that follows the item's number. *Each worker's commit under `openspec/` carries a `Spec-check:` trailer*: where
      the script cannot run at the worker's commit, the loop writes 13.11's execution-log
      entry then and starts no read. *A path a run changed is shown as code*: 13.7's
      code span is used for each path a run changed, wherever a body, a reply or a handoff
      names one, with a test for its scenario. `prBody` counts the pull requests 13.13 left
      out of the read, and how many of them for an unread permission.
      Tests for each scenario of the fix-round, branch-name and missing-`openspec`
      requirements; 13.27 tests the `Spec-check:` trailer requirement
- [ ] 13.33 *An approval of a specification that holds other paths is answered, not built*
      and *After that reply, the next approval starts phase two*: where 13.25's phase test finds at phase one an own open
      artifact, 3.5 finds a path outside the specification path, and `actionableReview` finds an approval, the loop looks
      among its own replies on the artifact for the fixed line of task 14.6. Where there is
      none, the loop posts the reply of 14.6 itself, with no claim, no claim message and no
      worker run; the reply carries 3.5's line naming the approval it answers, and the
      paths one to a line, each in 13.7's code span. Where the fixed line is there,
      `planCycle` resumes the item for phase two (9.1) on the branch as it stands. An
      artifact whose other paths were removed is at phase one, and the loop treats it as any
      phase-one artifact. The loop strips 14.6's fixed line from every
      text a worker wrote before posting it, as 3.5 and 10.3 strip theirs. *A reply that answers a review is posted whatever the role allows*:
      the three replies it names skip the `allow` check for `comment`. *A two-phase reply
      or review request the loop makes itself needs no claim* (`work-claiming`): this
      reply, 13.25's late finish with its review request, and 10.3's notice about a specification
      merged unapproved post no claim, with a test for each of the three acts. Tests for each scenario of the four
      requirements this task names in italics, and for the `work-triage` scenario *An approval of a specification that
      holds other paths is not skipped*
- [ ] 13.34 For *A read that could not be made is retried by a new run*:
      13.11's entry goes to the execution log under the cure key
      `instance:<role>@<host>:spec-check` as a condition row of kind `check` with `met: true` (main's `{kind: 'check', key, role, met, discriminator}`; `met: true` says the cure key's fault was observed), which `conditionOf` counts as one occurrence, with a test. Where #99 is on `main`, the row carries the fault's identity and origin as #99's *A recorded failure carries what a reader who was not there can act on* has it: the script's exit status or the missing `openspec`. `observes`, main's test of whether a row speaks to a condition, lets no answer-only or filing row observe the key. The key has the shape of #175's instance keys. For *The
      body names each cited issue the read was not given*:
      `prBody` names each issue the change cites that 13.13 could not save for the read,
      in another repository or after a failed fetch, with a test for each of its two
      scenarios
- [ ] 13.35 *A two-phase role allows a pull request or a draft* (`role-config`): the role
      loader refuses a two-phase role whose effective `allow` holds neither `pr` nor
      `draft-pr`, in a message that names `allow`, `pr` and `draft-pr`. *The body says which reviews
      a run's push ended*: `prBody` adds 14.9's line, with its `<what>`, for each person whom
      13.25 has the run ask because its push ended their review; 13.38 says where in the body the line goes. Where 13.15 resumes an artifact for a read, `prBody` also
      adds one sentence saying what made the read due. Tests for each scenario of the two requirements, and for the
      scenario *With no approval to end, the body says only why the read ran*
- [ ] 13.36 *A mention on an artifact past phase one is handled as a revision of it*:
      where #257's code starts a run from a mention on an own artifact past phase one by 13.25's phase test, `runItem` runs it as the revision 11.2 performs, with the reply going to the mention. *The read's run is a worker's run whose prompt is the
      read's brief alone*: 13.31 builds the prompt; the run goes through `budgetGate` and a
      seat as a worker's does. Tests for each scenario of
      these two requirements
- [ ] 13.37 *The cause table decides how a run goes on*, *The cause of a step's end names what its
      run posts*, *A cause clears by itself while one seat needs no person* and *After the push, a
      condition's stop waits for a late finish*: write the table as one function, from a cause to a
      wait, a post and an end, that `runItem` calls for every model step between the worker's commit and the push that the gate
      refuses or that something outside the step ends. No step has a rule of its own
      there, the archive step included. The function takes every cause that holds and answers for
      the topmost; a test gives it each pair of causes.
      **Sorting a refusal.** `budgetGate`'s result says why each seat the role draws on was passed
      over. One function sorts those reasons into those a person must cure (an open stuck
      condition on the seat, or the lack of a token for the seat in this process, which a process can meet with
      no condition open where only its own read of the seat's file failed, by #171's *A lent seat a process
      holds no token for is read again before use*) and those that end by
      themselves (a window's reset, a reserve, the role's `budget_share`, the Igor's next reading
      of the seat's usage, another run's end). A refusal because no seat
      serves the role is one a person must cure. One reason belongs to neither group: after the run
      used a seat, that seat's file was removed. The function then
      returns the cause *seat file removed*, whose row in the cause table stands above *needs a
      person* and *clears by itself*, and 13.49 builds what the run does on that cause.
      Where the file is there but stopped listing the role, the role no longer draws on that seat, so
      its other seats decide the cause, and with none left no seat serves the role. A unit test fails on a refusal
      reason the function does not sort, so that a change adding a reason must sort it. The cause clears by itself where any seat has
      only reasons of the second kind, where a bound on answering mentions refused the step, and
      where a seat's limit cut the step off.
      **The posts.** For a cause that needs a person, or a step that fails on its seat, the step ends
      through the path `runItem` takes for a worker's run so refused or failed, which posts a
      handoff only where `seat-budget` or `stuck-conditions` requires one. For a condition's stop
      the handoff is the one #228's code posts, and for a removed seat file the one 13.49 posts. This
      task adds no handoff code beside them.
      **After the push.** Where #228's code ends a run after its push, `runItem` leaves the run
      record open, and 13.25's late finish skips the item while the condition is open.
      This task also builds *At the reserve line a run goes on only by an admitted call*:
      `budgetGate` judges each step after the worker as it judges a new run, and on a seat at or
      past its reserve line admits only the calls that 13.38's **Admissions** let through. Tests
      for each scenario of the five requirements
- [ ] 13.38 Build twelve requirements of `two-phase-workflow`, and the six that **Upkeep runs** below names. Three of the twelve, *A call admitted with the
      run before it may spend into the reserve*, *Some seats refuse even a call admitted with the
      run before it* and *An admitted call is excepted from the ceiling and the line*, say which later calls of a run `budgetGate` admits on an earlier step's seat, as **Admissions** below builds it. Where the gate
      picks no seat of its own, a fix round and the read after it go on the seat of the read that reported the findings,
      and the archive step, the read after the archive, and a call of a step another change adds before the push go on
      the seat of the model run before each. In
      the third title, the ceiling is a role's `budget_share`, and the line is a reserve line, the seat's or
      the role's. The other nine: *A write is not made twice, and a long rate limit ends its tries*, *An unanswered state-branch
      write is made again*, *A step the gate still refuses costs the run and not the
      item*,  *A refused text
      of a worker's second work leaves the first work to be published*, *A read that a mention's
      bounds admit is admitted with its fix round*, *A run whose text its step refuses has
      failed before it published*, *The steps that follow a mention's run are answering too*,
      *Text that must pass a step is passed before the push and stored* and *A two-phase run holds
      back its texts until its last model step*.
      **The run's order.** `runItem` runs the worker, commits in the run's tree (where #153 is on
      `main`, each commit is signed as it is made), then runs each read due with its fix round and, at phase two,
      the archive step and the reads after it, then passes its texts through the pre-publish
      function below, so that the description covers every commit pushed. It then makes its
      held writes (13.16) and its last check of the claim (13.2), makes 13.25's check and writes its record,
      pushes the run's work once, opens the pull request where none is open, and makes the writes 13.25's
      function gives it, the review request last, until the record closes.
      Where #188's action log is on `main` when this is built, `runItem` keeps the whole log
      with the transcript in the held store (13.63), the process's memory, and writes both with its
      other held writes (13.16), an end without publishing included; a killed run discards the
      log with the store, and every run discards the entries of a step cut off from outside
      (13.70). Where
      #217 is on `main`, every comparison this change makes of a value read back from the state
      branch or from a text the Igor posted (13.25's records and refusal rows found by commit,
      refused logins against the timeline's) compares it with the value it
      holds in memory, after redacting that value, as #217's *A value read back is compared in
      its redacted form* has it.
      **Retries.** #242's task 6.7 has `updateState` and `appendRecord` (`src/state.ts`) read again and
      write again where the branch refuses a write because it moved, and give up after five tries. Add an option to both that
      also tries again a write the code host leaves unanswered: no status, a 5xx, a 408, a 429 or a rate-limit
      403. Such a try counts toward the same five. Turn the option on for every write to the state branch that a task of this
      change makes, the deferrals and outcome rows of a two-phase run included.
      Of those writes, the ones to `deferred.json` and any other JSON state file go through `updateState`, and the ones to a log
      through `appendRecord`. A file that one run writes once, such as a transcript, goes through `writeState`, which #242 leaves
      with a single try. Give it the same option, which there tries again after a moved branch too, five tries in all. With the option on, each further try first reads the branch's head and counts
      the write as landed where the head already holds it, since an unanswered write can have
      landed. A try after a rate-limit answer waits the time
      that answer names; where that is over a minute no further try is made, and the write has
      failed as after its last try. The test for a landed write looks for the row or entry the
      write would add, and for the file it would write, each compared in the form the write
      would store, redacted as it would be. Without the option, the three functions stay as #242's code leaves them. Build this
      after #242's code is on `main`.
      **Admissions.** Every model call the loop makes for a mention's run from its read onward
      (the read, the fix round and the archive step among them), where #257 counts that run as
      answering a requester (a run a mention asked for), is passed to `budgetGate` as answering
      for that mention's requester. A pickup is not such a run, since #257 counts it as the
      Igor's own work, not an answer. The spend of those calls counts against #140's
      `conversation_share` and `requester_share`, which may refuse them except where this
      paragraph exempts a call below, and 13.37 sorts a refusal by either bound as one that ends
      without a person. `budgetGate` ties a read to its fix round and to the read after that
      fix round: it chooses a seat for the fix round and for that later read as for any call,
      and where it chooses none, and the read's seat is refused only for a reserve (the seat's,
      or the role's where a change in force gives a role one) or for the role's
      `budget_share`, it admits the call on that seat. Where #143 is on `main`, a seat counts
      as refused for a reserve while #143 holds it back for this reason: the seat's last
      reading is at or past the usage line #143 checks it against for the role, and #143 starts no work on the
      seat until the line rises past that reading or a newer reading shows room. The line rises as the window
      nears its reset, from a start that the larger of the seat's and the role's reserve sets. `budgetGate` ties the archive step and the read after the archive the same way to the model run before them: where it chooses no seat, it
      admits each on that run's seat. A
      seat that #143 passes over, because it has no unreset reading of some window, still
      refuses, since nothing then shows it is under 100% of that window. Neither
      `conversation_share` nor `requester_share` refuses the fix round or the read after it,
      the archive step or the read after the archive, nor the call of a step that a text must pass before the run's push. A seat at 100% of a
      window still refuses them, and so does an open stuck condition on the seat or any rule
      other than a reserve or `budget_share` that keeps the gate off a seat. `budgetGate` is
      still called for them, so that each call is given its seat and its spend is recorded
      against that seat and both bounds.
      **The pre-publish function.** `runItem` passes the worker's description and reply through
      one function, the pre-publish function, before 13.2's last check of the claim. It
      publishes nothing: it returns the text to publish. This task adds that function with no
      step in it; a later change that has a role's words pass a step before they are published
      adds the step there. Where the function holds a step, `runItem` keeps the two passed
      texts in the held store with the transcript and publishes them. Every model call a later
      change puts between the worker's end and the push, the signing of a commit included, is
      passed to `budgetGate` with the latest read, fix round, archive step or worker's run that ran before it
      in that run, whose seat it can fall back on: `budgetGate` chooses a seat as for any call, and where it chooses none, and
      the seat that latest run ran on is refused only for a reserve or for the role's
      `budget_share`, it admits the call on that seat. Where it still refuses, or the seat's
      limit cuts the call off, `runItem` treats it as a refusal for budget, not as a refused
      text or a step that cannot be run: it waits as 13.59 has it, and past that wait it pushes
      nothing of that work. Where an earlier work of the run has passed the function, it pushes
      that work alone and posts no handoff; otherwise the run ends without publishing (13.59).
      A step that a stop or a lost claim ends before it passed or refused a text is likewise
      neither a refused text nor a step that cannot be run: `runItem` goes on as 13.2 has it for
      a lost claim and as `task-execution`'s stop handling has it for a person's stop. Where the
      function refuses a text and allows no further try, or a step in it cannot be run,
      `runItem` pushes nothing; it writes the ordinary run row as for any failed run and, for a
      two-phase run, what it holds as 13.63 has it, posts the handoff of a run that fails before it publishes, and defers the
      item if that post landed. The function takes the worker's texts once for each time the
      worker's work is committed in a run: on `main` that is once. This task builds `runItem` to
      take each work, the changes one start of the worker committed, in order: it calls the
      function for a work before the worker is started again, does not start it again where the
      function refuses that work's text, and, where the function refuses a text of a later work
      or cannot be run for it, pushes the earlier work's commit alone with its passed texts. A
      change that starts the worker again in one run (pull request #189) supplies the second
      start; this task's tests reach that path with a test step and a second start injected
      into `runItem`. The tests give the function a stand-in step.
      **Upkeep runs.** *A catch-up that resolved a conflict asks again*: on an own two-phase artifact, a catch-up whose worker
      resolved a conflict makes any read that is then due, and only then goes through 13.25 and pushes
      (13.16). After the push, check that the conflict is gone by reading from the host whether the pull request can
      be merged, and report a failed run where it cannot. The code on
      `main` makes this check with `catchUp`; replace that, since `catchUp` would merge the base again, move the head and so
      lapse the review request. A catch-up that needed no worker, or
      one on a one-phase role's pull request, stays as on `main`: it makes no read, asks nobody and logs no
      run record; any other run on a pull request that is not a two-phase
      artifact logs none either (*What counts as a two-phase run*). *A phase-one catch-up carries the resolution of each conflicting path*: 6.2's filter lets
      through each path git listed as unmerged when the merge stopped, and no other path outside the specification.
      *An upkeep run archives nothing and reports in the body*: a catch-up whose worker resolved a conflict and a run
      made only for a read (13.15) start no archive step (9.3), and neither their worker nor their fix round is asked
      whether every requirement is met (14.5, 13.32). At phase one the body gains the dropped paths beneath the
      sentence 14.2 gives for them; after the archive, where the run edited a file `openspec/specs/*/spec.md`, it gains 13.18's sentence.
      *A catch-up whose change holds an error says so in its handoff*: the run goes on as 13.11 has it, requests no
      review, leaves the body alone and adds 14.27 to the handoff. *An upkeep run that lost its claim pushes nothing*:
      in place of the push `main` makes, the run writes no record, posts its message (13.2) and records no deferral for
      it. Tests for each scenario of the six requirements this paragraph names in italics.
      14.9's lines (13.35) come directly beneath
      the first text of 14.2 at phase one. Past phase one they come directly beneath 14.21's line
      where the body opens with it, and otherwise before every other line but HTML comments.
      Tests for each scenario of the nine requirements this task lists after its first three, and for two
      scenarios of requirements that 13.27 builds, since they need this task's admissions: *A run still
      going is not resumed beside itself* and *A read that waits for budget holds no watermark back*. Tests for each scenario of the first three requirements, save *A fix round does not run on a seat whose file was removed*, which 13.49 tests.
- [ ] 13.40 *A script that lacks the `openspec` it needs counts as a script that cannot run*
      and *An open spec-check condition clears on a passing check at a cycle's start*
      (`stuck-conditions`): before each call of spec-check's script, and at the start of each
      cycle of `serve` while the spec-check condition is open, the loop checks that the script
      exists and runs `openspec --version` against the minimum 15.1 holds as a constant, reading
      nothing of the script's output. A failed check before a call takes 13.11's path; a passing
      check at a cycle's start appends the `check` row with `met: false` that 13.26 reads as the clear. The report of
      13.26 names both cures: installing spec-check, and an `openspec` new enough. Build *Only a handoff that defers the item answers a mention whose run has not replied* in the code that composes the handoffs of 13.11, 13.2, 13.22, 13.49 and 13.72, and give each handoff that answers a mention there the opening line that section 14 describes. Tests for the scenarios of these requirements
- [ ] 13.74 *No mention resumes an item after a merge that holds it* and *A mention held after a merge is told how to start work*: have
      triage's deferral gate hold back a mention's work on an item once the item's specification merged with no actionable approval (10.3) or its
      implementation merged (13.27). The hold lasts as long as 5.10 keeps the item deferred, or as 13.27 has
      `planCycle` start nothing on it, which ends with a new hand-over or with a pull request that a run of `igor run --claim` opens. The gate runs at triage and again just before the
      mention's run (tasks 1.2 and 2.2 of #257's change). While the hold lasts, `answerMention` (`src/answering.ts`) adds 14.29's text for the
      kind of merge beneath the model's answer, after a blank line. Tests for the scenarios of both requirements. Build this after
      #257's code is on `main`
- [ ] 13.31 *The consistency read is spec-check's read of
      a change against everything else*: the read's prompt (13.10, 13.13) says to use the
      saved files wherever the skill's brief fetches, and to report nothing for a fetch it
      could not make. The loop puts the text of the skill's `consistency-read.md` into the
      prompt itself, since the skill is installed outside the tree the run may read; the prompt carries no
      lore and none of the role's instructions. *A rewritten body keeps the questions the
      Igor has open*: `prBody` (8.3, 9.5) carries over each unanswered numbered question the Igor asked in the body, as #257 lets it ask. *Phase two's worker says whether the change is ready to archive*: 11.2's
      revision prompt asks the same question, whether every requirement is met, while the change is not yet archived, and 9.3's archive step runs after a
      revision whose worker says every requirement is met. *A change request can start the revision that fixes an error the script found*:
      13.17 lets such a change request through. *Each worker's commit under `openspec/`
      carries a `Spec-check:` trailer*: where `sign` prints no value, commit without it.
      *Work whose read found an error in the change waits for a person, unreviewed*: the handoff
      of 13.11 names each error by the check, file and line the script reports, and quotes
      nothing else of its output. *The read is given only pull requests whose
      author has write access or is an Igor*: 13.13 keeps a `Bot` author's pull request only
      where its head branch is in the repository and matches 3.7's pattern, and `prBody`
      says how many pull requests were left out for an unreadable permission. Tests for each
      scenario of the requirements this task names that no earlier task tests
- [ ] 13.42 Mark each run that releases its claim with no message, as `graceful-handoff`'s *A
      two-phase run that ends without publishing posts only its cause's handoff* and `work-claiming`'s *A run that ends without
      publishing releases without a message* have it, and set `spoke` (`src/claiming.ts`) for a
      run whose message ending its claim landed on its own pull request. `spoke` is the mark
      that the silence warning reads. The warning is an inline check in the `run` command (`src/cli.ts` on
      `main`: `if (!run.spoke && run.outcome !== 'refused' && run.outcome !== 'lost')`), and setting
      `spoke` keeps it from firing both for a run released with no message and for one whose
      message landed on its own pull request. Once #140's code is on `main`, build
      `stuck-conditions`' *The spec-check condition has no probe and no cooldown* in `planCycle`. Tests for each scenario of every
      requirement this task names
- [ ] 13.46 A held mention probes a condition ahead of a run waiting to resume (scenario *A held
      mention probes ahead of a waiting resume*), an ordering #140 does not state, so this change's *While a condition stops the role, a resume is tried only as its probe* states it. Build `planCycle` to offer a held
      mention as the probe before any waiting resume, for a condition that takes a held mention
      as its probe (the spec-check condition takes none), with a test for the scenario
- [ ] 13.49 The removed-seat-file row of *The cause table decides how a run goes on*: a model
      step after the worker can be refused or ended with the cause *seat file removed*. 13.37's
      function returns it for a refusal. No code in this change ends a step with it, because seat files are files of the lore repository, and no running process
      sees one removed until `lore-pull` (#208) builds the fetch of that repository; #208's task 4.2 ends the
      step and passes the cause, and the tests here pass it themselves. On that cause `runItem`
      waits as 13.59 has it, and only where the run then ends without publishing posts 14.22's
      handoff, before 13.19 releases the claim, and writes no deferral, since `work-triage`'s *An item handed
      back is not re-worked until something answers* defers no item where the cause was a fact about
      the Igor, as the removal of its seat's file is. Where a seat's file was removed or no
      longer lists the role, `budgetGate` refuses there the calls that *A call admitted with the
      run before it may spend into the reserve* would otherwise admit. Build this after #171's code
      is on `main`. Tests for the scenarios *A read whose seat file is removed runs on another
      seat*, *A removed seat file with no other seat ends the run at once* and *A fix round does not run
      on a seat whose file was removed*, and that the gate also refuses a fix round on a seat whose file no longer lists the role
- [ ] 13.50 *A model step is any model run the loop makes for a run*: the code that applies
      13.49, 13.59's wait and 13.70's cut-off rule to a run's model steps treats the worker, the read, the fix round,
      the archive step and each step a change in force adds before a push alike; a test for its
      scenario
- [ ] 13.51 *The listing says what clears a spec-check condition* (`stuck-conditions`):
      `igor conditions` prints, for the spec-check condition, its count and no probe time, says that
      a cycle whose start passes 13.40's check clears it, and runs no check itself. Build this after #82's code is
      on `main`. Tests for the requirement's scenario and for *A role the spec-check
      condition stops leaves the service running*
- [ ] 13.52 *The spec-check condition is a condition on the role's work* (`stuck-conditions`): wherever the code of #140 or #257 asks whether a
      condition is on what the role may do as work (`role:<name>:commands` or `role:<name>:allow`), so as to hold a mention or
      to stop an answer-only run, have it answer yes for the spec-check condition's key too. No run's row, of an answer or of work, counts toward
      that condition or clears it: only `check` rows do. Those of 13.11 count toward it, and those of 13.26 and 13.40 end the count or clear it. So don't add the key where #257's task 1.5 has `observes` (`src/conditions.ts`) read the
      row of a run doing work. By #257's task 1.6, a mention that triage gives work, other than filing an issue, is held for the condition.
      It gets the pause reply, but not where `conversation_share` is 0 or where, after the condition opened, the mention was
      told that it waits for the share. Have `faultKind` (`src/conditions.ts`) return the text below for the key, for that reply. It may be
      reworded as long as it names spec-check and no cure key:

      ```text
      spec-check, which this Igor’s work needs, cannot run on its host
      ```

      Write an automated test for each scenario of the requirement. Build this after #257's code is on `main`
- [ ] 13.58 *A check row of the spec-check condition counts but starts no cooldown*: in `src/conditions.ts`, `conditionOf` counts a `check` row with `met: true`
      under the spec-check key as one occurrence and starts no cooldown from it,
      though #228's code makes the row that opens a condition start a cooldown; a test for its
      scenario. Build this after #228's code is on `main`
- [ ] 13.59 *A run waits for a seat in its process for up to an hour*, *The rules name each end without publishing* and *A run that ends without publishing is started over*: where 13.37's table gives a wait, `runItem` keeps its claim and tree and asks the gate again at
      each reset a refusing seat names and at least every five minutes, checking at each ask for a stop and for its claim as
      13.2 does, for at most 60 minutes
      in all from the run's first refusal, however many of its steps are refused; it ends at once where no seat the role draws on can come back within those 60 minutes without a
      person. A seat at 100% of a window comes back at that window's reset. A seat that #143 holds at its
      reserve line, which rises as the window nears its reset, comes back when the line passes the seat's last
      reading, and one at the role's `budget_share` ceiling at
      that window's reset. A probe of #143's is not counted on, since nothing says beforehand that it will show room. To end without publishing, `runItem` pushes nothing,
      discards the tree, posts nothing but the handoff 13.37 or 13.72 gives,
      records no deferral but 13.72's, makes its held writes (13.16) and releases its claim with no message (13.19).
      The item is then a candidate for any process serving the role, through the gates its
      kind of run passes (a new run's for a first run or build, *A resumed item passes the stop
      gate and the deferral gate* for a revision or phase two), on the artifact's head where its pull request is open
      and otherwise on a fresh branch, numbered as 13.32 says where its name is taken. Under *A first run starts a fresh branch where a pushed branch has no
      pull request*, the cycle report names each old branch, which `planCycle` finds on the
      code host as each branch from which no pull request was ever opened and whose name begins
      `<prefix>/<role>/<n>-`, where `<role>` is this role's name and no other's, and nothing deletes it; tests for that
      requirement's two scenarios. A dead process's claim is left to #242's
      adoption, *A process that takes over adopts or gives back every claim of its role*, with 5.4's exception;
      this task adds nothing for it. The wait's clock is the monotonic one, so that a suspended host
      does not stretch the hour. *A waiting run takes a seat ahead of new claims*: while any run of
      the role's process waits, `planCycle` starts no other item's run, new, resumed or adopted,
      on a seat on which `budgetGate` would admit a waiting step, so the waiting run gets the seat at its
      next ask; a new or resumed item stays unclaimed and an adopted one stays claimed. Only a new one counts, for #242's watermark, as one
      that found no free seat. *A waiting run ends when its process is asked to stop*: where the process is
      asked to stop while a run of it waits, `runItem` ends the run without publishing at once,
      as above, and the process exits without waiting for a seat, an exception to #242's *The
      cycle repeats without supervision*, under which a stopping process completes or hands off
      each item it holds. Tests for each scenario of the five requirements
- [ ] 13.60 *A two-phase run ends in the process that started it*: no path of `planCycle`
      resumes a run, or takes up its steps, that an earlier cycle or another process started. No act
      between runs takes up an earlier run's steps: 13.15's read-due resume is a run of its own, started only where nobody
      holds the item's claim. It has no worker, and it has a fix round only while the change is not archived; 13.25's
      late finish, 13.33's claimless reply to an approval of a specification holding other paths, and the claimless acts `work-claiming`
      lists take up no run either. Tests for each of its scenarios
- [ ] 13.61 *An item whose first run ended without publishing holds its watermark back*: where
      a first run ends without publishing and hands nothing off, its `ItemRun` carries a field of its own,
      `holdsMark: true`, which `passesMark` (`src/loop.ts`) reads so that the cycle does not
      move the source's watermark past the item; where pull request #221's `passesMark` is on
      `main` when this is built, the field is passed to it as a held item is. It is not passed
      as `outcome: 'refused'` with `unanswered: true`, which mean a claim the tracker refused or
      left unanswered. A build on a fresh branch sets no `holdsMark` (5.4), and neither does a first run on a waiting item, such as one
      whose specification was closed unmerged. A test for the scenario of the requirement this task names
- [ ] 13.62 *A two-phase run keeps its tree from the sweep*: before each model step after the
      worker, and every 30 minutes while 13.59's wait lasts, `runItem` sets the tree's root
      directory's modification time to now, so that `sweepAbandonedTrees` (`src/sweep.ts`), which keeps a
      tree younger than `SWEEP_AFTER_MS` by the newest of its birth, modification and change
      times, does not delete it. `SWEEP_AFTER_MS` is unchanged; its comment says that a
      two-phase run renews its tree's age, so the threshold covers one step, not a whole run. A
      test for its scenario, with the clock and the threshold injected
- [ ] 13.63 *The held store lives only in the run's process*: add `src/held.ts`, an object that
      `runItem` creates for each two-phase run and drops as the run ends, holding in memory each
      model step's transcript and every excerpt of a step's output, the paths left out of the commit, each read's report, the passed
      texts of 13.38, the citations each step reported and the files #216 writes to its
      questions branch for a question #216 stores aside rather than answers, and both privacy marks
      #216 names (an answer more private
      than the item's repository, and one more private than the lore repository); it writes no
      file. After the run's last model step and before its push (13.16), or at an end before
      that, `runItem` writes what it holds, the transcript through the code that writes one and
      the rest beside it, as far as a change in force that withholds texts allows, and writes
      the run's outcome; 13.64's step rows are written as each step ends. Tests for both
      scenarios
- [ ] 13.65 *A phase two on a head that holds its archive archives nothing*: where the head
      already holds the change under `openspec/changes/archive/`, as where a person archived it
      on the branch, the loop starts no archive step, 9.2's prompt names the change by that
      path, and 9.5's body says the change is archived, with the worker's reason where it named
      a requirement as unmet. Tests for its scenario
- [ ] 13.64 *A two-phase run records each model step's cost as the step ends*: as each model
      step ends, `runItem` appends to `executions.ndjson` a row of a kind of its own, which the
      code that counts runs and conditions (`observes`, `conditionOf`, #173's count where #173's code is on `main`, the cycle
      report's run counts) skips. The row carries the role, the step's seat, the step's end time as `at`, and
      its cost, and, for a run answering a mention, #257's answering mark and the requester.
      `runsOf` (`src/budget.ts`), which despite its name selects the rows spend is counted
      from, lets these rows through, so that the spend its callers in `src/wiring.ts` and
      `src/cli.ts` compute counts them; `spendInInstance` (`src/capacity.ts`) and
      `spendByRole` (`src/budget.ts`) count them too, and #140's spend for a run counts them with
      its run row (*An answering run's step rows count as its spend*, with a test for its
      scenario). The run's
      outcome row is written as the run ends, with no cost of its own. For *A run's outcome row
      names its first step's seat, and a condition row its own step's*, the outcome row names the seat
      of the run's first worker step, or, with no worker, of its first model step, and a
      condition row about a seat names the seat its step ran on and counts toward that seat's
      key. For *A two-phase run that is a probe names its probe row*, a two-phase run taken as a
      probe, a resume included, first writes its probe rows, as #228's code has any probe do; `runItem` puts the identifier of each
      of them on every condition row and on the outcome row, and on no step row.
      The first condition or outcome row written is then the one #228's code reads as the run row. Tests
      for the scenarios of each requirement this task names
- [ ] 13.75 *A run enters itself before it claims its item*, *Two runs cannot both enter an item*, *A run renews its entry as each step
      starts*, *A work entry says whose it is and what the run does*, *A run that another has replaced leaves the claim alone* and *A run is at work until its entry goes or grows too old*: add `src/at-work.ts`, which keeps one JSON file for each role on the
      state branch, `at-work/<role>.json`, a map from each item's ref to its entry: `run` (a random id), `by` (`serve` or `run`), `began`, `at` (when the entry was written) and `what` (`worker`, `read`,
      `fix round`, `archive step`, `wait for a seat`, `checks`, `push`, or the name another change gives its step).
      Each change of the file goes through `updateState` (`src/state.ts`), whose `change` function is given the content each try has just read: for a first entry it
      throws where that content shows another run at work, and for a renewal where the entry is not the run's own, so a retry never puts a decision made on an older read into the file. A write that got no answer is tried again as 13.38's code has it, and
      it counts as landed where the file then holds the entry the run was writing, with the same `run` and the same `at`: a renewal's older entry has the same `run`. An entry counts while it is younger than `SWEEP_AFTER_MS` (`src/sweep.ts`): a model step is a worker run and
      ends at the worker's ceiling, a wait ends within 13.59's 60 minutes, and #189 ends a round of checks at `check_minutes`, 60 at most. For each run of a role whose `workflow` is `two-phase`, `runItem`
      writes the first entry before `takeClaim`, renews it before each step, wait and round of checks and just before 13.25 logs the run record, or before the push of a run that logs none, and removes it last, after the claim is
      released and the outcome row written. Tests for each scenario, with the clock injected, and one
      in which two `change` calls read the same version. Build this after #242's code is on `main`
- [ ] 13.76 *What asks whether a run is at work asks the at-work file*, *A process that takes over clears its predecessor's entries* and *A left claim is taken up only under a work entry*: for a two-phase
      role `runAtWork` (`src/loop.ts`, from #141's code) answers from the at-work file and no longer from the label, and each place that asks whether a
      run is at work calls it: 13.25's late finish and named item, 10.4's notice, the check that #242's code makes for an item a worker holds, the one by which #257's code gives a
      mention only an answer, and the one from which #140's code tells an answering worker whether a run is at work and since when (`began`). Where #220 is on `main`, its check
      for an active run before a handoff calls it too; where it is not, file an issue for that. A stop on such an item is left to the run at work, as #242's code leaves it to a worker's run. The cycle reads the file once, beside the
      run records, and `planCycle` passes over an item with a run at work before triage, holding the watermark as #242's code does. Right after #242's takeover, and
      before it adopts anything, the process removes each entry with `by: serve`. It enters itself before it adopts a left claim or gives
      one back. Where another run is at work on the item, it leaves the claim and looks again each cycle. Tests for each scenario. Build this after the code of #140, #141, #242 and #257 is on `main`
- [ ] 13.66 *A resume for a read and a late finish pass the item's gates*: a label naming this Igor's role whose `labeled`
      event names a person, as `main`'s adapter reads for *A label a person added is not a competing
      claim*, counts as no claim. Tests for their scenarios
- [ ] 13.68 *A run waits for a seat in its process for up to an hour*: a waiting run
      holds no seat; each ask of 13.59 goes to `budgetGate` as a new call. Where #242's code
      is on `main`, a refusal because another of the role's workers is running on the seat is
      one that clears without a person, so the run waits. Tests for the scenarios *A waiting run reserves no seat* and *A run whose
      seat another worker took waits like any refused run*
- [ ] 13.70 *A step cut off from outside leaves nothing it wrote*: where a cause of 13.37's table ends a model step, `runItem`
      discards the step's outbox, what the step added to the held store (13.63) and its entries
      in the run's log of commands (13.38), resets the tree as 13.15 and 13.27 do, and goes on as 13.37 has it for that cause. Where the Igor's process dies, the
      held store goes with it, and nothing the step wrote is published. A step `runItem` ends at
      its own silence or length limit is not cut off from outside, so this task's discarding does
      not apply to it. A test for its scenario
- [ ] 13.71 *Each later step starts with an empty outbox*: before a read, a fix round or an
      archive step starts in a run's tree, the loop reads each file the worker's outbox holds,
      through the check #175's code makes on every file read from the worker, keeps what the
      run needs of it (a declaration, a read's report, 9.10's `follow-up-issues.md`), and
      empties the outbox, leaving the index copy that #175's code places there under `igor serve`. Build this after #175's code is on `main`. A test for its scenario
- [ ] 13.73 *A replaced or cut-off process keeps its runs' claims*: where #242's code stops a process's
      workers because another process replaced it or it could not rewrite its serving record, a two-phase run waiting for a seat or between its steps ends with them,
      and `runItem` pushes nothing, releases nothing, posts nothing and leaves 13.75's entry for it. Build this after
      #242's code is on `main`. A test for its scenario
- [ ] 13.72 *Repeated unfinished ends hand the item off*, *Which causes make a run's end an unfinished end*, *That handoff answers the mention that started the run*, *Unfinished ends are counted from the runs' outcome rows*, *An unfinished end the
      state branch refuses is kept in memory* and *An outcome row says `produced` only for published work*: `runItem` marks the outcome row of a run that 13.11 ends because its read ended
      without findings, that 13.25 ends because its run record's write failed or its
      pull request's state could not be read, that 13.75 ends because the write of an entry later than the run's first one failed, or that 13.37 ends because a step failed on its seat, naming that cause. Under `igor run`
      alone, a script that cannot run marks the row too. Before that run releases its claim, count
      the marked rows of the role on the item, this run included, back to the newest run record of the role on
      the item. Where the count reaches `threshold` of `config.conditions` (`src/conditions.ts`),
      return `handed-off` with 14.20's text on the item.
      Post that handoff in place of the one 13.37 gives. Give that result no cure key, since `shouldDefer` (`src/deferred.ts`) defers no item whose handoff carries one.
      The outcome row is another matter: where a step was refused its seat's credential, the row's `cures` holds that cure key, from which `stuck-conditions` counts.
      Where a mention on the item started the run, the third block of 14.20 follows its first. For a mention on the pull request, the reply there is
      the failure line of task 1.5 of #257's change, in which 14.20's `<what>` fills that line's place for the cause. Where the append of the row, or the save of the deferral through `updateState`, fails, keep it in the process: the count reads
      the kept rows, and `dropDeferred` the kept deferrals, beside what the branch holds. Take the row's `outcome` from what the run did and not from `execute`'s result,
      which is `produced` as soon as the worker left
      work: `produced` as *An outcome row says `produced` only for published work* has it, `handed-off`, `stopped` and `lost` for the ends `main` gives
      those names, and `refused` for any other end without publishing. #173's *Another role's successful run lifts
      a set-down* reads this row's `outcome` and `at`, and needs it to lack `workerless`, the mark `src/loop.ts` puts on a
      run that started no worker. Tests for each scenario of the six requirements
- [ ] 13.77 *Work pushed for a mention is done for it*, *Work pushed for a mention is an exception to the rules on its reply*, *Neither a deferral nor a claim holds back a late reply* and *A stop ends a mention still owed its reply*: in #257's function for the table of
      *How a run doing work ends*, first ask 13.25's *Landed* function about the run's record. Where the commit has landed, the
      run's row records the mention `answered` only once the reply is posted, and otherwise `waiting`, even where the reply failed.
      `MentionsSource` hands on no mention named by a record of which the commit has landed, and posts it no wait reply. So no run and no answer-only
      reply starts for it while the late finish still owes the reply, and none starts after a takeover gives the run's claim back. None starts either where the mention chose an option of a question
      the Igor asked, for which #257's *An option a mention chose is acted on at most once* would have a later run answer. Where only the deferral gate or a claim holds the item, the late finish
      still makes a reply to a mention that is a comment of its own, 14.24's or 14.30's, though 14.30's only once the message it links is posted.
      Before the late finish logs the row that closes a record whose mention got no reply, it marks the
      mention unanswerable with `recordReleased` (`src/mentions.ts`). Before the run or a late finish posts the reply, it looks for a
      stop said on the item or the pull request since the push, whether or not the stop still holds the item. Where there is one, it records the mention
      `answered` in a row of the kind `recordReleased` writes, and logs a row that the reply is dropped, after which the reply is no longer among the writes left.
      Where the comments cannot be read for a stop, it leaves the reply to
      a later cycle. Where the commit has not landed, #257's table decides alone: where a run ends without publishing (13.59), mark its outcome row
      with a field saying so. Task 1.5 of #257's change leaves that field to this change, and its table reads the field as a cut-off. Test that the mention waits.
      Build this after #257's code is on `main`. Tests for each scenario of the four requirements

## 14. The texts people read

Each text below is the wording to build. A `<name>` in angle brackets is filled in by the loop.
Each may be reworded in review of this change. Build the wording this file holds on the branch
when phase two starts.

**The sentence on how to restart the item** is not written out in the item handoffs below, 14.20,
14.22, 14.26 and 14.28, because `composeHandoff` (`src/handoff.ts`) puts it after their text. Tasks 3.4
and 3.6 of #141's change hold a few such sentences and the rule that picks one. For a run started
from a person's label, that sentence says to add the label again. On the Igor's own open pull request
that would start nothing, so the rule never gives the sentence to a catch-up. Never give it to any other
run on that pull request either. Under that rule, a run that pushed only a branch with no
pull request counts as having published nothing. These four handoffs take nothing else from
`composeHandoff`: not its opening words, and not its lists of what was done and what is left.

**A comment that answers a mention** opens with the line that `replyTo` (`src/mentions.ts`) writes, `In reply
to` and the mention's link, with a blank line beneath it. #140's mentions source counts only such a
comment as a reply, so without the line it would hand the mention on again. By *Only a handoff that
defers the item answers a mention whose run has not replied*, a handoff that defers nothing, such as
14.22's, answers no mention and has no such line. A handoff on a mention's third failed try has the line, since that requirement counts it as a reply. For a mention on
the item, a handoff that defers the item, such as 14.20's, 14.26's or 14.28's, or a lost claim's message, is the comment, and opens with the line. For a mention
on the pull request, the comment is a separate reply there, which task 1.5 of #257's change builds and
which answers the mention and links the handoff, so the handoff needs no such line. The replies of 14.24 and 14.30 open with the line where
the run record names a mention. `replyTo` breaks up every HTML comment
in the text it is given, so add 13.25's hidden line, by which a late finish knows a run's own writes, to
what `replyTo` returns and not to what it is given.

- [ ] 14.1 The specification marker in a phase-one pull request's title (6.6). The marker is
      the prefix in the block below, which shows it with `<issue's title>` after it, one space
      between them. Phase two drops the marker (9.5). Task 6.6 first strips from the issue's
      title each closing keyword, such as the `Fixes` of `Fixes #12`:

      ```text
      SPEC: <issue's title>
      ```

- [ ] 14.2 Two texts in a phase-one pull request's body (6.5). The first opens the body. It
      simplifies whose review counts; tasks 4.0 to 4.3 hold the rule. The second introduces the
      list of dropped paths, and is left out where no path was dropped:

      ```text
      Specification only: my work on this pull request so far is an OpenSpec change and no code. An approving review from a person with write access starts the implementation, which lands on this same pull request. If somebody else has added files outside the specification, I list them once in a reply, and only an approval given after that reply starts the implementation.
      ```

      ```text
      My runs also changed these paths, which are not published here:
      ```

- [ ] 14.3 The sentence a resumed run adds to its claim message (9.1). Phase two on a fresh branch
      after a merged spec names the merged pull request. `<what>` is one of these:
      - a revision at phase one: `revising its specification, as a <source> asked`
      - phase two: `implementing its specification`
      - a revision past phase one: `revising its implementation, as a <source> asked`
      - a run made only for a read (13.15): `running a consistency read of its change`

      `<source>` is `mention` where a mention started the run, and otherwise `review`:

      ```text
      Continuing pull request #<number>: <what>.
      ```

- [ ] 14.4 The merged-spec notice, posted on the item after a specification merged without an approval
      (10.3). It simplifies which replies count; task 10.4 holds the rule. Beneath it the loop adds
      the second block, an HTML comment that GitHub does not show, which is the fixed line
      10.3 looks for and is not open to rewording:

      ```text
      The specification for this issue was merged in #<number> before any of it was built, and it carried no approval that starts a build.

      Reply "build" if you want me to build it. Only a reply that starts with that word, from a person with write access, counts. If you don't want it built, close this issue or leave it as it is.
      ```

      ```text
      <!-- igor:merged-spec-notice <owner>/<repo>#<number> -->
      ```
- [ ] 14.5 The answer the worker ends phase two with (9.3, 13.32). The prompt asks for one of
      the two lines below as the last line of the worker's final message, the worker putting
      in place of `<reason>` one line saying what is unmet. The loop reads no other last line
      as an answer, and takes the worker's reason for the body from the second:

      ```text
      Every requirement of the change is met.
      ```

      ```text
      Not met: <reason>
      ```
- [ ] 14.6 The reply of 13.33. The first block is what a person reads, with the paths where
      `<paths>` stands, one to a line, each as a code span. The second is the fixed line 13.33 looks
      for, an HTML comment that GitHub does not show, placed beneath the first block in the
      same comment; it is not open to rewording:

      ```text
      No build of mine has changed this pull request, and it now changes these files outside the specification:

      <paths>

      I have not started the build. Take those changes off the branch and approve again, and I build from the specification alone. Or approve again as it stands, and I build on top of them.
      ```

      ```text
      <!-- igor:spec-moved-on -->
      ```
- [ ] 14.9 The line a run adds to the body for each person it asks again because its push ended their review
      (13.35), with the reviewer's login where `<login>` stands and the short id
      of the record's commit where `<commit>` stands. `<what>` is `my merge of the base branch` for a catch-up,
      `edits that answer a consistency read` for a run made only for a read whose fix round
      changed something, `the record of a consistency read` for any other run made only for a read, and `my changes` for any
      other run. The wording is a
      first version for the repository's owner to review, and may be reworded:

      ```text
      @<login>'s review no longer counts, because I pushed <what> after it. That push holds commit <commit>. I am asking for a new review.
      ```

- [ ] 14.18 The handoff a late finish posts on a pull request, open or merged, once a write that the late finish owes has
      failed for a day (13.25, *What cannot be written is handed off*).
      `<commit>` is the short id of the record's commit. `<pushed>` is `It pushed commit <commit>.`, or, after a
      phase two that implemented nothing (9.4), `It started from commit <commit> and pushed nothing.`
      `<writes>` lists each kind of write left, joined
      by `and`: `the title`, `the body`, `the body's opening line`,
      `the reply to the review or mention that the run answered`,
      `the message on the issue`, `the handoff on the issue about an error in the change`,
      `the follow-up issues for unfinished tasks`, `the links from the archived tasks to their follow-up issues` and
      `the review request`. The wording
      is a first version for the repository's owner to review, and may be reworded:

      ```text
      A run of mine ended before it had made all its updates, and I could not make the rest. <pushed> Left for a person to do: <writes>.
      ```

- [ ] 14.20 The handoff on the item when a role's runs keep ending unpublished
      (13.72). `<n>` is the count. `<what>` names each kind among the
      counted ends, joined by `and`: `the consistency read ended without a report`, `the run record
      could not be written to the state branch`, `the run's entry in the at-work file could not be written`, `GitHub did not say whether the pull request was still open`, `spec-check could not run`, `an AI account I run on
      failed or refused my login`. The third block follows the first where a mention on the item started the run.
      Where the run has read that the Igor's own pull request for the item is open, the second block
      follows the sentence on how to restart. `<review>` is `approves or requests changes` at phase one, and `requests changes`
      past it, where an approval starts nothing. The wording is a first version for the repository's
      owner to review, and may be reworded:

      ```text
      I have stopped working on this item, because <n> of my runs on it ended before they could publish anything. What went wrong: <what>.
      ```

      ```text
      A new review of #<number> that <review> also has me take this up again.
      ```

      ```text
      So I could not do what you asked. Once the fault above is fixed, mention me again.
      ```

- [ ] 14.21 The line that opens a pull request's body after a phase two pushed work it asked no
      review for, after a lost claim (13.2) or an error in the change (13.11). It may be reworded so long as it says that the pull request holds code, that the run that wrote it stopped
      early, and that an approval starts no further work:

      ```text
      This pull request holds an OpenSpec change and code for it. The run that wrote the code stopped before the work was ready for review, so the code may be incomplete. An approving review starts no further work. I left a message on the issue this pull request answers. To ask for more work, request changes here.
      ```

- [ ] 14.22 The handoff on the item where a removed seat file ended a step after the worker and the
      run ended without publishing (13.49). The handoff defers nothing and answers no mention. It may be reworded so long as
      it says that nothing was published:

      ```text
      The seat this run was using was removed before the run finished, and no other seat was free for it, so nothing was published.
      ```

- [ ] 14.23 What a late finish adds to a body (13.25, *A late finish keeps the title and body it
      finds*). After a phase two, the first block takes the place of the first text of 14.2, or opens
      the body where that text is gone, and the second follows it. After any other run, the second
      alone goes beneath the body's opening line. `<commit>` is the short id of the record's commit.
      Both may be reworded so long as the first says that the pull request holds code and the second
      that the run ended before it could describe its work:

      ```text
      This pull request holds code written for an OpenSpec change.
      ```

      ```text
      My run ended after it pushed commit <commit> and before it could update this description, which says nothing of what that run pushed. To see that, look at that commit and the ones pushed with it.
      ```

      Past phase one this sentence follows the second block:

      ```text
      If the change is still under `openspec/changes/` and not in its `archive/` directory, it is not finished.
      ```

- [ ] 14.24 The reply a late finish posts (13.25). `<answered>` links each review or mention the
      record names, joined by `and`. The second block takes the first's place for a phase two that
      implemented nothing (9.4). Both may be reworded so long as each links what it answers, names the
      record's commit and says that the run ended early:

      ```text
      In answer to <answered>, I pushed work that includes commit <commit>. My run ended before it could say here what it changed, so look at that work on this pull request, and ask me here about anything it leaves open.
      ```

      ```text
      In answer to <answered>, my run started from commit <commit>, implemented nothing and pushed nothing. If it edited any files of the OpenSpec change, those edits are not published, and it ended before it could list them. A new approving review starts another try.
      ```

- [ ] 14.25 The body of a follow-up issue a late finish files (9.10). `<task>` is the task's text from
      the archived `tasks.md`, without its `(issue: <title>)`, and `<change>` the change's name. The
      adapter's non-closing reference to the item follows. It may be reworded so long as it holds the
      task's text and links the pull request:

      ```text
      Pull request #<number> archived the change `<change>` with this task left to do:

      <task>
      ```

- [ ] 14.26 The handoff on the item that a late finish posts for an error in the change (13.11). The
      second block follows the sentence on how to restart. Both may
      be reworded so long as the first says that no consistency read was recorded and how to see the error:

      ```text
      I pushed commit <commit> to pull request #<number>, but spec-check's script found an error in its OpenSpec change, so no consistency read is recorded and that run asked nobody for a review. It ended before it could name the error here. To see the error, run `spec_check.py check` on that commit. If that shows no error, the error was in edits that I have since discarded.
      ```

      ```text
      A new review of #<number> that requests changes also has me take this up again.
      ```

- [ ] 14.27 What the handoff about an error in the change adds after a catch-up (13.38). `<logins>` lists
      the people whose review the merge ended, and `<paths>` the dropped paths, each as a code span. Each of the last two sentences is left out
      where it would list nothing. It may be reworded so long as it says that the merge was pushed:

      ```text
      I resolved the conflict between pull request #<number> and its base branch, and pushed the merge. That ended the reviews of <logins>, and I have not asked for new ones. I changed these files too and did not publish them: <paths>.
      ```

- [ ] 14.28 The handoff on the item that a run posts for an error in the change (13.11). `<errors>`
      lists each error by its check, file and line. `<where>` is one of these:
      - a run that pushed onto its pull request: `I pushed my work to pull request #<number>, commit <commit> included.`
      - a run with no pull request: `I pushed my work to the branch <branch>, which has no pull request.`
      - a run made only for a read: `I was reading pull request #<number> at commit <commit>, and pushed nothing.`

      Where the script found no error before the run's fix round, and so the error lay in what that round
      wrote, the second block follows the errors. After a catch-up, 14.27's text comes next. After a phase-one
      run that is no catch-up and dropped paths, the second text of 14.2 comes next, with the paths beneath it. The
      sentence on how to restart comes after all of these. Where the pull request is open, the second block of 14.26
      follows the sentence on how to restart. It may be reworded so long as it says that the read could
      not be recorded and quotes none of a file's text:

      ```text
      spec-check's script found an error in the OpenSpec change, so I could not record its consistency read, and this run has asked nobody for a review. <where>

      <errors>
      ```

      ```text
      The error was in edits I made after the read. I have discarded them, so nothing on the branch holds it.
      ```

- [ ] 14.29 What the Igor adds beneath its answer to a mention on an item where 13.74 holds work back: the first block after a merged
      specification, the second after a merged implementation. `#<number>` is the merged pull request, and `<role>` the answering Igor's role:

      ```text
      The specification for this issue was merged in #<number> with no approval that starts a build, and by my rules a mention doesn't start one either. To have me build it, a person with write access can reply with a comment that starts with the word "build". It counts only below my notice about the merge, so if that isn't on this issue yet, wait for it. Or add the label `igor:<role>`, after removing it if it is already there. Whoever runs me can instead run `igor run --claim` with this issue's number.
      ```

      ```text
      The work on this issue was merged in #<number>, and by my rules a mention doesn't start more work on it. To have me work on it again, add the label `igor:<role>`, after removing it if it is already there. Whoever runs me can instead run `igor run --claim` with this issue's number.
      ```

- [ ] 14.30 The reply on the pull request to a mention whose run lost its claim (13.2). The run posts the text below. A late finish
      posts the first block of 14.24 in its place, since it has to say that the run ended before it could write its own reply, and adds this text's last sentence. `<message>` links the
      message on the item. The text below may be reworded so long as it names the record's commit, says that the work may be incomplete and
      links the message:

      ```text
      I pushed work for this in commit <commit>, but I lost my claim on the issue before my run finished, so the work may be incomplete. My message on the issue says more: <message>.
      ```

## 15. What the loop's own checks run

- [ ] 15.1 *The loop's own checks run nothing from the worker's tree* and *`igor run` links spec-check for a
      two-phase role*: the loop finds
      spec-check's script at `<skills_dir>/skills/spec-check/scripts/spec_check.py`. Where
      #174's code is on `main`, `<skills_dir>` is the directory #174's code resolves for its
      requirement *Skills come from one plugin directory the server names*, and for a
      two-phase role spec-check joins the skills that `igor run` links into the directory
      `igor run` assembles, which is `<skills_dir>` for that run. Until #174's code is on
      `main`, `<skills_dir>` is `IGOR_SKILLS_DIR` from the server's environment, or
      `/opt/igor/skills` where that is unset: the variable and the default #174 uses.
      The loop finds `openspec` on the `PATH` of the Igor's own process, and its code holds, as a
      constant next to the script's path, the oldest `openspec` version the script accepts:
      1.16.1 for the shared-skills commit that 15.2 pins. 13.3, 13.10 and 9.3
      run these two and no other copy
- [ ] 15.2 *A read that could not be made is retried by a new run* and *A script
      that lacks the `openspec` it needs counts as a script that cannot run* say what an Igor
      lacking either tool does.
      Lacking the script, it records no read. Lacking `openspec`, it records none either,
      since the script needs `openspec` 1.16.1 or later (`design.md`, *Measured*), and it
      archives nothing. This task and 15.3 keep a deployed Igor from
      lacking them. In
      the `Dockerfile` that #192 adds (do this task only after that file is on `main`): install
      `@fission-ai/openspec` globally, pinned at a version no older than the one spec-check's
      script requires, and install the spec-check skill into `/opt/igor/skills/skills` with
      `skills.py install`, the installer the shared-skills repository ships. #174's task 5.1
      takes three steps for the skills it pins: it clones shared-skills to
      `/opt/igor/shared-skills` at a pinned commit, writes
      `/opt/igor/skills/.claude-plugin/plugin.json`, and runs `skills.py install --no-hook`
      with `SHARED_SKILLS_TARGET=/opt/igor/skills/skills`. That task of #174 writes
      those steps into `docs/deployment.md` for an operator's host and puts nothing in the
      image. So this task adds the three steps to the `runtime` stage, for spec-check and
      for whichever of the skills #174 pins the `Dockerfile` then lacks, from the one clone
      and pin. The pin is the commit #174's task 4.1 chooses; where that commit's
      `spec_check.py` lacks the `check` or `sign` command, move the pin forward to one that
      has both, change the commit that #174's doc section names to match, and check again
      that the new commit carries what #174's task 0.2 lists; where the pinned script needs an `openspec` newer than 15.1's constant says,
      raise the constant and the `openspec` version this task installs. Where the `runtime`
      stage already has the three steps, this task only adds `spec-check` to the install
      command. It also adds `spec-check` to the command in the doc section that #174's task
      writes, where that section exists. Install `openspec` in the `base` stage, beside the other pinned tools and under that
      stage's version check, so that the `development` stage and CI carry it too; install
      the skill in the `runtime` stage, before its `USER node` line, since the clone is
      root's. Add to the `runtime` stage, also before that line, a check that fails
      the build where the skill's commit is not the pinned one; `openspec` is checked once,
      in `base`
- [ ] 15.3 `docs/deployment.md`, in three places (the section "What the machine needs",
      the table of pinned versions that #192 adds, and the section "Docker"): say that a
      two-phase role needs `openspec` and the
      spec-check skill, where 15.1 has the loop look for each, and how to install each on a
      host that does not run the image, in the same steps as any other skill's install.
      The doc counts the programs that must be on the path. Add `openspec` to that list. spec-check's
      script is Python, so add `python3` as well where the list does not yet hold it, for a
      host that does not run the image. Correct the count to the list's new length. Say what a role does
      without them. Without spec-check's script no read is recorded and no review is requested, and
      after repeated cycles a stuck condition opens that names the cure; while it is open,
      the role's processes on that host keep running and take no new item. Without
      `openspec` the same happens, because spec-check's script cannot run without it. No
      change is archived without `openspec` either

## 16. The model

- [ ] 16.1 The four models `model/RunLifecycle.tla`, `model/RunRecord.tla`,
      `model/MergedSpecs.tla` and `model/RunsAtWork.tla`, their configurations and negative configurations, and the workflow `.github/workflows/tla-two-phase-lifecycle.yml`
      ship with this change; this task writes none of them. Each model's opening comment says what
      it covers and what it leaves out. Each rule that a model checks is one of its constants,
      described where the module declares it; under that constant's negative configuration TLC must
      find a violation, and each invariant's comment names the requirement it checks. The task is to
      build 13.2, 13.16, 13.59, 13.60 and 13.63 so that each constant of `RunLifecycle.tla` holds in the
      code, and 13.25 so that each constant of `RunRecord.tla` does. In 13.25, write the function that
      picks a run's writes to match the operator `Makes` in `RunRecord.tla`. Build 10.2 to 10.10 so that
      the code keeps each rule that a constant of `MergedSpecs.tla` switches, and 13.75 and 13.76 so that it keeps
      each rule that a constant of `RunsAtWork.tla` switches. Where the build has to depart from a rule, change the model and its
      configurations first and run TLC. The workflow runs every configuration; when a configuration
      that must pass is added under `model/`, it is added to the workflow's list, while each one under
      `model/negative/lifecycle/`, `model/negative/record/`, `model/negative/merged/` and `model/negative/atwork/` runs by glob.
      The comment of each file in `model/negative/merged/` and `model/negative/atwork/` names the property TLC must break, and
      `model/check_negative.py` checks that it broke that one
- [ ] 16.2 `openspec archive` moves this change's directory, `model/` with it, under
      `openspec/changes/archive/`, where the workflow still finds it. In the same commit as
      the archive, move `model/` on to `openspec/specs/two-phase-workflow/model/`, where
      spec-check keeps a capability's models, and change the workflow to match: its two
      `paths` lists, the `cd` line of both jobs and its opening comment name that directory
      and no other
