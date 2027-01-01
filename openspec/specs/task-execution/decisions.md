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

- **Rationale: The artifact carries no change the worker did not make.**
  Without this requirement, an artifact can add a file nobody added. Nothing refuses such an
  artifact. GitHub's tree API refuses a removal of a path that the tree the commit is built
  on lacks, and the whole request with it, but it accepts an addition, so the artifact is
  published and a reviewer sees an added file that looks deliberate.
  The title names the worker alone. The rule also allows what execution changed
  by merging the base branch, which a resolution has to publish.
  The rule covers every path, not only files. An artifact once removed a submodule that nobody
  had removed: its path is a directory on disk, reading it as a file failed, and the failed read
  was taken for a removal. Reading a symbolic link whose target is missing fails too. A read can
  fail while the path is still in the working tree, so a failed read does not show a removal.
  The rule is not "the artifact carries exactly what the worker changed". Where the artifact's
  branch deleted a path and the base branch modified it, the merge leaves the base branch's
  copy in the working tree, and the worker removes that copy to keep the deletion. That
  removal must stay unpublished: the commit is built on the head of the artifact's branch,
  whose tree lacks the path, so GitHub would refuse the whole request.
  On macOS, git by default converts each name it reads from disk to composed Unicode form. It
  then reports an untouched file whose name HEAD holds decomposed as a new file, and an edited
  one under both names. So git runs with `core.precomposeunicode=false`, both in the clone, where
  a worker's `git add -A` would otherwise put the second name in the index, and in the git
  directory that execution reads the clone with. Git on other systems ignores the setting.
  In three cases on macOS, the artifact still carries something it should not. A file that a worker
  deletes and creates again under the other form of its name, leaving the old name in the index,
  is added under the new name, and the old name stays too. HFS+ returns every name decomposed, so there git reports an untouched file
  whose name HEAD holds composed as a new file. An ignore rule written in one form does not cover
  a directory whose name is in the other, so the files in it are published.
  Recognising a second name by comparing names and inodes would also work on HFS+. It was turned
  down because it takes code, where the setting takes none: the code would find each second name,
  take it out of the index, put back the name the index held before, and read status again. What the
  setting gives up is that, with the code, a file made again under the other form of its name would
  get one entry and not two.
  Evidence: on darwin, a tracked file that the worker left alone, whose name HEAD holds in decomposed form, was reported as untracked and published as an addition, https://github.com/adamstallard/igor/issues/124
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a plain clone and in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`: for an untouched tracked file whose name HEAD holds as `cafe` followed by U+0301, `git status --porcelain -z -uall --no-renames` printed `?? ` and the name with U+00E9, and nothing else, https://github.com/adamstallard/igor/pull/125
  Evidence: GitHub's tree API accepted a removal of a path the base tree holds and refused one of a path it lacks with 422 `GitRPC::BadObjectState`, recorded 2026-09-24 in [the design of `artifacts-carry-removals`](../../changes/archive/2026-09-24-artifacts-carry-removals/design.md)
  Evidence: a submodule that a merge left unmerged was read as a deletion, and the artifact dropped it, https://github.com/adamstallard/igor/issues/127
  Evidence: measured 2026-12-23 with git 2.56.0, in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`: after a merge in which the artifact's branch and the base branch each pointed a symbolic link at a different missing target, status showed `UU link`, the link was on disk pointing at the artifact branch's target, and reading it as a file failed with `ENOENT`, https://github.com/adamstallard/igor/pull/125
  Evidence: after a merge prints `DU` for a path and the worker removes the base's copy, the artifact's head lacks the path, so publishing the removal gives the request GitHub refuses, recorded in [the design of `read-every-removal`](../../changes/archive/2026-09-25-read-every-removal/design.md)
  Evidence: on darwin, an edit to a file whose name HEAD holds in decomposed form gave two entries for one file on disk, the decomposed name as modified and the composed name as added, https://github.com/adamstallard/igor/issues/124
  Evidence: measured 2026-12-23 on APFS, in the clone of a repository whose HEAD holds `cafe` followed by U+0301: with `-c core.precomposeunicode=false`, status printed nothing for the untouched file and one modified record after an edit, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2, on APFS and on a scratch HFS+ volume, for an untouched file whose name HEAD holds decomposed: after `git add -A`, status printed `A ` and the composed name, and the index held both names. On APFS with `core.precomposeunicode` set to `false` in the clone's configuration, status printed nothing after `git add -A`; and where a worker's edit removed the file and created it under the composed name, status printed ` M` for the decomposed name and `?? ` for the composed one, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 with git 2.56.0 in a clone on a scratch HFS+ volume, of a repository whose HEAD holds one name decomposed and another composed: reading the directory returned both names decomposed; with the default, status printed the first file as untracked under its composed name; with `-c core.precomposeunicode=false`, it printed the second as untracked under its decomposed name, https://github.com/adamstallard/igor/pull/125
  Evidence: git's documentation says of `core.precomposeUnicode` that "This option is only used by Mac OS implementation of Git", read 2026-12-23, https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreprecomposeUnicode
  Evidence: measured 2026-12-23 on Linux 7.0.14 in three `alpine:3` containers, with the working tree on overlay in one, on ext4 in one and on tmpfs in one, with git 2.56.1 and again with git 2.54.1, for a file whose name HEAD holds decomposed: a fresh clone's config held no `core.precomposeunicode`, and setting it to `true` or to `false` changed no output of status, `ls-files`, `ls-tree` or `add`; status printed nothing for the untouched file and one modified record, under the decomposed name, after an edit; `git add` of the composed name, which named no file, left the index as it was, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS: `git clone` with `-c core.precomposeunicode=false` wrote `true` and then `false` in the clone's configuration, and status used `false`; `git init --bare` wrote `true`, https://github.com/adamstallard/igor/pull/125#issuecomment-8276438266
  Evidence: measured 2026-12-31 on the same system: with the setting `true`, a new file in a directory whose name HEAD holds decomposed was reported under the composed directory name, and with it `false` under the decomposed one; an ignore rule that names a directory in composed form covered a directory created in decomposed form with the setting `true`, and did not with it `false`, https://github.com/adamstallard/igor/pull/125#issuecomment-8276438266
  Evidence: measured 2026-12-23 on macOS 26.6.2, on APFS and on a scratch HFS+ volume: `lstat` of a file's decomposed name and of its composed name gave the same device and inode, and a second file in the directory gave another inode, https://github.com/adamstallard/igor/pull/125
  Evidence: the steps that comparing names and inodes takes are written out as tasks 2.1 to 2.4, https://github.com/adamstallard/igor/blob/255cd62d97e6832eb3a3e0cc0a33d65fed3f02a8/openspec/changes/carry-only-what-happened/tasks.md

- **Rationale: What counts as an untouched file.**
  Execution saves a hash of each file's bytes, and the file's index entry, after any merge and
  before any model session. Once the worker has exited, a file whose bytes still have that hash is
  untouched, and the artifact gets the saved entry. The same record serves a file whose attributes
  name a filter: *A filtered file left alone keeps its blob* gives such a file its saved entry too.
  Where only one side of a conflict has the file, the file on disk is that side's, so it has one
  blob to keep. Where each side has a different blob, no one blob is the file's, so there is none to keep and the
  file is not untouched.
  The bytes alone would miss a removal, since a path the worker removed can still lead to the
  file. That happens where the worker took the file out of the index and had git ignore it, where a symbolic link
  leads from the path to the file, and where the volume ignores case. Publishing the saved index entry would then undo the removal, and
  nothing would report it. So a file that git reports only as removed is never untouched. Where git also reports the path as untracked, no rule ignores the file, so nothing says
  that the worker meant to remove it, and its bytes decide.
  Hashing every file before the worker starts has a cost. Two cheaper ways were turned down, each on
  a measurement.
  Recording only the files git reports as modified before the worker starts would miss a
  file git reports later: whether git reports such a file changes with the time between the
  checkout and the merge, and with the file's modification time. Comparing the bytes on disk
  with the blob the index holds would miss a file git converted at checkout, whose bytes on
  disk differ from its stored blob though nobody changed them.
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`, of a branch holding two files stored with CRLF line endings, which nobody edited: where a merge that brought in `* text` ran straight after the `reset --hard`, status printed ` M` for both files, in each of 3 runs; where that merge ran 3 seconds after the `reset --hard`, status printed nothing for either file, and then printed ` M` for one of them once its modification time alone was changed; where no merge ran, and `* text` was written to an untracked `.gitattributes` 3 seconds after the `reset --hard`, status printed ` M` for both files, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 with git 2.56.0, in a clone made the same way, of a branch whose `.gitattributes` says `* text eol=crlf` and which holds a file stored with LF line endings: the checkout held the file with CRLF line endings; after a merge brought in `* -text`, status printed ` M` for the file, which nobody had edited, `git hash-object --no-filters` gave its bytes on disk an object id other than the one the index held for it, `git add` staged those bytes, and `git diff --cached --numstat` counted each of the file's 3 lines as changed, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-31 on macOS (git 2.56.0) and Linux (git 2.54.1): after `git rm -r --cached dist` with `dist/` added to `.gitignore`, status printed `D ` for `dist/b`, which was still on disk, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: measured 2026-12-31 on the same two systems: after `git rm -r --cached dist` with no ignore rule, status printed `D ` for `dist/b` and also printed it as untracked, before and after an edit to it, https://github.com/adamstallard/igor/pull/125#issuecomment-8273533869
  Evidence: measured 2026-12-31 on the same two systems: after a directory was moved and a symbolic link to it left under the old name, status printed ` D` for a file's old path, which still reached the file through the link; putting the old index entry back replaced the staged link with the old path, https://github.com/adamstallard/igor/pull/125#issuecomment-8273533869
  Evidence: measured 2026-12-31 with git 2.56.0 on macOS, on a volume that ignores case: after `git mv File.txt file.txt`, status printed `D ` for the old name and `A ` for the new one, both names gave one inode, and putting the old index entry back left both names in the index, https://github.com/adamstallard/igor/pull/125#issuecomment-8273533869
  Evidence: measured 2026-12-31 on the same two systems: where the artifact's branch deleted a file stored with CRLF line endings, and a merge brought in `* text` and the base branch's change to it, status printed `DU`, the bytes on disk were the base branch's blob, and staging the file stored another blob, https://github.com/adamstallard/igor/pull/125#issuecomment-8276438266

- **Rationale: An untouched file keeps the blob the index held.**
  Without this requirement, an artifact can carry a file nobody edited with every line
  changed. Where a `.gitattributes` line such as `* text` covers a file stored with CRLF line
  endings, git can report the file as modified though nobody changed its bytes on disk, and
  staging it stores the file with LF line endings. In a repository that already holds
  such a line and such a file, git reports the file straight after the Igor's checkout, so
  every run there would publish it rewritten, with no merge needed. A line that a merge brings
  in does the same. A line such as `* -text` can do the
  reverse: where git checked a file out with CRLF line endings from a blob with LF, and the line
  turns that conversion off, staging stores the file with CRLF. Git's
  documentation treats rewriting stored line endings as a step someone takes on purpose,
  with `git add --renormalize`.
  The same happens to a file stored with CRLF line endings that the merge brought in from the
  base branch: staging would rewrite every line of the base branch's version. So the artifact
  carries the base branch's blob, which the index holds once the merge is made.
  A file whose executable bit alone changed keeps its blob too, at the new mode. Were a file
  stored with CRLF line endings staged after a `chmod +x`, under a line such as `* text`, git would
  rewrite every line ending in it.
  A file that the merge brought in without a conflict, and that git refuses to stage, needs no
  staging either: the base branch's blob is already in the index. Stopping the run on it, as
  *A path git cannot store as the tree holds it is unreadable* does for a file the worker
  changed, would block every resolution whose merge brings the file in, until someone repaired, on the
  base branch, a file that has nothing to do with the item.
  Evidence: measured 2026-12-22 with git 2.56.0: after a merge brought in `* text` or `* text eol=lf`, status printed ` M` for a file stored with CRLF line endings that nobody edited, `git add` staged it with LF line endings, and `git diff --cached --numstat` counted each of its 3 lines as changed; under `* text=auto` and `* text=auto eol=crlf`, status printed nothing for the file and staging kept the stored blob, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-23 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made as the Igor makes one, with `clone --depth 1 --no-checkout` and then `reset --hard`, of a branch holding two files stored with CRLF line endings, which nobody edited: where a merge that brought in `* text` ran straight after the `reset --hard`, status printed ` M` for both files, in each of 3 runs; where that merge ran 3 seconds after the `reset --hard`, status printed nothing for either file, and then printed ` M` for one of them once its modification time alone was changed; where no merge ran, and `* text` was written to an untracked `.gitattributes` 3 seconds after the `reset --hard`, status printed ` M` for both files, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-23 with git 2.56.0, in a clone made the same way, of a branch whose `.gitattributes` says `* text eol=crlf` and which holds a file stored with LF line endings: the checkout held the file with CRLF line endings; after a merge brought in `* -text`, status printed ` M` for the file, which nobody had edited, `git hash-object --no-filters` gave its bytes on disk an object id other than the one the index held for it, `git add` staged those bytes, and `git diff --cached --numstat` counted each of the file's 3 lines as changed, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 (APFS), in a clone made the same way: after a merge that brought in `* text` and, without a conflict, the base branch's change to a file stored with CRLF line endings, status printed `MM` for the file, the index held the base branch's blob, and `git add` replaced it with a blob whose 4 lines all differed from the base branch's, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 with git 2.56.0, in a clone whose merge of the base branch left a conflict in one file and brought in another without a conflict, one with attribute `working-tree-encoding=UTF-16` and no byte order mark: the index held the base branch's blob for the second file, status printed `A ` for it, and `git add` of it exited with 128, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-24 in another such clone: after `chmod +x` of a file nobody edited, status printed ` M` for it, and `git hash-object --no-filters` gave the same object id as before, https://github.com/adamstallard/igor/pull/125
  Evidence: measured 2026-12-31 on macOS (git 2.56.0) and Linux (git 2.54.1), in clones made with `clone --depth 1 --no-checkout` and then `reset --hard`, of a repository whose HEAD holds `* text` and a file stored with CRLF line endings: with no merge and no edit to the file, status printed ` M` for it in every clone, and `git add` staged it with each of its 3 lines changed, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: measured 2026-12-31 on the same two systems: after a merge that brought in `* text` and a new version of a file stored with CRLF line endings, status printed `MM` for the file, and `git add` replaced the base branch's blob, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: measured 2026-12-31 on the same two systems, for a file stored with CRLF line endings in a repository whose HEAD holds `* text`: after `chmod +x`, `git add` stored it at mode `100755` with each of its 3 lines changed, https://github.com/adamstallard/igor/pull/125#issuecomment-8273315168
  Evidence: measured 2026-12-31 on the same two systems, for a file stored with CRLF line endings that a merge changed without a conflict while it brought in `* text`: after `chmod +x`, its bytes on disk kept their object id, and `git add` changed every line of the merged version, while putting the index entry back with `git update-index --index-info` at mode `100755` kept the merged blob, https://github.com/adamstallard/igor/pull/125#issuecomment-8273533869
  Evidence: git's documentation of `git add --renormalize` says it is "useful after changing `core.autocrlf` configuration or the `text` attribute in order to correct files added with wrong CRLF/LF line endings", read 2026-12-23, https://git-scm.com/docs/git-add#Documentation/git-add.txt---renormalize
