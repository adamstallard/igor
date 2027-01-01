## 1. The requirements

- [x] 1.1 The delta spec adds three `task-execution` requirements: *The artifact carries no change
      the worker did not make*, *What counts as an untouched file* and *An untouched file keeps
      the blob the index held*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each

## 2. Names as the disk holds them

- [x] 2.1 Build sections 2 and 4 on the code of the change `carry-what-a-tree-holds`, which pull
      request [#137](https://github.com/adamstallard/igor/pull/137) carries, and archive
      `carry-only-what-happened` after `carry-what-a-tree-holds`, since *An untouched file keeps
      the blob the index held* is an exception to requirements that `carry-what-a-tree-holds`
      adds. All the code below is in `src/worktree.ts`
- [x] 2.2 In `CloneProvider.provision`, pass `-c core.precomposeunicode=false` to `git clone`. The
      clone's configuration then holds two values, `true`, which git writes itself, and after it
      `false`. Git uses the last one. The checkout, `merge()` and the worker's own git then use
      `false`. Without this, on macOS, a worker's `git add -A` puts in
      the index a second name for each file whose name HEAD holds decomposed
- [x] 2.3 In `OwnGit.over`, write `core.precomposeunicode = false` to the git directory's
      configuration after the recorded configuration. `git init` writes `true` there. The
      configuration that `beforeWorker()` recorded from the clone holds 2.2's `false`, but
      `changes()` can also run where `beforeWorker()` never did, and then `true` would stand.
      `heldByHead` then needs no `-c core.precomposeunicode=false` of its own
- [x] 2.4 Remove `asGitSpells`. It converts a directory's name to composed form, as git does by
      default, and `closedDirectories` uses it for each directory that execution cannot list or
      enter. `closedDirectories` then asks git about, and reports, the name on disk. `pathKey`,
      which tells whether macOS takes two names for one, stays, because macOS still does. In
      `test/unreadable.test.ts`, the test *knows a directory by any spelling macOS takes for it*
      changes: the directory is reported by its decomposed name, and an ignore rule covers a
      directory only where the rule names it in the form it has on disk

## 3. Tests of section 2 and of merges

- [x] 3.1 On macOS, over a clone that `CloneProvider.provision` made of a repository whose HEAD
      holds a file under a decomposed name:
      - nothing is published where the worker changes nothing, or runs only `git add -A`
      - where the worker edits the file, the artifact has one entry, under the decomposed name
      - where the worker adds a file to a directory whose name HEAD holds decomposed, the artifact
        has one entry, under that directory name
      - where the worker deletes the file and creates it again under the composed name, the
        artifact adds the new name, and does not remove the old one
      - where `.gitignore` names a directory in composed form, its name on disk is decomposed, and
        the worker writes a file into it, the artifact carries the file
- [x] 3.1a On macOS, over a clone made the same way on a scratch HFS+ volume, which the test makes
      with `hdiutil`, of a repository whose HEAD holds a file under a composed name: where the
      worker changes nothing, the artifact adds that file under its decomposed name
- [x] 3.2 Skip 3.1 and 3.1a on other systems, where git never converts a name. The skip message
      says why
- [x] 3.3 Two mutation checks on macOS. Remove 2.2's setting and confirm that 3.1's `git add -A`
      test goes red. Remove 2.3's and confirm that the existing test of a decomposed name's
      removal, in `test/worktree.test.ts`, goes red. That test calls `changes()` with no
      `beforeWorker()`, so only 2.3 turns the setting off there
- [x] 3.4 A test of a resolution, which is a run whose worker resolves a conflicted merge of the
      base branch into an artifact's branch. The base changed a file the worker did not edit: the
      artifact's entry for the file holds the content the merge gave the file
- [x] 3.5 A test that a run with no merge, whose worker changes nothing, publishes no artifact
- [x] 3.6 A test of a resolution in which a file conflicts, and the merge also brings in, from the
      base branch, a symbolic link whose target is missing. The link itself is not in conflict,
      and the worker leaves it alone: the artifact carries the link and does not remove its path

## 4. A file untouched on disk

- [x] 4.1 `recordGiven()` already saves, before the worker starts and once any merge is made, the
      index entry and a hash of the bytes of every file for which the index holds one blob. In
      `changesIn()`, give each changed regular file whose bytes still match that record its saved
      entry, at the mode the file now has, whether or not its attributes name a filter. Ask
      `filters()` only about the other changed files, since a saved entry is published whatever
      filter is named
- [x] 4.2 Leave such a file out of the changes where HEAD holds the same blob at the same mode, by
      comparing with HEAD. #137's code checks instead that the status is ` M`, which misses a file
      the worker staged, and one it took out of the index
- [x] 4.3 `changesIn()` already decides from the status record that a path was removed. Keep that,
      and do not ask `lstat`, which can still find the file under the old name: a link may lead to
      it, or the volume may ignore case. The new part is this: where status reports one path both
      as removed and as untracked, `changesIn()` drops the removal. In #137's code, the code that
      publishes drops a removal only beside an entry that writes the same path. 4.2 can leave that
      entry out, and the removal would then be published

## 5. Tests of section 4

- [x] 5.1 Git compares an untouched file's content with the index only in some cases, and the
      decision record's measurements show one way to force it: change the file's modification
      time. Each test below that needs git to report an untouched file as modified sets that
      file's modification time, without changing its bytes, after the merge where the run makes
      one
- [x] 5.2 A test of a resolution whose merge brings in `* text`, with two files whose stored blobs
      hold CRLF line endings and which the base branch did not change. The worker edits neither,
      and the test sets the modification time of both. It asserts that the artifact carries no
      entry for either file
- [x] 5.3 In the same resolution the worker edits one line of the first file, and the test sets
      the modification time of the second: the artifact's entry for the first holds the blob
      staging stores, with LF line endings, and the artifact carries no entry for the second
- [x] 5.4 A test of a resolution on a branch whose `.gitattributes` says `* text eol=crlf`, so
      that the checkout holds CRLF line endings for a file whose stored blob holds LF, and whose
      merge brings in `* -text`. The worker leaves the file alone and the test sets its
      modification time: the artifact carries no entry for it
- [x] 5.5 A test of a run with no merge, whose worker writes `* text` to `.gitattributes` and
      edits nothing else. The test sets the modification time of a file whose stored blob holds
      CRLF line endings: the artifact carries `.gitattributes`, and no entry for that file. The
      same again with a worker that then runs `git add --renormalize .`: the same artifact
- [x] 5.6 A test of a resolution whose merge brings in `* text` and leaves no conflict, so that no
      model session starts: the artifact carries no entry for a file with CRLF line endings that
      the merge did not change
- [x] 5.7 Two tests of a run with no merge, in a repository whose HEAD holds `* text` and a file
      whose stored blob has CRLF line endings. Git reports that file as modified straight after
      the checkout. A worker that changes nothing: nothing is published. One that edits another
      file: the artifact carries the edited file alone
- [x] 5.8 A test of a resolution whose merge brings in `* text` and the base branch's change to a
      file whose blob holds CRLF line endings, with no conflict in it. The worker leaves the file
      alone and the test sets its modification time: the artifact's entry for the file holds the
      base branch's blob
- [x] 5.9 A test of a resolution whose merge brings in, without a conflict, a file with attribute
      `working-tree-encoding=UTF-16`, whose blob is UTF-16 with a letter outside ASCII and no byte
      order mark, and whose worker leaves the file alone. The test sets the file's modification
      time, which makes git read the file again and so refuse it. The artifact's entry for the
      file holds the base branch's blob. Run it twice, with the claim on the item held and with
      the claim lost, since a run that lost its claim still publishes its resolution
- [x] 5.10 A test of a run whose worker only makes a file executable, where the file's stored blob
      has CRLF line endings and HEAD holds `* text`: the artifact carries the file as executable,
      with its stored blob. Another whose worker replaces a file with a symbolic link to a file of
      the same bytes: the artifact carries the link
- [x] 5.11 Two tests of a resolution whose merge brings in `* text` and, without a conflict in it,
      a change to a file whose blob has CRLF line endings. In the first test only the base branch
      changed the file. In the second both branches did, on different lines. The worker makes the
      file executable: the artifact's entry holds the blob the merge put in the index, as
      executable
- [x] 5.12 Tests of removals the artifact carries though the old path still reaches the file. The
      worker runs `git rm --cached` on a file and adds it to `.gitignore`: the path is removed.
      The worker moves a directory and leaves a symbolic link to it under the old name: the old
      paths are removed, and the link and the files at their new paths are carried. On a volume
      that ignores case, the worker runs `git mv File.txt file.txt`: `File.txt` is removed and
      `file.txt` carried. This last one is skipped elsewhere, and its skip message says why
- [x] 5.13 A test whose worker runs `git rm --cached` on a file that git does not ignore: the
      artifact carries no entry for the path, and where the worker also edits the file, an entry
      with its new content
- [x] 5.14 A test of a resolution whose merge brings in `* text` and the base branch's change to a
      file stored with CRLF line endings that the artifact's branch deleted. The worker leaves the
      base branch's copy alone: the artifact's entry holds the base branch's blob
- [x] 5.15 Tag tests that `carry-what-a-tree-holds` adds, in `test/filter.test.ts`, and add one:
      - *An untouched file that names a filter* on the test of a filtered file left alone
      - a new test of a worker that takes a filtered file out of the index and adds it to
        `.gitignore`: the path is removed
- [x] 5.15a A test of a merge in which both sides add a file with the same blob and different
      modes, and whose worker leaves it alone: the run stops and names the file
- [x] 5.15b A test of a file larger than execution can send, which the worker only makes
      executable. Execution sends the whole content of each file it publishes, a file whose mode
      alone changed included, so the run stops and says that the file is too large
- [x] 5.16 Four mutation checks. Limit 4.1 to files that name a filter, as in #137's code, and confirm that 5.2
      to 5.9 go red. Put the saved mode back in place of the file's mode, and confirm that 5.10's
      first test goes red. Apply 4.1 to a path that status reports only as removed, and confirm
      that 5.12 goes red. Publish the removal that 4.3 drops, and confirm that 5.13 goes red

## 6. Documentation

- [x] 6.1 In `docs/architecture.md` §6.7.2a, say that the artifact gets no entry for a file that
      neither the worker nor execution's merge changed, and that git in the clone and in the
      Igor's own git directory runs with `core.precomposeunicode=false`. Name the three cases that
      still go wrong on macOS, from the decision record. Replace what §6.7.2a says of the setting,
      which is that the `ls-tree` of HEAD runs with it
- [x] 6.2 In `docs/architecture.md` §6.7.2b, describe what section 7 builds, and record the known
      limit: a file in conflict resolved to the version the artifact's branch has drops the base's
      change to it

## 7. A merge the worker cancelled, and a file it put back

- [x] 7.1 Add `mergeAbandoned()` to the clone. The merge is not abandoned where `.git/MERGE_HEAD`
      names the base's commit, or where the clone's `HEAD` commit contains both the base's commit and
      the artifact's head. Read the `HEAD` commit from `.git/logs/HEAD`, which git keeps in one place
      whatever the branch is called, and have the clone made so that git keeps that log. Ask git
      what the commit contains from the Igor's own git directory, never in the worker's clone
- [x] 7.2 In `execute`, where the merge had conflicts and is abandoned, publish nothing and hand off.
      The reason may be reworded: "the worker ran a git command that cancelled the merge of `<base>`
      into `<artifact>` or dropped the commits of `<artifact>`, so nothing was published"
- [x] 7.3 Where the merge had conflicts and is not abandoned, publish even if no file changed, and
      have `GitHubCodeHost.resolve` accept a request with no changed path. GitHub's tree API
      answers `422 Invalid tree info` to a request with no entries (measured on 2027-01-01, with an
      empty `tree` beside a `base_tree`), so give the commit the tree of the artifact's head
- [x] 7.4 Have `merge()` mark each file that both sides changed and that the merge, without a
      conflict, left different from the artifact's head. `undone()` counts such a file as undone
      where the resolution publishes head's version. Where the artifact's branch renamed a file the
      base changed, check the file under its new name
- [x] 7.5 Test each scenario that this change adds to the two modified requirements, and that a declared
      file both sides changed is published as the branch has it
- [x] 7.6 Four mutation checks. Have `mergeAbandoned()` always answer no, and confirm that 7.5's tests
      of a cancelled merge go red. Skip its question about the commit, and confirm that the tests of a
      committed merge go red. Drop the mark of 7.4, and confirm that the tests of a file both sides
      changed go red. Send the empty tree request, and confirm that the test of the commit goes red
