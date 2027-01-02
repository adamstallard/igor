Code is cited by file and name. A fenced text goes in as it stands, unless its task says it may be reworded.

## 1. Role and startup

- [x] 1.1 `src/role.ts`: add `workflow` to `ROLE_KEYS` and `Role`. Refuse the two role files that `role-config`
      has refused: one with an unknown `workflow`, and a two-phase one that may open no pull request
- [x] 1.2 `igor run` and `igor serve` check at startup for spec-check's script, at
      `<skills_dir>/skills/spec-check/scripts/spec_check.py`, and for `openspec` 1.16.1 or later on the
      `PATH`. Once #174's code is on `main`, `<skills_dir>` is the directory that code
      resolves. Otherwise it is `IGOR_SKILLS_DIR`, or `/opt/igor/skills` where that is unset. Where
      the directory so chosen has no spec-check, `igor run` uses `~/.claude` instead, and `igor serve`
      refuses to start the role. Where `igor run`
      assembles that directory from the person's own skills, as #174 has it, link `spec-check` into it for a
      two-phase role
- [x] 1.3 Install spec-check and `openspec` in the `Dockerfile`'s runtime image, each at a pinned version

## 2. Reading the pull request

- [x] 2.1 `src/adapter.ts` and `src/github-adapter.ts`: write the reference that does not close the item
      (`Answers #<n>`). Find the Igor's own pull requests for an item, by App author and branch prefix, and
      list all of its open ones
- [x] 2.2 Read, for each of the Igor's own pull requests that 2.1 finds, its head, commits, replaced
      heads (`HeadRefForcePushedEvent.beforeCommit`), reviews with their commits and inline comments, review-request events, changed paths (each side of a
      rename), title, body and state, in a request of its own, so that discovery's query stays as it is
- [x] 2.3 Read whether a reviewer has write access, as `user.permissions.push` from the collaborator permission endpoint, through
      #141's adapter function where that is on `main`. Report a failed read apart from "no write access", so that the cycle can name it
- [x] 2.4 A pure function from what 2.2 and 2.3 read, and which merges of the base git made cleanly, to: the phase, the actionable reviews, the
      kind of run due, the corrections due, and the approval to answer. Keep it free of I/O, and test it
      with one table over the scenarios of the requirements from *A mark in each commit gives the phase* to
      *A change request is answered on the same branch*, *Each cycle corrects a title and body left from phase
      one* and *Each cycle makes a missing review request*

## 3. Starting runs

- [x] 3.1 `planCycle` in `src/loop.ts`: beside the catch-ups, and whatever the watermark, queue the run 2.4
      names, once it has passed the gates of *Work on an open two-phase pull request needs no triage*
- [x] 3.2 `src/deferred.ts`: an actionable review that is newer than a handoff counts as the answer to that handoff
- [x] 3.3 `findDirected`: a hand-over from before the item's two-phase pull request merged starts
      nothing, and discovery skips the item too. After a later hand-over, compare the changed paths of
      the item's merged pull requests with the base: a change directory still open there makes the run a
      phase two. The Igor's claim message uses up other hand-overs, but not this later one where it was
      made by label. This later hand-over lasts until the Igor opens its next pull request or hands the
      item back deferred, or until a stop or a person's removal of the label cancels it
      (`work-claiming`'s *A stop cancels a hand-over*). Where a hand-over starts no run because a
      two-phase pull request is open, `inFlightNotice` in `src/claiming.ts` posts exactly the text below on
      the item, with `<Igor>` filled in, and `<ref>` as the link to that pull request. A hand-over can
      also start a run on that pull request, where the lane or an assignee had kept the Igor from acting
      on a review (*A review that the lane or an assignee holds back is answered*). It gets no waiting
      comment then. The text:

      ```text
      **<Igor>** is already working on this issue in <ref>. Adding its label while <ref> is open starts nothing, and that label still won't count after <ref> is merged. If <ref> is a specification, someone with write access can approve it in a review, and **<Igor>** builds it.
      ```

      #141 has that comment say two things: that the Igor takes the item up after a merge, and that it
      asks what a close without merging meant. Where #141's code is on `main`, leave both out where the
      pull request is a two-phase one. The Igor still posts its question once a two-phase pull request
      is closed without merging, as #141 has it, with one change. Where an earlier pull request for the
      item has merged, the question must ask for a new hand-over and not a reply, because after a merge
      only a new hand-over starts work
- [x] 3.4 A run on an open two-phase pull request, or one that a hand-over after a merge starts, leaves
      a person's label in place when it releases its claim

## 4. Publishing

- [x] 4.1 The specification path filter, on the changed files of every phase-one run, catch-ups included
- [x] 4.2 The loop's own tree: a fresh checkout of the branch head with the publishable files written in, with
      hooks off and no configuration read from the worker's tree. Checks, reads, archive and commits use it
- [x] 4.3 Commit messages end with the `Spec-check:`, `Igor-Answers:` and `Igor-Phase:` lines. Take those three
      keys out of any text by others
- [x] 4.4 Push all commits with one unforced ref update, after reading again that the pull request is
      open and its head is unchanged. A run that opens a pull request takes the next free branch name
      through #141's code where that is on `main`, and otherwise adds `-2`, `-3` and so on to the name
- [x] 4.5 The opening block of a phase-one body:

      ```text
      **This is a specification only.** Nothing is built yet. Once a person with write access approves it in a review, <Igor> builds it on this pull request. Merging it before <Igor> has built it, approved or not, builds nothing by itself. If that happens, add <Igor>'s label to the issue after the merge, removing it first if it is there, and <Igor> builds it in a new pull request.

      Answers #<n>
      ```

- [x] 4.6 The block that *Each cycle corrects a title and body left from phase one* writes:

      ```text
      **This pull request holds an implementation.** The run that wrote it ended before it could describe it here, so read the commits. Any text below describes the specification.

      Closes #<n>
      ```

      Where a change is still open, the text of 4.11 stands in place of `Closes #<n>`.

      Both blocks sit between hidden marker comments, by which the next cycle finds them
- [x] 4.7 The reply of *An approval that cannot start the build is answered*. It ends with a hidden marker,
      which later cycles look for, holding the review's id and the kind of reply. There are two
      kinds: this one, and the lane's or assignee's below. The wording of both may change:

      ```text
      @<reviewer> This approval doesn't start the build, because <these commits landed after it: … | the branch was rewritten after it | the pull request also changes: …>. I build only what an approval covers. To start the build, <approve the pull request as it now stands | remove those paths and approve again>. Or push the implementation here yourself.
      ```

      The reply of *A review that the lane or an assignee holds back is answered* is made the same way:

      ```text
      @<reviewer> This review starts nothing yet, because <the cause>. To have me act on it, hand <item> to me: add my label.
      ```

- [x] 4.8 The review request, one person at a time, so that one refusal does not lose the rest
- [x] 4.9 The corrections of each cycle, before its runs start
- [x] 4.10 Compose every rewritten body with `prBody` in `src/execute.ts`, the function that composes the body of
      a new pull request, so that a line another capability adds there, such as #190's on refused commands,
      describes the run that rewrote the body
- [x] 4.11 The text that *The item stays open while its specification has work left* puts in a body. In a body
      that a run writes, `<why>` is what *A change left open says why* gives. In a block that a cycle's
      correction writes, it is only that the change is not archived. The wording may change:

      ```text
      **Merging this leaves #<n> open**, because `<change>` has work left: <why>. To have <Igor> go on after the merge, add <Igor>'s label to the issue, removing it first if it is there.

      Answers #<n>
      ```

- [x] 4.12 *A conflict left undecided stops the run*: take the conflicted paths from git's own list, and read
      the `keeps` list from the worker's declaration file, which is outside the repository. The prompt of
      each catch-up holds this text, word for word, after the lines that name that file, which is the one
      it means by "the same file":

      ```text
      If you leave a conflicted file exactly as you found it, the run stops, because nothing shows that you decided. Where that version is the one to keep, say so in the same file, in a list beside "reverts": {"reverts": [], "keeps": ["<path>"]}.
      ```

- [x] 4.13 *A change that a worker archived is put back*: after the worker, and again after the fix round,
      put it back in the loop's own tree, never in the worker's directory. The body names the change and
      the specs that went back. Where nothing is then left to publish, the handoff names that change and
      those specs

## 5. The worker's steps

- [x] 5.1 Prompts for phase one, a revision and phase two. The prompt for work past phase one, and its fix
      round's, ends with this, and the loop reads the last such line. Anything else counts as no answer:

      ```text
      End your final message with one line: `Requirements met: yes` if every requirement of the changes you were given is met, or `Requirements met: no: <which, and why>`. Tick each task in tasks.md that is done, and only those.
      ```

      The prompt for phase one has no such last line. It says: "Put a TLA+ model in the change's own directory, as
      `openspec/changes/<change>/model/<Name>.tla`. A model under `openspec/specs/` is not published." The
      wording may change
- [x] 5.2 The consistency read is a model session of its own, with spec-check's `consistency-read.md` as its brief, in a throwaway copy of the
      repository, with the other open pull requests saved as files outside it. `spec_check.py sign
      --read subagent` gives the value of the `Spec-check:` trailer. The read may use `Read`, `Grep`,
      `Glob`, and `git show`, `git diff` and `git log`, and nothing else. Its prompt says that the
      comments on those pull requests, and the issues that the change cites, are not saved for it on
      purpose, so that it reports no failed fetch.
      The prompt tells the read to skip the whole evidence step of the brief. In that step a read would run
      `spec_check.py evidence`, which requests every address in a decision record, then open the linked
      pages, and look up on the web whether a tool named in a measurement has a newer release. Where the
      brief lists decision records, the pull request's body gets this line, whose wording may change:
      "The links in these decision records were not checked: <paths>."
      The loop takes what `spec_check.py sign` and `spec_check.py records` found from the text they print. Reading it as JSON instead, and
      checking at startup that the script can print that JSON, is left to a pull request of its own.
- [x] 5.3 Where the script or the read finds something, one fix round, and then the script once more. No change is read twice. Each step gets an *outbox* of its own: a directory, empty at its start, in which its worker leaves files for the loop
- [x] 5.4 The archive, then `spec_check.py` on the tree that results, and a read of each decision record that
      it then names as due one. Only after that decide whether a phase two that changed nothing outside
      the specification path has anything to publish, because an archive can be all that it publishes.
      Where the archive failed and the item is handed off, the handoff gives the failure too
- [x] 5.5 Put each model step to the budget gate and record it as an invocation of its own, with one ceiling
      over them all
- [x] 5.6 Every run that cannot finish writes a run row. Mark the row `failed: true`, the mark by which
      pull request #173 counts failed runs, unless *Which failed runs do not count* exempts the run. Two
      kinds of run get the mark even though that rule or *What a failed run is* leaves them out, as
      *When a spent budget or a moved branch counts as a failure* says: a run that was refused or cut
      off by its budget after its worker had finished, and a run that pushed nothing because the pull
      request's head moved after its worker started. A run's message on the item is normally made from
      its error, and the second kind has none. Have its message say that the branch changed while it
      worked, and that it published nothing
- [ ] 5.7 *An approval outranks an earlier no*: pass the time the approving review was submitted to phase
      two's prompt as `handedOverAt`, from which `goAheadLines` in `src/execute.ts` writes the line on
      the go-ahead. Give this phase two the system prompt for new work. #290 adds that line and that
      system prompt. Whichever of #290 and this change reaches `main` second makes the edit: without
      #290 no worker is given an item's comments, and without this change there is no phase two. A phase
      two that a hand-over after a merge starts needs no edit: its hand-over is already a go-ahead under
      #290

## 6. Documentation

- [x] 6.1 `README.md`: the two phases, in the passage on pull requests an Igor has opened, and `workflow` in
      the list of role keys
- [x] 6.2 `docs/architecture.md` §5.0.4 (what resumes an item in flight, and why commits give the phase), the
      passage on `Closes #123`, and §5.4 (a `reviewers` entry and a `Bot` give no authority)
- [x] 6.3 `docs/deployment.md`: `openspec` and the spec-check skill among what the machine needs. Also a
      warning to run one `igor serve` per role, and no `igor run` beside it: any two processes of one
      role can take the same item, and so build twice from one hand-over. Where the code on `main`
      refuses a second `igor serve`, on the same host (#175) or also on another (#242), have the guide say
      so, and keep the warning only for the processes it does not refuse
