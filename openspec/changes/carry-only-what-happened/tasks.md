## 1. The requirements

- [x] 1.1 The delta spec adds three `task-execution` requirements: *The artifact carries no
      change the worker did not make*, *One file on disk yields one entry* and *An untouched
      file keeps the blob the index held*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each, with
      the measurements that section 2's way of reading the tree rests on

## 2. One file, reported once

- [ ] 2.1 In `changes()` (`src/worktree.ts`), find each untracked status record that names a
      file the index already holds under the other Unicode normalisation form of its name:
      composed, with `é` as one character, or decomposed, with `e` and a combining accent. A
      record is such a record when its name equals an indexed name once both are normalised
      and `lstat` of the two names gives one device and inode. Where `lstat` gives the two
      names different inodes, or finds no file under the indexed name, the record names a
      separate file and is read as any other untracked record. On darwin the two names give
      one inode. On Linux, measured on overlay, ext4 and tmpfs, they did not: `lstat` of the
      composed name failed until a file was created under it, and then gave another inode. A
      record found to be a file's second name yields no entry.
      If the worker changed the file, the status record git prints under the indexed name
      yields the file's only entry
- [ ] 2.2 Read the indexed names with `git ls-files -z`, and only when an untracked record's
      name holds a byte outside ASCII, so that a run with no such name makes no second read
- [ ] 2.3 Never normalise or decode a name that is not valid UTF-8 for this comparison: compare
      its bytes. `changes()` then still reports such a name by the bytes `statusRecords` parsed
- [ ] 2.4 Where this section is built on the code of the change `carry-what-a-tree-holds`
      ([#137](https://github.com/adamstallard/igor/pull/137)), in which `changes()` stages each
      changed path with `git add`, find those records before `changes()` stages any path:
      on darwin, staging the name such a record holds gives the index a second entry for the
      file. On code without #137, `changes()` stages nothing and this task asks nothing

## 3. Tests of section 2

- [ ] 3.1 A test in which HEAD holds a path in decomposed form and the worker touches nothing
      asserts that nothing is published. Without section 2's code it fails on darwin, where an
      addition is published. Task 3.8 confirms that failure
- [ ] 3.2 A test in which the worker edits that file asserts one entry, under the decomposed
      name, holding the edited content. Without section 2's code it fails on darwin, where two
      entries are published. Task 3.8 confirms that failure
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
- [ ] 3.7 Tests 3.1 and 3.2 run on every platform. Off darwin, git does not convert names, as
      git's documentation says and as measured on Linux with git 2.56.1. So off darwin tests
      3.1 and 3.2 each pass with or without section 2's code, and each says in its output
      that on this platform it does not test that code. Tests 3.5 and 3.6
      are skipped where the filesystem treats the two forms as one name, as on darwin, and the
      skip message says why
- [ ] 3.8 A mutation check on darwin: remove section 2's code and confirm 3.1 and 3.2 go red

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

- [ ] 5.1 Build sections 5 and 6 on the code of the change `carry-what-a-tree-holds`, which
      the open pull request [#137](https://github.com/adamstallard/igor/pull/137) carries
      and in which `changes()` stages each changed path. Archive `carry-only-what-happened`
      after `carry-what-a-tree-holds`, since its third requirement is an exception to a
      requirement that `carry-what-a-tree-holds` adds
- [ ] 5.2 On `main`, execution holds nothing that says what a file held on disk when the
      worker started, so add a record. In `src/execute.ts`, in every run, make it once, just
      before the run's first model session in the working tree starts, which in a resolution
      is after `merge()`. A later session in the same run does not make it again. For each
      regular file the index holds with no conflict, keep the index entry's blob and mode,
      whether the file on disk is executable, and the object id that
      `git hash-object --no-filters` gives its bytes. The blob alone will not do, since it
      differs from the bytes on disk wherever git converted the file at checkout
- [ ] 5.3 In `changes()`, before any path is staged, take each path that status reports and
      5.2's record holds. Where the file's executable bit and the object id of its bytes are
      still the recorded ones, never stage it. It yields no entry where HEAD holds the
      recorded blob and mode for the path, and otherwise an entry with the recorded blob and
      mode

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
      edits nothing else. The test sets the modification time of a file whose stored blob
      holds CRLF line endings: the artifact carries `.gitattributes`, and no entry for that
      file
- [ ] 6.6 A test of a resolution whose merge brings in `* text` and the base branch's change to
      a file whose blob holds CRLF line endings, with no conflict in it. The worker leaves the
      file alone and the test sets its modification time: the artifact's entry for the file
      holds the base branch's blob
- [ ] 6.7 A test of a run whose worker only makes a file executable: the artifact carries the
      file as executable
- [ ] 6.8 Two mutation checks. Remove section 5's code and confirm that 6.2, 6.4, 6.5 and 6.6
      go red, because the artifact then carries, with every line changed, a file that the worker
      left alone. Drop
      the executable bit from 5.3's comparison and confirm that 6.7 goes red

## 7. Documentation

- [ ] 7.1 `docs/architecture.md` §6.7.2a describes how execution reads the working tree. Add
      that the artifact gets no entry for a file that neither the worker nor execution's merge
      changed, and how the read recognises a tracked file's name that git reports in its other
      Unicode normalisation form
