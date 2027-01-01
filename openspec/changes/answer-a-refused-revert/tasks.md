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

      Should the Igor undo what `main` did to these paths? If only to some, say which.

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
      the hidden line. Write each path as a JSON string, with `<` and `>` as in 1.3. Replace `main` with
      the base branch's name. **Otherwise the wording is fixed:**

      ```
      An earlier run on this conflict was refused, because its resolution would have undone what main did
      to the paths below. The comment marked "handoff" asked a person whether to undo each.

      Where a comment marked "answer" agrees to undo main's change to one of these paths, undo it: make the
      file exactly what it is on the pull request's branch, without main's change. The list names a copy
      of that version, or says that the branch has no such file, and then you delete it. Then add the path
      to the declaration file named above, with the version listed here. This goes before the rules
      against reverting a side wholesale and touching files the merge did not conflict on. Where the list
      says "no copy", leave that path as it is, don't declare it, and say at the end that you couldn't
      undo it.

      An answer covers only the paths it agrees to. Where answers disagree, follow the newest. No answer
      covers a path listed as changed since the question. For a path that no answer covers, this list
      changes nothing: follow the instructions above.

      <asked-reverts>
      - "src/config.ts": deleted; on the branch: /tmp/igor-outbox/before/1
      - "src/retry.ts": 9f2c4a1 (changed since the question); on the branch: /tmp/igor-outbox/before/2
      - "src/new.ts": 41d0b7e; on the branch: no file
      - "vendor/lib": 77ac019; on the branch: no copy
      </asked-reverts>
      ```

- [ ] 2.3 Before the worker starts, write each copy that the list names into the run's outbox, from the
      blob on the pull request's branch (`head` in `BaseChange`). The worker needs it because the merged
      tree no longer holds that content, and the prompt tells it not to run git. The merge base's blob
      (`before`) would be wrong: it would also drop what the pull request itself changed. Number the
      copies, so that no path becomes a file name. Say `no copy` where either side holds a submodule or a
      symbolic link, where the branch's file is not UTF-8 text, and where the base deleted an executable
      file, which would come back without its executable bit. `BaseChange` holds no modes: add both sides'.
- [ ] 2.4 Correct the comments that this makes false: in `conflictPrompt`, that only conflicted paths are
      listed; and on `outbox` and `DECLARATION_FILE`, that the directory is empty when the worker gets it
      and only the worker writes there.

## 3. Tests

- [ ] 3.1 Test each scenario of the delta spec. For *A yes about a path the merge did not conflict on*,
      check that the worker's prompt holds the path and its base state. For *Someone who can't answer
      says yes*, check that the prompts with and without the comment differ only in that comment. Also
      check that a path holding `@` and `&#64;` is read back exactly from a posted handoff, since
      `notifyingNobody` alters both.

## 4. Documentation

- [ ] 4.1 In `docs/architecture.md` §6.7.2b, add that the handoff asks about the refused paths, and that
      a marked answer reaches the next worker, which still has to declare the revert. In §6.4, add a
      refused revert to the kinds of stop after which nobody has to fix the Igor.
- [ ] 4.2 In the archived `design.md` of `guard-silent-reverts`, add a sentence naming *A person can
      agree to a revert* in two places: §Open, which asks how a person's answer could reach the next
      run, and the section on `<base-versions>`, which says that a revert of an unconflicted path can
      only be refused.
