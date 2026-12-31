# two-phase-workflow: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An approval counts on a draft and with the item untouched.**
  GitHub accepts an approving review on a draft pull request, so a phase-one pull request can be approved while it is a draft. Every pull request of a role that
  may open only drafts is one, and a role that allows only `draft-pr` can use the workflow. This entry is evidence for the
  draft half of the requirement only.
  Evidence: on 2026-10-04, in a private repository, a GitHub App opened a draft pull request; a person's `POST /pulls/<n>/reviews` with `event=APPROVE` returned `state: APPROVED`, and when the App then read the pull request, REST gave it one review by a `User` with state `APPROVED` while GraphQL gave `isDraft: true` and `reviewDecision: APPROVED`. The trial was made for [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A phase-one artifact says it is a specification and closes nothing.**
  A non-closing mention of an issue in an open pull request's body creates the
  `CROSS_REFERENCED_EVENT` that `inFlightFrom` reads (the adapter function that decides whether
  an issue has work in flight), so a phase-one pull request that refers to
  its issue without a closing keyword leaves the issue counted as in flight, and triage starts no
  second run on it. When such a pull request merges, GitHub leaves the issue open. The adapter on `main` counts such a non-closing mention. GitHub's Development link,
  the linked-issue entry in a pull request's sidebar, is not used for a specification's pull
  request: a linked issue is closed when the pull request merges, which would close the
  issue with nothing built. The last Evidence line shows the other side, that a reference
  with `willCloseTarget: false` closes nothing. Issue #151 proposes counting only
  closing links; `surface-adapter`'s *An Igor's own artifact is work in flight by its author
  and branch* keeps the issue counted as in flight under either.
  Evidence: on 2026-09-28, issue #139 carried a `CROSS_REFERENCED_EVENT` from open pull request #140, which mentions it and holds no closing keyword for it, [adamstallard/igor#139](https://github.com/adamstallard/igor/issues/139)
  Evidence: GitHub's documentation says that merging a linked pull request into the default branch closes its linked issue, [Linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
  Evidence: on 2026-12-05, in a private repository, a pull request whose body held the line `Answers #<n>` was merged, and the merge did not close the issue it named. A person closed that issue 77 seconds later, and
  its closed event names no closer, though the closed event of an issue that a merge closes names the pull request as closer; the pull request's `closingIssuesReferences` was empty before the merge, and the reference made a `CrossReferencedEvent` with `willCloseTarget: false`. The trial was made for [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A marked no after the review still counts.**
  A "no" given after the review still has the worker change nothing, but only where the prompt marks
  that comment as an answer. It marks answers on two kinds of item: one that an Igor handed back, by `item-comments`,
  and one whose pull request was closed without merging, by [adamstallard/igor#141](https://github.com/adamstallard/igor/pull/141).
  On any other item there is a known gap. A person approves the item's specification, and someone then comments
  "not yet" on the item before phase two starts. The worker gets that comment as information only,
  and the build goes ahead. The gap is left open because a stop always works: a person who comments
  "stop" on the item keeps phase two from starting, or ends it if it is running.
  Evidence: at commit 148622d3 of [adamstallard/igor#290](https://github.com/adamstallard/igor/pull/290), the scenario *An item that was never deferred* of `item-comments`' *A handoff and its answers are marked* has no comment marked in the prompt of triage or of the worker, and `workerSystemPrompt` calls an unmarked comment "information about the task only", [src/execute.ts](https://github.com/adamstallard/igor/blob/148622d3/src/execute.ts)
- **Rationale: The archive is a second step, after the consistency read.**
  The archive comes after the read because spec-check reads an open change: once the change
  is archived, a read finds no change to cover, and a fix round has no deltas to correct.
  An Igor follows the
  same two-phase workflow as a person who writes a change, and in that workflow the author archives.
  The spec-check skill defines that workflow, and in it the pull request that completes the
  implementation also archives the change. Without the archive, every implementation an
  Igor wrote would merge with its change still open, for a person to archive afterwards.
  This repository's rule is that a change is archived when its requirements are met, not
  when its tasks are ticked.
  Evidence: the spec-check skill's `SKILL.md` says, under *The two-phase workflow*, "The change is archived (`openspec archive`) in the pull request that completes the implementation", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#the-two-phase-workflow)
  Evidence: `AGENTS.md` says "Archive when every *requirement* is met, not when every task is ticked", [AGENTS.md](../../../AGENTS.md)
- **Rationale: The Igor finds a merged specification's item on the tracker.**
  A specification's pull request only mentions its item, as `Answers #n` does, and its merge leaves
  the item's `updatedAt` as it was. Discovery returns only items updated since it last looked, so it
  does not see the merge. If only discovery looked, an approved specification would wait unbuilt,
  and one merged without an approval would wait with no notice, until somebody touched the issue. The item
  and its pull requests show whether a merged specification still waits, so the Igor looks each cycle
  and stores no list of merges. A stored list could miss a merge after a failed read, a late write or
  the loss of the list.
  Evidence: GitHub's API, read on 2026-12-28, showed in five cases an issue last updated before the merge into `main` of a pull request that mentions it, each reference with `willCloseTarget: false`, as `Answers #n` has: [issue #131](https://github.com/adamstallard/igor/issues/131) last updated on 2026-09-25, [pull request #103](https://github.com/adamstallard/igor/pull/103) merged on 2026-10-11; [issue #147](https://github.com/adamstallard/igor/issues/147) last updated on 2026-10-05, [pull request #74](https://github.com/adamstallard/igor/pull/74) merged on 2026-10-10; [issue #160](https://github.com/adamstallard/igor/issues/160) last updated on 2026-10-11, [pull request #156](https://github.com/adamstallard/igor/pull/156) merged on 2026-10-13; [issue #161](https://github.com/adamstallard/igor/issues/161) last updated on 2026-10-06, [pull request #156](https://github.com/adamstallard/igor/pull/156) merged on 2026-10-13; [issue #160](https://github.com/adamstallard/igor/issues/160) last updated on 2026-10-11, before the merge on 2026-12-22 of [pull request #260](https://github.com/adamstallard/igor/pull/260)
- **Rationale: A spec pull request merged with its approval is built unasked.**
  The two-phase workflow ends phase one when a person approves the spec, and lets the spec's
  pull request merge before its code as an exception, for which it names no second approval.
  An approval from a person with authority that was current and unanswered at the merge is the
  same go signal that would have started phase two had the artifact stayed open. A notice
  would ask for a go that such a person already gave.
  Evidence: the spec-check skill's `SKILL.md` says, under *The two-phase workflow*, that a build comes by default before the spec's
  pull request merges, and that "Merging the spec's pull request before its code is allowed as an exception to that default, though the base branch then holds a spec its code does not meet; the archive still goes in the pull request that completes the code", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#the-two-phase-workflow)
- **Rationale: A writer's reply of "build" starts the build of a spec merged unapproved.**
  A build costs a worker's whole run and opens a pull request that a person has to review. So a build starts only on a reply whose first word
  is "build". If any reply did, "not yet" would start the build too. A
  model call that judged each reply could misjudge one, and would cost a call for each. The notice
  names the word, so the person who replies need not guess it. A comment that opens by
  naming the Igor, such as "@igor-x build", is handled as a mention and is no reply. If it were both, it
  would get a run to build and a run to answer, unless this change overrode the rules that have every
  mention answered. A comment that opens with "build" and names the Igor further on, or is edited later
  to name it, is both, and can get those two runs. The drawbacks of requiring that word are that a reply such as "yes" starts
  nothing, with no word from the Igor unless it mentions the Igor, and that a remark such as "build is broken" starts a build.
  Evidence: `src/signals.ts` already reads a person's stop and go-ahead by a fixed word at the start of the comment, with no model call: [igor's signals.ts](https://github.com/adamstallard/igor/blob/main/src/signals.ts)
- **Rationale: A decision record counts as a path under the specification path.**
  The spec-check skill keeps a capability's decision record outside `openspec/changes/`, and
  has the pull request that proposes a spec edit that record. A phase one confined to
  `openspec/changes/` alone would drop every such edit. And where a person
  pushed such an edit onto a spec pull request, the loop would list the record as a file
  outside the specification and answer an approval with a reply and no build. So a decision
  record counts as part of the specification.
  Evidence: the spec-check skill's `SKILL.md` says, under *Decision records*, "By default a record is `openspec/specs/<capability>/decisions.md`" and "Edit it in the pull request", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#decision-records)
- **Rationale: Work a change leaves undone becomes an issue before the archive.**
  An archived change is no longer listed among the open changes, so a task left unticked in it
  reminds nobody. Filing each such task as an issue, and ticking the task with a pointer to
  that issue, keeps the work where it will be found.
  Evidence: `AGENTS.md` says "Work that outlives a change becomes an issue before the change is archived" and "File it, then tick the task with a pointer to the issue", [AGENTS.md](../../../AGENTS.md)
- **Rationale: A review stays current through merges of the base and is answered only by name.**
  The loop can tell a merge of the base that needed no conflict resolved from one that did, so
  a clean catch-up with the base need not cost the reviewer a second approval. This entry is
  evidence for the merge half of the requirement only.
  Evidence: on 2026-12-24, with git 2.56.0, in a repository made for the test (it is deleted; to check the result, repeat the steps below), `git merge-tree --write-tree <parent 1> <parent 2>` gave the merge commit's own tree for a clean merge, and a different tree for a merge whose conflict a person had resolved. The repository held two files: one branch changed line 2 of the first, `main` changed the second and was merged cleanly, then `main` changed line 2 of the first and was merged with the conflict resolved by hand, [git-merge-tree](https://git-scm.com/docs/git-merge-tree)
- **Rationale: A revision after the archive says that no read covers it.**
  spec-check's script names what is due a read: an open change, or a decision record. After
  the archive there is no open change, so the script never names an edited capability's spec,
  and nothing would start a read of it.
  Evidence: on 2026-12-24, in a scratch clone of the branch of pull request #150, a read of the change `follow-the-two-gate-workflow` was recorded and `openspec archive` then run, which wrote that change's requirements into the specs of eight capabilities; `spec_check.py sign --read subagent` on that tree printed a value naming the two decision records the branch edited at the time, `openspec/specs/two-phase-workflow/decisions.md` and `openspec/specs/stuck-conditions/decisions.md`, and none of those specs, [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A read follows the archive wherever spec-check's script reports one due.**
  A read recorded before the archive names the change. The archive removes the change. The
  script then asks, for each decision record the branch edits, whether a read was recorded
  under that record's own path, finds none, and reports the record unread. The spec-check
  skill's CI check on a pull request runs the same script, so a pull request that carries an
  archive, on a branch that edits a decision record, would fail that check without a second
  read.
  Evidence: the same run on 2026-12-24 as in the entry above: after a recorded read and then `openspec archive`, the script's value named the two decision records the branch edited at the time as still to be read, [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A script error after the archive discards the archive.**
  By then the build is finished and its read recorded, and only the archive's own commits are new. So
  dropping them keeps the finished build, and the change is published open with the reason, as after
  any archive that fails a check.
  Rejected: handing the item off as for an error found before the archive, which would leave a finished
  build unreviewed for a fault in moving files.
  Evidence: the consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) on the version of the change after commit 944f960c found no rule for an error reported at that point.
- **Rationale: A two-phase run holds back its texts until its last model step.**
  A two-phase run goes on past its first worker to a read, a fix round and, at phase two, an
  archive step. Under #216, any of them can flag the run, and a flagged run's texts are then
  withheld. So a flag in the fix round must still find the first worker's transcript, the paths
  left out of the commit and the read's report unwritten, and nothing published. A run that had
  already written them could not meet that. So the run keeps them in a store no reader of the
  code host or the state branch sees, and writes them only as it ends. The store is its process's
  memory, so a run whose process dies before its push has published nothing, and is started over.
  #188's action log is held with them, in the same process memory, and a killed run's log is
  discarded with the store, as are the entries of a step cut off from outside. #188 writes a log
  for every run that started the worker, and a log written before the run ends would therefore
  publish the first worker's commands and output before a later step could flag the run.
  ([#188's rule at commit f521f166](https://github.com/adamstallard/igor/blob/f521f166311d3f9f2264343e4a33330816f90814/openspec/changes/keep-action-log/specs/task-execution/spec.md#L3-L8)).
  Rejected: judging the flag per phase, which lets a later phase's flag leave the earlier
  phase's transcript published; and recording the gap as a known limit, which leaves a flagged
  run's first transcript on the state branch.
  Evidence: [#216's design at commit 833203e8](https://github.com/adamstallard/igor/blob/833203e8c3672266becb68b59b0f484495bed4a6/openspec/changes/lore-search/design.md) lists, under its decisions for a person, that a two-phase run flagged in its fix round has already written its first worker's transcript, the left-out paths and the read's report, and opened its pull request with a body.
- **Rationale: An upkeep run that lost its claim pushes nothing.**
  A merge that resolves a conflict ends the approval on the pull request, and so does the commit that records a
  read. A run that lost its claim asks nobody for review. A push would therefore leave the approver believing that the specification is
  approved while nothing starts phase two. Without the push the approval stands, and a later run resolves
  the conflict or makes the read again, at the cost of one model run. The message of the run that lost its claim defers nothing: no work was left for a
  person to look at, and a deferral would hold back that later run and phase two until somebody answered.
  A catch-up that keeps its claim but whose change holds an error does push. That ends the approval too, but the
  approver is not left waiting: a handoff on the item says that the merge is there and what is wrong with it.
  Rejected: pushing the resolution, as `main` does for any role, to help whoever took the item.
  Evidence: a read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at fb0478a0 found that `main`'s push after a lost claim ends the approval with nobody asked.
- **Rationale: Whom a run asks to review.**
  Any commit but a clean merge of the base makes a review given before it no longer current. So a run's
  push ends an approval already on the pull request, and a review a person submits while the run is under
  way. A change request so ended starts no revision. Unless the loop asked for a new review, the change request's
  author would wait for a revision that never comes, and an approver would believe the approval still
  stood. A review the run answers is no such case: its author sees the answer. The author of an answered
  change request is still asked, to judge the answer. A lapsed request can name a person who has given a decisive
  review after the push it was for. That person has judged that work already, so the lapsed request is no reason to ask
  them again. If the run that pushes next ends that
  person's newer review without answering it, the table's first clause has them asked.
  The requirement holds one table for every kind of run, because separate lists each left out people whom
  another rule added.
  Rejected: having the run act on a review given while it is under way before it pushes, which needs a second run beside the one under way.
  Evidence: a consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) on 2026-12-05, whose report is not published, found that a run's archive commit lands after a review submitted meanwhile, and that a change request so ended starts no revision.
  Evidence: this change's delta spec at commit cc4b628a has two rules on whom a run asks, in separate requirements, that contradict each other, as separate lists can. In one, a mention's run after the build requests no review from the role's reviewers. In the other, a run of any kind asks each person named in an earlier run's review request, where that request was due and never made, who can be one of those reviewers, [spec.md at cc4b628a](https://github.com/adamstallard/igor/blob/cc4b628acb9195106d9cf79ff3d9d6ff3c4300e2/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md?plain=1#L169)
- **Rationale: The steps that follow a mention's run are answering too.**
  A mention started them, so the bounds on what answering mentions may spend cover them,
  up to the run's end.
  Rejected: counting only the mention's own run, which lets a mention spend past its bound
  through the read, the fix round and the archive step.
  Evidence: at commit 800e3792 the change's requirements on the read named the budget gate and no bound of `directed-interaction`'s, so a read after a mention's run was refused by neither `conversation_share` nor `requester_share`; [`design.md` at commit 800e3792](https://github.com/adamstallard/igor/blob/800e37929fc8e414da960031a49bd047cf2756bb/openspec/changes/follow-the-two-gate-workflow/design.md) records the case.
- **Rationale: Text that must pass a step is passed before the push and stored.**
  A change can add a step that a role's words must pass before they are published, as pull
  request #153 proposes for signing. Such a step can need files the worker left, as #153's does,
  so the run passes its description and its reply through the step while its tree still holds the files the step needs,
  before its push, and publishes what passed.
  Rejected: publishing the transcript's words as quoted text that skips the step, which shows
  readers text that the role's own rule keeps unpublished until it has passed.
  Evidence: in [adamstallard/igor#153](https://github.com/adamstallard/igor/pull/153) at commit 140c50b8, `signed-publishing` has its step write the text from a goals file in the worker's outbox and says the code "SHALL count a missing or empty goals file as a failed attempt".
- **Rationale: The worker's work is pushed after its read.**
  A run ends in the process that started it, so nothing needs its work on the code host before
  the run is done. It pushes once, after its last read, with the read's and the archive's commits,
  and opens its pull request after that push. A run
  that ends without publishing then leaves nothing on the code host.
  Rejected: pushing before the read on every run, which leaves a branch that a run ending without
  publishing abandons and that its start-over must step around. Only two ends that hand the work
  to a person push it unread: an error the read found in the change, and a lost claim.
  Evidence: at commit 377d5ed8 the change's entry for *The worker's work is pushed before its read* gave as its only reason "so that a later cycle can run a read that waited for budget", [openspec/specs/two-phase-workflow/decisions.md at 377d5ed8](https://github.com/adamstallard/igor/blob/377d5ed8/openspec/specs/two-phase-workflow/decisions.md)
- **Rationale: A specification that holds other paths is still a specification.**
  The phase is read from the run records and the commits the pull request has held (*An artifact is at
  phase one until phase two has published on it*). A person who pushes files writes no run record,
  so a specification onto which a person pushed other files is still at phase one. An approval of
  it is answered with a reply that names the files, and phase two does not start. No event on it goes unanswered.
  Rejected: the changed files deciding the phase, under which an approval of such a pull
  request started nothing and nobody was told; and refusing all work on it until the files
  are removed.
  Evidence: a consistency read of the change `follow-the-two-gate-workflow` in [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) found that, with the files deciding, an approval of a specification holding a person's other file started no build and drew no reply; the read's report is not published.
- **Rationale: A run whose text its step refuses has failed before it published.**
  The step runs before the push. Where it
  refuses a text for good, the run has nothing it may publish for that text, so it pushes
  nothing and is handed back as any run that fails before it publishes. Work then never
  lands without the description or the reply that explains it. Where the handoff was
  posted the item is deferred. Left a candidate, it would have its whole worker run again
  on every cycle, whether the step cannot be run, which `work-triage` counts as a fault of
  the Igor's setup and does not defer, or refuses the text after every try it allows.
  Rejected: pushing all the same with a line saying the text could not be published, which
  puts work in front of a reviewer with no account of it; and doing that for the reply
  alone, which makes the two texts follow different rules for one fault.
  Evidence: in [adamstallard/igor#153](https://github.com/adamstallard/igor/pull/153) at commit 140c50b8, `signed-publishing` says that after two failed attempts "the code SHALL publish none of the text".
- **Rationale: A read that a mention's bounds admit is admitted with its fix round.**
  A refused fix round discards its read, and the run, or its start-over, makes the read
  again against the same bound. Where the read alone uses up a requester's part of a usage window, each
  window would admit the read and refuse the fix round, and the mention would never be
  answered. One admission therefore covers the read, its fix round and the read that follows the
  fix round, and a bound can be overrun by the fix round and that second read.
  Rejected: asking the bound again before the fix round, for the starvation described.
  Evidence: at commit [0cc5923a](https://github.com/adamstallard/igor/pull/150/commits/0cc5923a) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A read the budget does not admit waits, with nothing posted* has the loop "discard the attempt, with any edit the fix round made" where a fix round is refused, and `design.md` there describes the repetition that follows.
- **Rationale: A refused text of a worker's second work leaves the first work to be published.**
  Where a run starts its worker a second time, the first work is already committed and
  has texts of its own. A second work that cannot be published should not cost the first,
  so the first work's texts go through the step before the worker starts again, while the
  work tree the step may read is as the first work left it, or restored to that where a
  check that ran in between wrote into it. The cost is that those texts are thrown away
  whenever the second work is published, since the second work's texts then describe
  the whole run. A refused text of the
  second work then leaves the first to be pushed with an account of it.
  Rejected: pushing nothing of either, which throws away work that could be published.
  Evidence: [adamstallard/igor#189](https://github.com/adamstallard/igor/pull/189) at commit 288c579a says that a run whose second start of the worker (its "second run") cannot finish is to "publish the first run's changes as read before the second run".
- **Rationale: Phase one keeps worker-user's stops on a path it drops.**
  Phase one sets aside the rules that would refuse a run over a path it does not carry, since
  it publishes only the specification. The stops of #175, #120 and #137 on a changed path are kept: a
  path beneath a link or with more than one hard link, a file the Igor cannot read, and a
  path #137 counts as unreadable because git cannot store it in the form the tree has it. The
  link and hard-link stops are security stops, which keep the Igor from reading through what the
  worker controls. The others are kept with them so that a phase-one run
  stops wherever any other run stops on a path the worker left, whether or not it holds its claim.
  Rejected: dropping the path and publishing, which reads nothing from it but would make a
  phase-one run the one kind of run that publishes past those stops.
  Evidence: [#175's *The Igor reads no file on the worker's behalf through a link*](https://github.com/adamstallard/igor/blob/a11203f820fd716fd4d6254088ba972dbbdd5bbf/openspec/changes/worker-user/specs/task-execution/spec.md) at commit a11203f8 says "A changed path beneath a link, or a changed file with more than one hard link, SHALL stop the run"
  Evidence: [#137's *A path git cannot store as the tree holds it is unreadable*](https://github.com/adamstallard/igor/blob/f91ebd245cf6d2f14ea446943c5e0153c1290783/openspec/changes/carry-what-a-tree-holds/specs/task-execution/spec.md) at commit f91ebd24 says such a path "SHALL count as one execution cannot read", and names a nested repository, a file git refuses to stage and a conflict left alone
  Evidence: [#120's *A path execution cannot read is never silently omitted*](https://github.com/adamstallard/igor/blob/27ac45afb9be94e439b6213380ebcecffaacbf0d/openspec/changes/rename-arrives-whole/specs/task-execution/spec.md) at commit 27ac45af says that a run with such a path "SHALL publish nothing, whether it holds its claim or lost it"
- **Rationale: A first run starts a fresh branch where a pushed branch has no pull request.**
  A branch a run pushed without opening its pull request, because the code
  host refused to open it, the run handed off for an error in the change or its follow-up file, or
  the run was killed, holds
  a commit no pull request shows and no later run read or built on. A first run built on it would
  publish that commit in its pull request, so the next first run starts from the base. The old
  branch is named in the cycle report and kept, since it holds work a person may still want.
  Rejected: building on the old branch, which publishes a commit no read of the new run covered;
  and deleting it, which destroys that work with nobody having seen it.
  Evidence: in [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit 5cc97b43, the spec left a first run's commit on a pushed branch that no rule would open, finish or delete.
- **Rationale: A run's pull request opens after its push.**
  This entry covers one case of the rule. A draft the code host refuses to open gets no rule of its own. The run fails as on any other refusal to open a
  pull request: the Igor hands the item off, and `work-triage` defers it until someone answers.
  Rejected: a stuck condition that stops a role allowed only drafts once a repository refuses it
  one. It needed eleven requirements, for a refusal nobody has seen.
  Known limit: nothing stops the role itself, so if a repository does refuse drafts, each
  further item worked in it costs a worker's whole run before it is handed off.
  Evidence: GitHub's [changelog of 2025-05-01](https://github.blog/changelog/2025-05-01-draft-pull-requests-are-now-available-in-all-repositories/) says "You can now create draft pull requests in any repository, public or private, completely free of charge".
  Evidence: on 2026-12-24 `gh pr create --draft` was accepted in a private repository of a personal account on GitHub Free, and the pull request read back with `isDraft: true`. No organization on GitHub Free, legacy per-repository plan or GitHub Enterprise Server was tried.
  Evidence: GitHub's [REST documentation](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request), read on 2026-12-24, still offers draft pull requests in private repositories only "with GitHub Team and GitHub Enterprise Cloud", which the measurement above contradicts.
- **Rationale: A follow-up file's handoff ends the run as its pull request allows.**
  With no pull request open, the run pushes every commit except the archive's and hands off, so the
  work is on its branch for the person who answers. With one open, the run goes on as after a
  discarded archive: the push, the title, the body and the review request still follow.
  The handoff comes last, because it defers the item: posted before the push, it would leave the item deferred
  where the run then ended unpublished, and would hold back the late finish of a run killed after its push. Where
  the run is killed before it posts the handoff, the body still says that the change is not archived.
  Rejected: ending the run with a pull request open, which leaves its title and body unwritten
  and asks no reviewer to look; and posting the handoff before the push.
  Evidence: the consistency review of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit a33d761e, split among five readers, found that the handoff ended the run on an open pull request with no review requested.
- **Rationale: Repeated unfinished ends hand the item off.**
  Such an end throws away a finished worker run, and the item shows nothing of it. *A run that ends without publishing is started over* sets no limit,
  so a fault that stayed, such as a change whose read never finishes, would start the item over again
  and again. That is reasoned from the rule; no such fault has been observed. The
  threshold is the one `stuck-conditions` already has, so an operator sets one number for how often
  a fault may recur. The drawback is that a temporary fault that recurs that often leaves the item
  waiting for a person.
  #173 also counts an item's failures, those before the worker starts, and gives the item up at the
  third. That count does not serve here: a run that
  started its worker sets that count back to zero.
  A run's end counts too where a refused credential ended one of its steps other than the worker's. A stuck condition opens only on refusals in a row on the seat, so
  another item's success on that seat between two of them keeps it from opening, and nothing else limits this item's runs.
  Rejected: retrying without a limit, which throws away a worker run each time; a cure key for each such end, which
  would stop the whole role for a fault that may lie in one item's change; and a setting of its own.
  Evidence: main's default threshold is 3, [src/conditions.ts](https://github.com/adamstallard/igor/blob/389dd58eceb6de8b374430f550a0b0607a16e785/src/conditions.ts#L44).
  Evidence: [#173's work-claiming spec at commit ea855299](https://github.com/adamstallard/igor/blob/ea8552992e67f886565e200086b46ab6a362f6da/openspec/changes/pre-worker-breaker/specs/work-claiming/spec.md) says "A run of the item that started the worker, whether or not it records a cure key" starts the item's count again.
- **Rationale: The cause table decides how a run goes on.**
  A refusal means the same thing at whichever step it comes, so one table answers for every step
  between the worker's commit and the push. Rules kept per step gave the same cause different ends:
  a refused archive step waited an hour for a seat only a person could bring back, while a read
  refused for the same cause ended at once.
  The rows are ordered so that a cause which ends the run even if a seat frees comes before one
  that a free seat cures. A wait therefore serves only a cause that can end by itself.
  An archive step that needs a person ends its run at once, and the start-over costs one worker run.
  Waiting would hold a worker slot for an hour and then cost that run anyway, unless a person
  acted within the hour.
  Where a step was ended because its seat's file was removed, another seat the role draws on can run
  the step with no person needed. The handoff waits for the run's end, since
  posted at once it would say the item will be tried again while the same run might still find a
  seat and publish, leaving a handoff beside published work.
  Rejected: a rule for each step, for the differing ends described; treating a step ended because its
  seat's file was removed like a run whose process was killed, since a killed process posts nothing, so
  the handoff would never appear; and publishing
  with the change unarchived where the archive step is refused, since the refusal says nothing
  about the change.
  Evidence: the consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 6f89acfc found the archive step's rule and the other steps' rules contradicting each other on such a cause, and no rule for a condition's stop reaching a run between two steps.
- **Rationale: A two-phase run ends in the process that started it.**
  A start-over costs one worker run; cross-cycle finishing required a lifecycle across processes
  that kept generating contradictions. A run that a later cycle could finish needed a record
  left open across cycles, a store on disk outliving the process, a holder for each record, a
  close for records whose commit was never pushed, end rows written while a run waited, and a
  stuck condition for that store. So every step of a run takes place in its process, and a run
  that cannot finish there ends without publishing and is started over, by any Igor serving the
  role.
  Rejected: finishing a run in a later cycle from a held store and an open record, for the
  contradictions described.
  Evidence: the split reads of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) from commit d153540c to 377d5ed8 each found new contradictions in that lifecycle, among them a holder rule too narrow after a takeover and too wide for two checkouts on a host, and an end row written while waiting that conflicts with #188's and #189's rows.
- **Rationale: A run waits for a seat in its process for up to an hour.**
  After a run's worker, the gate refuses its fix round, its archive step, the read after either or a step's call
  for causes such as a seat at 100% of a window, a seat with no usage figures, a removed seat file, or a seat
  #242 passes over because another of the role's workers is running on it, since
  for any other cause those calls are admitted on the seat of the call before them; its first read it may refuse for a
  reserve, the role's `budget_share` or, for a mention's run, #140's two bounds too, all of which end as usage windows roll. A wait holds a
  worker slot and the run's tree. A session window is five hours, so a seat refused at an
  unknown point of its window comes back within five hours; an hour waits out the resets in the
  first fifth of that, while keeping the slot's idle time well under the six hours a worker may
  run. Where no seat the role draws on can come back within the hour, as when each has spent its weekly window and that window resets days later,
  the run ends at once, and its start-over costs one worker run.
  The waiting run holds no seat: each time it retries during the wait it asks the gate, and the gate chooses a seat
  under the same admission rules as at the first ask. A seat that frees goes to a waiting run's
  step before any other item's run of the role (*A waiting run takes a seat ahead of new claims*), since
  where a role has more worker slots than seats a new claim could otherwise take every freed seat
  for up to six hours and leave the waiting run to end unpublished.
  Rejected: counting on one of #143's hourly probes to show room sooner, which holds a slot for an hour on a
  chance; waiting for any reset, which can hold a slot for days; not waiting, which
  restarts a run whose seat returns minutes later; and reserving the refused seat for the waiting run, which under #242's worker
  slots holds a seat idle that another slot could spend.
  Evidence: `main`'s worker ceiling is six hours, [src/execute.ts](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/execute.ts#L636), and `seat-budget` says the session window runs five hours, [openspec/specs/seat-budget/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/seat-budget/spec.md#L394)
- **Rationale: Two runs cannot both enter an item.**
  The claim does not keep two processes of one role apart. Both set the same label as the same GitHub App, so each reads the
  claim as its own. `igor run` works beside the serving process by design. The at-work file is a single file, and GitHub refuses a write that
  names an older version of it, so of two runs that both saw no run at work, one is refused and looks again. The entry comes before the claim because a run that finds the
  item taken would otherwise remove the label it shares with the run at work.
  Rejected: rows in the execution log, which is one file for each day, so two writes on either side of midnight go to two files and neither is
  refused; the run record, which is a row of the same log and is written only before the push; and the label's age, since a label that a person set may be older or
  younger than any run.
  Evidence: [src/state.ts](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/state.ts#L146) names a log's file by its day; the model `RunsAtWork.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds two runs at work with `Conditional` or `DecidesAgain` switched off, and a lost label with `EntryFirst` switched off.
- **Rationale: A run is at work until its entry goes or grows too old.**
  A crashed run removes nothing, so an entry needs an age past which it no longer counts. The run renews it at each step, so that age has to cover one
  step and not a whole run, since how many steps a run takes depends on what its reads find. That age is the sweep's
  threshold, one worker's longest life and a margin. A wait for a seat ends within an hour, and so does a round of checks, by #189's `check_minutes`. A step whose entry cannot be written does not start, since the older entry
  could grow too old while the step goes on. The cost: a run that meets a state branch it cannot write loses the work it has done.
  Rejected: letting such a step go on; one long age counted from the run's start; and answering a person's stop beside an entry that still counts, which would
  take the label off a live `igor run` and post two stop receipts, the run's and the cycle's. So a stop said after an `igor run` crashed is answered only once its entry is too old or deleted.
  Evidence: the model `RunsAtWork.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds two runs at work with `EachStep` or `MustLand` switched off, and a crashed run's item never worked again with `Expires` switched off.
- **Rationale: A two-phase run keeps its tree from the sweep.**
  The sweep deletes a tree whose root is older than one worker's longest life plus an hour,
  measuring the newest of the root's birth, modification and change times. A two-phase run's
  tree serves its worker, its reads, its fix round, its archive step and any wait, which can
  together outlast that, so the run renews the root's modification time as it goes. #242
  has a serving process sweep only trees no worker slot names, but `igor run` and other
  checkouts still sweep by age alone, so the renewal is still needed; and under #242 that age is
  no longer an upper bound on how long a tree is in use.
  Rejected: raising the sweep's threshold, which leaves a dead process's tree on disk longer for
  every role.
  Evidence: [src/sweep.ts](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25) sets the threshold to the ceiling plus an hour, and [line 96](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L96) takes the newest of the three times.
- **Rationale: A run that loses its claim before its pull request opens offers its work as a draft.**
  After a lost claim the run ends, and `main`'s rule for a lost claim offers the work as a draft
  so it is not lost.
  Evidence: `main`'s `task-execution` requirement *Work finished before a claim is lost is offered, not discarded*, [openspec/specs/task-execution/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/task-execution/spec.md)
- **Rationale: The review request is a record's last write.**
  A review request asks for a review of the head as it stands. So it comes after the link commit, and
  where a base merge or a person's commit moved the head it lapses, and the next run on the
  artifact asks the same people for the head it pushes. A mention's run and a catch-up do so too, though neither asks the role's reviewers otherwise. If they did not, and no other kind of run followed, those people
  would never be asked. It lapses too where a review is there to act on, since the
  run that acts on it asks again.
  Rejected: accepting a head whose commits since the record's are all merges of the base. A clean
  merge keeps a review already given current, but nobody was asked for one here, and the request
  would cover base commits that no read of this change covered.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at d67454be found that a base merge after a kill left the head unasked. The head now waits for the next
  run on the artifact, which may need a person to start it.
- **Rationale: An artifact is at phase one until phase two has published on it.**
  The run record, logged before the push, names the commit and says that the run is a phase two, and
  the pull request shows whether it ever held that commit. So a phase two killed right after its
  push is past phase one at once, and a rebase or squash before the next cycle does not undo
  that, because the code host keeps the head a force push replaced.
  The record also names every write the run is to make after its push, so a later cycle can
  make those a killed run left, in fixed words. The cost is that nothing is pushed while the execution log, which
  holds the record, cannot be written.
  Rejected: a line the loop writes in its own commit's message, which arrives with the push and
  needs no log. But the line does not list those writes, the new title and body among them. So the pull
  request of a run killed after its push would go on calling itself a specification. A person who squashes
  the branch can also drop the line.
  The title and the body do not give the phase, since a person can edit either. Nor do the answers
  phase two's workers give on whether every requirement is met: they speak of the requirements and
  not of what was published.
  Also rejected: a mark saying that phase two has published, written after its last write. Under
  that design a run killed between its push and the mark leaves a pull request that holds code and
  still counts as a specification, so an approval could start a second build of the same work.
  Preventing that took four rules: a line marking phase two's commits
  with the review they answer, an approval kept current through those commits, a phase two answering
  a change request on them, and an empty commit recording the answer of a phase two that added
  nothing. Also rejected: doing phase two on a side branch and fast-forwarding the pull request's
  branch at the end, which only moves the window to the fast-forward, and adds a sweep for
  abandoned branches.
  Evidence: the root-cause review of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)'s rounds 59 to 61, at d0c8372e, traced about seventeen of those rounds' findings to the time between a push and a mark written after it, when a kill leaves the mark unwritten. The consistency reads at 7ad5939c and 971a78a7 found two more faults: a phase two built a second time after the first try at it lost its claim; and one in a version of this design that marked the commit with a line, where a killed run's own push moved the head and so ended the approval a later run would need. The model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) never starts two builds from one approval when the phase is read from the record; it does not model the other designs. In a scratch repository on 2026-12-24, git 2.56.0 dropped a line from the commit message when the commits were squashed by a `fixup` rebase or by a soft reset and a new commit. It kept the line in a `squash` rebase whose offered message was left as it was, so a squash can drop the line but need not. Whether a push reached its pull request can be read from GitHub, as the entry for *A run record's commit has landed once its pull request held it* shows. The record needs that: it is written before the push, so by itself it does not show that the push was made.
- **Rationale: A follow-up issue notifies nobody and is filed once.**
  The run record lists the follow-up issues, and the loop files them only after the run's push, when #216
  (`lore-search`) can no longer flag the run and so withhold its texts. The loop logs a
  row before each filing and another with the issue's URL after it; the commit linking the issues in the
  archived tasks follows, pushed on its own. A run that ends without publishing files none. A run
  killed between a filing and its URL row leaves the first row, and the late finish
  then looks for the issue before it files, by the identifier the row names and the issue's body
  carries. It does not look by title, since the adapter changes a title that holds an `@`. A build opens its pull request before it files, so no
  issue exists for a build that leaves no pull request. A `createIssue`
  that keeps failing stops after a day with a handoff (*What cannot be written is handed off*); issue #155 also asks #173's
  breaker, which sets an item down after repeated failures, to count them.
  Rejected: filing before the push. A run killed between the filing and the push left issues no
  branch linked. Also rejected: filing after the push with no commit after it, which leaves the
  pushed archive commit unable to link the issues it ticks tasks for.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 9500b15b found that filing after the push, with no link commit after it, broke the archived tasks' links; the root-cause review at d0c8372e found the reuse rules and the unbounded `createIssue` failures among the findings that writes around the push caused; the split read at 55c00240 found that a phase two killed after filing and before opening its pull request had its issues filed twice.
- **Rationale: Just before its push a run checks its pull request and logs its record.**
  Every run that pushes takes the same steps, a revision and a run that lost its claim included,
  because a push with no record leaves writes that nobody knows are owed. Where a phase two that lost its claim
  logged none, the artifact stayed at phase one, and the next approval built again on its commits. A
  revision with none lost the follow-up issues of its archive, and its message where it was
  killed. The cost is that a run that lost its claim cannot push while the state branch refuses
  writes; its message then says that nothing was published.
  The check comes first because a phase two can run for hours and a person can merge the approved
  specification meanwhile. Code pushed onto that branch would reach no base branch. A run that pushes
  nothing leaves the item to a new run on a fresh branch, at the cost of one more worker run.
  Rejected: accepting a second phase two after a lost claim; and moving the finished work to a new
  branch and pull request in the same run, which needs its own record, title and body for a case the
  next run already handles.
  Evidence: four of the five readers of the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found the re-run after a lost claim, the read before commit 1eeca9e3 found that no rule covered a merge while phase two runs, and the read before 57f54560 found the revision's lost issues; the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds a write dropped with `LostRecord` or `RecordFirst` switched off.
- **Rationale: A run record's commit has landed once its pull request held it.**
  A record is written before the push, so by itself it does not show that the push was made. Nor does
  the branch: a rebase takes a pushed commit off it, and a push just after a merge puts a commit on it that
  no base branch will get. The pull request's own head and its force-push events answer both. So a
  specification merged in the moment between a run's check and its push is still built on a
  fresh branch, and a rebase just after a kill still leaves the artifact past phase one.
  Rejected: reading the branch, which gets both cases wrong; and a row the run logs after its push,
  which a kill between the two leaves out.
  Evidence: on 2026-12-24 the `HeadRefForcePushedEvent` of [cli/cli#15337](https://github.com/cli/cli/pull/15337) named the head it replaced, and GitHub's compare API still answered how that head relates to its parent, though no branch held it, and [ninetails-io/gnucash-mcp#169](https://github.com/ninetails-io/gnucash-mcp/pull/169) kept its merged head while its branch went on 399 commits. On 2026-12-25, in a private repository, a commit pushed just after a merge or while GitHub was merging left the pull request's `headRefOid` at the merged head in ten tries of ten; a push to an open pull request showed there within 1.6 seconds in ten of ten; and a force push left an event naming the replaced head within 2.1 seconds in ten of ten. The model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) shows that both parts of the test are needed: with its switch `SeesForcePush` off, so that force-push events are not read, it finds a write dropped, and with `LandedTest` off, so that nothing checks whether the commit landed, it finds an issue filed for work no pull request holds.
- **Rationale: Unreviewed phase-two work stops the body promising a build.**
  A phase two pushes work with no review asked after a lost claim, and after an error
  spec-check's script reported in the change. Its commit puts the artifact past phase
  one, where no approval starts a phase two, so a body
  that still opens by promising one would have a person approve and wait for a build that never
  comes. The rest of the body still describes the specification
  truly, so it stays; a body describing the code would present unfinished work as finished.
  Evidence: the consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at b015abe8 found the body false after a lost claim, and the next read found it false after an error in the change too.
- **Rationale: A two-phase artifact is the Igor's own pull request on a two-phase role's item.**
  The pull request is recognised by holding a commit that a run record names. Every two-phase run that opens a pull
  request logs its commit before its push, and a one-phase run logs none, so the commit tells the two apart. A run killed between its push and
  its pull request leaves a commit that no pull request holds, so its record closes and the item starts
  again on a fresh branch.
  Rejected: recognising it by its author and branch alone. After a role changes from `one-phase`
  to `two-phase`, an open pull request of a one-phase run, which holds a finished implementation, would be
  mistaken for a specification, and an approval would start a phase two on it. Also rejected: a mark in the body,
  which a person can edit; and the branch's name in the record. That name holds words of the item's title, so a public state branch would
  show words of a private repository's issue. A one-phase run can also reuse the name of a deleted branch.
  A known limit: if the state branch is deleted, and not just unreadable, its run records are gone. The Igor
  then takes none of its open specifications for a two-phase artifact, so a review on one starts nothing,
  and an item whose specification was merged can get a second first run. That is accepted. A deleted state
  branch loses the Igor's other records too, and a second mark kept elsewhere, for this case alone, would have to be kept in step with the record on every run.
  Evidence: the same read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at b015abe8 found that an approval would build again on a one-phase run's pull request.
- **Rationale: A phase two that implements nothing hands off.**
  Whether phase two implemented anything is measured against the head it started on, so files a
  person pushed onto the branch, and merges of the base, do not count as its work. Its record
  names that head and no push, so the phase test does not count it, and the artifact stays at
  phase one.
  Rejected: measuring against the newest commit a phase-one run's record names, which counted a
  person's pushed files and base merges as implemented.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found base merges and a person's files counted as phase two's work.
- **Rationale: A resumed item passes the stop gate and the deferral gate.**
  At the deferral gate, one test decides for everything the Igor does on its own open pull request: only an unanswered handoff that
  this Igor posted after opening it holds the work (`work-triage`'s *Only a handoff made since the artifact opened holds work on it*). `item-comments` has the same
  test for bringing that pull request up to date. A handoff from before the pull request says why an earlier run
  stopped. Where a person had the item worked all the same with `igor run --claim`, whose claim answers no handoff,
  that old handoff would hold back a killed run's last writes. Another Igor's handoff says why that Igor
  stopped, and nothing about this one's work. A person who wants the work to wait says stop.
  Rejected: letting any unanswered handoff hold the work. That needs a second test beside the one for an update. An
  old handoff would then hold back a killed run's request for review, while a conflict on the same pull request was resolved.
  Evidence: at commit 7f7c7c33 of [adamstallard/igor#141](https://github.com/adamstallard/igor/pull/141), `catchUpStanding` lets an update through past a verdict, past a handoff from before the pull request and past one that another account posted, [src/answers.ts](https://github.com/adamstallard/igor/blob/7f7c7c33/src/answers.ts)
- **Rationale: A resume for a read and a late finish pass the item's gates.**
  At the deferral gate, an approval or a change request that a person with authority gives after a handoff answers it for good, unless it is dismissed (`work-triage`'s *A decisive review answers a handoff*).
  The review can start a run, and that run's push then makes the review out of date. A run killed after its push
  leaves its last writes to a late finish, which has to pass the deferral gate. If an out-of-date review no longer answered the handoff, the
  old handoff would hold those writes back until a person answered it again.
  Rejected: an answer that lasts only while the review is actionable.
  Evidence: a lost claim's message defers the item as a handoff does. The model `RunRecord.tla` has a review answer that message for good, and TLC finds that every record closes or waits for an answer to its message, [RunRecord.tla](https://github.com/adamstallard/igor/blob/329adb71/openspec/changes/follow-the-two-gate-workflow/model/RunRecord.tla)
- **Rationale: A resumed item gets no triage call.**
  Triage's model call decides whether an item is work the role should take. Once a person has
  approved the specification, or asked for the build or the revision, that is decided. After a
  crash, a second triage could refuse a build a person already asked for, so a process that takes over a dead process's claim on such a build makes no
  triage call for it either. The stop gate, the deferral gate and the
  lane still apply, because each can have changed since the approval.
  Rejected: triaging a crashed build again, as #242 has it for an item with no pull request open.
  Evidence: the consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) after 18b96110 found this rule and #242's adoption rule disagreeing about a phase two that died before its pull request opened.
- **Rationale: What is still written depends on the pull request.**
  One table serves the run and every later cycle, so a kill at any step changes who writes and not
  what is written. The archived tasks point at follow-up issues, and the work those carry outlives
  a merge, so a merge does not cancel their filing, even while a lost claim's message is
  unanswered: the person who merged has accepted the work. Nothing else a record lists matters once the
  branch is merged. A pull request closed unmerged was declined, so nothing more is written. After a
  lost claim on an open pull request the issues wait, because the person who answers may decline the
  work. A run killed before its pull request opened left nothing to finish, and starts over.
  Rejected: a rule for each kind of run and each kind of end, which left out revisions and drifted
  apart where the same case was stated twice; and dropping the issues of a merged pull request.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found the issues lost on a merge; the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) checks that every write a record lists is made, handed off, or has nothing left to be written on.
- **Rationale: Each write a run record lists is made once.**
  A write and its row are two steps, and a kill between them leaves a write with no row. So a late
  finish looks on the code host first. It does not touch the record of a run that is still at work. The run's work entry shows that, where a label would not: a run
  that lost its claim has no label on the item. The cost: the late finish of a killed `igor run` waits until
  that run's entry is too old.
  Rejected: accepting a handoff or a message posted twice after such a kill.
  Evidence: the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds a write made twice with `LooksFirst` or `SkipsLiveRun` switched off.
- **Rationale: No run starts on an item whose run record is open.**
  A late finish makes the writes of one record. A run started beside an open record would write a
  second, and a title, reply or issue of the first would be late or lost. The cost is that a review given while a write
  keeps failing waits for up to a day, after which the write is handed off.
  Rejected: finishing only the newest record, which leaves the older one open for good; and finishing
  several, where an older title or body could replace a newer one.
  Evidence: the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds a record that never closes with `OneRecord` switched off.
- **Rationale: `igor run --claim` closes a record that owes nothing.**
  A person who names an item to `igor run --claim` has decided that it is worked, and a deferral does not hold
  the run back. Sometimes the one thing that keeps a record open is that nobody has answered a lost claim's message. Such a record has no write
  left, so it does not hold the run back either. The run closes it, because an
  item has one open record at a time. Where a write is still owed, such as a follow-up issue, the run refuses: closing the record
  would drop that write.
  Rejected: refusing every named item whose record is open, which makes a person answer a message though no write depends on the answer; and
  letting every named run go ahead, which drops the writes still owed.
  Evidence: the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds a write dropped with `NamedRefuses` switched off.
- **Rationale: A late finish writes in fixed words.**
  A run record names the writes a run owes and holds none of their texts, so it is the same on a
  public state branch and a private one, whatever the run read. The words a killed run meant to post
  die with its process. What a reader needs from them is kept: the pull request stops calling itself a
  specification, links its item, and says which commit to read; each review is answered; each reviewer
  is asked; and a follow-up issue takes its title and task from the archived `tasks.md`, which the push
  carried. What is given up is the run's own account of its work, where the run is killed in the seconds between
  its push and its last write, or where the code host refuses a write for as long as the run lasts.
  A text in the record would have to pass every rule on what the state branch may hold. #220 has a
  record written without its content where the store is public and the repository is not, or where a
  visibility read goes unanswered, and #216 adds answers more private than either. Each such run would
  need its writes marked as withheld and left to a person, a second way for a late finish to end.
  Rejected: a record that holds the texts, since it needs that second way to end; and a model call that writes them anew from the
  pull request, which needs a seat, a claim and a triage exception, and can itself be killed or refused.
  Evidence: the consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 944f960c found that the record as it then was would write a private repository's text to a public state branch until #216 archives, against #220's [*Nothing from a private repository is written to a public state branch*](https://github.com/adamstallard/igor/blob/80e8d72907fb5d245a1e155953509d15ff44d620/openspec/changes/visibility-guard/specs/visibility-guard/spec.md), whose *What a run's content is* says that structured fields are not content.
- **Rationale: A left claim waits for its item's late finish.**
  A run killed after its push leaves its claim standing. #242 gives such a claim back once the process
  that takes over has brought the item's pull request up to date, and a pull request that no longer
  merges needs a run for that, while no run starts beside an open record. So a late finish that waited
  for the claim would wait for the catch-up, which waits for the late finish.
  Where a gate holds the late finish back, the claim is given back before the late finish, since waiting for the gate
  would keep the item claimed for as long as the gate holds.
  Rejected: making a late finish hold a claim, whether a new one or the one the dead process left. A late finish starts
  no worker, and some of its writes fall due while another party holds the item: a run that lost its claim can
  still owe its follow-up issues after its pull request merged.
  Evidence: the consistency read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 944f960c found the claim, the catch-up and the late finish each waiting for another; the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds a record that never closes with `PassesLeftClaim` switched off.
- **Rationale: The read of the log before the push can end the run.**
  #228 has a run read the log before each write that publishes, and hand off without publishing where
  the read fails. Before the push nothing is on the code host, so the run ends as a condition's stop
  ends it. After the push the record already names what is left, so the same handoff is posted and a late
  finish does the rest.
  Rejected: counting a failed read as an unfinished end, since #228 has such a run count neither as a
  failure nor as a success.
  Evidence: #228's [*A failed read before a publishing write ends the run*](https://github.com/adamstallard/igor/blob/e63487b6167d43e4a4e543f4b8e4bfb77c454caf/openspec/changes/probe-claim/specs/stuck-conditions/spec.md) at commit e63487b6.
- **Rationale: What cannot be written is handed off.**
  A late finish comes before any run on its artifact, so a write that fails every cycle would
  stop work there with no bound. After a day a person is told in fixed words which writes are left, and
  where those words cannot be posted either, as on a locked pull request, the cycle's report names
  them after one day more.
  #173's breaker counting the failures, which issue #155 asks for, is a further bound that this change
  does not rely on.
  Rejected: retrying without a limit until #173 archives.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found a `createIssue` failing on every cycle with nothing to stop it; the model `RunRecord.tla` of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) finds a write dropped with `HandsOff` switched off.
- **Rationale: Work pushed for a mention is done for it.**
  The work is on the pull request, which the code host links from the item. So a second run would only spend
  money to do it again, and what is missing is one comment. The drawback is that where the comment cannot be
  posted for a day, the person gets no direct reply, and only the late finish's handoff, or the cycle's report, says so. Where the pull
  request is merged or closed before the reply, nothing more is said, since the merge or the close shows there.
  Rejected: letting the mention wait after the push, as #257's table has it for a killed run, which repeats
  finished work; and marking it unanswerable at the first failed reply, which gives up on a comment that a
  later cycle can usually post.
  Evidence: at commit 73819abc, [What cannot be written is handed off](https://github.com/adamstallard/igor/blob/73819abcb63052777c76520db3b019a8f5598ded/openspec/changes/follow-the-two-gate-workflow/specs/two-phase-workflow/spec.md) had
  a late finish try a failed reply for a day, while #257's table marked the mention unanswerable at once or had a new run do the work again.
- **Rationale: A two-phase run records each model step's cost as the step ends.**
  `seat-budget` charges spend to the seat and the window it was spent in, and the gate admits a
  run's later steps against what is already recorded. A row per step, written as the step ends with its own seat and time, lets spend be
  charged and the gate see it at once; a kill loses only the step under way.
  Rejected: one write of the run's cost as it ends, which charges every step to one seat and
  time, leaves the gate blind to the run's spend while it goes on, and loses a killed run's
  spend.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 9500b15b found that `main`'s `recordExecution` writes one row with one seat, stamped as it is written.
- **Rationale: A run's outcome row names its first step's seat, and a condition row its own step's.**
  The outcome row names the seat the gate admitted the run on, while a condition row about a
  seat names the seat its step ran on, since `stuck-conditions` counts a seat's occurrences from
  rows that name that seat.
  Rejected: naming in the outcome row the seat of the run's last step, which moves with every
  wait; and naming the first worker's seat in a condition row, which would record a read's
  credential failure on a seat other than the failing one, so that seat's condition never opens.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 7ad5939c found no rule for which seat the outcome row names once steps run on several seats, and the read at 971a78a7 found that `main`'s `observes` (`src/conditions.ts`) counts a row toward a seat's condition only where the row names that seat.
- **Rationale: The archive step is budgeted and confined to `openspec/`.**
  The archive step is a model run, so it spends like one, and the gate admits it as *A call admitted
  with the run before it may spend into the reserve* says. Its worker is asked only to write the follow-up file and archive
  the change. A path it changes outside `openspec/` is one that phase two's worker did not
  write, so the step's result is refused.
    Rejected: publishing with the change unarchived where the gate refuses the step, since the refusal
  says nothing about the change. A step that ran and whose result fails its checks does leave the
  change published open, with the reason in the body, since that reason is about the change.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 7ad5939c found no rule for an archive step that the gate refuses, and the read at 971a78a7 found a reserve refusing the archive step after the fix round had spent into it.
- **Rationale: A step the gate still refuses costs the run and not the item.**
  Where a seat still refuses a step's call after the run's wait for a cause that needs no
  person, such as a window spent until it resets, the run ends without publishing and a later
  cycle takes the item once that cause clears.
  Rejected: handing the item back and deferring it until a person answers, though no person is
  needed.
  Evidence: at commit [9594a11b](https://github.com/adamstallard/igor/pull/150/commits/9594a11b) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A run whose text its step refuses has failed before it published* has a run whose step "cannot be run" push nothing and its item deferred, and at that commit a step the gate refused counted as one that cannot be run.
- **Rationale: A call admitted with the run before it may spend into the reserve.**
  A refused fix round discards its read, and the run, or its start-over, makes the read again,
  so a seat that admits a read and then refuses the fix round spends a read on every try and
  never finishes one. Likewise, a step that runs after the worker and before the push makes
  model calls of its own, and a gate that admitted the worker and then refuses the step leaves
  finished work that cannot be published, so a later cycle runs the whole worker again to get
  back to the same step. The gate therefore admits such a call on any seat with headroom, as it does any call, and where
  there is none, on the seat of the model run before it (for the read after a fix round,
  the seat of the read before that fix round). There the call can spend into the reserve and past the role's `budget_share`. The archive step and the read after
  the archive are admitted the same way, so a reserve the fix round spent into does not then
  refuse them and throw the run's finished work away. The gate still refuses a call on a seat
  at 100% of a window, since it treats such a seat as spent until its window resets or a newer
  measurement of the seat's usage shows room.
  Rejected: leaving the repeated reads, and letting the gate refuse one of these calls as it refuses
  any other, which repeats the worker's run.
  Evidence: at commit [bd6239e6](https://github.com/adamstallard/igor/pull/150/commits/bd6239e6) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A read the budget does not admit waits, with nothing posted* has the loop "discard the attempt, with any edit the fix round made" where the gate refuses a fix round.
  Evidence: at commit [9594a11b](https://github.com/adamstallard/igor/pull/150/commits/9594a11b) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A run whose text its step refuses has failed before it published* has a run whose step "cannot be run" push nothing, and at that commit a step the gate refused counted as one that cannot be run.
