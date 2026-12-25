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
  Evidence: GitHub documents the modes a tree entry may have as `100644`, `100755`, `040000`, `120000` for a symbolic link and `160000` for a submodule's commit, read 2026-12-22, https://docs.github.com/en/rest/git/trees#create-a-tree
  Evidence: measured 2026-12-23 on this repository at GitHub: `POST /repos/{owner}/{repo}/git/trees` answered `201 Created` to a tree holding an entry at mode `120000`, whether the entry gave a blob's id or the link's target as content; to a tree holding an entry at mode `160000` that named a commit of another repository, which this one does not hold; and to a tree whose mode `160000` entry named an id made up for the measurement, as measurement (g) records in https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-23 on this repository at GitHub, the requests the Igor sends after the tree request when it publishes, each sent for two trees: one holding an entry at mode `120000`, and one holding an entry at mode `160000` that named a commit this repository does not hold. For each of the two trees, `POST /repos/{owner}/{repo}/git/commits` answered `201 Created` to a commit on it, `POST /repos/{owner}/{repo}/git/refs` answered `201 Created` to a branch at that commit, and `PATCH /repos/{owner}/{repo}/git/refs/heads/{branch}` answered `200 OK` to moving the branch to a second commit on the same tree. After the move, the tree of the branch's commit held the entry with the mode and the id that were sent, as measurement (h) records in https://github.com/adamstallard/igor/pull/137

- **Rationale: A path the Igor must not stage is never published.**
  Without this requirement the Igor reads a submodule that a merge left unmerged, which
  cannot be read as a file, as a deletion, and drops it from the artifact. Staging does not
  help: `git add` cannot store a nested repository with no gitlink, or an unmerged submodule,
  in a form a published artifact can use. For a nested repository that has a commit checked
  out, it stores a gitlink naming that repository's own HEAD, a commit the published
  repository need not hold, so a clone of the published branch may be unable to fetch it.
  For a nested repository with no commit, and for a submodule left unmerged in a clone that
  never checked it out, it fails and stores nothing.
  Evidence: a submodule that a merge left unmerged was read as a deletion, and the artifact dropped it, https://github.com/adamstallard/igor/issues/127
  Evidence: measured 2026-12-22 with git 2.56.0: `git add` of an untracked nested repository that had a commit exited 0, warned `adding embedded git repository`, and staged an entry at mode `160000` naming the nested repository's own HEAD; for one with no commit it exited 128 with `does not have a commit checked out`, https://github.com/adamstallard/igor/pull/137
  Evidence: measured 2026-12-22 with git 2.56.0, in a clone made as the Igor makes one: a merge of conflicting submodule bumps left the path with three index stages and status `UU`, and `git add` of the path exited 128 with `does not have a commit checked out`, leaving the three stages, https://github.com/adamstallard/igor/pull/137

- **Rationale: A path the Igor must not stage stops a run holding its claim.**
  Without this requirement, a run holding its claim would publish the rest of its work, and
  *A path the Igor must not stage is never published* would leave a submodule that a merge
  left unmerged out of what it publishes. The Igor publishes a conflict resolution as a
  commit that has both sides of the merge as parents, and whose tree is the artifact
  branch's tree with the run's files laid over it. With no entry for the submodule, that tree would keep the submodule as the branch's side has it. The resolution would then
  record the merge as complete, with the submodule's conflict settled for the branch's side
  and nothing in what is published saying so.
  For a nested repository, the run would publish the rest of its work as the finished item and
  then release its claim. Nobody would be left working on the item, and what was published would
  not say that a part is missing.
  Evidence: the Igor publishes a resolution with the parents `[merge.head, merge.broughtIn]`, the artifact branch's head and the base branch's commit that the merge brought in, https://github.com/adamstallard/igor/blob/bb1a201199dca9caaf54d7d8dc851cadfd4abc07/src/execute.ts#L1872-L1944
  Evidence: `commitOnBranch`, which makes that commit, builds its tree from the first parent's tree, with the files it is given laid over it, and with each path it is told to delete taken out, https://github.com/adamstallard/igor/blob/bb1a201199dca9caaf54d7d8dc851cadfd4abc07/src/github.ts#L144-L172
  Evidence: a run that publishes while it holds its claim is recorded as `produced`, and `complete` then releases the claim and leaves the artifact to its reviewers, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L2069-L2083 and https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/loop.ts#L454-L457

- **Rationale: A lost claim offers no partial merge and no empty draft.**
  Without this requirement, a run that lost its claim would publish the merge with an unmerged
  submodule left out. Work that has no pull request yet goes out after a lost claim as a new
  draft, but a resolution does not: the Igor commits it onto the branch of a pull request that is
  already open, and which may be ready for review. The commit has both sides of the merge as
  parents and keeps the branch's side of the submodule, so GitHub would no longer report the
  submodule's conflict. The message that names the submodule goes on the item, so nothing on the
  pull request would say that its conflict was never resolved.
  Publishing the resolution and naming the submodule in a comment on the pull request was turned
  down, because the pull request could then be merged with only that comment as a warning.
  A run that lost its claim and changed a nested repository still publishes whatever else it
  changed. The nested repository is no part of the merge, so leaving it out hides no conflict,
  and the run's message on the item names it.
  Where nested repositories are all the run changed, a draft would hold no change.
  Evidence: the Igor brings up to date any open pull request of its own that conflicts with its base, and does not look at whether it is a draft, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/predicate.ts#L39-L44
  Evidence: the resolution is published before the check for a lost claim, onto the pull request's own branch and with the parents `[merge.head, merge.broughtIn]`, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/execute.ts#L1941-L1973
  Evidence: `commitOnBranch` builds the commit's tree from the first parent's tree, so a path it is not given stays as the branch has it, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/github.ts#L149-L185
  Evidence: a lost claim's message is posted on the item, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/loop.ts#L492-L502, as a comment on the issue, https://github.com/adamstallard/igor/blob/841e0e0b8c18ae3df5c205c41c40a8198bde259c/src/github-adapter.ts#L572-L581

- **Rationale: A path git add refuses is never silently omitted.**
  `git add` can refuse a file that is readable. Without this requirement, nothing would say what
  a run does then, and an artifact without the file would look complete.
  Evidence: measured 2026-12-24 with git 2.56.0: `git add` of a file with attribute `working-tree-encoding=UTF-16` and no byte order mark exited 128 with `BOM is required`, and staged nothing, https://github.com/adamstallard/igor/pull/137
