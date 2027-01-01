## 1. The requirements

- [x] 1.1 The delta spec adds three `task-execution` requirements: *The artifact carries no
      change the worker did not make*, *One file on disk yields one entry* and *An untouched
      file keeps the blob the index held*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each, with
      the measurements that section 2's way of reading the tree rests on

## 2. One file, reported once

- [ ] 2.1 In `changes()` (`src/worktree.ts`), find each second name of a file among the paths
      that status reports as added, whether the addition is untracked or already staged. A
      reported name is a second name when the index entries saved by 5.2 do not hold it, but do
      hold another name that equals it once both are normalised (composed, with `é` as one
      character, or decomposed, with `e` and a combining accent), and `lstat` of the two names
      gives one device and inode. Compare with the saved entries and not with the
      index as it is now, because a worker's `git add` can put the second name in the index
- [ ] 2.1a Before reading any content, take each second name that the index holds out of it
      with `git update-index --force-remove -z --stdin`, which leaves the file on disk alone.
      If the worker also took the held name out of the index, put the entry saved by 5.2 back
      with `git update-index -z --index-info`
- [ ] 2.1b Then read status again, whether or not 2.1a changed the index, and skip each
      untracked record of a second name. The record under the held name, if there is one,
      yields the file's only entry
- [ ] 2.1c Where `lstat` gives the two names different inodes, or finds no file under the held
      name, the reported name is a separate file and is read as any other added path. On darwin
      the two names give one inode. On Linux, measured on overlay, ext4 and tmpfs, they did
      not: `lstat` of the composed name failed until a file was created under it, and then gave
      another inode
- [ ] 2.2 Make 2.1's comparison only for an added path whose name holds a byte outside ASCII
- [ ] 2.3 Never normalise or decode a name that is not valid UTF-8 for this comparison: compare
      its bytes. `changes()` then still reports such a name by the bytes `statusRecords` parsed
- [ ] 2.4 Find the second names of 2.1 before `changes()` stages any path: on darwin, staging a
      second name gives the index a second entry for the file

## 3. Tests of section 2

- [ ] 3.1 A test in which HEAD holds a path in decomposed form and the worker touches nothing
      asserts that nothing is published. Without section 2's code it fails on darwin, where an
      addition is published. Task 3.8 confirms that failure
- [ ] 3.2 A test in which the worker edits that file asserts one entry, under the decomposed
      name, holding the edited content. Without section 2's code it fails on darwin, where two
      entries are published. Task 3.8 confirms that failure
- [ ] 3.2a Three more variants, each with the outcome of the test it varies: 3.1 with a worker
      that runs `git add -A`, 3.1 with one that runs `git add -N .`, and 3.2 with one that runs
      `git add -A` after its edit. In each, once `changes()` has returned, the Igor's index
      holds the file under the decomposed name alone
- [ ] 3.2b On darwin, three tests in which nothing is published under the composed name. The
      worker removes the file and creates it with new content under the composed name: one
      entry, under the decomposed name. It does the same with the old content: no entry. It
      edits the file, runs `git rm --cached` on it, and then `git add -A`: one entry, under the
      decomposed name. That `git rm` needs `-c core.precomposeunicode=false`, because otherwise
      git composes the name it is given and finds no such entry
- [ ] 3.3 A name that is not valid UTF-8 comes through the read unchanged
- [ ] 3.4 A run whose changed names are plain ASCII, or hold accented characters only in
      composed form, publishes what it published before
- [ ] 3.5 The worker creates a file whose name is the other form of a tracked file's name, on a
      filesystem that keeps the two as separate files, as overlay, ext4 and tmpfs did on Linux
      when measured: the artifact adds the created file under its own name
- [ ] 3.6 On such a filesystem, the worker removes a tracked file and creates a file under the
      other form of its name: the artifact removes the indexed name and adds the other. The
      test's `@scenario` tag names *A rename leaves no duplicate*, a scenario already in
      `openspec/specs/task-execution/spec.md`
- [ ] 3.7 Tests 3.1 to 3.2a run on every platform. Off darwin, git does not convert names, as
      git's documentation says and as measured on Linux with git 2.56.1. So off darwin those
      tests each pass with or without section 2's code, and each says in its output that on
      this platform it does not test that code. Test 3.2b is skipped off darwin, and tests 3.5
      and 3.6 are skipped where the filesystem treats the two forms as one name, as on darwin.
      Each skip message says why
- [ ] 3.8 A mutation check on darwin: remove section 2's code and confirm 3.1 to 3.2b go red

## 4. Entries a merge accounts for

- [ ] 4.1 This section builds no code, and each test names the scenario it checks. The code on
      main already behaves as tests 4.2 to 4.4 assert. Test 4.5, of a symbolic link whose target
      is missing, needs the code of the change `carry-what-a-tree-holds`, since the code on
      main cannot read such a link and leaves it out of the artifact
- [ ] 4.2 A test of a resolution, which is a run whose worker resolves a conflicted merge of the
      base branch into an artifact's branch. The base changed a file the worker did not edit:
      the artifact's entry for the file holds the content the merge gave the file
- [ ] 4.3 A test that a run with no merge, whose worker changes nothing, publishes no artifact
- [ ] 4.4 The existing tests of a worker's edits, additions and removals stay green
- [ ] 4.5 A test of a resolution in which a file conflicts, and the merge also brings in, from the
      base branch, a symbolic link whose target is missing. The link itself is not in conflict,
      and the worker leaves it alone: the artifact carries the link and does not remove its path.
      A link that is itself in conflict and that the worker leaves alone is not tested here,
      because `carry-what-a-tree-holds` stops that run before it publishes. Task 6.4 of that
      change tests it

## 5. A file untouched on disk

- [ ] 5.1 Build sections 2, 5 and 6 on the code of the change `carry-what-a-tree-holds`, which
      pull request [#137](https://github.com/adamstallard/igor/pull/137) carries and in which
      `changes()` stages each changed path. Build 5.2 before section 2, because section 2 reads the
      record that 5.2 saves. Archive `carry-only-what-happened` after `carry-what-a-tree-holds`,
      since the
      third requirement of `carry-only-what-happened` is an exception to two requirements that
      `carry-what-a-tree-holds` adds
- [ ] 5.2 Widen one record rather than add a second. Task 3.1d of `carry-what-a-tree-holds`
      saves, before the worker starts and once any merge is made, the index entry and the
      object id of the bytes on disk of each file whose attributes name a filter. Save them for
      every file instead: for each index entry its name, mode, blob and stage, and for each
      regular file the index holds with no conflict, the id of its bytes and whether it is
      executable. A resolution whose merge has no conflict starts no model session and still
      needs the record. Task 3.1d's check of a filtered file then reads this record
- [ ] 5.2a Compute the id of a file's content in the Igor's own process, in place of `git
      hash-object --no-filters`, and open the file by its name as git wrote it, undecoded. That
      command's `--stdin-paths` splits names on newlines, so one tracked file with a newline in its name would fail every run. The blob
      the index holds cannot stand in for the id, since it differs from the bytes on disk
      wherever git converted the file at checkout
- [ ] 5.3 In `changes()`, before any path is staged, take each path that status reports and the
      record covers. A path is untouched where `lstat` finds a regular file there whose bytes
      and executable bit are the recorded ones. Handle an untouched path with the code that task
      3.1d of `carry-what-a-tree-holds` adds for a filtered file the worker left alone: never
      stage the path, and put its saved entry back in the index with `git update-index -z
      --index-info`, even where the worker staged it. The artifact gets no entry for the path
      where HEAD holds the recorded blob and mode, and otherwise an entry with the recorded blob
      and mode. For a filtered file whose executable bit alone changed, that task's own rule
      stands: saved blob, new mode

## 6. Tests of section 5

- [ ] 6.1 Git compares an untouched file's content with the index only in some cases, and the
      decision record's measurements show one way to force it: change the file's modification
      time. Each test below that needs git to report an untouched file as modified sets that
      file's modification time, without changing its bytes, after the merge where the run
      makes one
- [ ] 6.2 A test of a resolution whose merge brings in `* text`, with two files whose stored
      blobs hold CRLF line endings and which the base branch did not change. The worker edits
      neither, and the test sets the modification time of both. It asserts that the artifact
      carries no entry for either file
- [ ] 6.3 In the same resolution the worker edits one line of the first file, and the test
      sets the modification time of the second: the artifact's entry for the first holds the
      blob staging stores, with LF line endings, and the artifact carries no entry for the
      second
- [ ] 6.4 A test of a resolution on a branch whose `.gitattributes` says `* text eol=crlf`,
      so that the checkout holds CRLF line endings for a file whose stored blob holds LF, and
      whose merge brings in `* -text`. The worker leaves the file alone and the test sets its
      modification time: the artifact carries no entry for it
- [ ] 6.5 A test of a run with no merge, whose worker writes `* text` to `.gitattributes` and
      edits nothing else. The test sets the modification time of a file whose stored blob holds
      CRLF line endings: the artifact carries `.gitattributes`, and no entry for that file. The
      same again with a worker that then runs `git add -A`: the same artifact, and once
      `changes()` has returned, the Igor's index holds the file's stored blob again
- [ ] 6.5a A test of a resolution whose merge brings in `* text` and leaves no conflict, so
      that no model session starts: the artifact carries no entry for a file with CRLF line
      endings that the merge did not change
- [ ] 6.5b Two tests of a run with no merge, in a repository whose HEAD holds `* text` and a file
      whose stored blob has CRLF line endings. Git reports that file as modified straight after
      the checkout. A worker that changes nothing: nothing is published. One that edits
      another file: the artifact carries the edited file alone
- [ ] 6.6 A test of a resolution whose merge brings in `* text` and the base branch's change to
      a file whose blob holds CRLF line endings, with no conflict in it. The worker leaves the
      file alone and the test sets its modification time: the artifact's entry for the file
      holds the base branch's blob
- [ ] 6.6a A test of a resolution whose merge brings in, without a conflict, a file with
      attribute `working-tree-encoding=UTF-16`, whose blob is UTF-16 with a letter outside ASCII
      and no byte order mark, and whose worker leaves the file alone. The test sets the file's
      modification time, which makes git read the file again and so refuse it. The artifact's
      entry for the file holds the base branch's blob. Run it twice, with the claim on the item
      held and with the claim lost, since a run that lost its claim still offers its work
- [ ] 6.7 A test of a run whose worker only makes a file executable: the artifact carries the
      file as executable. Another whose worker replaces a file with a symbolic link to a file
      of the same bytes: the artifact carries the link
- [ ] 6.8 Two mutation checks. Remove section 5's code and confirm that 6.2 to 6.6 go red,
      because the artifact then carries, with every line changed, a file that the worker left
      alone, and that 6.6a goes red, because git refuses the file. Drop the executable bit from
      5.3's comparison and confirm that 6.7's first test goes red

## 7. Documentation

- [ ] 7.1 `docs/architecture.md` §6.7.2a describes how execution reads the working tree. Add
      that the artifact gets no entry for a file that neither the worker nor execution's merge
      changed, and how the read recognises a tracked file's name that git reports in its other
      Unicode normalisation form
