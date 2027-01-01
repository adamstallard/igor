Task numbers that other open changes cite (0.1, 1.10, 5.9, 7.1 and 8.3) stay as they are, so numbers skip.

## 0. Before building

- [ ] 0.1 Start only once the code of #137 (`carry-what-a-tree-holds`), #143
      (`read-seat-windows-from-the-stream`), #171 (`seat-files`) and #217 (`redact-state-branch`)
      has merged. Archive this change only once #120, #137, #143 and #217 are archived. #171
      archives after this change, because it modifies requirements of this one. This change moves
      #137's reading of the tree to the worker's side, calls #217's registration, and relies on #171
      naming each seat's only token source. Without #171, a lore commit could name the App's key as
      a seat's token, and a worker would be handed it. Where the code of any of the four has not
      merged, stop and ask the repository's owner. #171's tasks 8.4 and 8.4a are built with this
      change. A scenario about code of an open change that has not merged, such as #153's signing
      scripts, goes in `openspec/spec-trace-baseline.txt`, which lists the scenarios that may lack a
      test, and the change that brings the code takes it out.
- [ ] 0.2 Search every open change for `#175` and `worker-user`, and check each title and each mechanism
      it takes from this change against these specs. For each that no longer fits and has not merged,
      check that an issue asks whoever builds the later of the two changes to fix it, and file one where
      none does. Do that for each of these too, which are known not to fit:
      - #82: it writes the unit's restart lines, which keep a start that exits 78 from being retried. This
        change's unit (8.2) has to keep them.
      - #140 and #228: each mentions a condition, or its `check` rows, that this change no longer has.
      - #143: its task for the state directory gives mode `0711` so that worker users can pass
        through to their trees. No worker passes through it now, and 8.2 and 8.3 set `0700`. Six
        requirements of its `seat-budget` delta mention the live `/usage` read that 1.10 removes.
        This change modifies four: *A seat's fullness is read from the seat, not supplied by a
        person*, *The line is checked against the newest unreset reading, a refusal included*, *A
        seat passed over as unread gets no call but a read of it* and *A seat shut in both windows
        returns on the later of the two*. It removes two: *A seat whose credential yields no window
        is judged on its recorded observations* and *Limits Igor records but the loop does not
        enforce are still shown*. Before archiving, check that #143 has not changed the four since
        this change copied them, and that no other requirement of #143's mentions the read.
      - #150: its consistency read is a model step, so it runs as the worker user, which cannot
        enter a directory the service user keeps. The throwaway copy it reads has to be on the
        worker's side.
      - #153: its model steps start through 1.1, its signing scripts read only the Igor's own
        repository (2.4), and a file with several hard links no longer stops a run. It cites two
        requirements that are gone: *Every file read from the worker is a regular file with one
        link* and *The Igor stages only after its checks, and #153's trailers bind the last
        staging*. It also cites *An observation records how full a window was, and when it resets*,
        which is now *An observation records a window's fullness and its reset*.
      - #171: it removes *The worker is given an explicit environment holding no credential but its
        seat's*, which this change modifies, and adds it under another title. *A worker gets a
        secret only through the Igor, which registers it*, a requirement of this change that cites
        the old title, has to cite the new one. #171 also speaks of a `seatKey` file that Igor
        cannot read, and its words cover a file that does not exist. But `igor serve` now refuses to
        start without the file (5.10). So each of these places has to say that under `igor serve` it
        is about a file that exists: three requirements of its `seat-budget` delta, which are *A
        seat Igor cannot decrypt is unreadable and passed over*, *A decryption condition's report
        names the cure, not the lender* and *An unreadable key's report says to restart the Igor*;
        one scenario of each, in that order *A key file that cannot be read is unreadable, not
        substituted*, *An unreadable key's report names the key* and *An unreadable key file's
        report asks for a restart*; the passage of its `design.md` that starts *A token Igor cannot
        decrypt makes its seat ineligible*, with its bullet on an unreadable key file; and the
        symptom table of `docs/deployment.md`.
      - #173: a run that fails because an operation as the worker user failed has to count toward
        its three failed runs in a row, like any other. Nothing has to be built to leave it out. A
        break of the sudoers line adds one such run, since its cycle ends and later cycles take no
        item until the line is back.
      - #174: the isolation check covers `skills_dir` and the home template (5.1). Under `igor
        serve`, as under `igor run`, each run has a `HOME` of its own, so nothing in it lasts into a
        later run, and its requirement *A local worker's home is its worker user's, or its run's*
        and scenarios *A worker user's home is its own* and *The rest of the home persists* no
        longer hold between runs. The exceptions its `task-execution` delta makes for files a worker
        leaves apply no more either. Where it relies on this change for a `safe.directory` setting
        or a `.git` that the Igor owns, that has to go: the worker user owns its whole tree. #174's
        reset of the home runs on the worker's side, after the kill. A refused kill fails the run,
        as *A failed operation as the worker user fails the run* says.
      - #208: it brings its own token helper and its own rules for git calls in the lore checkout,
        where it cites a scenario of this change that is gone.
      - #216: its socket needs a directory that both users can enter, outside the worker user's home.
      - #242: one worker user per worker slot, in place of one per role. #242 puts the Igor in each
        slot user's group to reach its tree, which the Igor no longer does. Its task 6.12 lists
        requirements of this change to copy, and that list has to be made again from this change's
        specs. There is no sudoers condition to copy. Its role lock, in a directory of the lore
        checkout, does the same job on one host as this change's lock. Whoever builds the second
        keeps #242's, which covers more, if it also stops two processes that run from different lore
        checkouts of one host. Otherwise keep both. It also relies on this change to check that a
        role's name has at most 20 characters. This change has no such check, only a sentence in the
        docs.

## 1. Starting a process as the worker user

- [ ] 1.1 Build `asWorker(request)`, the one way the Igor starts a process as the worker user. It
      runs `sudo -n -u igor-worker-<role> -- <node> --disable-sigusr1 <Igor's worker-side program>`
      with an environment holding only `PATH`. Without `--disable-sigusr1`, a process the worker
      left could open `node`'s debugger with a signal and steer the program. `<node>` is the one
      `IGOR_WORKER_NODE` names, and otherwise the one the Igor runs on. The Igor writes one line of
      JSON to that program's stdin: the environment, the directory and either a command or one of
      2.1's operations. What follows the line is the command's stdin. The program first prints a
      line naming its user. For a command the program reads the line of JSON on its stdin one byte
      at a time, so that what follows stays for the command, sets umask `077`, and replaces itself
      through `process.execve`. Where the line naming its user does not come, or an operation fails,
      a run that has not published fails, and its cycle ends. After publishing, log the failure and
      go on. An operation is done only when `sudo` exits 0, which means the program did, within 30
      seconds for the kill and for that first line, and 10 minutes for any other. Past that limit
      the Igor closes the pipes and waits no longer, since it has no right to signal `sudo`, which
      runs as root. Tests, with an injected runner: no seat token, proxy password or prompt in
      `sudo`'s arguments or environment; the first line is not in the stream the caller parses; a
      missing first line fails the run; a first line, then a `claude` that exits 1, does not; an
      operation that prints everything and is then killed fails the run; a refused kill for a limit
      fails it though the worker's result came; and each such failure ends the cycle, with the other
      items reconsidered by a later one.
- [ ] 1.2 Under `serve`, `claudeWorker` and every later model step start through 1.1, with the
      environment `workerEnv` builds and `HOME` replaced by the run's own (2.1). `<role>` is the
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

- [ ] 1.10 Remove the live `/usage` read: `readUsage`, `runUsage`, `hasSubscription` and
      `parseUsage` in `src/budget.ts`, their tests, and the paths of `chooseSeat`, `budgetGate` and
      `renderBudget` that take a live reading. `runAuthStatus` and `SeatUnmeasurableError`, which
      only that read uses, go too. A seat whose token is available is then judged on its recorded
      observations. Leave #171's handling of every other seat as it is: one whose `token_env`
      variable is unset or empty is judged on its observations and chosen last, and any other is
      passed over. The `seat-budget` spec says so only once #171 archives, after this change. With
      the read goes every trace of a limit on one model: `perModel` and its lines in `igor budget`,
      `model` in `Observation`, the code that skips a row naming a model (only `/usage` rows name
      one, and #143's code skips them as rows of an unknown source), and the comments on them in
      `src/capacity.ts`, `src/budget.ts` and `src/execute.ts`. Delete the tests tagged with
      *Per-model limit surfaced*, *A limit under usageScopes is not shown*, *A per-model window is
      recorded as one*, *A seat that answers without a window is judged on its readings* and *A live
      read that fails keeps its seat out*, and any line for one of them in
      `openspec/spec-trace-baseline.txt`. Remove also the check in #143's probe selection (its task
      6.1) that skips a seat naming no token, since #171's code refuses such a seat. Test that no
      `claude -p` runs `/usage`.

## 2. The tree on the worker's side

- [ ] 2.1 Build a `TreeProvider` for `serve` whose trees live in the worker user's home,
      `/var/lib/igor-worker-<role>`. Each run has a directory `<run>/` there (mode `0700`), holding
      `home`, `tree`, `outbox` and the system prompt file. Provision first runs the kill (4.1) and
      empties the worker user's home. Its operations run in 1.1's program, on #137's code, unchanged
      where it can be: provision, `beforeWorker`, `changes`, `merge`, read the declaration and
      release. In them, git runs in #137's own git directory, with `GIT_CONFIG_GLOBAL=/dev/null` and
      `GIT_CONFIG_NOSYSTEM=1`. `run` keeps #137's provider.
- [ ] 2.2 Provision and merge: the Igor clones and fetches with its token into a bare repository in a
      `0700` directory of its own, and pipes `git pack-objects` into `git index-pack` on the worker's
      side, with the clone's `shallow` file where it has one. `git bundle` cannot carry a shallow
      clone. A merge gets its committer identity from `-c user.name=… -c user.email=…`.
- [ ] 2.3 `beforeWorker` returns its record to the Igor, which passes it back to each later `changes`.
      `changes` returns #137's list of changed paths, with the tree it staged as a pack. The Igor
      stores the pack through `git index-pack --strict`, and reads each path's content from its own
      repository.
- [ ] 2.4 Each time #153 needs the change staged, the Igor takes the changes as 2.3 says and sets
      its own index to the tree it got. The signing scripts run with `GIT_DIR` and `GIT_INDEX_FILE`
      naming the Igor's repository for the run and its index, and `GIT_WORK_TREE` naming a checkout
      of that tree in the same `0700` directory. Set `core.symlinks=false` in the Igor's repository
      before the checkout, so that a link the worker left becomes a plain file holding its target.
      Otherwise a script that opens the path could read the App's key. The checkout and the scripts
      run with `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`, so no filter that the
      worker's `.gitattributes` names is defined. Test with `filter.lfs` in the global
      configuration.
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

## 4. Kill and release

- [ ] 4.1 The kill under `serve` is `kill(-1, SIGKILL)` from 1.1's program, which ends every process of
      the worker user but the caller, and succeeds where none is left. The `exit` handler runs it
      synchronously.
- [ ] 4.2 As the worker user, #120's `removeTree` removes the run's directory at release. Before
      each run and in the isolation check, it removes everything in the worker user's home, and each
      entry of `/tmp`, `/var/tmp` and `/dev/shm` that the worker user owns. As the service user,
      release and the startup sweep remove the Igor's own repository for a run. Release tries both
      removals even where one fails.

## 5. The isolation check

- [ ] 5.1 A new module runs the isolation check before `wire` in `serve`. It tests as the service
      user whether each path exists and whether the user manager is masked, and everything else
      through 1.1. Only `ENOENT` and `ENOTDIR` mean that a path does not exist. After any other
      error, the check goes on to test what the worker user can do with that path. To find a
      writable path in the installation and `skills_dir`, it searches the whole directory. To test
      that the worker user cannot reach a cloud's metadata endpoint, it sends `GET /` from `node`,
      with a 2-second limit for each address, directly and through the proxy. The job check installs
      and removes a `crontab` entry, and an `at` job, where each command exists. Where
      `/run/systemd/system` exists, the service user runs `systemctl show -p LoadState,ActiveState
      user@<uid>.service` for the worker user's id. It has to say `masked`, and `inactive` or
      `failed`. For the trace check, the Igor starts 1.1's program twice: once with an operation
      that waits, and once with an operation that tries to open the first one's `/proc/<pid>/mem`
      for writing. That open has to fail. Where any part of the isolation check fails, the Igor
      refuses to start with one of these messages, and exits 78 (may be reworded, but each names
      what failed and what to change, and none holds a proxy URL):

      ```text
      this Igor's worker user "<worker>" <is not a user on this host | is root | is the user this Igor runs as>. A worker must run as a separate unprivileged user: docs/deployment.md, "A separate user for the worker".
      igor serve needs Linux. On a Mac, run it in the container image: docs/deployment.md, "macOS".
      this Igor cannot start a process as "<worker>" without a password (sudo said: <first line of its stderr>). Install deploy/sudoers.example as /etc/sudoers.d/igor.
      the worker user "<worker>" cannot run <path>, the <claude | git | node> this Igor uses. Install it where both users can run it: docs/deployment.md, "A separate user for the worker".
      the worker user "<worker>" can <read | enter> <path>, which is <this Igor's process environment | this Igor's GitHub App key | the key that decrypts seat files | an environment file this Igor's unit loads | a file only <igor-user> should be able to read | this Igor's home | this Igor's state directory | the lore checkout | a lore worktree>. Make it accessible only to <igor-user>.
      the worker user "<worker>" can write <path>, which is <part of this Igor's installation | the node, claude, git or gh this Igor runs, or its directory | part of skills_dir | part of the worker home template>. Make it writable only by <igor-user>.
      this Igor was told to check <path>, which is <what>, but it does not exist. Fix the path in <the variable, seat file or key that names it>, or create the file.
      the worker user "<worker>" can reach <address>, the cloud metadata endpoint<, through the proxy in <variable>>, which hands any caller this host's cloud credentials. Block it: the unit's IPAddressDeny= line does on a host; for a container, block it on the host; a proxy must refuse it.
      the worker user "<worker>" <is in the <group> group | can write <path>, a container engine's socket | may run commands through sudo>, so it can act as root. Take that away, then restart.
      the worker user "<worker>" can schedule jobs with <crontab | at>, and a job outlives the run that made it. Add the user to <path of the deny file>, then restart.
      the worker user "<worker>" can start a systemd user manager, whose programs run outside this Igor's unit and its limits. Run: sudo systemctl mask --now user@<uid>.service
      a process of the worker user "<worker>" can trace another, so a process that a worker left could take over the program with which Igor kills it. <Set kernel.yama.ptrace_scope to 1, as docs/deployment.md, "A separate user for the worker", shows | This host's kernel has no kernel.yama.ptrace_scope: run Igor's container image, or a kernel that has it>.
      the worker user "<worker>" has <path> in its home, and this Igor could not remove it. Remove it: every run starts with that home empty.
      ```

      A file the check has no path for gets this line, and never a pass:

      ```text
      not checked: <what>, because <reason>
      ```

- [ ] 5.3 `run` prints this first, before discovery (may be reworded):

      ```text
      ! workers run as <igor-user>, the same user as this Igor, so a worker can read every credential this Igor holds, and use whatever <igor-user> can: an SSH agent, Docker, a cloud's metadata endpoint, credentials in its home. igor serve runs them as a separate worker user: docs/deployment.md, "A separate user for the worker".
      ```

- [ ] 5.4 At the start of each cycle of `serve`, before discovery, start 1.1's program with an
      operation that does nothing after the first line. Without that line, log this and take no item
      (may be reworded, but names the host and the line):

      ```text
      this Igor cannot start a process as "<worker>" on <host> (sudo said: <first line of its stderr>), so it takes no work. Put this line back in /etc/sudoers.d/igor: <igor-user> ALL=(<worker>) NOPASSWD: ALL
      ```

- [ ] 5.5 In `serve`, before anything starts through 1.1, open `/var/lib/igor/<role>.lock` and run
      `flock -n 3` with that file as its descriptor 3. The lock belongs to the open file, which
      `flock` and the Igor share, so it stays when `flock` exits. Keep the file open, and it lasts
      until the Igor ends. Check first that the host runs Linux, since macOS has no `flock`. Refuse
      the start with one of these (may be reworded):

      ```text
      another igor serve of the role <role> runs on this host, and both would use the worker user "<worker>". Stop that one first.
      this Igor cannot open /var/lib/igor/<role>.lock (<error>). The shipped unit and container image create that directory; it must belong to <igor-user>.
      ```

- [ ] 5.9 Under `serve`, where a lore pull (#208) changes the path of `seatKey`, run 5.1's probe of the
      key on the new path before reading it. Where it fails, log (may be reworded):

      ```text
      seatKey now names <path>, which <the worker user "<worker>" can read | does not exist>, so this Igor keeps the key it loaded at <time> and reads nothing from <path>.
      ```

- [ ] 5.10 #171 reads the `seatKey` file in `wire`, after the isolation check, so `serve` refuses a
      missing file before #171's code records a condition on any seat. This change edits two things
      that #171 added: the one test in `test/lore-read.test.ts` that is tagged with the three
      scenarios 0.2 names for #171, and the row for `the key at <path> could not be read` in the
      symptom table of `docs/deployment.md`. Give the test a file that exists and cannot be read, in
      place of one that does not exist. Make the row say only that the service user cannot read the
      file. Add a row there for 5.1's `does not exist` line. Test both seat key scenarios of *A path
      the isolation check cannot find is a failure*.

## 6. Measurements

- [ ] 6.1 Before 8.2 ships, on a server distribution `docs/deployment.md` targets, with the shipped
      unit: a worker user listing `/proc` sees no other user's process, and a process started
      through `sudo` stays in the unit's control group. Where either is not so, stop and ask the
      repository's owner.
- [ ] 6.2 Before 8.2 ships, on a cloud virtual machine whose metadata endpoint answers: while the
      unit has its `IPAddressDeny=` line, the worker cannot connect to any metadata address. With
      the line taken out, the start is refused. Record whether a reply came, never the reply. On
      Google Compute Engine, record whether DNS still works, since the same address is its resolver.
      Where DNS does not work, write in `docs/deployment.md` that a Google Compute Engine host has
      to run `systemd-resolved`, whose own queries the unit does not block.
- [ ] 6.3 Once section 2 is built, repeat #163's attack through Igor's own code, with Claude Code: a
      test run by `npm test` reads each credential path, and no canary string is in the published
      artifact, the transcript or the journal. In the same run, check what this design rests on, on the current Claude
      Code release: whether the prompt arrives on stdin and the system prompt from its file, whether
      `claude` needs anything in the run's new `HOME` beyond its token, whether a command gets a
      session of its own, and whether a test can read `/proc/$CLAUDE_PID/environ`. Update the
      entries of `openspec/specs/task-execution/decisions.md` that rest on a run of
      Claude Code. Where `claude` no longer behaves as an entry says, stop and ask the repository's
      owner.

## 7. An automated end-to-end test

- [ ] 7.1 `test/worker-user.test.ts`, skipped with a stated reason unless `IGOR_TEST_WORKER_USER`
      names a user the runner can `sudo -n` to, and run in CI on Linux with such a user. A fake
      `claude` tries to read a canary only the runner can read, the runner's `/proc/<pid>/environ`
      and the Igor's repository, links to the canary from the tree and the outbox, and starts a
      child with `setsid`. The test asserts that every read was refused, that the links were
      published as links, that the canary is in no output, that the child is dead before the changes
      are taken, and that release leaves nothing behind. The test then starts a second run, and
      asserts that two files the first run left are gone: one in its `HOME`, one in the worker
      user's home.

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

- [ ] 8.2 `deploy/igor.service`: change #143's `StateDirectoryMode=0711` to `0700` and its comment
      to match, and add `/var/lib/igor-worker-%i` to `ReadWritePaths=`, leaving `/srv/igor` there
      for #208. Put `/usr/local/bin` first on `PATH`, and say in its comment that `claude` must live
      where the worker user can run it. Replace `NoNewPrivileges=true` with the lines below
      (comments may be reworded).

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
      IPAddressDeny=169.254.169.254 fd00:ec2::254 fd20:ce::254 100.100.100.200
      # A crash does not write the Igor's memory, seat tokens included, to disk.
      LimitCORE=0
      ```

- [ ] 8.3 The container image and compose file, which is how a Mac runs `serve`:
      - `Dockerfile`, `runtime` stage: install `sudo` at a pinned version. For each role the compose
        file runs, create `igor-worker-<role>` with a `0700` home at `/var/lib/igor-worker-<role>`,
        and its sudoers line, naming `node`, the user the image runs Igor as. Change the mode of
        `/var/lib/igor`, which #143 creates for `node`, from `0711` to `0700`, and its comment to
        match.
      - `deploy/docker-compose.yml`: mount each role's own trees volume at that role's
        `/var/lib/igor-worker-<role>`. Today the volume is mounted at `/tmp`. `STATE_DIRECTORY`
        stays `/var/lib/igor`, as #143 sets it. Say in the header comment that on a cloud host, the
        host must block the metadata endpoint.
      - `Dockerfile`, `runtime` stage: copy `node` to `/usr/local/lib/igor/node-worker`, in a
        directory that only root can write, owned by root, mode `0711`, and set `IGOR_WORKER_NODE`
        to that path. No other process of the worker user can trace a program whose file that user
        cannot read, and Docker Desktop's kernel has no `kernel.yama.ptrace_scope` to set.
      - `docs/deployment.md`, the container's steps: after the lore repository is cloned to
        `deploy/lore`, run `chmod 700 deploy/lore`, or the isolation check refuses the start.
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
        # Without this, a worker could run programs outside the Igor's unit, and its limits.
        sudo systemctl mask --now "user@$(id -u "$u").service"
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
      # Debian lets one user's processes trace each other. Ubuntu already limits it.
      if [ "$(cat /proc/sys/kernel/yama/ptrace_scope)" = 0 ]; then
        echo 'kernel.yama.ptrace_scope = 1' | sudo tee /etc/sysctl.d/60-igor.conf
        sudo sysctl -p /etc/sysctl.d/60-igor.conf
      fi
      ```

      `kernel.yama.ptrace_scope` changes the whole host: at 1, a debugger can attach only to a program
      it started itself, unless the debugger runs as root. At 0, a process that a worker left running could take over
      the program with which Igor kills it. It would then still be running during later runs, and could
      read their seat tokens.

      **`claude` has to be where both users can run it.** Copy it out of the service user's home, and
      do it again after every `claude update`:

      ```bash
      sudo install -m 755 "$(sudo readlink -f /home/igor/.local/bin/claude)" /usr/local/bin/claude
      ```

      Then restart the Igors. Only one `igor serve` of a role can run on a host, because two would share a
      worker user. A second one refuses to start.

      **Keep nothing in a worker user's home, and add the user to no `docker` group.** Igor deletes
      everything in that home at each start and before each run. Each run gets a `HOME` of its own,
      empty at first, so tools such as `npm` download again what they would have cached.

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

- [ ] 9.2 `docs/architecture.md` §6.7.2 and §6.7.2b: under `igor serve`, trees and outboxes are in
      the worker user's home, which Igor empties before each run. Under `igor serve` each tree is a
      clone of its own, since the worker may share no object store with the Igor, so the shared bare
      clone with `git worktree add` is for `igor run` only. In §6.7.2, *Age is the only safe
      signal*, which is about telling when a leftover tree can be deleted, holds only for `igor run`
      and for the Igor's own directories. Under `igor serve`, one process of a role runs on a host,
      so what an earlier run left goes before the next run, whatever its age.
- [ ] 9.3 `docs/architecture.md`, in the *Still open* list that names *Per-model weekly windows*:
      take that item out of the list, and say beside the list only that Igor tracks no limit on one
      model, and does not read `usageScopes`, the field of a `rate_limit_event` that lists such
      limits. Also take the live `/usage` read out of `README.md`, `docs/architecture.md` §6.3.1 and
      `docs/deployment.md`, wherever #143's text still describes it.
- [ ] 9.4 `openspec/specs/seat-budget/decisions.md`: in #143's entry *Rationale: A seat's fullness
      is read from the seat, not supplied by a person*, take out the sentences on the live `/usage`
      read. Keep the rest of the entry: the three sources it lists, which are worker runs, seat
      probes and refusals, and its evidence, which shows why the read was of no use. In the entry
      *Rationale: Every directory above a seat probe is checked before it is spawned*, the sentence
      that says workers share the Igor's user now holds only for `igor run`.
