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
  taken for a removal. A read can fail while the path is still in the working tree, so a
  failed read does not show a removal.
  The rule is not "the artifact carries exactly what the worker changed". Where the artifact's
  branch deleted a path and the base branch modified it, the merge leaves the base branch's
  copy in the working tree, and the worker removes that copy to keep the deletion. That
  removal must stay unpublished: the commit is built on the head of the artifact's branch,
  whose tree lacks the path, so GitHub would refuse the whole request.
  Evidence: on darwin, a tracked file that the worker left alone, whose name HEAD holds in decomposed form, was reported as untracked and published as an addition, https://github.com/adamstallard/igor/issues/124
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a plain clone and in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`: for an untouched tracked file whose name HEAD holds as `cafe` followed by U+0301, `git status --porcelain -z -uall --no-renames` printed `?? ` and the name with U+00E9, and nothing else, https://github.com/adamstallard/igor/pull/125
  Evidence: GitHub's tree API accepted a removal of a path the base tree holds and refused one of a path it lacks with 422 `GitRPC::BadObjectState`, recorded 2026-09-24 in [the design of `artifacts-carry-removals`](../../changes/archive/2026-09-24-artifacts-carry-removals/design.md)
  Evidence: a submodule that a merge left unmerged was read as a deletion, and the artifact dropped it, https://github.com/adamstallard/igor/issues/127
  Evidence: measured 2026-12-23 with git 2.56.0, in a clone made as the Igor makes one: after a merge in which each side pointed a symbolic link at a different missing target, status showed `UU link`, the link was on disk pointing at the artifact branch's target, and reading it as a file failed with `ENOENT`; after a merge in which one side turned a file into a directory and the other edited the file, git had moved the file aside under a name such as `a~HEAD`, and every unmerged path was a regular file that could be read, https://github.com/adamstallard/igor/pull/125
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
  tracked file whose name HEAD holds composed, which is the usual form.
  On darwin, the composed and the decomposed name reach one file, and `lstat` gives one device
  and inode for both. A separate file has another inode, so comparing the two shows whether
  a name is a tracked file's second name or a separate file's.
  The entry goes under the indexed name, and the record is recognised before any path is
  staged, because `git add` of the composed name gives the index a second entry for the same
  file, and a tree written from that index would hold the file twice.
  A file the worker creates under the other form of a tracked name is not taken for the
  tracked file where the two are separate files. Only git on Mac OS converts names: elsewhere
  git compares names as bytes, and a filesystem that does the same holds both forms as two
  files.
  Evidence: on darwin, an edit to a file whose name HEAD holds in decomposed form gave two entries for one file on disk, the decomposed name as modified and the composed name as added, https://github.com/adamstallard/igor/issues/124
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made as the Igor makes one, for a file whose name HEAD holds decomposed: `git status --porcelain=v2 -z -uall --no-renames` printed `? ` and the composed name, the same line it prints for a file the worker created; after an edit, both formats printed a modified record under the decomposed name and the untracked record under the composed name, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the same clone: `git ls-files --error-unmatch` and `git ls-tree HEAD`, each given the composed name, matched nothing with `core.precomposeunicode` true and with it false, while `git ls-files -z` printed the decomposed name under both, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the same clone on APFS: with `-c core.precomposeunicode=false`, status printed nothing for the untouched file and one modified record after an edit, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 with git 2.56.0 in a clone on a scratch HFS+ volume, of a repository whose HEAD holds one name decomposed and another composed: reading the directory returned both names decomposed; with the default, status printed the first file as untracked under its composed name; with `-c core.precomposeunicode=false`, it printed the second as untracked under its decomposed name, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 in the clone on APFS: after `git add` of the composed name, `git ls-files -s` listed the same blob at stage 0 under both names, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 on macOS 26.6.2, on APFS and on a scratch HFS+ volume: `lstat` of a file's decomposed name and of its composed name gave the same device and inode, and a second file in the directory gave another inode, https://github.com/adamstallard/igor/pull/125
  Evidence: git's documentation says of `core.precomposeUnicode` that "This option is only used by Mac OS implementation of Git", read 2026-12-23, https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreprecomposeUnicode
