## 1. The operator and the form of a mention

- [ ] 1.1 Give the `Tracker` interface in `src/adapter.ts` the two parts of *An adapter says how a
      person is mentioned*: whether a handle has the tracker's form, and the text of a mention. The
      GitHub adapter accepts `/^[A-Za-z0-9][A-Za-z0-9_-]*$/` and writes `@<login>`. A bot's
      login, which `loginOf` spells with `[bot]`, fails that form, so a handoff leaves the bot out.
      GitHub's `assignees` field lists only users, so an assignee is never a bot.
      Verify with a test of each scenario in `test/adapter.test.ts`, using a second, fake adapter for
      *A tracker that writes mentions another way*.
- [ ] 1.2 Add `operator` to `ROLE_KEYS`, to the `Role` interface and to the merge in `src/role.ts`,
      with a role's value replacing its base's, and refuse a value the role's tracker does not accept. `src/role.ts`
      and the GitHub adapter share one copy of the GitHub form. Show `operator` in
      `explainRole`, as `(none)` where unset. Verify with a test of each scenario of *A role may name
      its operator* in `test/role.test.ts`.
- [ ] 1.3 Add this to `templates/org.yaml`, above `instructions`. The wording may not change:

      ```yaml
      # Who runs these Igors: one GitHub login, without the @. When an Igor stops because of a
      # problem of its own, such as a command it may not run or a spent budget, its handoff
      # mentions this person first. Handoffs are comments on the issue, so on a public repository
      # anyone can read this login there. Left out, a handoff mentions only the issue's assignees
      # and its creator. A role may name an operator of its own.
      # operator: your-login
      ```

      Add `operator` to the list of role keys in `README.md` and in `igor.config.example.yaml`, and to
      the example role in `docs/architecture.md` as `operator: olivia`, commented
      `OVERRIDE: whom a handoff mentions first when the Igor is at fault`. Verify with
      `test/template.test.ts` and `test/documented-config.test.ts`.

## 2. The mention line

- [ ] 2.1 In `src/handoff.ts`, have `composeHandoff` put the mention line after the handoff's other
      text, as its last line. If pull request #216 has merged, a handoff on a Linear item can have to
      end with a line saying where answers are read; put the mention line just above that one. Use the form below,
      changing only the names. Each person appears once, under the first label that fits them, in the order shown, and a label
      with nobody to name is left out:

      ```text
      For @olivia (runs this Igor), @maya (assigned), @li (opened this).
      ```

      Don't change the sentence `composeHandoff` already writes, such as `alice or bob could pick this
      up.`: it has no `@`, so it notifies nobody. Verify with
      a test of each scenario of *A handoff mentions people in order* and of *A handoff assigns
      nobody* in `test/handoff.test.ts`.
- [ ] 2.2 Put the operator on the line as *When a handoff mentions the operator* says: for a `budget`
      handoff, which covers every way of having no seat to spend, refused credentials included; for a
      `failure` handoff; and for any handoff whose run recorded cure keys. `runClaimedItem` in
      `src/loop.ts` doesn't give `composeHandoff` the cure keys of a `nothing-to-do` run, so give it
      them. Verify with a test of each scenario of that requirement. If pull request #228, which has a
      stuck condition end runs under way, has merged, also test that such a run's handoff mentions the
      operator.
- [ ] 2.3 Pass the words a handoff quotes, such as the worker's reason or an error's text, through
      `notifyingNobody` in `src/github-text.ts`, which pull request #140 adds. Build this
      after #140 has merged. #140 passes the whole of each reply through `notifyingNobody`; where the
      reply is a handoff, leave its mention line out of that pass. Verify with a test of each scenario of
      *Quoted text in a handoff notifies nobody* and of *A handoff that is a reply still mentions
      people*.
- [ ] 2.4 In `docs/architecture.md` §6.4, say whom a handoff mentions, in what order, and when the
      operator comes first. Verify by reading the section against the `graceful-handoff` delta.
