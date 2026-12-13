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
- [ ] 1.4 Record the error GitHub returns when a draft pull request is created on a
      repository that offers none, such as a private repository on a free plan, so that
      13.39 can tell it from any other refusal. `design.md` holds what is assumed until then
- [x] 1.3 Confirm that `Answers #n` in a pull request body closes nothing on merge, and still
      produces the `CROSS_REFERENCED_EVENT` that `inFlightFrom` reads. The event was measured on
      2026-09-28 (issue #139 ← PR #140), and the merge on 2026-12-05 (igor-throwaway-tests
      issue #24 ← PR #25); `openspec/specs/two-phase-workflow/decisions.md` holds both

## 2. The role setting

- [ ] 2.1 Add `workflow` to `ROLE_KEYS` and to the `Role` interface in `src/role.ts`, with
      `WORKFLOWS = ['one-phase', 'two-phase'] as const`
- [ ] 2.2 Parse it with override semantics, the way `seat` is parsed in `src/role.ts`,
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
      specification holds other paths (the phase itself is read from 13.32's trailer on the
      branch's commits); the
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
      never the `permission` string. #140 builds this read and its per-cycle cache in
      `src/github.ts` (its task 2.1): call that one. Build it here, in that file, only if
      #140's code is not on `main` when this task starts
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
      actionable review, alongside an own artifact that cannot merge
- [ ] 5.3 `planCycle` finds these by scanning every result, next to the catch-up scan
      (`src/loop.ts`). They go into a `toResume` list beside `toCatchUp`
      (`src/loop.ts`), carrying whether they are to be revised or implemented. A conflicting
      artifact goes to `toCatchUp` first and is resumed on a later cycle
- [ ] 5.4 *A resumed item passes the stop gate and the deferral gate*: put `toResume` through
      the stop gate and the deferral gate as `toCatchUp` goes (`src/loop.ts`), then through the
      lane. The lane's `age` constraint is not applied to a resumed item;
      every other lane constraint is. A resumed item does not hold its source's watermark back,
      and no triage call is made for it
- [ ] 5.5 Record a resume decision with a stage of its own, `resume`, as `recordDecisions`
      records a catch-up with `stage: 'catch-up'` (`src/loop.ts`)
- [ ] 5.6 Tests: approved → resumed; approved while a draft → resumed; changes requested →
      resumed; awaiting review → skipped; an approval after phase two published → skipped; somebody else's → skipped;
      stopped, held by another party or excluded by the lane → not resumed; an item older than
      the lane's `age` constraint allows → resumed; approval found with
      the item's `updatedAt` untouched
- [ ] 5.7 *An actionable review answers a handoff* (`work-triage`): at the deferral gate that 5.4
      puts `toResume` through (`src/loop.ts`), a deferred item passes where the open artifact
      the Igor itself opened for it carries an actionable review submitted after the handoff
      that deferred the item. Compare the `submittedAt` that task 3.1 reads for the review with
      the time of that handoff, and keep that time in the deferral record if it holds none
- [ ] 5.8 Tests for each scenario of *An actionable review answers a handoff* and *A two-phase reply on
      the pull request defers nothing*, and for the scenarios *A specification of one's own
      whose read is due is a candidate* and *A change request past phase one is a candidate* of
      *An own two-phase artifact with a review or a read waiting is not skipped as in flight*
- [ ] 5.9 *The phase rules bind only while the role's workflow is two-phase*: `planCycle`
      (`src/loop.ts`) passes the effective `workflow` of the Igor's role, as task 2.2 parses it
      (`src/role.ts`), to `actionableReview` (5.1). Unless the value is `two-phase`,
      `actionableReview` returns nothing. `universalSkip` (5.2) then lets no item through on
      account of a review, and the deferral lift of 5.7 never applies. Do not change
      `staleOwnArtifact` or the catch-up. Tests for each of that requirement's scenarios
- [ ] 5.10 *The question about a merged specification is answered only with write access*
      (`work-triage`): the deferral gate (`src/loop.ts`) keeps an item deferred by the question
      of task 10.3 until a person whom task 4.1's permission read finds to have write access
      comments on the item, or hands the item to the Igor as 10.3 reads a hand-over. No other
      comment and no edit lifts that deferral. Tests for each of the requirement's scenarios

## 6. Phase one

- [ ] 6.1 For a two-phase role, `workerSystemPrompt` (`src/execute.ts`) asks for an OpenSpec
      change under `openspec/changes/` in the trusted channel: proposal, design, spec deltas,
      tasks, and nothing outside that path
- [ ] 6.2 *Phase one publishes a specification and nothing else*, *Phase one keeps
      worker-user's stops on a path it drops* and *A phase-one run that lost its claim commits
      only the specification*: in `src/execute.ts`, filter the result of `carried(changed)`
      (`src/worktree.ts`) to the specification path, as a second filter after the carry rule;
      each dropped path becomes a `Refusal`, named where *Phase one names each change it does
      not carry* (`task-execution`) says. #175's path checks run on every changed path before
      this filter. Entries `changes()` marks unreadable pass through the filter to #120's
      `publishing` step, save on a commit made after a lost claim (13.2's, or a phase-one run's), where #120's lost-claim rules handle them. Test
      each scenario of those requirements, of *Phase one names each change it does not carry*,
      and of *Catching up a spec carries the base's own changes*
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
      phase one with nothing to publish hands off* and *A phase-one artifact says it is a
      specification and closes nothing*, including a `Fixes #n`
      in the transcript and a closing keyword in the item's title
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
      passes the title and body through #217's `redact`, as `openPullRequest` does, with a test
      like #217's tests for each posting path
- [ ] 7.3 Re-request review from named people through `requestReviewers` (`src/github.ts`),
      and build *A person the code host refuses to ask is listed as refused*, with tests for
      its scenario.
      The run requests each login in a call of its own, so that a refusal names one person. A
      request the code host answers with a 4xx refusal, other than the 408, 429 and rate-limit
      403 that 13.38 counts as no answer, still counts as made, so no later cycle
      repeats it, since the host would refuse it again, as it refuses a person who cannot
      review; a call that gets no answer in 13.38's sense counts as not made. The run adds each
      login so refused to its review-request entry, which 13.25 reads. Where pull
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
      delimiters, and phase one's filter applies
- [ ] 8.3 After a commit: reply on the pull request naming the change requests answered and
      saying what changed, re-request review from each author of an answered change request,
      and release
- [ ] 8.4 With nothing to commit: a reply on the pull request naming the change requests it
      answers, and only those, saying why (the reply is what marks them answered), and a release
      that does not defer the item
- [ ] 8.5 Call `resumeItem` wherever `catchUpItem` is called: once in `serve` (`src/serve.ts`),
      and at both `catchUpItem` calls inside the `run` command in `src/cli.ts`
- [ ] 8.6 Tests, including that a revision which changes nothing is not retried on the next
      cycle
- [ ] 8.7 *A phase-one revision rewrites the artifact's body*: in 8.3, between the commit and
      the reply, and before the release, build a new body with `prBody` as 6.5 does and replace
      the pull request's body through the operation of 7.2. The excerpt is from the revising
      run's transcript. The dropped paths are those in the old body's list, parsed from its
      code spans, followed by those the revising run dropped, each path once. Leave the title
      alone. Skip all of this where the claim was lost before publishing (13.2). Tests for the
      three scenarios of that requirement

## 9. Phase two

- [ ] 9.1 The claim message of every resumed run, a revision's (8.1) as well as phase two's,
      names the artifact being resumed with the sentence of task 14.3 (`claimMessage`,
      `src/claiming.ts`). Its existing sentence telling a person how to stop the Igor is
      unchanged
- [ ] 9.2 The worker is asked to implement the tasks of the change on the branch. The approving
      review's comments are data. No path filter applies, and the role's action space does
- [ ] 9.3 *Phase two's worker says whether the change is ready to archive*, *The archive is a
      second step, after the consistency read* and *An archive that is not checked is
      discarded*: phase two's system prompt (`workerSystemPrompt`, `src/execute.ts`) asks the
      worker to leave the change open, and to end its final message by saying either that
      every requirement of the change is met, whatever tasks are ticked, or which requirement
      is not. Where the message names one, or says neither, the loop starts no archive step,
      and the pull request's body (9.5) says that the change is open and shows the worker's
      reason in a fenced block whose fence is longer than any run of backticks in the text, a block in which GitHub reads no `@` as a mention (13.21). Where the message says every requirement is met, the loop starts the
      archive step once the consistency read and the fix round are done (13.10, 13.14), or
      straight after the worker's commit where no read is due (13.3). The archive step is a
      new worker run on the same tree, with a fresh prompt that asks for two things: the
      follow-up file of 9.10, then `openspec archive` on the change. The loop never runs that
      command itself. The loop commits the archive only where three things hold. The step
      ended with the change under `openspec/changes/archive/`. `openspec validate`, run on the
      tree with the `openspec` the Igor itself has installed, passes. And every `(issue:
      <title>)` the step wrote has a `## <title>` heading of the same title in the follow-up
      file (9.10), and no two tasks carry the same title; an absent file has no heading, so it fails this only where the step wrote a pointer. The loop
      checks all three before it files any issue, and puts the commit after the read's commit.
      Where one does not hold, the loop resets the tree to the branch's head as it was when the
      step began, and the pull request's body (9.5) gives the reason, and names each task whose
      pointer had no heading or shared its title with another task's. *The archive step is budgeted and confined to `openspec/`*:
      the step goes through the budget gate like any worker run. Where the gate refuses it, a
      seat's limit cuts it off, or it changed a path outside `openspec/`, the loop commits
      nothing from the step, resets the tree as above where the step ran, and has the body say
      which of the three happened and name each such path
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
      #257 adds; build this task after #257's code is on `main`. Where none of those cases holds, before
      the archive is committed, the loop files through the tracker adapter one issue for each heading
      whose title a ticked task carries, where `tasks.md` held that task unticked both at the commit before
      phase two's first commit on the branch and when the archive step began, and replaces that task's `(issue: <title>)`
      in the archived `tasks.md` with the issue's link. Where a task's pointer names a
      heading that fails that test, the archive is discarded as in 9.3 and the body names the
      task. A heading no task carries is left unfiled and named in the body. This serves *A follow-up issue is filed for a task,
      after the archive is checked* and *A follow-up issue is filed only for a task the approved
      specification held*. For *A follow-up issue notifies nobody and is filed
      once*, the loop opens each issue through #257's `createIssue`, under which no `@` notifies
      anybody (`surface-adapter`'s *A tracker adapter opens an issue*), and ends
      each issue's body with the non-closing reference to the item (6.4). Where an open issue
      that the Igor's own App authored already exists whose title is the heading's and whose body ends with
      that reference, the loop uses that issue's link for the heading's task and files no
      second issue
- [ ] 9.11 Tests for each scenario of the requirements that 9.3 and 9.10 name
- [ ] 9.4 Nothing outside `openspec/changes/` means no commit, an unchanged title and body, a
      reply on the pull request naming the approval it answers, and a release that does not
      defer the item
- [ ] 9.5 *Phase two rewrites the artifact's title and body* and *Phase two asks the role's reviewers for review*: after the commit and any read that is due (13.3), update the title (drop the marker) and the body (the code and the
      spec, and `linkage`). Note a change to the item's title, body or labels after the approval
      (3.3). Request review from the role's `reviewers`, and release
- [ ] 9.6 The budget gate is consulted exactly as `runItem` does. No seat means no claim, and
      the item is not deferred
- [ ] 9.7 Tests for each scenario of the requirements that 9.2, 9.4 and 9.5 build: *Phase two
      implements on the same branch*, *Phase two asks the role's
      reviewers for review*, *Phase two rewrites the artifact's title
      and body* and *A phase two that implements nothing hands off*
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
      added at the end, implementing the merged change's tasks, and nothing is asked
- [ ] 10.3 *A spec pull request merged without an approval defers its item* and *A hand-over
      is the go for a spec merged unapproved*: where the merged artifact carried no actionable
      approval, read the item's holder field as `work-claiming`'s hand-over check reads it,
      and read who made the hand-over from the item's timeline. Where the field names the Igor,
      task 4.1 finds that the person who put it there has write access, and the timeline dates
      the hand-over after the artifact's merge (before the Igor's question or after it),
      nothing more is asked and the item is not deferred: the next run is phase two on the fresh `-build` branch that 10.2 describes,
      implementing the merged change's tasks. Where the artifact carried no actionable
      approval and there is no such hand-over, as where the label is older than the merge,
      defer the item and post the question of task 14.4. Reuse #141's code for deferring and asking, and build this after that code is on `main`. The loop writes a fixed, machine-readable line in the
      question. Before asking, look for that line among the item's comments authored by this
      Igor's own App account. Where it is found, post no second question; the item is still
      deferred. So that text a worker wrote cannot carry the line, remove it from every other
      text the Igor posts on an item or a pull request, as task 3.5 removes the line that
      marks a review answered
- [ ] 10.4 *Only a person with write access restarts an item whose spec merged unapproved* and
      *Neither a stop nor an edit restarts an item whose spec merged unapproved*: a comment on
      the item after the question restarts the item only where its author is not a `Bot`
      account and has write access, read by the permission read of task 4.1. That comment makes the
      next run phase two, on a fresh branch from the merged artifact's base branch, implementing
      the merged change's tasks. A comment that `work-claiming`'s stop check reads as a stop is
      left to that check, which stops the item, and is never counted as the restarting
      comment. An edit to the item's title, body or labels restarts nothing. A comment from
      anyone else leaves the item deferred
- [ ] 10.5 Tests for each scenario of the requirements that 10.2 to 10.4 name, and for
      the scenario *A review on a merged artifact is judged as it stood at the merge*
- [ ] 10.6 *A phase two on a fresh branch that implements nothing hands off on the item*: where
      phase two on the fresh `-build` branch ends with nothing outside `openspec/changes/`
      changed, open no pull request, post a handoff on the item saying that nothing was
      implemented, release the claim, and make the record `work-triage` keeps for a handed-back
      item. That record holds back each way phase two starts on that branch (10.2, 10.3 and
      10.4) until the handoff is answered
- [ ] 10.7 Tests for the scenario of the requirement that 10.6 names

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
      phase is read from the artifact. In §5.4, rewrite the existing passage that defines "authorized" (it names the
      store-level `reviewers`) to say: authority is write access alone, the store-level
      `reviewers` confer none, role-level `reviewers` say whom to ask, and a `Bot` account's review, another
      Igor's included, has no authority
- [ ] 12.3 `docs/architecture.md`, the passage on how a tracker and a code host are linked
      ("GitHub Issues reads `Closes #123` in a pull request body"): add that a two-phase
      role's specification pull request refers to its issue with `Answers #123`, which
      closes nothing, and that phase two's rewritten body of that pull request (or the body
      of the `-build` pull request) carries `Closes #123`
- [ ] 12.4 `docs/seats.md`, wherever it tells a seat's owner how much of a window an Igor
      leaves them (`(1 − reserve)` on `main`; under #143 and #171, the part of the window their rewrites of
      that page say an Igor leaves the owner), and `docs/architecture.md` §6.5 and §6.5.1, where they say a person's reserve is
      never spent, that a role may never consume more than its share, and that the reserve is
      checked first: add that a read's fix round, the read after it and a step's calls before a
      push may spend past a reserve and the role's `budget_share`: the fix round and the read
      after it on the seat of the read before the fix round, and a step's calls on the seat of the
      last read, fix round or worker before the step, as `seat-budget`'s *A call admitted with the run before it may spend into the
      reserve* has it

- [ ] 12.5 `docs/architecture.md` §6.4 and §5.0.2: add to §6.4 that a run whose consistency
      read waits, or whose read or fix round the budget refuses, releases its claim with no
      handoff, because its pushed branch already holds the work and a later cycle makes the
      read. The exception is a run every seat of which is under a stuck condition: it posts
      the handoff that condition requires. Write the release with no handoff as the exception to §6.4's rule that exhaustion produces a posted
      state-of-work. Retitle §5.0.2 and qualify its opening paragraph, which say correctness
      never depends on state, and add to it that a two-phase run does not push while its transcript
      cannot be put in the held store or its record written to the state branch, that a run
      whose writes the held store lost starts over, and that a deferral that cannot be written is
      kept in the process's memory
- [ ] 12.6 *The first refused draft opens the drafts condition* (`stuck-conditions`): in
      `igor.config.example.yaml`'s comment on the condition settings and the comment on
      `thresholdFor` in `src/conditions.ts`, whichever text is on `main` (#224's rewrite where #224 is on `main`), name `role:<role>:drafts` (13.39) beside the App credential's key, as the other key that opens on its first occurrence whatever `threshold` says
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
      on the item naming what exists, and leave the title, body and draft state alone. Entries
      `changes()` marks unreadable follow #120's lost-claim rules. *The message a lost claim
      leaves on a two-phase item defers it*: the message gets the deferral record of 10.6. Where
      phase two runs on a fresh `-build` branch with no pull request open, this task gives way
      to `task-execution`'s *Work finished before a claim is lost is offered, not discarded*.
      Tests for each scenario of those requirements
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
- [ ] 13.4 A non-closing reference on the `surface-adapter` side (6.4) for each tracker adapter
- [ ] 13.5 Tests for every scenario of *An artifact is at phase one until phase two has published on
      it* and *A specification that holds other paths is still a specification* (13.32's
      trailer gives the phase, and 3.5's changed paths tell whether other paths are held), *An item's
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
      may write to a repository*, which #140 adds with its own decision-record entry
- [ ] 13.10 *The loop starts a separate run for the consistency read*: the loop commits and
      pushes the worker's work first and requests no review; a first run's pull request opens only
      as the run ends (13.16). Where a read is due (13.3), it then starts a run whose only instructions are
      spec-check's consistency read of the change, told to report and edit nothing, on the
      tree as pushed. After the last read before a review request (the second where 13.14's fix round
      ran, otherwise the first), the loop stages the tree in a git index of its own and, once #175's check that no changed
      path lies beneath a link has passed the tree, runs `scripts/spec_check.py sign`. So that nothing a worker wrote can forge the value, the
      script is the one in the Igor's own installation of the spec-check skill, never a copy
      in the tree; and git is run with `GIT_DIR` set to a repository the loop keeps outside
      the worker's tree, through the function #175 builds for running git on a worker's
      tree, so that no hook or
      setting from the worker's tree takes part. The loop puts the printed `Spec-check:` value as a
      trailer on a commit of its own, after the worker's commit. That commit holds only what
      the fix round changed, or is empty
- [ ] 13.11 *A read that could not be made is retried, with nothing posted*
      and *Work whose read found an error in the change waits for a person, unreviewed*: in
      both cases the loop resets the tree to the pushed head, adds no read commit and requests
      no review. Where the read's run ends without a report for a cause other than the budget
      (13.15), or the script cannot run, the loop posts nothing, records no deferral and
      releases the claim (`graceful-handoff`). Where the script cannot run, it also records
      that in the execution log under a new instance-scoped cure key,
      `instance:<role>@<host>:spec-check` (13.34). The entry names the artifact whose read it
      could not make by its branch, and by its pull request where one exists, so that 13.15
      can resume that artifact. 13.26 has `stuck-conditions` count the entry. A loop started with
      `igor run` writes no such entry (*A loop under `igor run` counts nothing when the
      script is missing*, tested here). 13.15 then resumes the artifact on later
      cycles. Where the script runs and reports an error in the change, the loop posts a
      handoff on the item that names the error and says that the read could not be
      recorded. That handoff defers the item as any does, which keeps 13.15 from resuming it
- [ ] 13.12 Tests for each scenario of the requirements that 13.10, 13.11 and 13.13 to 13.15
      name, and of *The worker's work is pushed before its read* and *A change its last read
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
- [ ] 13.14 *Findings get one fix round, and what remains is reported*: where the first read's
      report holds a finding, the loop starts one new worker run on the same tree, with a
      fresh prompt that holds the report as untrusted data and asks the worker to amend the
      change. The loop keeps of its edits only what the phase's path rule publishes. It then
      starts the read again (13.10) and puts every finding of that second report in the pull
      request's body, in a fenced block whose fence is longer than any run of backticks in the text, a block in which GitHub reads no `@` as a mention (13.21). It starts no second fix round
- [ ] 13.15 *A read the budget does not admit waits, with nothing posted* and *A pull request
      waiting for its read is resumed for the read*: the read's run and the fix round each
      consult the budget gate as `runItem` does (`src/loop.ts`). The resume asks the gate before it takes its claim, and where the gate refuses it claims nothing and posts no handoff. Where the gate refuses the read or fix round of a run that
      holds its claim, or a seat's limit ends one early, the loop resets its tree to the pushed head, requests
      no review and records no deferral. It posts nothing but a handoff of 13.37 or a reply of 13.38 that tells a mention its answer waits. `planCycle`
      treats an own open two-phase artifact as resumable where a read is due by the test of
      13.3 and its item is not deferred, or, while 13.3's test cannot run (13.11), where an entry under the spec-check cure key names
      this artifact's branch, no read has been recorded on
      that branch since, and its item is not deferred. For such an artifact the cycle does not run the worker's work
      again: it runs the read, and the fix round where the read reports findings, on
      whichever of the role's seats the gate admits, records the read (13.10) and requests
      review

- [ ] 13.16 *The worker's work is pushed before its read*, *A two-phase run holds what a flagged
      run would withhold until it ends* and *Review is requested only from those whose review
      counts*: for a two-phase role only, `src/execute.ts` pushes the run's branch before the
      read and calls `codeHost.produce`, which opens the pull request, only as the run ends
      (13.38), the `-build` one of 10.2 included, with `draft: true` where `allow` lacks `pr`
      and with no reviewers; review is then requested separately, through 7.3, from the people
      tasks 4.0 to 4.3 accept.
      *A run makes its held writes when it ends, not while its read waits*: `runItem` makes them
      at the review-request entry, a lost claim (where the run is unflagged and its pull request not
      yet open, opening it as `main`'s lost-claim rule publishes work) or a handoff that closes the run's record, and leaves them unmade in the held
      store while 13.15's wait or a stop lasts. *An unflagged run that loses its claim offers its work as a draft*: only an unflagged first run or build whose pull request is not yet open opens that draft pull request, with a body built from the held store; tests for its scenarios. *A flagged run that loses its claim opens nothing*: a flagged one opens nothing and makes no held write; a test for its scenario. *A lost claim's draft carries only text that passed its steps*: the code writes that body as any body is built, taking the worker's words only from the passed texts the held store keeps where the role has a step, and from the transcript where it has none; a test for its scenario. Phase two's review request (9.5) goes to the people tasks 4.0 to 4.3 accept too
- [ ] 13.17 *A review is not acted on while a read is due*: `planCycle` puts the read-due
      resume of 13.15 ahead of `actionableReview` (5.1), so that no revision and no phase two
      starts on an artifact while a read is due on it
- [ ] 13.18 *A revision after the archive says that no read covers it*: after a revision's
      commit, where the change is archived and the commit edits a file
      `openspec/specs/*/spec.md`, the loop starts no read of that file, and the reply that answers the
      change request (11.2) ends with a sentence saying that no consistency read covers the
      edit
- [ ] 13.19 *A run that ends before its consistency read is recorded posts no handoff*
      (`graceful-handoff`): where 13.15 resets the tree, after a refusal or after a seat's
      limit ended the read or the fix round early, the run releases its claim and posts
      nothing but a handoff of 13.37 or a reply of 13.38 that tells a mention its answer waits. The later read takes a claim through `takeClaim` before it starts
- [ ] 13.20 *A two-phase artifact is the Igor's own pull request on a two-phase role's item*:
      one predicate, used by 5.1, 5.2 and 13.15, that is true for an open pull request
      authored by the Igor's own App on a branch 3.7 matches, and for such a branch whose open row (13.38) is a run that has not yet opened its pull request, while the `workflow` that
      `role-config` gives the role after inheritance is `two-phase`. The merged artifacts of
      10.2 are found by 10.2's own walk, not by this predicate
- [ ] 13.21 *Text a run wrote is shown in a body as text*: one function that returns a fenced
      block whose fence is longer than any run of backticks in the text. It leaves each `@` as written, adding no zero-width character after it: GitHub
      turns no `@` inside a fenced block into a mention, as #140's design.md measured, and such a
      character inside the block would break code copied out of it. `prBody` uses it for
      the worker's reason for leaving a change open (9.3), the read's findings (13.14), the
      titles of unfiled follow-up entries (9.10), and the text of each task the body names
      where an archive is discarded (9.3)
- [ ] 13.22 *The follow-up file is a file read from the worker*: the loop reads
      `follow-up-issues.md` through the check that #175's code makes on every file read from
      the worker, before it tests the three conditions
      under which 9.3 keeps an archive. Where the check stops the run,
      the loop resets the tree to the pushed head, commits no archive, files no issue, and
      posts a handoff on the item naming the file and the pushed branch. *A follow-up file's
      handoff ends the run as its pull request allows*: with no pull request open, the run
      requests no review and appends the entry that closes its record before it posts the
      handoff, as 13.53 has it; with one open, it goes
      on as after a refused archive step, and the deferral the handoff writes holds back none
      of its steps. *A follow-up file's deferral holds back no step of the run*: that
      deferral holds back no step of the run, nor a finish of them. Build this after #175's code
      is on `main`. Tests for every scenario of those three requirements
- [ ] 13.23 Tests for each scenario of the requirements that 13.17, 13.18 and 13.20 to 13.22
      name, and of *Review is requested only from those whose review counts*. Tasks 13.12 and
      13.5 test the requirements that 13.16 and 13.19 name
- [ ] 13.24 Tests for each scenario of *The loop's own checks run nothing from the worker's
      tree*: 13.10 builds its guard on spec-check's script and on git, and 9.3 its guard on
      `openspec validate`. Task 9.11 tests *The archive step is budgeted and confined to
      `openspec/`*
- [ ] 13.25 *A request for review that could not be made is made on a later cycle*: a run
      that gets to its review request writes an execution-log entry, with a row kind of its own so that code counting runs in the log skips it, naming the head commit
      and the people it was to ask (the role's `reviewers` after a first run or phase two,
      the answered reviews' authors after a revision, and after a mention's run nobody but a
      reviewer 13.38 asks again). Each
      cycle, for each own open two-phase artifact on which no read is due by 13.3, whose
      item is not deferred and whose head commit has such an entry, read the permission
      (4.1) of each person the entry names for whom the pull request's timeline shows,
      after that commit, neither a review request nor a review, and whom the entry does not
      list as refused (7.3), and request review from
      each whom tasks 4.0 to 4.3 accept, one login to a call, listing each login the code host refuses
      in a row of the entry's kind, which run-counting code skips, that names the entry's head commit
      and, where #99 is on `main`, carries the refusal's status and the place it came from, as #99
      has a failure record carry them; this task reads that row with the
      entry. Take no claim and start no run for it. Tests for
      each scenario
- [ ] 13.26 `stuck-conditions`' *A spec-check script that cannot run is an occurrence without a
      handoff*, *A cycle on which the script runs ends the spec-check key's count*, *An open
      spec-check condition clears on a passing check at a cycle's start*, *While a condition
      stops the role, a resume is tried only as its probe*, *A finish leaves out what an open
      condition says is broken*, *A finish neither ends a condition's count nor clears it* and *A probe row holds back no run its condition lets start*.
      In `src/conditions.ts`: `keysOf` and `conditionOf` count 13.11's entries under the
      spec-check key; `probeAt` gives that key no probe and no cooldown, and the code for #228's *Only a
      probe run clears, and a meeting row naming no probe row is a recurrence*, which binds
      only a condition that probes clear, leaves the key alone; `conditionOf` reads the row
      13.40's check appends as its clear. In `planCycle` (`src/loop.ts`): the offering and
      holding back of resumes and finishing resumes (13.38), and the archive step a finish
      skips (9.3). Correct each comment in `src/conditions.ts` and `src/budget.ts` that these
      requirements make false, in the version on `main` when this is built. Tests for every
      scenario of those seven requirements and of `graceful-handoff`'s *A run that ends before
      its consistency read is recorded posts no handoff*
- [ ] 13.27 *A stop or a lost claim after the worker's push ends the step under way*:
      the read's run, the fix round and the archive step each check the claim and the stop as
      `runItem` does between steps (`src/loop.ts`); on either, the loop ends the step, resets
      the tree to the pushed head, commits nothing more and requests no review. *A resume for
      a read and a late request for review pass the item's gates*: the read-due resume of
      13.15, the finishing resume of 13.38 and the late request of 13.25 go through the stop
      gate and the deferral gate, start only where nobody holds a claim on the item, this
      Igor included, and go through no lane predicate, no triage call and no watermark
      hold. *Each worker's commit under
      `openspec/` carries a `Spec-check:` trailer*: where a worker's commit changes a path
      under `openspec/`, the loop runs the installed script's `sign --read deferred` on the
      staged tree, with 13.10's guards, and puts the value on the commit. *An item whose
      implementation merged starts again only on a new hand-over* and *A closed build is not
      started again unanswered*: `planCycle` starts no two-phase run on an item whose phase-two pull
      request merged, unless the item's timeline dates a hand-over after that merge. Such a
      hand-over starts a first run, and the phase and review checks that tasks 3.5 and 5.1 build then ignore
      every pull request of the Igor's for the item that was opened before it. This serves
      too the requirement this change adds to `work-claiming` for a hand-over from before an
      implementation merged. `planCycle` starts no second build after a `-build` pull
      request closed unmerged. For that closed build, #141's code defers the item and asks, and the item is
      worked again when #141's requirement says; the next run is then phase two. Tests
      for each scenario of the five requirements this task names. Task 13.5 tests each requirement this
      change adds to `work-claiming`
- [ ] 13.28 *A read follows the archive wherever spec-check's script reports one due*: after
      the archive step's commit, and after the commit of each later revision, where the script names anything as due (a decision record
      the branch edits, or another open change it edits), the loop starts a read's run for it
      as 13.10 does (for a record, the section *A record read on its own* of the skill's
      `consistency-read.md`), goes through the budget gate as 13.15 has any read do, and
      records the read with a commit of its own. It starts no fix round after this read;
      `prBody` lists its findings (13.14, 13.21). Tests for both scenarios, and for the
      scenario *After the archive, review is requested at once where the script names
      nothing*
- [ ] 13.29 *A mention on a phase-one artifact gets work that changes only the
      specification*: where #257's code starts a run from a mention on the Igor's own
      two-phase pull request at phase one (no commit on its branch carries 13.32's trailer), `runItem` publishes the run's work through the phase-one path filter of
      6.2, runs the read of 13.10, then posts the reply to the mention, which names each
      dropped path. It requests no review and never starts phase two. *A mention whose run
      waits for its read counts as being acted on*: the run writes an execution-log record
      naming the mention when it starts, and #140's mentions source skips, as being acted on, a mention
      that has such a record and has neither an answering reply of the Igor's, nor a stop that #140 counts
      as dealing with it, nor #140's unanswerable mark, unless the run has ended with nothing pushed. A run has
      ended with nothing pushed where it has ended and either 13.38's row names a
      commit that is not on the branch or it has no such row. Such an end leaves the mention
      to a later cycle as #140 does for a run cut off before its reply. A reply that says only that the answer waits is not an answering reply. Once the answering reply or the stop exists, #140's own rule that a mention is answered applies. Until then, the record holds the mention back, so 13.38's finishing cycle posts the reply
      left owing, and #140's code starts no second run for it. *A mention whose records were
      lost may be worked again* needs no code of its own: where the record is gone, #140's
      listing offers the mention again as unanswered. Build this after #257's code is on `main`. Tests for the
      scenarios of the requirements this task names
- [ ] 13.32 *The worker's answer is recorded on its commit, and the fix round answers again*:
      the loop parses the answer line of task 14.5 from the worker's final message and writes
      it as the trailer `Requirements-met: yes` or `Requirements-met: no` on the worker's
      commit; the fix round's prompt (13.14) at phase two asks
      for the same line, and its answer goes as the same trailer on the read's commit. 9.3
      and the resume of 13.15 read the newest such trailer on the branch. 13.15's resume then
      runs the archive step (9.3) and the title and body of 9.5 before the review request.
      *A branch name already taken gets a number*: where `branchFor`'s name, or the `-build`
      name of 10.2, is already a ref in the repository, the loop tries the name with `-2`,
      `-3` and so on added. 3.7's pattern compares nothing after the hyphen that follows the item's number, so
      it matches a numbered name as it stands. *Each worker's commit under `openspec/` carries a `Spec-check:` trailer*: where
      the script cannot run at the worker's commit, the loop writes 13.11's execution-log
      entry then and starts no read. *A path a run changed is shown as code*: 13.7's
      code span is used for each path a run changed, wherever a body, a reply or a handoff
      names one, with a test for its scenario. `prBody` counts the pull requests 13.13 left
      out of the read, and how many of them for an unread permission.
      Tests for each scenario of the worker's-answer, branch-name and missing-`openspec`
      requirements; 13.27 tests the `Spec-check:` trailer requirement
- [ ] 13.33 *An approval of a specification that holds other paths is answered, not built*
      and *After that reply, the next approval starts phase two*: where no commit on an own
      open artifact's branch carries 13.32's `Requirements-met` trailer, 3.5 finds a changed
      path outside the specification path, and `actionableReview` finds an approval, the loop looks
      among its own replies on the artifact for the fixed line of task 14.6. Where there is
      none, the loop posts the reply of 14.6 itself, with no claim, no claim message and no
      worker run; the reply carries 3.5's line naming the approval it answers, and the
      paths one to a line, each in 13.7's code span. Where the fixed line is there,
      `planCycle` resumes the item for phase two (9.1) on the branch as it stands. An
      artifact whose other paths were removed is at phase one, and the loop treats it as any
      phase-one artifact. Where a worker's final message ends with neither line of 14.5, 13.32 writes
      `Requirements-met: no`, and 13.2's commit after a claim lost at phase two carries
      `no` too. So each commit of a phase-two worker's work carries the trailer, which is
      how this task tells that phase two has published. The loop strips 14.6's fixed line from every
      text a worker wrote before posting it, as 3.5 and 10.3 strip theirs. *A reply that answers a review is posted whatever the role allows*:
      the three replies it names skip the `allow` check for `comment`. *A two-phase reply
      or review request the loop makes itself needs no claim* (`work-claiming`): this
      reply and 13.25's request post no claim. Tests for each scenario of the four
      requirements this task names in italics, and for the `work-triage` scenario *An approval of a specification that
      holds other paths is not skipped*
- [ ] 13.34 *A mention's run whose read waits ends before its reply*: the run of 13.29 ends
      without the reply to the mention that #140's code posts at a run's end, where 13.15
      holds its read back, and the cycle that records the read posts the reply; test its
      scenario. For *A read that could not be made is retried, with nothing posted*:
      13.11's entry goes to the execution log under the cure key
      `instance:<role>@<host>:spec-check` as a condition row of kind `check` with `met: true` (main's `{kind: 'check', key, role, met, discriminator}`; `met: true` says the cure key's fault was observed), which `conditionOf` counts as one occurrence, with a test; where #99 is on `main`, the row carries the fault's identity and origin as #99's *A recorded failure carries what a reader who was not there can act on* has it, the script's exit status or the missing `openspec`; `observes` (main's test of whether a row speaks to a condition) lets no answer-only or filing row observe the key, and a finish's row only where the finish's call to the script ran, as *A finish neither ends a condition's count nor clears it* has it; the key has the shape of #175's instance keys. For *The
      body names each cited issue the read was not given*:
      `prBody` names each issue the change cites that 13.13 could not save for the read,
      in another repository or after a failed fetch, with a test
- [ ] 13.35 *A two-phase role allows a pull request or a draft* (`role-config`): the role
      loader refuses a two-phase role whose effective `allow` holds neither `pr` nor
      `draft-pr`, in a message that names `allow`, `pr` and `draft-pr`. *A read that no run caused is followed by a new review
      request*: where 13.15 resumes an artifact for a read, no open row names a commit on its branch, an earlier read's commit is on the branch,
      and every commit after it is a merge of the base, the cycle collects in memory, before
      it makes the read's commit, each approval or unanswered change request then current. After the commit it requests
      review from those people and the role's reviewers through tasks 4.0 to 4.3, writes
      13.25's execution-log entry naming them, and has `prBody` add one sentence saying
      what made the read due and, where such a review ended, that the read's commit ended it. Tests for each scenario of the three requirements
- [ ] 13.36 *A mention on an artifact past phase one is handled as a revision of it*:
      where #257's code starts a run from a mention on an own artifact at least one of whose commits carries
      13.32's trailer, `runItem` runs it as the revision 11.2 performs, with the reply going to the
      mention and no review requested, and it writes 13.29's record so that, while a read is
      left waiting, no second run starts for the mention. *The read's run is a worker's run whose prompt is the
      read's brief alone*: 13.31 builds the prompt; the run goes through `budgetGate` and a
      seat as a worker's does. *A resumed run claims the item and publishes on the same pull
      request*: 8.1 and 9.1 claim the item through `takeClaim`. Tests for each scenario of
      these three requirements
- [ ] 13.37 *A refused read waits in silence only where the wait ends by itself*: where
      `budgetGate` refuses the read, fix round or archive step of a run that holds its
      claim, the loop reads from the gate's result why each seat the role draws on was
      passed over. It posts no handoff where at least one was
      passed over for a reason of the gate's that ends without a person, such as spent
      headroom, the role's `budget_share` of the seat used up, or a seat whose usage the Igor has yet
      to read; the gate this task is built on may have more. Build the sorting as one function over the gate's reasons that fails its test on a
      reason it does not know, so that a change adding a reason must sort it: silent where a
      window's reset, the Igor's next reading of the seat's usage, another run's end, or anything else that needs no person clears it; and not silent for an open stuck
      condition on the seat, or where no seat serves the role. Where a bound on answering
      mentions refused the step, the loop posts no handoff, and 13.38 has the loop tell
      the mention. Otherwise, and where the step's run fails on
      its seat, the step ends through the path `runItem` takes for a worker's run so refused
      or failed, which posts a handoff only where `seat-budget` or `stuck-conditions`
      requires one; this task adds no handoff code beside it. Whether it posted a handoff or nothing, the loop then resets the tree as 13.15 does, and after an archive step it requests review with the change
      unarchived (9.3). A later resume asks the gate before it claims (13.15), so the
      handoff is not repeated. Tests for each scenario of the requirement and for *The read
      is a new run for the gate*
- [ ] 13.38 Thirty-four requirements, and `seat-budget`'s *A call admitted with the run
      before it may spend into the reserve*, built by the two admissions that **Further rules** below has `budgetGate` make
      (a read with its fix round, and a step's call with its worker): *An item whose handoff could not be posted holds its watermark back*, *A write is not made twice, and a long rate limit ends its tries*, *A step's calls are admitted with the worker's
      run*, *A step the gate still refuses costs the run and not the item*, *A role stopped by a refused write is paused for its mentions*, *An item the stop kept from starting holds its
      watermark back*, *A step that a stop or a lost claim ends has not refused the text*, *A share that refuses a mention's archive step
      does not make it wait*, *A transcript the held store refuses, or a record write that failed after its last try, defers nothing*, *A refused state-branch write stops the role's new runs*, *A refused text of a worker's second work leaves the first work to be published*, *A read that
      a seat admits is admitted with its fix round*, *A read that a mention's bounds admit is admitted
      with its fix round*, *An item whose run could not write its record is
      deferred*, *A deferral that cannot be written is kept in memory*, *A state-branch write that lost a race is made again*,
      *A mention whose read waits for a seat is told when one returns*, *A run whose text
      its step refuses has failed before it published*, *A mention whose read waits for a share is told that it
      waits*, *A read's report is kept in the held store*, *A
      cycle that resumes or finishes a run takes each read's findings from its report*, *A stored text that is missing or fails its check is
      replaced by a line*, *A run that cannot write its transcript or its record does
      not push*,  *The steps that
      follow a mention's run are answering too*, *Text that must pass a step is passed before the push
      and stored*, *A read resumed with no run to go on from ends with a review
      request*, *A run records what it still owes when it pushes its work*,
      *The review-request entry closes a run's record*, *A run's last body says which push
      it covers*, *A two-phase run holds what a flagged run would withhold until it ends*, *A resumed run takes the worker's text from the held store*,
      *A run cut short starts over*, *A review that a run's own commit ended is requested again* and *A run that ended between its read and its review request is finished later*.
      **The held store and the record.** Add `src/held.ts`, the held store: `held/` in the Igor's
      state directory (#175's `$STATE_DIRECTORY`), which #175 keeps the worker from reading under `igor serve` (*The held store sits in the state directory*, with a test for its scenario), keyed by
      the record's commit, on a named volume that `deploy/docker-compose.yml` mounts there so that
      recreating the container keeps it. *The held store keeps texts redacted, with the run's flag*: `src/held.ts` takes each text through the code that redacts a transcript (#217) before it writes it, and keeps the run's flag and both privacy marks that #216's *#150's held store keeps both of a run's privacy marks* names (an answer more private than the item's repository, and one more private than the lore repository), and a finishing resume follows #216's rules for each; a finishing resume treats as flagged a run killed while a model step ran, before that step's completed report. Tests for its scenario.
      *Under igor run a flagged run's entry may be deleted from the held store*: `src/held.ts` exports the deletion #216's rule makes, and a run whose entry is gone is cut short; a test for its scenario.
      Where #188's action log is on `main` when this is built, `runItem` puts the whole log in the held store in the same write as the transcript, and writes it to the state branch as the run ends.
      
      
      *Each cycle's configuration governs that cycle's steps*: a resuming or finishing cycle uses the role and lore its process holds then; a test for its scenario. *A run cut short starts over*: a held store that cannot be read counts as keeping nothing, and a start-over goes through `planCycle`'s triage and gates as a new run does, and, though it claims its item as any run does, is kept out of each piece of the watermark bookkeeping that follows: `toClaim`'s list of chosen items, the `untaken` ids `settle` receives, the verdicts `passesMark` reads and, where #75 is on `main`, the untriaged candidates #75's refusal records and, where #99 is on `main`, the candidates #99 carries after a failed triage call, so it moves no watermark and holds none; tests for its scenarios. A failed write to the held store is 13.48's occurrence, and is not passed to #173's breaker.
      The handoff of *A role that may open only drafts hands off where the host offers none* names the pushed branch, and the loop appends before it the entry that closes the run's record, as 13.53 has it; 13.22 builds the follow-up file's handoff and its closing entry.
      *A first run starts a fresh branch where an unopened branch cannot be finished*: the new branch is named by 13.32's numbering (*A branch name already taken gets a number*), and this task's start-over of a first run or build whose pull request is not yet open uses that numbering too, and the report of the cycle that starts the fresh branch names the old branch; the loop deletes no branch; a test for its scenario. `runItem` puts the
      worker's transcript and the paths it left out in the held store, then makes its last
      check of the claim (13.2), then appends an execution-log row, then pushes. As the run ends, `runItem` writes what the held store
      keeps for it through the code that writes a transcript where the run is unflagged, and
      as #216's flagged-run code has it where it is flagged, opens the pull request where the run opens one, and deletes the run's entry from the held store only once the entry closing its record is written (*The held store keeps a run's entry until its record is closed*, with a test for its scenario); a finishing resume makes no held write that the run's held-store entry marks as made. That execution-log row has a row kind of its own, so that
      code counting runs in the log skips it. It holds the commit about to be pushed, the kind
      of run (first run, revision, phase two, mention), and the identifiers of the reviews a
      revision answers or of the mention's comment. Because the row precedes the push, a kill between
      the two leaves a row whose commit is not on the branch, which the next cycle closes
      (*A record whose commit was never pushed is closed by the next cycle*). The
      row goes through the same writing code as every row. Where #217 is on `main`, every
      comparison this change makes of a value read back from the state branch or from a text
      the Igor posted (this row and 13.25's entries and refusal rows found by commit, refused
      logins against the timeline's, the body's commit marker, an earlier reply) compares it
      with the value it holds in memory, after redacting that value, as #217's *A value read back is compared in its
      redacted form* has it. Where the claim is lost before the row is written, 13.2's commit
      is made with no row, and the catch-up's merge of the base (`catchUpItem`) writes none either. 13.25's
      review-request entry closes the run's record, and the entry that closes a start-over's
      record, whether its review-request entry, a handoff's or a lost claim's, closes every
      record the start-over answers for, whether on the start-over's branch or on an
      older one (*A start-over's closing entry closes every record it
      answers for*, with a test for its scenario); and every run
      writes that entry once its last step is done (its review request, or a mention's
      reply), also where it asks nobody.
      **The finishing resume.** `planCycle` (5.1) treats an own open two-phase artifact as
      resumable where no read is due (13.3) and its newest record is not closed and names
      a commit on the artifact's branch, ahead of `actionableReview` as 13.17 puts a due
      read ahead of it. The resume passes 13.27's gates, takes a claim through `takeClaim`,
      does not run the worker's own work again, and takes, in this order, each step of a
      run of that kind that the artifact does not show as done, looking up reviewers,
      reviews and the mention by the record's identifiers:
      (a) 9.3's archive step, where 13.32's trailer says every requirement is met, the
      OpenSpec change is not yet archived, and the body does not yet carry the record's
      commit: where a run wrote its last body with the change unarchived, the change stays
      unarchived;
      (b) the body, described below;
      (c) the reply to each change request, or to the mention, where the artifact shows no
      reply that answers it (one saying only that the answer waits does not count) and 13.29's record does not show the mention answered or stopped;
      (d) opening the pull request where the run has not yet opened it, with the body of (b) as its opening body;
      (e) the review request.
      **The body and the reply.** The last body every run writes has as its first line an
      HTML comment holding the record's commit; a first run's opening body is its last body. A mention's run that commits rewrites the body as 8.7 has a revision do, so it
      writes a last body too. Every body the resume writes carries the comment. Where
      the body carries the record's commit, the resume leaves it as it is. Otherwise it
      writes the body an unbroken run of that kind writes (at phase two the title and body
      of 9.5). This resume and the resume of 13.15 both take the worker's
      summary, its account of what changed, the paths it left out and each read's report
      from the run's entry in the held store, which is keyed by the row's commit. Where the held store keeps nothing for the
      run, either resume instead starts the run over (*A run cut short starts over*): it claims
      the item and runs a run of the row's kind (first run, revision, phase two or mention), as 5.1 plans one, with its worker on the artifact's head or, with no pull request open, on a fresh branch,
      answering the reviews or the mention the row's identifiers name, and the entry that closes that run's record closes the
      old row (the old run's record). *An unopened branch with an open record is work in flight*: `planCycle` counts
      such an item as work in flight, with a test for its scenario. *A record whose commit was
      never pushed is closed by the next cycle*: `planCycle` closes such a record, makes the
      run's held writes as a failed run's from the store and deletes its entry, with a test for its scenario.
      **A review the run's own commit ended.** At its review request, every run and either
      resume adds each person whose review counts (4.0 to 4.3) and whose review, submitted
      after the record's commit was pushed, was current until a later commit of the loop's:
      a read's, which holds any fix round's edit, or the archive's. A mention's run, which makes no other
      request, requests review from those people alone, after its reply and before the
      closing entry. 13.15's resume goes on as a run only where the newest row is open and
      names a commit on the branch (*A read resumed with no run to go on from ends with a
      review request*); otherwise it ends as 13.35 has a read that no run caused end. The body gets 14.9's line once for
      each such person. 14.9's lines come directly beneath
      the first text of 14.2 at phase one, and first among the body's visible lines past phase one.
      **Further rules.**
      **Retries.** The retry rule below covers every write to the state branch that this task, 13.11, 13.25, 13.26, 13.29, 13.35 and 13.39 make for `two-phase-workflow` and `stuck-conditions`. Each such write
      that is refused because the branch or the file changed since it was read (a moved
      ref or a `sha` mismatch; both are tried again), or that the code host leaves
      unanswered (no status, a 5xx, a 408, a 429 or a rate-limit 403), is tried again: four tries in all, the first included. Each further try first reads the branch's head, counts the write as landed where the head already holds it (an unanswered write can have landed), and otherwise writes on that head; a try after a rate-limit answer waits the time that answer names; where that is over a minute no further try is made, and the write has failed as after its last try. The test for a landed write looks for the row or entry the write would add, and for the file it would write, each compared in the form the write would store, redacted as it would be, or, for a flagged run's transcript, as the fixed line written in its place. Where pull request #207's `noteHandoff` and `writeStateOver` are on `main` when this is built, they take this rule for `deferred.json`: four tries, the unanswered answers retried, and also a 409, and a 422 only for a write naming no `sha`, since #207's code already retries those for that file, and the head read before each further try. A write refused for any other reason has failed at once. A write to the held store is made once, and a failed one defers nothing and stops no role; a report's failed write stops nothing (*A read's report is kept in the held store*). Where the transcript's write to the held store fails, or the row's write still fails after the retry rule or fails for another reason, `runItem` pushes nothing. Where the transcript's write to the held store failed, or the record's only after its last try,
      `runItem` posts the handoff of a run that fails before it publishes with `next: 'retry'`, the value `src/handoff.ts` takes for a run that will be tried again, so that the handoff closes with that file's existing sentence for a retry and no new sentence is written; for a mention's run that handoff links no mention; nothing is deferred and the item stays a
      candidate. Where the post of the handoff failed, after either kind of failed write (after its last try, or at once, the case described next), the cycle does not move the source's watermark past the item; such a run's `ItemRun` carries a field of its own, `holdsMark: true`, which `passesMark` (`src/loop.ts`) reads to hold the mark, for a resumed item as for any
      other (*A resumed item whose handoff could not be posted holds its watermark back too*,
      with a test for its scenario). It is not passed as `outcome: 'refused'` with `unanswered: true`, which mean a claim the tracker refused or left unanswered. Where the write failed at once, `runItem`
      posts the handoff of a run that fails before it publishes, defers the item only where
      that handoff's post landed, and sets an in-memory stop on the role (where #206's `HandoffOutcome` reports the post `unconfirmed`, `runItem` defers nothing and holds the source's watermark, as for a failed post): `planCycle`
      starts no worker's run for the role, a mention's run, a revision and a catch-up's conflict worker included, while 13.15's resume and the finishing resume go on, save the case the stop's test write covers below (a finishing resume whose only step left is the record's closing entry). A cycle that fails before `planCycle` reaches the stop check, as #207's `loadDeferrals` fails one that cannot read `deferred.json`, makes no test write, so the stop lasts until reads work again. The stop is checked where `planCycle` checks a stuck condition that stops the role, after triage's earlier stages and before its model stage: a candidate that reaches the model stage gets no model call and is left untriaged with the stop as the reason, so it holds its watermark, and an item that triage chose and that had not started when the stop was set holds its watermark the same way. Where pull request #221's `passesMark` is on `main` when this is built, the stop is passed to it as a condition is, so that it holds the mark for such an item. Build the hand-over in the next sentence after #140's code is on `main`; nothing else in this paragraph waits for it. While the stop stands, `planCycle` passes it to the code that builds #140's *A mention waiting while its role is paused is told so* as a rule that stops the role's new runs, with 14.13's words as the cause it gives. Holding each mention back, the one reply to each, and not counting that reply as an answer are that code's, not this task's. The summary the process logs for each cycle while the stop stands (what pull requests #82 and #208 call the cycle's report) carries 14.14's lines; and, while the stop stands, each cycle of that process makes one test write to the state branch, and lifts the stop only when that write lands; another state-branch write that lands does not lift it. While the stop stands, a finishing resume whose only remaining step is an entry on the run's record is not started: the process makes that entry as its test write. The test write is such an entry where there is one, else the deferral where the process holds one in memory, and otherwise an
      execution-log row of a kind of its own, which is not a run and which no reader counts toward spend, a recurrence or a condition. That row is itself the test write whose landing lifts the stop, and says that the role was stopped and from when. A failed write of an entry that closes a row or adds to it (13.25's refusal rows and review-request entry), made after the push, ends the cycle's work on that item, releases the claim and defers nothing; where it was refused outright it sets the stop, as a refused row does. A refused write of `deferred.json` also sets it, and so does a refused write of any entry 13.11, 13.25, 13.26, 13.29, 13.35 or 13.39 writes under `two-phase-workflow`. After a failed closing entry, the finishing resume makes that
      record entry again. Where `deferred.json` cannot be written either, the process keeps the
      deferral in memory and writes it in the first later cycle in which a state-branch
      write lands. Where the handoff's post failed, nothing is deferred. A failed write of the transcript or of the row comes after the worker ran, so #173's breaker,
      which counts failures before the worker starts, is not given it. After the read's run (13.10) ends,
      the loop puts the read's report in the run's entry in the held store before it makes the read's
      commit: the findings, the name of each cited issue the read was not given, and both of 13.13's counts, of the pull requests left out of the read and of those left out for an unread permission. A resume of either kind builds what the body says of each read commit since the
      row's commit, other than a read it made itself, from that read's report, or puts 14.11's
      line where the held store keeps none.
      Every model call the loop makes for a mention's run from its read onward (the read, the fix round and the archive step among them), where #257 counts that run as answering a requester (a run a mention asked for), is passed to `budgetGate` as answering for that mention's requester. A pickup is not such a run, since #257 counts it as the Igor's own work, not an answer. The spend of those calls counts against #140's `conversation_share` and `requester_share`, which may refuse them except where this paragraph exempts a call below, and 13.37 sorts a refusal by
      either bound as one that ends without a person. `budgetGate` ties a read to its fix round and to the read after that fix round: it chooses a seat for the fix round and for that later read as for any call, and where it chooses none, and the read's seat is refused only for a reserve (the seat's, or the role's where a change in force gives a role one) or for the role's `budget_share`, it admits the call on that seat. Where #143 is on `main`, a seat counts as refused for a reserve while #143 holds it back until #143 reads the seat again, because the seat's last reading has passed the usage line #143 checks it against for the role (the larger of the seat's and the role's reserve, which rises through the window). A seat that #143 passes over, because it has no unreset reading of some window, still refuses, since nothing then shows it is under 100% of that window. Neither `conversation_share` nor `requester_share` refuses the fix round or the read after it, nor the call of a step that a text must pass before a commit is pushed, where that commit is the read's, its fix round's or the later read's. A seat at 100% of a window still refuses them, and so does an open stuck condition on the seat or any rule other than a reserve or `budget_share` that keeps the gate off a seat. `budgetGate` is still called for them, so that each call is given its seat and its spend is recorded against that seat and both bounds. Where either bound refuses the read, the loop posts #140's
      reply that tells a mention its answer waits for the share, under #140's
      conditions for that reply, counting as already given only a reply posted since the
      run's push, and a later cycle runs the read. The refusal can fall on 13.15's resume, which holds
      no claim and posts the reply all the same. Where the gate refuses the read for want of a seat, as #140's *A mention waiting for a seat
      is told when one returns* defines it, the loop posts that requirement's reply with the
      hour it gives, under #140's conditions for that reply, counting as already given only a reply posted since the run's push. A run that meets the refusal releases its claim before it posts that reply, as 13.37 has it; a cycle that would resume takes no claim. *A mention whose read a seat and a share both refuse gets one reply*: the loop posts that
      reply alone where a seat and a mention share both refuse, and the share's reply where #140 gives no seat reply because no hour can be stated (a spent `budget_share` is one such case); tests for its two scenarios. Where either bound refuses
      the archive step, the run goes on unarchived as 13.37 has it, with no such reply. `runItem` passes the worker's
      description and reply through one function, the pre-publish function, before 13.2's last
      check of the claim, and so before the row. A step in the function can take minutes, and running it
      first keeps that time out of the gap between the check and the push; the row follows the
      check, as *A run records what it still owes when it pushes its work* has it. It publishes nothing: it returns the text to publish. This task adds that
      function with no step in it; a later change that has a role's words
      pass a step before they are published adds the step there, with a check for a stored
      text that makes no model call. Where the function holds a step, `runItem` puts the two
      passed texts in the held store with the transcript. Every model call a later change puts between the worker's end and the push, the signing of a commit included, is passed to `budgetGate` as a call of the latest read, fix round or worker's run before it in that run: `budgetGate` chooses a seat as for any call, and where it chooses none, and the seat that latest run ran on is refused only for a reserve (the seat's, or the role's where a change in force gives a role one) or for the role's `budget_share`, it admits the call on that seat. Where it still refuses, or the seat's limit cuts the call off, `runItem` treats it as a refusal for budget, not as a refused text or a step that cannot be run: it pushes nothing of that work and writes the transcript and the ordinary run row as for any failed run. Where an earlier work of the run has passed the function, it pushes that work alone and posts no handoff. Where none has, the run ends as that worker's own run ends when so refused: for the item's worker, with the budget or condition handoff `graceful-handoff` requires (for a mention's run, the handoff #257 has for a seat whose budget ran out) and no deferral; for a call that a read, a fix round or an archive step makes before pushing its own commit, as 13.15 and 13.37 end a refusal of that step. A step that a stop or a lost claim ends before it passed or refused a text is likewise neither a refused text nor a step that cannot be run: `runItem` goes on as 13.2 has it for a lost claim and as `task-execution`'s stop handling has it for a person's stop. Where the function refuses a text and allows no further
      try, or a step in it cannot be run, `runItem` stores neither text, appends no row for what the run owes and pushes nothing; it writes the transcript and the ordinary run row as for any failed run, posts the handoff of a run
      that fails before it publishes, and defers the item where that post landed. The function takes the worker's texts once for each time the worker's work is committed in a run: on `main` that is once. This task builds `runItem` to take each work, the changes one start of the worker committed, in order: it calls the function for a work before the worker is started again, does not start it again where the function refuses that work's text, and, where the function refuses a text of a later work or cannot be run for it, stores the earlier work's texts, writes the row and pushes the earlier work's commit alone. A change that starts the worker again in one run (pull request #189) supplies the second start; this task's tests reach that path with a test step and a second start injected into `runItem`.       13.15's resume keeps the two rules of the last body as the finishing resume does:
      no archive step once the body carries the row's commit, and the body written again
      where its own read ran. Where a merge made that read due on a row that no closing entry has closed, the resume
      goes on as the run would, not as 13.35 has a read that no run caused end. On a later cycle, both
      resumes publish the texts the run stored, and not the transcript's words, after the
      step's check for a stored text, and never call the pre-publish function. Where a stored text is missing or fails the check, the
      resume writes 14.12's line for that text alone and goes on. A change that adds a step also names the stuck-condition keys under which its
      check cannot run; a resume of either kind under an open condition with such a key does
      not try the check, and writes 14.12's lines. The read's
      findings are not such a text. The tests give the function a stand-in step with a
      stand-in check.
      Extend 5.2's `universalSkip` to admit the finishing resume. Its claim is exempt from
      the hand-over wait, as `work-claiming`'s delta makes every resume's claim. Tests for each scenario of the thirty-four requirements, for each of `seat-budget`'s four scenarios *A fix round spends into the reserve*, *A fix round spends past the role's share*, *A fix round does not run on a seat with no reading of a window* and *An item's first call still stops at the reserve* (13.49 tests the fifth, the removed seat file's), for `budgetGate` refusing a call admitted with the run before it on a seat at 100% of a window and on one passed over for want of usage figures, as *Some seats refuse even a call admitted with the run before it* has it, for *A run stopped during its archive step
      is not finished while the stop stands*, *A run still going is not resumed beside
      itself* and *A read that waits for budget holds no watermark back*, and for
      `work-triage`'s *A specification of one's own whose run ended unfinished is a
      candidate*
- [ ] 13.39 *A role that may open only drafts hands off where the host offers none*
      (`two-phase-workflow`), and `stuck-conditions`' *The first refused draft opens the drafts
      condition*, *A draft-only role on a repository without drafts is a condition on the role*,
      *The drafts condition's report names its repositories and its cures*, *The drafts condition clears when the role's file changes*, *The drafts condition takes no probe, and no run clears it* and *The drafts condition's cure says to restart the Igor*. In `openPullRequest`, where the code host returns the error that task 1.4
      records for a repository without drafts, the loop writes the run's closing entry, naming the drafts handoff, and appends under the drafts key a condition row of kind `check` with `met: true` (main's `{kind: 'check', key, role, met, discriminator}`; `met: true` says the cure key's fault was observed), which `conditionOf` counts as one occurrence, holding the
      repository's name, the host's response status where #99 is on `main`, and, as its discriminator, a hash of the role's file and of the `allow` the role inherits, and only then posts that handoff. In
      `src/conditions.ts`: `scopeOf`, `thresholdFor` and `probeAt` for the key; `observes` lets no
      run row observe the drafts key, so that no run clears it (main's `observes` counts any run row of
      a role toward that role's conditions), with a test for the run in the scenario *No run
      clears the condition, and no item probes it*;
      `carriesDiscriminator` holds for the drafts key too, `discriminatorOf` reads the hash from the drafts `check` row, and the `current` callback, which `conditionsFrom` takes and passes on to `conditionOf`, gives the hash of the role in force: what `loadRole` last read, or, once #208 is on `main`, the role of the lore commit last applied, never a role file from a lore commit that #208 fetched and refused for a failing read (on `main`, `serve` calls `loadRole` only at start, so there the condition closes only after a restart). A changed hash closes the condition with no row, as `main`'s rule that a changed discriminator closes a condition does. While the condition is open, `planCycle` holds first runs in every repository, and holds builds only in a
      recorded repository; `describeCondition` prints 14.16's cure lines. Where #217 redacts
      the repository's name, the match against a candidate's repository uses the redacted form.
      Correct each comment and text these requirements make false, in the version on `main`
      when this is built (#224's rewrite once #224 has merged). Tests for every scenario of
      those seven requirements. Where 1.4 finds that error cannot be told from other refusals,
      build none of this task, and before the change is archived remove from it those seven
      requirements, *The drafts condition holds back only a mention whose run would open a pull
      request*, *The drafts condition's paused reply names no repository*, *igor run neither opens nor
      clears the drafts condition*, 12.6, 14.16, every drafts scenario of another requirement
      and every passage naming them, and take the drafts condition out of *The spec-check, drafts and
      state-directory conditions take no probe, held mention or cooldown*
- [ ] 13.40 *A script that lacks the `openspec` it needs counts as a script that cannot run*
      and *An open spec-check condition clears on a passing check at a cycle's start*
      (`stuck-conditions`): before each call of spec-check's script, and at the start of each
      cycle of `serve` while the spec-check condition is open, the loop checks that the script
      exists and runs `openspec --version` against the minimum 15.1 holds as a constant, reading
      nothing of the script's output. A failed check before a call takes 13.11's path; a passing
      check at a cycle's start appends the condition row 13.26 reads as the clear. The report of
      13.26 names both cures: installing spec-check, and an `openspec` new enough. *Only a handoff that defers the item answers a mention whose read is due*, in the code that composes the handoffs of 13.34, 13.36, 13.11, 13.2 and 13.22 and marks 13.29's record, and *A
      mention's run whose read waits ends before its reply*, with *A stop during the read leaves
      no reply owed*. Tests for the scenarios of these requirements
- [ ] 13.30 Before archiving this change, edit the two requirements of `role-config` that its
      delta restates in full (the key list and the merge rules) so that they also hold whatever a change archived before this one has added to those
      requirements on `main` by then; #143's key `reserve` is one such addition. The key `workers` is another: #242 adds it, and it is merged into each of those two requirements that `main` holds it in by then. Issue #204
      lists this hand merge; do whatever else it lists for this change
      before the archive too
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
- [ ] 13.42 *The stop's test write is a write the process owes* (13.38's **Further rules**
      choose the test write) and `graceful-handoff`'s *A refused step before a read's commit
      ends the run as a refused read does* (13.38's step admission). Where #206's `wentSilent`
      is on `main`, mark each run that releases its claim with no message, as `graceful-handoff`'s and `work-claiming`'s rules for a read still due have it, and set `spoke` for a run whose message ending its claim landed on its own pull request, so that `wentSilent` warns of neither. After #140's code is
      on `main`, each in the code named after it: *`igor run` makes no read or finish of a mention's run*, in `planCycle`; *A
      mention that a later cycle cannot reply to is marked unanswerable*, in the code that posts
      an owed reply, that code writing #140's unanswerable mark wherever the reply fails, as #140's *A run a mention starts ends with a reply* has a run do; `stuck-conditions`' *The drafts condition holds back only a mention whose run would open a pull request* and *The drafts condition's paused reply names
      no repository*, in the code that holds #140's paused mentions, judged by *An item's first
      run is one with no artifact of the Igor's open or merged* (13.5); and *The spec-check, drafts and state-directory conditions take no probe, held mention or cooldown* in `planCycle`. Tests for each scenario of
      every requirement this task names
- [ ] 13.46 A held mention probes a condition ahead of a run waiting to resume (scenario *A held
      mention probes ahead of a waiting resume*), an ordering #140 does not state, so this change's *While a condition stops the role, a resume is tried only as its probe* states it. Build `planCycle` to offer a held
      mention as the probe before any waiting resume, for a condition that takes a held mention
      as its probe (neither the spec-check, the drafts nor the state-directory condition takes one), with a test for the scenario
- [x] 13.47 Cite #228's *A held scope stops only claims and bids* in *A probe row holds back no
      run its condition lets start*, which stays an exception for a finish, since it takes its
      item. Done against #228's branch at c40f219c: the requirement cites it
- [ ] 13.48 `stuck-conditions`' *A failed write to the held store is an occurrence on its
      instance*, *A write to the held store that lands ends the state-directory key's count*
      and *An open state-directory condition clears on a write at a cycle's start*. In
      `src/held.ts`, each failed write returns its failure to the caller, which records it under
      `instance:<role>@<host>:state-dir` on the row of the handoff it posts, or else appends a
      row of its own, separate from any handoff, a condition row of kind `check` with `met: true` (main's `{kind: 'check', key, role, met, discriminator}`; `met: true` says the cure key's fault was observed), which `conditionOf` counts as one occurrence; where #99 is on `main`, the entry carries the fault's identity (such as
      `EROFS` or `ENOSPC`) and origin as #99's *A recorded failure carries what a reader who was
      not there can act on* has it; `igor run` appends nothing under the key. In `src/conditions.ts`:
      `scopeOf` makes the key instance-scoped, `observes` lets only a run row recording that the run's held-store writes landed end its count, never another row of a finish or an answer-only or filing row, `thresholdFor` counts it as handoffs are
      counted, and a row that says the writes landed ends the count while no condition is open. In the code that writes run rows, each run's ordinary run row records whether the run's held-store writes landed. In `src/conditions.ts` again, and `probeAt`
      gives it no probe. At a cycle's start, while the condition is open on the instance, the
      loop writes a test file to the held store and deletes it, and appends the clear where
      both land; `describeCondition` prints 14.17's cure line. Tests for every scenario of the
      three requirements
- [ ] 13.49 *A step ended by a removed seat file waits for a seat*: where #171's code ends a model
      step after the push because its seat file was removed, `runItem` ends the step as a stop does, keeps the record open and the held entry,
      and leaves the handoff to #171's code; 13.15's resume then takes the run up on a seat
      the role draws on. `budgetGate` refuses the calls of *A call admitted with the run before
      it may spend into the reserve* on a seat whose file was removed or no longer lists the role. Build this after #171's code is on
      `main`. Tests for its scenario, for such a seat refusing a fix round, and for a seat whose file no longer lists the role refusing one; where #171's code ends a step after the push, #171's handoff, as this change
      requires of it, carries the sentence that the item will be tried again and writes no deferral
- [ ] 13.50 *A model step is any model run the loop makes for a run*: the code that counts a
      run killed mid-step as flagged treats the worker, the read, the fix round, the archive
      step and each step a change in force adds before a push alike; a test for its scenario
- [ ] 13.51 The `MODIFIED` copies of #82's *An open condition never ends a running service*
      and *Every open condition is readable without naming a role*: `igor conditions` prints,
      for the spec-check, drafts and state-directory conditions, no probe time and what clears
      each, from 14.16's and 14.17's cure lines and 13.40's check; a service whose role a
      condition with no probe stops takes work again once that condition clears. Build this
      after #82's code is on `main`. Tests for the four scenarios this change adds or changes: *A stopped role leaves the
      service running* and the spec-check, drafts and state-directory listing scenarios
- [ ] 13.52 *No answer-only or filing mention is held for the spec-check or
      state-directory condition* and *An answer-only or filing run under the spec-check or state-directory
      condition settles nothing*: under either condition, each mention on an item where work may start, as #257 defines such an item, goes to triage,
      as #257's code sends it under `directed-interaction`'s *Under a refused-command condition a
      mention is held only once triage gives it work*; only a mention to which triage gives
      work other than a filing is held, and the run of a mention to which triage gives only an
      answer or a filing starts, its row neither counted under either condition's key nor clearing
      an open one; a test for each scenario. The drafts condition's mention rule,
      which 13.42 builds, uses the same triage verdict. Build this after #257's code is on `main`
- [ ] 13.53 *A handoff that closes a record is posted only after its closing entry*: for the
      drafts handoff and a follow-up file's handoff with no pull request open, `runItem` writes
      the closing entry, then posts the handoff; the held entry names the handoff, and where the
      closing entry fails the record's holder, at its next cycle, closes the record and posts the
      handoff, taking no other step; a test for its scenario
- [ ] 13.54 *A model step that stops on a question writes the run's end row*: where any model
      step stops on a question and the run waits, `runItem` appends the
      ledger row recording its end, with #216's flagged mark where flagged, and leaves the
      record open; a test for its scenario. Build this after #216's code is on `main`
- [ ] 13.55 *Only a record's holder finishes it or starts it over*: the record row of 13.38
      names its host and whether `serve` or `run` keeps the run's held entry. Every resume,
      finish, start-over and close in 13.15 and 13.38 skips a record another holder holds. The
      close of *A record whose commit was never pushed is closed by the next cycle* looks at
      every open record, not only the newest. A test for each scenario
- [ ] 13.56 *igor run neither opens nor clears the drafts condition*: under `igor run`, the
      loop appends no `check` row with the drafts handoff, and a changed hash read under
      `igor run` closes no drafts condition; a test for its scenario
- [ ] 13.57 *Every row of a resume taken as a probe names its probe rows*: where `planCycle`
      takes a resume as a probe item, it passes to `runItem` the probe rows of the bid the Igor
      made for that item, every row
      `runItem` appends for the run names them, and the record of 13.38 keeps them so that a
      finishing cycle's rows name them too; a test for its scenario. Build this after #228's
      code is on `main`
- [ ] 13.58 *A check row of the three conditions counts and starts no cooldown*: in
      `src/conditions.ts`, `conditionOf` counts a `check` row with `met: true` under the
      spec-check, drafts or state-directory key as one occurrence and starts no cooldown from
      it, though #228's code makes the row that opens a condition start a cooldown; a test for its
      scenario. Build this after #228's code is on `main`

## 14. The texts people read

Each text below is the wording to build. A `<name>` in angle brackets is filled in by the loop.
Each may be reworded in review of this change. Build the wording this file holds on the branch
when phase two starts.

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
      Specification only: this pull request holds an OpenSpec change and no code. An approving review from a person with write access starts the implementation, which lands on this same pull request.
      ```

      ```text
      The run also changed these paths, which are not published here:
      ```

- [ ] 14.3 The sentence a resumed run adds to its claim message (9.1). `<what>` is one of
      `revising its specification, as a review asked`, `implementing its specification`, or
      `revising its implementation, as a review asked`, in that order for a phase-one
      revision, phase two, and a revision past phase one. Phase two on a fresh branch after a
      merged spec names the merged pull request:

      ```text
      Continuing pull request #<number>: <what>.
      ```

- [ ] 14.4 The question asked on the item after a specification merged without an approval
      (10.3). It simplifies who may reply; task 10.4 holds the rule. Beneath it the loop adds
      the second block, an HTML comment that GitHub does not show, which is the fixed line
      10.3 looks for and is not open to rewording:

      ```text
      The specification for this issue was merged in #<number> before any of it was built, and without an approving review. Should I build it?

      Any reply here from a person with write access starts the build, whatever it says, unless it opens with "stop". To have nothing built, close this issue.
      ```

      ```text
      <!-- igor:merged-spec-question -->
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
      No build of mine has run on this pull request, and it now changes these files outside the specification:

      <paths>

      I have not started the build. Take those changes off the branch and approve again, and I build from the specification alone. Or approve again as it stands, and I build on top of them.
      ```

      ```text
      <!-- igor:spec-moved-on -->
      ```
- [ ] 14.9 The line a run or a later cycle adds to the body where one of the loop's own
      commits ended a review (13.38), with the reviewer's login where `<login>` stands and
      the commit's short id where `<commit>` stands. The wording is a
      first version for the repository's owner to review, and may be reworded:

      ```text
      @<login> reviewed this pull request before my commit <commit> landed, so that review no longer counts. I have asked for it again.
      ```
- [ ] 14.11 The line a later cycle puts in the body, where the read's findings would stand,
      when it cannot read the read's report (13.38). The wording is a first version for the
      repository's owner to review, and may be reworded:

      ```text
      A consistency read of this pull request ran, but its findings and the list of what it was not given could not be retrieved, and are not shown here.
      ```
- [ ] 14.12 The lines a later cycle writes in place of a body's description, and as a reply,
      where the role's publishing has a step for that text, and the text the run stored is
      missing or fails its check
      (13.38). The wording is a first version for the repository's owner to review, and may
      be reworded. The first block is the body's line, which stands where the worker's
      description would, and the second is the reply:

      ```text
      A description of these changes was written, but it could not be published. The commits on this pull request show the changes.
      ```

      ```text
      I made changes for this. My account of them could not be published, so the commits on this pull request are the record of what changed.
      ```
- [ ] 14.13 The sentences #140's reply to a mention carries as the cause of the pause, while *A refused state-branch write stops the role's new runs* has
      the role stopped. They may be changed by the repository's owner in review of this
      change, not by whoever builds this:
      ```text
      The state branch is refusing writes. I'll answer once that is fixed.
      ```
- [ ] 14.14 The two lines the process puts in the summary it logs for each cycle while
      the stop of *A refused state-branch write stops the role's new runs* stands. `<role>` is the role's name, and `<status>` and `<message>` are the code host's HTTP
      status and error message for the refused write; the rest may be changed by the
      owner, not by whoever builds this:
      ```text
      role <role> is stopped in this process: the state branch refused a write (<status> <message>).
      It starts work again when its test write to the state branch lands.
      ```
- [ ] 14.16 The cause #140's paused reply gives while the drafts condition holds a mention
      (*The drafts condition's paused reply names no repository*, *The drafts condition's cure says to restart the Igor*), and the cure lines of the
      condition's report (*The drafts condition's report names its repositories and its
      cures*). `<repositories>` lists the repositories recorded under the drafts condition's cure key.
      The wording is a first version for the repository's owner to review, and may be
      reworded, but the reply never names a repository or the cure key `role:<role>:drafts`:
      ```text
      A repository I work in offers no draft pull requests, and this role may open only drafts. I'll answer once a person adds `pr` to the role's `allow` (and to the `allow` it inherits, where that lacks it) or makes draft pull requests available. Where that change left the role's file as it was, the person also edits that file. Then the person updates my copy of the roles and restarts me.
      ```
      ```text
      role <role> starts no first run on any issue, and no build in <repositories>, which offer no draft pull requests. To cure it, add `pr` to the role's `allow` (and to the `allow` it inherits, where that lacks it), or make each repository public or move its owner to a plan that offers drafts, and then edit the role's file, update the Igor's copy of the roles and restart the Igor.
      ```
- [ ] 14.17 The cure line of the state-directory condition's report (*A failed write to the
      held store is an occurrence on its instance*). `<role>`, `<host>` and `<path>` are filled in by
      the loop. The wording is a first version for the repository's owner to review, and may be
      reworded:
      ```text
      role <role> on <host> takes no new item: Igor could not write to its state directory, <path>. To cure it, make that directory writable by the user Igor runs as; the next cycle on <host> that can write there clears this.
      ```
## 15. What the loop's own checks run


- [ ] 15.1 *The loop's own checks run nothing from the worker's tree*: the loop finds
      spec-check's script at `<skills_dir>/skills/spec-check/scripts/spec_check.py`. Where
      #174's code is on `main`, `<skills_dir>` is the directory it resolves, and for a
      two-phase role spec-check joins the skills that `igor run` links into the directory
      `igor run` assembles, which is `<skills_dir>` for that run. Until #174's code is on
      `main`, `<skills_dir>` is `IGOR_SKILLS_DIR` from the server's environment, or
      `/opt/igor/skills` where that is unset: the variable and the default #174 uses.
      The loop finds `openspec` on the `PATH` of the Igor's own process, and its code holds, as a
      constant next to the script's path, the oldest `openspec` version the script accepts:
      1.16.1 for the shared-skills commit that 15.2 pins. 13.3, 13.10 and 9.3
      run these two and no other copy
- [ ] 15.2 *A read that could not be made is retried, with nothing posted* and *A script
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

- [ ] 16.1 The model `model/TwoPhaseFinish.tla`, its configurations and the workflow
      `.github/workflows/tla-two-phase-finish.yml` ship with this change; this task writes
      none of them. The model has one two-phase pull request whose run can be killed
      between any two steps from the record to the closing entry, with the budget gate
      refusing the read or the archive step, several processes of the role, and a review
      that arrives meanwhile. Each rule that task 13.38 builds is a constant of the model,
      and each invariant's comment names the requirement it checks. The task is to build
      13.15, 13.37 and 13.38 so that each constant's rule holds in the code: the row before the push, and no push where the row cannot be written; the read's report
      before the read's commit; a write of the row that lost a race made again; no new run by a process one of whose writes the state branch refused outright until its test write lands; the watermark held back for an item that stop kept from starting;
      the finish only where the row's commit is on the branch; no archive step by a resume of either kind
      once the last body is written; the claim before any step;
      the look for a reply before posting one; the record's commit in the last body; the
      closing entry also where nobody is asked; and the new request to a reviewer whose
      review a commit of the loop's ended, for every kind of run. Where the build has to
      depart from a rule, change the model and its configurations first and run TLC.
      The workflow runs every configuration; a
      configuration added under `model/` is added to the workflow's list. The model's
      opening comment says what it leaves out
- [ ] 16.2 `openspec archive` moves this change's directory, `model/` with it, under
      `openspec/changes/archive/`, where the workflow still finds it. In the same commit as
      the archive, move `model/` on to `openspec/specs/two-phase-workflow/model/`, where
      spec-check keeps a capability's models, and change the workflow to match: its two
      `paths` lists, the `cd` line of both jobs and its opening comment name that directory
      and no other
- [ ] 16.3 The model `model/RunLifecycle.tla`, `model/RunLifecycle.cfg` and
      `model/negative/lifecycle/` ship with this change, and the workflow runs them; this task
      writes none of them. The model checks the lifecycle table in `design.md`, with one
      constant for each rule, under whose negative configuration TLC must find an invariant
      violated: a failed held-store
      write, which counts under the state-directory key and defers nothing, a follow-up
      file's handoff that leaves an open pull request's record open, a fresh branch after a
      record closed on an unopened one, held writes made once, and an unopened branch with an
      open record counted as work in flight. The task is to build 13.22, 13.37, 13.38 and 13.48
      so that each holds in the code, with the entry that closes a start-over's record closing
      every record it was started over for. Where the build has to depart from the table,
      change the table, the model and its configurations first and run TLC

