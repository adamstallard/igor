# two-phase-workflow: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An approval counts on a draft and with the item untouched.**
  GitHub accepts an approving review on a draft pull request, so a phase-one pull request can be approved while it is a draft. Every pull request of a role that
  may open only drafts is one, and a role that allows only `draft-pr` can use the workflow. This entry is evidence for the
  draft half of the requirement only.
  Evidence: on 2026-10-04, in `adamstallard/igor-throwaway-tests`, the App `igor-generalist` opened draft pull request #10; a person's `POST /pulls/10/reviews` with `event=APPROVE` returned `state: APPROVED`, and read back as the App, REST gave one review by a `User` with state `APPROVED` while GraphQL gave `isDraft: true` and `reviewDecision: APPROVED`, [adamstallard/igor-throwaway-tests#10](https://github.com/adamstallard/igor-throwaway-tests/pull/10)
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
  Evidence: on 2026-12-05, issue #24 stayed open after pull request #25, whose body holds the line `Answers #24`, merged; the issue has no `ClosedEvent`, the pull request's `closingIssuesReferences` was empty before the merge, and the reference made a `CrossReferencedEvent` with `willCloseTarget: false`, [adamstallard/igor-throwaway-tests#25](https://github.com/adamstallard/igor-throwaway-tests/pull/25)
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
- **Rationale: A spec pull request merged with its approval is built unasked.**
  The two-phase workflow ends phase one when a person approves the spec, and lets the spec's
  pull request merge before its code as an exception, for which it names no second approval.
  An approval from a person with authority that was current and unanswered at the merge is the
  same go signal that would have started phase two had the artifact stayed open. A question
  would ask for a go that such a person already gave.
  Evidence: the spec-check skill's `SKILL.md` says, under *The two-phase workflow*, "Merging the spec's pull request before its code, which leaves the base branch with a spec its code does not meet yet, is an exception; the archive still goes in the pull request that completes the code", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#the-two-phase-workflow)
- **Rationale: A decision record counts as a path under the specification path.**
  The spec-check skill keeps a capability's decision record outside `openspec/changes/`, and
  has the pull request that proposes a spec edit that record. A phase one confined to
  `openspec/changes/` alone would drop every such edit. And where a person
  pushed such an edit onto a spec pull request, the loop would list the record as a file
  outside the specification and answer an approval with a reply and no build. So a decision
  record counts as part of the specification.
  Evidence: the spec-check skill's `SKILL.md` says, under *Decision records*, "The record is at `openspec/specs/<capability>/decisions.md`" and "Edit it in the pull request. A pull request that adds or changes decision records (for capabilities it concerns) makes each open change with a delta spec for those capabilities due for a consistency read before review", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#decision-records)
- **Rationale: Work a change leaves undone becomes an issue before the archive.**
  An archived change is no longer listed among the open changes, so a task left unticked in it
  reminds nobody. Filing each such task as an issue, and ticking the task with a pointer to
  that issue, keeps the work where it will be found.
  Evidence: `AGENTS.md` says "Work that outlives a change becomes an issue before the change is archived" and "File it, then tick the task with a pointer to the issue", [AGENTS.md](../../../AGENTS.md)
- **Rationale: A review stays current through merges of the base and is answered only by name.**
  The loop can tell a merge of the base that needed no conflict resolved from one that did, so
  a clean catch-up with the base need not cost the reviewer a second approval. This entry is
  evidence for the merge half of the requirement only.
  Evidence: on 2026-12-05, with git 2.56.0, in a repository made for the test and since deleted, so that the result is checked by repeating the steps given here, `git merge-tree --write-tree <parent 1> <parent 2>` gave the merge commit's own tree for a clean merge, and a different tree for a merge whose conflict a person had resolved. The repository held two files: one branch changed line 2 of the first, `main` changed the second and was merged cleanly, then `main` changed line 2 of the first and was merged with the conflict resolved by hand, [git-merge-tree](https://git-scm.com/docs/git-merge-tree)
- **Rationale: A revision after the archive says that no read covers it.**
  spec-check's script names what is due a read: an open change, or a decision record. After
  the archive there is no open change, so the script never names an edited capability's spec,
  and nothing would start a read of it.
  Evidence: on 2026-12-05, on the branch of pull request #150, a read of the change `follow-the-two-gate-workflow` was recorded and `openspec archive` then run, which wrote that change's requirements into the specs of eight capabilities; `spec_check.py sign --read subagent` on that tree printed a value naming `openspec/specs/two-phase-workflow/decisions.md` and none of those specs, and the skill's `SKILL.md` says of that command "it names them, or says `no read due`", [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A read follows the archive wherever spec-check's script reports one due.**
  A read recorded before the archive names the change. The archive removes the change. The
  script then asks, for each decision record the branch edits, whether a read was recorded
  under that record's own path, finds none, and reports the record unread. The spec-check
  skill's CI check on a pull request runs the same script, so a pull request that carries an
  archive, on a branch that edits a decision record, would fail that check without a second
  read.
  Evidence: the same run on 2026-12-05 as in the entry above: after a recorded read and then `openspec archive`, the script's value named `openspec/specs/two-phase-workflow/decisions.md` as still to be read, [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A two-phase run holds what a flagged run would withhold until it ends.**
  A two-phase run goes on past its first worker to a read, a fix round and, at phase two, an
  archive step, and any of them can flag the run: #216 flags a run whose worker met a sensitive question, and a flagged run withholds its transcript and any excerpt of its work. #216's rules for a flagged run cover the
  whole execution, so a flag in the fix round must still keep the first worker's transcript,
  the paths left out of the commit and the read's report unwritten, and the pull request's
  body free of excerpts. A run that had already written them could not meet that. So the run
  keeps them in a store no reader of the code host or the state branch sees, writes them only
  as it ends unflagged, and opens its pull request only then. A later cycle resumes a run only
  from that store, and a run whose writes it lost is started over (*A run cut short starts
  over*), since nothing published can stand in for them.
  #188's action log is held with them. #188 writes a log
  for every run that started the worker, and a log written at the push would therefore publish
  the first worker's commands and output before a fix round could flag the run.
  ([#188's rule at commit f521f166](https://github.com/adamstallard/igor/blob/f521f166311d3f9f2264343e4a33330816f90814/openspec/changes/keep-action-log/specs/task-execution/spec.md#L3-L8)).
  Rejected: judging the flag per phase, which lets a later phase's flag leave the earlier
  phase's transcript published; and recording the gap as a known limit, which leaves a flagged
  run's first transcript on the state branch.
  Evidence: [#216's design at commit 833203e8](https://github.com/adamstallard/igor/blob/833203e8c3672266becb68b59b0f484495bed4a6/openspec/changes/lore-search/design.md) lists, under its decisions for a person, that a two-phase run flagged in its fix round has already written its first worker's transcript, the left-out paths and the read's report, and opened its pull request with a body.
- **Rationale: A review that a run's own commit ended is requested again.**
  A cycle finishes a cut-short run before it acts on a review that arrived meanwhile. At
  phase two the finish can add the archive's commit. Any commit but a merge of the base ends
  a review submitted before it, so a change request would start no revision and nobody
  would know. The same holds for a review submitted between any run's push and the commit
  that records its read. The loop asks the reviewer again
  and says why, as it does for an approval that a read's commit ended.
  Rejected: skipping the archive step where a review arrived, which leaves the change
  unarchived for another round; and acting on the review first, where the revision's run would also have to take the
  steps the cut-short run left undone.
  Evidence: the same read on 2026-12-05 found that the archive commit of a finishing cycle lands after a review submitted meanwhile, and that the change's own rule on when a review is current then leaves a change request that starts no revision ([adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the same unpublished report). TLC then found the wider case on the model `TwoPhaseFinish.tla` of that change: with the rule limited to a finishing cycle's archive commit, the invariant `ReviewAnsweredOrAskedAgain` fails for a review submitted between a push and the read's commit, with no kill.
- **Rationale: A run that cannot write its transcript or its record does not push.**
  The record is what lets a later cycle finish a killed run or start it over, so pushed work
  without one can be left with no reply and no review request. The transcript is put in
  the held store first, and a later cycle needs both it and the record to finish the run, so a
  run whose transcript cannot be stored pushes nothing either. Where the record's write was
  refused outright, the run has failed before it published, so the Igor posts the handoff of
  such a run; after the other two failures, a transcript the held store refuses and a record
  write that fails after its last try, it posts the handoff saying the item will be tried
  again, and defers nothing. A held-store write is
  made once and defers nothing; its failure is an occurrence of the state-directory condition
  (`stuck-conditions`' *A failed write to the held store is an occurrence on its instance*);
  a state-branch write that lost a race or met no answer is made again before it counts as failed.
  Where the state branch refused the write
  outright, *An item whose run could not write its record is deferred* keeps the worker
  from running again until the handoff is answered.
  Rejected: pushing without a record, which lets a run publish while the state branch
  cannot be written, and leaves its pushed work with no reply and no review request if
  the run is then killed; for a write the branch refused outright, posting the handoff and keeping the item a
  candidate, which runs the whole worker again after each restart and in each other
  process while the state branch refuses writes; and
  releasing the item in silence, which `graceful-handoff` forbids.
  Evidence: in the change's model, `model/negative/NoStopOnFailedRecord.cfg` lets a run push after its record's write failed, and TLC finds `PushedWorkIsFinished` violated: a kill after that push leaves work no later cycle finishes.
- **Rationale: A read's report is kept in the held store.**
  A cycle that finishes a run makes no read, and the worker's transcript holds nothing of
  the read. The read's findings and counts, which a body must hold, come from the read's
  own report, kept in the held store with the transcript.
  Rejected: running the read again, which spends a model call on a read already recorded;
  and a body that only says the findings are not shown, which stays as the fallback where
  the report cannot be read.
  Evidence: at commit 800e3792 the change had a later cycle write the body "as an unbroken run does" and make no read, and named no place it could take the read's findings from; [`design.md` at commit 800e3792](https://github.com/adamstallard/igor/blob/800e37929fc8e414da960031a49bd047cf2756bb/openspec/changes/follow-the-two-gate-workflow/design.md) records the case.
- **Rationale: The steps that follow a mention's run are answering too.**
  A mention started them, so the bounds on what answering mentions may spend cover them,
  up to the entry that closes the run's record.
  Rejected: counting only the mention's own run, which lets a mention spend past its bound
  through the read, the fix round and the archive step.
  Evidence: at commit 800e3792 the change's requirements on the read named the budget gate and no bound of `directed-interaction`'s, so a read after a mention's run was refused by neither `conversation_share` nor `requester_share`; [`design.md` at commit 800e3792](https://github.com/adamstallard/igor/blob/800e37929fc8e414da960031a49bd047cf2756bb/openspec/changes/follow-the-two-gate-workflow/design.md) records the case.
- **Rationale: A mention whose read waits for a share is told that it waits.**
  `directed-interaction` tells a mention that waits for `conversation_share` or
  `requester_share` that its answer waits. A mention whose run has pushed and whose read then waits is waiting in
  the same way, so it gets the same reply, under the same conditions but one. A reply posted before the
  run's push does not count as already given: the person has since seen an edit pushed,
  and would otherwise hear nothing of the new wait. The wait is silent
  only where `directed-interaction` is silent too, as for a role at its `budget_share`.
  Rejected: a silent wait, which is an exception to `directed-interaction` and leaves a
  person without a word for as long as the bound takes to free; and replying
  first and reading later, where the reply describes work no read has covered.
  Evidence: `directed-interaction`'s requirement *One requester's answers are bounded by spend*, in [adamstallard/igor#140](https://github.com/adamstallard/igor/pull/140), says that a mention left unanswered because its requester's part is spent "SHALL get the reply" that *A mention waiting for the conversation share is told so* gives.
- **Rationale: Text that must pass a step is passed before the push and stored.**
  A change can add a step that a role's words must pass before they are published, as pull
  request #153 proposes for signing. Such a step can need files the worker left, as #153's does,
  and a cycle that finishes a run later has the transcript alone. The run therefore
  passes its description and its reply through the step before its push, and stores the
  result. The later cycle checks the
  stored texts and publishes them, with no model call and so no further place to wait.
  Rejected: the later cycle running the step on the transcript's words, which puts model
  calls, and so places to wait, into every finish (#153's step makes several for each
  text) and cannot work where the step needs files the worker left; always giving a run finished later a line in place of its text, which loses the
  worker's words after every wait for budget; and publishing the transcript's words as
  quoted text that skips the step, which shows readers text that the role's own rule
  keeps unpublished until it has passed.
  Evidence: in [adamstallard/igor#153](https://github.com/adamstallard/igor/pull/153) at commit 140c50b8, `signed-publishing` has its step write the text from a goals file in the worker's outbox and says the code "SHALL count a missing or empty goals file as a failed attempt"; a later cycle has no outbox.
- **Rationale: A stored text that is missing or fails its check is replaced by a line.**
  A text that had to pass a step is never published without it, so where the stored text
  cannot be used the cycle writes a line saying so, for that text alone, and still
  requests review. Where an open stuck condition says that something the check needs is broken, such as a
  tool it runs, the finish does not try the check. It writes the line and does not wait:
  the pushed work then gets its review request, as it does where such a condition makes
  the finish leave out its archive step.
  Rejected: the finish waiting for the condition to clear, which holds back the review
  request for work already pushed.
  Evidence: the requirement *A finish leaves out what an open condition says is broken*, which the change `follow-the-two-gate-workflow` adds to `stuck-conditions` for a worker that cannot be spawned and a script that cannot run, has a finish go on to its review request without its archive step; this entry applies the same reasoning to the check of a stored text.
- **Rationale: The worker's work is pushed before its read.**
  The work is pushed before its read, so that a later cycle can run a read that waited for
  budget on the commit the record names. The pull request opens only as the run ends, after the
  read, because its opening is one of the writes a flagged run withholds (*A two-phase run
  holds what a flagged run would withhold until it ends*). No reviewer therefore sees it before
  its read, and the role's `allow` alone decides whether it opens ready or as a draft.
  Rejected: opening a draft at the push and marking it ready after the read, which publishes
  the pull request's body before the run knows whether it is flagged.
  Evidence: [#216's design at commit 833203e8](https://github.com/adamstallard/igor/blob/833203e8c3672266becb68b59b0f484495bed4a6/openspec/changes/lore-search/design.md) lists the pull request's opening body among what a two-phase run flagged in its fix round has already published.
- **Rationale: A specification that holds other paths is still a specification.**
  The phase is read from the line the loop writes in the commit message of its phase-two
  worker's commit. A
  specification onto which a person pushed other files carries no such line, so it is
  still at phase one, and an approval of it is noticed and answered with a reply that
  names the files. No event on it goes unanswered.
  Rejected: the changed files deciding the phase, under which an approval of such a pull
  request started nothing and nobody was told; and refusing all work on it until the files
  are removed.
  Evidence: a consistency read of the change `follow-the-two-gate-workflow` in [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) found that, with the files deciding, an approval of a specification holding a person's other file started no build and drew no reply; the read's report is not published.
- **Rationale: An item whose run could not write its record is deferred.**
  `work-triage` defers a handed-back item only where the failure was the item's. Where
  the cause is the Igor's own setup, it leaves the item a candidate, and a state branch
  that refuses writes is such a cause. Left a candidate, the item would have its whole
  worker run again after each restart and in each other process, so this requirement
  defers the item in its own words, where `work-triage` would not. The item is deferred
  only where the handoff was posted, so that no item waits for an answer to a message
  nobody received.
  Rejected: leaving the item a candidate, for the repeated runs described.
  Evidence: `work-triage` in force says that a handed-back item "SHALL NOT be suppressed where the cause was a fact about the Igor rather than the item" ([`openspec/specs/work-triage/spec.md`](../work-triage/spec.md)).
- **Rationale: A deferral that cannot be written is kept in memory.**
  The record of a deferral is a file on the branch that refused the run's record, so the
  process keeps the record in memory when that write is refused too.
  Memory is lost at a restart and is not shared, so a restarted process, or another
  process of the role, can run the item once more before it defers it too: one repeated run for each
  restart and each other process, until the record can be written. A single cycle run
  by hand is a new process each time and so repeats the run each time; the person who
  started it sees the failure.
  Rejected: finding the hold from the handoff comment on the item. That would
  survive a restart, but triage would then have to read every candidate's comments for
  such a handoff. The loop does find one hold that way, its own question on a merged
  specification, but it looks for that on the one pull request concerned.
  Evidence: `src/deferred.ts` at commit 7d969cd6 writes the deferral record to `deferred.json` on the state branch.
- **Rationale: A mention whose read waits for a seat is told when one returns.**
  `directed-interaction` tells a mention that waits for a seat the hour a seat is back. A
  mention whose run has pushed and whose read waits for a seat is waiting in the same
  way, so it gets the same reply.
  Rejected: a silent wait, which leaves the person without a word until a usage window
  resets.
  Evidence: `directed-interaction`'s requirement *A mention waiting for a seat is told when one returns*, in [adamstallard/igor#140](https://github.com/adamstallard/igor/pull/140), has the mentions source "reply, linking it, with the earliest hour a seat is back".
- **Rationale: A run whose text its step refuses has failed before it published.**
  The step runs before the push so that its texts can be stored with the record. Where it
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
  A refused fix round discards its read, and a later cycle makes the read again against
  the same bound. Where the read alone uses up a requester's part of a usage window, each
  window would admit the read and refuse the fix round, and the mention would never be
  answered. One admission therefore covers the read, its fix round and the read that follows the
  fix round, and a bound can be overrun by the fix round and that second read.
  Rejected: asking the bound again before the fix round, for the starvation described.
  Evidence: at commit [0cc5923a](https://github.com/adamstallard/igor/pull/150/commits/0cc5923a) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A read the budget does not admit waits, with nothing posted* has the loop "discard the attempt, with any edit the fix round made" where a fix round is refused, and `design.md` there describes the repetition that follows.
- **Rationale: A refused state-branch write stops the role's new runs.**
  A state branch that refuses a record will refuse the next item's too, and each refusal
  comes only after a worker's whole run. No stuck condition can open for it, since
  conditions are rebuilt from the execution log, which is the thing that cannot be
  written. The process therefore stops the role's new runs itself, in memory, says so in
  the summary it logs for each cycle, and lifts the stop when the write it tries each
  cycle lands. Any write of this capability's that the branch refuses outright sets the
  stop, an entry that closes a record included, since the next item's record would meet
  the same refusal.
  Rejected: deferring item by item alone, which costs a worker's run for every item; and
  reporting the failure in that summary without stopping, which spends those runs
  all the same.
  Evidence: `stuck-conditions` in force says "A condition SHALL be rebuilt from the execution log on the state branch, with no condition state stored apart from that log" ([`openspec/specs/stuck-conditions/spec.md`](../stuck-conditions/spec.md)).
- **Rationale: A transcript the held store refuses, or a record write that failed after its last try, defers nothing.**
  A lost race, a server error and a rate limit end by themselves, and no answer from a
  person cures any of them. Such a failure costs the run and leaves the item a candidate.
  The handoff is still posted, since `graceful-handoff` lets no claimed item be released
  in silence, and it says the item will be tried again. A failure that lasts, such as a long rate
  limit, costs worker runs on each cycle until it ends. That cost is accepted, where a
  refused write's is not, because such a failure ends without a person, so its length
  bounds the runs it costs. No
  person's answer shortens such a failure, so a deferral would only outlast it. Only a write the
  state branch refuses for another reason, such as a permission, defers the item.
  Rejected: deferring after any failed write, which leaves an item waiting for a person
  who has nothing to fix.
  Evidence: the decision record of `work-discovery` in [adamstallard/igor#106](https://github.com/adamstallard/igor/pull/106) at commit 0d246977 says that "a write to the state branch conflicts on that branch's ref whichever path it writes", so every writer to that branch can cost the record's write a race.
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
- **Rationale: A read that a seat admits is admitted with its fix round.**
  A refused fix round discards its read, and a later cycle makes the read again. A seat
  that admits a read and then refuses the fix round therefore spends a read on every try
  and never finishes one. The gate admits the read, its fix round and the read after it
  together, as a mention's two shares do once they admit a read. Another seat with
  headroom takes the fix round and the second read where there is one; otherwise the
  read's seat does, and those two calls can spend into the reserve `seat-budget` keeps
  on it and past the role's `budget_share`. A seat at 100% of a window still refuses, since the
  gate treats such a seat as spent until its window resets.
  Rejected: resuming at the fix round on a later cycle, which needs a third kind of
  resume and a test that nothing moved on the branch since the read; and leaving the
  repeated reads.
  Evidence: at commit [bd6239e6](https://github.com/adamstallard/igor/pull/150/commits/bd6239e6) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A read the budget does not admit waits, with nothing posted* has the loop "discard the attempt, with any edit the fix round made" where the gate refuses a fix round.
- **Rationale: A step's calls are admitted with the worker's run.**
  A step that runs after the worker and before the push makes model calls of its own. A
  gate that admitted the worker and then refuses the step leaves finished work that
  cannot be published, and a later cycle has to run the whole worker again to get back
  to the same step. The gate therefore admits the step's calls with the worker's run, on
  another seat with headroom where there is one and on the worker's seat otherwise,
  on which those calls can spend into the reserve and past the role's `budget_share`. The rule covers every model call between the worker's end and the push,
  the signing of a commit included. A seat at 100% of a window still refuses,
  since the gate treats such a seat as spent until its window resets. That refusal ends when the window resets,
  so *A step the gate still refuses costs the run and not the item* has it cost the
  run and defer nothing.
  Rejected: letting the gate refuse the step as it refuses any call, for the repeated
  worker runs described. Also rejected, for a seat that still refuses: handing the item back and
  deferring it until a person answers, though no person is needed; and, for the item's
  worker, pushing nothing with no handoff, which `graceful-handoff` forbids for a claimed item.
  Evidence: at commit [9594a11b](https://github.com/adamstallard/igor/pull/150/commits/9594a11b) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A run whose text its step refuses has failed before it published* has a run whose step "cannot be run" push nothing and its item deferred, and a step the gate refuses was such a step.
- **Rationale: A role stopped by a refused write is paused for its mentions.**
  A person who mentions the Igor is waiting for an answer, and a stop kept in one
  process's memory shows nowhere they can look. `directed-interaction` holds back the
  mentions of a role that any rule in force keeps from new runs, replies once that the
  role is paused with the cause the rule gives, and does not count that reply as an
  answer. The requirement gives the cause for this capability's stop: what refuses, and
  that the answer follows the fix.
  Rejected: holding the mention back in silence, with the process's log as the only
  notice; and answering it all the same, which starts a run whose record the state
  branch refuses.
  Evidence: [adamstallard/igor#140](https://github.com/adamstallard/igor/pull/140) at commit e6db693f has, in *A mention waiting while its role is paused is told so*, "Where a rule in force other than a spent seat or `budget_share` stops the role's new runs" and "It SHALL reply once, linking the mention, that the role is paused, with the cause where the rule gives one".
- **Rationale: Phase one keeps worker-user's stops on a path it drops.**
  Phase one sets aside the rules that would refuse a run over a path it does not carry, since
  it publishes only the specification. #175's stops on a changed path are kept: a path beneath
  a link or with more than one hard link, a nested repository with working content, and a file
  the Igor cannot read. Three of them, the link, hard-link and nested-repository stops, are
  security stops, which keep the Igor from reading through, or running, what the worker
  controls. The fourth, the unreadable file, is kept with them so that a phase-one run stops
  wherever any other run stops on a path the worker left: #175 applies all four to every
  changed path, and a phase-one run that holds its claim is stopped by the four wherever a run of any other kind that holds its claim is. A phase-one run never commits a
  path phase one drops. After a lost claim an unreadable file stops no run, phase-one or other: under #120's rules for a lost claim, the run leaves it out and names it in the message it posts on finding its claim lost, because #120 refuses an unreadable path only for a run that holds its claim; this is an exception to #175's scenario *A file the worker made unreadable is not dropped*, whose line that no artifact is published without the file assumes a held claim.
  Rejected: dropping the path and publishing, which reads nothing from it but would make a
  phase-one run the one kind of run that publishes past those stops.
  Evidence: [#175's *The Igor reads no file on the worker's behalf through a link*](https://github.com/adamstallard/igor/blob/99ba4cf662f95efe49755544337acc25cbbb2e94/openspec/changes/worker-user/specs/task-execution/spec.md#L209-L271) at commit 99ba4cf6 says "A changed path beneath a link, or with more than one hard link, SHALL stop the run", and its scenario *A file the worker made unreadable is not dropped* stops the run on a file the Igor cannot read
  Evidence: [#175's *Nothing the worker writes is executed by the Igor*](https://github.com/adamstallard/igor/blob/99ba4cf662f95efe49755544337acc25cbbb2e94/openspec/changes/worker-user/specs/task-execution/spec.md#L160-L208) at commit 99ba4cf6 says "A changed nested repository with working content SHALL stop the run, naming it"
  Evidence: [#120's *A path execution cannot read is never silently omitted*](https://github.com/adamstallard/igor/blob/e76bfbeb6c85472f228f954bdc7f8f35bb273cd3/openspec/changes/rename-arrives-whole/specs/task-execution/spec.md#L3-L9) at commit e76bfbeb says a run with an unreadable path "SHALL publish nothing for that run ... and SHALL hand the item off naming the path. Where the claim was lost, the loss rules SHALL govern, their message naming the path"
- **Rationale: A first run starts a fresh branch where an unopened branch cannot be finished.**
  A flagged run that lost its claim, which closes its record, opens no pull request, but its
  commit is already on the pushed branch. A person's release of the item #216 holds lets work on
  the item go on; it publishes nothing the flagged run made. A first run built on that branch
  would publish the flagged commit in its pull request, so the next first run starts from the
  base. Where the held store keeps nothing for a first run, nothing shows that the run was unflagged,
  so its start-over starts from the base too. The old branch is named in the cycle report and kept, since it holds work a person may still want, once a flagged run's item is released or when reviewing a started-over run.
  Rejected: building on the old branch, which publishes the flagged commit; and deleting it,
  which destroys that work with nobody having seen it.
  Evidence: in [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit 5cc97b43, the spec left a flagged first run that lost its claim with its commit on a pushed branch that no rule would open, finish or delete.
- **Rationale: A role that may open only drafts hands off where the host offers none.**
  The handoff closes the run's record and names the pushed branch, as the follow-up file's
  handoff does. An unopened branch whose record stays open counts as an open artifact, so the
  finish would try the refused draft every cycle; with the record closed, the item is picked up
  fresh once the cure is in, on a fresh branch (*A first run starts a fresh branch where an
  unopened branch cannot be finished*).
  Rejected: leaving the record open for a finish to open the pull request after the cure, which
  retries the draft, and posts a handoff, on every cycle until then.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit d153540c found that nothing closed such a run's record.
- **Rationale: A follow-up file's handoff ends the run as its pull request allows.**
  With no pull request open, the handoff closes the record, as the drafts handoff does, since an
  unopened branch with an open record would block the item. With one open, the run's pushed
  work is already under review there, so the run goes on as after a refused archive step: the
  title, the body and the review request still follow, and the record closes as any run's does.
  Rejected: closing the record with a pull request open, which leaves its title and body
  unwritten and asks no reviewer to look at the pushed work.
  Evidence: the consistency review of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit a33d761e, split among five readers, found that the handoff closed the record on an open pull request and no finish then ran.
- **Rationale: A step ended by a removed seat file waits for a seat.**
  A removed seat file ends the step running on it, as #171's *A removed seat file always takes
  effect* requires of every worker, while the Igor itself keeps running; each model step counts
  as a worker there. #171's handoff for it defers nothing, since a seat the role still draws on, not a
  person's answer, ends the wait. The run's pushed work and
  held entry are intact, so the run waits as a stopped step does and resumes on a seat the role
  still draws on. It is no kill of the run's process, which lives and posts #171's handoff. #216 flags the run,
  since its step ended before its completed report.
  Rejected: counting it as a kill, which posts nothing, and leaves #171's handoff unposted.
  Evidence: [#171's seat-budget spec at commit 5b83ea47](https://github.com/adamstallard/igor/blob/5b83ea47/openspec/changes/seat-files/specs/seat-budget/spec.md) ends every worker using a removed seat and hands off its item.
- **Rationale: Each cycle's configuration governs that cycle's steps.**
  A two-phase run whose read waits, or that a later cycle finishes, spans cycles, and each cycle
  takes the steps it runs under the configuration it read, as on `main`. A cure a person makes,
  such as editing a role's file or changing `reviewers`, reaches a waiting run at the first step
  a cycle takes after the process has read the changed file (on `main`, after a restart), and each of a run's model
  steps reads the skill files as they stand on disk at that call. Under `igor run`, as a limit of
  that mode, the set of skills linked is fixed at the process's start (#174), so a skill added to
  or removed from the role reaches a waiting run only after a restart.
  Rejected: freezing the configuration of the cycle that started the run, which kept a drafts
  cure from reaching a waiting run, read `workflow` two ways (the run's frozen copy for its steps, the cycle's own for whether to resume it), held a removed seat in use, and
  needed a lore commit `main` does not keep.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit d153540c found these four against the freeze, citing [#208's lore pull at commit 843b995b](https://github.com/adamstallard/igor/blob/843b995b6aa31c075297cd30816edd62205a2c4a/openspec/changes/lore-pull/proposal.md#L210-L212), #153, #174, and #171's *A removed seat file always takes effect*.
- **Rationale: A run cut short starts over.**
  A run is cut short where the held store, the Igor's own store outside the state branch and the
  code host, keeps nothing for it. A run's transcript, left-out paths and reports are written out only as the run ends, from the held store, so a
  later cycle can finish a killed run only from that store. Where the store keeps the run,
  the finish publishes what the unbroken run would have, saying which reads the finish cannot show, under
  #216's rules for a flagged run where a step was flagged. Where the store keeps nothing, or cannot be read, nothing
  published can stand in for what was lost, so the run starts over. A start-over is a new run in
  all but the record it closes, so it passes triage and every gate a new run passes. It moves no
  watermark, because it is started from its record, not found through a source whose watermark
  could move. A run killed while a model step
  runs, before that step reported its completion and its flag, counts as flagged, since that step's flag is unknown, so its finish withholds
  what #216 withholds from a flagged run.
  Rejected: starting over every killed run, which repeats a worker's whole run even where the
  store holds everything the finish needs; and finishing from the state branch, which holds
  nothing of the run until it ends.
  Evidence: [#216's design at commit 833203e8](https://github.com/adamstallard/igor/blob/833203e8c3672266becb68b59b0f484495bed4a6/openspec/changes/lore-search/design.md) shows the need: when a run's writes went straight to the state branch, a run flagged in its fix round had already published them.
- **Rationale: An unflagged run that loses its claim offers its work as a draft.**
  After a lost claim the run ends, and `main`'s rule for a lost claim offers the work as a draft
  so it is not lost. A flagged run's work may not be offered that way: #216 holds a flagged run's
  item until a person releases it, and a draft would publish the work first, so only an unflagged
  run opens one.
  Rejected: opening a flagged run's draft with no quotation from the worker's output in its body,
  which still opens a pull request for the item before that release.
  Evidence: `main`'s `task-execution` requirement *Work finished before a claim is lost is offered, not discarded*, [openspec/specs/task-execution/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/task-execution/spec.md)
- **Rationale: A run makes its held writes when it ends, not while its read waits.**
  A run whose read waits for budget, or whose step a stop ended, is not over: a later cycle
  resumes it for its read, or finishes it once the stop is lifted, and that cycle's read can
  lead to a fix round that a flag can still come in. Its writes therefore stay held.
  Rejected: writing at a stop, which publishes a transcript that a flag in a later fix round
  would have withheld.
  Evidence: [#216's design at commit 833203e8](https://github.com/adamstallard/igor/blob/833203e8c3672266becb68b59b0f484495bed4a6/openspec/changes/lore-search/design.md) lists the fix round's flag as the case that a run's earlier writes cannot meet.
