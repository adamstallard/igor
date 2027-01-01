Task numbers that other open changes cite (0.1, 1.10, 5.9, 7.1 and 8.3) stay as they are, so numbers skip.

## 0. Before building

- [ ] 0.1 Start only once the code of #137 (`carry-what-a-tree-holds`), #143
      (`read-seat-windows-from-the-stream`), #171 (`seat-files`) and #217 (`redact-state-branch`) has
      merged. This change moves #137's reading of the tree to the worker's side, calls #217's
      registration, and relies on #171 naming each seat's only token source: on `main` a lore commit
      could name the App's key as a seat's token. Where any is missing, stop and ask the repository's owner. #171's tasks 8.4
      and 8.4a are built with this change. 8.3 waits for #192. A scenario about code of an open change
      that has not merged, such as #153's signing scripts, goes in
      `openspec/spec-trace-baseline.txt`, and the change that brings the code takes it out.
- [ ] 0.2 These open changes cite this one or must fit it. For each that has not merged, check that an
      issue asks whoever builds the second of the two to do what is listed here, and file one where none
      does:
      - #82: the unit's restart lines, which keep a start that exits 78 from being retried.
      - #143: `StateDirectoryMode=0700` from the start, since no worker passes through that directory.
      - #150: its rules for paths beneath a link and for hard links, which this change publishes, and
        its mentions of *Every file read from the worker is a regular file with one link* and of the
        worker's index copy.
      - #153: its model steps start through 1.1, its signing scripts read only the Igor's own
        repository (2.4), and a file with several hard links no longer stops a run.
      - #171: its environment requirement names no `GIT_INDEX_FILE`.
      - #174: the isolation check covers `skills_dir` and the home template (5.1); its reset of the worker's
        home runs on the worker's side, after the kill; each start removes `~/.gitconfig`; and a
        refused kill is *A refused sudo fails the run*.
      - #208: it brings its own token helper and its own rules for git calls in the lore checkout.
      - #216: its socket needs a directory that both users can enter, outside the worker's home.
      - #242: one worker user per worker slot, in place of one per role. #242 puts the Igor in each
        slot user's group to reach its tree, which the Igor no longer does. Its task
        6.12 lists requirements of this change to copy, and that list has to be made again from this
        change's specs.

## 1. Starting a process as the worker user

- [ ] 1.1 Build `asWorker(request)`, the one way the Igor starts a process as the worker user. It runs
      `sudo -n -u igor-worker-<role> -- <node> <Igor's worker-side program>` with an environment
      holding only `PATH`, and writes one line of JSON to its stdin: the environment, the directory and
      either a command or one of 2.1's operations. What follows the line is the command's stdin. The
      program first prints a line naming its user. For a command it reads the header one byte at a
      time, so the rest stays for the command, sets umask `077`, and replaces itself through
      `process.execve`. A missing first line fails the run, and is a failed spawn only at the
      run's first start. An operation is done only when `sudo` exits 0, which means the program did. Tests, with an injected runner: no seat
      token, proxy password or prompt in `sudo`'s arguments or environment; the first line is not in
      the stream the caller parses; no first line fails the run, and exit 1 after it does not; an
      operation that prints everything and is then killed fails the run.
- [ ] 1.2 Under `serve`, `claudeWorker` and every later model step start through 1.1, with the
      environment `workerEnv` builds and `HOME` replaced by the worker user's own. `<role>` is the
      argument `serve` was given. Under `run`, the spawn stays as it is.
- [ ] 1.3 Every `claude -p` takes its prompt on stdin and its system prompt from
      `--system-prompt-file`: `claudeWorker`, `runClaude` in `src/triage.ts`, #143's seat probe and
      #174's startup check. On the worker's side, the file sits beside the tree. For a process of the
      service user it sits in a `0700` directory the Igor makes.
- [ ] 1.4 Register a forwarded proxy URL's user info and the seat's token before the spawn, through
      #217's functions. Fail a run whose seat token is under 8 characters. In `serve` and `run`, refuse
      a start on a proxy password of 1 to 7 characters, with (may be reworded, but never holds the
      password or the URL):

      ```text
      <variable> holds a proxy URL whose password is shorter than 8 characters. Igor cannot redact a secret that short, so it will not hand it to a worker. Use a password of at least 8 characters, or a proxy that authenticates by network address.
      ```

- [ ] 1.10 Remove the live `/usage` read: `readUsage`, `runUsage`, `hasSubscription` and `parseUsage`
      in `src/budget.ts`, their tests, and the paths of `chooseSeat`, `budgetGate` and `renderBudget`
      that take a live reading. Remove also the check in #143's probe selection (its task 6.1) that
      skips a seat naming no token, since #171's code refuses such a seat. Test that no `claude -p`
      runs `/usage`.

## 2. The tree on the worker's side

- [ ] 2.1 Build a `TreeProvider` for `serve` whose tree lives in the worker user's home, under
      `~/trees/<run>/` (mode `0700`), as `tree`, `outbox` and the system prompt file. Its operations run
      in 1.1's program, on #137's code, unchanged where it can be: provision, `beforeWorker`,
      `changes`, `merge`, read the declaration, release and sweep. Git there
      runs in #137's own git directory, with `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`.
      `run` keeps #137's provider.
- [ ] 2.2 Provision and merge: the Igor clones and fetches with its token into a bare repository in a
      `0700` directory of its own, and pipes `git pack-objects` into `git index-pack` on the worker's
      side, with the clone's `shallow` file where it has one. `git bundle` cannot carry a shallow
      clone. A merge gets its committer identity from `-c user.name=… -c user.email=…`.
- [ ] 2.3 `beforeWorker` returns its record to the Igor, which passes it back to each later `changes`.
      `changes` returns #137's list of changed paths, with the tree it staged as a pack. The Igor
      stores the pack through `git index-pack --strict`, and reads each path's content from its own
      repository.
- [ ] 2.4 Each time #153 needs the change staged, the Igor takes the changes as 2.3 says and sets its
      own index to the tree it got. The signing scripts run there with `GIT_DIR`, `GIT_INDEX_FILE`, and
      `GIT_WORK_TREE` naming a checkout of that tree in the same `0700` directory. The checkout and the
      scripts run with `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`, so no filter that the
      worker's `.gitattributes` names is defined. Test with `filter.lfs` in the global configuration.
- [ ] 2.5 Before each `changes`, each release and each reset of the worker's home, run the kill (4.1).
- [ ] 2.6 The declaration is opened with `O_NOFOLLOW | O_NONBLOCK` and read only where `fstat` shows a
      regular file. Otherwise the run stops with (may be reworded):

      ```text
      the worker's declaration file is not a regular file, so it was not read and nothing was published
      ```

- [ ] 2.7 Tests on real repositories, run as one user, with an injected runner in place of
      `sudo`: #137's tests of
      `changes` pass through the new provider; the worker's clone has no remote that holds a token; a
      pack with an entry `..` or a missing object fails the run; a pack cut short fails the run.

## 4. Kill, release, sweep

- [ ] 4.1 The kill under `serve` is `kill(-1, SIGKILL)` from 1.1's program, which ends every process of
      the worker user but the caller, and succeeds where none is left. The `exit` handler runs it
      synchronously.
- [ ] 4.2 Release and the startup sweep remove `~/trees/<run>` on the worker's side, with #120's
      `removeTree`, and the Igor's own repository for the run on its side. Each is tried even where the
      other fails.

## 5. The isolation check

- [ ] 5.1 A new module runs the isolation check before `wire` in `serve`. It tests each path's existence as
      the service user, and everything else through 1.1. To find a writable path in the installation
      and `skills_dir`, it searches the whole directory. The metadata request is `GET /` from `node`,
      with a 2-second limit for each address, directly and through the proxy. The job check installs and removes a `crontab`
      entry, and an `at` job, where each command exists. Each refusal has one of these forms, and
      exits 78 (may be reworded, but each names what failed and what to change, and none holds a
      proxy URL):

      ```text
      this Igor's worker user "<worker>" <is not a user on this host | is root | is the user this Igor runs as>. A worker must run as a separate unprivileged user: docs/deployment.md, "A separate user for the worker".
      igor serve needs Linux. On a Mac, run it in the container image: docs/deployment.md, "macOS".
      this Igor cannot start a process as "<worker>" without a password (sudo said: <first line of its stderr>). Install deploy/sudoers.example as /etc/sudoers.d/igor.
      the worker user "<worker>" cannot run <path>, the <claude | git | node> this Igor uses. Install it where both users can run it: docs/deployment.md, "A separate user for the worker".
      the worker user "<worker>" can <read | enter> <path>, which is <this Igor's process environment | this Igor's GitHub App key | the key that decrypts seat files | an environment file this Igor's unit loads | a file only <igor-user> should be able to read | this Igor's home | this Igor's state directory | the lore checkout | a lore worktree>. Make it accessible only to <igor-user>.
      the worker user "<worker>" can write <path>, which is <the lore checkout | the lore worktree this Igor reads its configuration from | part of this Igor's installation | the node, claude, git or gh this Igor runs, or its directory | part of skills_dir | part of the worker home template>. Make it writable only by <igor-user>.
      this Igor was told to check <path>, which is <what>, but it does not exist. Fix the path in <the variable, seat file or key that names it>, or create the file.
      the worker user "<worker>" can reach <address>, the cloud metadata endpoint<, through the proxy in <variable>>, which hands any caller this host's cloud credentials. Block it: the unit's IPAddressDeny= line does on a host; for a container, block it on the host; a proxy must refuse it.
      the worker user "<worker>" <is in the <group> group | can write <path>, a container engine's socket | may run commands through sudo>, so it can act as root. Take that away, then restart.
      the worker user "<worker>" can schedule jobs with <crontab | at>, and a job outlives the run that made it. Add the user to <path of the deny file>, then restart.
      the worker user "<worker>" has <path> in its home, and this Igor could not remove it. Remove it: a worker gets a credential only from this Igor.
      ```

      A file the check has no path for gets this line, and never a pass:

      ```text
      not checked: <what>, because <reason>
      ```

- [ ] 5.2 Before the check, remove the seven home files on the worker's side. Walk each path from the
      home down, giving each directory `u+rwx`, and remove a link on the way without following it. Log
      for each (may be reworded, but never holds the file's content):

      ```text
      removed <path> from the home of the worker user "<worker>": a worker gets a credential only from this Igor
      ```

- [ ] 5.3 `run` prints this first, before discovery (may be reworded):

      ```text
      ! workers run as <igor-user>, the same user as this Igor, so a worker can read every credential this Igor holds, and use whatever <igor-user> can: an SSH agent, Docker, a cloud's metadata endpoint, credentials in its home. igor serve runs them as a separate worker user: docs/deployment.md, "A separate user for the worker".
      ```

- [ ] 5.4 Under the cure key `instance:<role>@<host>:sudoers`, record a failed spawn when a run's
      first start through 1.1 gives no first line. A later start is never one. Add the instance scope to `scopeOf` in `src/conditions.ts`
      and the instance's name to each run row in `src/budget.ts`. The check at a cycle's start is 1.1
      with an operation that only reports. The row it appends is a `check` row with `met: false`.
- [ ] 5.9 Under `serve`, where a lore pull (#208) changes the path of `seatKey`, run 5.1's probe of the
      key on the new path before reading it. Where it fails, log (may be reworded):

      ```text
      seatKey now names <path>, which <the worker user "<worker>" can read | does not exist>, so this Igor keeps the key it loaded at <time> and reads nothing from <path>.
      ```

## 6. Measurements

- [ ] 6.1 Before 8.2 ships, on a server distribution `docs/deployment.md` targets, with the shipped
      unit: a worker user listing `/proc` sees no other user's process, and a process started through
      `sudo` stays in the unit's control group.
- [ ] 6.2 Before 8.2 ships, on a cloud virtual machine whose metadata endpoint answers: the worker
      cannot connect to either address with the unit's `IPAddressDeny=` line, and the start is refused
      without it. Record whether a reply came, never the reply. On Google Compute Engine, record
      whether DNS still works, since the same address is its resolver.
- [ ] 6.3 Once section 2 is built, repeat #163's attack through Igor's own code, with Claude Code: a
      test run by `npm test` reads each credential path, and no canary string is in the published
      artifact, the transcript or the journal. In the same run, record on the current Claude Code
      release whether the prompt arrives on stdin and the system prompt from its file, whether a
      command gets a session of its own, and whether a test can read `/proc/$CLAUDE_PID/environ`.
      Update the entries of `openspec/specs/task-execution/decisions.md` that rest on
      Claude Code 2.1.292 or 2.1.303.

## 7. An automated end-to-end test

- [ ] 7.1 `test/worker-user.test.ts`, skipped with a stated reason unless `IGOR_TEST_WORKER_USER`
      names a user the runner can `sudo -n` to, and run in CI on Linux with such a user. A fake
      `claude` tries to read a canary only the runner can read, the runner's `/proc/<pid>/environ` and
      the Igor's repository, links to the canary from the tree and the outbox, and starts a child with
      `setsid`. The test asserts that every read was refused, that the links were published as links,
      that the canary is in no output, that the child is dead before the changes are taken, and that
      release leaves nothing behind.

## 8. Deployment

- [ ] 8.1 New `deploy/sudoers.example` (the comment may be reworded):

      ```
      # /etc/sudoers.d/igor, written by the commands in docs/deployment.md,
      # "A separate user for the worker".
      #
      # The Igor's service user may run commands as each role's worker user and as nobody else.
      # It grants nothing toward root. One line per role this host serves:
      igor ALL=(igor-worker-maintenance) NOPASSWD: ALL
      ```

- [ ] 8.2 `deploy/igor.service`: change #143's `StateDirectoryMode=0711` to `0700`, and add
      `/var/lib/igor-worker-%i` to `ReadWritePaths=`, leaving `/srv/igor` there for #208. Put
      `/usr/local/bin` first on `PATH`, and say in its comment that `claude` must live where the worker user can run it. Replace `NoNewPrivileges=true`
      with the lines below (comments may be reworded).

      ```
      # The files systemd loads this unit's environment from. The isolation check proves the worker
      # user cannot read them. List here every file an EnvironmentFile= line names.
      Environment=IGOR_ENV_FILES=/etc/igor/env:/etc/igor/%i.env
      # No NoNewPrivileges=: it stops sudo from changing user, and sudo is how a worker runs as
      # this role's worker user. See docs/deployment.md, "A separate user for the worker".
      #
      # A process sees only its own user's processes.
      ProtectProc=invisible
      # No process in the unit, a worker's included, can reach the cloud metadata endpoint,
      # which hands any caller this host's cloud credentials.
      IPAddressDeny=169.254.169.254 fd00:ec2::254
      # A crash does not write the Igor's memory, seat tokens included, to disk.
      LimitCORE=0
      ```

- [ ] 8.3 #192's container image and compose file, which is how a Mac runs `serve`:
      - `Dockerfile`, `runtime` stage: install `sudo` at a pinned version. For each role the compose
        file runs, create `igor-worker-<role>` with a `0700` home at `/var/lib/igor-worker-<role>`, and
        its sudoers line, naming `node`, the user the image runs Igor as. Create `/var/lib/igor`, owned
        by `node`, mode `0700`.
      - `deploy/docker-compose.yml`: mount the trees volume at `/var/lib/igor-worker-<role>` in place of
        `/tmp`. Set `hostname:` to `${IGOR_HOST:?}-<role>`, with `IGOR_HOST` in `deploy/env.example`, so
        the sudoers condition's key survives a new container. `STATE_DIRECTORY` stays
        `/var/lib/igor`, as #143 sets it. Say in the header comment that on a cloud host, the host must
        block the metadata endpoint.
      - Run the isolation check in the container, on Linux and under Docker Desktop on macOS.
- [ ] 8.4 `docs/deployment.md`: add this section after *Before it can run*, and point to it from that
      list. The words may change. The commands may not, without running them again on Debian.

      ````markdown
      ## A separate user for the worker

      A worker runs the commands its role allows, such as `npm test`, and those run code the worker
      wrote. Claude Code's permission checks don't reach that code, so it can read whatever its Unix
      user can. So each role's worker runs as a user of its own, `igor-worker-<role>`, which can read
      none of the Igor's credentials. `igor serve` checks this at each start and refuses to start
      where it does not hold.

      List the roles this host serves, and create each one's user and sudoers line. Run it again,
      listing every role, whenever you add one. A role's name can hold at most 20 characters, because
      a user name can hold at most 32.

      ```bash
      roles="maintenance generalist"
      { grep '^#' deploy/sudoers.example
      for i in $roles; do
        u="igor-worker-$i"
        id "$u" >/dev/null 2>&1 || sudo useradd --system --create-home \
          --home-dir "/var/lib/$u" --shell /usr/sbin/nologin "$u"
        sudo chmod 700 "/var/lib/$u"
        # No cron.deny lets every user schedule jobs on Debian. No at.deny already lets none.
        for deny in /etc/cron.deny /etc/at.deny; do
          [ "$deny" = /etc/cron.deny ] || [ -e "$deny" ] || continue
          sudo grep -qxF "$u" "$deny" 2>/dev/null || echo "$u" | sudo tee -a "$deny" >/dev/null
        done
        echo "igor ALL=($u) NOPASSWD: ALL"
      done; } > igor.sudoers
      sudo visudo -cf igor.sudoers && sudo install -m 440 igor.sudoers /etc/sudoers.d/igor
      sudo chown -R igor:igor /etc/igor
      # /srv/igor/lore is the lore repository's checkout, as igor.service names it.
      sudo chmod 700 /etc/igor /home/igor /srv/igor/lore
      ```

      **`claude` has to be where both users can run it.** Copy it out of the service user's home, and
      do it again after every `claude update`:

      ```bash
      sudo install -m 755 "$(sudo readlink -f /home/igor/.local/bin/claude)" /usr/local/bin/claude
      ```

      Then restart the Igors. Run one `igor serve` of a role on a host: two would share a worker user,
      and each would end the other's workers.

      **Put no credential in a worker user's home, and add it to no `docker` group.** Whatever the
      worker runs can use a key it finds there, and Igor cannot redact what it never learns of. At each
      start Igor deletes `~/.npmrc`, `~/.netrc`, `~/.git-credentials`, `~/.gitconfig`,
      `~/.docker/config.json`, `~/.aws/credentials` and `~/.config/gh/hosts.yml` from that home, and
      logs each. It does not look for others.

      **A worker can use its seat's token and, if the host's proxy URL holds a password, that
      password.** Both are in its environment. Igor redacts them in what it stores and posts. To keep
      a proxy password from the worker, use a proxy that authenticates by network address.

      **On your own machine**, `igor run` runs the worker as you, and says so when it starts.
      ````

- [ ] 8.5 `docs/deployment.md`, elsewhere: *What the machine needs* says `claude` goes in
      `/usr/local/bin`. *When something is wrong* gains a row per refusal in 5.1, and one for a unit
      systemd cannot start because the worker user's home is missing. *macOS* says that `serve` runs in
      the container image, and `run` on the host. The paragraph on
      `EnvironmentFile=`, which says the service user running nothing else stands in for isolation, says
      instead that the worker has a user of its own.

## 9. Architecture

- [ ] 9.1 `docs/architecture.md` §6.3.2 gains this paragraph (may be reworded):

      ```markdown
      The environment is not all that keeps the Igor's secrets from a worker, since an allowed
      `npm test` runs whatever the worker wrote. Under `igor serve` the worker runs as a Unix user of
      its own, `igor-worker-<role>`, and shares no directory with the Igor. Igor's own program, running
      as that user, makes the clone from commits the Igor pipes to it, and pipes the changes back as
      git objects. So the Igor opens no file a worker can write.
      ```

- [ ] 9.2 `docs/architecture.md` §6.7.2 and §6.7.2b: under `igor serve`, trees and outboxes are in the
      worker user's home, and the startup sweep runs there as that user. There each tree is a clone of its
      own, since the worker may share no object store with the Igor, so the shared bare clone with
      `git worktree add` is for `igor run` only.

## 10. Closing

- [ ] 10.1 After `openspec archive`, edit the Purpose of `openspec/specs/stuck-conditions/spec.md` so
      its list of the scopes a key names includes an instance, a role's `igor serve` processes on one
      host, since a delta cannot change a Purpose.
