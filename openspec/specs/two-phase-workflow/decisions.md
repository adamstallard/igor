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
- **Rationale: A two-phase run holds back, until its last model step, what a flagged run would withhold.**
  A two-phase run goes on past its first worker to a read, a fix round and, at phase two, an
  archive step, and any of them can flag the run (*A two-phase run is flagged by any of its
  model steps*), and a flagged run writes only that its transcript was withheld and publishes nothing but a
  handoff in fixed words (*A flagged two-phase run publishes only a handoff in fixed words*). Those rules cover
  the whole run, so a flag in the fix round must still leave the first worker's transcript,
  the paths left out of the commit and the read's report unwritten, and nothing published. A run that had already written them could not meet that. So the run
  keeps them in a store no reader of the code host or the state branch sees, writes them only
  as it ends unflagged, and opens its pull request only then. The store is its process's memory,
  so a run whose process dies before its push has published nothing, and is started over.
  #188's action log is held with them, in the same process memory: an unflagged run writes it with
  its other held writes, and a flagged or killed run's log is discarded with the store, as are the entries of
  a step cut off from outside. #188 writes a log
  for every run that started the worker, and a log written before the run ends would therefore
  publish the first worker's commands and output before a fix round could flag the run.
  ([#188's rule at commit f521f166](https://github.com/adamstallard/igor/blob/f521f166311d3f9f2264343e4a33330816f90814/openspec/changes/keep-action-log/specs/task-execution/spec.md#L3-L8)).
  Rejected: judging the flag per phase, which lets a later phase's flag leave the earlier
  phase's transcript published; and recording the gap as a known limit, which leaves a flagged
  run's first transcript on the state branch.
  Evidence: [#216's design at commit 833203e8](https://github.com/adamstallard/igor/blob/833203e8c3672266becb68b59b0f484495bed4a6/openspec/changes/lore-search/design.md) lists, under its decisions for a person, that a two-phase run flagged in its fix round has already written its first worker's transcript, the left-out paths and the read's report, and opened its pull request with a body.
- **Rationale: A review that a run's own commit ended is requested again.**
  A run's push carries its read's commit and, at phase two, the archive's. Any commit but a
  clean merge of the base makes a review submitted before it no longer current, so a review a
  person submits while the run is under way is ended by the run's push. Unless the loop asked again, a change request would
  then start no revision, and nobody would be told. The loop asks the reviewer again and says why, as it does for an approval
  that a read's commit ended.
  Rejected: acting on the review first, which needs a second run beside the one under way.
  Evidence: the same read on 2026-12-05 found that an archive commit made after a run's push lands after a review submitted meanwhile, and that the change's own rule on when a review is current then leaves a change request that starts no revision ([adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the same unpublished report).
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
  and opens its pull request as that push lands, since the opening is one of the writes a flagged
  run withholds (*A two-phase run holds back, until its last model step, what a flagged run would withhold*). A run
  that ends without publishing then leaves nothing on the code host.
  Rejected: pushing before the read, which leaves a branch that a run ending without publishing
  abandons and that its start-over must step around.
  Evidence: at commit 377d5ed8 the change's entry for *The worker's work is pushed before its read* gave as its only reason "so that a later cycle can run a read that waited for budget", [openspec/specs/two-phase-workflow/decisions.md at 377d5ed8](https://github.com/adamstallard/igor/blob/377d5ed8/openspec/specs/two-phase-workflow/decisions.md)
- **Rationale: A specification that holds other paths is still a specification.**
  The phase is read from the run records and what the branch holds (*An artifact is at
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
- **Rationale: A read that a seat admits is admitted with its fix round.**
  A refused fix round discards its read, and the run, or its start-over, makes the read
  again. A seat
  that admits a read and then refuses the fix round therefore spends a read on every try
  and never finishes one. The gate admits the read, its fix round and the read after it
  together, as a mention's two shares do once they admit a read. Another seat with
  headroom takes the fix round and the second read where there is one; otherwise the
  read's seat does, and those two calls can spend into the reserve `seat-budget` keeps
  on it and past the role's `budget_share`. A seat at 100% of a window still refuses, since the
  gate treats such a seat as spent until its window resets.
  Rejected: leaving the repeated reads.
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
  deferring it until a person answers, though no person is needed.
  Evidence: at commit [9594a11b](https://github.com/adamstallard/igor/pull/150/commits/9594a11b) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A run whose text its step refuses has failed before it published* has a run whose step "cannot be run" push nothing and its item deferred, and a step the gate refuses was such a step.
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
- **Rationale: A first run starts a fresh branch where a pushed branch has no pull request.**
  A branch a run pushed without opening its pull request, as a drafts handoff, an error in the
  change, a follow-up file's handoff or a kill between the push and the opening leave one, holds
  a commit no pull request shows and no later run read or built on. A first run built on it would
  publish that commit in its pull request, so the next first run starts from the base. The old
  branch is named in the cycle report and kept, since it holds work a person may still want.
  Rejected: building on the old branch, which publishes a commit no read of the new run covered;
  and deleting it, which destroys that work with nobody having seen it.
  Evidence: in [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit 5cc97b43, the spec left a first run's commit on a pushed branch that no rule would open, finish or delete.
- **Rationale: A role that may open only drafts hands off where the host offers none.**
  The refusal comes as the run opens its pull request, after its push, so the handoff names the
  pushed branch and the run ends. The item is picked up fresh once the cure is in, on a fresh
  branch (*A first run starts a fresh branch where a pushed branch has no pull request*).
  Rejected: a later cycle opening the pull request on the old branch after the cure, which needs
  a run kept open across cycles and retries the draft on every cycle until then.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit d153540c found that nothing ended such a run.
- **Rationale: A follow-up file's handoff ends the run as its pull request allows.**
  With no pull request open, the run pushes every commit except the archive's and hands off, so the
  work is on its branch for the person who answers. With one open, the run goes on as after a
  discarded archive: the push, the title, the body and the review request still follow.
  Rejected: ending the run with a pull request open, which leaves its title and body unwritten
  and asks no reviewer to look.
  Evidence: the consistency review of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at commit a33d761e, split among five readers, found that the handoff ended the run on an open pull request with no review requested.
- **Rationale: A step ended by a removed seat file waits for a seat.**
  A removed seat file ends the step running on it, as #171's *A removed seat file always takes
  effect* requires of every worker, while the Igor itself keeps running; each model step counts
  as a worker there, the archive step included. The wait ends when the gate finds another seat the role draws on, with no person
  needed, so the run waits in its process for another seat as a refused step does,
  posting nothing meanwhile. Only where the run then ends without publishing does the Igor post
  #171's handoff, before it releases the claim, and that handoff defers nothing. Posted at once,
  the handoff would say the item will be tried again while the same run might still find a seat
  and publish, leaving a handoff beside published work. The run is not flagged, since a removed seat file cut the step off
  from outside (*A step cut off from outside flags nothing*).
  Where no other seat is left, nothing ends the wait but a person, so the run ends at once, save
  at an archive step, which waits out its hour as any refused archive step does.
  Rejected: counting a step a removed seat file ended as a kill, which posts nothing, and leaves
  #171's handoff unposted; and letting the run go on with the change unarchived after a removed
  seat file ended its archive step, since the seat's loss says
  nothing about the change and another seat usually runs the step within the hour.
  Evidence: [#171's seat-budget spec at commit 5b83ea47](https://github.com/adamstallard/igor/blob/5b83ea47/openspec/changes/seat-files/specs/seat-budget/spec.md) ends every worker using a removed seat and hands off its item; #216 at commit ef97cc9a flags any run one of whose steps ended before the step sent its completed report, in `task-execution`'s *A run is flagged when it met a category or lacks its completed report*.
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
- **Rationale: A step refused for a seat waits in its process up to an hour.**
  After a run's worker, the gate refuses its fix round, its archive step, the read after either or a step's call
  for causes such as a seat at 100% of a window, a seat with no usage figures, a removed seat file, or a seat
  #242 passes over because another of the role's workers is running on it, since
  for any other cause those calls are admitted on the seat of the call before them; its first read it may refuse for a
  reserve, the role's `budget_share` or, for a mention's run, #140's two bounds too, all of which end as usage windows roll. A wait holds a
  worker slot and the run's tree. A session window is five hours, so a seat refused at an
  unknown point of its window comes back within five hours; an hour waits out the resets in the
  first fifth of that, while keeping the slot's idle time well under the six hours a worker may
  run. Where every seat the role draws on names a reset past the hour, as a weekly limit does,
  the run ends at once, and its start-over costs one worker run.
  The waiting run holds no seat: each time it retries during the wait it asks the gate, and the gate chooses a seat
  under the same admission rules as at the first ask. A seat that frees goes to a waiting run's
  step before any other item's run of the role (*A waiting run takes a seat ahead of new claims*), since
  where a role has more worker slots than seats a new claim could otherwise take every freed seat
  for up to six hours and leave the waiting run to end unpublished.
  Rejected: waiting for any reset, which can hold a slot for days; and not waiting, which
  restarts a run whose seat returns minutes later; and reserving the refused seat for the waiting run, which under #242's worker
  slots holds a seat idle that another slot could spend.
  Evidence: `main`'s worker ceiling is six hours, [src/execute.ts](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/execute.ts#L636), and `seat-budget` says the session window runs five hours, [openspec/specs/seat-budget/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/seat-budget/spec.md#L394)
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
- **Rationale: An unflagged run that loses its claim offers its work as a draft.**
  After a lost claim the run ends, and `main`'s rule for a lost claim offers the work as a draft
  so it is not lost. A flagged run's work may not be offered that way: #216's flagged rules
  keep a flagged run's work unpublished, and a draft would publish it, so only an unflagged
  run opens one.
  Rejected: opening a flagged run's draft with no quotation from the worker's output in its body,
  which still opens a pull request for the item before that release.
  Evidence: `main`'s `task-execution` requirement *Work finished before a claim is lost is offered, not discarded*, [openspec/specs/task-execution/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/task-execution/spec.md)
- **Rationale: A late request asks only for the head its record names.**
  A review request asks for a review of the head as it stands. A run record names the commit the
  run pushed, and a later row of it names the link commit pushed after its follow-up issues. Where a base merge
  moved the head, the commit the record names is no longer what a reviewer would see, so no late request is made, and the next run on the artifact asks for the
  head it pushes.
  Rejected: accepting a head whose commits since the record's are all merges of the base. A clean
  merge keeps a review already given current, but nobody was asked for one here, and the request
  would cover base commits that no read of this change covered.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at d67454be found that a base merge after a kill left the head unasked. The head now waits for the next
  run on the artifact, which may need a person to start it; that cost was accepted over asking
  for commits no read covered.
- **Rationale: An artifact is at phase one until phase two has published on it.**
  Before its push a run logs a run record naming the commit, whether the run is a phase two and
  the texts it will publish, and pushes nothing where that write fails (*A run logs its record
  before its push, and a failed write publishes nothing*). Phase two has published once the
  branch holds a commit a phase two's record names as its push, or once the loop's entry saying so is in the
  log. A phase two killed after its push is therefore past phase one at once, and a later cycle
  makes the writes it left from its record (*A later cycle finishes the writes a run left after
  its push*), and a phase two that loses its claim logs its record before its commit too (*A phase two that
  loses its claim logs its record before its commit*), so no phase two runs twice on its own
  commits. The body carries a line on the
  phase for people, but a person can edit the body, and a person can tidy the title, so neither
  gives the phase; nor do the workers' met or not-met answers recorded on its commits.
  Rejected: reading the phase only from the entry written after phase two's last write. That left
  a window between the push and that entry in which the head carried phase two's code at phase
  one, and living with it took four rules: a line marking phase two's commits with the review they
  answer, an approval kept current through those commits, a phase two answering a change request
  on them, and an empty commit recording the answer of a phase two that added nothing. The
  entry then written before the push could fail without stopping the push, which left the window
  open whenever it did. Also rejected: doing phase two on a side branch and fast-forwarding the
  pull request's branch at the end, which only moves the window to the fast-forward, and adds a
  sweep for abandoned branches.
  Evidence: the root-cause review of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)'s rounds 59 to 61, at d0c8372e, traced about seventeen of their findings to that window; the earlier reads, at 7ad5939c and 971a78a7, found a start-over trigger catching a lost-claim phase two and a killed run's own push ending its approval.
- **Rationale: A follow-up issue notifies nobody and is filed once.**
  The run record lists the follow-up issues, and the loop files them only after the run's push,
  when the flag is final and the run has pushed, logging each against the record; the
  commit linking them in the archived tasks follows, pushed on its own. A run that ends without
  publishing files none, and a run killed between filings leaves the rest to a later cycle's
  late finish, which files only the issues the record lists with no URL logged. So each issue is
  filed once for its record. A phase two on a fresh branch killed after filing and before it
  opened its pull request leaves no artifact for a late finish to reach, and its start-over lists
  the same issues; so any run, before filing, looks through the item's run records for the
  title of the follow-up file's entry, and reuses the issue a URL row gives. Where a title row
  has no URL row, because a run was killed between its filing and that row, it reuses an issue
  the Igor's App opened with that title and the item's reference. A `createIssue` that keeps failing stops after a day with a
  handoff (*A late finish that still fails after a day hands off*); issue #204 also asks #173's
  breaker, which sets an item down after repeated failures, to count them.
  Rejected: filing before the push. A run killed between the filing and the push left issues no
  branch linked. Also rejected: filing after the push with no commit after it, which leaves the
  pushed archive commit unable to link the issues it ticks tasks for.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 9500b15b found that filing after the push, with no link commit after it, broke the archived tasks' links; the root-cause review at d0c8372e found the reuse rules and the unbounded `createIssue` failures among the findings that writes around the push caused; the split read at 55c00240 found that a phase two killed after filing and before opening its pull request had its issues filed twice.
- **Rationale: A phase two that loses its claim logs its record before its commit.**
  A lost claim's commit with no record left the artifact at phase one: the next approval started
  phase two again on its own commits, a change request could start a phase-one revision over its
  code, and the follow-up issues of its archive were never filed. With the record the artifact
  is past phase one at once. Nobody is asked for review, since the lost claim's message defers
  the item to a person, and the late finish files the archive's follow-up issues once that
  message is answered. Where the claim was lost before the archive step, the change stays open
  on a phase-two artifact, and a later phase-two revision archives it.
  Rejected: accepting a second phase two after a lost claim and saying only that a phase two
  killed after its push never runs twice. That left a lost claim's commits at phase one, the
  window the four rules in the entry above were needed for.
  Evidence: four of the five readers of the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found the re-run after a lost claim.
- **Rationale: A phase two that implements nothing hands off.**
  Whether phase two implemented anything is measured against the head it started on, so files a
  person pushed onto the branch, and merges of the base, do not count as its work. Its record
  names that head and no push, so the phase test does not count it, and the artifact stays at
  phase one.
  Rejected: measuring against the newest commit a phase-one run's record names, which counted a
  person's pushed files and base merges as implemented.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found base merges and a person's files counted as phase two's work.
- **Rationale: A merged artifact's late finish files only its follow-up issues.**
  The archived tasks point at follow-up issues, and the work those issues carry outlives the
  merge, so a merge does not cancel their filing. Nothing else a record lists matters once the
  branch is merged. A pull request closed unmerged was declined, so nothing more is written, and
  the record is marked done so that no cycle reads it again.
  Rejected: no late finish on a merged or closed artifact, which dropped the issues of a phase
  two killed before its filing whenever a person merged first.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found the issues lost on a merge.
- **Rationale: A late finish that still fails after a day hands off.**
  The late finish comes before any run on its artifact, so a write that fails every cycle would
  stop work there with no bound. After a day of failures a person is told in fixed words, and
  the record is marked done. #173's breaker counting the failures, which issue #204 asks for, is
  a further bound that this change does not rely on.
  Rejected: retrying without a limit until #173 archives.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found a `createIssue` failing on every cycle with nothing to stop it.
- **Rationale: A run whose texts may not be kept writes its record without them.**
  Where a run's texts draw on a source more private than the state branch's readers, its record
  still names the commit, the phase and whom to ask, which the phase test and the late request
  need. Without the texts no late finish can make the writes, so where the run is killed after
  its push, its item is started over.
  Rejected: such a run writing no record, which would leave the phase unknown after its push
  where the run was killed or lost its claim.
  Evidence: the split read of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 55c00240 found #216's private-answer runs writing records without their content.
- **Rationale: A two-phase run records each model step's cost as the step ends.**
  `seat-budget` charges spend to the seat and the window it was spent in, and the gate admits a
  run's later steps against what is already recorded. A row per step, written as it ends with
  its own seat and time, gives both; a kill loses only the step under way. A run's outcome row
  names the seat of its first worker step, the seat the gate admitted the run on, while a
  condition row about a seat names the seat its step ran on, since `stuck-conditions` counts a
  seat's occurrences from rows that name that seat.
  Rejected: one write of the run's cost as it ends, which charges every step to one seat and
  time, leaves the gate blind to the run's spend while it goes on, and loses a killed run's
  spend; and naming in the outcome row the seat of the run's last step, which moves with every
  wait; and naming the first worker's seat in a condition row, which would record a read's
  credential failure on a seat other than the failing one, so that seat's condition never opens.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 9500b15b found that `main`'s `recordExecution` writes one row with one seat, stamped as it is written; the read at 7ad5939c found no rule for which seat the outcome row names once steps run on several seats; and the read at 971a78a7 found that `main`'s `observes` (`src/conditions.ts`) counts a row toward a seat's condition only where the row names that seat.
- **Rationale: A two-phase run is flagged by any of its model steps.**
  The read, the fix round and the archive step see the worker's tree and the worker's output, so
  what any of them meets, or a report any of them fails to finish, decides what the run may
  publish. This change states the rule in its own words, since #216, which holds the general
  rule for a flagged run, archives after it. No model step is asked for a report until
  #216 archives and adds the instruction to send one (#216's task 8.1), and the exemption for a
  step with a fixed prompt then decides which steps are asked; until then the rule flags no run
  in production; the scenarios that flag a run
  through a step's report are tested by driving that report with fixtures. That is accepted, and #216's instruction to send a completed report makes the rule whole.
  A step cut off from outside, by a seat's limit, a person's stop, the loss of the claim, a
  removed seat file or the death of the Igor's process, flags nothing: its missing report says
  nothing about what the step met, and holding the item would wait on a person for a cause
  outside the step. Some such steps are tried again in the same run, and a partial output could
  otherwise mix into what the retry publishes, so what keeps the run safe is that it keeps and
  publishes nothing the cut-off step wrote, its log entries included. The limits the Igor sets on
  a step's silence and length end a step because of how the step behaved, so a step they end still
  flags the run.
  #216's *A two-phase step cut off from outside flags nothing for its missing report* (at a9a4644c) states, for #216's
  rule, the same half of that line: a step cut off from outside flags nothing.
  Rejected: having the read's brief ask for a report before #216 archives, which would write
  #216's report format into this change ahead of the change that defines it.
  Evidence: #216's `task-execution` requirement *A run is flagged when it met a category or lacks
  its completed report*, [at ef97cc9a](https://github.com/adamstallard/igor/blob/ef97cc9a8798ae6a0856d03b1720b9c760360647/openspec/changes/lore-search/specs/task-execution/spec.md#L185-L191).
- **Rationale: The archive step is budgeted and confined to `openspec/`.**
  An archive step the gate refuses, for any cause, waits as any refused step does, and the run
  ends without publishing past the wait. One rule for every refusal of the archive step
  replaces three that gave three outcomes for an archive step refused while the role's seats were
  held back: a
  mention's share let the run go on unarchived, the archive rule requested review with the
  change open, and a removed seat file's wait kept waiting.
  The archive step and the read after the archive are admitted with the model run before them,
  as the fix round is, so a reserve that the fix round spent into does not then refuse them and
  throw the run's finished work away.
  Rejected: publishing with the change unarchived, which asks a reviewer to approve a
  build whose specification is still open, and leaves the archive undone on a pull request a
  person may merge.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 7ad5939c found the three outcomes, and the read at 971a78a7 found a reserve refusing the archive step after the fix round had spent into it.
- **Rationale: A flagged two-phase run publishes only a handoff in fixed words.**
  Every text a two-phase run publishes after its worker, the body, the reply, the follow-up
  issues and the archived tasks, carries the words of a model step, and the flag can come from
  any step up to the last. A flagged run therefore pushes nothing and posts only a handoff in
  words fixed in Igor's code, and its item is held until a person with write access makes an
  attributable edit to it (*A flagged two-phase run's item is held until a writer edits it*). That
  is the hold #216 puts on the item of a flagged run that stopped on a question, stated in this
  change's words so that the item has one hold, with one release, whichever change archives
  first; issue #204 records what #216 must carry for that one hold. An approval does not release it, since a reviewer
  approving the pull request has not seen what flagged the run. Before the handoff is
  posted, the hold is recorded in a run record that names no commit (*A flagged run records its hold before its
  handoff*), so no handoff announces a hold the log lacks; a failed write posts nothing, and a
  kill before the write leaves the run to start over. The run records give each hold and, with
  what each branch holds, each artifact's phase, so a cycle that cannot read them acts on no
  two-phase item rather than miss a hold.
  Rejected: publishing a flagged run's work with each of its texts withheld, which needed a rule
  for every body line, reply and issue, and left an archive commit with a read's commit on top of
  it when the read after the archive flagged the run.
  Evidence: the consistency read, split among several readers, of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150) at 7ad5939c found a flagged run's follow-up rule, lost-claim message and body rules each needing their own exception; #216 at ef97cc9a holds a flagged run's item in `work-triage`'s *A flagged run that stops on a question puts a flagged hold on its item*, released by a writer's edit or by the operator's `igor release`, which #216 adds.
