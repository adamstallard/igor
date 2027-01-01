## 1. The handoff asks

Build this on the branch of [#292](https://github.com/adamstallard/igor/pull/292), which includes
[#141](https://github.com/adamstallard/igor/pull/141) and
[#290](https://github.com/adamstallard/igor/pull/290). Build it after
[#120](https://github.com/adamstallard/igor/pull/120), whose code fits a list of paths into a comment,
and after [#125](https://github.com/adamstallard/igor/pull/125), which has the check for undeclared
reverts also cover a file that the pull request's branch renamed. Here a path's *base state* is what a
declaration of it has to name: the field `discards` of `Undone`, the type `undone()` returns for each
revert it finds.

- [ ] 1.1 Have `execute` return every revert the refused resolution would make, each with its path and
      base state. Include the declared ones: a prompt marks only the answers to the newest handoff, so a
      path agreed to before has to be asked about again.
- [ ] 1.2 Give `HandoffReason` a kind for a refused revert, which `composeHandoff` words as below. This
      wording replaces today's failure sentence, which lists the refused paths itself. The sentence
      saying how to restart the item follows as its own paragraph. In the sample, `acme/web#12` stands
      for the pull request and `main` for the base branch. Write each path in a code span that no
      character in the path can end. What the base did is `deleted it`, `added it` or `changed it`. Leave out
      a paragraph that has no paths to list, and the sample's last line where every path fits. **Otherwise the
      wording is fixed:**

      ```
      Resolving the conflict in acme/web#12 would undo some of what `main` did, so nothing was published.

      Should the Igor undo what `main` did to these paths? Each would then be as the pull request's branch has it, or gone if the branch has nothing there. If only to some, say which.

      - `src/config.ts`: `main` deleted it
      - `src/retry.ts`: `main` changed it

      The Igor can't undo what `main` did to these paths, because their names are not text. A person has to do it.

      - `docs/caf\xe9.md`: `main` changed it

      3 more paths did not fit in this comment.
      ```

- [ ] 1.3 End that handoff with a hidden line, as #141 does for its question about a close. It holds the
      pull request and, for each path asked about, the path and its base state, as JSON. Write `<` and
      `>` in it as `\u003c` and `\u003e`, so that no path can end the hidden line. Write `&` and `@` as
      `\u0026` and `\u0040`, because `notifyingNobody` alters each `@` in a handoff, and each HTML
      entity for one. Count the line toward the host's limit.
- [ ] 1.4 In `execute`, spread `nobodyToFix` into the result for a refused revert, as the result for
      conflict markers does. `mentionLine` already handles a run that recorded a cure key. The scenario
      *A resolution that undoes a change on the base branch*, which #292 adds to `graceful-handoff`,
      says that this handoff mentions the operator first. Change it in #292's delta spec or, once that
      is archived, in the main spec: add "and the run records no cure key" to its WHEN, and make its
      THEN "the handoff mentions the operator only if they are an assignee or the creator". Change the
      test in `test/loop.test.ts` that is tagged with it, and the comments that list which causes set
      `nobodyToFixIgor`, the field that `nobodyToFix` holds.

## 2. The next worker is told

- [ ] 2.1 Read the hidden line from the handoff that the prompt marks, where the Igor's own account
      posted that handoff, the line names the pull request in conflict, and no later comment by that
      account holds such a line. Keep the paths nowhere else.
- [ ] 2.2 Where that gives paths, have `conflictPrompt` add the text below, after the `<base-versions>`
      block. Leave out a path to which this run's merge brings no change from the base. For each other
      path, give its current base state: `after` of this run's `BaseChange`, or `deleted` where the
      `BaseChange` has no `after`. Add `(changed since the question)` where it differs from the one in
      the hidden line, and `; the branch has nothing there` where the `BaseChange` has no `head`. Write
      each path as a JSON string, with `<` and `>` as in 1.3. Replace `main` with the base branch's
      name. **Otherwise the wording is fixed:**

      ```
      An earlier run on this conflict was refused, because its resolution would have undone what main did
      to the paths below. The comment marked "handoff" asked a person whether to undo each.

      Where a comment marked "answer" agrees to undo main's change to one of these paths, add the path to
      the declaration file named above, with the id or the word "deleted" that follows it in the list as
      "discards". The Igor then publishes that path as the pull request's branch has it, whatever you leave
      there. So don't edit it. Where it is in conflict, leave it that way, whatever the other instructions
      say about conflicts. Make the rest of your resolution fit the branch's version of it. That version is
      not in the working tree, so you can't test with it: say at the end what you couldn't test.

      An answer covers only the paths it agrees to. Where answers disagree, follow the newest. No answer
      covers a path listed as changed since the question. For a path that no answer covers, this list
      changes nothing: follow the other instructions.

      <asked-reverts>
      - "src/config.ts": deleted
      - "src/retry.ts": 9f2c4a1 (changed since the question)
      - "src/new.ts": 41d0b7e; the branch has nothing there
      </asked-reverts>
      ```

- [ ] 2.3 Correct the comment in `conflictPrompt` that says the prompt lists only conflicted paths.

## 3. The Igor makes the revert

- [ ] 3.1 In `execute`, once the declarations are read and before anything judges what `changes()`
      returned, drop the entries for each agreed path, and for the file that git put beside it under a
      made-up name, which `changes()` reports with the path. `resolve` lays its entries over the branch's
      own tree, so a path with no entry keeps what the branch has there, mode included, or stays absent.
- [ ] 3.2 For *An agreed path that rules out another*, look for entries under an agreed path that the
      branch has, and for an entry that such a path lies under. Drop the ones the base added, so that
      `undone()` reports their loss. If the worker added one, publish nothing and hand off.
- [ ] 3.3 Name each agreed path in `reverts`, the result's list of declared reverts, also where `undone()` does not report it, as for a file in
      conflict that both sides changed.

## 4. Tests

- [ ] 4.1 Test each scenario of the delta spec. For *A yes about a path the merge did not conflict on*,
      check that the worker's prompt holds the path and its base state. For *Someone who can't answer
      says yes*, check that the prompts with and without the comment differ only in that comment. For
      *The branch's version is put back*, use a text file, a binary file, an executable file, a
      symbolic link, a submodule and a file the branch renamed, each edited by the worker. Also check
      that a path holding `@` and `&#64;` is read back exactly from a posted handoff, since
      `notifyingNobody` alters both.

## 5. Documentation

- [ ] 5.1 In `docs/architecture.md` §6.7.2b, add that the handoff asks about the refused paths, and that
      a marked answer reaches the next worker, which declares the revert for the Igor to make. In §6.4,
      add a refused revert to the kinds of stop after which nobody has to fix the Igor.
- [ ] 5.2 In the archived `design.md` of `guard-silent-reverts`, add a sentence naming *A person can
      agree to a revert* in two places: §Open, which asks how a person's answer could reach the next
      run, and the section on `<base-versions>`, which says that a revert of an unconflicted path can
      only be refused.
