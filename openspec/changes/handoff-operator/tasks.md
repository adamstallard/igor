## 1. The operator and the form of a mention

- [x] 1.1 Give the `Tracker` interface in `src/adapter.ts` the two parts of *An adapter says how a
      person is mentioned*: whether a handle has the tracker's form, and the text of a mention. The
      GitHub adapter accepts `/^[A-Za-z0-9](_?[A-Za-z0-9]|-)*$/` and writes `@<login>`. A bot's login,
      which `loginOf` spells with `[bot]`, fails that form, so a handoff leaves out a bot that
      opened the item. Also leave out an assignee whose login fails the form, such as one that starts with
      a hyphen. Verify with a test of each scenario of *An adapter says how a person is mentioned* and of *The form of a GitHub login*. The one of *A tracker
      that writes mentions another way* is in `test/handoff.test.ts`, with a fake adapter, and the others
      are in `test/adapter.test.ts`.
- [x] 1.2 Add `operator` to `ROLE_KEYS`, to the `Role` interface and to the merge in `src/role.ts`,
      with a role's value replacing its base's, and refuse a value that the tracker adapter does not
      accept, as 1.1 provides, so that GitHub's pattern stays in its adapter. GitHub's
      adapter is the only one there is, so it checks every role's value, whatever tracker the role's
      `sources` name, and even if the role has none: `igor run --claim` can still work a GitHub issue
      with that role. Show `operator` in `explainRole`, as `(none)` where unset. Verify with a test
      of each scenario of *A role may name its operator* in `test/role.test.ts`.
- [x] 1.3 Add this to `templates/org.yaml`, above the comment that introduces `instructions`. The
      wording of the block below is settled, so copy it word for word:

      ```yaml
      # The person responsible for the Igors whose roles inherit this file: one GitHub login, without
      # the @. When an Igor stops because of a problem of its own, such as a command it may not run or
      # a model credential that is refused, it hands the work back in a comment on the issue, and that
      # comment names this person ahead of anyone else it mentions. Where the issue is public, anyone
      # can read that comment, and so the login. Without an operator, the comment mentions only the
      # issue's assignees and its creator. A role that names an operator of its own uses that one
      # instead of this one.
      # operator: your-login
      ```

      Add `operator` to the list of role keys in `README.md` and in `igor.config.example.yaml`, and to
      the example role in `docs/architecture.md` as `operator: olivia`, commented
      `OVERRIDE: whom a handoff mentions first when the Igor itself may need fixing (§6.4)`. Verify with
      `test/template.test.ts` and `test/documented-config.test.ts`.

## 2. The mention line

This section is built on the branch of pull request #140, which adds `notifyingNobody`, the function that
2.5 uses. That branch doesn't hold pull requests #143 and #171, which change the set of `SeatVerdict` values,
the budget gate's reasons for choosing a seat or not, that 2.3 uses. Task 2.8 covers their changes.

- [x] 2.1 In `src/handoff.ts`, have `composeHandoff` put the mention line and a blank line at the
      top of every handoff that has somebody to mention. Use the form below, changing only the names. Each person
      appears once, letter case ignored as GitHub ignores it, under one label: `runs this Igor`
      where 2.2 puts the operator first, else `assigned`, else `opened this`. A label with nobody to
      name is left out:

      ```text
      For @olivia (runs this Igor), @maya (assigned), @li (opened this).
      ```

      Don't change the sentence `composeHandoff` already writes, such as `alice or bob could pick this
      up.`: it has no `@`, so it notifies nobody. Verify with
      a test of each scenario of *A handoff mentions people in order*, *A handoff mentions no bot*
      and *A handoff assigns nobody* in `test/handoff.test.ts`.
- [x] 2.2 Add `nobodyToFixIgor?: true` to `Handoff` in `src/handoff.ts`, and give `composeHandoff` the
      run's cure keys for every kind of handoff, `nothing-to-do` and `budget` ones included. A cure key
      names what stopped a run and a person can put right, such as a refused command. Where the field is set and the run recorded no
      cure key, the operator is on the line only if they are an assignee or the creator, under that
      label. Otherwise they come first, labelled `runs this Igor`. `composeHandoff` decides this from
      those two values alone. Only the code that knows why a run stopped sets the field, so a stop that
      nobody classified mentions the operator.

      Set it for every `nothing-to-do` handoff, except where the worker reported an error of its own: that
      worker failed before it could tell whether there was anything to do. So it is set for a worker that needs an answer or the item
      reassigned. It is also set for a worker that finished without changing anything and gave no reason, since
      the Igor cannot tell why. 2.3 sets the field for an Igor that is waiting for capacity, and 2.4 for a
      run that left a conflict.
      Verify with a test of each scenario of *When a handoff mentions the operator* and of *Which
      handoffs need nobody to fix the Igor*. Also test a run that recorded a cure key before the provider
      cut it off, where the handoff states when capacity returns: it mentions the operator first.
- [x] 2.3 Set the field for a `budget` handoff as *When an Igor is waiting for capacity* says: where the
      handoff gives a `resetAt`, approximate or not, and no seat of the role needs a person to act. Have
      the budget gate in `src/budget.ts` say whether any seat does:
      1. Give every `SeatVerdict` an entry in a `Record<SeatVerdict, boolean>` that says whether a
         person has to act, so that a verdict added without one does not compile. These are yes:
         `absent` (named by the role but not declared), `credential` (its token can't be read),
         `rejected` (the provider refused its token) and `no-figure` (it has a reserve but no capacity
         figure, so it stays shut until a person supplies one). The others are no: `spent`, `share` and
         `chosen`. But a `spent` seat needs a person too where its reset won't open it, because it
         would stay shut even with nothing spent.
      2. Judge every seat of the role, those listed after the chosen one included.
      3. For a run that the provider cuts off, use the verdicts from when its seat was chosen, with that
         seat's own verdict changed from `chosen` to `spent`.

      Verify with a test of each scenario of *When an Igor is waiting for capacity*. Also test a run that
      the provider cuts off while a fault keeps out a seat listed after its own: its handoff mentions the
      operator first.
- [x] 2.4 Have `src/execute.ts` say when a run left a conflict, as *When a run left a conflict*
      says, and set the field for it. There are three such results, each only where a worker was
      sent and finished: the worker threw the merge away; it left markers; and the branch still
      conflicts after the resolution was published. Pull request #137 adds a fourth, under the same
      limit: what it calls a *conflict left alone*. If #137 has merged, set the field for it and
      test it. If not, add to the body of its issue, #134, that #137 must do so. Verify with a test
      of each scenario of that requirement.
- [x] 2.5 Pass the handoff's text below the mention line through `notifyingNobody` in
      `src/github-text.ts`, which pull request #140 adds, in one call over the whole text, not one
      call for each quotation. That function leaves an `@` in a code block alone. So a quotation
      that is a code block by itself would keep its `@`, which would notify someone once the
      handoff's sentence around it ended the code block. #140 passes the whole of each reply through
      `notifyingNobody`; where the reply is a handoff, leave its mention line out of that pass.
      Verify with a test of each scenario of *Quoted text in a handoff notifies nobody* and of *A
      handoff that is a reply still mentions people*.
- [x] 2.6 Each pull request below also changes what a handoff holds. If one has merged when you build
      this, do its steps here. If not, add its steps to the body of its issue, for whoever builds it.
      1. #257 (issue #266) and #216 (issue #215) start a handoff that answers a mention with an
         `In reply to` line, and #216 starts every handoff with `<!-- igor:handback -->`. Where a
         handoff starts with either line or both, put the mention line directly below them, not first as
         2.1 says. Test where it is.
      2. Both also pass such a handoff through `notifyingNobody`. Leave the mention line out of that
         pass, as *A handoff that is a reply still mentions people* requires. Test that the people on
         it are notified.
      3. #216 puts a tag line, which mentions one person, under each question. Keep the mention line
         above the first question, and leave the tag lines out of 2.5's pass, which would silence them.
         In a handoff that answers a mention, #216 silences the tag lines on purpose: keep that. Test
         that a tag line notifies its person in the first kind of handoff and nobody in the second.
      4. #216 keeps some questions out of the handoff. The people on the item can't answer a question
         they can't see, so this is an exception to 2.2: where a worker stopped for an answer that the
         handoff doesn't ask for, leave `nobodyToFixIgor` unset. Test that the handoff mentions the
         operator first.
      5. #150 (issue #149) words several handoffs itself, on the item and on the pull request, without
         `composeHandoff`'s opening words. Put the mention line on every one of them, and test each.
      6. #138 (issue #130) prints a reply for a person to copy, which has to stay exact. Leave it out of
         2.5's pass, and put it in a code block so that an `@` in it notifies nobody. Test both with a
         path that holds an `@`.
- [x] 2.7 In `docs/architecture.md` §6.4, say whom a handoff mentions, in what order, and when the
      operator comes first. Verify by reading the section against the `graceful-handoff` delta.
- [ ] 2.8 Fit this change's code to two pull requests: #143 (`seat-from-stream`), and #171 (`seat-files`),
      which is stacked on it. Each step below names one of them. Where that one merges before #292, which
      holds this change, do the step on #292's branch, while merging `main` into it. Where #292 merges
      first, do the step on the named pull request's branch, while merging `main` into that. Steps 1 and 2 add verdicts to `NEEDS_A_PERSON`,
      2.3's record of whether a person has to act, in `src/budget.ts`. The merged code doesn't compile
      until every verdict has its entry there.
      1. #143: answer no for `holding` (the seat is at its reserve line) and `unread` (the Igor hasn't
         read the seat's use yet, and will by itself). Remove the entry of `no-figure`, a verdict that #143
         drops. Also remove the part of `seatsNeedAPerson` that judges a seat as if nothing were spent, and
         its tests: that part finds a seat with no capacity figure, or with one so tiny that the reserve takes
         all of it, and #143 no longer judges a seat by such a figure.
      2. #171: answer yes for `decrypt` (the seat's token can't be decrypted) and `file` (the seat's file is
         malformed), and no for `outranked` (another seat had more left).
      3. #171: `isLogin` in `src/seat-file.ts` and `githubPeople.isHandle` do the same job with the same
         pattern. Keep one function for both. Either can stay.

      Test each of the five verdicts in steps 1 and 2 with a seat that has it, listed beside a spent seat
      whose return is known. Where the answer is yes, the handoff mentions the operator first. Where it is
      no, it mentions the operator only if they are an assignee or the author.
