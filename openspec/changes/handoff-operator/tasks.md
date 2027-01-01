## 1. The operator and the form of a mention

- [ ] 1.1 Give the `Tracker` interface in `src/adapter.ts` the two parts of *An adapter says how a
      person is mentioned*: whether a handle has the tracker's form, and the text of a mention. The
      GitHub adapter accepts `/^[A-Za-z0-9][A-Za-z0-9_-]*$/` and writes `@<login>`. A bot's login,
      which `loginOf` spells with `[bot]`, fails that form, so a handoff leaves out a bot that
      opened the item. Assignees need no such check: in GitHub's GraphQL schema each is a `User`,
      never a `Bot`. Verify with a test of each scenario in `test/adapter.test.ts`, using a second,
      fake adapter for *A tracker that writes mentions another way*.
- [ ] 1.2 Add `operator` to `ROLE_KEYS`, to the `Role` interface and to the merge in `src/role.ts`,
      with a role's value replacing its base's, and refuse a value the role's tracker does not
      accept. Have `src/role.ts` and the GitHub adapter use one copy of 1.1's pattern. Show
      `operator` in `explainRole`, as `(none)` where unset. Verify with a test of each scenario of
      *A role may name its operator* in `test/role.test.ts`.
- [ ] 1.3 Add this to `templates/org.yaml`, above `instructions`. The wording may not change:

      ```yaml
      # Who runs these Igors: one GitHub login, without the @. When an Igor stops because of a
      # problem of its own, such as a command it may not run or a model credential that is
      # refused, its handoff mentions this person first. Handoffs are comments on the issue, so
      # on a public repository anyone can read this login in them. Without an operator, a
      # handoff mentions only the issue's assignees and its creator. A role may name an operator
      # of its own.
      # operator: your-login
      ```

      Add `operator` to the list of role keys in `README.md` and in `igor.config.example.yaml`, and to
      the example role in `docs/architecture.md` as `operator: olivia`, commented
      `OVERRIDE: whom a handoff mentions first when the Igor is at fault`. Verify with
      `test/template.test.ts` and `test/documented-config.test.ts`.

## 2. The mention line

- [ ] 2.1 In `src/handoff.ts`, have `composeHandoff` open every handoff that mentions anyone with
      the mention line and a blank line. Use the form below, changing only the names. Each person
      appears once, under the first label that fits them, in the order shown, and a label with
      nobody to name is left out:

      ```text
      For @olivia (runs this Igor), @maya (assigned), @li (opened this).
      ```

      Don't change the sentence `composeHandoff` already writes, such as `alice or bob could pick this
      up.`: it has no `@`, so it notifies nobody. Verify with
      a test of each scenario of *A handoff mentions people in order*, *A handoff mentions no bot*
      and *A handoff assigns nobody* in `test/handoff.test.ts`.
- [ ] 2.2 Put the operator on the line first, labelled `runs this Igor`, unless the handoff needs
      nobody to fix the Igor, as *Which handoffs need nobody to fix the Igor* says. Then they are on
      the line only if they are an assignee or the creator, under that label. Give `composeHandoff`
      the run's cure keys for every kind of handoff: today `runClaimedItem` in `src/loop.ts` leaves
      them out for a `nothing-to-do` and for a `budget` one. Verify with a test of each scenario of
      *Which handoffs need nobody to fix the Igor* and of *When a handoff mentions the operator*.
      Also test a run that recorded a cure key before the provider cut it off with a stated return:
      its handoff mentions the operator first.
- [ ] 2.3 Treat a `budget` handoff as *When an Igor is waiting for capacity* says. The Igor is
      waiting where the handoff gives a `resetAt`, approximate or not, and every seat in
      `passedOver` has the verdict `spent` or `share`. The verdict `no-figure` keeps the Igor from
      counting as waiting, because that seat stays out until a person runs `igor observe` or
      declares its capacity. Pull request #171 adds three verdicts that no person has to act on, so
      treat them as `spent`: `holding` (at its reserve line), `unread` (the Igor reads it itself)
      and `outranked` (another seat had more left). Today `composeHandoff` is given no `passedOver`
      for a run that the provider cuts off. Give it the seats that the Igor passed over when it
      chose that run's seat. Verify with a test of each scenario of that requirement. Also test a
      run that the provider cuts off while a fault keeps another seat out: its handoff mentions the
      operator first. If #171 has not merged, add its three verdicts to the body of its issue, #148.
- [ ] 2.4 Mark the `failed` results in `src/execute.ts` that *When a run left a conflict* covers, so
      that their handoffs need nobody to fix the Igor. There are four: the worker threw the merge
      away; it left markers; the Igor refused its resolution because it undid a base change that the
      worker did not declare; and the branch still conflicts after the resolution was published.
      Pull request #137 adds a fifth, for a conflict that has no markers and that the worker did not
      touch, such as one in a binary file or a link. If #137 has merged, mark that one and test it.
      If not, add to the body of its issue, #134, that #137 must mark and test it. Verify with a
      test of each scenario of that requirement.
- [ ] 2.5 Pass the handoff's text below the mention line through `notifyingNobody` in
      `src/github-text.ts`, which pull request #140 adds, in one call over the whole text, not one
      call for each quotation. That function leaves an `@` in a code block alone. So a quotation
      that is a code block by itself would keep its `@`, which would notify someone once the
      handoff's sentence around it ended the code block. Build this after #140 has merged. #140
      passes the whole of each reply through `notifyingNobody`; where the reply is a handoff, leave
      its mention line out of that pass. Verify with a test of each scenario of *Quoted text in a
      handoff notifies nobody* and of *A handoff that is a reply still mentions people*.
- [ ] 2.6 Pull request #216 also puts mentions in a handoff: under each question, a tag line that
      mentions one person. Whichever of #216 and this change lands second must do three things:
      1. Keep the mention line above the first question, so that the people on it are mentioned before
         anyone on a tag line. #216 starts a handoff with the line `<!-- igor:handback -->` and, in a
         reply, an `In reply to` line. Put the mention line directly below those.
      2. Leave the mention line out of the `notifyingNobody` pass that #216's task 4.1 makes over a
         handoff that answers a mention, as *A handoff that is a reply still mentions people* requires.
      3. Leave the tag lines out of 2.5's pass where the handoff answers no mention. Where it answers
         one, #216 itself says what happens to them.

      If #216 has merged, verify with a test of a handoff that holds a question, and one that also
      answers a mention: in both, the mention line comes before the question and notifies the people
      on it. If #216 has not merged, this task writes no code: add these three things to the body of
      #216's issue, #215.
- [ ] 2.7 In `docs/architecture.md` §6.4, say whom a handoff mentions, in what order, and when the
      operator comes first. Verify by reading the section against the `graceful-handoff` delta.
