# task-execution: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: keeping the seat token out of reach of what the worker runs.**
  Facing: a worker, or a test it writes, reading its own seat's token and spending or leaking that seat.
  Lost because: the token has to be in `claude`'s environment, and a test the worker ran on 2026-10-18 read it from `/proc/$CLAUDE_PID/environ`, since `claude` runs as the same user, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L888-L914
  Instead: a worker can spend or leak the seat its run is charged to.
  Paths: src/execute.ts, templates/org.yaml

## Rationale
- **Rationale: The worker runs as a separate, unprivileged user.**
  Claude Code's permission checks cover its own tools and the commands it recognises, not the code an allowed command runs. File permissions hold whatever the worker runs.
  One worker user shared by several roles was turned down, because processes of one user can read each other's environment and trees.
  The user's name comes from the role and never from `igor.config.yaml`, because one lore pull request naming the service user would end the isolation of every Igor that reads it.
  Evidence: a test run by an allowed `npm test` printed a canary file outside the tree on 2026-10-07, https://github.com/adamstallard/igor/issues/163
  Evidence: with the worker as a second user, the same attack read none of five canary files on 2026-10-18, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L888-L894
  Evidence: ptrace(2), *Ptrace access mode checking*, which lets a process read `/proc/<pid>/environ` of another with the same user, https://man7.org/linux/man-pages/man2/ptrace.2.html
- **Rationale: Nothing secret is passed through sudo.**
  Passing the environment with `sudo --preserve-env` was turned down, because `sudo` writes each variable it passes, with its value, to the journal. A setting turns that off for a command it allows, but not for one it refuses.
  Starting the worker with `systemd-run --uid=` was turned down, because any local user can read a unit's environment, which would hold the seat token.
  Evidence: one journal line for each worker start held the seat token in full on 2026-10-18, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L915-L923
  Evidence: a refused command put a dummy variable's value in the journal and in a mail to root on 2026-12-24, with `sudo` set not to log the variables of a command it allows, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L948-L954
  Evidence: systemd.exec(5), *Environment=*: "Environment variables set for a unit are exposed to unprivileged clients via D-Bus IPC", https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#Environment=
  Evidence: with the environment on stdin, `sudo`'s log did not hold a dummy token on 2027-01-01, whether the command was allowed or refused, https://github.com/adamstallard/igor/pull/175#issuecomment-8277799416
- **Rationale: The worker and the Igor share no directory.**
  Sharing the tree through the worker's group was turned down. The worker then needs a git directory it cannot write and its own copy of the index to write, and the Igor has to check every file it opens in the tree.
  Evidence: on 2026-10-18 a shared tree worked with a git directory the worker could read and not write, and a copy of the index for it to write, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L904-L908
  Evidence: on 2027-01-01 the worker user ran git in a clone piped to it with no directory shared, and its files and links came back through a pipe (the run did not cover deletions), https://github.com/adamstallard/igor/pull/175#issuecomment-8277799416
- **Rationale: A cycle takes no work while the worker user cannot be started.**
  Recording the failure as a condition, which `igor conditions` shows on every host, was turned down. Only a person on that host can fix its sudoers line, and recording it needed four requirements and a new kind of condition, one that stops a role on one host alone. The cost of not recording it is that only that host's journal shows the stop.
  Evidence: the four requirements, https://github.com/adamstallard/igor/blob/3a91f4cf/openspec/changes/worker-user/specs/stuck-conditions/spec.md
- **Rationale: Each run starts with nothing an earlier run left.**
  Keeping the home from run to run was turned down, though it would save downloading caches again, because a worker could leave settings or a program there for a later one. Removing only a list of named files at each start was turned down too, because it misses whatever the list does not name.
  The whole home goes, and not only the run's directory, because the tree is inside it, and Node and Claude Code also load files from the directories above a tree. Files in `/tmp` go too: a later worker's test that runs a script in a temporary directory would load modules from a `/tmp/node_modules` that an earlier worker left.
  Evidence: Claude Code 2.1.292 ran a worker's task with an empty `HOME` on 2026-10-07, https://github.com/adamstallard/igor/issues/163
  Evidence: Claude Code loaded skills from a directory above the working directory, with an empty `HOME`, https://github.com/adamstallard/igor/blob/5edf5272/openspec/changes/pinned-skills/design.md#L150-L154
  Evidence: Node.js, *Loading from node_modules folders*, which looks in every directory above the file that asks, https://nodejs.org/api/modules.html#loading-from-node_modules-folders
- **Rationale: The Igor reads no file on the worker's behalf through a link.**
  Checking each path for links before the Igor opens it was turned down, because a process the worker left can swap a file for a link between the check and the read. A reader that is the worker user can open nothing the worker could not.
  Evidence: a tree holding links to a key file and to its directory was read as the worker user on 2027-01-01, and the key's content did not reach the Igor's repository, https://github.com/adamstallard/igor/pull/175#issuecomment-8277799416
  Evidence: a check on a path can be out of date by the time the path is opened, CWE-367, https://cwe.mitre.org/data/definitions/367.html
- **Rationale: What the worker's side hands over is checked before use.**
  A process of the worker user could hand over objects of its own making, such as a tree with an entry `..` or `.git`. Refusing them as they arrive means that nothing that later reads the Igor's repository has to guard against them.
  Evidence: `git index-pack --strict` refused trees with an entry `..`, `.git` or `a/b`, and a tree naming a missing object, on 2027-01-01, https://github.com/adamstallard/igor/pull/175#issuecomment-8277799416
- **Rationale: A kill reaches the worker's whole process tree.**
  A kill of the process group is not enough under `igor serve`, because Claude Code starts each command in a session of its own.
  Evidence: a kill of the group left `npm test` running and holding the tree on 2026-10-18, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L895-L903
- **Rationale: One igor serve of a role runs on a host.**
  The lock's path is fixed. A process started by hand does not have the unit's environment, so it looks for its state directory elsewhere. With the lock under `$STATE_DIRECTORY`, it would lock another file and start.
  The lock is one the kernel holds, and not a file whose presence means *taken*, because a killed Igor would leave such a file behind and block the next start.
  Evidence: #143's *The state directory is found from the environment*, https://github.com/adamstallard/igor/blob/bb31ceb6/openspec/changes/read-seat-windows-from-the-stream/specs/seat-budget/spec.md#L700-L717
  Evidence: flock(2), by which a lock belongs to the open file and goes when its last descriptor is closed, https://man7.org/linux/man-pages/man2/flock.2.html
- **Rationale: The isolation check proves root and cloud metadata are out of reach.**
  Each address checked is one where a cloud hands credentials to any program on the machine.
  Evidence: Google's page on VM metadata, which gives `fd20:ce::254` for a machine with IPv6 alone, https://docs.cloud.google.com/compute/docs/metadata/querying-metadata
  Evidence: Alibaba Cloud's page on instance metadata, which gives a role's credentials at `100.100.100.200`, https://www.alibabacloud.com/help/en/ecs/user-guide/attach-an-instance-ram-role-to-an-ecs-instance
- **Rationale: The isolation check proves nothing can start outside the unit.**
  A job scheduled with `cron` runs outside the unit, so the unit's block on the metadata endpoint does not cover it, and it can start after the run that made it has ended.
  A user manager is the same kind of way out: where `polkit` is installed, any user can have systemd start one. The check only reads whether that unit is masked. That is enough, because systemd does not start a masked unit for anyone.
  Evidence: on Debian 12, Debian 13 and Ubuntu 24.04 with `polkit`, a program in the worker user's own user manager reached an address the unit blocks, on 2027-01-01, until root masked the manager, https://github.com/adamstallard/igor/pull/175#issuecomment-8289425883
  Evidence: systemd.resource-control(5), *IPAddressDeny=*, which covers the sockets of the unit's own processes, while the `cron` daemon runs the jobs, https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html
  Evidence: a user with no other rights could install a `crontab` on Debian 12 and 13 on 2027-01-01, until `/etc/cron.deny` named it, https://github.com/adamstallard/igor/pull/175#issuecomment-8277799416
- **Rationale: The isolation check proves Igor's program cannot be traced.**
  The check tries the trace, and does not only read `kernel.yama.ptrace_scope`, because Docker Desktop's kernel lacks that setting and can still be safe. There the container image runs Igor's program from a copy of `node` that the worker user can run but not read, which the kernel lets no other process of that user trace. Using such a copy on every host was turned down, because an operator would have to make it again after each update of `node`.
  Evidence: on 2027-01-01, a process of the same user took over a stand-in for Igor's program on Docker Desktop's kernel, and on Debian 12 and 13 with `ptrace_scope` at 0, which is their default. The kernel refused it with `ptrace_scope` at 1, and with the unreadable copy of `node`, https://github.com/adamstallard/igor/pull/175#issuecomment-8279140144
  Evidence: the kernel's documentation of `ptrace_scope`, https://docs.kernel.org/admin-guide/LSM/Yama.html
- **Rationale: A prompt reaches claude on stdin, never in its arguments.**
  Any local user can read any process's arguments, and a prompt holds the item's text and the lore its scope allows. `ProtectProc=invisible` alone is not enough, since it has no effect on a kernel that lacks it.
  Evidence: proc(5), *hidepid*, under whose default everybody may access every `/proc/<pid>` directory, https://man7.org/linux/man-pages/man5/proc.5.html
  Evidence: systemd.exec(5), *ProtectProc=*, https://man7.org/linux/man-pages/man5/systemd.exec.5.html
  Evidence: `claude -p` 2.1.303 read its prompt from stdin and its system prompt from a file on 2026-10-18, https://github.com/adamstallard/igor/blob/92c7bba3/openspec/changes/worker-user/design.md#L644-L665
- **Rationale: serve always has a worker user, and run never does.**
  `igor serve` works unattended on issues anyone can file. An option to run without a worker user would bring back the exposure the separate user ends.
  Evidence: what a worker running as the service user can read, https://github.com/adamstallard/igor/issues/163
