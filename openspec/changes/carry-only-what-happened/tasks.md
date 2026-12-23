## 1. The requirements

- [x] 1.1 The delta spec adds two `task-execution` requirements: *The artifact carries no change
      the worker did not make* and *One file on disk yields one entry*
- [x] 1.2 `openspec/specs/task-execution/decisions.md` holds a Rationale entry for each, with
      the measurements that section 2's way of reading the tree rests on

## 2. One file, reported once

- [ ] 2.1 In `changes()` (`src/worktree.ts`), find each untracked status record that names a
      file the index already holds under the other Unicode normalisation form of its name:
      composed, with `é` as one character, or decomposed, with `e` and a combining accent. Such
      a record's name equals an indexed name once both are normalised, and `lstat` gives one
      device and inode for the two names. The record yields no entry. If the worker changed
      the file, the status record git prints under the indexed name yields the one entry
- [ ] 2.2 Read the indexed names with `git ls-files -z`, and only when an untracked record's
      name holds a byte outside ASCII, so that a run with no such name makes no second read
- [ ] 2.3 Never normalise or decode a name that is not valid UTF-8 for this comparison: compare
      its bytes. `changes()` then still reports such a name by the bytes `statusRecords` parsed
- [ ] 2.4 Where this section is built on the code of the change `carry-what-a-tree-holds`
      ([#137](https://github.com/adamstallard/igor/pull/137)), in which `changes()` stages each
      changed path with `git add`, find those records before `changes()` stages any path:
      staging the second form of a name gives the index a second entry for the file. On code
      without #137, `changes()` stages nothing and this task asks nothing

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
      filesystem that keeps the two as separate files, as Linux filesystems do: the artifact
      adds the created file under its own name
- [ ] 3.6 Tests 3.1 and 3.2 run on every platform. Off darwin, git does not convert names, so
      each passes with or without section 2's code, and says so in its output. Test 3.5 cannot
      run where the filesystem treats the two forms as one name, and says there that it did not
      run, and why
- [ ] 3.7 A mutation check on darwin: remove section 2's code and confirm 3.1 and 3.2 go red

## 4. Entries a merge accounts for

- [ ] 4.1 This section builds no code: the code on main already behaves as its tests assert,
      and each test names the scenario it checks
- [ ] 4.2 A test of a resolution, which is a run whose worker resolves a conflicted merge of the
      base branch into an artifact's branch. The base changed a path the worker did not edit:
      the artifact carries the path's entry
- [ ] 4.3 A test that a run with no merge, whose worker changes nothing, publishes no artifact
- [ ] 4.4 The existing tests of a worker's edits, additions and removals stay green

## 5. A path that cannot be read

- [ ] 5.1 Build this section after [#120](https://github.com/adamstallard/igor/pull/120) and
      [#137](https://github.com/adamstallard/igor/pull/137) have merged, on their code. Archive this change after `carry-what-a-tree-holds`, the
      change #137 carries: this change's delta spec cites two requirements that change adds,
      which must be in the capability's spec by then
- [ ] 5.2 In `changes()`, the catch block around the file read has a code path for unmerged
      paths, which #120's task 2.3 rewrites. After that task, the code path records a deletion
      only for a path that `lstat` finds gone from disk, and gives a path still on disk #120's
      unreadable entry, which makes the run publish nothing. This task, built on that code,
      adds one case: an unmerged path that is still on disk, is as the merge left it, and is
      of no kind execution reads gets no entry and no deletion. Execution reads a regular
      file and, under #137, a symbolic link and a submodule from the index, so those three
      kinds are outside the case. The measurements in
      `openspec/specs/task-execution/decisions.md` found no merge that leaves a path of
      another kind. The case is built as a guard, so that a kind nobody measured is never
      read as a deletion. To tell that the worker did not touch
      such a path, `merge()` records what `lstat` gives for each unmerged path when the merge
      ends, and for a symbolic link its target. `changes()` compares that record with what
      `lstat` gives when it runs, and equal means untouched. An unmerged submodule is not this
      case: under #137's task 3.5, `changes()` reports it as the kind `unmerged submodule`,
      which stops a run that holds its claim
- [ ] 5.3 A test: after a merge in which each side pointed a symbolic link at a different missing
      target, and the worker leaves the link alone, no removal of the link is published, and
      the artifact holds the link with the target it has on disk. #137's code carries the
      link; this test guards the rule that a path still on disk is never a deletion
- [ ] 5.4 A test of `changes()` for 5.2's case, on a tree the test builds: an unmerged path
      that is a named pipe when `merge()` records it, and still one when `changes()` runs, gets
      no entry and no deletion
- [ ] 5.5 A test: an unmerged path that the worker replaced with a directory is not as the
      merge left it, so it is not 5.2's case: it gets the unreadable entry that #120's task
      2.1 adds, so nothing is published

## 6. Documentation

- [ ] 6.1 `docs/architecture.md` §6.7.2a describes how the tree is read. Add that the read gives
      no entry for a file nobody changed, and how a second form of a tracked name is recognised
