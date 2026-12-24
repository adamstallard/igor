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
- [ ] 1.4 Try to create a draft pull request in a private repository whose owner is on GitHub's free
      plan. Where GitHub refuses it, record the error, so that 13.39 can tell it from any other
      refusal. Where GitHub creates it, no refusal is left to build for: ask the repository's
      owner whether the drafts rules 13.39 lists go, before building any of it. `design.md` holds what is assumed until then
- [x] 1.3 Confirm that `Answers #n` in a pull request body closes nothing on merge, and still
      produces the `CROSS_REFERENCED_EVENT` that `inFlightFrom` reads. The event was measured on
      2026-09-28 (issue #139 ← PR #140), and the merge on 2026-12-05 (igor-throwaway-tests
      issue #24 ← PR #25); `openspec/specs/two-phase-workflow/decisions.md` holds both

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
      actionable review, alongside an own artifact that cannot merge; 11.1 admits one past phase
      one with a change request, and 13.15 one whose read is due
- [ ] 5.3 `planCycle` finds these by scanning every result, next to the catch-up scan
      (`src/loop.ts`). They go into a `toResume` list beside `toCatchUp`
      (`src/loop.ts`), carrying whether they are to be revised or implemented. A conflicting
      artifact goes to `toCatchUp` first and is resumed on a later cycle
- [ ] 5.4 *A resumed item passes the stop gate and the deferral gate* and *A resumed item does not
      hold its source's watermark back*: put `toResume` through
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
      delimiters, and phase one's filter applies
- [ ] 8.3 After a commit: reply on the pull request naming the change requests answered and
      saying what changed, re-request review from each author of an answered change request,
      and release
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
      reason in a fenced block whose fence is longer than any run of backticks in the text, a block in which GitHub reads no `@` as a mention (13.21). Where the message says every requirement is met, on a head that does not already hold
      the archive (13.65), the loop starts the archive step once any read that is due and any fix round it led to are done (13.10, 13.14), or
      straight after the worker's commit where no read is due (13.3). The archive step is a
      new worker run on the same tree, with a fresh prompt that asks for two things: the
      follow-up file of 9.10, then `openspec archive` on the change. The loop never runs that
      command itself. The loop commits the archive only where four things hold. The step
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
      one issue for each heading whose title a ticked task carries, where `tasks.md` held that task (matched by its task number) unticked both at the commit before
      the earliest commit any phase two's 13.25 record names as its push on the branch, and when
      the archive step began, and after the push
      files each listed issue through the tracker adapter and replaces that task's `(issue:
      <title>)` in the archived `tasks.md` with the issue's link, in a commit of the loop's own,
      logged in a row of the record and then pushed. Where a task's pointer names a
      heading that fails that test, the archive is discarded as in 9.3 and the body names the
      task. A heading no task carries is left unfiled and named in the body. This serves *A follow-up issue is filed for a task,
      after the archive is checked* and *A follow-up issue is filed only for a task the approved
      specification held*. For *A follow-up issue notifies nobody and is filed
      once* and *Each follow-up issue a run record lists is filed exactly once*, the loop opens each issue through #257's `createIssue`, under which no `@` notifies
      anybody (`surface-adapter`'s *A tracker adapter opens an issue*), and ends
      each issue's body with the non-closing reference to the item (6.4). Before filing, the loop looks through the item's 13.25 records for a
      row naming the heading's title, and reuses the issue a URL row gives, or else an issue
      the Igor's App opened in the item's repository, found by listing the issues that App
      opened since the earliest such row, whose title is the heading's and whose body ends with
      the item's reference; it logs the reused issue's URL in a row. It files only where it
      finds none, logging a row of 13.25's record kind, naming the record's commit and the
      title, before filing, and a row with the issue's URL after; where that first row cannot be
      written, it files nothing.
      The link commit follows the last filing. Where `createIssue` fails, the run makes its other
      writes but requests no review, and a later cycle's late finish (13.25) files the issue,
      pushes the link commit, and leaves the review request to 13.25's late request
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
- [ ] 9.5 *Phase two rewrites the artifact's title and body* and *Phase two asks the role's reviewers for review*: after the commit and any read that is due (13.3), update the title (drop the marker) and the body (the code and the
      spec, and `linkage`), ending the body with the line below, which tells people that phase two
      has published and which the loop strips from every text a worker wrote; it may not be
      reworded once any artifact carries it:

      ```
      <!-- igor: phase two has published -->
      ```
      Then append to `executions.ndjson` a row of a kind of its own naming the artifact, which
      records that phase two has published. Every check of an artifact's phase in this change
      uses 13.25's phase test.
       Note a change to the item's title, body or labels after the approval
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
      comment. An edit to the item's title or body restarts nothing. A label edit restarts
      the item only where it is the hand-over that 10.3 reads. A comment from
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
      phase is read from the run records and what the branch holds (13.25's phase test). In §5.4, rewrite the existing passage that defines "authorized" (it names the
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
      what it holds back in that process's memory. Add the run records on the state branch as the one
      exception to §5.0.2. Two facts make them one: read with what the branch holds, they give
      each artifact's phase; and the run logs 13.25's record, holding the texts it will publish,
      before its push, so that a
      later cycle can make from that record each write a run killed after its push left (a late
      finish); a failed write of the record stops the push, so no push goes without one. A late
      request, a late finish and a read-due resume are acts of their own that take up no run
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
      *A phase two that loses its claim logs its record before its commit*: before that commit,
      or before the draft push of a phase two on a fresh `-build` branch,
      a phase two logs a 13.25 record naming the commit as its push, listing the message and the
      follow-up issues of an archive the commit holds, and naming nobody to ask; where that
      write fails, it pushes nothing, its message says that nothing was pushed, and the cycle's report counts the
      run as failed. The run makes only the commit and the message; 13.25's
      late finish files the issues once the message is answered. *A phase two that lost its claim with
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
      may write to a repository*, which #140 adds with its own decision-record entry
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
      requests no review. Where the read's run ends without its findings (where #216's code is on `main` and flags the item's run for that, #216's
      rules for a flagged run apply instead), for a cause other than the budget (13.15) or a cut-off
      from outside (13.70), or the script cannot run, the run ends without publishing (13.59): it
      pushes nothing, posts and defers nothing but what 13.72 gives, and releases the claim (`graceful-handoff`). Where the script cannot run, it also records
      that in the execution log under a new instance-scoped cure key,
      `instance:<role>@<host>:spec-check` (13.34). 13.26 has `stuck-conditions` count the entry. A loop started with
      `igor run` writes no such entry (*A loop under `igor run` counts nothing when the
      script is missing*, tested here). Where the script runs and reports an error in the
      change, the loop pushes the worker's commit alone, opens no pull request, and posts a
      handoff on the item that names the error, says that the read could not be recorded and
      names the branch where no pull request is open. That handoff defers the item as any does,
      which keeps 13.15 from resuming it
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
- [ ] 13.14 *Findings get one fix round, and what remains is reported*: where the first read's
      report holds a finding, the loop starts one new worker run on the same tree, with a
      fresh prompt that holds the report as untrusted data and asks the worker to amend the
      change. The loop keeps of its edits only what the phase's path rule publishes. It then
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
      reports findings, on whichever of the role's seats the gate admits, records the read
      (13.10), pushes, and requests review as 13.35 has it

- [ ] 13.16 *The worker's work is pushed after its read*, *A run's pull request opens after its
      push*, *A two-phase run holds back its texts
      until its last model step* and *Review is requested only from those whose review counts*:
      for a two-phase role only, `src/execute.ts` pushes the run's branch once, after its last read that is due is recorded, carrying the worker's, the read's and any
      archive commit, and calls `codeHost.produce`, which opens the pull request (10.2's `-build` pull request too) after 9.10's filing
      and its link commit, with `draft: true` where `allow` lacks `pr`
      and with no reviewers; review is then requested separately, through 7.3, from the people
      tasks 4.0 to 4.3 accept. `runItem` makes its held writes (13.63) after its last model step
      and before its push. At an earlier end it makes them at a stop; at a lost claim, where its pull
      request is not yet open pushing its commits and opening the pull request as `main`'s
      lost-claim rule publishes work; at a handoff that ends it; or as it ends without
      publishing (13.59). *A run that loses its claim before its pull request opens offers its
      work as a draft*: a first run or build whose pull request is not yet open opens that pull
      request as a draft with no reviewers, even where a read is due or `allow` lists `pr`, with
      a body built from the held store; tests for its scenarios. *A lost claim's draft carries
      only text that passed its steps*: the code writes that body as any body is built, taking the worker's words only from the passed
      texts the held store keeps where the role has a step, and from the transcript where it has
      none; a test for its scenario. Phase two's review request (9.5) goes to the people tasks
      4.0 to 4.3 accept too
- [ ] 13.17 *A review is not acted on while a read is due*: `planCycle` puts the read-due
      resume of 13.15 ahead of `actionableReview` (5.1), so that no revision and no phase two
      starts on an artifact while a read is due on it, save the revision 13.31 lets a change
      request start to fix an error the script found
- [ ] 13.18 *A revision after the archive says that no read covers it*: after a revision's
      commit, where the change is archived and the commit edits a file
      `openspec/specs/*/spec.md`, the loop starts no read of that file, and the reply that answers the
      change request (11.2) ends with a sentence saying that no consistency read covers the
      edit
- [ ] 13.19 *A two-phase run that ends without publishing posts only its cause's handoff*
      (`graceful-handoff`) and *A run that ends without publishing releases without a message* (`work-claiming`): where a
      two-phase run ends without publishing, the run releases its claim, posts nothing about
      the release, and posts a handoff only where 13.37 or 13.72 gives one. Tests for each scenario of the two requirements
- [ ] 13.20 *A two-phase artifact is the Igor's own pull request on a two-phase role's item*:
      one predicate, used by 5.1, 5.2 and 13.15, that is true for an open pull request
      authored by the Igor's own App on a branch 3.7 matches, while the `workflow` that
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
      the worker, before it tests the four conditions
      under which 9.3 keeps an archive. Where the check stops the run, the loop discards the
      archive step's changes, commits no archive, files no issue, and posts a handoff on the
      item naming the file and the run's branch. *A follow-up file's handoff ends the run as its
      pull request allows*: with no pull request open, the run pushes its commits but the
      archive step's, opens no pull request, requests no review and releases its claim; with one
      open, it goes on as after a discarded archive, and the deferral the handoff writes
      holds back none of its remaining steps. Build this after #175's code is on `main`. Tests
      for every scenario of those two requirements
- [ ] 13.23 Tests for each scenario of the requirements that 13.17, 13.18 and 13.20 to 13.22
      name, and of *Review is requested only from those whose review counts*. Task 13.12 tests
      the requirements that 13.16 names, and 13.19 its own
- [ ] 13.24 Tests for each scenario of *The loop's own checks run nothing from the worker's
      tree*: 13.10 builds its guard on spec-check's script and on git, and 9.3 its guard on
      `openspec validate`. Task 9.11 tests *The archive step is budgeted and confined to
      `openspec/`*
- [ ] 13.25 *A run logs its record before its push, and a failed write publishes nothing*, *A
      later cycle finishes the writes a run left after its push*, *A run record is marked done
      once its writes are made*, *A cycle that cannot read the run records acts on no two-phase
      item*, *An artifact is at phase one until phase two has published on it*, *A request
      for review that could not be made is made on a later cycle*, *A late request asks each person
      the run should have asked*, *A merged artifact's late
      finish files only its follow-up issues*, *A late finish that still fails after a day
      hands off*, *A run record names what a later cycle needs to finish the run*, *A late finish after
      a lost claim waits for the message's answer* and *A run whose texts may not be kept writes its record without them*. **The record.** Before its
      push, after its last check of the claim, a run writes a run record to the execution log,
      with a row kind of its own so that code counting runs in the log skips it, naming the
      commit it is about to push, the pull request's number where one is open, whether the run is a phase two, the review ids it answers, the
      people it is to ask, and each write its end will make; 9.4's record names the head the run started on, no push and
      nobody to ask, and 13.2's record names a lost claim's commit and nobody to ask. The
      writes are: the follow-up issues 9.10 lists; the title, body, reply or handoff it will
      publish, taken from the held store (13.63); and, for a phase two that publishes, the closing keyword for the item (the linkage) and 9.5's log entry that phase two
      has published. The people to ask are the role's `reviewers` after a first run or phase two and the answered
      reviews' authors after a revision, and, after every run that requests review, each person whose
      review the run's push leaves no longer current (13.38); after a mention's run, only the people whose review its push ended. Where that write fails after
      the tries *A state-branch write that lost a race is made again* allows, the run pushes
      nothing, ends without publishing (13.59) and counts as failed in the cycle's report; where
      #173's code is on `main` and the last try got no answer, the run also counts toward #173's
      *Two runs in a row that the surface failed stop a cycle*. A refused write is a failed one.
      Where the run's texts draw on a source more private than the state branch's readers, as #216's code marks such a run (before that
      code is on `main`, no run counts as one), the record holds none of them and lists as withheld each
      write that needs such a text, by its kind (title, body, reply, follow-up issue). For such a record, the late
      finish makes the other listed writes, posts 14.19's handoff on the artifact, and marks the
      record done; a withheld follow-up issue holds back no late request. The run, or a late finish, adds rows of the record's kind: each login
      7.3 lists as refused, each follow-up issue's URL (9.10), the link commit before pushing
      it, a row for each listed write as it is made, and a row marking the record done once all
      are.
      **The phase test.** An own artifact is past phase one where its branch holds the commit a
      phase two's record names as its push (tested through the code host's comparison of that commit with the head), or
      where the log holds 9.5's entry for it; otherwise it is at phase one. Each cycle reads the
      records once, before `planCycle` acts, and its late finishes and late requests use that
      read together with the rows the cycle itself adds; where that read fails, the cycle starts no
      two-phase run, read, late request or late finish and posts nothing on a two-phase item.
      **The late finish.** Each cycle, before `planCycle` starts any run, for each own
      two-phase artifact whose item is not claimed and passes
      the stop and deferral gates, and whose branch holds the commit of any run record, take the
      newest such record and, unless it is marked done, make each write it lists that has no
      row: the title, body and reply or handoff; each follow-up issue, filed as 9.10 files it,
      then the link commit, logged before it is pushed; and the linkage and 9.5's entry. Where the run was
      killed before posting a lost claim's message (13.2), the late finish posts it and makes no
      other write until a person answers it, by the test 10.6 applies to an answer to a deferral. Once every listed write is made, mark the record done. Look the
      artifact up by the pull request number in the record, even where its item is closed or its
      branch deleted. Where it was merged, make only the follow-up filings, and then mark the record done; where it was closed unmerged, make no
      write the record lists, and mark the record done. Where a listed write has failed, log a row of the failure; where a write is still
      unmade 24 hours after its first such row, stop, post 14.18's handoff on the artifact, log a
      row for it, and then mark the record done; a later cycle posts the handoff where no such
      row is logged, so a kill between the post and the row can post it twice. **The late request.** Each cycle, for each own open
      two-phase artifact on which no read is due by 13.3 and `actionableReview` finds no
      actionable review, whose item is neither deferred nor claimed,
      whose record's follow-up issues all have URL rows and, where it lists any, a logged link
      commit, and whose head is the record's commit or that link commit with the record's commit
      as its parent, take as the people to ask: each person the record names whom the record
      does not list as refused (7.3) and for whom the pull request's timeline shows, after that
      commit, neither a review request nor a review; and each person whose review a late
      finish's link commit ended (13.38). Read each one's permission (4.1), and request review
      from each whom tasks 4.0 to 4.3 accept, one login to a call. For each login the code host
      refuses, log a row of the record's kind, which run-counting code skips. The row names the
      record's commit and, where #99 is on `main`, carries the refusal's status and the place it
      came from, as #99 has a failure record carry them; this task reads that row with the
      record. Take no claim and
      start no run for either act. Tests for each scenario, *A run killed after its push gets
      its review requested later* among them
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
      no review; after a lost claim it goes on as 13.2 and 13.16 have a lost claim go on. *A
      resume for a read and a late request for review pass the item's gates*: the read-due
      resume of 13.15 and the late request of 13.25 go through the stop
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
      every pull request of the Igor's for the item that was opened before it. This rule on a merged implementation, and 10.3 for a merged specification, also build `work-claiming`'s *A hand-over made before a two-phase artifact's merge starts nothing*. `planCycle` starts no second build after a `-build` pull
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
      two-phase pull request at phase one (by 13.25's phase test), `runItem` publishes the run's work through the phase-one path filter of
      6.2, runs the read of 13.10, then posts the reply to the mention, which names each
      dropped path. It requests no review and never starts phase two. The mention's run takes every step in its process; where it ends without
      publishing (13.59), it posts no reply, and #140's mentions source offers the mention again
      as unanswered. Build this after #257's code is on `main`. Tests for the
      scenarios of the requirements this task names
- [ ] 13.32 *The worker's answer is recorded on its commit, and the fix round answers again*:
      the loop parses the answer line of task 14.5 from the worker's final message and writes
      it as the trailer `Requirements-met: yes` or `Requirements-met: no` on the worker's
      commit; the fix round's prompt (13.14) at phase two asks
      for the same line, and its answer goes as the same trailer on the read's commit. 9.3
      decides on the newest answer the run's own worker or fix round gave.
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
      and *After that reply, the next approval starts phase two*: where 13.25's phase test finds at phase one an own open
      artifact, 3.5 finds a path outside the specification path, and `actionableReview` finds an approval, the loop looks
      among its own replies on the artifact for the fixed line of task 14.6. Where there is
      none, the loop posts the reply of 14.6 itself, with no claim, no claim message and no
      worker run; the reply carries 3.5's line naming the approval it answers, and the
      paths one to a line, each in 13.7's code span. Where the fixed line is there,
      `planCycle` resumes the item for phase two (9.1) on the branch as it stands. An
      artifact whose other paths were removed is at phase one, and the loop treats it as any
      phase-one artifact. Where a worker's final message ends with neither line of 14.5, 13.32 writes
      `Requirements-met: no`, and 13.2's commit after a claim lost at phase two carries
      `no` too. So each commit of a phase-two worker's work carries the trailer. The loop strips 14.6's fixed line from every
      text a worker wrote before posting it, as 3.5 and 10.3 strip theirs. *A reply that answers a review is posted whatever the role allows*:
      the three replies it names skip the `allow` check for `comment`. *A two-phase reply
      or review request the loop makes itself needs no claim* (`work-claiming`): this
      reply, 13.25's late request and late finish, and 10.3's question about a specification
      merged unapproved post no claim, with a test for each of the four acts. Tests for each scenario of the four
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
      `draft-pr`, in a message that names `allow`, `pr` and `draft-pr`. *A read that no run caused is followed by a new review
      request*: where 13.15 resumes an artifact for a read, the cycle collects in memory, before
      it makes the read's commit, each approval or unanswered change request then current. It
      then writes 13.25's execution-log entry naming the role's reviewers and the people who
      wrote those reviews, pushes, and requests review from them through tasks 4.0 to 4.3, and has `prBody` add one
      sentence saying what made the read due and, where such a review ended, that the read's
      commit ended it. Tests for each scenario of the two requirements
- [ ] 13.36 *A mention on an artifact past phase one is handled as a revision of it*:
      where #257's code starts a run from a mention on an own artifact past phase one by 13.25's phase test, `runItem` runs it as the revision 11.2 performs, with the reply going to the
      mention and no review requested. *The read's run is a worker's run whose prompt is the
      read's brief alone*: 13.31 builds the prompt; the run goes through `budgetGate` and a
      seat as a worker's does. *A resumed run claims the item and publishes on the same pull
      request*: 8.1 and 9.1 claim the item through `takeClaim`. Tests for each scenario of
      these three requirements
- [ ] 13.37 *The cause table decides how a run goes on*, *The cause of a step's end names what its
      run posts*, *A cause clears by itself while one seat needs no person* and *After the push, a
      condition's stop waits for a late finish*: write the table as one function, from a cause to a
      wait, a post and an end, that `runItem` calls for every model step between the worker's commit and the push that the gate
      refuses or that something outside the step ends. No step has a rule of its own
      there, the archive step included. The function takes every cause that holds and answers for
      the topmost; a test gives it each pair of causes.
      **Sorting a refusal.** `budgetGate`'s result says why each seat the role draws on was passed
      over. One function sorts those reasons into those a person must cure (an open stuck
      condition on the seat, a seat file missing, no seat serving the role) and those that end by
      themselves (a window's reset, a reserve, the role's `budget_share`, the Igor's next reading
      of the seat's usage, another run's end). A unit test fails on a refusal
      reason the function does not sort, so that a change adding a reason must sort it. The cause clears by itself where any seat has
      only reasons of the second kind, where a bound on answering mentions refused the step, and
      where a seat's limit cut the step off.
      **The posts.** For a cause that needs a person, or a step that fails on its seat, the step ends
      through the path `runItem` takes for a worker's run so refused or failed, which posts a
      handoff only where `seat-budget` or `stuck-conditions` requires one. For a condition's stop
      the handoff is the one #228's code posts, and for a removed seat file #171's (13.49). This
      task adds no handoff code beside them.
      **After the push.** Where #228's code ends a run after its push, `runItem` leaves the run
      record not done, and 13.25's late finish skips the item while the condition is open.
      This task also builds *At the reserve line a run goes on only by an admitted call*:
      `budgetGate` judges each step after the worker as it judges a new run, and on a seat at or
      past its reserve line admits only the calls that 13.38's **Admissions** let through. Tests
      for each scenario of the five requirements
- [ ] 13.38 Build thirteen requirements of `two-phase-workflow`. The first three say which later
      calls of a run `budgetGate` admits on an earlier step's seat, as **Admissions** below builds it. Where the gate
      picks no seat of its own, a fix round and the read after it go on the seat of the read that reported the findings,
      and the archive step, the read after the archive, and a call of a step another change adds before the push go on
      the seat of the model run before each. The three are *A call admitted with the
      run before it may spend into the reserve*, *Some seats refuse even a call admitted with the
      run before it* and *An admitted call is excepted from the ceiling and the line* (the ceiling is
      a role's `budget_share`, the line a reserve line, the seat's or the role's). The other ten: *A write is not made twice, and a long rate limit ends its tries*, *A state-branch write that
      lost a race is made again*, *A step the gate still refuses costs the run and not the
      item*,  *A refused text
      of a worker's second work leaves the first work to be published*, *A read that a mention's
      bounds admit is admitted with its fix round*, *A run whose text its step refuses has
      failed before it published*, *The steps that follow a mention's run are answering too*,
      *Text that must pass a step is passed before the push and stored*, *A two-phase run holds
      back its texts until its last model step* and *A review that a run's own commit ended is
      requested again*.
      **The run's order.** `runItem` runs the worker, commits in the run's tree (where #153 is on
      `main`, each commit is signed as it is made), then runs each read due with its fix round and, at phase two,
      the archive step and the reads after it, then passes its texts through the pre-publish
      function below, so that the description covers every commit pushed. It then makes its
      held writes (13.16) and its last check of the claim (13.2), writes 13.25's record
      naming the head it is about to push and the follow-up issues to file, pushes the run's work
      once, files the follow-up issues and pushes their link commit (9.10), opens the pull request or
      rewrites the title and body and, for a phase two, appends 9.5's entry, posts the reply,
      requests review, and marks the record done (13.25).
      Where #188's action log is on `main` when this is built, `runItem` keeps the whole log
      with the transcript in the held store (13.63), the process's memory, and writes both with its
      other held writes (13.16), an end without publishing included; a killed run discards the
      log with the store, and every run discards the entries of a step cut off from outside
      (13.70). Where
      #217 is on `main`, every comparison this change makes of a value read back from the state
      branch or from a text the Igor posted (13.25's records and refusal rows found by commit,
      refused logins against the timeline's, an earlier reply) compares it with the value it
      holds in memory, after redacting that value, as #217's *A value read back is compared in
      its redacted form* has it.
      **Retries.** The retry rule below covers every write to the state branch that this task,
      9.10, 13.11, 13.16, 13.25, 13.26, 13.39, 13.40, 13.63, 13.64 and 13.67 make for `two-phase-workflow` and `stuck-conditions`. Each
      such write that is refused because the branch or the file changed since it was read (a
      moved ref or a `sha` mismatch; both are tried again), or that the code host leaves
      unanswered (no status, a 5xx, a 408, a 429 or a rate-limit 403), is tried again: four
      tries in all, the first included. Each further try first reads the branch's head, counts
      the write as landed where the head already holds it (an unanswered write can have
      landed), and otherwise writes on that head; a try after a rate-limit answer waits the time
      that answer names; where that is over a minute no further try is made, and the write has
      failed as after its last try. The test for a landed write looks for the row or entry the
      write would add, and for the file it would write, each compared in the form the write
      would store, redacted as it would be. Where pull request #207's `noteHandoff` and `writeStateOver` are on
      `main` when this is built, they take this rule for `deferred.json`: four tries, the
      unanswered answers retried, a 409 retried too, and a 422 retried only for a write naming no `sha`,
      since #207's code already retries those for that file, and the head read before each
      further try. A write refused for any other reason has failed at once.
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
      reading has passed the usage line #143 checks it against for the role, and #143 waits to
      read the seat again. #143 sets that line from the larger of the seat's and the role's reserve. `budgetGate` ties the archive step and the read after the archive the same way to the model run before them, admitting each on that run's seat. A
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
      passed to `budgetGate` as a call of the latest read, fix round, archive step or worker's run before it
      in that run: `budgetGate` chooses a seat as for any call, and where it chooses none, and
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
      **A review the run's own push ended.** At its review request, every run adds each person
      whose review counts (4.0 to 4.3) and who submitted a review on the artifact while the run
      was under way, after the review it answers, which the run's push ended. A mention's run,
      which makes no other request, requests review from those people alone, after its reply.
      The body gets 14.9's line once for each such person. 14.9's lines come directly beneath
      the first text of 14.2 at phase one, and first among the body's visible lines past phase
      one.
      Tests for each scenario of the other ten requirements, and for two scenarios of
      *A resume for a read and a late request for review pass the item's gates*, which 13.27
      builds and whose two scenarios here need this task's admissions: *A run still going is not resumed beside itself* and *A read that waits for
      budget holds no watermark back*. Tests for each scenario of the first three requirements, save *A fix round does not run on a seat whose file was removed*, which 13.49 tests.
      *Some seats refuse even a call admitted with the run before it* has no scenario for a seat
      that a worker running now spends from, so one more test covers it: on such a seat
      `budgetGate` refuses a call that it would otherwise let through
- [ ] 13.39 *A role that may open only drafts hands off where the host offers none*
      (`two-phase-workflow`), and `stuck-conditions`' *The first refused draft opens the drafts
      condition*, *A draft-only role on a repository without drafts is a condition on the role*,
      *The drafts condition's report names its repositories and its cures*, *The drafts condition clears when the role's file changes*, *The drafts condition's cure says to restart
      the Igor* and *The listing says what clears a drafts condition*. In `openPullRequest`, where the code host returns the error that task 1.4
      records for a repository without drafts, the loop appends under the drafts key a condition row of kind `check` with `met: true` (main's `{kind: 'check', key, role, met, discriminator}`; `met: true` says the cure key's fault was observed), which `conditionOf` counts as one occurrence, holding the
      repository's name, the host's response status where #99 is on `main`, and, as its discriminator, a hash of the role's file and of the `allow` the role inherits, and only then posts that handoff. In
      `src/conditions.ts`: `scopeOf`, `thresholdFor` and `probeAt` for the key; `observes` lets no
      run row observe the drafts key, so that no run clears it (main's `observes` counts any run row of
      a role toward that role's conditions), with a test for the run in the scenario *No run
      clears the drafts condition, and no item probes it*;
      `carriesDiscriminator` returns true for the drafts key, as it does for the keys that carry a discriminator on `main`, `discriminatorOf` reads the hash from the drafts `check` row, and the `current` callback, which `conditionsFrom` takes and passes on to `conditionOf`, gives the hash of the role in force: what `loadRole` last read, or, once #208 is on `main`, the role from the last commit of the roles repository that #208 pulled in and applied, never a role file from a commit #208 fetched and refused for a failing read (on `main`, `serve` calls `loadRole` only at start, so there the condition closes only after a restart). The `current` callback only detects a changed hash; what closes the condition is the `check` row with `met: false` that 13.67 appends. While the condition is open, `planCycle` holds first runs in every repository, and holds builds only in a
      recorded repository; `describeCondition` prints 14.16's cure lines. Where #217 redacts
      the repository's name, the match against a candidate's repository uses the redacted form.
      Correct each comment and text these requirements make false, in the version on `main`
      when this is built (#224's rewrite once #224 has merged). Tests for every scenario of
      those seven requirements. Where 1.4 finds that error cannot be told from other refusals,
      build none of this task, and before the change is archived remove from it those seven
      requirements, *The drafts condition holds back only a mention whose run would open a pull
      request*, *A mention the drafts condition does not hold back runs as usual*, *The drafts condition's paused reply names no repository*, *igor run neither opens nor
      clears the drafts condition*, 12.6, 14.16, every drafts scenario of another requirement
      and every passage naming them, and take the drafts condition out of *The spec-check and
      drafts conditions take no probe, held mention or cooldown*
- [ ] 13.40 *A script that lacks the `openspec` it needs counts as a script that cannot run*
      and *An open spec-check condition clears on a passing check at a cycle's start*
      (`stuck-conditions`): before each call of spec-check's script, and at the start of each
      cycle of `serve` while the spec-check condition is open, the loop checks that the script
      exists and runs `openspec --version` against the minimum 15.1 holds as a constant, reading
      nothing of the script's output. A failed check before a call takes 13.11's path; a passing
      check at a cycle's start appends the `check` row with `met: false` that 13.26 reads as the clear. The report of
      13.26 names both cures: installing spec-check, and an `openspec` new enough. Build *Only a handoff that defers the item answers a mention whose run has not replied* in the code that composes the handoffs of 13.11, 13.2, 13.22, 13.36 and 13.49. Tests for the scenarios of these requirements
- [ ] 13.30 Before archiving this change, do every step that this change's tracking issue, #149, lists as
      owed before the archive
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
      that the silence warning reads, an inline check in the `run` command (`src/cli.ts:490` on
      `main`: `if (!run.spoke && run.outcome !== 'refused' && run.outcome !== 'lost')`), so
      that the warning fires neither for a run released with no message nor for one whose
      message landed on its own pull request. After #140's code is on `main`, each in the code
      named after it: `stuck-conditions`' *The drafts condition holds back only a mention whose run would open a
      pull request*, *A mention the drafts condition does not hold back runs as usual* and *The drafts condition's paused reply names no repository*, in the code
      that holds #140's paused mentions, judged by *An item's first run is one with no artifact
      of the Igor's open or merged* (13.5); and *The spec-check and drafts conditions take no
      probe, held mention or cooldown* in `planCycle`. Tests for each scenario of every
      requirement this task names
- [ ] 13.46 A held mention probes a condition ahead of a run waiting to resume (scenario *A held
      mention probes ahead of a waiting resume*), an ordering #140 does not state, so this change's *While a condition stops the role, a resume is tried only as its probe* states it. Build `planCycle` to offer a held
      mention as the probe before any waiting resume, for a condition that takes a held mention
      as its probe (neither the spec-check nor the drafts condition takes one), with a test for the scenario
- [ ] 13.49 The removed-seat-file row of *The cause table decides how a run goes on*: where #171's
      code ends a model step after the worker because its seat file was removed, `runItem` holds
      back #171's handoff while 13.59's wait lasts, and lets #171's code post it, before 13.19
      releases the claim, only where the run ends without publishing. That handoff says that the
      item will be tried again, and writes no deferral. Where a seat's file was removed or no
      longer lists the role, `budgetGate` refuses there the calls that *A call admitted with the
      run before it may spend into the reserve* would otherwise admit. Build this after #171's code
      is on `main`. Tests for the scenarios *A read whose seat file is removed runs on another
      seat*, *A removed seat file with no other seat ends the run at once* and *A fix round does not run
      on a seat whose file was removed*, and for a seat whose file no longer lists the role
- [ ] 13.50 *A model step is any model run the loop makes for a run*: the code that applies
      13.49, 13.59's wait and 13.70's cut-off rule to a run's model steps treats the worker, the read, the fix round,
      the archive step and each step a change in force adds before a push alike; a test for its
      scenario
- [ ] 13.51 *The listing says what clears a spec-check condition* and *The listing says what
      clears a drafts condition* (`stuck-conditions`):
      `igor conditions` prints, for the spec-check and drafts conditions, no probe time and what
      clears each, and for the spec-check condition its count. For the drafts condition it
      prints 14.16's cure lines; for the spec-check condition it says that a cycle whose start
      passes 13.40's check clears it, and runs no check itself. Build this after #82's code is
      on `main`. Tests for the two requirements' scenarios and for *A role the spec-check
      condition stops leaves the service running*
- [ ] 13.52 *No answer-only or filing mention is held for the spec-check condition* and *An
      answer-only or filing run under the spec-check condition settles nothing*: under that
      condition, each mention on an item where work may start, as #257 defines such an item,
      goes to triage, as #257's code sends it under `directed-interaction`'s *Under a
      refused-command condition a mention is held only once triage gives it work*; only a
      mention to which triage gives work other than a filing is held, and the run of a mention
      to which triage gives only an answer or a filing starts, its row neither counted under the
      condition's key nor clearing an open one; a test for each scenario. The drafts condition's
      mention rule, which 13.42 builds, uses the same triage verdict. Build this after #257's
      code is on `main`
- [ ] 13.56 *igor run neither opens nor clears the drafts condition*: under `igor run`, the
      loop posts the drafts handoff but appends no `check` row beside it, and a changed hash read under
      `igor run` appends no clearing row and closes no drafts condition; a test for its scenario
- [ ] 13.58 *A check row of the spec-check or drafts condition counts and starts no
      cooldown*: in `src/conditions.ts`, `conditionOf` counts a `check` row with `met: true`
      under the spec-check or drafts key as one occurrence and starts no cooldown from it,
      though #228's code makes the row that opens a condition start a cooldown; a test for its
      scenario. Build this after #228's code is on `main`
- [ ] 13.59 *A run waits for a seat in its process for up to an hour* and *A run that ends
      without publishing is started over*: where 13.37's table gives a wait, `runItem` keeps its claim and tree and asks the gate again at
      each reset a refusing seat names and at least every five minutes, checking at each ask for a stop and for its claim as
      13.2 does, for at most 60 minutes
      in all from the run's first refusal, however many of its steps are refused; it ends at once where no seat the role draws on can come back within those 60 minutes without a
      person, as where every seat's reset is later than that. To end without publishing, `runItem` pushes nothing,
      discards the tree, posts nothing but the handoff 13.37 or 13.72 gives,
      records no deferral but 13.72's, makes its held writes (13.16) and releases its claim with no message (13.19).
      The item is then a candidate for any process serving the role, through the gates its
      kind of run passes (a new run's for a first run or build, *A resumed item passes the stop
      gate and the deferral gate* for a revision or phase two), on the artifact's head where its pull request is open
      and otherwise on a fresh branch (13.32's numbering). Under *A first run starts a fresh branch where a pushed branch has no
      pull request*, the cycle report names the old branch and nothing deletes it; tests for that
      requirement's two scenarios. A dead process's claim is left to #242's
      adoption, *A process that takes over adopts or gives back every claim of its role*; this
      task adds nothing for it. The wait's clock is the monotonic one, so that a suspended host
      does not stretch the hour. *A waiting run takes a seat ahead of new claims*: while any run of
      the role's process waits, `planCycle` starts no other item's run, new, resumed or adopted,
      on a seat on which `budgetGate` would admit a waiting step, so the waiting run gets the seat at its
      next ask; that other item stays unclaimed and counts, for #242's watermark, as one that found no
      free seat. *A waiting run ends when its process is asked to stop*: where the process is
      asked to stop while a run of it waits, `runItem` ends the run without publishing at once,
      as above, and the process exits without waiting for a seat, an exception to #242's *The
      cycle repeats without supervision*, under which a stopping process completes or hands off
      each item it holds. Tests for each scenario of the five requirements
- [ ] 13.60 *A two-phase run ends in the process that started it*: no path of `planCycle`
      resumes a run, or takes up its steps, that an earlier cycle or another process started. No act
      between runs takes up an earlier run's steps: 13.15's read-due resume is a run of its own,
      with a fix round but no worker, started only where nobody holds the item's claim; 13.25's
      late request and late finish, 13.33's claimless reply to an approval of a specification holding other paths, and the claimless acts `work-claiming`
      lists take up no run either. Tests for each of its scenarios
- [ ] 13.61 *An item whose first run ended without publishing holds its watermark back*: where
      a first run or a build ends without publishing, its `ItemRun` carries a field of its own,
      `holdsMark: true`, which `passesMark` (`src/loop.ts`) reads so that the cycle does not
      move the source's watermark past the item; where pull request #221's `passesMark` is on
      `main` when this is built, the field is passed to it as a held item is. It is not passed
      as `outcome: 'refused'` with `unanswered: true`, which mean a claim the tracker refused or
      left unanswered. A test for its scenario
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
      report's run counts) skips, carrying the role, the step's seat, its end time as `at`, and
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
- [ ] 13.66 *A late request asks only for the head its record names*: 13.25's late request
      compares the artifact's head with the record's commit and its logged link commit, and asks
      nobody where the head is neither; the next run then requests review for the head it
      pushes. *A resume for a read
      and a late request for review pass the item's gates*: a label naming this Igor's role whose `labeled`
      event names a person, as `main`'s adapter reads for *A label a person added is not a competing
      claim*, counts as no claim. Tests for their scenarios
- [ ] 13.67 *The drafts condition clears when the role's file changes*: the first cycle that
      reads a role whose hash differs from the open drafts condition's discriminator appends a
      `check` row with `met: false` and the new hash under the drafts key, which `conditionOf`
      reads as the clear and `igor conditions` shows. Under `igor run` no such row is
      appended (13.56). A test for the new last line of the scenario *Adding `pr` to the role clears the condition*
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
- [ ] 13.72 *Repeated unfinished ends hand the item off*, *Three causes make a run's end an
      unfinished end*, *That handoff answers the mention that started the run*, *Unfinished ends are counted from the runs' outcome rows*, *An unfinished end the
      state branch refuses is kept in memory* and *An outcome row says `produced` only for published work*: `runItem` marks the outcome row of a run that 13.11 ends because its read ended
      without findings, or that 13.25 ends because its run record's write failed, with which of the
      two it was. A script that cannot run marks the row only under `igor run`, as a third kind. Before that run releases its claim, count
      the marked rows of the role on the item, this run included, back to the newest run record of the role on
      the item. Where the count reaches `threshold` of `config.conditions` (`src/conditions.ts`),
      return `handed-off` with 14.20's text on the item, linking the mention where one started the run.
      Give that result no cure key, since `shouldDefer` (`src/deferred.ts`) defers no item whose handoff carries one. Where the append of the row, or `saveDeferrals`, reports a refused write, keep it in the process: the count reads
      the kept rows, and `dropDeferred` the kept deferrals, beside what the branch holds. Take the row's `outcome` from what the run did and not from `execute`'s result,
      which is `produced` as soon as the worker left
      work: `produced` as *An outcome row says `produced` only for published work* has it, `handed-off`, `stopped` and `lost` for the ends `main` gives
      those names, and `refused` for any other end without publishing. #173's *Another role's successful run lifts
      a set-down* reads this row's `outcome` and `at`, and needs it to lack `workerless`, the mark `src/loop.ts` puts on a
      run that started no worker. Tests for each scenario of the six requirements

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
      No build of mine has changed this pull request, and it now changes these files outside the specification:

      <paths>

      I have not started the build. Take those changes off the branch and approve again, and I build from the specification alone. Or approve again as it stands, and I build on top of them.
      ```

      ```text
      <!-- igor:spec-moved-on -->
      ```
- [ ] 14.9 The line a run adds to the body where its push ended a review (13.38), with the reviewer's login where `<login>` stands and
      the commit's short id where `<commit>` stands. The wording is a
      first version for the repository's owner to review, and may be reworded:

      ```text
      @<login> reviewed this pull request before my commit <commit> landed, so that review no longer counts. I have asked for it again.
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
- [ ] 14.18 The handoff a late finish posts when a write its run record lists is still unmade
      after 24 hours (13.25, *A late finish that still fails after a day hands off*). It quotes
      no text of the run. The wording is a first version for the repository's owner to review,
      and may be reworded:
      ```text
      I could not finish publishing this run's work for a day, and have stopped trying. Its run record on the state branch lists what is still undone, for a person to finish.
      ```

- [ ] 14.19 The handoff a late finish posts on a pull request where a killed run's texts could not
      be kept (13.25, *A run whose texts may not be kept writes its record without them*).
      `<writes>` lists the withheld writes by kind, such as "the title and body". The wording is a
      first version for the repository's owner to review, and may be reworded, but it never says why the
      texts were not kept, since that would reveal that the run read a private source:
      ```text
      My run was cut short after it pushed, and the text it was about to write was not kept. Left for a person to do: <writes>.
      ```

- [ ] 14.20 The handoff on the item when a role's runs keep ending without a read or a run record
      (13.72). `<n>` is the count. `<what>` names each kind among the
      counted ends, joined by `and`: `the consistency read ended without a report`, `the run record
      could not be written to the state branch`, `spec-check could not run`. The second block follows only where
      the Igor's own pull request for the item is open. The wording is a first version for the repository's owner to review, and may be
      reworded:
      ```text
      I tried this item <n> times and published nothing. What went wrong: <what>. I have stopped trying. A reply here, or an edit to this item, by a person with write access starts another run.
      ```

      ```text
      So does a new review of #<number> that approves or requests changes.
      ```

## 15. What the loop's own checks run

- [ ] 15.1 *The loop's own checks run nothing from the worker's tree*: the loop finds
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

- [ ] 16.1 The model `model/RunLifecycle.tla`, its configurations and negative
      configurations, and the workflow `.github/workflows/tla-two-phase-lifecycle.yml` ship with
      this change; this task writes none of them. The model has one item, several processes of
      the role, a run whose process can be killed between any two of its steps, the budget gate
      refusing a read, a failed write of a run record, a claim lost after the worker ended,
      the code host's branches, pull request and review
      requests, the execution-log entries on the state branch, the approval and change request on the pull request, and whether phase
      two has published, as the state the processes share. Each rule of this change that the
      model checks is one of its constants, and under that constant's negative configuration TLC
      must find an invariant or property violated, and each invariant's comment names the requirement it checks. The
      task is to build 13.2, 13.16, 13.25, 13.59, 13.60 and 13.63 so that each constant's rule holds
      in the code: `PushAfterRead`, no push before the run's last read is recorded;
      `EntryFirst`, 13.25's record before the push; `EntryMustLand`, no push after a failed
      write of that record; `LostClaimEntry`, 13.2's record before a lost claim's commit;
      `LateRequest`, a late finish and late request after a kill between the push
      and the review request; `FreshBranch`, a fresh branch where a pushed
      branch has no pull request open; `NothingOnGiveUp`, a run that ends without publishing
      pushes nothing; and `InProcess`, no process taking up a run another started: the held
      store lives only in the starting process, so only that process can publish what it holds. Where the build has to depart from a rule,
      change the model and its configurations first and run TLC. The workflow runs every
      configuration; when a configuration that must pass is added under `model/`, it is
      added to the workflow's list, while each one under `model/negative/lifecycle/` runs by glob. The
      model's opening comment says what it leaves out
- [ ] 16.2 `openspec archive` moves this change's directory, `model/` with it, under
      `openspec/changes/archive/`, where the workflow still finds it. In the same commit as
      the archive, move `model/` on to `openspec/specs/two-phase-workflow/model/`, where
      spec-check keeps a capability's models, and change the workflow to match: its two
      `paths` lists, the `cd` line of both jobs and its opening comment name that directory
      and no other
