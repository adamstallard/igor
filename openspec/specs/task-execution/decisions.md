# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: The artifact carries no change the worker did not make.**
  Without this requirement, an artifact can add a file nobody added. Nothing refuses such an
  artifact. GitHub's tree API refuses a removal of a path that the tree the commit is built
  on lacks, and the whole request with it, but it accepts an addition, so the artifact is
  published and a reviewer sees an added file that looks deliberate.
  The title names the worker alone. The rule also allows what a merge of the base branch
  made by execution changed, which a resolution has to publish.
  The rule covers every path, not only files, because the failure also reached a submodule,
  whose path is a directory on disk: reading it as a file failed, and the failed read was
  taken for a removal. Reading a symbolic link whose target is missing fails too. A read can
  fail while the path is still in the working tree, so a failed read does not show a removal.
  The rule is not "the artifact carries exactly what the worker changed". Where the artifact's
  branch deleted a path and the base branch modified it, the merge leaves the base branch's
  copy in the working tree, and the worker removes that copy to keep the deletion. That
  removal must stay unpublished: the commit is built on the head of the artifact's branch,
  whose tree lacks the path, so GitHub would refuse the whole request.
  Evidence: on darwin, a tracked file that the worker left alone, whose name HEAD holds in decomposed form, was reported as untracked and published as an addition, https://github.com/adamstallard/igor/issues/124
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a plain clone and in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`: for an untouched tracked file whose name HEAD holds as `cafe` followed by U+0301, `git status --porcelain -z -uall --no-renames` printed `?? ` and the name with U+00E9, and nothing else, https://github.com/adamstallard/igor/pull/125
  Evidence: GitHub's tree API accepted a removal of a path the base tree holds and refused one of a path it lacks with 422 `GitRPC::BadObjectState`, recorded 2026-09-24 in [the design of `artifacts-carry-removals`](../../changes/archive/2026-09-24-artifacts-carry-removals/design.md)
  Evidence: a submodule that a merge left unmerged was read as a deletion, and the artifact dropped it, https://github.com/adamstallard/igor/issues/127
  Evidence: measured 2026-12-23 with git 2.56.0, in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`: after a merge in which the artifact's branch and the base branch each pointed a symbolic link at a different missing target, status showed `UU link`, the link was on disk pointing at the artifact branch's target, and reading it as a file failed with `ENOENT`, https://github.com/adamstallard/igor/pull/125
  Evidence: after a merge prints `DU` for a path and the worker removes the base's copy, the artifact's head lacks the path, so publishing the removal gives the request GitHub refuses, recorded in [the design of `read-every-removal`](../../changes/archive/2026-09-25-read-every-removal/design.md)

- **Rationale: One file on disk yields one entry.**
  Without this requirement, an edit to a file whose name HEAD holds in decomposed form is
  published twice on darwin: as a modification under the decomposed name, and as an addition
  under the composed name. The addition comes from one status record, which reports the
  composed name as untracked whether or not the worker edited the file.
  Three ways to tell that record from a new file's were turned down, each on a measurement.
  `git status --porcelain=v2` prints the record as untracked too. Asking git whether it
  tracks the reported name finds nothing, with `core.precomposeunicode` on or off, because
  the index holds only the decomposed name. Turning `core.precomposeunicode` off for the
  status read removes the record on APFS, which returns each name as it was created. On HFS+,
  which returns every name decomposed, the same setting makes status report as untracked a
  tracked file whose name HEAD holds composed.
  Turning the setting off in the clone's configuration, which also turns it off for the
  worker's git, was turned down too. It fails on HFS+ in the same way, and even on APFS it
  leaves a second record where the worker removes a file and creates it again under the other
  form.
  The names are compared with those the index held before the worker started, and not with the
  index as the worker left it. A worker's `git add -A` puts the second name in the index, so
  status then reports it as added and no longer as untracked.
  A worker on macOS that renames a file only from one form to the other does not get that
  rename published. HFS+ keeps no trace of it, and on APFS status reports it as it reports an
  untouched file.
  On darwin, the composed and the decomposed name reach one file, and `lstat` gives one device
  and inode for both. A separate file has another inode, so comparing the two shows whether
  a name is a tracked file's second name or a separate file's.
  The entry goes under the name the index held before the worker started. The status record for the composed name is
  recognised before any path is staged, because on darwin `git add` of the composed name
  gives the index a second entry for the same file, and a tree written from that index would
  hold the file twice.
  A file the worker creates under the other form of a tracked name is not taken for the
  tracked file where the two are separate files. Nor is it where the worker removed the
  tracked file first: `lstat` then finds no file under the indexed name. Only git on Mac OS converts names: elsewhere
  git compares names as bytes, and a filesystem that does the same holds both forms as two
  files.
  Evidence: on darwin, an edit to a file whose name HEAD holds in decomposed form gave two entries for one file on disk, the decomposed name as modified and the composed name as added, https://github.com/adamstallard/igor/issues/124
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made as the Igor makes one, for a file whose name HEAD holds decomposed: `git status --porcelain=v2 -z -uall --no-renames` printed `? ` and the composed name, the same line it prints for a file the worker created; after an edit, both formats printed a modified record under the decomposed name and the untracked record under the composed name, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the same clone: `git ls-files --error-unmatch` and `git ls-tree HEAD`, each given the composed name, matched nothing with `core.precomposeunicode` true and with it false, while `git ls-files -z` printed the decomposed name under both, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the same clone on APFS: with `-c core.precomposeunicode=false`, status printed nothing for the untouched file and one modified record after an edit, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2, on APFS and on a scratch HFS+ volume, for an untouched file whose name HEAD holds decomposed: after `git add -A`, status printed `A ` and the composed name, and the index held both names. On APFS with `core.precomposeunicode` set to `false` in the clone's configuration, status printed nothing after `git add -A`; and where a worker's edit removed the file and created it under the composed name, status printed ` M` for the decomposed name and `?? ` for the composed one, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 with git 2.56.0 in a clone on a scratch HFS+ volume, of a repository whose HEAD holds one name decomposed and another composed: reading the directory returned both names decomposed; with the default, status printed the first file as untracked under its composed name; with `-c core.precomposeunicode=false`, it printed the second as untracked under its decomposed name, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the clone on APFS: after `git add` of the composed name, `git ls-files -s` listed the same blob at stage 0 under both names, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 on macOS 26.6.2, on APFS and on a scratch HFS+ volume: `lstat` of a file's decomposed name and of its composed name gave the same device and inode, and a second file in the directory gave another inode, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS (APFS), with git's default setting, for a file whose name HEAD holds decomposed: after it was removed and created again with the same content under the composed name, or renamed to that name with `mv`, status printed only `?? ` and the composed name, as for an untouched file; with new content it also printed ` M` and the decomposed name, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: git's documentation says of `core.precomposeUnicode` that "This option is only used by Mac OS implementation of Git", read 2026-12-23, https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreprecomposeUnicode
  Evidence: measured 2026-12-23 on Linux 7.0.14 in three `alpine:3` containers, with the working tree on overlay in one, on ext4 in one and on tmpfs in one, with git 2.56.1 and again with git 2.54.1, for a file whose name HEAD holds decomposed: a fresh clone's config held no `core.precomposeunicode`, and setting it to `true` or to `false` changed no output of status, `ls-files`, `ls-tree` or `add`; status printed nothing for the untouched file and one modified record, under the decomposed name, after an edit; `git add` of the composed name, which named no file, left the index as it was, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the same three containers, with both versions of git, in a clone made as the Igor makes one: `lstat` of the composed name raised `FileNotFoundError` until the measuring script created a file under that name; the two names were then two files, with different inodes and their own contents, on all three filesystems; status printed the composed name as untracked, beside a modified record for the decomposed name once the file under the decomposed name was edited; `git add` of the composed name gave it an index entry of its own, with its own blob, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.54.1 on Linux 7.0.14 in an `alpine:3` container, on overlay, after a tracked file whose name HEAD holds decomposed was removed and a file was created under the composed name: status printed the decomposed name as deleted and the composed name as untracked, and `lstat` of the decomposed name raised `FileNotFoundError`, https://github.com/adamstallard/igor/pull/125

- **Rationale: An untouched file keeps the blob the index held.**
  Without this requirement, an artifact can carry a file nobody edited with every line
  changed. Where a `.gitattributes` line such as `* text` covers a file stored with CRLF line
  endings, git can report the file as modified though nobody changed its bytes on disk, and
  staging it stores the file with LF line endings. In a repository that already holds
  such a line and such a file, git reports the file straight after the Igor's checkout, so
  every run there would publish it rewritten, with no merge needed. A line that a merge brings
  in does the same. The reverse happens where a line
  such as `* -text` turns off a conversion git made when it checked the file out. Git's
  documentation treats rewriting stored line endings as a step someone takes on purpose,
  with `git add --renormalize`.
  The same happens to a file stored with CRLF line endings that the merge brought in from the
  base branch: staging would rewrite every line of the base branch's version. So the artifact
  carries the base branch's blob, which the index holds once the merge is made.
  An untouched file is recognised by comparing its bytes and executable bit on disk with a
  record of them made after any merge and before any model session.
  The bytes alone would miss a change of the executable bit, which leaves them as they were.
  Two cheaper ways were turned down, each on a measurement.
  Recording only the files git reports as modified before the worker starts would miss a
  file git reports later: whether git reports such a file changes with the time between the
  checkout and the merge, and with the file's modification time. Comparing the bytes on disk
  with the blob the index holds would miss a file git converted at checkout, whose bytes on
  disk differ from its stored blob though nobody changed them.
  A file that the merge brought in without a conflict, and that git refuses to stage, needs no
  staging either: the base branch's blob is already in the index. Stopping the run on it, as
  *A path git cannot store as the tree holds it is unreadable* does for a file the worker
  changed, would block every resolution until someone repaired, on the base
  branch, a file that has nothing to do with the item.
  Evidence: measured 2026-12-22 with git 2.56.0: after a merge brought in `* text` or `* text eol=lf`, status printed ` M` for a file stored with CRLF line endings that nobody edited, `git add` staged it with LF line endings, and `git diff --cached --numstat` counted each of its 3 lines as changed; under `* text=auto` and `* text=auto eol=crlf`, status printed nothing for the file and staging kept the stored blob, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`, of a branch holding two files stored with CRLF line endings, which nobody edited: where a merge that brought in `* text` ran straight after the `reset --hard`, status printed ` M` for both files, in each of 3 runs; where that merge ran 3 seconds after the `reset --hard`, status printed nothing for either file, and then printed ` M` for one of them once its modification time alone was changed; where no merge ran, and `* text` was written to an untracked `.gitattributes` 3 seconds after the `reset --hard`, status printed ` M` for both files, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 with git 2.56.0, in a clone made the same way, of a branch whose `.gitattributes` says `* text eol=crlf` and which holds a file stored with LF line endings: the checkout held the file with CRLF line endings; after a merge brought in `* -text`, status printed ` M` for the file, which nobody had edited, `git hash-object --no-filters` gave its bytes on disk an object id other than the one the index held for it, `git add` staged those bytes, and `git diff --cached --numstat` counted each of the file's 3 lines as changed, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made the same way: after a merge that brought in `* text` and, without a conflict, the base branch's change to a file stored with CRLF line endings, status printed `MM` for the file, the index held the base branch's blob, and `git add` replaced it with a blob whose 4 lines all differed from the base branch's, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.56.0, in a clone whose merge of the base branch left a conflict in one file and brought in another without a conflict, one with attribute `working-tree-encoding=UTF-16` and no byte order mark: the index held the base branch's blob for the second file, status printed `A ` for it, and `git add` of it exited with 128, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 in another such clone: after `chmod +x` of a file nobody edited, status printed ` M` for it, and `git hash-object --no-filters` gave the same object id as before, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-31 on macOS (git 2.56.0) and Linux (git 2.54.1), in clones made with `clone --depth 1 --no-checkout` and then `reset --hard`, of a repository whose HEAD holds `* text` and a file stored with CRLF line endings: with no merge and no edit to the file, status printed ` M` for it in every clone, and `git add` staged it with each of its 3 lines changed, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: measured 2026-12-31 on the same two systems: after a merge that brought in `* text` and a new version of a file stored with CRLF line endings, status printed `MM` for the file, and `git add` replaced the base branch's blob, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: git's documentation of `git add --renormalize` says it is "useful after changing `core.autocrlf` configuration or the `text` attribute in order to correct files added with wrong CRLF/LF line endings", read 2026-12-23, https://git-scm.com/docs/git-add#Documentation/git-add.txt---renormalize
