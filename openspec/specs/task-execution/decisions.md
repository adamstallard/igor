# task-execution: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: one guard comparing the published artifact with the list `changes()` returns, in place of a requirement for each way an artifact can misstate the worker's changes.**
  Facing: an artifact that differs from what the worker did in a way review cannot see.
  Lost because: the artifact is built from that list of changed files, and the list itself lacked a deletion the worker made during a conflicted merge, so the artifact would have lacked it too and the comparison would have passed, https://github.com/adamstallard/igor/issues/116
  Instead: each way an artifact can misstate the worker's changes has a requirement of its own.
  Paths: src/worktree.ts, src/execute.ts
- **Rejected: one byte buffer for every kind of changed path, with the path's git mode beside it.**
  Facing: how `ChangedFile` holds a file, a symbolic link and a submodule for the code that publishes them.
  Lost because: code that forgets the mode still compiles, and would publish a link as a file that holds its target; measured 2026-12-31 with TypeScript 6.0.3, the union in `Stored` made all four pieces of code that read a file's content fail to compile until each handled a link and a submodule, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940
  Instead: `Stored`, a union with one member for each kind, in which a file's content is a string only where its bytes are UTF-8 text.
  Paths: src/worktree.ts, src/execute.ts, src/github.ts, src/adapter.ts

## Constraints
- **Constraint: once a worker has exited, execution runs git over its clone only with a git directory of execution's own.**
  Because: the worker can write the clone's `.git`, whose configuration can name a program for git to run or another directory for git to read.
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS: a hook that the clone's `.git/config` defined with `hook.x.command` ran during `git update-index` although `core.hooksPath` was set to `/dev/null`, and `core.worktree` there made `git status` report another directory's files, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940
  Holds while: a worker can write its clone's `.git`.
  Paths: src/worktree.ts, src/execute.ts

## Rationale
- **Rationale: A path execution cannot read is never silently omitted.**
  Without this requirement, where a worker renames a file to a path that execution cannot read,
  execution publishes the removal of the old path alone. Nothing fails then, because the code
  host accepts a removal of a path the base
  tree holds, and the pull request shows a deletion that reads as deliberate.
  The alternative of publishing that removal and recording a warning with the run was turned
  down, because a report written where nobody is looking goes unread.
  The rule covers every added or modified path, not only a rename's destination: the working
  tree is read with `--no-renames`, so nothing pairs a rename's removal with its addition, and
  execution cannot tell which added path is a rename's destination.
  The rule covers a directory that execution cannot list or enter because `git status` leaves
  out changes inside it and still exits 0. Where the directory cannot be entered, `git status`
  leaves out changes to tracked files, and where it cannot be listed, new files. Where git ignores
  the directory and tracks a file in it, `git status` leaves out a change to that file. Finding such a directory by the
  warning git prints was turned down: git translates the warning, so its text cannot be matched.
  So execution checks each directory itself.
  Such a directory stops the run even where nothing inside it changed, because execution cannot
  tell.
  The rule also covers a run that lost its claim on the item, because someone else took the item
  over while the worker ran. Such a run normally still publishes its work: a new pull request as a
  draft, or a merge of the base branch onto the pull request it was updating. Publishing what can
  be read, with a note naming the unreadable path, was turned down for both. In a draft, any
  removal could be half of a rename to the unreadable path. In a merge, the path would stay as the
  pull request had it, and git would take that as the merged result. So if the base branch had
  changed the path, merging the pull request would undo that change.
  Evidence: `git mv link link2` on a dangling symbolic link put the removal of the source in the change list with nothing for the destination, https://github.com/adamstallard/igor/issues/115
  Evidence: GitHub's tree API accepted a removal of a path the base tree holds and refused one of a path it lacks with 422 `GitRPC::BadObjectState`, recorded 2026-09-24 in [the design of `artifacts-carry-removals`](../../changes/archive/2026-09-24-artifacts-carry-removals/design.md)
  Evidence: `reconcile`, the command that reports lore proposals nobody has acted on, wrote its report to the log of a workflow run that succeeded, where nobody read it, https://github.com/adamstallard/igor/issues/79
  Evidence: with rename detection on, git folded a deletion the worker made into another path's record and the removal was lost, which `--no-renames` recovered, https://github.com/adamstallard/igor/issues/116
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2, and with git 2.39.5 on Linux in a `node:22` container as a user other than root: for a new directory with mode `000` that held a file, and for a tracked one in which a file had been changed or removed, `git status --porcelain -z -uall --no-renames` exited 0 and printed no record for anything inside; after a tracked file was moved into a new directory with mode `000`, it printed only the removal; for a directory with mode `111` it printed a tracked file's change and left out a new file, and for one with mode `444` it left out a tracked file's change and printed a new file, https://github.com/adamstallard/igor/pull/120
  Evidence: measured 2026-12-24 in the same runs: a walk of the tree that called `fs.access` with `R_OK | X_OK` on each directory found every directory with mode `000`, `111` or `444`, and `git check-ignore -z --stdin` then reported each ignored one, except one that held a tracked file, https://github.com/adamstallard/igor/pull/120
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2: for a directory with mode `000`, `git status` warned `could not open directory` under the locale `C`, and gave the warning in German under `de_DE.UTF-8` and in French under `fr_FR.UTF-8`, https://github.com/adamstallard/igor/pull/120
  Evidence: a run publishes a resolution before the check for a lost claim, onto the pull request's own branch and with the parents `[merge.head, merge.broughtIn]`, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L1941-L1973
  Evidence: `commitOnBranch` builds the commit's tree from the first parent's tree, here that of the pull request's branch, so a path it is not given stays as the branch has it, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/github.ts#L149-L185

- **Rationale: An artifact carries a changed path as the tree holds it.**
  The requirement has the artifact hold each changed path as what it is, whether a file, a
  symbolic link or a submodule, with the bytes git stores for it.
  Without it, execution would read every path a run changed as a regular file of UTF-8 text, and would publish each other kind wrong: a rename whose destination is a dangling
  symbolic link as the removal of its source alone, and a binary file with replacement
  characters in place of its bytes.
  Refusing each such path, in place of carrying it, was turned down. Where the base branch
  changed a submodule or a symbolic link, a refusal would stop every merge of the base branch
  into a pull request until a person made the merge by hand.
  Reading a file's blob with `git hash-object --path`, in place of staging the path, was
  turned down, because it would change the line endings of files nobody edited. A file can be
  stored with CRLF line endings in a repository that later sets `text=auto`. Staging the file
  keeps them, because git converts nothing where the stored blob already has CRLF. `git
  hash-object --path` does not check the stored blob, so it converts them, and the file would be
  published with every line changed.
  The worker can write everything under the clone's `.git`, and so could make execution's own git
  commands run a program of its choosing. The clone's configuration can name one as a hook, as
  `core.fsmonitor`, or as a filter driver, which git runs on a file as it reads or stages it. Once
  the worker has exited, execution therefore runs git with a git directory of its own, outside the
  clone. Overriding each such setting on the command line was turned down: git runs a hook that
  configuration defines under any name, and no option turns every one of them off.
  That directory's configuration is the one git reports in the clone before the worker starts.
  Copying only the clone's `config` file, and letting git read the machine's configuration for
  itself, was turned down:
  a setting can depend on where the git directory is or which branch is checked out, so what
  applied when the files were checked out would not apply when they are read back.
  Execution copies the clone's index because only the index holds a submodule the worker added. The
  worker can write the index too. An index entry can also say that its file is unchanged, and git then
  takes the entry's content in place of the file's. So execution has git read each such file again.
  A submodule is read from the index because execution checks none out when it makes the clone.
  The submodule's path is then an empty directory, and only its entry in the index, called a gitlink, holds the commit that
  the submodule is at.
  A published gitlink can name a commit that only the run's clone holds, which nobody else can
  fetch, and this is accepted. Only the worker can cause it, in one of two ways: it commits
  inside a submodule it checked out, or it runs `git add` on a repository it made inside the tree,
  which makes that repository a submodule. For either, the worker needs git commands that its
  role allows, or a script that an allowed command runs. Execution does not check for it: to
  learn whether a commit can be fetched, it would have to ask the submodule's own repository,
  which it may have no access to. GitHub does not check either.
  Edits that a worker makes inside a submodule it checked out, and does not commit, are left out
  of the artifact, and nothing says so. This too is accepted: to see them, git has to run inside
  the submodule, where the worker's own configuration can name a program for it to run. For the
  same reason paths are staged with `git update-index`, which never runs git inside a
  submodule. `git add` does, whenever the index already names the commit the submodule is at, as
  where the worker staged it.
  A symbolic link and a submodule can each be published as what they are, because GitHub's
  tree API takes an entry at mode `120000` and an entry at mode `160000`.
  Evidence: Igor refused to publish each resolution that brought in a base change to a submodule, or to a symbolic link that cannot be read as a file, https://github.com/adamstallard/igor/issues/134
  Evidence: a rename whose destination was a dangling symbolic link published the removal of its source alone, https://github.com/adamstallard/igor/issues/115
  Evidence: a 14-byte binary file read as UTF-8 came back as 20 bytes, with replacement characters in place of each byte that is not UTF-8, which is what would be published, https://github.com/adamstallard/igor/issues/67
  Evidence: on a repository that added `* text=auto` without renormalising, a file's stored blob id and the hash of its raw bytes were both `cd74300c`, while `git hash-object --path` gave `c66294bf`, recorded in [the design of `guard-silent-reverts`](../../changes/archive/2026-10-11-guard-silent-reverts/design.md)
  Evidence: measured 2026-12-22 with git 2.56.0, on a repository of that kind: `git hash-object --path` named a blob other than the stored one for an untouched file, and after a one-line edit `git add` staged the file's raw bytes, which differ from the stored blob by that one line, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-22 with git 2.56.0, in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`: a submodule's path was an empty directory, the index held its gitlink at mode `160000`, and reading the path as a file failed with `EISDIR`; after a merge that moved the gitlink without conflict, the index held, at stage 0, the commit the base branch's gitlink names, and `git add` of the path left it there, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-22 with git 2.56.0: `git add` ran a clean filter that the tree's `.git/config` defined, and with `* -filter` in the clone's `info/attributes` it ran none and staged the working tree's bytes, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0: after an edit that left a file's size unchanged, `git status --porcelain -z -uall --no-renames` ran a clean filter that the tree's `.git/config` defined, and with `* -filter` in the clone's `info/attributes` it ran none, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-31 in a clone whose `.git/config` defined a hook with `hook.x.command` and `hook.x.event = post-index-change`: with git 2.56.0 on macOS, `git -c core.hooksPath=/dev/null update-index` ran the hook's command, and with git 2.39.5 on Linux, which knows no such setting, it did not. With both versions, `git status` in a clone whose configuration set `core.worktree` to another directory reported that directory's files, and git run in a separate git directory, with `GIT_WORK_TREE` set to the clone, ran no hook, no `core.fsmonitor` program and no filter, and reported the clone's files, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS and git 2.39.5 on Linux: where a global `includeIf "onbranch:main"` turned on `core.autocrlf`, the checkout of `main` had CRLF line endings; in a git directory with a detached HEAD the condition did not hold, so a read there left `core.autocrlf` off and reported the untouched files as modified, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS and git 2.39.5 on Linux: after the worker staged one version of a file, set `skip-worktree` or `assume-unchanged` on it and wrote another, `git status` reported the staged version as a change, `git update-index --add` left the staged version in the index, and a run published that version, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS and git 2.39.5 on Linux: under `text=auto`, `git update-index --add --replace` of a file stored with CRLF, after a one-line edit, staged a change of one line, as `git add` does, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940
  Evidence: measured 2026-12-24 with git 2.56.0: after a commit made inside a checked-out submodule, `git status` reported the submodule as modified and `git add` of its path staged a gitlink to that commit, which the repository the submodule was cloned from did not hold; and after `git add` of a nested repository with a commit, `git status` reported it as `A`, with its gitlink in the index, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0, in a checked-out submodule whose own configuration defined a clean filter: `git status` of the outer repository ran the filter, and so did a second `git add` of the submodule once the index named its commit; a first `git add`, `git update-index` run twice, and `git status --ignore-submodules=dirty` ran nothing. `git add` and `git update-index` alike put the submodule's new commit in the index. With an edit that was not committed, `git status --ignore-submodules=dirty` printed nothing, https://github.com/adamstallard/igor/pull/137
  Evidence: GitHub documents the modes a tree entry may have as `100644`, `100755`, `040000`, `120000` for a symbolic link and `160000` for a submodule's commit, read 2026-12-22, https://docs.github.com/en/rest/git/trees#create-a-tree
  Evidence: measured 2026-12-23 on this repository at GitHub: `POST /repos/{owner}/{repo}/git/trees` answered `201 Created` to a tree holding an entry at mode `120000`, whether the entry gave a blob's id or the link's target as content; to a tree holding an entry at mode `160000` that named a commit of another repository, which this one does not hold; and to a tree whose mode `160000` entry named an id made up for the measurement, as measurement (g) records in https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-23 on this repository at GitHub, the requests the Igor sends after the tree request when it publishes, each sent for two trees: one holding an entry at mode `120000`, and one holding an entry at mode `160000` that named a commit this repository does not hold. For each of the two trees, `POST /repos/{owner}/{repo}/git/commits` answered `201 Created` to a commit on it, `POST /repos/{owner}/{repo}/git/refs` answered `201 Created` to a branch at that commit, and `PATCH /repos/{owner}/{repo}/git/refs/heads/{branch}` answered `200 OK` to moving the branch to a second commit on the same tree. After the move, the tree of the branch's commit held the entry with the mode and the id that were sent, as measurement (h) records in https://github.com/adamstallard/igor/pull/137

- **Rationale: A path git cannot store as the tree holds it is unreadable.**
  "Unreadable" here means that the run treats the path as one it cannot read, and publishes
  nothing. An artifact holds what git stores. A path that git cannot store, such as a file whose
  bytes do not fit the text encoding git's attributes give it, would be left out of the artifact.
  A path that git stores as something other than what the tree holds would be misstated in it.
  Either way nothing would say so, which is the harm that *A path execution cannot read is never
  silently omitted* stops a run for.
  For a nested repository that has a commit, `git add` stores a gitlink naming a commit that the
  published repository need not hold, and none of the files. For one with no commit it fails.
  A file can be larger than the Igor can hold as the text of one request to GitHub. Publishing the
  run's other changes without the file would misstate what the worker did, so such a file stops the
  run too.
  A file written into a submodule's empty directory would be lost with nothing saying so, because
  no git command that execution runs reports it. So execution lists that directory itself, which
  runs no git there, and stops the run where it finds a file.
  Evidence: measured 2026-12-22 with git 2.56.0: `git add` of an untracked nested repository that had a commit exited 0, warned `adding embedded git repository`, and staged an entry at mode `160000` naming the nested repository's own HEAD; for one with no commit it exited 128 with `does not have a commit checked out`, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 and git 2.39.5 on Linux: after a file was written into a submodule's empty directory, `git status --porcelain -z -uall --no-renames` printed nothing, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0: `git add` of a file with attribute `working-tree-encoding=UTF-16` and no byte order mark exited 128 with `BOM is required`, and staged nothing, https://github.com/adamstallard/igor/pull/137
  Evidence: a run that publishes while it holds its claim is recorded as `produced`, and `complete` then releases the claim and leaves the artifact to its reviewers, so nobody would be left to notice a missing path, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L2069-L2083 and https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/loop.ts#L454-L457

- **Rationale: An unresolved conflict without markers is unreadable.**
  "Unreadable" here means that the run treats the path as one it cannot read, and publishes
  nothing.
  A conflict in a submodule, a symbolic link or a binary file leaves no markers. Git leaves the
  version of the pull request's branch on disk, and nothing in the tree shows whether anyone
  resolved the conflict. Execution publishes a resolution as a commit with both
  sides of the merge as parents. So publishing such a path as the merge left it would record its
  conflict as settled in favour of the pull request's branch.
  A rule that stops on every path the index holds unmerged was turned down, because it would stop
  a run whose worker had resolved every conflict. A worker resolves an ordinary text conflict by
  editing the file, and the index still holds the file unmerged until execution stages it.
  A conflict between a file on one side and a link or a directory on the other has two names:
  git leaves the link or directory at the original name and puts the file beside it, under a
  name made of the path, `~` and either `HEAD` or the base branch's commit id, such as `a~HEAD`.
  Neither side's commit holds that name, so publishing
  it is never right, even where the worker edited the file there.
  A file in conflict that only one side has a version of does not stop the run, because its
  copy on disk is that side's whole version. Where one side deleted the file,
  the prompt tells the worker that leaving the other side's copy on disk keeps the file. Where
  each side renamed the file, each copy is on disk under the name its side gave it. If leaving a
  copy undoes a change the base made, such as a deletion, *A base change is undone only where the
  resolution says so* decides whether the run publishes.
  A submodule in conflict stops the run even where only one side still has it. Its directory is
  empty, so what is on disk is neither side's version, and git cannot stage it.
  A list of kinds, each with its own rule, was turned down: git also leaves no markers in a text
  file with the attribute `-merge`, for example, so a list would have to keep up with git.
  A worker may leave a conflict without markers alone because it means to keep the branch's
  version. It has no way to say so, and the run stops all the same, with a comment on the item that
  asks a person to resolve the conflict. Issue #278 holds the question of letting the worker declare it.
  Evidence: a submodule that a merge left unmerged was read as a deletion, and the artifact dropped it, https://github.com/adamstallard/igor/issues/127
  Evidence: a binary file in conflict that the worker never touched was published as the branch's side, and the run reported the conflict as resolved, https://github.com/adamstallard/igor/issues/278
  Evidence: measured 2026-12-24 with git 2.56.0, in one merge: a submodule, a symbolic link, a binary file, a text file with the attribute `-merge`, a file each side renamed to another name, and a file that one side replaced with a link and the other edited were all left unmerged with no conflict markers. An ordinary text file, also left unmerged, had markers; `git add` and `git update-index` of the submodule each exited 128, and `git add` of the link, the binary file and the `-merge` file staged the branch's side, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0, in merges where one side replaced a file with a link or a directory and the other edited the file: for a file `l` replaced with a link, status printed `AU l` and `DU l~origin_main`, and for a file `g` replaced with a directory, `DU g~origin_main`, where `AU` and `DU` mark an unmerged path of which one side has a version; merging the commit by its id, as the Igor does, ended the name in `~` and that id; and neither side's commit held the name, https://github.com/adamstallard/igor/pull/137
  Evidence: the Igor publishes a resolution with the parents `[merge.head, merge.broughtIn]`, the artifact branch's head and the base branch's commit that the merge brought in, https://github.com/adamstallard/igor/blob/bb1a201199dca9caaf54d7d8dc851cadfd4abc07/src/execute.ts#L1872-L1944
  Evidence: the prompt for a conflict tells the worker that the copy left on disk is the side that survived the delete, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L301-L303
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS and git 2.39.5 on Linux, in a merge where one side removed a submodule and the other moved it: status printed `DU sub`, `sub` was an empty directory, and `git update-index --add --replace sub` exited 128, https://github.com/adamstallard/igor/pull/137#issuecomment-8275304940

- **Rationale: A changed file that names a filter is unreadable.**
  A file "names a filter" where git's attributes, such as a line of `.gitattributes`, assign one to
  it. "Unreadable" here means that the run treats the file as one it cannot read, and publishes
  nothing.
  A repository can store files through a filter that encrypts them. Execution runs no filter, so
  if the worker changed such a file, execution would publish its content without encrypting it, and
  content that has been pushed cannot be taken back for certain, since others may have cloned it. Stopping costs less, since a person can finish the work by hand.
  The rule covers every way that execution publishes, and does not depend on whether the clone's
  configuration defines the filter.
  Warning about it in the documentation alone was turned down, because a warning does not keep
  the content from being pushed.
  Telling a filter that encrypts from any other was turned down: `.gitattributes` holds only a
  name the repository chose. Git LFS, which stores large files outside the repository, is also a
  filter named there, so a changed Git LFS file stops the run too.
  The attributes are read in the working tree and also in the commit the run started from and any
  base commit it merged, because the worker can edit the `.gitattributes` in the working tree.
  Filtered content that the worker copies or moves to a file no filter covers is not caught.
  Comparing the bytes of every new file with those of each filtered file was turned down, because
  it would find an exact copy only.
  Evidence: measured 2026-12-24 with git 2.56.0, in a clone whose configuration did not define the filter that `.gitattributes` named for a file: `git add` of a new file of that kind exited 0 and stored the working tree's bytes, with `* -filter` in the clone's `info/attributes` and without it, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 and git 2.39.5 on Linux: after `.gitattributes` was emptied in the working tree, `git check-attr --cached`, given a temporary index made with `git read-tree HEAD`, still named the filter; and a line in the clone's `info/attributes` that turned the filter off overrode that answer, https://github.com/adamstallard/igor/pull/137
  Evidence: GitHub's guide to removing sensitive data from a repository says that the data may still be accessible in any clones or forks of it, read 2026-12-31, https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository

- **Rationale: A filtered file left alone keeps its blob.**
  Execution runs no filter once the worker has exited, but the checkout that makes the clone, before
  the worker starts, runs each one that the machine's configuration defines. The file on disk then
  holds what the filter made, such as decrypted content. Git can report such a file as
  modified although nobody edited it, and staging it would store the decrypted content.
  So execution records each file's index entry and a hash of its bytes before the worker starts.
  Where the hash still matches afterwards, the worker did not change the file, and the blob in the
  recorded entry is what is published. Every file is recorded, since the worker can name a filter
  for any of them.
  Where both sides of a merge changed the file, the index holds a blob for each and neither is the
  merged content, so there is nothing to publish.
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 and git 2.39.5 on Linux, in a clone whose global configuration defined the filter: with `* -filter` in `info/attributes`, once the modification time of a file changed with no edit to it, status reported the file as ` M`, and `git add` stored its decrypted content, https://github.com/adamstallard/igor/pull/137
