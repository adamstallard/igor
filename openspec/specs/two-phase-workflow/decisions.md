# two-phase-workflow: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: The specification path.**
  The spec-check skill keeps a capability's decision record outside `openspec/changes/` and has the pull
  request that proposes a spec edit it there, so a path of `openspec/changes/` alone would drop that edit.
  Evidence: `SKILL.md` says, under *Decision records*, "By default a record is `openspec/specs/<capability>/decisions.md`" and "Edit it in the pull request", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#decision-records)
- **Rationale: A phase-one pull request says it is a specification.**
  GitHub closes a linked issue when its pull request merges, which would close the issue with nothing built.
  A plain mention closes nothing, and still makes the cross-reference by which an issue counts as in flight.
  Evidence: GitHub's documentation says that merging a linked pull request into the default branch closes its issue, [Linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)
  Evidence: on 2026-12-05, in a private repository, merging a pull request whose body held `Answers #<n>` left that issue open, and the reference made a `CrossReferencedEvent` with `willCloseTarget: false`; the trial was made for [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A mark in each commit gives the phase.**
  The mark arrives with the push, so no kill can come between the two.
  Rejected: the title giving the phase. A run killed between its push and its edit of the title would leave
  code that still counts as a specification, and a second approval would build it again.
  Evidence: in `TwoPhase.tla`, TLC finds a second build with `MarkGivesPhase` off, and none with it on, [NoMarkGivesPhase.cfg](model/negative/NoMarkGivesPhase.cfg)
- **Rationale: Which marked commits count.**
  A squash can drop a mark from the branch, and GitHub still shows the heads that a force push replaced.
  Evidence: git's documentation of an interactive rebase says that the folded commit message leaves out the message of each commit marked `fixup`, [git-rebase](https://git-scm.com/docs/git-rebase#INTERACTIVE_MODE)
  Evidence: on 2026-12-24, the `HeadRefForcePushedEvent` of a public pull request named the head it replaced, and GitHub still answered for that commit, though no branch held it, [cli/cli#15337](https://github.com/cli/cli/pull/15337)
- **Rationale: What starts work on an open two-phase pull request.**
  GitHub takes an approving review on a draft, so a role that may open only drafts can use the workflow.
  Evidence: on 2026-10-04, in a private repository, a person's `APPROVE` on an App's draft pull request returned `state: APPROVED`, and GraphQL then gave `isDraft: true` with `reviewDecision: APPROVED`; the trial was made for [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: An approval covers only the specification it was given on.**
  git can tell a clean merge of the base from one whose conflict somebody resolved, so a clean merge need
  not cost the reviewer a second approval.
  Evidence: on 2026-12-24, with git 2.56.0, `git merge-tree --write-tree <parent 1> <parent 2>` gave the merge commit's own tree for a clean merge, and another tree for a merge with a conflict resolved by hand, [git-merge-tree](https://git-scm.com/docs/git-merge-tree)
- **Rationale: A run pushes once, onto the head it started from.**
  A commit pushed after the merge reaches no base branch, and the pull request never shows it.
  Evidence: on 2026-12-25, in a private repository, a commit pushed just after a merge, or while GitHub was merging, left the pull request's head at the merged commit in ten tries of ten; the trial was made for [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
- **Rationale: A consistency read covers what a run pushes.**
  The archive removes the change that a read names, and the script then asks for a read of each decision
  record the branch edits. So a run asks the script again after the archive, or its pull request fails
  spec-check's CI check.
  Evidence: `SKILL.md` says, "A decision record the branch edits, for a capability no open change touches, is due on its own", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#2-the-consistency-read-by-a-fresh-subagent)
- **Rationale: A read's findings get one fix round.**
  No session acts on what a read after the fix round finds, so such a read could only report. The reviewer
  reads the specification anyway, and a finding listed in the body would be one more text to check against
  it. What this gives up: no fresh reader checks what the fix round wrote, only the script and the reviewer.
  Reconsider it if reviewers find mistakes that fix rounds made.
  Evidence: spec-check's `SKILL.md` asks for one read in each round of review, "Once per round, at its end, each **due** change gets a read of the whole change", and has the findings fixed after it, [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#2-the-consistency-read-by-a-fresh-subagent)
- **Rationale: The read opens no web page.**
  Anybody may have written a page that a decision record links, and the read decides what a run must still
  fix, so text on a page could turn it against the change or make it silent.
  Rejected: the loop running spec-check's evidence check and giving the read its report. That check requests
  each address that a decision record links, and a worker may have chosen the address. It could be one that
  only the Igor's machine reaches, or carry private text out. A repository that has spec-check's workflow
  gets its links checked anyway, once a week on the default branch.
  Evidence: the check's `http_get` requests any address it is given and follows redirects, [spec_check.py](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/scripts/spec_check.py)
  Evidence: the `evidence` job of the workflow runs on a weekly schedule, [spec-check.yml](../../../.github/workflows/spec-check.yml)
- **Rationale: The loop archives a change whose requirements are met.**
  The archive belongs in the pull request that completes the implementation, and it follows the read
  because the script reads only open changes. An unticked task keeps the change open, because nothing
  shows a task left in an archived change.
  Evidence: `SKILL.md` says, under *The two-phase workflow*, "The change is archived (`openspec archive`) in the pull request that completes the implementation", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#the-two-phase-workflow)
  Evidence: `AGENTS.md` says "Archive when every *requirement* is met, not when every task is ticked", and "Work that outlives a change becomes an issue before the change is archived", [AGENTS.md](../../../AGENTS.md)
- **Rationale: An edit to a spec in force is reported as unread.**
  The script names an open change or a decision record as due a read, and never a spec in force.
  Evidence: `SKILL.md` names two things that can be due a read: a change, and "a decision record the branch edits, for a capability no open change touches", [shared-skills: spec-check/SKILL.md](https://github.com/adamstallard/shared-skills/blob/main/.agents/skills/spec-check/SKILL.md#2-the-consistency-read-by-a-fresh-subagent)
- **Rationale: The item stays open while its specification has work left.**
  A merge that closed the issue would strand the work left, because the Igor passes over a closed item, even
  when a person adds its label again.
  Evidence: `findDirected` skips a candidate whose state is closed, [src/loop.ts](../../../src/loop.ts)
- **Rationale: After a merge only a new hand-over starts work.**
  A hand-over from before the merge would otherwise start a build, though nobody had asked for one
  since the merge.
  Evidence: on 2027-01-01, with the line `!.stands = FALSE` in the model's `Merge` changed to `!.stands = @`, so that an earlier hand-over outlives a merge, TLC broke `OneBuildPerOrder`; unchanged, the model passes, [TwoPhase.tla](model/TwoPhase.tla)
- **Rationale: How long a hand-over after a merge lasts.**
  Nothing needs to detect that a process died. A run uses up a hand-over made through the holder field
  by opening its pull request or handing the item back deferred, and not by starting or by posting its
  claim message. A person can also end the hand-over, by a stop or by removing the label. A process
  starts nothing on an item while a run of its own is working it, so a run that it starts on a standing
  hand-over never doubles one of its own. Nothing here stops another process of the same role from
  starting a second run on that hand-over, so the deployment guide warns against running two.
  Evidence: the loop in `serve` waits for each run to end before it takes another item or starts another cycle, [src/serve.ts](../../../src/serve.ts)
