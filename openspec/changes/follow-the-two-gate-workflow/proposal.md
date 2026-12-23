Builds on: rename-arrives-whole (adamstallard/igor#120)
Builds on: worker-user (adamstallard/igor#175)
Builds on: probe-claim (adamstallard/igor#228)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: stopped-scope-visible (adamstallard/igor#82)
Builds on: provenance-names-its-source (adamstallard/igor#100)
Builds on: one-process-per-role (adamstallard/igor#242)
Builds on: directed-interaction (adamstallard/igor#140)
Builds on: mention-work (adamstallard/igor#257)
Builds on: defer-a-closed-pull-request (adamstallard/igor#141)

## Why

The people who build Igor make every change in two phases. In phase one, a person reviews a
specification: an OpenSpec proposal, spec deltas and tasks. Phase two starts once a person
approves the specification. Its author then pushes the implementation onto the specification's
pull request, or opens pull requests stacked on it, hunts for bugs, and a person reviews again
and merges. An Igor, the agent that works an item, is to do the author's part of that workflow,
with people still reviewing and merging
([#149](https://github.com/adamstallard/igor/issues/149)). This change always puts an Igor's
implementation **onto the specification's pull request** while that pull request is open. Where
the specification was merged before the build started, the implementation goes into a pull
request of its own; the bullets below say when the Igor starts that build unasked.

An Igor can't today. Its run has one shape: claim, work, publish everything the worker changed,
release. Each part of the workflow runs into something built for that shape.

- **Nothing confines a run to a specification.** The loop publishes whatever the worker changed.
- **It can't resume.** Once its pull request exists the item reports work in flight, and that
  skip is universal. Its only exception is an Igor's own artifact that stopped merging, so an
  approved spec is invisible to it.
- **It can't revise.** Nothing reads a review on its own pull request, and the only commit it
  can put on an existing branch is a conflict resolution.
- **It closes the issue too early.** Every artifact carries `Closes #n`, so merging a spec after
  phase one alone would close the issue with nothing built.
- **Its pull request can't describe itself.** The title is the issue title and the body is a
  transcript excerpt. Neither can say "specification only", and nothing changes either when
  the code lands.

## What Changes

The behaviour in this section applies only to a role that opts in. `design.md`'s *Open
Questions* lists three facts about GitHub's behaviour and Igor's own code that nobody has
measured yet, each with a fallback.

- **A role opts in with `workflow: two-phase`.** A role without it behaves exactly as today.
- **Phase one publishes a specification and nothing else.** The worker is asked for an OpenSpec
  change. The loop, not the worker's instructions, publishes only paths under
  `openspec/changes/**` and `openspec/specs/<capability>/decisions.md`, and names everything it
  dropped. A run left with none of those paths publishes nothing and hands off.
- **A phase-one pull request says what it is and closes nothing.** Its title carries a
  specification marker, its body opens by saying it is specification only, and it refers to its
  item without a closing keyword. Phase one releases the claim and leaves the item open, as any
  run does.
- **The go signal is an approving review** on the spec pull request, from a person with
  authority over the repository, which is write access to it (`docs/architecture.md` §5.4).
  The review is structured data, and no text is interpreted. A review from an Igor never counts: every
  Igor is a GitHub App, so its review's author is a `Bot` account.
- **A change request is answered on the same branch.** The Igor reads the review as data,
  amends the spec, commits onto the branch, replies to the review and asks its author to review again. The
  revision is confined as phase one is.
- **Phase two implements on the same branch.** After approval: a fresh claim on the item, the
  implementation of the approved OpenSpec change's tasks, then a new title and
  body that describe the code as well as the spec and now carry the closing keyword. Then the
  pull request goes back for the second review.
- **Every review request follows a consistency read.** Before each request that sends the change to a
  person, at phase one, after each revision and at phase two, the loop makes sure
  the spec-check skill's consistency read has covered the whole change, which is what issue #149 asked for. In
  that read, a model run that did not write the change compares it with every other spec,
  open change and open pull request. A commit
  carrying the read's `Spec-check:` trailer records that the read covered the change. The
  loop starts that reader as a separate run, after the worker's run, and pushes the item's run's
  commits and requests review only once every read the change is due has been recorded by such a commit.
- **A run finishes in the process that started it, or starts over.** Every step of a run, from
  its worker to its review request or reply, runs in the process that claimed the item. A step the
  budget gate refuses for a cause that clears without a person (a seat at 100% of a window, a
  reserve, the role's `budget_share` or a mention's share) waits in that process for up to an
  hour, and so does a refused archive step whatever the cause. Where a step other than the
  archive step is refused for a cause that needs a person, or any step is still refused after
  the hour, the run ends
  without publishing: it pushes nothing, releases its claim in silence save for a handoff
  `seat-budget`, `stuck-conditions` or #171 requires for its cause, and any Igor serving
  the role may take the item for a new run. No later cycle takes up a run's steps up to its push. Before its push a run logs a run record
  in the execution log, holding the texts it will publish and the follow-up issues it will file,
  and pushes nothing where that write fails; it files those issues only after its push. A later
  cycle does only three things for a run: it asks the reviewers a killed run did not ask (a late
  review request); it makes from the record the writes a run killed after its push left (a late
  finish); and it runs a consistency read made due on an open artifact by a change such as a
  base merge. A branch that holds a commit a phase two's record names as its push is past phase one, and a phase two
  that loses its claim logs its record before its commit too. Only an approval at phase one
  starts a phase two, so no second phase two starts on a head carrying the first one's commits. A run waiting
  for a seat gets a freed seat before any other item's run of its role.
- **Until a run ends, it publishes none of its texts.** A two-phase run keeps its transcripts,
  reports and other texts in the memory of its own process, and writes them to the state branch
  only after its last model step, before its push. So #216, which flags a run and withholds its
  texts, can still withhold them when a later step flags the run. Of a step cut off from outside
  (by a seat's limit, a person's stop, a lost claim, a removed seat file or the process's
  death), the run keeps and publishes nothing.
- **The in-flight skip gains exceptions for two-phase artifacts.** An Igor's own phase-one artifact carrying a
  current approval or change request is resumed rather than skipped, as an artifact of its own
  that can no longer merge already is. The same holds for its own artifact past phase one that
  carries a change request, and any own two-phase artifact on which a consistency read is due.

This change is stacked on ten open changes, which this proposal's `Builds on:` lines name: #120,
#175, #228, #143, #82, #100, #242, #140, #257 and #141. Each must be archived into `main`'s specs
before this change archives. A change is listed where this change's deltas modify its
requirements, state an exception to one of them or rely on them, and also where another listed
change builds on it. Four of the ten, as examples:

- This change relies on #120's rules for a file in a run's tree that the run cannot read once it
  has lost its claim: such a run leaves the file out and names it in the comment it posts.
- This change's `seat-budget` delta states an exception to #143's *`budget_share` is a ceiling,
  not a reservation* and *The reserve is untouchable*, and this change's `two-phase-workflow`
  delta states an exception to #143's *Reaching the line ends no worker run under way*.
- This change's `stuck-conditions` delta relies on #82's *The listing shows each condition as
  its kind defines it* and *An open condition never ends a running service*. This change adds
  two conditions, each the record of a fault that stops an Igor taking work: one for a host
  where spec-check's script cannot run, and one for a role that may open only drafts where a
  repository offers none. The delta says what `igor conditions`, the command that lists open
  conditions, shows for each of the two, and that the service keeps running while the first
  stops it taking work.
- This change relies on #242's `role-process` rules, under which a process adopts a dead
  process's claims.

#100 is listed only because #140, another listed change, builds on it. #242 is listed for that
kind of reason too, since #257 builds on it, as well as because this change relies on it.

One of #175's rules reaches a file this change adds. Phase two's archive step lists in one file the issues to open for unfinished tasks, and the loop reads that file.
#175's `worker-user` has the Igor refuse any file from a worker that is a link, so that a
worker cannot make it read a file outside the tree. This change applies that rule to the
file unchanged. From
#140's `directed-interaction` it uses
#140's lookup of whether a person has write access, and from #257's `mention-work` the `issue`
action, with which it files those follow-up issues. This change also limits what a mention may get
done on a phase-one pull request under `mention-work`. It is stacked on #141's change
`defer-a-closed-pull-request` too. #141's rule defers the item of a pull request closed
without merging and asks why. That rule covers a specification's pull request closed that
way, and a phase-two pull request on a `-build` branch closed that way.

The spec deltas also hold the two behaviours below, for a role that opts in. Each is a separate
requirement, so that this change's reviewer can strike it alone:

- A change request at phase two is answered the same way, without the phase-one confinement.
- Where a spec pull request merged before phase two ran, and carried an actionable approval
  (an approving review from a person with authority, current and unanswered at the merge), the
  Igor implements it unasked, in a new pull request on a fresh branch. Otherwise the Igor
  defers the item and asks whether to build, as #141's rule has it do for a pull request closed
  without merging.

Explicitly out of scope:

- **Bug-hunter.** Whether, when and how bug-hunter runs on phase two's work is for #153 to
  say: #153 owns the steps that a role's `skills` list adds to a run.
- **Merging.** A person merges after the phase-two review, as today.
- **Any workflow other than two-phase.** The setting names a workflow so that another could be
  added, not because one is planned.

## The model

`model/RunLifecycle.tla` is a TLA+ model of two-phase runs that finish in the process that
started them. Two processes of the role take an item's runs; either can be killed between any
two steps, the budget gate can refuse a step for longer than the run waits, and a person can review
meanwhile. TLC checks what the code host and the execution log are left holding: nothing of a run
that ends without publishing reaches the host; a start-over never builds on a branch an earlier run left without a pull request; a run
killed after its push still gets its reviewers asked; an approval leads to phase two counting as
published even where its run was killed between its push and its rewrite of the title and
body, since a late finish makes that rewrite; and
no phase-one run starts on a commit a phase two pushed, whether it was killed after its push or
lost its claim.
Each invariant's comment names the requirement it checks. Each lifecycle rule the change adopts is a
constant of the model, TRUE as specified, and each configuration under `model/negative/`
sets one FALSE and must fail. CI runs every configuration, those that must pass and those that
must fail.

## Capabilities

### New Capabilities

- `two-phase-workflow`: what phase one publishes and how it describes itself; the go signal and
  who may give it; revising on a change request; phase two on the same branch; a spec pull
  request closed or merged before phase two.

### Modified Capabilities

- `work-triage`: the in-flight skip admits an Igor's own two-phase artifact carrying a review
  the Igor acts on, alongside its own artifact that cannot merge. At phase one that review is an
  approval or a change request; past phase one, a change request. The Igor's own two-phase
  artifact on which a read is due is resumed for the read. The rule for when a
  handed-back item may be worked again gains three two-phase exceptions.
- `task-execution`: an artifact carries every change the worker made, except where phase one
  confines it to the specification path. Where the Igor loses its claim on the item during a
  revision or phase two, it commits the worker's work onto the open pull request instead of
  publishing a draft.
- `work-claiming`: where a person has handed an item to an Igor, a revision or phase two of
  the Igor's own two-phase pull request is not blocked by the rule that the Igor waits while
  work is in flight. A run that ends without publishing releases its claim with no message.
- `graceful-handoff`: where a revision or phase two has nothing to publish, the Igor's reply on
  its pull request is its handoff, and it posts none on the item. A run that ends without
  publishing, because its consistency read (spec-check's read of the change against the other
  specs) waited past its hour for budget or could not be made, ends with no handoff, save one
  `seat-budget` or `stuck-conditions` requires, or, for a seat file a person removed, #171.
- `seat-budget`: a consistency read's fix round, the archive step, the read after either, and a model call of
  a step that another change puts before the push, may spend into a seat's reserve and past a
  role's `budget_share`, so that work already done is not discarded.
- `stuck-conditions`: each time spec-check's script cannot run, that counts toward a stuck
  condition as a handoff's cause does, though no handoff is posted, so that the Igor stops
  taking items and names the cure; it clears at the start of a cycle that finds the script.
  A role that may open only drafts hands off where a repository refuses it a draft, and from
  the first such handoff starts no first run until its role file changes, as when a person
  adds `pr` to its `allow`, or makes drafts available and then edits the file. It still revises open pull requests, and builds merged specifications outside the repositories it recorded under the condition. Neither the
  spec-check nor the drafts condition takes a probe run.
- `role-config`: a role may declare `workflow: two-phase`, in the key list and as an overriding
  setting.
- `surface-adapter`: each tracker adapter supplies a non-closing reference beside its linkage.

## Impact

- The loop gains a way to commit onto an existing branch as an ordinary change, not only as a
  merge, and a way to edit a pull request's title and body.
- The GitHub adapter reads reviews and the head commit of an artifact in the discovery request
  it already makes. It also makes one permission read per reviewer, cached for the cycle. That
  read is shared with `directed-interaction`, which needs it and has not built it.
- A two-phase item costs two worker runs instead of one, plus one for each round of changes,
  and each of those runs adds its consistency read, with its fix round where the read finds
  something, and at phase two the archive step. The budget gate admits each run on
  its own, except that a fix round, the archive step, the read after either, and a step's call before the
  push, may be admitted, where only a reserve or `budget_share` refuses, on the seat of the
  model run before it.
- An Igor that serves a two-phase role needs `openspec` and the spec-check skill on the
  machine it runs on. This change's tasks install both in the Igor's Docker image and
  describe both in `docs/deployment.md`.
- Every Igor is a GitHub App (`one-claiming-surface`, #156), so a pull request an Igor opens is
  authored by its App, and any person with authority can approve it.
