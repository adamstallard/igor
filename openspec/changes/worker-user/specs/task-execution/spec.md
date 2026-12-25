## ADDED Requirements

### Requirement: The worker runs as a separate, unprivileged user

Under `igor serve`, the worker, every other *model step* (a `claude -p` call or session) in its tree
and every process they start SHALL be unable to read any credential the Igor holds beyond what it
hands them, or reach another role's worker or its files. The seat token SHALL be in no process's
arguments. On a *local host*, where `igor serve` runs, the worker and those steps SHALL run as the
*worker user* `igor-worker-<role>`, never root or the unit's `User=`, the *service user*.

#### Scenario: Code an allowed command runs cannot read the Igor's credentials

- **WHEN** a worker writes a test that reads a file only the Igor's user can read, and runs it
  through an allowed test command
- **THEN** the read is refused
- **AND** the file's content appears nowhere in the run's output

#### Scenario: The Igor's environment is unreadable

- **WHEN** a worker reads the Igor process's environment through `/proc`
- **THEN** the read is refused

#### Scenario: The seat token is not on a command line

- **WHEN** a worker is started as the worker user
- **THEN** the seat token is in the worker's environment
- **AND** it is in no process's arguments
- **AND** the Igor writes it to no file
- **AND** under the sudoers file the deployment ships, no journal line `sudo` writes for that
  start holds it

#### Scenario: A worker cannot reach another role's worker

- **WHEN** on a local host role `dev`'s worker reads or writes a file in a tree of role `docs`, or
  reads the environment of `docs`'s worker through `/proc`
- **THEN** each is refused

#### Scenario: A model step after the worker runs as the worker user

- **WHEN** the Igor starts a `claude -p` in the worker's tree after the worker exits, such as a
  prose pass that runs the repository's tests
- **THEN** that process, and every process it starts, runs as the worker user

#### Scenario: The worker user's name comes from the role

- **WHEN** the unit `igor@generalist` starts `igor serve generalist`
- **THEN** its worker runs as `igor-worker-generalist`
- **AND** the Igor itself runs as the service user the unit's `User=` names

#### Scenario: A lore file cannot name the worker user

- **WHEN** `igor.config.yaml`, or any other lore file, names a worker user
- **THEN** the Igor does not use that name, and loading `igor.config.yaml` with it fails, as it
  does for any unknown key

### Requirement: A sudo that passes a secret is preceded by a check that passes none

Before each `sudo` that passes the worker user a secret, the Igor SHALL run `sudo -n -u <worker
user> true`, which passes none: sudo can write the variables of a command it refuses to the journal
or root's mail. Where that check is refused, the Igor SHALL NOT run the `sudo` that passes the
secret, and SHALL fail the run, if there is one, as a failed spawn. `stuck-conditions`' *A failed
worker spawn is a condition on its instance* says how the refusal is recorded.

#### Scenario: Four calls pass a secret

- **WHEN** the Igor makes one of four calls: it spawns the worker; it starts a later model step, in
  the worker's tree or one of #153's with no tree; it runs one of #189's checks with a proxy URL that
  holds user info; or, at the start check (*Isolation is proved before any work is taken*), it probes
  the metadata endpoint through a proxy whose URL holds user info
- **THEN** it runs `sudo -n -u igor-worker-<role> true` first

#### Scenario: A refused sudo logs no seat token

- **WHEN** a sudoers line the start check found was removed after the start, and `igor serve`
  is about to spawn a worker
- **THEN** its `sudo -n -u igor-worker-<role> true`, which carries no secret, is refused, and the
  Igor fails the run without spawning, so no journal line holds the seat token
- **AND** where refusals reach #101's recurrence threshold, that instance takes no new item
  until its check at the start of a cycle passes

#### Scenario: A check before one of #189's checks is refused

- **WHEN** a sudoers line is removed after the start, and the Igor is about to run one of #189's
  checks as the worker user, with a proxy URL that holds a password
- **THEN** its `sudo -n -u igor-worker-<role> true` is refused, the run fails without the check,
  and no journal line holds the proxy password

#### Scenario: A refused check before the metadata probe refuses the start

- **WHEN** the start check is about to probe the metadata endpoint through a proxy, and its
  `sudo -n -u igor-worker-<role> true` is refused
- **THEN** `igor serve` refuses to start with status 78, and nothing is recorded under the
  instance's cure key

### Requirement: What the outbox holds when a worker starts

The outbox SHALL be empty when a worker starts, except for the declarations, `reverts.json`,
that the Igor writes back into it for #189's second worker run and, under `igor serve`, the
worker's index copy. The index copy SHALL NOT be read as a declaration. The worker's group,
which holds the Igor, can read the outbox.

#### Scenario: The index copy in the outbox is not a declaration

- **WHEN** `igor serve` starts a first worker run on a conflict-resolution item, with the index
  copy in its outbox
- **THEN** the index copy is the only file in the outbox when the worker starts
- **AND** the Igor reads no declaration from it

### Requirement: The worker can write its tree and outbox and nothing the Igor depends on

Under `igor serve`, the worker SHALL be able to create, edit and remove files in its working tree,
write its outbox, and run the role's allowed commands. It SHALL NOT be able to write the tree's git
directory (`<tree>-git`, beside the tree), the lore checkout or a worktree the Igor reads
configuration from, the Igor's installation, #174's `skills_dir`, the Igor's home or credential
files. The Igor SHALL keep no record, such as the execution log, in a local file the worker could
write.

#### Scenario: The worker edits and removes files in its tree

- **WHEN** a worker edits a file, creates one in a new directory, and runs `git rm` and `git mv`
- **THEN** each succeeds
- **AND** the artifact carries every one of those changes

#### Scenario: The worker's git trusts the tree

- **WHEN** a worker runs `git status` in its tree, which the Igor owns
- **THEN** it succeeds, through `safe.directory=*` in the worker user's own `~/.gitconfig`, which
  the start check sets where it is missing
- **AND** the worker's environment holds no `GIT_CONFIG_*` entry

#### Scenario: The tree's git directory is not writable by the worker

- **WHEN** a worker writes a hook or a configuration file into the tree's git directory
- **THEN** the write is refused

#### Scenario: The lore checkout is not writable by the worker

- **WHEN** a worker writes to the Igor's lore checkout or its installation
- **THEN** the write is refused

#### Scenario: The Igor's home and credential files are not writable by the worker

- **WHEN** a worker writes into the Igor user's home directory, or over a key file the Igor
  reads
- **THEN** the write is refused

#### Scenario: The worker cannot write the Igor's records

- **WHEN** a worker writes a file named `executions.ndjson` anywhere it can write
- **THEN** the Igor's record of the run is the one it wrote on the `igor-state` branch through the
  code host, and the worker's file is not read as a record

### Requirement: Nothing the worker writes is executed by the Igor

Git the Igor runs on a worker's tree SHALL have hooks, fsmonitor and submodule recursion off.
That git, and prose's and bug-hunter's scripts, SHALL get `GIT_CONFIG_NOSYSTEM=1` and
`GIT_CONFIG_GLOBAL=/dev/null`. Under `igor serve`, where the worker is another user, the Igor
SHALL NOT execute as itself a program the worker wrote, or one it named in git's
configuration.

#### Scenario: A hook the worker left is not run

- **WHEN** a tree holds a hook or a `core.fsmonitor` setting that names a program
- **AND** the Igor reads the tree's changes after the worker exits
- **THEN** the program does not run

#### Scenario: A filter the service user's configuration defines is not run

- **WHEN** the service user's global git configuration defines `filter.lfs`
- **AND** a worker's `.gitattributes` names that filter for a file it changed
- **THEN** the Igor's staging, its adding of the changed paths to its own index, and its status
  read run no filter
- **AND** a run that holds its claim publishes nothing, because #137 counts a changed file that a
  filter covers as one the Igor cannot read

#### Scenario: With no global configuration, a merge is given the Igor's identity on its command line

- **WHEN** the Igor runs a git merge in a tree, which needs a committer identity
- **AND** the merge reads no system or global git configuration, which held that identity
- **THEN** the merge gets the Igor's identity on its own command line

#### Scenario: A Git LFS file the worker did not change stays a pointer

- **WHEN** the worked repository stores a file through Git LFS, and the worker does not change it
- **THEN** the Igor checks it out as the LFS pointer the repository stores
- **AND** the published branch still holds that pointer

#### Scenario: A nested repository's filter is not run

- **WHEN** a worker creates a nested repository in its tree with working content, meaning a file
  its checked-out commit lacks or holds differently, whose own
  configuration defines a filter, and the worker's `.gitattributes` names that filter for a file
- **AND** the Igor reads the tree's changes after the worker exits
- **THEN** the filter does not run

#### Scenario: Under igor run, this requirement does not bar a filter the worker sets

- **WHEN** under `igor run`, where the worker runs as the Igor's own user, the worker sets a filter
  in the tree's git configuration
- **THEN** this requirement does not bar the Igor's git from running it, since the worker could run
  it as that user itself. #137's scenario *No filter driver runs* separately keeps the Igor's status
  read and staging from running one, by turning filters off for them

#### Scenario: The Igor runs no git inside a submodule

- **WHEN** a run's changes move a submodule's gitlink to another commit, with or without edits to
  files in the submodule's directory, and the Igor reads the tree's changes and stages the moved
  gitlink, once or more
- **THEN** the Igor runs no git command inside the submodule's directory

### Requirement: The Igor reads no file on the worker's behalf through a link

The Igor SHALL compare the worker's tree with its own index only after every model step started so
far has exited. Neither the Igor nor a process it runs as itself SHALL follow a symbolic link,
file or directory. A changed path beneath a link, or a changed file with more than one hard link,
SHALL stop the run, naming it. The run SHALL then publish nothing, even after a lost claim: an
exception to *Work finished before a claim is lost is offered, not discarded*.

#### Scenario: A link to a credential is published as a link

- **WHEN** a worker creates `notes.txt` as a link to a file only the Igor can read
- **THEN** the artifact carries `notes.txt` as a link whose target is that file's path, as #137's
  *An artifact carries a changed path as the tree holds it* requires
- **AND** the linked file's content is in no artifact, comment or record

#### Scenario: The signing scripts follow no link

- **WHEN** a worker replaces a file in its tree with a link to a file only the Igor can read, and
  a signing script of #153's reads that path
- **THEN** the read does not follow the link
- **AND** the linked file's content is in no artifact, comment, record or trailer

#### Scenario: A path beneath a linked directory stops the run

- **WHEN** a worker replaces a directory in its tree with a link, and a changed path lies
  beneath it
- **THEN** the run stops naming that path, and nothing is published
- **AND** nothing is read through the link

#### Scenario: A link a later model step makes is seen

- **WHEN** a model step after the worker creates a link in the tree
- **THEN** the Igor's link checks before the next staging (*The Igor stages only after its
  checks, and #153's trailers bind the last staging*) see it

#### Scenario: A hard link stops the run

- **WHEN** a changed file in the tree has a link count of 2
- **THEN** the run stops naming the file
- **AND** nothing is published, whether the run still holds its claim or has lost it, since the file
  could be a credential linked into the tree

#### Scenario: An index the worker edited hides nothing

- **WHEN** under `igor serve` a worker modifies a file and marks it unchanged in its *index
  copy*, the copy of the Igor's index that the Igor puts in the outbox for the worker's `git rm`
  and `git mv`
- **THEN** the Igor still reads the file as changed
- **AND** the artifact carries the change

#### Scenario: A path holding a backtick is escaped

- **WHEN** a run stops on a changed path named ``a`b``, under this requirement, or under *Every file
  read from the worker is a regular file with one link*
- **THEN** the reason names the path in a code span that the backtick does not end

#### Scenario: A file the worker made unreadable is not dropped

- **WHEN** a worker creates a file the Igor cannot read, and the run holds its claim
- **THEN** the run stops naming the file, as #120's *A path execution cannot read is never
  silently omitted* requires
- **AND** no artifact is published without it

### Requirement: Every file read from the worker is a regular file with one link

Each file the Igor, or a process it runs as the service user, opens from the worker's tree or
outbox, `reverts.json` included, SHALL be checked with `lstat`, opened without following a link
and without blocking, and read only if `fstat` shows a regular file with one link; otherwise the
run SHALL stop before publishing, naming the file. A symbolic link, read by `readlink` alone, and
a gitlink are never opened, and so are exempt. A parse error SHALL NOT quote the file
anywhere the Igor writes.

#### Scenario: A link in the outbox is not followed

- **WHEN** a worker makes its declaration file a link to another file
- **THEN** the Igor does not read the linked file
- **AND** the run stops, saying the declaration is not a regular file

#### Scenario: A hard-linked declaration file is not read

- **WHEN** the declaration file `reverts.json` has a link count of 2
- **THEN** the Igor does not read it
- **AND** the run stops, saying the declaration has more than one hard link

#### Scenario: A declaration file that is a FIFO is never opened

- **WHEN** the worker makes `reverts.json` a FIFO
- **THEN** the Igor does not open it, and does not wait on it
- **AND** the run stops, saying the declaration is not a regular file

#### Scenario: A declaration swapped for a FIFO after the check does not hang the Igor

- **WHEN** `reverts.json` is a regular file when the Igor checks it, and a process the worker
  started replaces it with a FIFO before the Igor opens it
- **THEN** the open does not wait on the FIFO
- **AND** the run stops, saying the declaration is not a regular file

#### Scenario: A declaration that does not parse is not quoted

- **WHEN** the declaration file is a regular file with one link whose content is not valid JSON
- **THEN** no refusal, comment, record or log the Igor writes quotes any of its content

#### Scenario: A changed symbolic link is published, not stopped

- **WHEN** a worker changes a symbolic link in its tree to point at a path that does not exist
- **THEN** the Igor reads the link's target with `readlink`, without opening it
- **AND** the run does not stop under this requirement, and the artifact carries the link

### Requirement: The Igor publishes the tree it recorded before the checks

After the last staging of the changed paths into its own index, the Igor SHALL record the staged
tree as a tree object in its own git directory, which under `igor serve` the worker user cannot
write. The worked repository's checks (#189) SHALL run only after that record, and the Igor SHALL
publish the recorded tree.

#### Scenario: A check cannot change the recorded tree

- **WHEN** a check running as the worker user rewrites a file the worker changed, and tries to
  write the Igor's git directory
- **THEN** the check starts only after the Igor has recorded the tree
- **AND** the write to the git directory fails
- **AND** the Igor publishes the tree object it recorded

#### Scenario: A deleted file is not in the recorded tree

- **WHEN** a worker deletes a tracked file, a model step deletes a new file that an earlier staging
  had put in the index, and no path is unreadable, which can keep a removal unpublished (#120)
- **THEN** the recorded tree holds neither file

### Requirement: No model step runs a prose or bug-hunter script

Where a role runs #153's steps, no model step SHALL run a prose or bug-hunter script, `prose
start` and `caller-result.sh` included. Each script those steps need SHALL run as the Igor's own
user, from `skills_dir`, never from the tree.

#### Scenario: No signing script runs as the worker user

- **WHEN** under `igor serve` #153's steps run on a worker's change
- **THEN** the Igor runs both of prose's calls and bug-hunter's minting script as the service user,
  with the scripts in `skills_dir`
- **AND** no prose or bug-hunter script runs as the worker user

### Requirement: The Igor stages only after its checks, and #153's trailers bind the last staging

A *staging* records changes, removals too, in the Igor's own index. Before each, every model step
started so far SHALL have exited, under `igor serve` every process the worker user owns SHALL have
been killed, and then the link and hard-link checks SHALL have passed. `git add` MAY open the files
without repeating these checks, an exception to the rules that a file is checked on opening and no
link is followed. #153's trailers, `Prose:` and `Bug-hunter-Tree:`, SHALL name the last staging's
tree.

#### Scenario: Both trailers bind to the tree the Igor publishes

- **WHEN** bug-hunter and then the prose pass edit the tree
- **AND** the worker had marked a changed file unchanged in its index copy
- **THEN** the last staged tree holds that file's change and both steps' edits
- **AND** both trailers name that tree, and it is the one the Igor publishes

#### Scenario: Every staging follows the kill and the checks

- **WHEN** the Igor stages before prose's first call, after the prose pass, and after the model
  steps that answer #153's cold read, a fresh model step that reads the commit's prose with no
  other context
- **THEN** before each staging every model step started so far has exited, and the link and
  hard-link checks have passed
- **AND** under `igor serve` every process the worker user owns has been killed before those checks

#### Scenario: No staging happens while a model step runs

- **WHEN** a model step is running in the worker's tree
- **THEN** neither it nor the Igor stages until it has exited

#### Scenario: A hard link made after the first staging is caught before the next

- **WHEN** a model step after the first staging hard-links a file only the Igor can read into
  the tree
- **THEN** the checks before the next staging stop the run, naming the path
- **AND** the file's content reaches no blob in the git directory

### Requirement: A kill, a release and a sweep reach what the worker owns

Under `igor serve`, the Igor SHALL kill, as *A kill reaches the worker's whole process tree*
says, when it ends a worker, after model steps exit, before each read or staging of the tree,
after #189's checks, and before a release. Releasing a tree and the startup sweep SHALL remove
what the worker created and `<tree>-prompt`, the tree's system prompt directory. For a local
worker the kill is by worker user, and releasing and the sweep SHALL act as that user where the
Igor cannot write.

#### Scenario: A command still running after the last model step is killed before the read

- **WHEN** the last model step exits while a command it started in its own session is still
  running
- **THEN** the Igor kills that command before it reads the tree

#### Scenario: A tree with a directory only the worker can write is removed

- **WHEN** a worker leaves a directory in its tree with mode `0700`
- **THEN** releasing the tree removes it
- **AND** under `igor serve`, a tree left by a crash is removed by the startup sweep

#### Scenario: A release removes the prompt directory

- **WHEN** the Igor releases a tree under `igor serve`
- **THEN** the tree, its outbox, its `<tree>-git` and its `<tree>-prompt` are all removed

#### Scenario: A command still running after the checks is killed before the release

- **WHEN** a check that runs as the worker user leaves a process running
- **THEN** the Igor kills it before it releases the tree

### Requirement: A kill by worker user follows a check that sudo allows it

Under `igor serve`, before each kill by worker user the Igor SHALL run `sudo -n -u <worker user>
true`, since a refused `sudo` exits 1, as a `pkill` that found no process does, and would pass
for a clean kill. Where the check is refused, the Igor SHALL skip the kill and fail the run,
reading and staging nothing more, recorded as a failed spawn. At process exit the refusal SHALL
go only to standard error.

#### Scenario: A refused check before a kill fails the run

- **WHEN** under `igor serve` a sudoers line is removed after the worker starts, and the Igor is
  about to kill the worker user's processes
- **THEN** its `sudo -n -u igor-worker-<role> true` is refused, and the run fails before the Igor
  reads or stages anything from the tree

#### Scenario: A refused check at process exit goes to standard error only

- **WHEN** under `igor serve` the process exits with a worker running, and the check before the
  kill is refused
- **THEN** the check ran synchronously, like the kill, and the refusal is written to standard
  error and recorded nowhere else

### Requirement: Under serve, a role's trees sit in its own directory of the state directory

Under `igor serve` on a local host, each tree, its outbox and `<tree>-git` SHALL sit side by side in
`/var/lib/igor/trees/<role>`, never in the unit's private `/tmp`. The tree and the outbox SHALL have
the worker's group and mode `2770`, and `<tree>-git` SHALL be read-only to the worker. Each
process's startup sweep SHALL look only in its own role's directory.

#### Scenario: Trees are in the role's directory

- **WHEN** `igor serve` provisions a tree for a worker
- **THEN** the tree, its outbox and its `<tree>-git` are under `/var/lib/igor/trees/<role>`
- **AND** none of them is under the unit's `/tmp`
- **AND** the tree and the outbox have the worker's group and mode `2770`, and the worker user
  cannot write `<tree>-git`

#### Scenario: A sweep leaves another role's trees alone

- **WHEN** the `igor serve` process of role `dev` starts on a host where role `docs` has trees
  under `/var/lib/igor/trees/docs`
- **THEN** its startup sweep removes nothing under `/var/lib/igor/trees/docs`

### Requirement: A model step with no tree runs as the worker user

Under `igor serve` on a local host, a model step of #153's with no tree SHALL run as the worker
user, in an empty directory in `/var/lib/igor/trees/<role>` with an outbox beside it. When the
step's last call, resumed calls included, has exited, the Igor SHALL remove both and the step's
system prompt file.

#### Scenario: A model step with no tree runs as the worker user

- **WHEN** #153 runs a model step that writes a pull request description, which has no tree
- **THEN** it runs as the worker user, in an empty directory under `/var/lib/igor/trees/<role>`
- **AND** a call that resumes the step's session runs in the same directory, with the same outbox
- **AND** the directory, its outbox and its system prompt file are gone once the step's last call
  has exited, and after a crash the next start's sweep removes them

### Requirement: Under serve, the worker cannot read the lore or the Igor's state

Under `igor serve`, the worker SHALL be unable to read or enter the lore checkout and every
worktree of it, and unable to list the Igor's state directory or its `trees` directory, which it
SHALL only pass through. It SHALL reach nothing else the Igor keeps in the state directory,
flagged questions and session-log copies included. `trees/<role>` SHALL be
enterable only by the Igor and that role's worker user. The start check SHALL prove this.

#### Scenario: The worker cannot read the lore checkout

- **WHEN** under `igor serve` a test the worker wrote lists the lore checkout, or reads a file in
  it or in the lore worktree this process reads its configuration from
- **THEN** each is refused

#### Scenario: The worker cannot read flagged questions or session-log copies

- **WHEN** under `igor serve` a test the worker wrote lists the state directory, or reads a file
  under `flagged-questions` or a session-log copy #174 keeps in the state directory, naming its
  path
- **THEN** each is refused
- **AND** the worker still reaches its own tree under `trees/<role>`

### Requirement: A seat key path a lore pull brings is probed before it is read

Under `igor serve`, where a lore pull (#208) changes the path the Igor reads `seatKey` from, the
Igor SHALL probe the new path as the start check probes the key's path before reading it. Where
the probe fails, the Igor SHALL keep the key it holds, read nothing from the new path, and log
the failure, naming the path.

#### Scenario: A seat key the worker can read is not loaded

- **WHEN** a lore commit points `seatKey` at a file the worker user can read
- **THEN** the Igor does not read that file, keeps the key it holds, and logs the path

#### Scenario: A seat key path that passes the probe is loaded

- **WHEN** a lore commit points `seatKey` at an existing file only the service user can read
- **THEN** the Igor reads the key from it

### Requirement: Isolation is proved before any work is taken

Before its first cycle, `igor serve` SHALL run the *start check*: everything the requirements
titled *The start check proves …* list. A failure SHALL refuse the start with status 78, naming
what failed. A path the check is given that does not exist, as the service user sees it, SHALL
be a failure. A file it has no path for SHALL be reported as not checked, never as passed.

#### Scenario: A named credential path does not exist

- **WHEN** a path the check is given to probe does not exist as the service user sees it, such
  as one `GITHUB_APP_PRIVATE_KEY_FILE` or `IGOR_ENV_FILES` names
- **THEN** the Igor refuses to start, naming that path, since a probe of a missing file proves
  nothing

#### Scenario: An environment file the check cannot name is not checked

- **WHEN** the check has no path for a file it would probe, such as the environment files when
  `igor serve` starts with `IGOR_ENV_FILES` unset
- **THEN** the check reports that file as not checked
- **AND** it does not report that file as passed

#### Scenario: A refused start exits with status 78

- **WHEN** any part of the start check refuses the start
- **THEN** the process exits with status 78 before its first cycle

### Requirement: The start check proves what the worker user cannot read

The start check SHALL prove that the worker user cannot read the Igor's environment, the App's key,
the key `seatKey` names, an environment file `IGOR_ENV_FILES` names or a canary file only the Igor
can read; cannot read or enter the Igor's home, the lore checkout or a worktree of it, or an entry
of the state directory other than `trees`; cannot list the state directory or `trees`; and has a
home holding none of the files the scenario on a credential file names.

#### Scenario: The worker user can read the App's key

- **WHEN** the worker user can read the file the Igor's private key is loaded from
- **THEN** the Igor refuses to start, naming that file

#### Scenario: The worker user can read the Igor's environment or the canary

- **WHEN** the worker user can read the Igor's `/proc/<pid>/environ`, or a canary file the
  check created that only the Igor can read
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user can read the lore checkout or the state directory

- **WHEN** the worker user can read or enter the lore checkout, can list the state directory or
  its `trees` directory, or can read or enter any other entry the Igor has in the state directory
- **THEN** the Igor refuses to start, naming that path

#### Scenario: A path hidden from the worker is not missing

- **WHEN** under the unit's `ProtectProc=invisible` the worker user cannot see
  `/proc/<igor pid>/environ`
- **THEN** the check finds the path exists, since the Igor tests existence as the service user
- **AND** the worker's read of it fails, so that probe passes

#### Scenario: The worker user can read an environment file the unit names

- **WHEN** `IGOR_ENV_FILES`, the list of environment files the operator sets in the unit, names
  `/etc/igor/env` and the worker user can read it
- **THEN** the Igor refuses to start, naming `/etc/igor/env`

#### Scenario: The worker user's home holds a credential file

- **WHEN** the worker user's home holds one of `~/.npmrc`, `~/.netrc`, `~/.git-credentials`,
  `~/.docker/config.json`, `~/.aws/credentials` and `~/.config/gh/hosts.yml`, whether the
  operator or an earlier worker put it there
- **THEN** the Igor refuses to start, naming the file

#### Scenario: A link to a credential file in the worker user's home refuses the start

- **WHEN** the worker user's home holds `~/.docker/config.json` as a symbolic link, even one
  whose target does not exist
- **THEN** the Igor refuses to start, naming `~/.docker/config.json`

### Requirement: The start check proves what the worker user cannot write

The start check SHALL prove that the worker user cannot write the lore checkout, the lore
worktree this process reads its configuration from, the Igor's installation, the `node` the Igor
runs on, the `claude`, `git` and `gh` the Igor runs or the directory the Igor finds each in,
`skills_dir`, a script the Igor runs from there, or #174's home template.

#### Scenario: The worker user can write the lore checkout

- **WHEN** the worker user can write the lore checkout
- **THEN** the Igor refuses to start, naming the lore checkout

#### Scenario: The worker user can write the Igor's installation or configuration worktree

- **WHEN** the worker user can write the directory holding the running `igor` or anything under
  it, the `node` it runs on, the `claude`, `git` or `gh` it runs or the directory it finds one
  in, or the lore worktree this process reads its configuration from (#208)
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user can write a script the Igor runs

- **WHEN** the worker user can write a script under `skills_dir/skills/` that the Igor runs
- **THEN** the Igor refuses to start, naming that script

#### Scenario: The worker user can write the home template

- **WHEN** the worker user can write #174's home template (*Every model step in the worker's
  home starts from Igor's template*)
- **THEN** the Igor refuses to start, naming the template's path

#### Scenario: The worker user can write skills_dir

- **WHEN** one try by the worker user to create and delete a file in `skills_dir` creates it
- **THEN** the Igor refuses to start, naming `skills_dir`
- **AND** the file the check created is deleted

### Requirement: The start check proves root and cloud metadata are out of reach

The start check SHALL prove that the worker user is in no root-equivalent group, may run no
command through sudo, can write no container engine's socket, and gets no HTTP response from the
metadata endpoint at `169.254.169.254` or `fd00:ec2::254`, directly or through the proxy the
worker is given. Another address a cloud serves credentials at is not checked.

#### Scenario: The worker user can reach the cloud metadata endpoint

- **WHEN** an HTTP request the worker user makes to port 80 of `169.254.169.254` or
  `fd00:ec2::254`, directly or through the proxy it is given, gets an HTTP response
- **THEN** the Igor refuses to start, naming that address and, where the response came
  through the proxy, the variable that holds the proxy URL, never the URL

#### Scenario: A host with no metadata endpoint passes

- **WHEN** neither address gives an HTTP response within 2 seconds, whether the connection is
  refused, blocked, times out, or is accepted and then closed
- **THEN** that check passes

#### Scenario: The worker user is in a root-equivalent group

- **WHEN** the worker user's groups include `docker`, `lxd`, `incus` or `disk`
- **THEN** the Igor refuses to start, naming the group

#### Scenario: The worker user may sudo

- **WHEN** `sudo -n -l` run as the worker user lists a command
- **THEN** the Igor refuses to start, saying the worker user must hold no sudo rights

#### Scenario: The worker user can write a container socket

- **WHEN** one of `/run/docker.sock`, `/var/run/docker.sock`, `/run/podman/podman.sock` and
  `/run/containerd/containerd.sock` exists and the worker user can write it
- **THEN** the Igor refuses to start, naming the socket

#### Scenario: A host without Docker passes

- **WHEN** none of the four sockets exists, and none of the six credential files is in the
  worker user's home
- **THEN** those checks pass, and neither is refused as a missing path

### Requirement: The start check proves the host can run a separate worker

The start check SHALL prove that the worker user exists and is neither root nor the Igor's own user;
that the Igor is in the worker user's group, and can start a process as the worker user through sudo
without a password; that the worker user can run `claude` and `pkill`; that sudo logs none of the
service user's commands; that the worker's git trusts the Igor's trees; that
`fs.protected_hardlinks` is `1`; and that the Igor's process is not dumpable and `fs.suid_dumpable`
is 0.

#### Scenario: The worker user is the Igor's own user

- **WHEN** the worker user the unit names is the user the Igor runs as, or root
- **THEN** the Igor refuses to start, saying a worker must run as a separate unprivileged user

#### Scenario: The worker user does not exist

- **WHEN** `igor serve` starts and `igor-worker-<role>` is no user on the host
- **THEN** the Igor refuses to start, naming the user

#### Scenario: The Igor is not in the worker's group

- **WHEN** the Igor's groups do not include the worker user's primary group
- **THEN** the Igor refuses to start, naming the group

#### Scenario: Hard links are not protected

- **WHEN** `igor serve` starts and `fs.protected_hardlinks` is not `1`
- **THEN** the Igor refuses to start, naming `fs.protected_hardlinks`

#### Scenario: sudo logs the commands it allows

- **WHEN** `sudo -n -l` run as the service user does not list `!log_allowed`
- **THEN** the Igor refuses to start, naming `/etc/sudoers.d/igor` and the missing
  `Defaults:igor !log_allowed`

#### Scenario: The worker user cannot run claude

- **WHEN** the worker user cannot execute the `claude` the Igor resolves
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user cannot run pkill

- **WHEN** `pkill` is missing on the host, as in a container image without `procps`, or the
  worker user cannot run it
- **THEN** the Igor refuses to start, naming `pkill`, since every kill uses it

#### Scenario: sudo asks for a password

- **WHEN** the Igor cannot start a process as the worker user without a password
- **THEN** the Igor refuses to start, naming the sudoers file to install

#### Scenario: The Igor is still dumpable

- **WHEN** `igor serve` reaches the start check and its own process is still dumpable, or
  `fs.suid_dumpable` is not 0
- **THEN** the Igor refuses to start, saying a crash could write its memory to disk

### Requirement: A prompt reaches claude on stdin, never in its arguments

Every `claude -p` the Igor starts SHALL take its prompt on stdin; no process's arguments SHALL
hold a prompt. A system prompt or text appended to one SHALL reach `claude` through
`--system-prompt-file` or `--append-system-prompt-file`, in a file the process's user can read and
no worker user can write. The Igor SHALL remove that file when the process exits, or at
`igor serve`'s next start after a crash. On a systemd host the unit SHALL set
`ProtectProc=invisible`; #192's container has no unit.

#### Scenario: The worker's prompt is not on its command line

- **WHEN** the Igor starts a worker
- **THEN** the item's prompt reaches `claude` on stdin
- **AND** neither it nor the system prompt is in any process's arguments

#### Scenario: Triage's prompt is not on its command line

- **WHEN** the Igor starts a triage call
- **THEN** the prompt about the item being triaged reaches `claude` on stdin
- **AND** the system prompt reaches it through `--system-prompt-file`

#### Scenario: Every other call takes its prompt on stdin

- **WHEN** the Igor starts a later model step in the worker's tree, #143's seat probe (a minimal
  call that reads a seat no run has read) or #174's startup skills check
- **THEN** its prompt reaches `claude` on stdin, and no argument holds it

#### Scenario: Text appended to a system prompt goes through a file

- **WHEN** the Igor appends text to a `claude -p`'s system prompt
- **THEN** the text reaches `claude` through `--append-system-prompt-file`
- **AND** no argument holds it

#### Scenario: No worker user can write the system prompt file

- **WHEN** the Igor writes the system prompt file for a `claude -p`
- **THEN** no worker user can write that file or replace it

#### Scenario: The system prompt file is gone after the call

- **WHEN** a `claude -p` the Igor started exits
- **THEN** the file its system prompt was read from no longer exists

#### Scenario: A system prompt file a crash left is swept

- **WHEN** `igor serve` crashes while a `claude -p` it started is running, and starts again
- **THEN** it removes that call's system prompt file as it starts, whether it is in
  `<tree>-prompt` beside a tree or in the `0700` directory, readable only by the Igor, where it
  writes such files for its own processes

#### Scenario: A worker cannot see another user's processes

- **WHEN** a worker running as its worker user under the unit lists `/proc`
- **THEN** it sees no process of the Igor's user or of another worker user

### Requirement: serve always has a worker user, and run never does

Under `igor serve`, a worker on the local host SHALL always run as its worker user, with no way
to run it as the Igor's own user. `igor run`, for development, SHALL always run the worker as
the Igor's own user and say so when it starts, naming what the worker can then use: the Igor's
credentials and whatever the person's own user can. Nothing else SHALL tell the Igor whether it
has a worker user. What `igor run` removes of an earlier run, it SHALL remove as its
own user, without `sudo`.

#### Scenario: serve has no same-user flag

- **WHEN** `igor serve --same-user` is run
- **THEN** it refuses the flag as unknown, and starts nothing

#### Scenario: run on a development machine

- **WHEN** `igor run` starts
- **THEN** it runs the worker as the same user, and its first line says workers run as its own
  user, can read its credentials, and can use whatever the person's own user can

#### Scenario: run removes its trees as its own user

- **WHEN** an `igor run` removes a tree of an earlier run, or the worker home or plugin directory
  #174 gives each run
- **THEN** it removes it as its own user and without `sudo`

#### Scenario: run ignores a worker user on the host

- **WHEN** `igor run` starts on a host where a user named `igor-worker-<role>` exists
- **THEN** it still runs the worker as the same user, and prints the same notice

### Requirement: A worker gets a secret only through the Igor, which registers it

Under `igor serve`, a secret SHALL reach the worker, a model step or a check only from the Igor.
The Igor SHALL hand over only two: the seat's token, which a check never gets, and a forwarded
proxy URL's user info. Under `igor serve` and `igor run` alike, it SHALL register each before
handing it over, as #217's *Each listed secret is registered before text can hold it* requires.
The exception, as in #217, is user info that only `NO_PROXY`, a list of hosts, holds by mistake.

#### Scenario: A secret is registered before the worker gets it

- **WHEN** the Igor hands a worker its seat's token, and the worker's output quotes the token
- **THEN** the token was registered with `rememberSecret` before the worker started
- **AND** credential redaction replaces it wherever #217's *Credential redaction replaces every
  credential the Igor knows* applies redaction to that output

#### Scenario: Under `igor run`, the worker can use its person's own credentials

- **WHEN** under `igor run` the person's home holds `~/.netrc`, no proxy URL in the Igor's
  environment holds user info, and a test the worker wrote reads `~/.netrc`
- **THEN** the test reads it, since the worker runs as the person's own user
- **AND** the Igor handed the worker no secret but the run's token, which it registered first

#### Scenario: A check gets no secret where no proxy URL holds one

- **WHEN** under `igor serve` the Igor runs a repository's check as the worker user, and no proxy
  URL in the Igor's environment holds user info
- **THEN** the check's environment holds no seat token and no other secret the Igor holds

#### Scenario: A password that only `NO_PROXY` holds is not registered

- **WHEN** under `igor serve` or `igor run`, `NO_PROXY` in the Igor's environment holds
  `http://alice:<password>@proxy.internal:3128`, and no other proxy variable holds that password
- **THEN** the worker gets `NO_PROXY` as the Igor's environment holds it, and the password is not
  registered
- **AND** the Igor neither refuses to start nor fails a run because of the password, however short
  it is

### Requirement: A secret too short to register is never handed over

In both modes, the Igor SHALL fail the run rather than hand the worker, a model step or a check
a secret shorter than 8 characters, which #217 cannot redact. Two are exempt: a proxy user name
with no password, since #217 redacts it as `<user>@<host>`, not alone, and a proxy password that
only `NO_PROXY` holds, which is there by mistake.

#### Scenario: A secret too short to register is not handed over

- **WHEN** the chosen seat's token is shorter than 8 characters
- **THEN** no worker is started, and the run fails naming the seat's token source

### Requirement: No agent socket reaches what the Igor starts for a worker

In both modes, the environment of a worker, a model step or a check SHALL hold no variable that
names an agent's socket, such as `SSH_AUTH_SOCK` or `GPG_AGENT_INFO`.

#### Scenario: No agent socket reaches the worker

- **WHEN** the Igor's own environment holds `SSH_AUTH_SOCK` or `GPG_AGENT_INFO`, under
  `igor serve` or `igor run`
- **THEN** no worker, model step or check the Igor starts has either in its environment

### Requirement: A proxy password too short to register refuses the start

Where a proxy variable that the Igor passes to a worker, other than `NO_PROXY`, holds a URL whose
password has 1 to 7 characters, counted after percent-decoding, `igor serve` and `igor run` SHALL
refuse to start and exit with status 78, naming each such variable, never the password or the URL.
They SHALL NOT refuse for a user name with no password, or with an empty one (`user:@host`), however
short.

#### Scenario: A short proxy password refuses the start

- **WHEN** `igor serve` starts with `HTTPS_PROXY` set to `http://alice:pw12@proxy.internal:3128`
- **THEN** it refuses to start and exits with status 78, naming `HTTPS_PROXY`
- **AND** the message holds neither `pw12` nor the URL

#### Scenario: igor run refuses a short proxy password too

- **WHEN** `igor run` starts with `HTTPS_PROXY` set to `http://alice:pw12@proxy.internal:3128`
- **THEN** it refuses to start and exits with status 78, naming `HTTPS_PROXY`
- **AND** the message holds neither `pw12` nor the URL

#### Scenario: A proxy user name with no password does not refuse the start

- **WHEN** `igor serve` starts with `HTTPS_PROXY` set to `http://alice@proxy.internal:3128`, or
  to `http://alice:@proxy.internal:3128`
- **THEN** it starts

### Requirement: Under serve, the worker user has no route to a credential the Igor did not hand it

Under `igor serve`, the worker SHALL reach neither the metadata endpoint, at `169.254.169.254`
or `fd00:ec2::254`, nor a root-equivalent right. On a systemd host the unit SHALL block the
endpoint with `IPAddressDeny=`; in #192's container the start check SHALL refuse until the host
does. A local worker user SHALL be in no root-equivalent group, hold no sudo right and write no
container socket, and the deployment guide SHALL warn against credentials in its home.

#### Scenario: The metadata endpoint is out of the worker's reach

- **WHEN** under `igor serve` a test the worker wrote opens a connection to port 80 of
  `169.254.169.254`
- **THEN** the connection fails, and no reply reaches the test

#### Scenario: The deployment guide keeps credentials out of the worker's home

- **WHEN** an operator reads `docs/deployment.md`'s section "A separate user for the worker"
- **THEN** it tells them to put no credential in the worker user's home, and that a credential a
  worker needs comes only from the Igor

### Requirement: Which secret reaches which process is decided by the Igor and its server

Which secret the Igor hands to which process SHALL be decided only by the Igor's code and the
server's own configuration: the Igor's environment, which the unit loads, and the files that
environment names, outside the lore checkout. An item, or anything a worker writes, SHALL NOT
decide it. Lore MAY choose which seat a role spends; that seat SHALL resolve only to a token of
its own: `IGOR_SEAT_<ID>`, or ciphertext that names its id (#171).

#### Scenario: Lore chooses a seat, not its secret

- **WHEN** a lore commit moves a role from seat `a` to seat `b`
- **THEN** the role's worker gets the token seat `b` resolves to, from `IGOR_SEAT_B` or from
  ciphertext naming `b`

#### Scenario: An item cannot route a secret

- **WHEN** an item's text asks for a variable of the Igor's environment to be given to the
  worker
- **THEN** the worker's environment is the one the Igor builds, unchanged by the item

#### Scenario: A worker's output cannot route a secret

- **WHEN** a worker leaves a file in its outbox or tree naming a variable of the Igor's
  environment
- **THEN** no later model step or check gets that variable

### Requirement: The gh and git children get an environment built from a list

Every `gh` and `git` process the Igor starts SHALL get an environment built from a list, never the
Igor's own: `PATH`, `HOME`, the network settings of the worker's environment, and what the call
needs. `gh` acting with a token of the Igor's SHALL get it as `GH_TOKEN`; a `gh` call as a
person's own login SHALL get that person's `GH_TOKEN`, `GITHUB_TOKEN`, `GH_HOST`, `GH_CONFIG_DIR`
and `XDG_CONFIG_HOME` where set. No other variable SHALL reach either.

#### Scenario: A gh child holds no seat token

- **WHEN** the Igor's environment holds `IGOR_SEAT_ADAM`, and the Igor runs `gh` with its App
  token
- **THEN** the `gh` process's environment holds `GH_TOKEN` and no `IGOR_SEAT_ADAM`

#### Scenario: A gh call as a person's login keeps that login

- **WHEN** the Igor runs `gh` as a person's own login, with `GH_TOKEN`, `GITHUB_TOKEN`, `GH_HOST`,
  `GH_CONFIG_DIR` and `XDG_CONFIG_HOME` set
- **THEN** the `gh` process gets each of the five, and no seat token

#### Scenario: A proxy still reaches gh and git

- **WHEN** the Igor's environment sets `HTTPS_PROXY`
- **THEN** every `gh` and `git` process the Igor starts gets it

### Requirement: A git child gets a token only when it reaches a remote

A `git` process the Igor starts SHALL get `GIT_SSL_CAINFO` and `GIT_SSL_CAPATH` where set, and
any `GIT_DIR`, `GIT_WORK_TREE` and `GIT_INDEX_FILE` the call sets. A git process for a worker's
tree, its clone included, SHALL also get what *Nothing the worker writes is executed by the
Igor* requires. Only a call that reaches a remote SHALL also get the `GIT_CONFIG_*` entries of
its credential helper, the variable that helper reads the token from, and
`GIT_TERMINAL_PROMPT=0`.

#### Scenario: A git child holds only its own token

- **WHEN** the Igor's environment holds `IGOR_SEAT_ADAM` and `GITHUB_APP_PRIVATE_KEY`, and the
  Igor fetches into a tree
- **THEN** the `git` process's environment holds its helper's token and `GIT_TERMINAL_PROMPT=0`
- **AND** it holds neither `IGOR_SEAT_ADAM` nor `GITHUB_APP_PRIVATE_KEY`
- **AND** no `GIT_CONFIG_*` entry an operator set in the Igor's environment

#### Scenario: A git child gets the CA and configuration variables

- **WHEN** the Igor's environment sets `GIT_SSL_CAINFO` and `GIT_SSL_CAPATH`, and the Igor runs
  `git status` in a tree
- **THEN** the `git` process's environment holds both, `GIT_CONFIG_NOSYSTEM=1` and
  `GIT_CONFIG_GLOBAL=/dev/null`

#### Scenario: A local git call gets no token

- **WHEN** the Igor runs `git status` in a tree
- **THEN** the `git` process's environment holds no token and no credential helper entry

#### Scenario: A git call in the lore checkout keeps the host's configuration

- **WHEN** #192's container trusts the lore checkout through `safe.directory` in the system git
  configuration, and the Igor runs `git rev-parse` there
- **THEN** the `git` process's environment holds neither `GIT_CONFIG_NOSYSTEM` nor
  `GIT_CONFIG_GLOBAL`, and the command succeeds

### Requirement: The Igor's memory is never written out by a crash dump

Under `igor serve`, before reading any credential, the Igor SHALL make its process not dumpable
and set its core-file limit to 0. On a systemd host the unit SHALL also set `LimitCORE=0`; in
#192's container the Igor's own limit stands alone. Where either call fails, or the start check
finds it dumpable or `fs.suid_dumpable` not 0, the start SHALL be refused with status 78. `igor run`
SHALL try both as early, where Igor ships native code for them, and start even if one fails.

#### Scenario: The Igor under serve is not dumpable

- **WHEN** `igor serve` has passed its start check
- **THEN** `prctl(PR_GET_DUMPABLE)` in its process returns 0
- **AND** a crash of the process writes no core file
- **AND** where it runs under the shipped systemd unit, that unit sets `LimitCORE=0`

#### Scenario: The Igor is not dumpable before it reads a credential

- **WHEN** `igor serve` starts with its App key in a file
- **THEN** its call to make itself not dumpable comes before it opens that file or reads any
  token source

#### Scenario: A failed call refuses the start

- **WHEN** under `igor serve` the Igor cannot make itself not dumpable
- **THEN** it refuses to start, and exits with status 78

#### Scenario: igor run on Linux makes the call

- **WHEN** `igor run` starts on Linux on x64
- **THEN** `prctl(PR_GET_DUMPABLE)` in its process returns 0 before it reads any token

#### Scenario: igor run on macOS starts without the call

- **WHEN** `igor run` starts on macOS
- **THEN** it starts, without the call

## MODIFIED Requirements

### Requirement: The worker is given an explicit environment holding no credential but its seat's

Execution SHALL build the worker's environment, never inherit the Igor's, from only the search
path, a home directory, the host's network settings, the chosen seat's token and, under
`igor serve`, `GIT_INDEX_FILE` naming the index copy in the outbox. Only that token and a proxy
URL's user info SHALL be credentials in it; other seats' tokens and the Igor's code-host and
tracker credential MUST NOT be in it or the tree. An unreadable token source SHALL fail the run,
naming it.

#### Scenario: The surface credential is absent

- **WHEN** a worker is spawned while the Igor holds a code-host token
- **THEN** that token is not in the worker's environment

#### Scenario: Only the chosen seat's token is present

- **WHEN** several seats are declared and one is chosen for an item
- **THEN** that seat's token is in the worker's environment
- **AND** no other seat's token is

#### Scenario: A seat whose token variable is unset fails loudly

- **WHEN** the chosen seat names a token variable that is not set
- **THEN** execution fails naming the variable
- **AND** no worker is spawned

#### Scenario: A seat whose file or command yields no token fails loudly

- **WHEN** the chosen seat names a file that cannot be read or is empty, or a command that
  fails, prints nothing, or is killed at its timeout
- **THEN** execution fails naming what was tried and why
- **AND** no worker is spawned

#### Scenario: A toolchain still runs

- **WHEN** a worker runs a build or a test in its working tree
- **THEN** the search path, home directory and network settings it needs are present

#### Scenario: A worker running as its own user is given its index copy

- **WHEN** `igor serve` spawns a worker as its worker user
- **THEN** `GIT_INDEX_FILE` in its environment names the index copy in its outbox

### Requirement: A kill reaches the worker's whole process tree

A kill SHALL end the worker and every process it started, and SHALL NOT fail where none is left.
The worker SHALL run in its own process group, which a kill under `igor run` ends. For a local
worker under `igor serve`, the kill SHALL end every process the worker user owns, after the
check *A kill by worker user follows a check that sudo allows it* describes has passed.

#### Scenario: A killed worker takes its subprocesses with it

- **WHEN** a worker with a subprocess running in its process group is killed for a limit
- **THEN** the subprocess does not outlive it

#### Scenario: A stopped run takes its subprocesses with it

- **WHEN** a worker with a subprocess running in its process group is killed because the run was
  stopped
- **THEN** the subprocess does not outlive it

#### Scenario: A worker that exited on its own

- **WHEN** cleanup kills a worker whose process group is already gone
- **THEN** no error is raised

#### Scenario: Under serve a command in its own session dies with the worker

- **WHEN** under `igor serve` a worker is killed while a command it started in a session of its
  own is running
- **THEN** that command does not outlive the kill

### Requirement: Igor forwards the termination it is sent

Where the process is asked to terminate, execution SHALL kill every worker it spawned and every
process each started: under `igor run` the worker's process group, and under `igor serve` on a
local host as *A kill reaches the worker's whole process tree* says. Where the process winds
down gracefully instead, the worker in hand SHALL be left to finish, and one still running when
the process exits SHALL be killed the same way.

#### Scenario: An interrupted process takes the worker with it

- **WHEN** a process with no graceful shutdown is sent SIGINT or SIGTERM while a worker runs
- **THEN** the worker is killed before the process exits: its process group under `igor run`,
  and every process of the worker user under `igor serve` on a local host

#### Scenario: Winding down leaves the item in hand running

- **WHEN** a process that winds down gracefully is signalled while a worker runs
- **THEN** the worker keeps running, and the item is completed or handed off as it would be

#### Scenario: No worker outlives the process

- **WHEN** the process exits with a worker still running
- **THEN** that worker is killed: its process group under `igor run`, and every process of the
  worker user under `igor serve` on a local host

### Requirement: A declaration is read only from the run's own outbox

A declaration SHALL be read only from the *outbox*: a directory outside the artifact's working
tree that the Igor makes for the run, that only the worker writes while it runs, and that the
Igor removes with the tree. A file the repository itself keeps SHALL NOT be read as a
declaration, at any path and however it got there. No path inside the tree is reserved: a file
the repository keeps is carried into the artifact like any other.

#### Scenario: A declaration the repository commits is not this run's word

- **WHEN** the repository keeps a file of declarations in its own tree and no worker writes one
  for this run
- **THEN** the revert is treated as undeclared and the item is handed off

#### Scenario: A file the repository keeps is content, not a channel

- **WHEN** the tree holds a file of declarations at a path the repository tracks
- **THEN** it is carried into the artifact like any other file, and authorizes nothing

#### Scenario: The declaration does not reach the artifact

- **WHEN** a resolution is published
- **THEN** no declaration is part of the published commit

## RENAMED Requirements

- FROM: `### Requirement: A declaration is read only from a directory the run owns`
- TO: `### Requirement: A declaration is read only from the run's own outbox`
