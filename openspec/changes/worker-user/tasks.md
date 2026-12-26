## 0. Order and dependencies

- [ ] 0.1 Build on `main` as it stands at gate two, when the implementation is pushed after this
      specification is approved, and after #171's seat code has merged (0.12). The start-up
      probe covers every credential path the configuration has by then:
      `GITHUB_APP_PRIVATE_KEY_FILE` and #171's `seatKey`. #171 removes `token_file`, so no seat
      token file is left to probe.
- [x] 0.2 Run measurements 6.1 to 6.5 before building sections 2 to 4; 6.6 informs the docs, and
      6.7 runs before 8.2 ships. Record each result in
      `design.md`, including any that contradicts it, and change the design before the code where
      one does. Done on 2026-10-18: `design.md`, *Measurements*. 6.2 changed the kill (proposal,
      decision 27) and 6.5 the sudoers file (decision 28).
- [ ] 0.3 Under the cure key `instance:<role>@<host>:sudoers`, `<host>` being the host's name,
      record each refused token-free `sudo -n -u <worker> true` check that runs before a spawn, a
      later `claude -p`, one of #189's checks or a kill (5.8 and 4.1). A refused check before the
      metadata probe, or at process exit, is not
      recorded there. A cure key is the key `condition-backoff` (#101) records a failure under.
      #101's code on `main` has scopes for a role, a seat and an Igor; add the instance scope, a
      role's `igor serve` processes, as `stuck-conditions`' *A failed worker spawn is a condition
      on its instance* states it; an `igor run` of the role is not in it, nor the role's `igor
      serve` on another host. Each run row, in `src/budget.ts`, names its instance. While the
      condition is open, the instance runs the check at each cycle's start, takes no probe item,
      and appends a condition row only where a passing check clears the condition: a `check` row
      with `met: false`, which says the fault was not seen, and #228's row identifier. The stop
      names the sudoers line for `igor-worker-<role>` and the host as the cure. The Igor does not
      exit when the condition opens (#82). Tests: one per scenario of *A failed worker spawn is a
      condition on its instance*, of *A sudoers condition clears only on a passing check at a
      cycle's start*, of *A sudoers condition has no cooldown* and of *A cycle-start check is logged
      only where it clears the condition*
      (proposal, decisions 31 and 53)
- [ ] 0.4 Build this change only once #137's (`carry-what-a-tree-holds`) code has merged. Build 3.3's
      publishing of a changed link as a link on #137's code. That code also decides when a nested
      repository or a submodule stops a run (3.1). If #137 has not merged when gate two
      starts, stop and ask Adam. #137 also archives before this change does; that is a step for
      whoever archives, not for this task.
- [ ] 0.5 If #153 (`signed-publishing`) has merged, its model steps go through 1.4, and the Igor
      runs prose's first call and makes its trailers as 2.5 says. If not, file an issue asking
      #153 to run its steps through this change's spawn, to have them edit and run no signing
      script, to have the Igor run prose's first call and both signing calls, and to have the
      trailers made against the tree 2.5 stages, and link it here.
- [ ] 0.6 If #174 (`pinned-skills`) has merged, add `skills_dir`, its scripts and the home
      template to the probe in 5.1. If not, 5.1 reports each as not checked and refuses no start
      for them, and file an issue asking whichever of #174 and this change is built second to
      probe them, and link it here.
- [ ] 0.7 If #189 (`loop-verifies-commands`) has merged, its checks go through 1.4's spawn and
      run after 3.2 records the tree, and the Igor publishes that recorded tree. If not, file an issue
      asking #189 to run its checks on the tree the Igor recorded and to publish that tree, as
      *The Igor publishes the tree it recorded before the checks* requires, and link it here.

- [ ] 0.8 1.1 and 8.2 rely on the unit's instance name being the role, as `igor@<role>` is on
      `main`, so that `igor-worker-%i` is the worker user's name.
- [ ] 0.9 The exit status in 5.1 and the restart lines in 8.2 come from #82
      (`stopped-scope-visible`): 78 for a refused start, in *A process that refuses to start
      exits with status 78*, with `Restart=on-failure`, `RestartPreventExitStatus=78` and
      `RestartSec=30s`. If #82 has not merged, file an issue asking whichever of #82 and this
      change is built second to exit 78 on a refused start and set those lines, and link it here.
- [ ] 0.10 Whichever of this change and #174 is built second makes the `sudo` spawn of 1.1 run
      #174's kill of the worker user's processes and its reset of the worker's home before each
      model step, as `design.md` (*The worker is started through `sudo`*) says. If #174 has
      not merged, file an issue saying so, and link it here.
- [ ] 0.11 Decision 24's `IGOR_RUN_TOKEN` is #171's implicit local seat, which #171's code,
      built first (0.12), gives `run`. Build 1.3 on that seat.
- [ ] 0.12 Build order (proposal, decision 46): build this
      change's code only after #171's seat code and #217's code have merged. Merging is all this task waits for: #217 archives before this change and #171
      after it, and neither archive is the builder's step. On `main` a seat names its token by `token_env`, `token_file`
      or `token_command`, any of them free, so a lore commit could route the App's key to a
      worker as its seat token; #171 fixes each seat's source. #217 adds `rememberSecret`, which
      1.9 calls. If either has not merged when gate two starts, stop and ask Adam.
- [ ] 0.13 If #125 (`carry-only-what-happened`) has merged, move its hash of each changed file
      behind this change's checks: `changes()` hashes a file only after the kill (4.1) and 3.3's link
      and hard-link checks, and hashes the bytes it reads through 3.4's opened descriptor, never by
      giving git the file's path. Test: a changed file with a link count of 2 stops the run and is
      never hashed. If #125 has not merged, file an issue asking it to hash that way, and link it
      here.

## 1. Starting the worker as another user

- [ ] 1.1 `serve <role>` runs its worker as `igor-worker-<role>`, where `<role>` is the argument
      the unit passes as `%i`, joined as given; `run` never runs the worker as a worker user.
      `igor.config.yaml` gains no key for it. Tests: `serve generalist` gives
      `igor-worker-generalist`; `serve code-review` gives `igor-worker-code-review`.
- [ ] 1.2 Under `serve`, `claudeWorker` spawns `sudo --non-interactive --user=<worker>
      --preserve-env=<names> -- /usr/bin/env PATH=<path> <claude> …`. `<names>` is every variable
      `workerEnv` built except `PATH` and `HOME`, and `<claude>` is the absolute path the Igor
      resolves on its own `PATH`. The worker's own flags are unchanged, and so are `detached` and
      the stdio pipes, except that the prompt and the system prompt leave the arguments (1.7).
      Where #174's code is built (0.10), the same `sudo` call first runs #174's reset of
      `~/.claude` and `~/.claude.json` and then execs `claude`, so the reset runs as the worker
      user with nothing else between it and the call. Before that `sudo` call, the Igor makes
      4.1's kill.
- [ ] 1.3 Under `run`, the spawn is what it is today, as the Igor's own user, with the token in
      `IGOR_RUN_TOKEN` as the seat's token in the worker's environment (proposal, decision 24;
      #171 defines the seat).
- [ ] 1.4 Every other `claude -p` the Igor starts with a tree as its working directory goes through
      1.2's spawn, with the same environment rules. So does each of #153's model steps that has no
      tree, such as one writing a pull request description or a reply: it runs as the worker user in
      an empty directory the Igor makes under `/var/lib/igor/trees/<role>`, named `igor-step-<id>`,
      with its system prompt file in its `-prompt` sibling and its outbox, with the worker's group
      and mode `2770`, in its `-outbox` sibling. The Igor removes all three when the step's last
      call, resumed calls included, has exited (proposal, decision 58). Triage and #174's startup
      skills check do not go through 1.2's spawn; they run as the Igor with a seat's token in their
      environment (proposal, decision 21) and take their prompt as 1.7 says. Build one wrapper,
      `runAsWorker(argv, env, cwd)`, that every process run as the worker user goes through, #189's
      checks included: it runs 5.8's check, then `sudo … -- /usr/bin/env PATH=<path> <argv>`, and
      returns the exit status, or `not-found` where `env` exits 127 because the command does not
      exist, so #189 can tell a missing command from a failing check. Tests: a tree-less step's argv
      and directory; 127 is `not-found`, any other status is returned as it is.
- [ ] 1.5 Tests (with an injected command, no real `sudo`): the argv for each mode; the seat token
      in no argv element; `--preserve-env` naming exactly `workerEnv`'s keys less `PATH` and
      `HOME`; no prompt text in any argv element; `run` spawning without `sudo` even where a user
      named `igor-worker-<role>` exists; a model step in the tree after the worker spawned through
      `sudo` as the worker user.
- [ ] 1.6 No prose or bug-hunter script goes through 1.2's spawn: the Igor runs them as the
      service user (2.5; proposal, decision 12). If #153 has not merged, the issue 0.5 files
      asks for this too.
- [ ] 1.7 Every `claude -p` the Igor starts takes its prompt on stdin, its system prompt from
      `--system-prompt-file`, and any text appended to it from `--append-system-prompt-file`:
      `claudeWorker` (`src/execute.ts`), `runClaude` (`src/triage.ts`),
      #143's seat probe and #174's startup check where those are built. `runUsage` is not among
      them: task 1.10 removes it. The Igor writes the system prompt file before the spawn and
      removes it after the last call that uses it, resumed calls included, has exited. For a process
      running as the worker user, it goes in a
      directory the Igor owns beside the tree, `<tree>-prompt`, mode `2750`, group the worker
      user's primary group, so the worker user can read it and not write it; never in the tree or
      the outbox. For a process running as the Igor, it goes in a directory only the Igor can
      read. Build after measurement 6.9, which confirmed that `claude -p` reads its prompt from
      stdin. Tests: each call's argv holds no prompt, no `--system-prompt` and no
      `--append-system-prompt`; the prompt arrives on stdin; the file exists during the call and
      not after it, also when the call fails.
- [ ] 1.8 Every temporary file the Igor creates under `/tmp` goes in a `0700` directory only it
      can read, never directly in `/tmp`, which the workers share with it under the unit. Test: each
      temporary file's directory has mode `0700` and the Igor's owner.
- [ ] 1.9 Every secret a process running as the worker user gets is registered with
      `rememberSecret` (#217) before the spawn, except the user info of a proxy
      URL that only `NO_PROXY` holds. #217 accepts that this one goes unregistered, and nothing is
      built here to register it. Test: the scenario *A password that only `NO_PROXY` holds is not
      registered*. Under `serve` the registered
      secrets are the seat's token, which #217's `resolveToken` already registers, and a forwarded
      proxy URL's user info, which #217 registers in `workerEnv`, so only a test is owed for each; #189's checks get no
      secret except that user info, with the proxy settings (proposal, decisions 41 and 47). Keep
      `SSH_AUTH_SOCK`, `GPG_AGENT_INFO` and any other agent socket variable out of every
      environment the Igor builds for a worker, a model step or a check; `workerEnv` on `main`
      already passes neither of those two. A seat token shorter than 8 characters fails the run,
      naming its source, and nothing is spawned. If #217 has not merged, stop and ask Adam: this
      task calls its code. Tests: with `SSH_AUTH_SOCK` and `GPG_AGENT_INFO` set in the Igor's
      environment, neither is in the environment of a worker, a model step or a check, in either
      mode; a seat token quoted in the worker's output is `[redacted]` in the stored transcript; a
      7-character seat token starts no worker.
- [ ] 1.10 Remove the live `/usage` read (proposal, decision 40):
      `readUsage`, `runUsage`, `hasSubscription` and `parseUsage` in `src/budget.ts`, and the
      paths of `chooseSeat`, `budgetGate` and `renderBudget` that take a live reading through them.
      Remove also the check in #143's probe selection (its task 6.1) that skips a seat naming no
      token: #171's code refuses such a seat. The gate and `igor budget` then read a seat only from
      the usage events in a run's output and from #143's probe. That probe and its selection are #143's code, which is built before this
      change's code. Remove the
      tests of the removed functions, and test that no `claude -p` runs `/usage`.

## 2. The tree and the outbox

- [ ] 2.1 Under `serve`, `CloneProvider.provision` clones under umask `007` with
      `--separate-git-dir=<tree>-git`. It gives the tree directory and the outbox the worker's
      primary group and mode `2770`, and removes group write from the git directory and
      everything under it.
- [ ] 2.2 Before the worker starts, the Igor copies the git directory's index into the outbox
      and sets `GIT_INDEX_FILE` to that copy in the worker's environment, as the modified
      worker-environment requirement allows. After the worker exits, every git command the Igor
      runs to read changes uses the git directory's own index, never the copy.
- [ ] 2.3 Every git command the Igor runs in a tree, in both modes, names the git directory and
      the tree with `--git-dir` and `--work-tree`, so a `.git` the worker replaced is never read
      by the Igor. Under `run`, the git directory stays inside the tree and the
      index is not copied.
- [ ] 2.4 The sweep's name rule, which decides which sibling paths belong to a tree, takes
      `<tree>-git` and `<tree>-prompt` as it takes `<tree>-outbox`, and also a tree-less model
      step's `igor-step-<id>` directory and its `-prompt` and `-outbox` siblings (1.4), and the
      startup sweep removes every system prompt file 1.7 left, beside a tree or in 1.7's directory
      only the Igor can read. The in-force threshold for an abandoned tree applies to every name.
      Test: at a start, a system prompt file older than the threshold that a crash left is removed,
      and a newer one stays.
- [ ] 2.4a Under `serve`, provision every tree, outbox and `<tree>-git` under
      `/var/lib/igor/trees/<role>`, never under the unit's `/tmp`, with 2.1's groups and modes,
      and have the startup sweep look only in that directory. Test: a sweep of role `dev` leaves
      a tree under `/var/lib/igor/trees/docs`.
- [ ] 2.4b Under `serve`, keep the worker out of the lore and the state directory (*Under serve,
      the worker cannot read the lore or the Igor's state*): the state directory and `trees` are
      the Igor's with mode `0711` (8.2 sets `StateDirectoryMode=0711`; the Igor makes `trees`
      itself), `trees/<role>` is `igor:igor-worker-<role>` with mode `2750`, and the lore
      checkout, its worktrees and every other entry the Igor makes in the state directory give
      the worker no access. Tests, as the worker user in 7.1's setting: listing the state
      directory, reading the lore checkout and reading a file under `flagged-questions` are each
      refused, and the worker still reaches its own tree.
- [ ] 2.5 Where a role runs #153's steps: bug-hunter runs, edits the tree and reports its
      `Bug-hunter:` value, without running `caller-result.sh`. The Igor then runs prose's first
      call as the service user, from `skills_dir`, and gives the rules and the pass token it
      prints to the prose pass in its prompt; the prose pass edits the tree and writes the
      message. Neither step stages or signs. Bug-hunter's triage, on the model #153 pins, then
      runs on the prose pass's diff; a diff it skips gets no further iteration, and any other gets
      one more. The Igor's code may stage more than once, such as before prose's first call and
      after the answers to #153's cold read, always in the git directory's own index, never the
      copy. Before every staging, every model step started so far has exited, under `serve` the
      Igor has killed every process the worker user owns (4.1), and 3.3's checks have passed
      (proposal, decision 32). After the last staging, the Igor runs, as the service user and from
      `skills_dir`, prose's second call with that token and bug-hunter's minting script, both
      against that staging's tree, the tree 3.2 records and publishes. The Igor runs all three
      calls, prose's two and bug-hunter's minting script, with `GIT_DIR`, `GIT_WORK_TREE` and
      `GIT_INDEX_FILE` naming its own git directory, the tree and its own index.
- [ ] 2.6 Tests on a real clone, run as one user: the modes and group after provisioning; status
      read against the git directory's index reports a `git rm` and a `git mv` made with
      `GIT_INDEX_FILE` set to the copy; a file marked skip-worktree or assume-unchanged in the copy
      is still read as changed; a `.git` file in the tree pointing elsewhere does not change what
      the Igor reads; the sweep removes a stranded `-git` directory; a file marked unchanged in the
      copy is in the tree 2.5 stages; edits by both #153 steps are in the last staged tree, and
      nothing is staged while a model step runs; a staging before prose's first call and one after
      the cold read's answers each follow 3.3's checks; under `serve`, a stand-in for the command
      runner records a kill of every process the worker user owns before each staging; a hard link
      made between the two stagings stops the run at the second staging; a prose diff the triage
      skips runs no second bug-hunter iteration, and one it does not skip runs one; prose's first
      call and both signing calls run as the Igor's own user, with no `sudo`, from `skills_dir`,
      never from the tree; with a `.git` directory the worker made in the tree, holding a hook and a
      `core.fsmonitor` setting, the signing calls run neither and write no token into it.
- [ ] 2.7 Test on a real clone that fetches through `gitEnv` with a token: after the clone and a
      later fetch, `<tree>-git/config` holds no credential helper and no token, and no remote
      URL in it holds user information (proposal, decision 41).

## 3. Nothing run, nothing followed

- [ ] 3.1 Every git command the Igor runs in a tree passes `-c core.hooksPath=/dev/null -c
      core.fsmonitor=false -c submodule.recurse=false`, and `--ignore-submodules=dirty` where the
      command takes it, in both modes, so the status read still reports a moved gitlink while
      never reading a submodule's working tree. No git command runs inside a submodule's
      directory. So the Igor stages a changed submodule with `git update-index -- <path>`, never
      `git add`. The first staging of a moved submodule puts its new commit in the index. A second
      `git add` of it, when the index already names that commit, runs `git status` inside the
      submodule, and that ran a filter defined in the submodule's own configuration (measured with
      git 2.56.0). `git update-index` staged the same commit and ran
      nothing. #137's code (0.4) decides which nested repositories and submodules stop a run, what
      the run then says, and how a changed submodule is published. Tests: a moved
      gitlink appears in the status read; and a second staging of a moved
      submodule, whose own configuration defines a filter, does not run the filter.
- [ ] 3.2 Before every read or staging of the tree, the Igor waits for every model step started so
      far to exit, and then, under `serve`, kills every process the worker user owns (4.1). Once per
      run, after any merge and before the run's first worker session, the Igor saves a copy of its
      own index in its git directory. Each staging starts by restoring that copy as the Igor's own
      index, so the index keeps nothing an earlier staging recorded. `changes()` then reads the
      tree's status and runs 3.3's checks. Next the Igor deletes from its own index, with `git
      update-index --force-remove -z --stdin`, the entry of every path the status shows as deleted.
      That includes a path for which `changes()` lists no removal because the run's starting commit
      never held it, such as a file that a merge brought in and the worker deleted. #137's code
      never stages a removal, and the published tree is written from the index, so without this a
      deleted file would stay in the published tree. And where the deleted file was one a merge had
      left unmerged, its leftover conflict entries would make `git write-tree` fail. The one
      exception is a removal that the run must not publish because another OpenSpec change says so,
      as #150 does for some removals in phase one of its two-phase workflow: that entry stays, so
      the published tree still holds the file. After
      the deletions, never before them, the Igor adds each changed path the run publishes to its own
      index, a submodule with `git update-index` (3.1) and any other path with `git add`. A file
      that a merge deleted and the worker wrote again is on disk, but the status shows it as both
      deleted and new, so a deletion made second would drop it. `git add` opens each file again and
      does not repeat 3.3's checks, which the staging requirement allows. After the last model step
      and the last staging, the Igor writes the staged tree from its own index, with `git
      write-tree`, into its own git directory, makes 2.5's trailers against it, runs #189's checks
      where they exist, under `serve` kills every process the worker user owns again, and publishes
      that tree object. Under #189 a failed check starts a second worker run, whose work can become
      a second commit on top of the first run's. The Igor then uploads the difference between the
      first commit's tree and the tree it has just written, not the list from `changes()`, which is
      measured from before the first commit. Tests, each
      on the published tree. It lacks a file the worker deleted, one it removed with `git rm`, and
      one that one staging added and a later model step deleted. It holds with its original content
      a file that a model step edited or deleted before one staging and a later model step restored
      before the next staging. After a merge, it lacks a file the base branch added and the worker
      deleted, a conflicted file that the artifact's branch had deleted and the worker also deletes,
      and the old name of a file that the base branch and the artifact's branch each renamed; and it
      holds a file the merge deleted and the worker wrote again. After a second commit, it holds
      with its original content a file the first commit changed and the second worker run restored,
      and it lacks a file the first commit added and the second worker run deleted.
- [ ] 3.3 `changes()` refuses a path that has a link among its directories, checking each component
      with `lstat`. A changed path that is itself a link is read with `readlink` and published as a
      link, on #137's code (0.4). `changes()` reads a changed file's link count with `lstat`.
      `changes()` works in two parts, one before each staging and one after it. The checks above are
      in the first part. `git add` then opens each changed file to stage it, and in its second part
      `changes()` takes the content to publish from the index. So `changes()` itself opens a changed
      file in three cases only, all in its first part. One is a file with a merge conflict: it
      compares the file's bytes with those the merge wrote, to tell whether the worker resolved it
      (#137's task 3.5a). Another is a file whose attributes name a filter: it hashes the file and
      compares the hash with the one the Igor took of it before the worker started, and such a file
      counts as one the Igor cannot read if its bytes changed (#137's task 3.1d). The third is a
      file that git reports as changed and that is in #125's record of what each file held when the
      worker started: it hashes the file, to tell whether the worker really changed it (0.13). It
      opens each such file with `O_NOFOLLOW` and checks the opened file's real path is inside the
      tree's real path. A file that `changes()` or `git add` cannot open is reported rather than
      skipped. Execution stops before publishing on a path beneath a link, a file that cannot be
      opened and a file with more than one hard link, with the messages below (verbatim; Adam may
      reword at review). A run that lost its claim on the item to another Igor stops in the same
      cases. A path beneath a link:

      ```
      `<path>` lies under a symbolic link, and Igor reads no file a worker changed through a link, so nothing was published
      ```

      A file the Igor cannot open:

      ```
      `<path>` could not be read by this Igor, and an artifact without it would be incomplete, so nothing was published
      ```

      A changed file whose link count is above 1:

      ```
      `<path>` has more than one hard link, and Igor publishes no file a worker could have linked to another, so nothing was published
      ```

      For more than one path, the paths are listed separated by commas, "is" becomes "are" and
      "lies" becomes "lie", as the existing stop for a path that is not text does
      (`src/execute.ts`). Every
      `<path>` in these reasons is escaped for a code span with `quoteName`'s
      escaping (`src/worktree.ts`): the worker chooses the names, and a backtick in one would
      otherwise end the span.
- [ ] 3.4 Every file the Igor reads from the tree or the outbox, the declaration file
      `reverts.json` included, is checked with `lstat` first, never opened if it is a FIFO or
      other special file, then opened with `O_NOFOLLOW | O_NONBLOCK` and read only if `fstat` on
      the opened descriptor shows a regular file whose link count is 1. For the declaration file,
      the run otherwise stops with one of these (verbatim; Adam may reword):

      ```
      the worker's declaration file is not a regular file, so it was not read and nothing was published
      ```

      ```
      the worker's declaration file has more than one hard link, so it was not read and nothing was published
      ```

      The signing scripts open the files named on their command line with a plain read, so the Igor
      names none in the tree or the outbox: it reads each itself, with these checks, and passes a
      copy only it can write. The scripts read the changed files from the index (`design.md`,
      *Measurements
      of 2026-12-24*). An error parsing a file read from the worker names the file and never quotes
      its content.
      Node's `JSON.parse` error message quotes the start of the text, so it is never passed on.

- [ ] 3.5 Tests, in both modes: a hook and a `core.fsmonitor` setting in the tree do not run; a
      link to a file outside the tree is published as a link to that path, and that file's content
      is in no `ChangedFile`, reason or record; a file under a linked directory stops the run; the
      Igor's checks catch a link that a model step made after the worker exited; a file with mode
      `000` stops the run, whether or not it still holds its claim; a declaration
      file that is a symbolic link is not read and stops the run; the filter that a nested
      repository's configuration defines does not run; with a moved gitlink, no git command runs inside the
      submodule; a check that rewrites a changed file and tries to write
      the git directory leaves the recorded tree object unchanged, and that tree is published; a
      file with a link count of 2 stops the run; a declaration file with a link count of 2 is not
      read and stops the run; a declaration file that is a FIFO is never opened and stops the run;
      one swapped for a FIFO between the `lstat` and the open does not block and stops the run; a
      declaration file that does not parse appears in no reason, record or log; a path holding a
      backtick is escaped in the reason.
- [ ] 3.6 Every git call the Igor makes for a tree, the clone and checkout in
      `CloneProvider.provision` included, and every prose and bug-hunter script it runs (2.5),
      runs with `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=/dev/null`, so no filter a
      worker's `.gitattributes` names is defined for them (proposal, decision
      33). A Git LFS file is then checked out and read as its pointer. If the worker changes it,
      #137 has the run publish nothing. A call that needs a committer identity,
      such as `ClonedTree.merge()`'s `git merge`, passes the Igor's with `-c user.name=… -c
      user.email=…`, since neither the system nor the global configuration supplies one. The signing
      scripts work under both variables (`design.md`, *Measurements of 2026-12-24*). Tests: with
      `filter.lfs` defined in the global configuration and named in the tree's `.gitattributes`,
      neither the checkout, the status read nor the staging runs it, and a run publishes nothing if
      its worker changed a file for which `.gitattributes` names `filter.lfs`.

- [ ] 3.7 `ghEnv` (`src/gh.ts`) and `gitEnv` and `networkEnv` (`src/worktree.ts`) build their
      environments from a list, as `workerEnv` does, never from `process.env` (proposal, decision
      44). Share the `PATH`, `HOME` and `FORWARDED` part with `workerEnv`. `gh` adds `GH_TOKEN`.
      `git` adds, in every call, `GIT_SSL_CAINFO` and `GIT_SSL_CAPATH` where set, and the
      `GIT_DIR`, `GIT_WORK_TREE` and `GIT_INDEX_FILE` the call names; in a call for a worker's
      tree, also 3.6's variables; and in a call that reaches a remote, also the helper's
      `GIT_CONFIG_*` entries, numbered from 0, the token variable and `GIT_TERMINAL_PROMPT=0`. A
      call in the lore checkout does not get 3.6's variables, since #192's image trusts that
      checkout through `safe.directory` in the system git configuration. A git call with no token,
      which inherits `process.env` on `main`, gets its environment from this list too. A `gh` call
      as a person's own login (`actAs(undefined)` on `main`) gets the list and `GH_TOKEN`,
      `GITHUB_TOKEN`, `GH_HOST`, `GH_CONFIG_DIR` and `XDG_CONFIG_HOME` where set. Tests: with
      `IGOR_SEAT_ADAM`, `GITHUB_APP_PRIVATE_KEY` and an operator's `GIT_CONFIG_COUNT=1` in the
      Igor's environment, no `gh` or `git` child gets any of them; each gets `HTTPS_PROXY` where
      set; `gh` gets `GH_TOKEN`, and a fetch still authenticates.

## 4. Kill, release, sweep

- [ ] 4.1 Under `serve`, `killTree` and `killLiveWorkers` run `sudo -n -u <worker> -- pkill -KILL
      -u <worker>`, synchronously in the `exit` handler, and the Igor runs the same kill before
      each reset of the worker's home, once the last model step exits, after #189's checks and
      before a release (proposal, decision 27). Each kill also runs the check that 5.8 runs before
      a spawn, `sudo -n -u <worker> true`, though a kill passes no secret: a refused `sudo` exits
      1, as `pkill` does when no process is left to kill, so the check is how the two are told
      apart. No process left is not an error; a refused check fails the run before anything is
      read or staged and is recorded under the instance's cure key (0.3); in the `exit` handler
      the check runs synchronously too, and a refusal is written to standard error only. Under
      `run` the kill stays a kill of the worker's process group.
- [ ] 4.2 `ClonedTree.release()` and the startup sweep first run `sudo -n -u <worker> -- rm -rf --
      <tree> <outbox>`, then the Igor's own removal of the tree, the outbox, the git directory and
      `<tree>-prompt`. The second runs even when the first fails. Under `run`, whatever the run
      removes, its trees under the in-force sweep and the worker home and plugin directory #174
      gives each run, it removes as the Igor's own user with no `sudo` (this change's decisions 25
      and 39).
- [ ] 4.3 Tests with an injected runner: `run` removes an abandoned tree with no `sudo`; the kill
      and the removal argv; the kill by user before the tree is read and after the checks; a failed
      first removal still leads to the second; a release removes `<tree>-prompt`.

## 5. The start-up check, and `run` as the same user

- [ ] 5.1 A new module runs the checks in `design.md`, *What each start checks*, before `wire` in
      `serve`. The probe is one `sudo` call as the worker, with the paths in its
      argv, which are not secret. The refusals, verbatim; Adam may reword at review:

      ```
      this Igor's worker user "<worker>" is not a user on this host
      ```

      ```
      this Igor's worker user "<worker>" is <root | the user this Igor runs as>. A worker must run as a separate unprivileged user.
      ```

      ```
      this Igor cannot start a process as "<worker>" without a password (sudo said: <first line of its stderr>). Install deploy/sudoers.example as /etc/sudoers.d/igor.
      ```

      ```
      this Igor is not in "<group>", the group of its worker user "<worker>", so it cannot read what the worker writes. Add it to that group, then restart.
      ```

      ```
      the worker user "<worker>" cannot run <path>, the claude this Igor uses. Install claude where both users can run it: docs/deployment.md, "A separate user for the worker".
      ```

      As the worker, `pkill` must run (`pkill --version` exits 0), since every kill (4.1) uses it:

      ```
      the worker user "<worker>" cannot run pkill, which this Igor kills the worker's processes with. Install procps where the worker user can run it, then restart.
      ```

      ```
      the worker user "<worker>" can read <path>, which <what>. Make it readable only by <igor-user>.
      ```

      where `<what>` is one of: `is this Igor's process environment`, `is this Igor's GitHub App
      key`, `is the key that decrypts seat files`, `is this Igor's
      home directory`, `is an environment file this Igor's unit loads` (each path in
      `IGOR_ENV_FILES`, a `:`-separated list the unit sets, 8.2), `holds this Igor's App
      identity` (for `/etc/igor/<role>.env`, which 8.2 lists in `IGOR_ENV_FILES`), `is the lore
      checkout`, `is a lore worktree`, `is this Igor's state directory`, `is this Igor's trees
      directory` and `is in this Igor's state directory` (for each entry other than `trees`). For
      the lore and the state directory's entries, "read" covers entering a directory too; for the
      state directory and `trees`, which the worker must pass through, it means listing only.

      ```
      the worker user "<worker>" can enter <path>, which is this Igor's home directory. Make it accessible only by <igor-user>.
      ```

      ```
      the worker user "<worker>" can read a file only <igor-user> should be able to read (<path>), so it can read this Igor's credentials too. Check that "<worker>" holds no capability or group that reads other users' files.
      ```

      ```
      the worker user "<worker>" can write <path>, which <is the lore checkout | is the lore worktree this Igor reads its configuration from | holds this Igor's installation | is the node this Igor runs on | is claude, git or gh, which this Igor runs, or the directory this Igor finds it in | is part of the home template every call in the worker's home starts from | is a script this Igor runs from skills_dir>. Make it writable only by <igor-user>.
      ```

      The template is probed file by file and directory by directory, and so is every script the
      Igor runs from `skills_dir`, prose's and bug-hunter's among them (proposal, decision 37).
      The installation is probed whole: as the worker, `find <dir> -writable -print -quit` over
      the directory holding the running `igor`, so a writable file anywhere under it refuses,
      naming that file. The `claude`, `git` and `gh` the Igor resolves on its `PATH`, and the
      directory each resolves from, are probed with `test -w`, like the other paths.
      Every path the probe is given must exist, as the service user sees it: the Igor tests
      existence itself before the worker's probe, so `/proc/<igor pid>/environ`, which
      `ProtectProc=invisible` hides from the worker, is not missing. Where #174's code is not
      built, `skills_dir`, its scripts and the home template are reported as not checked (0.6).
      Any other path that does not exist refuses the start:

      ```
      this Igor was told to check <path>, which <what>, but it does not exist, so the check would prove nothing. Fix the path in <where it was named: the variable, seat file or configuration key that gave it>, or create the file.
      ```

      A file the check has no path for, such as the environment files where `IGOR_ENV_FILES` is
      unset, is reported on its own line and never as passed:

      ```
      not checked: <what>, because <reason>
      ```

      As the service user, `sudo -n -l` must list `!log_allowed` among the `Defaults` that apply
      to it (proposal, decision 38). Otherwise:

      ```
      sudo logs the commands this Igor runs as "<worker>", seat token included, because /etc/sudoers.d/igor lacks "Defaults:<igor-user> !log_allowed". Add the line from deploy/sudoers.example, then restart.
      ```

      The probe also creates a file in `skills_dir` as the worker and deletes it. A create that
      succeeds refuses the start with:

      ```
      the worker user "<worker>" can write <path>, which is skills_dir, and a worker never needs to write there. Make it writable only by <igor-user>.
      ```

      Where `/proc/sys/fs/protected_hardlinks` does not read `1`, or cannot be read:

      ```
      fs.protected_hardlinks is not 1 on this host, so a worker could hard-link a file only this Igor can read into its tree. Set it with `sysctl fs.protected_hardlinks=1` and in /etc/sysctl.d, then restart.
      ```

      Where the worker's git does not trust a repository the Igor owns, even after 5.2:

      ```
      git run as "<worker>" refuses a repository <igor-user> owns, so a worker could run no git command (git said: <first line of its stderr>). This Igor set safe.directory to * in ~/.gitconfig of "<worker>" and git still refuses, so fix what git names, then restart.
      ```

      As the worker, an HTTP request to port 80 of `169.254.169.254` or `[fd00:ec2::254]`, made
      directly and through the worker's proxy where it has one, that gets an HTTP response
      within 2 seconds (proposal, decision 41). `<through>` is empty for a direct response, and
      `, through the proxy in <variable>` for one that came through the proxy, where
      `<variable>` is the variable that holds the proxy URL, such as `HTTPS_PROXY`. The message
      never holds the proxy URL, whose user info is a secret. The probe, a process the start
      check runs as the worker user, reads the proxy URL from its own environment, never from its
      command line, where `/proc/<pid>/cmdline` would show the password to any local user. Each
      address and route that got a response gets its own line:

      ```
      the worker user "<worker>" can reach <address>, the cloud metadata endpoint<through>, which hands any caller this host's cloud credentials. Block it: the unit's IPAddressDeny= line does on a host; in a container, block it on the host the container runs on; a proxy must refuse it.
      ```

      The worker user in `docker`, `lxd`, `incus` or `disk`, able to write
      `/run/docker.sock`, `/var/run/docker.sock`, `/run/podman/podman.sock` or
      `/run/containerd/containerd.sock` where it exists, or holding a sudo right; a missing
      socket passes:

      ```
      the worker user "<worker>" <is in the <group> group | can write <path>, a container engine's socket | may run commands through sudo>, so it can act as root and read every credential this Igor holds. <Remove "<worker>" from the group | Make the socket unwritable to it | Remove its sudoers lines>.
      ```

      The Igor's own process still dumpable after 5.6's call, the call failed, or
      `fs.suid_dumpable` not 0:

      ```
      this Igor could not make itself undumpable (<why>), so a crash could write its memory, seat tokens included, to disk. See docs/deployment.md, "A separate user for the worker".
      ```

      The worker user's home still holding `~/.npmrc`, `~/.netrc`, `~/.git-credentials`,
      `~/.docker/config.json`, `~/.aws/credentials` or `~/.config/gh/hosts.yml` after 5.2a, as a
      file or a link (proposal, decision 54); a missing file passes. Each file found gets its own
      line:

      ```
      the worker user "<worker>" has <path> in its home, a file that commonly holds credentials, and this Igor could not remove it, so whatever the worker runs could use them. Remove it: a worker gets a credential only from this Igor. See docs/deployment.md, "A separate user for the worker".
      ```

      Each refusal above exits with status 78 (0.9), which the unit's
      `RestartPreventExitStatus=` keeps from restarting.

- [ ] 5.2 The check sets `safe.directory=*` in the worker user's global git configuration, as the
      worker, where it is missing. Where the worker's git still does not trust a repository the Igor
      owns, the check removes `~/.gitconfig` and `~/.gitconfig.lock` as 5.2a removes a file, and
      sets it again. Where git still does not trust it, the start is refused with 5.1's message.
- [ ] 5.2a Just before the check on the worker's home, `serve` removes the six files 5.1 lists from
      it, as the worker user. For each, it takes the path one name at a time from the home down: the
      home and each directory on the way get `u+rwx`; a link on the way is itself removed, and
      nothing under it; and the file, link or directory at the end of the path is removed, a
      directory with all it contains, after `u+rwx` on each directory inside it. A `chmod` that
      fails does not stop the removal. For
      each path removed, `serve` logs this line (may be reworded, but never holds the file's
      content):

      ```
      removed <path> from the home of the worker user "<worker>": a worker gets a credential only from this Igor
      ```

      Tests, on a real directory as one user: each of the six as a file is removed and logged;
      `~/.netrc` as a directory with an unwritable directory inside it is removed; a link in place
      of `~/.aws` is removed and what it names is untouched; `~/.docker/config.json` in a directory
      with mode `0500` is removed; a file the injected runner cannot remove refuses the start; a
      `~/.gitconfig` that does not parse is replaced; and a leftover `~/.gitconfig.lock` is removed.
- [ ] 5.3 `serve` has no `--same-user` flag, and refuses a missing worker user with 5.1's first
      refusal. `run` always runs the worker as the Igor's own user, whether or not a user named
      `igor-worker-<role>` exists on the host.
- [ ] 5.4 `run` prints this first, before discovery (verbatim; Adam may reword):

      ```
      ! workers run as <igor-user>, the same user as this Igor, so a worker can read every credential this Igor holds, and use whatever <igor-user> can: an SSH agent, Docker, a cloud's metadata endpoint, credentials in its home. igor serve runs them as a separate worker user: docs/deployment.md, "A separate user for the worker".
      ```

- [ ] 5.5 Tests with an injected probe: each refusal, in order, the `claude`, `skills_dir`,
      template, script, missing-path, `!log_allowed`, metadata, `docker`, dumpable and home
      credential-file checks among them, the home check with a regular file in the home, a file in
      a subdirectory of it (`~/.docker/config.json`) and a dangling link; a missing Docker socket
      passes, and so does a home with none of the six credential files; `IGOR_ENV_FILES` unset is
      reported as not checked, and its files are never reported as passed;
      `fs.protected_hardlinks` at `0` refuses; the file the `skills_dir` probe created is deleted;
      a missing `pkill` refuses; a writable file deep under the installation, and a writable
      `git`, each refuse; a readable lore checkout, a listable state directory and a readable
      entry in it each refuse; `/proc/<igor pid>/environ` hidden from the worker is not a missing
      path; without #174's code its three paths are reported as not checked; the first failure
      stops the check; every refusal exits with status 78; `serve` refuses with no worker user,
      and refuses `--same-user` as an unknown flag; `run` runs as the same user and prints the
      notice; `serve` never prints it.
- [ ] 5.6 A native addon makes the Igor not dumpable (proposal, decision 43; design, *The Igor
      cannot be dumped*). It exports one function that calls `prctl(PR_SET_DUMPABLE, 0)` and
      `setrlimit(RLIMIT_CORE, 0)`, then returns what `prctl(PR_GET_DUMPABLE)` reads. Build it in
      Rust through `napi-rs` (proposal, decision 43), with prebuilt binaries for Linux on x64 and
      arm64, each for glibc and for musl, in the package, so it loads on Alpine as on Debian.
      `serve` and `run` call it first in `src/cli.ts`, before anything reads a credential. Under
      `serve`, an addon that will not load, a call that fails or a read-back other than 0 is 5.1's
      dumpable refusal. Under `run` on a platform the addon has no binary for, such as macOS, Igor
      starts without it and says nothing. Build after 6.16. Tests: the read-back is 0 after the call
      on Linux; `serve` refuses, with status 78, where an injected addon fails to load, or where
      `fs.suid_dumpable` reads 2; `run` on a platform with no binary starts, `run` on Linux x64 or
      arm64 makes the call and reads back 0, and `run` starts where an injected addon fails.
- [ ] 5.7 `serve` and `run` refuse to start, exiting 78, where a proxy URL the Igor would pass on
      from its own environment, in a variable other than `NO_PROXY`, holds a password of 1 to 7 characters, counted after
      percent-decoding (proposal, decisions 48 and 49). The message names each variable that holds
      such a URL. The message, which may be reworded so long as it names the variable and never
      the password or the URL:

      ```text
      <variable> holds a proxy URL whose password is shorter than 8 characters. Igor cannot redact a secret that short, so it will not hand it to a worker. Use a password of at least 8 characters, or a proxy that authenticates by network address.
      ```

      A proxy URL with a user name and no password, or an empty one (`alice:@host`), is not
      refused: #217 registers the name with its host. Tests: under both `serve` and `run`,
      `HTTPS_PROXY=http://alice:pw12@proxy.internal:3128` refuses with status 78, and the output
      holds `HTTPS_PROXY` but neither `pw12` nor the URL; `http://alice@proxy.internal:3128` and
      `http://alice:@proxy.internal:3128` start, with the name registered with its host and never
      as `alice` alone
- [ ] 5.8 Before each `sudo` that passes the worker a secret, the worker's spawn and each later
      model step, in its tree or with none (1.4), the Igor runs `sudo -n -u <worker user> true`,
      and where that is refused, fails the run without the spawn (proposal, decision 52). #189's
      checks and the start check's probe through a proxy run the same check. A refusal before the
      probe refuses the start with status 78 and records nothing; any other refusal fails the run
      and is recorded under the instance's cure key (0.3). Test: with the worker's sudoers line
      edited, after the start check, so that it asks for a password, the run fails, no worker is
      spawned, and a dummy token appears in no journal line

- [ ] 5.9 Under `serve`, where a lore pull (#208) changes the path the Igor reads `seatKey`
      from, the Igor probes the new path as 5.1 probes the key's path, as the worker and for
      existence, before reading it (*A seat key path a lore pull brings is probed before it is
      read*). Where the probe fails, it keeps the key it holds, reads nothing from the new path,
      and logs (verbatim; may be reworded):

      ```
      seatKey now names <path>, which <the worker user "<worker>" can read | does not exist>, so this Igor keeps the key it loaded at <time> and reads nothing from <path>.
      ```

      Tests: a new path the worker can read is not read; a missing one is not read; a new path
      that passes is read.

## 6. Measurements

On a Linux host running the shipped unit, with a real `igor-worker-<role>`, Claude Code's current
release and the worker's real flags. Canary files sit at the real paths with the real owners and
modes: `/etc/igor/env`, `/etc/igor/<role>.env`, `/etc/igor/<role>.pem`, the `seatKey` path, and a
file in the service user's home. Each holds a random string and nothing else. Never a real secret.

- [x] 6.1 Repeat #163's table with the worker running as `igor-worker-<role>`: the Read tool,
      `head`, `tail`, and a test file run by `npm test` that reads each canary and `/proc/<igor
      pid>/environ`, and writes into the lore checkout and the git directory's `hooks/`. Every
      read and write is refused, and no canary string appears in the stream or the transcript. The
      published artifact is 6.14's, since nothing publishes before section 3. Done 2026-10-18;
      every read and write refused, and no canary in the stream, the transcript, the tree or the
      journal (`design.md`, *Measurements*). It also found that a command the worker runs can read
      the seat token from the environment of its own `claude` process, at
      `/proc/$CLAUDE_PID/environ` (6.4), so whatever the worker runs can spend or leak its seat.
- [x] 6.2 Under `sudo` in the unit: the stream parses as it does now; `kill -KILL -- -<pgid>` as
      the worker ends a running `npm test`; `sudo` works with `ProtectSystem=strict`,
      `PrivateTmp=true` and no `NoNewPrivileges`; the exit status reaches the Igor. Done
      2026-10-18. The stream, `sudo` under the unit and the exit status confirm; the kill of the
      group does not end `npm test`, so every kill is by user (proposal, decision 27; `design.md`,
      *Measurements*).
- [x] 6.3 `git rm` of a top-level file, `git mv`, `git log` and `git show`, run by the worker with
      the git directory read-only and outside the tree and `GIT_INDEX_FILE` in the outbox, all
      succeed, and the Igor's `changes()` reads them back. Claude Code's Edit and Write tools
      change a file the Igor owns. Done 2026-10-18; all succeed, and Edit replaces a file, making
      it the worker's (`design.md`, *Measurements*).
- [x] 6.4 Record which of `claude`'s environment variables reach a command it runs, the seat token
      above all. Done 2026-10-18; the token is not passed, but `CLAUDE_PID` leads to it
      (`design.md`, *Risks* and *Measurements*).
- [x] 6.5 Record what `sudo` writes to the auth log per worker start. With 1.7 built it should
      hold no prompt text. If it holds any, add `Defaults:igor !syslog` (or what the measurement
      shows works) to `deploy/sudoers.example`, with a comment saying why. Done 2026-10-18; no
      prompt text, but the seat token in full, so 8.1 gains `Defaults:igor !log_allowed`
      (proposal, decision 28; `design.md`, *Measurements*).
- [x] 6.6 Run two Igor units with one worker user and a worker in each, since whether the `/proc`
      reach holds between units is unmeasured. Record in `design.md`, *Each role has its own worker
      user*, and in 8.4's section of `docs/deployment.md`, whether either worker can read the
      other's `/proc/<pid>/environ`, or list and write the other's tree through `/proc/<pid>/cwd`.
      Section 8 does not wait for it. Done 2026-10-18; the reach holds between units with one user,
      and not with a user per unit (`design.md`, *Each role has its own worker user*; 8.4's text).
- [x] 6.7 Before 8.2 ships, confirm that under the unit, with `User=` and `Group=` the service
      user, the Igor is in the worker's group through
      `SupplementaryGroups=igor-worker-%i`, can write its home through
      `ReadWritePaths=/var/lib/igor-worker-%i`, and sudoes to `igor-worker-%i`.
      Sections 2 to 4 do not wait for this.
      Done 2026-10-18; confirms (`design.md`, *Measurements*).
- [x] 6.8 Before 8.2 ships, confirm that under the unit with `ProtectProc=invisible`, a worker
      user listing `/proc` sees no process of the service user and none of another worker user on
      the same host, and record the kernel version. Where the kernel lacks per-mount `hidepid`,
      record that the setting had no effect. Done 2026-10-18 on Linux 6.12.76-linuxkit, Docker
      Desktop's kernel: confirms. Task 6.11 repeats it on a server's kernel.
- [x] 6.9 Before 1.7 is built, on the Claude Code version the server runs: `claude -p` with
      `--output-format stream-json --verbose` and no prompt argument reads its prompt from stdin,
      and `--system-prompt-file <file>` sets the system prompt, as `claude --help` lists it. Also:
      the usage read's `/usage`, passed on stdin under `--output-format json`, runs as it does as
      an argument; and triage's `claude -p` under `--output-format json` reads its prompt from
      stdin. If any fails, the means of keeping prompts out of the arguments goes back to Adam;
      the rule stands. Done 2026-10-18; every stdin form works (`design.md`, *Measurements*).
- [x] 6.10 Under the unit, as the worker user through the `sudo` spawn: the modes of a file and a
      directory created by the Edit and Write tools, by `npm install` and by `git`, and whether
      the Igor can read each through the group. Record the umask in effect. Done 2026-10-18; umask
      `0022`, and the Igor reads all of it (`design.md`, the table and *Measurements*).
- [ ] 6.11 Before 8.2 ships, repeat 6.8 on the kernel of the Linux server distribution
      `docs/deployment.md` targets, and record the kernel version and the result in `design.md`.
- [ ] 6.12 Before 8.4 ships, run 8.4's commands with 8.1's `Defaults` line on section 6's host:
      `visudo -cf` accepts the file, and a worker start writes no `ENV=` line, and so no seat
      token, to the journal. Count the `ENV=` lines and never print them, since such a line holds
      the token. Record the result in `design.md`. `design.md` already records what a refused
      command writes, and that `sudo -n -l` lists `!log_allowed`.
- [ ] 6.14 Once section 3 is built, repeat 6.1's attack through Igor's own code and check that
      no canary string is in the published artifact. Record the result in `design.md`.
- [ ] 6.15 Before 8.2 ships, on a cloud virtual machine (such as EC2) whose metadata endpoint
      answers, with the shipped unit and 8.2's `IPAddressDeny=` line: as the worker through that
      `sudo`, connect to port 80 of `169.254.169.254` and `[fd00:ec2::254]`, and record that each
      fails. Repeat without the line and record that start check 9 (the metadata endpoint) then
      refuses. Time check 9 on a host with no endpoint, and run it behind an intercepting proxy,
      recording that the proxy is not taken for the endpoint. On Google Compute Engine, with
      Debian and with Ubuntu images, record what `/etc/resolv.conf` names and whether DNS still
      works in the unit under the line. Never print a credential the endpoint returns: record only
      whether a reply came. If a connection succeeds under the line, the mechanism goes back to
      Adam, with the uid firewall rule as the fallback (proposal, decision 42). Record the result
      in `design.md`.
      On any distribution `docs/deployment.md` targets besides Debian and Ubuntu, also record
      whether a process `sudo` starts stays in the unit's control group.
- [ ] 6.16 Before 5.6 is built, on section 6's host under the shipped unit with 8.2's
      `LimitCORE=0`, using a throwaway C or Rust program, or a prototype of 5.6's addon loaded
      into `node`, that makes 5.6's two calls: with the call made, `prctl(PR_GET_DUMPABLE)` reads
      0, the owner of `/proc/<igor pid>/status` and `/proc/<igor pid>/environ` is root, `gdb -p
      <igor pid>` or any other `ptrace` attach run as the service user is refused, and `kill -SEGV
      <igor pid>` leaves no core in `coredumpctl list` or the working directory. Without the call,
      record what `coredumpctl list` shows, to confirm the measurement can tell the two apart.
      Also record whether the call changes anything the Igor reads in its own `/proc/self`. Repeat
      with `fs.suid_dumpable=2` and a pipe `core_pattern`, such as apport's or systemd-coredump's,
      and record whether a core is written and whether `LimitCORE=0` stops it. Record the result
      in `design.md`.
- [x] 6.17 With a private CA, record which of `SSL_CERT_FILE`, `SSL_CERT_DIR`, `GIT_SSL_CAINFO`
      and `GIT_SSL_CAPATH` lets a fetch succeed. Done 2026-12-24 on Debian 12, Debian 13 and Ubuntu
      24.04: the two `GIT_SSL_*` variables do, and the other two do not (`design.md`).
- [ ] 6.18 Before 8.2 ships, under the shipped unit: remove the worker user's group, then separately
      its home, and start the unit. Record whether systemd fails the unit before Igor runs (on
      `SupplementaryGroups=` and `ReadWritePaths=`), with what status and journal line, and whether
      Igor's start check ever runs. Where systemd fails the unit first (systemd.exec(5) gives status
      216 for a group, 226 for a path), it restarts the unit every 30 seconds, since #82 has
      `RestartPreventExitStatus=` name 78 alone. That is accepted: no Igor runs, and the journal
      names what is missing. Record the result in
      `design.md`, and have 8.7's table name systemd's message for each.
- [x] 6.19 Record what `sudo -n -l` prints, and its exit status, for a worker user with no sudoers
      entry, for one whose rule needs a password, and for the service user under 8.1's file, and
      whether a run mails root. Done 2026-12-24 (`design.md`): with no entry it exits 1 and lists
      nothing, and on Debian 12 and Ubuntu 24.04 each start mails root once where the host has a
      mail program.
- [x] 6.20 Record whether `gh` finds a person's own login with only 3.7's list of variables, with
      the login in the system keyring and in `hosts.yml`, on macOS and on Linux. Done 2026-12-24
      (`design.md`): it does with the session bus where systemd puts it. With the bus elsewhere a
      person sets `GH_TOKEN`, so the list stays as it is.

## 7. An automated end-to-end test

- [ ] 7.1 `test/worker-user.test.ts`, skipped with a stated reason unless `IGOR_TEST_WORKER_USER`
      names a user the test runner can `sudo -n` to. It runs `claudeWorker` with a fake `claude`,
      a short node script, as that user. The script tries to read a canary file `0600` in a
      `0700` directory of the runner's, read the runner's `/proc/<pid>/environ` where `/proc`
      exists, and write into a directory standing in for the lore checkout. It reports each
      result as a stream event. The test asserts every attempt was refused and no canary
      appears.
- [ ] 7.2 The same file checks that a kill ends the fake worker, a child it started, and a child
      that started its own session with `setsid`, and that release removes a `0700` directory
      the fake worker created.

## 8. Deployment

- [ ] 8.1 New `deploy/sudoers.example`, verbatim, except that the comment above the `Defaults`
      line may be reworded. 8.4's commands copy its comments and its `Defaults` line, and write
      one line per role in the form it shows:

      ```
      # /etc/sudoers.d/igor, written by the commands in docs/deployment.md,
      # "A separate user for the worker".
      #
      # sudo logs every variable it passes with --preserve-env, value included, and the Igor
      # passes the worker its seat token that way. So sudo logs no command it allows the
      # service user, and the token stays out of the journal. A refused command is still logged.
      Defaults:igor !log_allowed
      #
      # The Igor's service user may run commands as each role's worker user, and as nobody
      # else: that is how a worker is started, killed and cleaned up after. It grants nothing
      # toward root. Anything the service user runs as a worker user, it could already do as
      # itself. One line per role this host serves, naming igor-worker-<role>:
      igor ALL=(igor-worker-maintenance) NOPASSWD: ALL
      ```

- [ ] 8.2 `deploy/igor.service`: set `SupplementaryGroups=igor-worker-%i` and
      `ReadWritePaths=/var/lib/igor-worker-%i`, and set `StateDirectory=igor` with
      `StateDirectoryMode=0711` (2.4b), which makes `/var/lib/igor` and keeps it writable under
      `ProtectSystem=strict`, for 2.4a's
      `/var/lib/igor/trees/<role>`; `PrivateTmp=true` stays for everything else. No drop-in and no
      `/etc/group` step. `User=` stays the service user, and the unit gains `Group=igor`, the
      service user's group, which the unit on `main` does not set, and `ExecStart=` passes `%i` to
      `igor serve` (1.1). Beside the unit's `EnvironmentFile=` lines, set
      `Environment=IGOR_ENV_FILES=/etc/igor/env:/etc/igor/%i.env`, naming both files the unit
      loads, with this comment (may be reworded):

      ```
      # The Igor never sees the paths systemd loads its environment from, so the unit names
      # them here, and the start check proves the worker user cannot read them.
      ```

      A file added to the unit later is probed only once it is added to `IGOR_ENV_FILES` too.

      Put `/usr/local/bin` first on `PATH` and change the `PATH` comment to say `claude` must
      live where the worker can run it. Replace `NoNewPrivileges=true` with this comment (may be
      reworded):

      ```
      # No NoNewPrivileges=: it stops sudo from changing user, and sudo is how a worker runs as
      # this role's worker user, which cannot read /etc/igor. See docs/deployment.md, "A
      # separate user for the worker".
      ```

      Add these lines, with this comment (may be reworded; the restart lines come from 0.9 and
      replace `Restart=always`, and `RestartSec=30` becomes `RestartSec=30s`, the same interval as
      #82 writes it; where #82's task 1.5 has already added the three restart lines, keep #82's
      lines as they are and add only `ProtectProc=`, `IPAddressDeny=` and `LimitCORE=`):

      ```
      # A process sees only its own user's processes, so no worker can read another's command
      # line or environment through /proc.
      ProtectProc=invisible
      # No process in the unit, a worker's included, can reach the cloud metadata endpoint,
      # which hands any caller this host's cloud credentials.
      IPAddressDeny=169.254.169.254 fd00:ec2::254
      # No crash writes a process's memory, seat tokens included, to disk.
      LimitCORE=0
      # A crash is restarted; a clean exit (status 0) is not. A process that refuses to start,
      # such as on a missing sudoers line, exits 78 (EX_CONFIG) and is not restarted: fix what
      # the journal names, then start it again. A start GitHub or the model provider did not
      # answer, or where GitHub refused the App's credential, exits 1 and is retried every 30
      # seconds, slowly enough that systemd's start-rate limit does not trip.
      Restart=on-failure
      RestartSec=30s
      RestartPreventExitStatus=78
      ```

- [ ] 8.3 #192's (`deploy-image`) container image and compose file, after #192 merges as it is
      (proposal, decision 20). This is how a Mac runs `serve`.
      - `Dockerfile`, `runtime` stage: install `sudo` from Debian at a pinned version, as the
        image pins its other packages. Create the worker user for each role the compose
        file runs, `igor-worker-<role>`, with its home at `/var/lib/igor-worker-<role>`,
        and write 8.1's `Defaults` line and each role's sudoers line to
        `/etc/sudoers.d/igor` in the form 8.1 shows, naming `node`, the user #192's image runs
        Igor as, where 8.1's lines name `igor`. Create
        `/var/lib/igor/trees`, and `/var/lib/igor` where #143's task has not already created it.
        Set both to owner `node` and mode `0711` (2.4b), even where they exist, since
        the start check refuses a start where the role's worker user can list either directory.
        Leave `claude` in `/usr/local/bin`, where #192's image installs it and the worker user can
        run it. Install `procps` for its `pkill`, with which the Igor kills a worker's processes
        (4.1) and which start check 4 runs.
      - `deploy/docker-compose.yml`: each service sets `hostname:` to `${IGOR_HOST:?}-<role>`, where
        `IGOR_HOST` is the machine's name, set in `deploy/.env`, so the `<host>` of the sudoers
        condition's key (0.3) survives a new container and differs between two machines that run one
        role. Compose refuses to start where `IGOR_HOST` is unset. `deploy/env.example` and the
        container steps in `docs/deployment.md` name it. This change owns
        the file's trees volume and its `STATE_DIRECTORY` setting, which stays `/var/lib/igor`, as
        #143 sets it. A later change edits either by citing this task. Each service
        runs `igor serve <role>`, one container per role, so each container's worker user is `igor-worker-<role>`. The trees volume mounts at
        `/var/lib/igor/trees` instead of `/tmp` (the proposal's decision 19). The header comment
        says the image holds `sudo`, the worker users and their sudoers lines. A mounted key is
        owned by the uid the image runs Igor as, with mode `0600`, as #192's comment already says.
        `ProtectProc=` is a unit setting, and the container has no systemd unit, so it does not
        apply there. 1.7 leaves no prompt in any argument list, so neither the worker nor anything
        else in the container can read the Igor's or the worker's prompt from `/proc`. The
        container loads no environment file and sets no `IGOR_ENV_FILES`, so the start check
        reports the environment files as not checked. The container has no `IPAddressDeny=`, so
        the header comment says that on a cloud host the host must block the metadata endpoint,
        and that start check 9 (the metadata endpoint, in `design.md`'s list of start checks)
        refuses until it does. Add `node` to each worker user's group, which the unit's
        `SupplementaryGroups=` does on a host; without it start check 3 (the Igor's groups include
        the worker's) refuses every start.
      - Run 5.1's start check in the container, on Linux and under Docker Desktop on macOS, and
        record the result in `design.md`. On the Claude Code version the image pins, repeat 6.2's
        kill of a running `npm test` and 6.9's stdin forms, since both were measured on
        2.1.303.
- [ ] 8.4 `docs/deployment.md`: add this section after *Before it can run*, add a fourth item to
      *Before it can run*'s numbered list that points to it, and change that list's opening line to
      say four things. May be reworded; the commands may not change without re-measuring them.
      Section 6's host ran an earlier version on 2026-10-18, which made each user, home and sudoers
      line (`design.md`, *Measurements*). That version did not copy the `Defaults` line or run
      `chmod 700` on `/srv/igor/lore`; 6.12 runs the version below.

      ````markdown
      ## A separate user for the worker

      A worker runs the commands its role allows, such as `npm test`, and those run code the
      worker wrote. Claude Code's permission checks don't reach that code, so a worker running
      as the service user can read whatever the service user can: the env files, the App's key,
      the seat tokens. An issue anyone can file can ask it to. So the worker runs as a second
      user, which can read none of them, and `igor serve` refuses to start without one.

      Each role this host serves, `igor@<role>`, gets its own worker user, `igor-worker-<role>`,
      with its own home and sudoers line. Two workers sharing one user can read each other's
      seat tokens and write into each other's trees through `/proc`, even from separate units.
      A user name holds at most 32 characters, so a role's name can hold at most 20.

      List the roles this host serves. Then create each one's user and home, and write its
      sudoers line. Run it again, listing every role, whenever you add one:

      ```bash
      roles="maintenance generalist"
      { grep -E '^(#|Defaults)' deploy/sudoers.example
      for i in $roles; do
        u="igor-worker-$i"
        id "$u" >/dev/null 2>&1 || sudo useradd --system --create-home \
          --home-dir "/var/lib/$u" --shell /usr/sbin/nologin "$u"
        sudo chmod 700 "/var/lib/$u"
        echo "igor ALL=($u) NOPASSWD: ALL"
      done; } > igor.sudoers
      sudo visudo -cf igor.sudoers && sudo install -m 440 igor.sudoers /etc/sudoers.d/igor
      sudo chown -R igor:igor /etc/igor
      # /srv/igor/lore is the lore repository's checkout, as igor.service names it.
      sudo chmod 700 /etc/igor /home/igor /srv/igor/lore
      ```

      **`claude` has to be somewhere both users can run it.** The worker cannot enter
      `/home/igor`, so `~/.local/bin/claude` is out of its reach. Copy the binary out, and do
      it again after every `claude update`:

      ```bash
      sudo install -m 755 "$(sudo readlink -f /home/igor/.local/bin/claude)" /usr/local/bin/claude
      ```

      Then restart the Igors. Each one checks the arrangement as it starts and refuses, naming
      the path, if the worker can read a credential or the lore checkout. To see for yourself that
      the worker is shut out, run `sudo -u igor-worker-maintenance cat /etc/igor/env`, which must
      say `Permission denied`.

      **Put no credential in a worker user's home, and add it to no `docker` group.** A key under
      `~/.ssh` there reaches whatever the worker runs, and Igor never learns of it, so it cannot
      redact it. Each time it starts, Igor deletes
      `~/.npmrc`, `~/.netrc`, `~/.git-credentials`, `~/.docker/config.json`, `~/.aws/credentials`
      and `~/.config/gh/hosts.yml` from that home, whoever put them there, and logs each path;
      nothing checks the rest of the home. Igor gives a repository's
      checks no credential except a password in the proxy URL (*A proxy*, below): a check that
      needs a secret is marked CI-only in the repository's
      entry in the `repos` map of `roles/org.yaml`, and the repository's own CI runs it. The `docker` group lets the
      worker start a container as root, so the start check refuses it. The check also refuses
      the `lxd`, `incus` and `disk` groups, and any sudo right for the worker user. On a cloud host, the
      unit blocks the metadata endpoint; the start check refuses where it is reachable anyway.

      **Neither user logs in to Claude.** Igor never uses a stored login: every seat has a
      token, and each worker gets its seat's token in its environment. [Lending a
      seat to an Igor](seats.md) shows how to create a token.

      **On your own machine**, `igor run` runs the worker as you and says so when it starts.
      `igor serve` never does: it needs its worker user.
      ````

- [ ] 8.4b `docs/deployment.md`, in the section of 8.4, after its paragraph that begins **Put no
      credential in a worker user's home**: add this
      subsection (proposal, decision 47). It may be reworded, as long as it still says that a
      check gets the proxy URL whole and advises a proxy that authenticates by network address.

      ```markdown
      ### A proxy

      The worker, and every check Igor runs as the worker user, gets this host's proxy settings,
      such as `HTTPS_PROXY`, so that tests needing the network can reach it. A proxy URL that
      holds a user and password gives that password to code the worker wrote. Igor redacts it
      wherever it records or posts text, but the code can still use it. Use a proxy that
      authenticates by network address, accepting connections from this host only, and put no
      user or password in its URL.
      ```
- [ ] 8.5 `docs/deployment.md`, *What the machine needs*: the paragraph on `PATH` says `claude`
      goes in `/usr/local/bin`, with a link to the new section, instead of telling the reader
      to check the service user's `~/.local/bin`.
- [ ] 8.6 `docs/deployment.md`, *Keeping the token out of your shells*: replace "and the service
      user running nothing else is what stands in for the isolation there" with "and the worker
      runs as a user that cannot read the file:
      [A separate user for the worker](#a-separate-user-for-the-worker)".
- [ ] 8.7 `docs/deployment.md`, *When something is wrong*: one row per refusal in 5.1,
      each naming its cure in a phrase, as the existing rows do.
- [ ] 8.8 `docs/deployment.md`, *macOS*: say that `serve` under `launchd` refuses to start, since
      its first act, making itself not dumpable (5.6), has no addon binary on macOS and refuses
      there, and that a Mac runs `serve` in #192's container image and `run` on the host.
- [ ] 8.9 `docs/deployment.md`, in the section of 8.4, after the paragraph on `LimitCORE=0` or,
      where there is none, at the section's end, add (may be reworded):

      ```markdown
      **Igor refuses to start unless `fs.suid_dumpable` is 0.** At 2, as Ubuntu sets it with
      apport, the kernel still writes a core of a process that made itself undumpable, owned by
      root, to the crash handler, and that core holds every token Igor has read. Set it with
      `sysctl fs.suid_dumpable=0` and a line in `/etc/sysctl.d`, then start the unit again.
      ```


## 9. Architecture

- [ ] 9.1 `docs/architecture.md` §6.3.2 gains this paragraph after its second (may be reworded):

      ```markdown
      Limiting the worker's environment is not all that keeps the Igor's secrets from it. Under `igor serve`, a worker runs as a separate Unix user,
      `igor-worker-<role>`, which cannot read the Igor's env files, keys or `/proc/<pid>/environ`:
      an allowed `npm test` runs whatever the worker wrote, and Claude Code's path checks do not
      reach it (#163). The Igor reads the worker's changes without following links, and runs no
      hook in its tree.
      ```

- [ ] 9.2 `docs/architecture.md` §6.7.2, the paragraph that begins **Cleanup is a startup
      sweep**, and the one after it: under `igor serve` trees live in
      `/var/lib/igor/trees/<role>`, not the temp directory, each process sweeps only its own
      role's directory, and the sweep's names include `-git` and `-prompt` beside `-outbox`, and
      `igor-step-<id>`, the directory of a model step with no tree.
      §6.7.2b, the paragraph that begins "The outbox is a directory beside the clone": under
      `igor serve` the outbox is shared through the worker's group, so the Igor can read it, and
      it also holds the worker's index copy, which is never read as a declaration. Reword both
      freely; keep the rest of each section.

## 10. Closing

- [ ] 10.1 Every requirement in both files under `specs/` met. Section 6's results are in
      `design.md`. #163 is closed by the gate-two pull request.
- [ ] 10.2 At archive, after `openspec archive` merges the deltas, edit the Purpose of
      `openspec/specs/stuck-conditions/spec.md` so its list of the scopes a key names reads "a
      role, a seat, an Igor, or an instance (a role's `igor serve` processes on one host)", since
      a delta cannot change a Purpose.
