## 0. Order and measurement

- [ ] 0.1 Four changes must be archived before this one, those on its proposal's `Builds on:`
      lines: `read-seat-windows-from-the-stream` (#143), `check-a-lore-repository` (#113),
      `seat-files` (#171) and `stopped-scope-visible` (#82); each number is the change's
      pull request. Tasks 0.3, 0.4, 5.1 and 6.2 each need the code of one of them
- [x] 0.2 In `src/github-adapter.ts`, set each candidate's repository from the item's own
      `repository` field, not from the source's `repo`. A query can hold a second `repo:`
      qualifier, and GitHub then returns items of both: on 2026-12-27 the first 100
      results of such a search held 82 items of `cli/cli` and 18 of `actions/checkout`
- [ ] 0.3 Once #82's code is on `main`, take the statuses 78 and 1 of 2.1, 2.2 and 2.4 from its
      refusal path, in place of `StartError.exitStatus` and the branch that reads it at the end of
      `src/cli.ts`
- [ ] 0.4 Once #171's code is on `main`, make the scope kind `repo` of 3.4 one of its read-cleared
      kinds, whose conditions a passing read clears, in place of the opening and clearing in `src/guard.ts` and `src/conditions.ts`

## 1. Reading a visibility

- [x] 1.1 Add `visibilityOf(repo)` to `src/github.ts`: `GET /repos/{owner}/{repo}` with the role's
      App installation token, returning `'public'`, `'private'` or `'internal'` from the
      `visibility` field, or failing where GitHub does not answer
- [x] 1.2 Add `mismatch(store, worked)`: true where the worked repository ranks below the store,
      in the order `private`, `internal`, `public`. The start check, the cycle's check, the check
      before a claim and the check before a write all call it
- [x] 1.3 Leave `publicStore` out of the comparison, since that setting can be out of date.
      `isPublic` (`src/github.ts`, which reads a repository's `private` flag) and the `publicStore`
      setting keep their other readers (`src/propose.ts`, `src/wiring.ts`)

## 2. The start check

- [x] 2.1 In `actAsApp` (`src/cli.ts`), after `startApp`'s check that the App can act on every
      repository the role works, and before discovery, compare the
      store with every repository that any role's sources name. On a mismatch, refuse to start,
      naming the store and each less visible repository: through #82's refusal path (exit 78), for
      `igor serve` and `igor run` alike. Read the other roles as `checkClaimingTracker`
      (`src/role.ts`) does, passing over one that fails to resolve
- [x] 2.2 A visibility read of a source's repository that GitHub does not answer ends the start of
      `igor serve` or `igor run` as #82's rule for an unanswered start check says (exit 1)
- [x] 2.3 A repository that only another role's sources name counts as `internal` where its read
      gets a 404, which rules out only that it is public. A refusal that rests on this says that
      GitHub answered with a 404
- [x] 2.4 Where the store's read returns no visibility, compare with the store as `public`. Where
      the cause is one #82's *A start failed by an outage or a refused credential exits 1* covers
      and the comparison then fails, the process exits 1 and says that the store's visibility could
      not be read

## 3. The cycle

- [x] 3.1 At each cycle, before triage, read the store's visibility once. Read once each
      repository that a candidate or an item of 3.9 comes from, and each repository with an open
      `repo:<owner>/<name>:visibility` condition
- [x] 3.2 Skip each candidate whose repository is a mismatch: no triage, no claim. Add it to the
      `skipped` list of `CycleReport` (`src/loop.ts`) with the stage `visibility`, and have
      `recordDecisions` write it with its item id, stage and outcome and no `reason`. Such a skip
      does not hold the source's watermark back
- [x] 3.3 A read GitHub does not answer leaves that repository's candidates unworked for the
      cycle, or every candidate where it is the store's read. It opens and clears no condition,
      holds each such candidate's source watermark back as an untriaged candidate's is, and is
      named in the cycle's report
- [x] 3.4 Add the condition scope kind `repo` to `scopeOf` in `src/conditions.ts`, for the key
      `repo:<owner>/<name>:visibility`, as #171's read-cleared kind: one failing read opens it. It
      stops no scope itself: the skip in 3.2, not the condition, keeps the repository's candidates
      from being worked. The row that opens it records the role and the key of the source that
      returned the item, as `sourceKey` (`src/discovery.ts`) builds it. An item a person named with
      `--claim` has no source. Where 4.1's read before a write opens the condition for one, the row
      records none, and 3.8 clears it at the next start
- [x] 3.5 The condition's report names the repository and the store, and its cure: make the store no
      more visible than the repository, or the repository at least as visible as the store. It names
      each visibility that would cure the mismatch, such as `private` for the store
- [x] 3.6 On `igor run <role> --claim <id>` (`src/cli.ts`), read the visibility of the store and of
      the item's repository before the claim. On a mismatch, or a read GitHub does not answer,
      claim nothing and print why
- [x] 3.7 With `--plan`, report the candidates a mismatch would skip and the items 3.9 would let go.
      Open and clear no condition, post nothing, release nothing, and write no triage record
- [x] 3.8 Clear an open visibility condition in two more cases. At a cycle, where the role is the one
      the opening row records and GitHub answers the repository's read with a 404. At a start whose
      start check passed, where every role's file loads and no role has the source the opening row
      records, or the row records none
- [x] 3.9 Each cycle, let go of each open item of a mismatched repository that carries the Igor's
      label while no run of the Igor is active on it. Find them with `tracker.directed`, which reads
      no watermark, in each repository the role's sources name and each with an open visibility
      condition. Include an item waiting for another holder or for work in flight, and one whose
      label the Igor set itself, which is a claim a stopped process left. Record each as 3.2 does.

      Take the steps of `handOff` (`src/handoff.ts`): post the text of 3.10, release, and post
      `stillHeld` where the release did not take. Two things differ from `handOff`:

      - The text ends in an HTML comment that marks it. Where the Igor posted a comment
        with that marker after the holder field was last set, and has posted no claim message since
        that comment, post nothing and only try the release.
      - Release only once that comment is on the item.

      Write no `deferred.json` entry, since the cause is Igor's setup and not the item.

      An item with an unanswered stop gets a stop receipt instead: `findDirected` (`src/loop.ts`)
      returns it as `stopped`, and `honourIdleStop` answers it, whatever the visibility reads say.
      Have `findDirected` search the repositories with an open visibility condition too
- [x] 3.10 The handoff's text, which review may reword. `<role>` is the role's name and
      `<owner>/<name>` the worked repository. The `Partial work` line stands only where an open pull
      request of the Igor's own is in flight for the item. The text does not name the store:

      ```text
      **<role>** released this — `<owner>/<name>` is less visible than the repository where **<role>** keeps its records, so **<role>** does not work here.

      **Done:** nothing beyond what this item already shows.
      **Left:** whatever this item still asks for. Anyone else can pick it up.
      **Partial work:** <url> — continue from it rather than starting over.

      Once `<owner>/<name>` is at least as visible as that repository, add the `igor:<role>` label again to have **<role>** try again.

      <!-- igor:visibility-mismatch -->
      ```

## 4. The write

- [x] 4.1 Add one function that every write of content to the state branch calls just before it. It
      takes each repository the content comes from, reads the visibility of the store and of each of
      those repositories once, and returns the repositories whose content the write leaves out: each
      that is a mismatch or whose read GitHub does not answer, or all of them where the store's read
      is not answered. The caller says which of them are the own repositories of the items the write
      is about, and the function opens the 3.4 condition on each of those that is a mismatch, and on
      no other. An item's repositories are its own and, where a comment in another repository asked
      for the work, that comment's. Nothing in the code finds such a comment yet, so no caller
      passes one, and the tests pass its repository to the function directly
- [x] 4.2 Call 4.1's function before writing a run's records (`src/execute.ts`). Where it returns
      any of the item's repositories, leave out of the records everything that counts as content
      under the requirement *What a run's content is*. `recordExecution` then writes no transcript,
      and leaves the `transcript` path out of the ledger row and out of the file it writes under
      `refusals/` when a provider refuses the run over a usage limit. It also leaves out the ledger
      row's `reason`, `changed`, `reverts` and `denials`, and the refusal file's `envelope`. It still
      writes every structured field, the run's cost, its outcome and its `cures` (the keys of the
      settings that would cure what stopped it) among them
- [x] 4.3 Just before publishing a pull request, read the visibilities of the store and of the
      item's repositories, without 4.1's function, since this read opens no condition. Name a
      transcript path in its body only where that read found no mismatch and was answered. Where 4.2
      then withholds the transcript, edit the pull request's body to remove the path. Try the edit
      once. Where it fails, add to the cycle's report, or to what `igor run <role> --claim` prints,
      that the pull request names a transcript that was not written
- [x] 4.4 `src/cli.ts` and `src/serve.ts` write a handed-back item to `deferred.json`, through
      `noteHandoff` (`src/deferred.ts`), before `recordExecution` runs. Call 4.1's function before
      that write. Where it returns any of the item's repositories, write the entry with its
      `fingerprint` and `at` and no `reason`. Make `reason` optional in `Deferral`, and have
      `src/loop.ts` print `handed back, unanswered` alone for an entry without one
- [x] 4.5 In `recordDecisions` (`src/loop.ts`), call 4.1's function with the repositories of each
      item the decisions name and, where one of the cycle's `failures` quotes text Igor did not
      write, with every repository the role's sources name and every other whose items or comments
      the cycle read. For such a failure, also pass a marker for an unknown repository. The function
      reads nothing for the marker, and returns it unless the store is private. Where the function
      returns any of an item's repositories, leave out the `reason` of each decision on that item.
      Where it returns a repository or the marker, write in place of a failed search's message only
      that the search failed, and what it searched. Where it returns a repository, also leave out
      every other of `failures` that quotes text Igor did not write

## 5. igor doctor

- [ ] 5.1 With the `igor doctor` command of #113, add the start check of 2.1 to its checks,
      invoked per role, never re-implemented, with the role's App key for its reads. Without that
      key, or where GitHub does not answer one of its reads, report as unchecked each comparison
      that needs the key or the read, and still report every mismatch the other comparisons
      find. Report each less visible repository once, naming every role whose sources name it

## 6. Tests

- [x] 6.1 Each scenario in this change's two spec deltas has a test, with GitHub's
      `visibility` answers stubbed: public, private, internal, a 404, and no answer. The
      scenarios about `igor doctor` are 6.2's
- [ ] 6.2 Each scenario about `igor doctor` has a test, built with 5.1

## 7. Docs

- [x] 7.1 In `README.md`'s *Setting up a lore repository*, replace "Public or private both work."
      with the text below, which may be reworded:

      ```text
      It must not be more visible than any repository your roles work on: Igor refuses to start
      when it is. Private ranks below internal, and internal below public. So a team
      with one private repository needs a private lore repository.
      ```
