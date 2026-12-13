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
- [ ] 6.2 Filter the result of `carried(changed)`, which `src/execute.ts` calls and
      `src/worktree.ts` defines, to
      paths under `openspec/changes/**`. Each dropped path becomes a `Refusal`. Split a rename,
      and name both sides. The filter runs after the carry rule has listed what the worker
      changed, as a second filter on the same list. Before the filter, #175's link and hard-link
      checks and its nested-repository check run on every changed path, the ones the filter will
      drop included, and stop a run whether or not it still holds its claim. The refusal of an
      unreadable path is #120's: #175's scenario *A file the worker made unreadable is not
      dropped* (worker-user, #175's change) takes it from #120, and #120's design keeps it in the
      loop's `publishing` step, which runs after this filter, not in the function that lists
      changed paths, because a run killed for a limit reads that list with its errors ignored and
      would lose the path. Leave the refusal there, and have this filter pass every entry marked
      unreadable through, wherever its path, so that the `publishing` step stops a run that holds
      its claim (*Phase one keeps worker-user's stops on a path it drops*, `two-phase-workflow`).
      The one exception is the commit a run makes after losing its claim (13.2), which runs no
      `publishing` step: there the filter drops every entry marked unreadable, and 13.2 names
      each. Test each scenario of *Phase one keeps worker-user's stops on a path it drops* and of
      *A phase-one run that lost its claim stops as any run does, save on an unreadable file*.
      This filter also runs on a catch-up merge, so test *Catching up a spec carries the base's
      own changes*, whose scenario has it let through every path the merge of the base changed. Each `Refusal` is named where *Phase one names each change it does not carry*
      (`task-execution`) says: the body on a first run, the reply on a revision, the item's
      message on a revision that lost its claim; tests for its three scenarios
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
      (`PATCH /repos/{repo}/pulls/{n}`), beside `openPullRequest` (`src/github.ts`)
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
- [ ] 7.5 A `CodeHost` operation that marks a draft pull request ready for review
      (`src/github.ts`). REST's `PATCH /pulls` cannot; GraphQL's
      `markPullRequestReadyForReview` can, and an App's installation token may run it
      (`design.md`, *Measured*)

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
      the run's outbox (#175's *A declaration is read only from the run's own outbox*), with a `## <title>` heading and a body for each unticked task it
      wants carried on, to tick each such task with `(issue: <title>)` appended, and to delete
      each unticked task it judges no longer needed. The file is outside the tree, so it is never committed. No issue is filed where the worker did not
      archive, where `openspec validate` failed (9.3), or where the role's `allow` does not
      list `issue` and the file holds an entry (*Follow-up issues are filed only where the
      role allows opening an issue*). In each of those cases the change is published open,
      each task ticked with `(issue: <title>)` loses its tick and that pointer, and in the
      last case the body lists each entry's title. The word `issue` in `allow` is the action
      #140 adds; build this task after #140's code is on `main`. In every other case, before
      the archive is committed, the loop files through the tracker adapter one issue for each heading
      whose title a ticked task carries, where `tasks.md` held that task unticked both at the commit before
      phase two's first commit on the branch and when the archive step began, and replaces that task's `(issue: <title>)`
      in the archived `tasks.md` with the issue's link. Where a task's pointer names a
      heading that fails that test, the archive is discarded as in 9.3 and the body names the
      task. A heading no task carries is left unfiled and named in the body. This serves *A follow-up issue is filed for a task,
      after the archive is checked* and *A follow-up issue is filed only for a task the approved
      specification held*. For *A follow-up issue notifies nobody and is filed
      once*, the loop writes each `@` in a title or body so that it notifies nobody, and ends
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
      handoff, because the pull request already shows the work and a later cycle makes the
      read. The exception is a run every seat of which is under a stuck condition: it posts
      the handoff that condition requires. Write the release with no handoff as the exception to §6.4's rule that exhaustion produces a posted
      state-of-work. Retitle §5.0.2 and qualify its opening paragraph, which say correctness
      never depends on state, and add to it that a two-phase run does not push while its transcript or record
      cannot be written to the state branch, and that a deferral that cannot be written is
      kept in the process's memory
- [ ] 12.6 `igor.config.example.yaml`, the comment on the condition settings, and the comment
      on `thresholdFor` in `src/conditions.ts`, where either names the App credential's key as
      the only one that ignores `threshold` (edit whichever text is on `main`, #224's rewrite where #224 is): add the drafts key
      `role:<role>:drafts`, which opens on its first refusal and whose cooldown after a probe
      that settles nothing keeps the length of the one before it rather than doubling

## 13. Hand-over, lost claims and review requests

- [ ] 13.1 A resumed revision or phase two claims as a catch-up does when a person's holder entry
      names the Igor, and its release leaves that entry in place. *A hand-over during an open
      two-phase artifact is told what a close does*: in place of the wait comment, post one
      comment on a hand-over made while the Igor's own two-phase artifact is open, naming the
      artifact and saying only what #141 adds to the wait comment, that a close without merging
      is asked about rather than started again: through #141's code where #141 is on `main`, else built here with #141's
      wording. Tests for its scenario
- [ ] 13.2 A claim lost before a revision or phase two publishes commits what exists onto the
      branch, requests no review, leaves a message on the item naming what exists, and leaves the
      title, body and draft state alone. The commit leaves out every entry `changes()` marks
      unreadable, at either phase and under any path, and the message names each, as #120's loss
      rules require after a lost claim. Leaving the entry out is an exception to #175's *A file
      the worker made unreadable is not dropped*. *A phase-one run that lost its claim stops as
      any run does, save on an unreadable file* states it for any run that lost its claim, though
      its name speaks of phase one. It holds since this commit runs no `publishing` step, #120's step that
      would otherwise refuse such an entry; test both the leaving out and the naming. *The message a lost claim leaves on a two-phase item
      defers it*: the loop makes for that message the deferral record it makes for a handoff
      on an item (10.6). Where phase two runs on a fresh `-build` branch with no pull request
      open, there is no branch to commit onto, so the whole of this task gives way to the one-phase
      handling of a lost claim: the work is
      offered as `task-execution`'s *Work finished before a claim is lost is offered, not
      discarded* has it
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
      pushes the worker's work first, opening the pull request on a first run, and requests no
      review. Where a read is due (13.3), it then starts a run whose only instructions are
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
      this artifact's branch (13.11's entry or a probe's run row), no read has been recorded on
      that branch since, and its item is not deferred. For such an artifact the cycle does not run the worker's work
      again: it runs the read, and the fix round where the read reports findings, on
      whichever of the role's seats the gate admits, records the read (13.10) and requests
      review

- [ ] 13.16 *The worker's work is pushed before its read* and *Review is requested only from
      those whose review counts*: for a two-phase role only, the call to
      `codeHost.produce` in `src/execute.ts`, which opens a run's pull request, passes
      `draft: true` on every run whose push opens a pull request (13.39 has the one exception, a repository without drafts), the `-build` one of 10.2
      included, whether `allow` lists `pr` or `draft-pr`, and passes
      no reviewers. Once the read is recorded (13.10), or at once where no read is due, the
      loop marks the pull request ready where `allow` lists `pr`, and requests review from each
      person in the role's `reviewers` whom the authority check of tasks 4.0 to 4.3 accepts. Phase two's request (9.5) goes to the same people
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
      one predicate, used by 5.1, 5.2 and 13.15, that is true only for an open pull request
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
      the worker, before it tests the three conditions
      under which 9.3 keeps an archive. Where the check stops the run,
      the loop resets the tree to the pushed head, commits no archive, requests no review,
      and posts a handoff on the item naming the file. Build this after #175's code is on
      `main`. Tests for both scenarios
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
- [ ] 13.26 *A spec-check script that cannot run is an occurrence without a handoff*
      (`stuck-conditions`): where conditions are rebuilt from the execution log, count each
      record 13.11 writes under its cure key as one occurrence of that key, as a handoff's
      cause is counted; where a run is the spec-check condition's probe, 13.11's and 13.32's
      entry is the probe's run row itself, carrying the cure key and the branch, so the code
      that judges #228's probe runs reads that row as having met the fault again (*In a probe
      run, the spec-check entry is the run's row*, with a test for its scenario). *A two-phase
      probe run writes its run row at the step that observes its key*, *The spec-check key's
      step is the script's call, or a read's first model call* and *A spec-check probe row that precedes every worker observes that key alone* (`two-phase-workflow`): a resume for a
      read that is the spec-check probe runs 13.3's test again once its claim settles, before
      13.13's fetches and the read. Where the script names a read due, the probe-ending run row
      is written once the read's run has spawned and its first model call has returned,
      carrying any cure key that call met. Where the script cannot run (13.40 included) or names
      no read, the row is written then, marked as a run that started no worker (`workerless`
      in `src/conditions.ts`) and as having observed the spec-check key, so that it clears or
      meets that key alone and settles nothing for the other keys its Igor bid for. Any probe run other than a resume for a read, whether a first run, a revision or phase two, writes the row at its
      first call of the script after the claim is verified, a call that comes after its
      worker; where the run also probes the drafts key, it writes the row at 13.39's step
      instead. The probe-ending row names the identifier of each probe row it ends, so that #228's
      *A row that names probe rows as ending them is their run row* reads it as their run row, and the run's
      later rows end no probe row. Give the probe-ending row, unless it also ends the run (below), a kind of its own, which run counting skips, so that run-counting code (`runsOf` in `src/budget.ts`, which `loadSpend`, the budget gate and `igor budget` all use) never counts the probe-ending row and the run's own end row as two runs; give it also an identifier, as #228 gives every run row one; #173's walk over the execution log (the *Counting* section of its design), which counts no runs, skips every kind but its own `pre-worker` and `outage` rows, so #173's code needs no change for the new kind. 13.38 has `runsOf` skip a late step row that lands beside its void rows, since such a step row may be kindless (a refused draft's). A probe-ending row written before the run ends carries in `cures` the cure keys of the denials the run has met by then, in its worker's
      run or a read's (a denial is a refusal #216 records), and holds no denied command (#216's denial entry) and no changed path (#216 strips both from an early row, since a run flagged after that row must not have published them), as #216's *A two-phase run's
      flagged limits bind its ending row and every row after the flag* requires; `keysOf` in
      `src/conditions.ts` reads them from `cures`. The `cures` of the run's result in memory, which `shouldDefer` in `src/deferred.ts` reads,
      is not filled from the probe-ending row: `shouldDefer` defers an item only for a run with no `cures`, so filling it would leave undeferred an item whose later publish threw an error and was handed off. Where the probe-ending row is
      also the row that ends the run (a refused draft's row, which is the handoff's entry, or
      the end row of *A two-phase probe run with no row at its step names its probe rows as it
      ends*), it is the run's ordinary run row: it carries no kind of its own, and #216's rules
      for the row that ends a run apply to it, so it keeps the run's denials as any run row does. The exception is a run #216 gives a flagged run's ledger row, which keeps each denied command only by its name. #216 gives one to a run it flags (one that met a category or lacks its completed report) and to a run given an answer more private than the lore repository (an answer `file-answer` gave from a repository more private than the lore repository, whose words must not reach a less private record). #228's code (its task 1.3a, under its *A row that names probe rows as ending them is their run row*) already reads any row that names probe rows as ending them as those rows' run row; rely on it.
      Extend `conditionOf`'s outcome walk and `observes` in `src/conditions.ts`, and #228's probe code, wherever they read only kindless rows as run rows, to read the probe-ending row's own kind as a run row, ending the probe rows it names and counting as a run in the cooldowns of the conditions whose probe rows it ends (unlike budget run counting, which skips it). Correct each comment in `src/conditions.ts`, and the `SpendRecord` and `runsOf` comments in `src/budget.ts` (they must come to say: a kindless row can count as no run, a kinded row can be a run's probe-ending step row, and the budget gate and `igor budget` call `runsOf` directly), that this task or 13.38 makes false, in the file as it stands when this task is built: whichever version of the comments is on `main` then (#224's rewrite once #224 has merged, or #228's where it has replaced them). The comments to correct include: any saying the next item may probe once a probe ends (a drafts probe that settles nothing, or one voided with its item taken, is followed by a further cooldown, 13.39 and 13.44); one saying a probe ends only with a kindless run row (correct it to name this kind as well), the one on `observes` saying every run that did not meet a condition clears it (the spec-check and drafts keys clear only through their probes), the one saying a void row marks a probe that ended with no run (a void row also comes from a run that goes on after its step row failed), the one on the `probing` state saying the scope takes no other item while a probe item's outcome is not in (a finish, and under the drafts condition a resume or a build, may start), and the one on `probeRunning` saying any other item's run in a probe's scope began before the probe row (a resume, and while the drafts condition is open a build after a merged specification, may start in that scope while the probe runs). The run's own end row names no probe row that the step row or a void row ended (*A two-phase probe run writes its run row at the step that observes its key*, *A two-phase probe run whose step row fails voids its probe rows*), and where #228's *A run already under way counts in the cooldown it lands in* is on `main`, the code that implements that requirement does not count the run's own end row, or any later row of a probe run, as a run begun before the condition stopped the scope, and lets no run under way clear the spec-check or drafts key, which clear only through their probes (*An open spec-check condition clears only through its probe*; 13.39).
      Test every scenario of *A two-phase probe run writes its run row at the step that observes
      its key*, *The spec-check key's step is the script's call, or a read's first model call*,
      *A spec-check probe row that precedes every worker observes that key alone*, *A two-phase probe run with no row at its step names its probe rows as it ends*, *An end row in place of a probe's step row counts an unreached key as unobserved*, *A two-phase probe run whose step row fails voids its probe rows*, *A voided probe run's later rows end none of its probe rows*, *A late step row, or end row in its place, settles nothing*, *A probe run's later rows carry the probe rows they follow* and *A probe run's rows after its void count as continuing its run*, and #228's scenario *A row of another kind ends the probe rows it names* with the step row given the kind 13.26 gives the probe-ending row. *A probe run's later rows carry the probe rows they follow*: each row a probe run writes after its probe rows ended, or after it gave up on voiding them, rows of a run that voided its probe rows included, carries their identifiers in a field of its own (`followsProbe`), a field that ends no probe row, which `conditionOf` and #228's code for *A run already under way counts in the cooldown it lands in* read to count no such row as a run begun before the stop. `conditionOf` counts the later rows of a run that voided its probe rows as #228's continuation rule counts them: settling nothing while the voided probe rows' condition stops the scope, and as any run's rows once that condition has cleared.
      Build the finishing half of *A probe row holds back no run its condition lets start*: `planCycle` lets a finishing resume start while a probe row holds the role's or its instance's scope, save while the App credential's condition is open, with a test for its scenario *A finish runs while a probe row holds the role*. Then build *While a condition stops the role, a resume is tried only as its probe*, the finishing resume excepted as just built: while a condition other than the drafts condition of 13.39 stops the role or its instance, `planCycle` offers a
      resume of 5.1 or 13.15 only as the probe's item, after the resume has passed its gates (5.4's for a resume of 5.1, 13.27's for one of 13.15) and the budget gate, and
      never holds back or offers as a probe the finishing resume of 13.38. *A finish leaves
      out what an open condition says is broken*: while a condition is open on the role's
      instance under the key for a worker that cannot be spawned or for spec-check's script, 13.38's finishing resume skips 9.3's archive step and requests review with
      the change unarchived; as the one exception to "never holds back", `planCycle` offers
      no finishing resume while the App credential's condition is open; and a finish
      writes no row that `conditionOf` (`src/conditions.ts`) reads as a clean run ending a
      count, while a step of it that fails is recorded as any failed step is. *A cycle on which the script runs ends the spec-check key's
      count*: on a cycle where an instance calls the script and it runs, and no condition is
      open under the key, the loop writes an execution-log entry of the kind `stuck-conditions` already reads as ending a count, naming that key alone; it writes none where the key has no count running. *An open spec-check condition clears only through its probe*: the code that implements #228's *A run already under way counts in the cooldown it lands in* counts no run under way as clearing the spec-check key. Test every scenario of these five `stuck-conditions` requirements: *A spec-check script that cannot run is an occurrence without a handoff*, *While a condition stops the role, a resume is tried only as its probe*, *A finish leaves out what an open condition says is broken*, *A cycle on which the script runs ends the spec-check key's count* and *An open spec-check condition clears only through its probe*; and the scenarios of *A run that ends before its consistency read is recorded posts no handoff* (`graceful-handoff`)
- [ ] 13.27 *A stop or a lost claim after the worker's push ends the run where it stands*:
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
      specification*: where #140's code starts a run from a mention on the Igor's own
      two-phase pull request at phase one (no commit on its branch carries 13.32's trailer), `runItem` publishes it through the phase-one path filter of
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
      listing hands the mention on. Build this after #140's code is on `main`. Tests for the
      scenarios of both requirements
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
      entry then, without waiting for the read's first model call, and starts no read; where the run is the spec-check probe, that entry is the probe's run row (13.26), and so, for a probe of the spec-check key alone, its step row. A run that also probes the drafts key carries the cure key instead on 13.39's row, or on the run's end row where the run ends before its pull request opens, not on a row at the script's call. Where such a run's 13.39 row, or a spec-check-only probe's step row, fails and the run voids its probe rows instead (*A two-phase probe run whose step row fails voids its probe rows*), the loop writes 13.11's entry again, as a row that ends no probe row, as it appends the void rows, so the script's failure to run is recorded, though that entry settles nothing while the condition is open (*A probe run's rows after its void count as continuing its run*). *A path a run changed is shown as code*: 13.7's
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
      13.11's cure key is `instance:<role>@<host>:spec-check`, written to the execution
      log, with a test; it has the shape of #175's instance keys. For *The
      body names each cited issue the read was not given*:
      `prBody` names each issue the change cites that 13.13 could not save for the read,
      in another repository or after a failed fetch, with a test
- [ ] 13.35 *A two-phase role allows a pull request or a draft* (`role-config`): the role
      loader refuses a two-phase role whose effective `allow` holds neither `pr` nor
      `draft-pr`, in a message that names `allow`, `pr` and `draft-pr`. *`pr` in a two-phase role's `allow` covers the draft a run opens*
      (`task-execution`): the code that checks an artifact type against `allow` before a
      pull request is opened accepts a draft for a two-phase role that lists `pr`. *A read that no run caused is followed by a new review
      request*: where 13.15 resumes an artifact for a read, no open row names a commit on its branch, an earlier read's commit is on the branch,
      and every commit after it is a merge of the base, the cycle collects in memory, before
      it makes the read's commit, each approval or unanswered change request then current. After the commit it requests
      review from those people and the role's reviewers through tasks 4.0 to 4.3, writes
      13.25's execution-log entry naming them, and has `prBody` add one sentence saying
      what made the read due and, where such a review ended, that the read's commit ended it. Tests for each scenario of the three requirements
- [ ] 13.36 *A mention on an artifact past phase one is handled as a revision of it*:
      where #140's code starts a run from a mention on an own artifact whose commits carry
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
      does not make it wait*, *A record write that failed after its last try defers nothing*, *A refused state-branch write stops the role's new runs*, *A refused text of a worker's second work leaves the first work to be published*, *A read that
      a seat admits is admitted with its fix round*, *A read that a mention's bounds admit is admitted
      with its fix round*, *An item whose run could not write its record is
      deferred*, *A deferral that cannot be written is kept in memory*, *With a step that can refuse text, the stored-text rules alone
      decide description and reply*, *A state-branch write that lost a race is made again*,
      *A mention whose read waits for a seat is told when one returns*, *A run whose text
      its step refuses has failed before it published*, *A mention whose read waits for a share is told that it
      waits*, *A read's report is written to the state branch*, *A
      cycle that resumes or finishes a run takes each read's findings from its report*, *A stored text that is missing or fails its check is
      replaced by a line*, *A run that cannot write its transcript or its record does
      not push*,  *The steps that
      follow a mention's run are answering too*, *Text that must pass a step is passed before the push
      and stored*, *A read resumed with no run to go on from ends with a review
      request*, *A run records what it still owes when it pushes its work*,
      *The review-request entry closes a run's record*, *A run's last body says which push
      it covers*, *A resumed run takes the worker's text from the run's transcript*,
      *Without the transcript, a resumed run says that it was cut short*, *A review that a run's own commit ended is requested again* and *A run that ended between its read and its review request is finished later*.
      **The record.** After its last check of the claim (13.2), `runItem` writes the worker's
      transcript to the state branch, then appends an execution-log row, then pushes. A run
      that finds its claim lost after the row is written appends the entry that closes it.
      A run's content can be kept off the state branch in two ways. #220 has the run write no
      transcript file at all; the row then names no transcript commit and holds no paths.
      #216 has it write a file that holds only a line saying the transcript was withheld;
      the row then names that commit and holds no paths, since the run's content is then kept off the state branch. The row has a row kind of its own, so that
      code counting runs in the log skips it. It holds the commit about to be pushed, the
      state-branch commit that holds the transcript, the kind of run (first run, revision,
      phase two, mention), the identifiers of the reviews a revision answers or of the
      mention's comment, and the paths the run left out of its commit. It holds no login
      and none of the worker's prose. Because the row precedes the push, a kill between
      the two leaves a row whose commit is not on the branch, which finishes nothing. The
      row goes through the same writing code as every row. Where #217 is on `main`, every
      comparison this change makes of a value read back from the state branch or from a text
      the Igor posted (this row and 13.25's entries and refusal rows found by commit, refused
      logins against the timeline's, the body's commit marker, an earlier reply) compares it
      with the value it holds in memory, after redacting that value, as #217's *A value read back is compared in its
      redacted form* has it. Where the claim is lost before the row is written, 13.2's commit
      is made with no row, and the catch-up's merge of the base (`catchUpItem`) writes none either. 13.25's
      review-request entry closes every earlier record on the same artifact, and every run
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
      (d) marking ready (7.5);
      (e) the review request.
      **The body and the reply.** The last body every run writes has as its first line an
      HTML comment holding the record's commit, and the body a first run opens with has
      none. A mention's run that commits rewrites the body as 8.7 has a revision do, so it
      writes a last body too. Every body the resume writes, the reduced one included,
      carries the comment. Where
      the body carries the record's commit, the resume leaves it as it is. Otherwise it
      writes the body an unbroken run of that kind writes (at phase two the title and body
      of 9.5), never with 14.7's line. This resume and the resume of 13.15 both take the
      worker's summary, and the worker's account of what changed for the reply, from the
      transcript at the state-branch commit the row names, so a later run's transcript at
      the same path cannot be taken for it. Both take the paths the run left out of its
      commit from the row. The text is used in the form the transcript holds: where the
      code that writes the state branch redacts (#217) or withholds (#220, #216) part of
      a transcript, the body and reply carry the same. Where the row names no transcript commit, or that commit cannot be fetched, or it
      holds no transcript or only a line saying one was withheld, either resume puts 14.8's
      line first among the visible lines, ahead of 14.2's first text at phase one, above the
      body of 9.5 built without a summary at phase two and above the body as it stands for
      the other kinds, and posts 14.10's text as the reply, to a change request and to a
      mention alike.
      **A review the run's own commit ended.** At its review request, every run and either
      resume adds each person whose review counts (4.0 to 4.3) and whose review, submitted
      after the record's commit was pushed, was current until a later commit of the loop's:
      a read's, which holds any fix round's edit, or the archive's. A mention's run, which makes no other
      request, requests review from those people alone, after its reply and before the
      closing entry. 13.15's resume goes on as a run only where the newest row is open and
      names a commit on the branch (*A read resumed with no run to go on from ends with a
      review request*); otherwise it ends as 13.35 has a read that no run caused end. The body gets 14.9's line once for
      each such person. Where 14.8's line is present, the order is 14.8's line, then
      14.9's lines, then the rest of the body; otherwise 14.9's lines come directly beneath
      the first text of 14.2 at phase one, and first among the body's visible lines past phase one.
      **Further rules.** The retry rule below covers every write to the state branch that this task, 13.11, 13.25, 13.26, 13.29, 13.35 and 13.39 make for `two-phase-workflow`, the probe-ending run rows of 13.26 and 13.39 included. Each such write
      that is refused because the branch or the file changed since it was read (a moved
      ref or a `sha` mismatch; both are tried again), or that the code host leaves
      unanswered (no status, a 5xx, a 408, a 429 or a rate-limit 403), is tried again: four tries in all, the first included. Each further try first reads the branch's head, counts the write as landed where the head already holds it (an unanswered write can have landed), and otherwise writes on that head; a try after a rate-limit answer waits the time that answer names; where that is over a minute no further try is made, and the write has failed as after its last try. The test for a landed write looks for the row or entry the write would add, and for the file it would write, each compared in the form the write would store, redacted or withheld as it would be. Where pull request #207's `noteHandoff` and `writeStateOver` are on `main` when this is built, they take this rule for `deferred.json`: four tries, the unanswered answers retried, and also a 409, and a 422 only for a write naming no `sha`, and the head read before each further try. A write refused for any other reason has failed at once. Where the write of the transcript or of
      the row still fails, or fails for another reason, `runItem` pushes nothing. A probe-ending row whose write fails after its last try, or is refused outright, is not
      treated as a failed record write: the run goes on (an outright refusal still sets the
      stop). Once a read of the branch shows the probe-ending row did not land, the run appends #228's void row for each of its probe rows before it goes on to its next step, and its later rows end none of them; a late step row that lands, before or after those void rows in storage order, counts as no run and no occurrence (a late end row is covered below). Make #228's code skip such a step row, where it would otherwise read it as its probe rows' run row. Run counting skips a late step row too (*A late step row is no run though it carries no kind*, with a test for its scenario): it sees only the run's end row that landed (for a refused draft, the handoff's entry written on its own). #216's rules decide what that late step row holds, including its rule that a flagged run's rows keep only names and fixed words. A late end row written in place of a step row is the run's only end row: run counting counts it and #216's ending-row rule applies to it, though it settles nothing for its probe rows. Build `runsOf` in `src/budget.ts`, not `loadSpend` alone, since the budget gate and `igor budget` call `runsOf` directly, to skip a kindless row that names, as rows it ends, probe rows that a void row of the same run also names, but only where another row of that run ends the run and carries `followsProbe` for those probe rows (for a refused draft, the handoff's entry written on its own), so a refused draft's late-landing step row, which has no kind, counts as no run, while a late end row written in place of a step row, the run's only end row, still counts. #216's early-row rule (an early probe-ending row holds no denied command and no changed path) does not apply to a refused draft's step row that lands late, and need not: #216 strips an early row only because the run may be flagged after it, and a refused draft ends the run, so no flag can follow (*A two-phase probe run whose step row fails voids its probe rows*, *A late step row, or end row in its place, settles nothing*). Where a void row fails too, that probe row ends by #228's lapse, 20 minutes after its newest stamp, unless its step row lands first, which, with no void row landed, ends it: #228's 14-minute gap counts the step row's stamp, taken at its step, not when the row lands, so a step row landing late but before the lapse still ends it. Where the transcript's or the record's write failed only after its last try,
      `runItem` posts the handoff of a run that fails before it publishes with `next: 'retry'`, the value `src/handoff.ts` takes for a run that will be tried again, so that the handoff closes with that file's existing sentence for a retry and no new sentence is written; for a mention's run that handoff links no mention; nothing is deferred and the item stays a
      candidate. Where the post of the handoff failed, after either kind of failed write (after its last try, or at once, the case described next), the cycle does not move the source's watermark past the item; such a run's `ItemRun` carries a field of its own, `holdsMark: true`, which `passesMark` (`src/loop.ts`) reads to hold the mark, for a resumed item as for any
      other (*A resumed item whose handoff could not be posted holds its watermark back too*,
      with a test for its scenario). It is not passed as `outcome: 'refused'` with `unanswered: true`, which mean a claim the tracker refused or left unanswered. Where the write failed at once, `runItem`
      posts the handoff of a run that fails before it publishes, defers the item only where
      that handoff's post landed, and sets an in-memory stop on the role (where #206's `HandoffOutcome` reports the post `unconfirmed`, `runItem` defers nothing and holds the source's watermark, as for a failed post): `planCycle`
      starts no worker's run for the role, a mention's run, a revision and a catch-up's conflict worker included, while 13.15's resume and the finishing resume go on, save the case the stop's test write covers below (a finishing resume whose only step left is the record's closing entry). A cycle that fails before `planCycle` reaches the stop check, as #207's `loadDeferrals` fails one that cannot read `deferred.json`, makes no test write, so the stop lasts until reads work again. The stop is checked where `planCycle` checks a stuck condition that stops the role, after triage's earlier stages and before its model stage: a candidate that reaches the model stage gets no model call and is left untriaged with the stop as the reason, so it holds its watermark, and an item that triage chose and that had not started when the stop was set holds its watermark the same way. Where pull request #221's `passesMark` is on `main` when this is built, the stop is passed to it as a condition is, so that it holds the mark for such an item. Build the hand-over in the next sentence after #140's code is on `main`; nothing else in this paragraph waits for it. While the stop stands, `planCycle` passes it to the code that builds #140's *A mention waiting while its role is paused is told so* as a rule that stops the role's new runs, with 14.13's words as the cause it gives. Holding each mention back, the one reply to each, and not counting that reply as an answer are that code's, not this task's. The summary the process logs for each cycle while the stop stands (what pull requests #82 and #208 call the cycle's report) carries 14.14's lines; and, while the stop stands, each cycle of that process makes one test write to the state branch, and lifts the stop only when that write lands; another state-branch write that lands does not lift it. While the stop stands, a finishing resume whose only remaining step is an entry on the run's record is not started: the process makes that entry as its test write. The test write is such an entry where there is one, else the deferral where the process holds one in memory, and otherwise an
      execution-log row of a kind of its own, which is not a run and which no reader counts toward spend, a recurrence or a condition. That row is itself the test write whose landing lifts the stop, and says that the role was stopped and from when. A failed write of an entry that closes or adds to a row, made after the push, ends the cycle, releases the claim and defers nothing; where it was refused outright it sets the stop, as a refused row does. A refused write of a read's report also sets it, and so does a refused write of a stored text, of `deferred.json`, or of any entry 13.11, 13.25, 13.26, 13.29, 13.35 or 13.39 writes under `two-phase-workflow`. After a failed closing entry, the finishing resume makes that
      record entry again. Where `deferred.json` cannot be written either, the process keeps the
      deferral in memory and writes it in the first later cycle in which a state-branch
      write lands. Where the handoff's post failed, nothing is deferred. A failed write of the transcript or of the row comes after the worker ran. Pull request #173's breaker
      counts only failures that happen before the worker starts, and does not count it. After the read's run
      (13.10) ends, the loop writes the read's report to the state branch before the read's
      commit, through the code that writes a transcript, so that the report is redacted or
      withheld as a transcript is. The report holds the findings, the name of each cited
      issue the read was not given, and both counts of 13.13. The loop names that state-branch commit in a `Read-report:` trailer on the read's
      commit, which carries no such trailer where the write failed or a rule kept the report off the state branch. A resume of either kind builds what the body says of each read commit since the row's
      commit, other than a read it made itself, from the read commit's report, in a body that opens with 14.8's line as in any other, or puts 14.11's line where a report cannot be read.
      Every model call the loop makes for a mention's run from its read onward, where #140 counts that run as answering (not a pickup, which #140 defines as a run that claims an open issue with no work in flight and works that issue), the read, the fix round, the archive step among them, is passed to `budgetGate` as answering for that mention's requester, so their spend counts against #140's `conversation_share` and `requester_share`, which may refuse them where the rest of this paragraph allows, and 13.37 sorts a refusal by
      either bound as one that ends without a person. `budgetGate` ties a read to its fix round and the read after that: it chooses a seat for each of those two as for any call, and where it chooses none, and the read's seat is refused only for a reserve (the seat's, or the role's where a change in force gives a role one) or for the role's `budget_share`, it admits the call on that seat. Where #143 is on `main`, a seat counts as refused for a reserve while #143 holds it back because the line #143 draws for the seat's reserve, which rises through the window, has passed the seat's last reading, until #143 reads the seat again. A seat #143 passes over because it has no reading of some window taken since that window last reset still refuses, since nothing then shows it is under 100% of that window. Neither `conversation_share` nor `requester_share` refuses the fix round or the read after it, nor a step's call before the push of a commit that the read, its fix round or the read after it makes. A seat at 100% of a window still refuses them, and so does an open stuck condition on the seat or any rule other than a reserve or `budget_share` that keeps the gate off a seat. `budgetGate` is still called for them, so that each call is given its seat and its spend is recorded against that seat and both bounds. Where either bound refuses the read, the loop posts #140's
      reply that tells a mention its answer waits for the share, under #140's
      conditions for that reply, counting as already given only a reply posted since the
      run's push, and a later cycle runs the read. The refusal can fall on 13.15's resume, which holds
      no claim and posts the reply all the same. Where the gate refuses the read for want of a seat, as #140's *A mention waiting for a seat
      is told when one returns* defines it, the loop posts that requirement's reply with the
      hour it gives, under #140's conditions for that reply, counting as already given only a reply posted since the run's push. A run that meets the refusal releases its claim before it posts that reply, as 13.37 has it; a cycle that would resume takes no claim. *A mention whose read a seat and a share both refuse gets one reply*: the loop posts that
      reply alone where a seat and a mention share both refuse, and the share's reply where #140 gives no seat reply because no hour can be stated (a spent `budget_share` is one such case); tests for its two scenarios. Where either bound refuses
      the archive step, the run goes on unarchived as 13.37 has it, with no such reply. `runItem` passes the worker's
      description and reply through one function, the pre-publish function, before it writes
      the row and before 13.2's last check of the claim, since a step in it can take minutes. It publishes nothing: it returns the text to publish. This task adds that
      function with no step in it; a later change that has a role's words
      pass a step before they are published adds the step there, with a check for a stored
      text that makes no model call. Where the function holds a step, `runItem` writes the
      two passed texts to the state branch in the transcript's commit, through the code
      that writes a transcript, so that they are redacted or withheld as it is; a text kept off
      the state branch counts as missing. Every model call a change puts between the worker's end and the push, the signing of a commit included, is passed to `budgetGate` as a call of the worker's start that came before it: `budgetGate` chooses a seat as for any call, and where it chooses none, and the seat the worker's latest start ran on is refused only for a reserve (the seat's, or the role's where a change in force gives a role one) or for the role's `budget_share`, it admits the call on that seat. Where it still refuses, or the seat's limit cuts the call off, the function has neither refused a text nor met a step that cannot be run: `runItem` pushes nothing of that work, writes the transcript and the ordinary run row as for any failed run, and, where an earlier work has passed, pushes that work alone and posts no handoff. Otherwise it ends as that worker's own run ends when so refused: for the item's worker, with the budget or condition handoff `graceful-handoff` requires (for a mention's run, the handoff #140 has for a seat whose budget ran out) and no deferral; for the read's run, a fix round or an archive step, as 13.15 and 13.37 have a refusal of that step end. A step that a stop or a lost claim ends before it passed or refused a text is likewise neither a refused text nor a step that cannot be run: `runItem` goes on as 13.2 has it for a lost claim and as `task-execution`'s stop handling has it for a person's stop. Where the function refuses a text and allows no further
      try, or a step in it cannot be run, `runItem` stores neither text, appends no row for what the run owes and pushes nothing; it writes the transcript and the ordinary run row as for any failed run, posts the handoff of a run
      that fails before it publishes, and defers the item where that post landed. The function takes the worker's texts once for each time the worker's work is committed in a run: on `main` that is once. This task builds `runItem` to take the works in order: it calls the function for a work before the worker is started again, does not start it again where the function refuses that work's text, and, where the function refuses a text of a later work or cannot be run for it, stores the earlier work's texts, writes the row and pushes the earlier work's commit alone. A change that starts the worker again in one run (pull request #189) supplies the second start; this task's tests reach that path with a test step and a second start injected into `runItem`. For a role with a
      step, 14.8's line and 14.10's reply are never written: 14.12's lines stand in.
      13.15's resume keeps the two rules of the last body as the finishing resume does:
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
      the hand-over wait, as `work-claiming`'s delta makes every resume's claim. Tests for each scenario of the thirty-four requirements, for each of `seat-budget`'s four scenarios (*A fix round spends into the reserve*, *A fix round spends past the role's share*, *A fix round does not run on a seat with no reading of a window* and *An item's first call still stops at the reserve*), for *A run stopped during its archive step
      is not finished while the stop stands*, *A run still going is not resumed beside
      itself* and *A read that waits for budget holds no watermark back*, and for
      `work-triage`'s *A specification of one's own whose run ended unfinished is a
      candidate*
- [ ] 13.39 *Where the code host offers no draft, the pull request opens ready and
      unreviewed* and *A role that may open only drafts hands off where the host offers
      none*: where creating the draft fails with the error 1.4 records for a repository
      without draft pull requests, `openPullRequest` opens it ready where `allow` lists `pr`,
      with 14.7's line first in the body, and the cycle that requests review rebuilds the
      body without it. Where `allow` lists only `draft-pr`, the loop opens nothing and posts
      a handoff on the item that names the branch, recorded under the cure key
      `role:<role>:drafts`; the execution-log entry also holds the repository's name, which
      is no discriminator and makes no scope of its own. Where the writing code redacts the name (#217), the code that matches a
      candidate's repository against it redacts the candidate's the same way first. *The first refused draft
      opens the drafts condition*, *A draft-only role on a repository without drafts is a
      condition on the role*, *The drafts condition's probe is a new issue, from a refusing
      repository first* and *A drafts probe that settles nothing is followed by a
      cooldown* (`stuck-conditions`): in `src/conditions.ts`, `scopeOf`
      gives that key the role's scope as it does any `role:` key, so it stops the role in
      every repository, and `thresholdFor` returns 1 for it, as it does for the App
      credential's key, whatever the configured threshold. While the condition is open,
      `planCycle` still offers every resume and every build after a merged specification,
      and takes as its probe only the first run on an issue: the next candidate from a
      repository the entries name, or, where no such repository has a candidate, the next candidate of any
      repository. Only that run's opened pull request, with its step row landed, clears it. The probe's run row is
      written as the pull request opens or, where `allow` lacks `pr`, as its draft is refused, right after the push, also
      where the run probes the spec-check key, and the run's later rows end no probe row
      (`two-phase-workflow`'s *A two-phase probe run writes its run row at the step that
      observes its key*, with a test for its two scenarios); a refused draft's row carries
      `role:<role>:drafts` and the repository, and is the handoff's entry, so no separate entry
      is written (*A refused draft's probe row carries the drafts key*, with a test for its
      scenario); where the probe's run opens no pull request and has no draft refused, because, say, the run has nothing to publish, its push fails or 13.38's write of the run's record failed after its last try (the record is written separately from the end row, so the end row can still land), the run's end row names the probe row; where that end row fails after its last try, the run voids the probe row as a run that writes no run row does (*A two-phase probe run with no row at its step names its probe rows as it ends*, with a test for its scenario); where the step's row failed, the run voids the probe row (*A two-phase probe run whose step row fails voids its probe rows*), and the condition stays open even where the pull request opened. Where that failed step row was a refused draft's, the loop then writes the handoff's entry on its own, carrying `role:<role>:drafts` and the repository, as a row continuing the probe item's run (the scenario *A refused draft whose step row failed is voided*, and *A probe run's rows after its void count as continuing its run*). Wherever the probe's run opens no pull request and has no draft refused (a refused draft meets the condition, and #228 starts the next cooldown from it), and wherever a void row recording the item taken ends the probe row, `conditionOf` reports a cooldown of the same length as the one that preceded this probe (save in the cases the next sentence and *One row starts the cooldown after a drafts probe's run* below give), from the row that ended the probe, #228's void row recording its item taken included (13.44), so that `planCycle` takes no probe until that cooldown ends. Where a void row that follows a failed end row or step row fails too and the probe row lapses, no cooldown starts, even for a taken item, and the probe is due again, as #228 has it; likewise no cooldown starts from a run row that lands after the probe row ended for good, since a gap of 14 minutes or more between two of the probe row's stamps ends that row for good, even before the 20-minute lapse would (*A row landing after its drafts probe row ended for good starts no cooldown*, with a test for each of its two scenarios). The condition's report
      names each repository those entries name and the two cures the requirement gives: adding `pr` to the role's `allow`, or
      enabling drafts on the repository. Build *One row starts the cooldown after a drafts probe's run*: of the probe's end row or void row that would start a further cooldown and the rows meeting the condition that count in the cooldown the probe followed (that cooldown's occurrence row aside), `conditionOf` starts the next cooldown from the first in storage order and from no other, longer than the one before where a meeting row is among them, with a test for each of its two scenarios. Build the drafts half of *A probe row holds back no run its condition lets start* (13.26 builds its finishing half): while the drafts condition is open, `planCycle` lets a resume of an open artifact or a build after a merged specification start while the drafts condition's probe row holds the role's scope, with a test for each of its two drafts scenarios. Build *A build the drafts condition lets start counts its refused draft*: the code for #228's *A run already under way counts in the cooldown it lands in* counts such a build's refused-draft row as meeting the condition in the cooldown it lands in (the cooldown the probe followed, which takes in meeting rows until a new occurrence row starts the next, as #228's *A run already under way counts in the cooldown it lands in* and *An occurrence row carries an identifier, and a cooldown has one occurrence row* have it; a probe item's own row is instead judged with the cooldown its probe followed wherever it is stored, as #228's *A condition's probe items are judged together* has it), though the build began after the drafts condition stopped the role (#228's rule speaks of runs begun before the stop; this extends it to such a build). Beside the tests of the two requirements built just above, test every scenario of the seven
      requirements this task builds: the two of `two-phase-workflow` named at its start (*Where the code host offers no draft…* and *A role that may open only drafts…*), the four of
      `stuck-conditions` named after them, and *A build the drafts condition lets start counts its refused draft*. Where 1.4 finds that the draft-creation error it records cannot be told from other refusals, build
      and test none of this task, and take those seven requirements out of the change, with 13.42's *The drafts condition holds back only a mention that would start a first run*, before the change is archived, together with
      each of these, which name them (search the change for others before cutting): the last sentence of *While a condition stops the role, a
      resume is tried only as its probe*, the scenario line "it carries no line of *Where
      the code host offers no draft*", the words "where the code host offers one" in
      `two-phase-workflow` and in `task-execution`'s delta, the sentence on a draft-only
      role in `proposal.md`'s `stuck-conditions` line, task 14.7, the references to 13.39 and 14.7 in tasks 13.16, 13.26 and 13.38, 13.32's sentence beginning "A run that also probes the drafts key", including that sentence's clause on the run's end row, 12.6's addition of the drafts key, *A refused draft's probe row carries the drafts key*, *A taken drafts probe's void row starts a further cooldown*, *A row landing after its drafts probe row ended for good starts no cooldown*, *One row starts the cooldown after a drafts probe's run*, the drafts clause and drafts scenarios of *A probe row holds back no run its condition lets start*, the scenario *A given-up end row that lands after its void row settles nothing*, the last THEN clause of `two-phase-workflow`'s scenario *A voided spec-check probe that meets the fault later settles nothing*, which says the further cooldown after a void is the drafts key's alone, the requirement *A late step row is no run though it carries no kind*, 13.38's sentence on `runsOf` skipping a refused draft's late step row, and 13.44 (13.41's edits, already done, to *A drafts probe that settles nothing is followed by a cooldown*, one of the seven, are cut with that requirement; task 13.41 stays ticked). From
      these requirements cut the drafts parts: from *A two-phase probe run writes its run row at
      the step that observes its key*, its drafts clauses and two drafts scenarios, folding what
      is left into *The spec-check key's step is the script's call, or a read's first model
      call*; from *An end row in place of a probe's step row counts an unreached key as unobserved*, its drafts clause; from *A two-phase probe run with no row at its step names its probe rows as it ends* and *A two-phase probe run whose step row fails voids its probe rows*, their drafts scenarios, each replaced by a spec-check scenario. Also cut the drafts
      parts of the Rationale entries for those requirements in
      `openspec/specs/two-phase-workflow/decisions.md`, 13.42's clause building the drafts
      condition's hold on mentions, and the sentences on the drafts
      condition in the model's opening comment: a refused draft then fails as any failed publish does (`design.md`)
- [ ] 13.40 *A script that lacks the `openspec` it needs counts as a script that cannot run*:
      before it calls spec-check's script the loop runs `openspec --version` and compares
      the result with the minimum version that 15.1 holds as a constant. Where there is
      no `openspec` or it is older, the loop does not call the script and takes 13.11's path
      for a script that cannot run, and this task makes the stop of 13.26 name both cures: installing spec-check, and installing an `openspec` new enough. The loop reads nothing in the script's output to decide
      this, since that output can quote a worker's file. *Only a handoff that defers the item answers a mention whose read is due*: while the read of a run that a mention started is due, a handoff on its item, from the mention's run (13.34, 13.36) or from a later cycle,
      is composed with the mention's link only where the loop records a deferral for it:
      13.11's handoff for an error in the change, the message that 13.2 leaves after a lost
      claim, and 13.22's handoff for the follow-up file. Where it linked the mention, the
      loop marks 13.29's record of that mention answered, and posts no reply after the
      read. *A
      mention's run whose read waits ends before its reply*: no reply is posted after a stop ended the run (*A stop during the read leaves no reply owed*). Tests for the scenarios these three add
- [ ] 13.30 Before archiving this change, edit the two requirements of `role-config` that its
      delta restates in full (the key list and the merge rules) so that they also hold whatever a change archived before this one has added to those
      requirements on `main` by then; #143's key `reserve` is one such addition. The key `workers` is another: #242 adds it, or
      #140 adds it for #242, and it is merged wherever `main` holds it in those two
      requirements by then. Issue #204
      lists this hand merge; do whatever else it lists for this change
      before the archive too
- [ ] 13.31 *The consistency read is spec-check's read of
      a change against everything else*: the read's prompt (13.10, 13.13) says to use the
      saved files wherever the skill's brief fetches, and to report nothing for a fetch it
      could not make. The loop puts the text of the skill's `consistency-read.md` into the
      prompt itself, since the skill is installed outside the tree the run may read; the prompt carries no
      lore and none of the role's instructions. *A rewritten body keeps the questions the
      Igor has open*: `prBody` (8.3, 9.5) carries over each unanswered numbered question of
      #140's. *Phase two's worker says whether the change is ready to archive*: 11.2's
      prompt asks the same judgement while the change is open, and 9.3's archive step runs after a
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
- [x] 13.41 *A drafts probe that settles nothing is followed by a cooldown* names #228's
      *Which probe runs settle a condition* beside *A condition clears by not recurring, and a
      probe is what observes that*, and makes the further cooldown start from the probe's run row; *A taken drafts probe's void row starts a further cooldown* starts it from a void row recording its item taken (13.44): #204 places #228 before this change, so *Which probe runs settle a condition*, which #228 adds, and *A condition clears by not recurring, and a probe is what observes that*, in the text #228 gives it, are in force when this change archives
- [ ] 13.42 Build *The stop's test write is a write the process owes* with 13.38's **Further
      rules**, which choose the test write, and `graceful-handoff`'s *A refused step before a
      read's commit ends the run as a refused read does* with 13.38's step admission. Where
      pull request #206's `wentSilent` is on `main`, mark each run that releases its claim
      with no message, as `graceful-handoff`'s and `work-claiming`'s rules for a read still due
      have it do, so that `wentSilent` prints no warning for it; and set `spoke`, the flag `wentSilent` reads to tell that a run said something on its item, for a run whose message ending its claim is a reply or handoff that landed on its own pull request. After #140's code is on `main`, build *`igor run` makes no
      read or finish of a mention's run*, *A mention that a later cycle cannot reply to is
      marked unanswerable* and, in `stuck-conditions`, *The drafts condition holds back only a
      mention that would start a first run*: `planCycle` under `igor run` skips each resume
      whose newest record row names a mention the run owes a reply, whatever kind of run the row
      records; a later cycle whose owed reply fails, where a check other than that failure shows the mention's item can take no reply (deleted, its repository archived, or the App no longer able to post there, as #140's *A run a mention starts ends with a reply* has it), writes #140's unanswerable mark in the execution log, for the next cycle's report to name; a transferred item is not marked but followed, under #140's *A mention whose item was transferred is answered where it went*; and the code that holds #140's paused
      mentions holds for the drafts condition only a mention on an item whose next run is a first run by
      *An item's first run is one with no artifact of the Igor's open or merged*, which 13.5 tests, judged from the item's artifacts before triage,
      and gives a held pickup the paused reply, as #140's code does under every pausing rule. `planCycle` offers no held mention as the drafts condition's probe, nor as the spec-check condition's probe (*The spec-check condition takes no held mention as its probe*, with a test for its scenario), though #140's *A held mention probes the condition that paused its role* would offer one. Tests for each scenario of those requirements

- [ ] 13.43 #228's *An Igor keeps its probe row alive until the row ends*: a probe run of this
      change appends #228's keepalive row from its probe row's append until one of these lands:
      the step's row of *A two-phase probe run writes its run row at the step that observes its
      key*, the end row of a run that ends before its step, or a void row of *A two-phase probe run whose step row fails voids its probe rows* or of *A two-phase probe run with no row at its step names its probe rows as it ends*. The keepalive also stops once the run has given up, after its last try, on the step row or end row that would end the probe rows and then on that row's void row; the probe row then ends by its lapse. A landed
      step's row or end row is the probe rows' run row under #228's *A row that names probe rows
      as ending them is their run row*, and a landed void row ends them, so either way no probe
      row is left to keep alive. Test that a probe run whose steps before its step row last
      longer than #228's lapse bound keeps its probe row alive until that row lands, and
      appends no keepalive after it; and that one whose step row and void row both fail
      appends no keepalive after giving up on the void row

- [ ] 13.44 Build `conditionOf` to read the taken or never-taken record of #228's *A void row
      records whether its item was taken* (729ca5bf). Under *A taken drafts probe's void row
      starts a further cooldown*, a void row recording its item taken
      starts the further drafts cooldown and is its occurrence row, as an exception to #228's
      *Which probe runs settle a condition*; a void row recording it never taken starts nothing,
      so the probe stays due. #228's *A row that starts a cooldown is its occurrence row*
      lets a requirement added later start a cooldown from a void row, which is then that
      cooldown's occurrence row; this change's *A taken drafts probe's void row starts a
      further cooldown* is such a requirement. It departs from #228's *Which probe runs settle a
      condition*, under which a voided item settles nothing. Where the void row is stored before a
      meeting row of the cooldown the probe followed, *One row starts the cooldown after a drafts
      probe's run* has the void row start the next cooldown and the meeting row none, a
      departure from #228's *An occurrence row carries an identifier, and a cooldown has one
      occurrence row*, which lets only a meeting row start one. Test for each scenario of *A taken drafts
      probe's void row starts a further cooldown*
- [x] 13.45 #228 added a general rule that a row a probe run writes after its probe rows
      ended names them in a field of its own, so no reader counts it as a run already under
      way. Once it is on #228's branch, cite it in *A probe run's later rows carry the probe rows they follow*, keeping only what this change adds, and make the code that writes `followsProbe` (13.26) write #228's field in place of its own. Done at #228's 577459f5: the requirement cites #228's *A row that continues a probe item's run is no run already under way*, and #228's task uses this change's name, `followsProbe`, for its field
- [ ] 13.46 A held mention probes a condition ahead of a run waiting to resume (scenario *A held
      mention probes ahead of a waiting resume*), as #140's scenario *A held mention probes ahead
      of a run waiting to resume* (97b07ae1) has it; this change's scenario cites #140's. Build `planCycle` to offer a held
      mention as the probe before any waiting resume, for a condition that takes a held mention
      as its probe (not the spec-check or drafts condition), with a test for the scenario
- [x] 13.47 Cite #228's *A held scope stops only claims and bids* in *A probe row holds back no
      run its condition lets start*, which stays an exception for a finish, a resume of an open
      artifact and a build, since each takes its item. Done against #228's branch at c40f219c: the requirement
      cites it, and its clause and scenario on a mention answered as usual are gone: a mention
      that only answers takes no claim, so the hold does not reach it, and one that gets work on
      the role's open pull request is a revision, a resume of an artifact already open that the
      requirement lets start past the drafts condition's probe row (another condition's probe row
      holds it back)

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
- [ ] 14.7 The first line of a body where the repository offers no draft pull requests
      (13.39). The wording is a first version for the repository's owner to review, and may be
      reworded:

      ```text
      Not ready for review yet: this pull request's consistency read has not run. I will ask for review once it has.
      ```
- [ ] 14.8 The first line of a body that a later cycle finds unwritten, when it resumes a
      run for its read or finishes it and cannot read the run's transcript (13.38). The wording is a first version for the repository's owner to
      review, and may be reworded:

      ```text
      The run that last pushed here ended before it finished this description, so the description may not cover that push.
      ```
- [ ] 14.9 The line a run or a later cycle adds to the body where one of the loop's own
      commits ended a review (13.38), with the reviewer's login where `<login>` stands and
      the commit's short id where `<commit>` stands. The wording is a
      first version for the repository's owner to review, and may be reworded:

      ```text
      @<login> reviewed this pull request before my commit <commit> landed, so that review no longer counts. I have asked for it again.
      ```
- [ ] 14.10 The reply a later cycle posts, to a change request or to a mention, where it
      cannot read the run's transcript (13.38). Above it the reply names each change request
      it answers, as every reply to one does. The wording is a first version for the
      repository's owner to review, and may be reworded:

      ```text
      I made changes for this, but the run ended before it reported what it changed, so I cannot describe them here. The commits on this pull request show them.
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
