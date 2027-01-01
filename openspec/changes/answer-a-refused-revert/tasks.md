## 1. Before building

Build this once these pull requests have merged. Each is listed with a requirement that it adds and
this change uses.

- [ ] 1.1 [#290](https://github.com/adamstallard/igor/pull/290): *An item's comments go to triage and
      to its run*. It gives the worker a person's reply in words.
- [ ] 1.2 [#141](https://github.com/adamstallard/igor/pull/141): *Only a writer answers a deferral*.
      Use its `mayWrite`, and its test of whether a comment's author may answer.
- [ ] 1.3 [#137](https://github.com/adamstallard/igor/pull/137): *An artifact carries a changed path as
      the tree holds it*. Use its `undone()`, which also handles symbolic links and submodules.
- [ ] 1.4 [#120](https://github.com/adamstallard/igor/pull/120): *A message naming paths keeps within
      the host's limit*. Use its code to fit the refused paths and their replies into a handoff.
- [ ] 1.5 [#217](https://github.com/adamstallard/igor/pull/217): *Every write to the state branch, and
      every text the Igor posts to a tracker or code host, is redacted*. Use its redaction to tell
      whether a path would be changed.

## 2. The handoff and the words it uses

- [ ] 2.1 Print one authorising reply for each refused path, in a fenced code block whose fence is
      longer than any run of backticks in the path. **Use this form exactly. Changing it needs the
      agreement of whoever reviews this change:**

      ```
      igor: declare
      - path: src/config.ts
        discards: 9f2c4a1
      ```

- [ ] 2.2 `discards` takes the same values as in the worker's declaration: the whole id git holds for
      the path in the base, which the example in 2.1 shortens, or the word `deleted` where the base
      deleted the path.
- [ ] 2.3 Put this above each reply, with the base branch's name in place of `main`. The wording may
      change:

      ```
      To let a later run undo what main did to this path, someone with write access can post this as
      a new comment here, with nothing else in it. If you edit the comment later, it does not count.
      ```

- [ ] 2.4 Where the same path was authorised for a base state the base no longer holds, put this above
      the text in 2.3. The wording may change:

      ```
      This was authorised before, but the base has changed this path since. That answer was about the
      version the base held then, so it does not cover this one.
      ```

- [ ] 2.5 Where the spec has a handoff print no authorising reply, say that the revert has to be made
      by hand.
- [ ] 2.6 [#292](https://github.com/adamstallard/igor/pull/292) passes a handoff's text through a
      function that stops each `@` from notifying anyone. If #292 has merged, leave the authorising
      replies out of that pass, since it can change a path that holds an `@`.

## 3. Reading an authorisation

- [ ] 3.1 After the worker ends, compute the reverts to refuse, each with its artifact, path and base
      state. Only where there is one, read the item's comments again.
- [ ] 3.2 Read the whole body of each comment. Take CRLF as a line break, since GitHub's web page sends
      it. A comment that is not one or more whole authorising replies, with only blank space around
      them, holds none.
- [ ] 3.3 Count a comment only where a handoff older than it, by the Igor's own account on the same
      item, holds the same authorising reply and names the pull request that the Igor has open for the
      item now.
- [ ] 3.4 Have the tracker adapter say whether a comment was edited. On GitHub, read the comment's
      `lastEditedAt` from GraphQL: it is null for a comment nobody edited.
- [ ] 3.5 The matching function takes the computed refusals and the parsed authorisations, and no
      comment text, so nothing else a comment says can reach the decision.
- [ ] 3.6 Read the edit state and the author's write access only for a comment that matches a computed
      refusal, or that 2.4 would report as expired.
- [ ] 3.7 Name the authoriser's login in the commit message, in the note on the item and in the run
      record. Write it without an `@`.

## 4. Tests

- [ ] 4.1 A test of each scenario of the delta spec, each seen to fail before the code it checks is
      written

## 5. Documentation

- [ ] 5.1 `docs/architecture.md`'s section on an undone base change (§6.7.2b) says that a person's
      reply can also let an undone base change be published, and that the reply is matched, not read
      for its meaning
- [ ] 5.2 In `guard-silent-reverts`' `design.md`, §Open asks how a person's answer could reach the next
      run. Add a sentence there saying that `answer-a-refused-revert` answers it
