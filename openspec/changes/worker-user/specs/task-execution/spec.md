## ADDED Requirements

### Requirement: The worker runs as a separate, unprivileged user

Under `igor serve`, the worker, every later *model step* on its work (a `claude -p` call or session
that follows the worker's) and every process they start SHALL be unable to read any credential the
Igor holds beyond what it hands them, or to reach another role's worker or its files. They SHALL run
as the *worker user* `igor-worker-<role>`, never as root or as the *service user*, which the Igor
runs as.

#### Scenario: Code an allowed command runs cannot read the Igor's credentials

- **WHEN** a worker writes a test that reads a file only the service user can read, and runs it
  through an allowed test command
- **THEN** the read is refused
- **AND** the file's content appears nowhere in the run's output

#### Scenario: The Igor's environment is unreadable

- **WHEN** a worker reads the Igor process's environment through `/proc`
- **THEN** the read is refused

#### Scenario: A worker cannot reach another role's worker

- **WHEN** role `dev`'s worker reads or writes a file in a tree of role `docs`, or reads the
  environment of `docs`'s worker through `/proc`
- **THEN** each is refused

#### Scenario: A model step after the worker runs as the worker user

- **WHEN** the Igor starts a `claude -p` in the worker's tree after the worker exits, such as a
  prose pass that runs the repository's tests
- **THEN** that process, and every process it starts, runs as the worker user

#### Scenario: The worker user's name comes from the role

- **WHEN** the unit `igor@generalist` starts `igor serve generalist`
- **THEN** its worker runs as `igor-worker-generalist`

#### Scenario: A lore file cannot name the worker user

- **WHEN** `igor.config.yaml` names a worker user
- **THEN** loading it fails, as for any unknown key

### Requirement: Nothing secret is passed through sudo

The Igor SHALL start each process that runs as the worker user with `sudo`, running Igor's own
program, and SHALL pass it the environment, the working directory and the command to run on stdin.
No seat token or proxy password SHALL be in an argument or in the environment given to `sudo`,
because `sudo` can log both.

#### Scenario: The seat token is not on a command line

- **WHEN** a worker is started as the worker user
- **THEN** the seat token is in the worker's environment
- **AND** it is in no process's arguments and in nothing `sudo` logs

#### Scenario: A proxy password is not on a command line

- **WHEN** a worker is started, and the host's `HTTPS_PROXY` holds a password
- **THEN** the password is in no process's arguments and in nothing `sudo` logs

#### Scenario: A refused sudo logs no seat token

- **WHEN** the worker user's sudoers line is removed while `igor serve` runs, and the Igor then
  starts a worker
- **THEN** `sudo` refuses the command, and neither its log nor its mail to root holds the seat token

### Requirement: A failed operation as the worker user fails the run

Each time `sudo` starts Igor's program, that program SHALL first report to the Igor that it runs as
the worker user. Where that report does not come, or something the program itself does fails, such
as the kill, a run that has not published SHALL fail, publish nothing, and take nothing more from
the worker's tree. That holds after a run's time or cost limit too, an exception to *A limit does
not destroy what the worker already produced*.

#### Scenario: A refused kill fails the run

- **WHEN** a sudoers line is removed after the worker starts, and the Igor is about to kill the
  worker user's processes
- **THEN** the run fails before the Igor takes anything from the tree

#### Scenario: A refused kill for a limit fails the run

- **WHEN** a worker that has reported its result is to be killed at its run's time limit, and `sudo` refuses the
  kill
- **THEN** the run fails and publishes nothing, though the worker's result came

#### Scenario: A worker that exits non-zero is no failed operation

- **WHEN** Igor's program reports, starts `claude`, and `claude` exits 1
- **THEN** the Igor treats the exit as the worker's own, and the cycle goes on

### Requirement: A failed operation as the worker user ends the cycle

After a run that fails as *A failed operation as the worker user fails the run* says, the cycle
SHALL take no other item, because each would probably fail the same way. The watermark SHALL NOT
pass an item left untaken for this cause, which adds to those *Watermarks reduce reconsideration
without governing it* lists.

#### Scenario: A sudoers line that breaks in mid-cycle

- **WHEN** a cycle has three items to work, and the sudoers line is removed just before the run of the
  first item starts anything as the worker user
- **THEN** that run fails, and the Igor gives the claim on its item back, as after any error before a
  worker starts
- **AND** the cycle takes neither of the other two, and a later cycle reconsiders both

### Requirement: A kill refused as the Igor exits is reported

Where `sudo` refuses a kill that the Igor makes as its process exits, the Igor SHALL write the refusal
to standard error.

#### Scenario: A refused kill at process exit goes to standard error

- **WHEN** the Igor's process exits with a worker running, and `sudo` refuses the kill
- **THEN** the refusal is written to standard error

### Requirement: A cycle takes no work while the worker user cannot be started

At the start of each cycle, before taking any item, `igor serve` SHALL check that Igor's program
starts as the worker user. While it does not, the Igor SHALL take no item and SHALL log the worker
user's sudoers line and the host.

#### Scenario: A broken sudoers line stops the next cycle

- **WHEN** the sudoers line for `igor-worker-dev` is removed on `host-a` while `igor serve dev` runs
  there, and its next cycle starts
- **THEN** it takes no item, and its own output names `host-a` and the line that
  `igor-worker-dev` needs
- **AND** it reads no items from the tracker and starts no triage, so the watermark does not move
  past an item it never took
- **AND** it does not exit, and it opens no condition (`stuck-conditions`)

#### Scenario: A fixed line needs no restart

- **WHEN** the sudoers line is put back and the next cycle starts
- **THEN** the check passes, and the cycle takes items

### Requirement: Work done as the worker user counts only on exit status 0

The Igor SHALL take an operation that its own program carries out as the worker user, such as the
kill, as done only when the program exits 0 within a time limit that Igor fixes for it, and never on
what it prints, because a process the worker left runs as the same user, and can end the program or
write to its output. In any other case the operation has failed. Where the run has published, the
Igor SHALL log the failure and go on.

#### Scenario: A tree that cannot be removed does not undo the run

- **WHEN** a run has published, and releasing its tree exits 1
- **THEN** the Igor logs the failure, and the run keeps its outcome

#### Scenario: A stopped program does not hold up the Igor

- **WHEN** a process the worker left stops Igor's program with `SIGSTOP`, so that it neither ends nor
  prints
- **THEN** a run that has not published fails once the time limit passes, and the Igor does not wait
  any longer

#### Scenario: A kill that was itself killed does not count

- **WHEN** a process the worker left writes to the output of Igor's program, then ends it before it
  has killed anything
- **THEN** the run fails, and the Igor takes no changes from the tree

### Requirement: The worker and the Igor share no directory

Under `igor serve`, a run's tree and its *outbox*, the directory for files the worker hands back,
such as its declaration, SHALL belong to the worker user, in a directory no other ordinary user can
enter. The Igor SHALL fetch from the code host into a repository of its own, which the worker user
cannot read, and SHALL pass the commits on through a pipe.

#### Scenario: The worker gets an ordinary clone

- **WHEN** `igor serve` provisions a tree for a worker
- **THEN** the worker user owns the tree and its `.git`
- **AND** `git status`, `git rm`, `git mv` and `git log` succeed there with no setting of the Igor's

#### Scenario: The worker's clone holds no credential

- **WHEN** the Igor fetches with its token, and a worker then reads every file of its clone's `.git`
- **THEN** it finds no token, no credential helper and no remote URL holding user information

#### Scenario: A merge runs on the worker's side

- **WHEN** a run merges the base branch into the worker's tree
- **THEN** the Igor fetches the base branch into its own repository and passes the commits on
- **AND** git merges them in the worker's tree, as the worker user

### Requirement: The worker can write its tree and outbox and nothing the Igor depends on

Under `igor serve`, the worker SHALL be able to create, edit and remove files in its tree, write its
outbox, and run the role's allowed commands. It SHALL NOT be able to write the Igor's repository,
the lore checkout, the Igor's installation, the skills it loads (#174's `skills_dir`), or the Igor's
home or credential files. The Igor SHALL keep no record, such as the execution log, in a file the
worker could write.

#### Scenario: The worker edits and removes files in its tree

- **WHEN** a worker edits a file, creates one in a new directory, and runs `git rm` and `git mv`
- **THEN** each succeeds
- **AND** the artifact carries every one of those changes

#### Scenario: The Igor's files are not writable by the worker

- **WHEN** a worker reads from or writes to the Igor's repository, or writes to the lore checkout, the Igor's installation,
  `skills_dir`, the Igor's home or a key file the Igor reads
- **THEN** each of those is refused

#### Scenario: The worker cannot write the Igor's records

- **WHEN** a worker writes a file named `executions.ndjson` anywhere it can write
- **THEN** the Igor's record of the run is the one it wrote on the `igor-state` branch through the
  code host, and the worker's file is not read as a record

### Requirement: Nothing the worker writes is executed by the Igor

Under `igor serve`, the service user SHALL NOT execute a program the worker wrote, or one the worker
named in git's configuration or attributes. Every git command on the worker's tree SHALL run as the
worker user.

#### Scenario: A hook the worker left does not run as the Igor

- **WHEN** a tree holds a hook, a `core.fsmonitor` setting and a filter that each name a program, and
  the Igor takes the run's changes after the worker exits
- **THEN** the service user runs none of the three programs

#### Scenario: A hook has nothing to run in the Igor's repository

- **WHEN** the Igor's repository receives the tree the worker left, which holds a directory of hooks
  and a `.gitattributes` naming a filter
- **THEN** no hook or filter from that tree runs as the service user

### Requirement: The Igor reads no file on the worker's behalf through a link

Under `igor serve`, no process of the service user SHALL open a file in the worker's tree or outbox.
Igor's own program, running as the worker user, SHALL read both and hand the Igor the changes as git
objects and the declaration as text. So a link the worker makes, symbolic or hard, reaches only what
the worker user can read.

#### Scenario: A link to a credential is published as a link

- **WHEN** a worker creates `notes.txt` as a symbolic link to a file only the service user can read
- **THEN** the artifact carries `notes.txt` as a link whose target is that file's path
- **AND** the linked file's content is in no artifact, comment or record

#### Scenario: A directory replaced by a link gives nothing away

- **WHEN** a worker replaces a directory of its tree with a link to the lore checkout
- **THEN** no name or content of a file in the lore checkout is in any artifact, comment or record

#### Scenario: A link made while the tree is read gives nothing away

- **WHEN** a process of the worker user replaces a file with a link to the App's key while Igor's
  program reads the tree
- **THEN** the read is refused, and the key is in no artifact, comment or record

#### Scenario: A declaration that is not a regular file stops the run

- **WHEN** a worker makes its declaration file, `reverts.json`, a FIFO or a symbolic link
- **THEN** the run fails, saying the declaration is not a regular file, and opening it does not block
  the Igor

#### Scenario: The signing scripts read the Igor's copy

- **WHEN** a script that signs a commit for the Igor reads the changed files
- **THEN** it reads them from the Igor's own repository, never from the worker's tree
- **AND** in the checkout the script runs in, a symbolic link the worker left is a plain file that
  holds the link's target, so the script cannot follow it

### Requirement: serve and run make the same artifact

Under `igor serve`, Igor's program SHALL stage the worker's changes on the worker's side, in a git
index outside the clone's `.git`. #137's *An artifact carries a changed path as the tree holds it*
SHALL read each path from that index. The artifact SHALL be the one `igor run` would make of the same
tree.

#### Scenario: The same tree gives the same artifact

- **WHEN** the same changed tree is taken once under `igor serve` and once under `igor run`
- **THEN** both artifacts hold the same paths, modes and content

### Requirement: What the worker's side hands over is checked before use

The Igor SHALL store git objects from the worker's side only after git's strict object check passes
on them. Where the check fails, an object is missing or the hand-over is cut short, the run SHALL
fail and publish nothing.

#### Scenario: A tree naming a path outside it is refused

- **WHEN** the worker's side hands over a tree with an entry named `..`, `.git` or `a/b`
- **THEN** the run fails, and nothing is published

#### Scenario: A hand-over cut short is refused

- **WHEN** the worker's side ends before it has sent every object of the tree
- **THEN** the run fails, and nothing is published

#### Scenario: A tree with a missing file is refused

- **WHEN** the worker's side hands over a tree naming an object neither it nor the Igor's repository
  holds
- **THEN** the run fails, and nothing is published

### Requirement: Changes are taken only once the worker's processes are gone

Under `igor serve`, the Igor SHALL take changes from the worker's tree only after the worker and
every later model step started so far have exited and the worker user's remaining processes have
been killed. The tree's commit and files as they were before the worker started SHALL be recorded in
the Igor's memory, never in a file of the worker user's.

#### Scenario: A worker cannot change what its work is compared with

- **WHEN** a worker rewrites every file it can, its clone's `.git` included
- **THEN** its changes are still those between the tree it was given and the tree it left

#### Scenario: A command still running after the last model step cannot change what is taken

- **WHEN** the last model step exits while a command it started in its own session is still writing
  to the tree
- **THEN** that command is killed before the changes are taken

#### Scenario: Changes are taken again after a later model step

- **WHEN** the Igor takes the changes, and a prose pass then edits the tree
- **THEN** the Igor takes them again once the prose pass has exited and the kill has run
- **AND** what it publishes holds the prose pass's edits

### Requirement: Each run starts with nothing an earlier run left

Under `igor serve`, before each run, the Igor SHALL kill the worker user's processes, and remove
everything in the worker user's home and that user's files in the shared temporary directories,
because a file or a process that one worker left could act on the next. A tree that a crash left
goes then, whatever its age, an exception to *The abandoned-tree threshold derives from the worker's
longest possible life*.

#### Scenario: A later worker finds nothing of an earlier one's

- **WHEN** a worker leaves `.npmrc` in its `HOME`, a `CLAUDE.md` and a `node_modules` directory in the
  worker user's home, and a process running, and the role's next run starts
- **THEN** that process is gone, and so is each of those files before the next worker starts

#### Scenario: A file in a temporary directory is removed

- **WHEN** a worker leaves a directory `/tmp/node_modules`, and the role's next run starts
- **THEN** that directory is gone

#### Scenario: What a crash left is removed

- **WHEN** a crash leaves a run's tree, and the role's next run starts
- **THEN** the tree, its outbox, its `HOME` and its system prompt file are gone

#### Scenario: A link is removed, not followed

- **WHEN** a worker leaves in the worker user's home a link to a directory it can write
- **THEN** the link is removed, and that directory keeps everything in it

### Requirement: A run's home goes with its tree

Under `igor serve`, `HOME` for the worker and every later model step SHALL be a new directory of that
run's, holding at most #174's template when the run starts. Before it releases the tree, the Igor
SHALL kill the worker user's processes again. The release SHALL remove the run's `HOME`, its tree, its
outbox and its system prompt file.

#### Scenario: A later model step has the worker's home

- **WHEN** a model step starts in a run's tree after the worker exits
- **THEN** its `HOME` is the same directory that the run's worker had, with whatever the worker left there, except what #174 resets before each model step

#### Scenario: A tree with a closed directory is removed

- **WHEN** a worker leaves a directory in its tree with mode `0500`, holding a file
- **THEN** releasing the tree removes it
- **AND** the run's `HOME`, outbox and system prompt file are gone too

#### Scenario: A command still running is killed before the release

- **WHEN** the run's last model step leaves a process running
- **THEN** the Igor kills it before it releases the tree

### Requirement: A model step with no tree runs as the worker user

Under `igor serve`, a model step of #153's with no tree SHALL run as the worker user, in an empty
directory with an outbox of its own. Both SHALL be removed when the step's last call, resumed calls
included, has exited.

#### Scenario: A model step with no tree runs as the worker user

- **WHEN** #153 runs a model step that writes a pull request description
- **THEN** it runs as the worker user, in an empty directory of that user's
- **AND** a call that resumes the step's session runs in the same directory, with the same outbox and
  the same `HOME`
- **AND** the directory and the outbox are gone once the last of those calls has exited

### Requirement: One igor serve of a role runs on a host

Before it first starts a process as the worker user, `igor serve` SHALL take a lock on
`/var/lib/igor/<role>.lock`, and SHALL hold it until it ends. Where another process holds the lock,
the second SHALL exit with status 78 and name the role, because both would use one worker user. So
the several processes that *An Igor holds exactly one role* allows for one role have to run on
different hosts.

#### Scenario: A second process of the role is refused

- **WHEN** the unit `igor@dev` is running, and a person starts `igor serve dev` by hand on that host
  as the service user
- **THEN** the second process exits with status 78, naming `dev`
- **AND** it has ended no process of `igor-worker-dev` and removed none of its files

#### Scenario: A process that was killed leaves no lock

- **WHEN** an `igor serve dev` is ended with `SIGKILL`, and another starts on that host
- **THEN** the other takes the lock, and its start goes on

#### Scenario: Another role's process is not refused

- **WHEN** `igor serve dev` and `igor serve docs` start on one host
- **THEN** each takes its own role's lock, and both run

### Requirement: Isolation is proved before any work is taken

Before its first cycle, `igor serve` SHALL run the *isolation check*: everything the requirements
titled *The isolation check proves …* list. A failure SHALL refuse the start with status 78, naming
what failed.

#### Scenario: A refused start exits with status 78

- **WHEN** any part of the isolation check fails
- **THEN** the process exits with status 78 before its first cycle

### Requirement: A path the isolation check cannot find is a failure

A path that the isolation check is given and that does not exist, as the service user sees it, SHALL
be a failure, because nothing shows who could read a file that is not there. A container engine's
socket may be missing. Where the Igor is not told the path of a file to check, it SHALL report that
file as not checked, never as passed.

#### Scenario: A named credential path does not exist

- **WHEN** a path the check is given, such as the one `GITHUB_APP_PRIVATE_KEY_FILE` names, does not exist
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The seat key's file does not exist

- **WHEN** `igor.config.yaml` names `seatKey: /etc/igor/seat-key.txt`, and no such file exists
- **THEN** `igor serve` refuses to start, naming that path, even where no seat file holds a token encrypted to
  that key

#### Scenario: A seat key that the Igor cannot read stops no start

- **WHEN** the file `seatKey` names exists, and neither the service user nor the worker user can read
  it
- **THEN** the isolation check passes that path and the start goes on, and the seats whose tokens that key
  decrypts are out of use, as #171's
  *A seat Igor cannot decrypt is unreadable and passed over* says

#### Scenario: A host with no container engine

- **WHEN** no container engine's socket exists on the host
- **THEN** the start goes on

#### Scenario: An environment file the check cannot name is not checked

- **WHEN** `igor serve` starts with `IGOR_ENV_FILES` unset
- **THEN** the check reports the environment files as not checked

#### Scenario: A path hidden from the worker is not missing

- **WHEN** the unit's `ProtectProc=invisible` hides `/proc/<igor pid>/environ` from the worker user
- **THEN** the check finds that the path exists, and that the worker user cannot read it

### Requirement: The isolation check proves what the worker user cannot read

The isolation check SHALL prove that the worker user cannot read the Igor's environment, the App's
key, the key that #171's `seatKey` names, an environment file listed in `IGOR_ENV_FILES`, or a
*canary*, a file the check makes that only the service user can read. It SHALL prove that the worker
user cannot enter the Igor's home, its state directory, the lore checkout or a worktree of it.

#### Scenario: The worker user can read a credential file

- **WHEN** the worker user can read the App's key file, the file `seatKey` names or an environment
  file `IGOR_ENV_FILES` names
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user can read the Igor's environment or the canary

- **WHEN** the worker user can read `/proc/<igor pid>/environ` or the canary
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user can enter a directory of the Igor's

- **WHEN** the worker user can enter the Igor's home, its state directory, the lore checkout or a
  worktree of it
- **THEN** the Igor refuses to start, naming that directory

### Requirement: The isolation check proves what the worker user cannot write

The isolation check SHALL prove that the worker user cannot write anything in the Igor's
installation or `skills_dir`, or the template that #174 fills a worker's `HOME` from. It SHALL prove the same of each `node`, `claude`, `git`
and `gh` the Igor runs, as itself or as the worker user, and of the directory it finds each in.

#### Scenario: The worker user can write something the Igor runs

- **WHEN** the worker user can write a file deep in the Igor's installation, a script in
  `skills_dir`, or the directory the Igor finds `git` in
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user can write the home template

- **WHEN** the worker user can write the home template
- **THEN** the Igor refuses to start, naming that path

### Requirement: The isolation check proves root and cloud metadata are out of reach

The isolation check SHALL prove that the worker user is in none of the groups `docker`, `lxd`,
`incus` and `disk`, may run nothing through `sudo`, and can write no container engine's socket. It
SHALL prove that the worker user gets no HTTP response from a *metadata address*, `169.254.169.254`,
`fd00:ec2::254`, `fd20:ce::254` or `100.100.100.200`, directly or through the proxy the worker is
given.

#### Scenario: The worker user can reach the cloud metadata endpoint

- **WHEN** the worker user gets an HTTP response from port 80 of a metadata address, directly or
  through the proxy
- **THEN** the Igor refuses to start, naming the address and, for a proxy, the variable that holds
  its URL, never the URL

#### Scenario: A host with no metadata endpoint passes

- **WHEN** no metadata address gives an HTTP response within 2 seconds
- **THEN** that check passes

#### Scenario: The worker user has a way to root

- **WHEN** the worker user's groups include `docker`, `lxd`, `incus` or `disk`, `sudo -n -l` lists a
  command for it, or it can write the socket of Docker, Podman or containerd
- **THEN** the Igor refuses to start, naming the group, the sudo right or the socket

### Requirement: The isolation check proves nothing can start outside the unit

The isolation check SHALL prove that the worker user can schedule no `cron` or `at` job. On a host
that systemd runs, it SHALL also prove that the worker user's *user manager*, the unit
`user@<uid>.service`, is masked and not running. Either one would run a worker's programs outside
the Igor's unit, where the unit's own network block on metadata addresses does not apply.

#### Scenario: The worker user can schedule a job

- **WHEN** `crontab` or `at` is installed and accepts a job from the worker user
- **THEN** the Igor refuses to start, naming the command
- **AND** the job the check scheduled is removed

#### Scenario: The worker user can start a user manager

- **WHEN** `user@<uid>.service` of the worker user is not masked, or is running
- **THEN** the Igor refuses to start, naming that unit

#### Scenario: A host without systemd has no user manager

- **WHEN** systemd does not run the host, as in the container image
- **THEN** the part about the user manager passes

### Requirement: The isolation check proves the host can run a separate worker

The isolation check SHALL prove that the host runs Linux, that the worker user exists and is neither
root nor the service user, that the Igor can start its own program as the worker user without a
password, and that the worker user can run `claude`, `git` and `node`. It SHALL empty the worker
user's home as each run will, and prove that nothing is left there.

#### Scenario: The worker user is missing or not separate

- **WHEN** `igor-worker-<role>` is no user on the host, or has the user id of root or of the service
  user
- **THEN** the Igor refuses to start, naming the user

#### Scenario: sudo asks for a password

- **WHEN** the Igor cannot start a process as the worker user without a password
- **THEN** the Igor refuses to start, naming the sudoers file to install

#### Scenario: The worker user cannot run a program it needs

- **WHEN** the worker user cannot execute the `claude`, `git` or `node` the Igor resolves
- **THEN** the Igor refuses to start, naming that path

#### Scenario: The worker user's home cannot be emptied

- **WHEN** the worker user's home holds a directory of root's with a file in it
- **THEN** the Igor refuses to start, naming that directory

#### Scenario: serve on macOS

- **WHEN** `igor serve` starts on macOS
- **THEN** it refuses to start, saying `serve` needs Linux

### Requirement: The isolation check proves Igor's program cannot be traced

The isolation check SHALL prove that, while Igor's program runs as the worker user, no other process
of that user can trace it. A process that a worker left could otherwise take over Igor's program
when that program is about to kill it.

#### Scenario: A host that lets one user's processes trace each other

- **WHEN** `igor serve` starts on a Debian host where `kernel.yama.ptrace_scope` is 0
- **THEN** the Igor refuses to start, naming the setting and the value it needs

#### Scenario: A kernel without the setting

- **WHEN** the kernel has no `kernel.yama.ptrace_scope`, and nothing else keeps a process of the
  worker user from tracing Igor's program
- **THEN** the Igor refuses to start, saying that this kernel lacks the setting

#### Scenario: Igor's container image passes on any kernel

- **WHEN** the container image runs Igor's program from a copy of `node` that the worker user can
  run but not read, on a kernel without the setting
- **THEN** the kernel refuses the trace, and this part of the isolation check passes

### Requirement: A seat key path a lore pull brings is probed before it is read

Under `igor serve`, where a lore pull (#208) changes the path the Igor reads `seatKey` from, the
Igor SHALL probe the new path as the isolation check probes the key's path before reading it. Where
the probe fails, the Igor SHALL keep the key it holds, read nothing from the new path, and log
the failure, naming the path.

#### Scenario: A seat key the worker can read is not loaded

- **WHEN** a lore commit points `seatKey` at a file the worker user can read, or at a path where
  no file exists
- **THEN** the Igor reads nothing from that path, keeps the key it holds, and logs the path

#### Scenario: A seat key path that passes the probe is loaded

- **WHEN** a lore commit points `seatKey` at an existing file only the service user can read
- **THEN** the Igor reads the key from it

### Requirement: A prompt reaches claude on stdin, never in its arguments

Every `claude -p` the Igor starts SHALL take its prompt on stdin, and a system prompt or text
appended to one from a file, through `--system-prompt-file` or `--append-system-prompt-file`. Only
the user that runs `claude` SHALL be able to read that file, and the Igor SHALL remove it once the
last call that uses it has exited. No process's arguments SHALL hold any of this text.

#### Scenario: The worker's prompt is not on its command line

- **WHEN** the Igor starts a worker
- **THEN** the item's prompt reaches `claude` on stdin
- **AND** neither it nor the system prompt is in any process's arguments

#### Scenario: Every other call takes its prompt on stdin

- **WHEN** the Igor starts a triage call, a later model step, #143's seat probe or #174's startup
  skills check
- **THEN** its prompt reaches `claude` on stdin, and no argument holds it

#### Scenario: Another role's worker cannot read a system prompt

- **WHEN** role `docs`'s worker reads the system prompt file of a call for role `dev`
- **THEN** the read is refused

#### Scenario: The system prompt file is gone after the call

- **WHEN** a `claude -p` the Igor started exits, and no call resumes its session
- **THEN** the file its system prompt was read from no longer exists

### Requirement: serve always has a worker user, and run never does

`igor serve` SHALL have no option to run its worker as the service user. `igor run`, for
development, SHALL always run the worker as the person's own user, without `sudo`, and say so when
it starts, naming what the worker can then use: the Igor's credentials and whatever that person can.

#### Scenario: serve has no same-user flag

- **WHEN** `igor serve --same-user` is run
- **THEN** it refuses the flag as unknown, and starts nothing

#### Scenario: run on a development machine

- **WHEN** `igor run` starts
- **THEN** its first line says workers run as the person's own user, can read the Igor's credentials,
  and can use whatever that user can

#### Scenario: run ignores a worker user on the host

- **WHEN** `igor run` starts on a host where a user named `igor-worker-<role>` exists
- **THEN** it still runs the worker as the person's own user, and prints the same notice

### Requirement: A worker gets a secret only through the Igor, which registers it

Under `igor serve`, no secret SHALL reach a worker or a later model step except those that *The
worker is given an explicit environment holding no credential but its seat's* allows. Nothing in the
lore, an item or a worker's output SHALL add another. #217's *Each listed secret is registered
before text can hold it* says how the redactor learns each one.

#### Scenario: An item cannot route a secret

- **WHEN** an item's text, a lore entry, or a file a worker leaves, asks for a variable of the Igor's environment
- **THEN** no worker or model step gets that variable

#### Scenario: No agent socket reaches the worker

- **WHEN** the Igor's own environment holds `SSH_AUTH_SOCK` or `GPG_AGENT_INFO`
- **THEN** no worker or model step has either in its environment

### Requirement: A secret too short to redact is never handed over

Under `igor serve` and `igor run`, a seat's token shorter than 8 characters SHALL fail the run,
naming the token's source, because #217 cannot redact a secret that short.

#### Scenario: A short seat token is not handed over

- **WHEN** the chosen seat's token is shorter than 8 characters
- **THEN** no worker is started, and the run fails naming the seat's token source

### Requirement: A proxy password too short to redact refuses the start

Under `igor serve` and `igor run`, a password of 1 to 7 characters, after percent-decoding, in the
proxy URL of `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` or `https_proxy` SHALL refuse the start with
status 78, naming the variable and never the password or the URL.

#### Scenario: A short proxy password refuses the start

- **WHEN** `igor serve` or `igor run` starts with `HTTPS_PROXY` set to
  `http://alice:pw12@proxy.internal:3128`
- **THEN** it exits with status 78, naming `HTTPS_PROXY` and neither `pw12` nor the URL

#### Scenario: A proxy URL with no password does not refuse the start

- **WHEN** `igor serve` starts with `HTTPS_PROXY` set to `http://alice@proxy.internal:3128`, or to
  `http://alice:@proxy.internal:3128`
- **THEN** it starts

## MODIFIED Requirements

### Requirement: The worker is given an explicit environment holding no credential but its seat's

Execution SHALL build the worker's environment, never inherit the Igor's, from only the search path,
a home directory, the host's network settings and the token of the seat the work is charged to. That
token, and a user name and password in a proxy URL among those settings, SHALL be the only
credentials in it. Where the seat's token source yields no token, execution SHALL fail, naming the
source, and spawn no worker.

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

### Requirement: A kill reaches the worker's whole process tree

Execution SHALL run the worker in its own process group. Under `igor run` a kill SHALL end that
group, and a command in a session of its own may outlive it. Under `igor serve` a kill SHALL end
every process the worker user owns, because `claude` starts each command in a session of its own. A
kill that finds no process left SHALL NOT make cleanup fail.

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

Where the process ends at once on a request to terminate, execution SHALL kill every worker it
spawned, as *A kill reaches the worker's whole process tree* says. Where the process winds down
gracefully instead, the worker in hand SHALL be left to finish, and one still running when the
process exits SHALL be killed the same way.

#### Scenario: An interrupted process takes the worker with it

- **WHEN** a process with no graceful shutdown is sent SIGINT or SIGTERM while a worker runs
- **THEN** the worker and every process the kill reaches are killed before the process exits

#### Scenario: Winding down leaves the item in hand running

- **WHEN** a process that winds down gracefully is signalled while a worker runs
- **THEN** the worker keeps running, and the item is completed or handed off as it would be

#### Scenario: No worker outlives the process

- **WHEN** the process exits with a worker still running
- **THEN** that worker and every process the kill reaches are killed
