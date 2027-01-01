## ADDED Requirements

### Requirement: The artifact carries no change the worker did not make

The commit that execution publishes as a run's artifact SHALL hold an *entry*, which writes or
removes one path, only where the worker edited, created or removed that path, or where execution's
own merge of the base branch into the working tree changed it. That commit SHALL remove a path
only where the worker or execution's merge removed it. Here *the worker* means any model session
the run starts in the working tree.

#### Scenario: A file the worker did not touch

- **WHEN** git reports a change to a path that the worker did not edit, create or remove, and that
  execution's merge of the base branch, if it made one, did not change; one such case is a tracked
  file whose name git by default reports in a Unicode normalisation form (`é` as one character, or
  as `e` and a combining accent) other than the one the index holds
- **THEN** execution's read of the working tree does not count git's report as a change, and the
  artifact carries no entry for the path
- **AND** the scenario *A volume that changes the form of a name* is an exception to this one

#### Scenario: A base change carried through a resolution

- **WHEN** execution merges the base branch into the working tree so that a worker can resolve a
  conflict on an artifact, and the merge changes, without a conflict, a file the worker does not
  edit
- **THEN** the artifact's entry for the file holds the content the merge gave the file

#### Scenario: A run in which the worker changed nothing

- **WHEN** a worker edits, creates and removes nothing, in a run where execution made no merge of
  the base branch
- **THEN** no artifact is published, rather than one carrying entries nobody made

#### Scenario: A changed path that is still in the working tree

- **WHEN** a merge leaves in the working tree a symbolic link whose target is missing, so that
  reading the link as a file fails, and neither the worker nor the merge removed the link
- **THEN** the artifact does not remove the link's path

#### Scenario: A volume that changes the form of a name

- **WHEN** the working tree is on a macOS HFS+ volume, which returns every name decomposed, and
  the index holds an untouched file's name composed
- **THEN** the artifact adds the file under the decomposed name and keeps the composed one, so it
  holds the file twice, an exception to this requirement

#### Scenario: A file made again under the other form of its name

- **WHEN** on a macOS volume that takes the two Unicode normalisation forms of a name for one
  file, a worker deletes a tracked file and creates it again under the other form of its name, and
  leaves the old name in the index
- **THEN** the artifact adds the file under the new name and does not remove the old one, so it
  holds the file twice. This is an exception to two rules of this capability: the requirement *No
  removal is lost to a read that reports two changed paths as one* and the scenario *A rename
  leaves no duplicate*

#### Scenario: An ignore rule in the other form of a name

- **WHEN** on macOS a `.gitignore` line names a directory in one Unicode normalisation form, and
  the worker creates files in a directory whose name on disk has the other form
- **THEN** git does not ignore those files, and the artifact carries them

### Requirement: What counts as an untouched file

Execution SHALL take a file as *untouched* where the *starting index* held one blob for it, and it
is still a regular file whose bytes on disk are those it had when that index was taken. A file
whose removal is all that git reports of it is not untouched. The starting index is git's index
after any merge execution makes and before any model session.

#### Scenario: The worker stops tracking a file that stays on disk

- **WHEN** the worker takes a file out of the index, as `git rm --cached` does, and adds it to
  `.gitignore`, so that the file stays on disk and git reports only its removal
- **THEN** the file is not untouched, and the artifact removes its path
- **AND** this holds for a file whose attributes name a filter too, an exception to *A filtered
  file left alone keeps its blob*

#### Scenario: The worker stops tracking a file that git does not ignore

- **WHEN** the worker takes a file out of the index, the file stays on disk, and git reports the
  path both as removed and as untracked
- **THEN** the artifact does not remove the path. Where the file's bytes did not change, the file
  is untouched. Where they did, the artifact's entry for it holds its new content

#### Scenario: A link left where a directory was moved from

- **WHEN** the worker moves a directory and leaves, under its old name, a symbolic link to it, so
  that each file's old path still reaches the file through the link
- **THEN** the artifact removes the old paths, and carries the link and the files at their new
  paths

#### Scenario: A file name changed only in case

- **WHEN** on a macOS volume that ignores case a worker runs `git mv File.txt file.txt`, so that
  the old name still reaches the file
- **THEN** the artifact carries `file.txt` and removes `File.txt`

#### Scenario: The worker replaces a file with a link to the same content

- **WHEN** the worker replaces a regular file with a symbolic link to a file of the same bytes
- **THEN** the artifact carries the link

#### Scenario: A conflict in which only one side has the file

- **WHEN** the artifact's branch deleted a file, the base branch changed it and brings in a
  `.gitattributes` line such as `* text`, the base branch's version has CRLF line endings, and the
  worker leaves that version as the merge put it on disk
- **THEN** the starting index counts as holding one blob for the file, the base branch's. The
  index also holds the blob of the commit where the two branches split, which is not counted
  because it is neither side's version
- **AND** the artifact's entry for the file holds the base branch's blob, with its CRLF line
  endings

#### Scenario: A conflict over the mode alone

- **WHEN** both sides of a merge add a file with the same blob and different modes, and the worker
  leaves it as the merge left it
- **THEN** the run stops, because *An unresolved conflict without markers is unreadable* applies
  to a conflict in which both sides have the file, and applies before this requirement does

### Requirement: An untouched file keeps the blob the index held

The artifact SHALL hold an untouched file (*What counts as an untouched file*) as the blob the
starting index held for it, at the mode the file now has. This is an exception to *An artifact
carries a changed path as the tree holds it*, and to *A path git cannot store as the tree holds it
is unreadable* for a file git refuses to stage. That requirement still stops the run for an
untouched file that needs an entry and is too large to carry.

#### Scenario: The repository already normalises line endings

- **WHEN** the commit a run starts from holds a `.gitattributes` line such as `* text` and a file
  whose stored blob has CRLF line endings, the run makes no merge, and git reports that file as
  modified though the worker did not change it
- **THEN** the artifact carries no entry for the file
- **AND** where the worker changed nothing else either, no artifact is published

#### Scenario: A merge brings in an attribute that normalises line endings

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* text`, neither the worker nor the merge changes a file whose stored blob holds CRLF line
  endings, and git reports that file as modified
- **THEN** the artifact carries no entry for the file
- **AND** the blob the artifact's branch holds for the file keeps its CRLF line endings

#### Scenario: A merge turns off a conversion made at checkout

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* -text`, neither the worker nor the merge changes a file that git checked out with CRLF line
  endings from a stored blob that holds LF, and git reports that file as modified
- **THEN** the artifact carries no entry for the file

#### Scenario: A merge changes a file that git would normalise

- **WHEN** execution's merge brings in, from the base branch, both a `.gitattributes` line such as
  `* text` and a new version of a file, the new version's blob holds CRLF line endings, the merge
  leaves no conflict in the file, and the worker does not change it
- **THEN** the artifact's entry for the file holds the base branch's blob, with its CRLF line
  endings

#### Scenario: A merge brings in a file that git refuses to stage

- **WHEN** execution's merge brings in, without a conflict, a file that `git add` refuses, such as
  one that git's attributes say is UTF-16 and that has no byte order mark, and the worker leaves
  the file alone
- **THEN** the artifact's entry for the file holds the base branch's blob
- **AND** the run is not stopped for the file, though git would refuse to stage it, and this holds
  whether the run still holds its claim on its work item or lost it

#### Scenario: The worker writes an attribute that normalises line endings

- **WHEN** the worker writes a line such as `* text` to `.gitattributes` and edits no other file,
  and git reports as modified a file whose stored blob holds CRLF line endings
- **THEN** the artifact carries `.gitattributes`, and no entry for the other file
- **AND** this holds where the worker also staged the other file, with `git add --renormalize` or
  any other command, because staging a file does not edit it

#### Scenario: The worker edits a file that git would normalise

- **WHEN** execution's merge of the base branch brings in a `.gitattributes` line such as
  `* text`, and the worker edits a file whose stored blob holds CRLF line endings
- **THEN** the artifact's entry for the file holds the blob that staging stores, in which git has
  normalised the line endings, as *An artifact carries a changed path as the tree holds it* states

#### Scenario: A merge that leaves nothing for a worker

- **WHEN** execution's merge brings in `* text` without any conflict, so the run starts no model
  session, and git reports as modified a file the merge did not change
- **THEN** the artifact carries no entry for the file

#### Scenario: The worker changes only a file's executable bit

- **WHEN** the worker makes a file executable and leaves its bytes alone, and the file's stored
  blob holds CRLF line endings that a `.gitattributes` line such as `* text` would normalise
- **THEN** the artifact carries the file as executable, with the blob the starting index held

#### Scenario: The worker makes a file executable that the merge changed

- **WHEN** execution's merge of the base branch changes a file without a conflict in it, and the
  worker then makes the file executable and leaves its bytes alone
- **THEN** the artifact's entry for the file holds the content the merge gave the file, line
  endings included, as executable

#### Scenario: An untouched file too large to carry

- **WHEN** the worker makes executable, and does not otherwise change, a file larger than the Igor
  can send to the code host, which it must do for each file the artifact has an entry for
- **THEN** nothing is published, and the handoff names the file and says that it is too large

#### Scenario: An untouched file that names a filter

- **WHEN** the attributes of an untouched file name a filter driver
- **THEN** the artifact holds the file as this requirement says, and *A filtered file left alone
  keeps its blob* is the same rule for that file

## MODIFIED Requirements

### Requirement: A published artifact is kept mergeable

Where an artifact an Igor produced can no longer merge into its base, the Igor SHALL bring it up to
date, on the artifact that exists rather than by replacing it. The code host SHALL merge the base
into the artifact's branch. Where that comes out clean the cycle for the item ends there; where it
conflicts, a worker resolves it. Unless the worker's clone still has the merge in progress, or its
`HEAD` contains both the branch and the base, the merge is *abandoned* and SHALL NOT be published.

#### Scenario: A conflict that has cleared costs no model

- **WHEN** the base is merged into an artifact reported as no longer merging, and the merge
  comes out clean after all
- **THEN** the artifact is brought up to date without invoking a worker

#### Scenario: A conflict is resolved, not regenerated

- **WHEN** bringing the base in conflicts
- **THEN** a worker resolves it on the existing artifact
- **AND** the artifact's history and any review on it survive

#### Scenario: An unresolvable conflict is handed off

- **WHEN** a conflict cannot be resolved within the role's action space or budget
- **THEN** the item is handed off, naming the artifact and what stands in the way

#### Scenario: Only the Igor's own artifact

- **WHEN** an artifact that cannot merge was produced by another party
- **THEN** the Igor does not act on it

#### Scenario: The worker abandons the merge

- **WHEN** a worker given a conflict ends the merge without committing it, as `git merge --abort` and
  `git reset` do, or leaves the branch's commits out, as a rebase onto the base does, whatever files
  it edits
- **THEN** nothing is published, and the item is handed off saying that the worker ran a git command
  that cancelled the merge or dropped the branch's commits
- **AND** where the run also stops for a path that is unreadable, the handoff gives that reason
  instead

#### Scenario: The worker commits the merge

- **WHEN** the worker resolves the conflict and commits the merge itself, and may edit more files
  afterwards
- **THEN** the resolution is published, just as one that the worker leaves uncommitted is

#### Scenario: A resolution that keeps the branch's files as they are

- **WHEN** the worker resolves every conflict by keeping what the artifact's branch has, declares each
  base change this undoes, and the base changed nothing else
- **THEN** the resolution is published, as a commit whose files are those of the artifact's branch and
  whose parents are that branch and the base
- **AND** a submodule, a symbolic link or a binary file left as the merge left it is still not
  resolved, by *An unresolved conflict without markers is unreadable*

### Requirement: A base change is undone only where the resolution says so

Before publishing a resolution, a commit with the base as a parent, the Igor SHALL check each path
the base changed since the merge base. If the commit restores the path's state before that change,
or what the branch has at a path the merge changed without a conflict, and no revert declaration the
worker wrote for this run names the path and the base state it discards (its content, or for a
deletion its absence), nothing SHALL be published and the item SHALL be handed off naming those
paths.

#### Scenario: A rewrite the base made is restored without a declaration

- **WHEN** a resolution would publish, for a path the base rewrote, the content that stood there
  before the base rewrote it, and no declaration names that path
- **THEN** nothing is published
- **AND** the item is handed off naming that path

#### Scenario: A deletion the base made is undone without a declaration

- **WHEN** a resolution would publish a path the base deleted since the merge base, and no
  declaration names that path
- **THEN** nothing is published
- **AND** the item is handed off naming that path

#### Scenario: A declared revert is published and said out loud

- **WHEN** a resolution restores a path the base changed and carries a declaration naming that
  path and the base state it discards
- **THEN** the resolution is published
- **AND** the path and what it undoes are named on the resolution and recorded with the run

#### Scenario: A declaration covers the path it names and nothing else

- **WHEN** a resolution restores two paths the base changed and declares one of them
- **THEN** nothing is published
- **AND** the handoff names the undeclared path
- **AND** a declaration of a path the resolution does not restore does nothing

#### Scenario: A declaration that does not match what the base holds authorizes nothing

- **WHEN** a declaration names a base state for a path that is not the state the base holds
- **THEN** the revert is treated as undeclared and the item is handed off

#### Scenario: A resolution that keeps the base's work needs no declaration

- **WHEN** every path the base changed survives the resolution, whether taken whole or combined
  with the artifact's own change
- **THEN** the resolution is published and no handoff is posted

#### Scenario: Agreeing with the base is not a revert

- **WHEN** the base deleted a path and the resolution deletes it too
- **THEN** the resolution is published, because nothing was restored

#### Scenario: The check runs before the commit, not after it

- **WHEN** a resolution is refused
- **THEN** no commit reaches the artifact's branch
- **AND** the refusal does not depend on anything the code host is asked afterwards

#### Scenario: A first artifact is unaffected

- **WHEN** an artifact is produced rather than resolved
- **THEN** no such comparison is made, because its commit names no base as a parent

#### Scenario: A file both sides changed goes back to the branch's version

- **WHEN** both sides changed a file, the merge combined the two without a conflict, a resolution of
  another conflict would publish the file as the artifact's branch has it, and no declaration names it
- **THEN** nothing is published, and the item is handed off naming that file
- **AND** the same holds for a file the branch also renamed. The handoff names it by its new path. The
  base has nothing there, so the base state to declare is the content the merge gave the file

#### Scenario: A file the merge left as the branch has it

- **WHEN** both sides made the same change to a file, or the merge gave it the content the branch
  already had
- **THEN** publishing the branch's version undoes nothing and needs no declaration
