## 1. The requirements

- [x] 1.1 The delta spec adds three `task-execution` requirements: *The artifact carries no
      change the worker did not make*, *One file on disk yields one entry* and *An untouched
      file is not carried, whatever staging stores*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each, with
      the measurements that section 2's way of reading the tree rests on

## 2. One file, reported once

- [ ] 2.1 In `changes()` (`src/worktree.ts`), find each untracked status record that names a
      file the index already holds under the other Unicode normalisation form of its name:
      composed, with `é` as one character, or decomposed, with `e` and a combining accent. A
      record is such a record when its name equals an indexed name once both are normalised
      and `lstat` of the two names gives one device and inode. Where `lstat` gives the two
      names different inodes, the record names a separate file and is read as any other
      untracked record. On darwin the two names give one inode. On Linux, measured on overlay,
      ext4 and tmpfs, they did not: `lstat` of the composed name failed until a file was
      created under it, and then gave another inode. A record found this way yields no entry.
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
- [ ] 2.5 Before building 2.1, measure two cases on Linux that the measurements behind this
      section left out:
      - a directory with case folding turned on through `chattr +F`, which ext4 and tmpfs
        offer. Such a directory also normalises Unicode names. Measure whether the two forms
        of a name reach one file there, and what status and `lstat` then give;
      - a run in which the worker removes the tracked file and creates a file under the other
        form of its name. The indexed name then has no file, and `lstat` of a name with no
        file fails. Measure what status prints, and decide from it what 2.1's comparison does
        when `lstat` of the indexed name fails.

      Record each result as Evidence in the Rationale entry for *One file on disk yields one
      entry*, and correct the text of tasks 2.1 and 3.5 where a result contradicts it

## 3. Tests of section 2

- [ ] 3.1 A test in which HEAD holds a path in decomposed form and the worker touches nothing
      asserts that nothing is published. Without section 2's code it fails on darwin, where an
      addition is published (3.7)
- [ ] 3.2 A test in which the worker edits that file asserts one entry, under the decomposed
      name, holding the edited content. Without section 2's code it fails on darwin, where two
      entries are published (3.7)
- [ ] 3.3 A name that is not valid UTF-8 comes through the read unchanged
- [ ] 3.4 A run whose changed names are plain ASCII, or hold accented characters only in
      composed form, publishes what it published before
- [ ] 3.5 The worker creates a file whose name is the other form of a tracked file's name, on a
      filesystem that keeps the two as separate files, as overlay, ext4 and tmpfs did on Linux
      when measured: the artifact adds the created file under its own name
- [ ] 3.6 Tests 3.1 and 3.2 run on every platform. Off darwin, git does not convert names, as
      git's documentation says and as measured on Linux with git 2.56.1. So off darwin tests
      3.1 and 3.2 each pass with or without section 2's code, and each says in its output
      that on this platform it does not test that code. Test 3.5 cannot
      run where the filesystem treats the two forms as one name, as on darwin, and says there
      that it did not run, and why
- [ ] 3.7 A mutation check on darwin: remove section 2's code and confirm 3.1 and 3.2 go red

## 4. Entries a merge accounts for

- [ ] 4.1 This section builds no code: the code on main already behaves as its tests assert,
      and each test names the scenario it checks
- [ ] 4.2 A test of a resolution, which is a run whose worker resolves a conflicted merge of the
      base branch into an artifact's branch. The base changed a path the worker did not edit:
      the artifact carries the path's entry
- [ ] 4.3 A test that a run with no merge, whose worker changes nothing, publishes no artifact
- [ ] 4.4 The existing tests of a worker's edits, additions and removals stay green

## 5. A file untouched on disk

- [ ] 5.1 Build sections 5 and 6 on the code of the change `carry-what-a-tree-holds`, which
      the open pull request [#137](https://github.com/adamstallard/igor/pull/137) carries
      and in which `changes()` stages each changed path. The `Builds on:` line in
      `proposal.md` declares this, and makes `carry-only-what-happened` archive after
      `carry-what-a-tree-holds`. Section 2 is then built on that code too, so task 2.4's
      case of code without #137 does not arise
- [ ] 5.2 On `main`, execution holds nothing that says which bytes a file held on disk when
      the worker started, so add a record. Two things it holds come close, and neither will
      do. `merge()` returns a `MergeState`, whose `baseChanges` hold blob ids only for the
      paths the base branch changed. The index holds each file's stored blob, which differs
      from the file's bytes on disk wherever git converted the file at checkout. In
      `src/execute.ts`, in every run, make the record just before the worker starts, which in
      a resolution is after `merge()`: for each tracked regular file, keep the object id that
      `git hash-object --no-filters` gives the file's bytes on disk
- [ ] 5.3 In `changes()`, before any path is staged, take each file that status reports as
      modified in the working tree with no staged change. The file yields no entry where
      `git hash-object --no-filters` gives its bytes on disk the object id that 5.2's record
      holds for the file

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
- [ ] 6.6 A mutation check: remove section 5's code and confirm that 6.2, 6.4 and 6.5 go red,
      each publishing an untouched file with every line changed

## 7. Documentation

- [ ] 7.1 `docs/architecture.md` §6.7.2a describes how execution reads the working tree. Add
      that the artifact gets no entry for a file that neither the worker nor execution's merge
      changed, and how the read recognises a tracked file's name that git reports in its other
      Unicode normalisation form
