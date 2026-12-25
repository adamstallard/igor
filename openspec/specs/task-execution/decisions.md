# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An artifact carries a changed path as the tree holds it.**
  Without this requirement, Igor reads every path a run changed as a regular file of UTF-8
  text, and each other kind is published wrong: a rename whose destination is a dangling
  symbolic link as the removal of its source alone, and a binary file with replacement
  characters in place of its bytes.
  Refusing each such path, in place of carrying it, was turned down. Where the base branch
  changes a submodule, or a symbolic link that cannot be read as a file, Igor already refuses
  to publish a merge that brings the change in, because what it would publish lacks the
  change. A rule that only refused would change nothing there.
  Reading a file's blob with `git hash-object --path`, in place of staging the path, was
  turned down. Where git decides by itself whether a file is text, as under `text=auto`,
  `git add` leaves the file's line endings alone when the index entry shows that the stored
  blob already holds CRLF. `git hash-object --path` consults no index entry, so it normalises
  them, and a file nobody edited would arrive with every line changed.
  Neither the Igor's `git status` nor its staging runs a filter driver, because a driver is a program that git configuration names,
  and the tree's own `.git/config`, which the worker can write, is such configuration, so the worker
  could make the Igor's git run a program of the worker's choosing.
  A submodule is read from the index because the Igor's clone never checks one out: the
  submodule's path is an empty directory, and only its gitlink says which commit it names.
  A published gitlink can name a commit that only the run's clone holds, which nobody else can
  fetch, and this is accepted. That happens only where the worker commits inside a submodule it
  checked out, or itself runs `git add` on a nested repository, so that `git status` no longer
  reports the repository as untracked. To do either, the worker needs git commands that its role
  allows, or a script that an allowed command runs. The Igor does not check for it: to learn whether a commit can be
  fetched, it would have to ask the submodule's own repository, which it may have no access to.
  GitHub does not check either.
  Edits that a worker makes inside a submodule it checked out, and does not commit, are left out of the artifact,
  and nothing says so. This too is accepted: to see them, git has to run inside the submodule,
  where the worker's own configuration can name a program for it to run. For the same reason a
  submodule is staged with `git update-index` and not `git add`: a second `git add` runs git there.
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
  Evidence: measured 2026-12-24 with git 2.56.0: after a commit made inside a checked-out submodule, `git status` reported the submodule as modified and `git add` of its path staged a gitlink to that commit, which the repository the submodule was cloned from did not hold; and after `git add` of a nested repository with a commit, `git status` reported it as `A`, with its gitlink in the index, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0, in a checked-out submodule whose own configuration defined a clean filter: `git status` of the outer repository ran the filter, and so did a second `git add` of the submodule once the index named its commit; a first `git add`, `git update-index` run twice, and `git status --ignore-submodules=dirty` ran nothing. `git add` and `git update-index` alike put the submodule's new commit in the index. With an edit that was not committed, `git status --ignore-submodules=dirty` printed nothing, https://github.com/adamstallard/igor/pull/137
  Evidence: GitHub documents the modes a tree entry may have as `100644`, `100755`, `040000`, `120000` for a symbolic link and `160000` for a submodule's commit, read 2026-12-22, https://docs.github.com/en/rest/git/trees#create-a-tree
  Evidence: measured 2026-12-23 on this repository at GitHub: `POST /repos/{owner}/{repo}/git/trees` answered `201 Created` to a tree holding an entry at mode `120000`, whether the entry gave a blob's id or the link's target as content; to a tree holding an entry at mode `160000` that named a commit of another repository, which this one does not hold; and to a tree whose mode `160000` entry named an id made up for the measurement, as measurement (g) records in https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-23 on this repository at GitHub, the requests the Igor sends after the tree request when it publishes, each sent for two trees: one holding an entry at mode `120000`, and one holding an entry at mode `160000` that named a commit this repository does not hold. For each of the two trees, `POST /repos/{owner}/{repo}/git/commits` answered `201 Created` to a commit on it, `POST /repos/{owner}/{repo}/git/refs` answered `201 Created` to a branch at that commit, and `PATCH /repos/{owner}/{repo}/git/refs/heads/{branch}` answered `200 OK` to moving the branch to a second commit on the same tree. After the move, the tree of the branch's commit held the entry with the mode and the id that were sent, as measurement (h) records in https://github.com/adamstallard/igor/pull/137

- **Rationale: A path git cannot store as the tree holds it is unreadable.**
  An artifact holds what git stores. A path that git cannot store, or stores as something other
  than what the tree holds, would be left out or misstated with nothing saying so. #120 already
  stops a run on a path it cannot read, for the same harm, so one rule covers a path the Igor cannot read and a path git
  cannot store.
  For a nested repository that has a commit, `git add` stores a gitlink naming a commit that the
  published repository need not hold, and none of the files. For one with no commit it fails.
  A conflict in a submodule, a symbolic link or a binary file leaves no markers, so nothing in the
  tree shows whether anyone resolved it. The Igor publishes a resolution as a commit with both
  sides of the merge as parents, so publishing such a path as the merge left it would record its
  conflict as settled for the branch's side.
  A rule that stops on every path the index holds unmerged was turned down: a worker resolves an
  ordinary text conflict by editing the file, and the index holds the file unmerged until the Igor
  stages it.
  A conflict between a file on one side and a link or a directory on the other has two names:
  git leaves the link or directory at the original name and puts the file beside it, under a
  name made of the path, `~` and the side. Neither side's commit holds that name, so publishing
  it is never right, even where the worker edited the file there.
  For any other path of which only one side has a version, the rule does not apply. If leaving
  it on disk undoes a change the base made, such as a deletion, the rule on undone base changes
  decides. If one side deleted the file, the prompt tells the worker that leaving the copy
  keeps it. If each side renamed the file, both copies are on disk under their own names.
  A list of kinds, each with its own rule, was turned down: git also leaves no markers in a text
  file with the attribute `-merge`, for example, so a list would have to keep up with git.
  A worker that means to keep the branch's version has no way to say so, and a person is asked.
  Issue #278 holds the question of letting the worker declare it.
  A file written into a submodule's empty directory would be lost with nothing saying so, because
  no git command the Igor runs reports it. Listing that directory finds it without running git
  there.
  Evidence: a submodule that a merge left unmerged was read as a deletion, and the artifact dropped it, https://github.com/adamstallard/igor/issues/127
  Evidence: a binary file in conflict that the worker never touched was published as the branch's side, and the run reported the conflict as resolved, https://github.com/adamstallard/igor/issues/278
  Evidence: measured 2026-12-22 with git 2.56.0: `git add` of an untracked nested repository that had a commit exited 0, warned `adding embedded git repository`, and staged an entry at mode `160000` naming the nested repository's own HEAD; for one with no commit it exited 128 with `does not have a commit checked out`, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0, in one merge: a submodule, a symbolic link, a binary file, a text file with the attribute `-merge`, a file each side renamed to another name, and a file that one side replaced with a link and the other edited were all left unmerged with no conflict markers. An ordinary text file, also left unmerged, had markers; `git add` and `git update-index` of the submodule each exited 128, and `git add` of the link, the binary file and the `-merge` file staged the branch's side, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0, in merges where one side replaced a file with a link or a directory and the other edited the file: for a file `l` replaced with a link, status printed `AU l` and `DU l~origin_main`, and for a file `g` replaced with a directory, `DU g~origin_main`, where `AU` and `DU` mark an unmerged path of which one side has a version; merging the commit by its id, as the Igor does, ended the name in `~` and that id; and neither side's commit held the name, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 and git 2.39.5 on Linux: after a file was written into a submodule's empty directory, `git status --porcelain -z -uall --no-renames` printed nothing, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0: `git add` of a file with attribute `working-tree-encoding=UTF-16` and no byte order mark exited 128 with `BOM is required`, and staged nothing, https://github.com/adamstallard/igor/pull/137
  Evidence: the Igor publishes a resolution with the parents `[merge.head, merge.broughtIn]`, the artifact branch's head and the base branch's commit that the merge brought in, https://github.com/adamstallard/igor/blob/bb1a201199dca9caaf54d7d8dc851cadfd4abc07/src/execute.ts#L1872-L1944
  Evidence: the prompt for a conflict tells the worker that the copy left on disk is the side that survived the delete, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L301-L303
  Evidence: a run that publishes while it holds its claim is recorded as `produced`, and `complete` then releases the claim and leaves the artifact to its reviewers, so nobody would be left to notice a missing path, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L2069-L2083 and https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/loop.ts#L454-L457

- **Rationale: A changed file that names a filter is unreadable.**
  A repository can store files through a filter that encrypts them. The Igor runs no filter, so
  it would publish such a file's plain content, and content that has been pushed cannot be taken
  back. A run that stops can be finished by hand. The rule covers every way the Igor publishes,
  and does not depend on whether the clone's configuration defines the filter.
  Warning about it in the documentation alone was turned down, because a warning does not keep
  the content from being pushed.
  Telling a filter that encrypts from any other was turned down: `.gitattributes` holds only a
  name the repository chose. So a changed Git LFS file stops the run too.
  The attributes are also read at the commits the run started from, because the worker can edit
  `.gitattributes`.
  Filtered content that the worker copies or moves to a file no filter covers is not caught.
  Comparing bytes was turned down: it would find an exact copy only, and where the clone's
  configuration does not define the filter, an exact copy holds the encrypted content and
  exposes nothing.
  Evidence: measured 2026-12-24 with git 2.56.0, in a clone whose configuration did not define the filter that `.gitattributes` named for a file: `git add` of a new file of that kind exited 0 and stored the working tree's bytes, with `* -filter` in the clone's `info/attributes` and without it, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2 and git 2.39.5 on Linux: after `.gitattributes` was emptied in the working tree, `git check-attr --cached`, given a temporary index made with `git read-tree HEAD`, still named the filter; and a line in the clone's `info/attributes` that turned the filter off overrode that answer, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-24 with the same two versions of git, in a clone whose global configuration defined the filter: once `* -filter` was in `info/attributes`, status reported ` M` for a file nobody edited after its modification time changed, and `git add` stored its decrypted content, https://github.com/adamstallard/igor/pull/137

- **Rationale: A lost claim offers no partial merge and no empty draft.**
  Work that has no pull request yet goes out after a lost claim as a new draft, but a resolution
  does not: the Igor commits it onto the branch of a pull request that is already open, and which
  may be ready for review. The commit has both sides of the merge as parents. For a path left out, that commit keeps the
  branch's side, so GitHub would no longer report that path's conflict. The message
  that names the path goes on the item, so nothing on the pull request would say that its conflict
  was never resolved.
  Publishing the resolution and naming the path in a comment on the pull request was turned down,
  because the pull request could then be merged with only that comment as a warning.
  Leaving out a path that the merge changed without a conflict does the same harm: the commit
  keeps the branch's version while its parents say that the base's change is in. Leaving out a
  removal does it too, and under #120 a run that lost its claim leaves out every removal when a
  path is unreadable. So after a merge the run publishes nothing, whichever path is unreadable.
  Where the run made no merge, the rest of the work is still published. Where nothing else is left, a draft would hold no change.
  Evidence: the Igor brings up to date any open pull request of its own that conflicts with its base, and does not look at whether it is a draft, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/predicate.ts#L39-L44
  Evidence: the resolution is published before the check for a lost claim, onto the pull request's own branch and with the parents `[merge.head, merge.broughtIn]`, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L1941-L1973
  Evidence: `commitOnBranch` builds the commit's tree from the first parent's tree, so a path it is not given stays as the branch has it, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/github.ts#L149-L185
  Evidence: a lost claim's message is posted on the item, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/loop.ts#L492-L502, as a comment on the issue, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/github-adapter.ts#L572-L581
