## 0. Before building

- [ ] 0.1 Build after eight changes are built: `worker-user` (#175), `seat-files` (#171),
      `one-process-per-role` (#242), `stopped-scope-visible` (#82), `follow-the-two-gate-workflow`
      (#150), `directed-interaction` (#140), `redact-state-branch` (#217) and `deploy-image` (#192). This change uses #175's token helper for git children
      and its killing of every process owned by a worker's operating-system user, #171's seat files and read-cleared condition, #242's role lock
      and serving record, #82's exit statuses, #150's code that carries a run on after one of
      the run's model steps was ended for a removed seat (task 4.2), #140's
      answer-only runs, #217's credential redaction, and `tini`, the init program in #192's image that passes signals to `igor serve`

## 1. Fetching

Below, `<role>` is the role the process serves, and `<checkout>` is the lore checkout.

- [ ] 1.1 `igor serve` refuses to start where the lore checkout has no branch checked out or its
      branch has no upstream, where the upstream's remote is not `origin`, where that remote's
      URL is not a credential-free
      `https://github.com/` URL, or where the checkout's git config sets a routing key (*Git config that reroutes a fetch
      refuses the start* lists them). `origin` is the remote from which `repoFromCheckout` in
      `src/github.ts` reads the repository; the change `check-a-lore-repository` (#113) reads it
      from `origin` too, and need not be built first. Each refusal names the checkout and what is wrong, and
      names a key by its section and last part only (`url.*.insteadOf`). Check again
      before each git command in the checkout; where such a key has appeared, run none, count a
      due fetch as failed and a due read as failed for a local reason (task 3.4), and name the key the same way in each
      cycle report
- [ ] 1.2 Take the role's lock, which #242 builds, before the first fetch and before creating or
      changing the refs of task 1.3 or the worktree of task 2.1
- [ ] 1.3 Fetch once per poll interval of the configuration in force, or once per the interval
      `igor serve --poll` gives where that option is set, on a timer of the process's own.
      When the interval in use changes, the next fetch is due one new interval after the last fetch started. The command is:

      ```sh
      git -c core.hooksPath=/dev/null -c safe.directory=<checkout> fetch --no-auto-gc \
        --no-write-fetch-head --no-tags --no-recurse-submodules \
        https://github.com/<owner>/<repo>.git \
        +refs/heads/<branch>:refs/igor/lore/<role>/fetched
      ```

      `<owner>/<repo>` and `<branch>` come from the upstream of the checkout's branch. Run it
      with `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=/dev/null`, and leave out of its
      environment every `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>`, `GIT_CONFIG_VALUE_<n>` and
      `GIT_CONFIG_PARAMETERS` that `igor serve` was started with. The App's token reaches that
      command only through the credential helper `src/worktree.ts` sets, whose own
      `GIT_CONFIG_COUNT`, key and value entries, numbered from 0, are then the only such entries
      the fetch has. `task-execution`'s *A git child gets a token only when it reaches a remote*
      (#175) has every git child that reaches a remote get its token the same way. Naming the URL, not the remote, updates no
      remote-tracking ref, and `--no-tags` keeps git from creating a tag
      ref beside the fetched commit, so processes share no ref. Test with a tagged commit that
      the fetch creates no tag ref. Run the fetch as a child process that never holds
      up the serving record's rewrite, and kill it if it still runs when the next fetch
      is due. Before the first lore read, kill it once it has run for the interval `--poll` gives
      or, without that option, the default poll interval
- [ ] 1.4 A failed fetch, one that failed on a git lock file or was killed included, is retried when the next
      fetch is due. It opens no condition, except the App credential's where GitHub refuses that
      credential. Each cycle report until a fetch succeeds gives the age
      of the process's last successful fetch, or "none since start"
- [ ] 1.5 `igor serve` installs its `SIGHUP` handler before it reads its configuration or makes a
      network call. `SIGHUP` triggers a fetch at once, and the signal ends nothing and interrupts
      no worker. `deploy/igor.service` gains this line, with this comment above it, which may be
      reworded:

      ```ini
      # `systemctl reload igor@<role>` makes the Igor fetch its lore repository now, instead of
      # within the next poll interval.
      ExecReload=/bin/kill -HUP $MAINPID
      ```
- [ ] 1.5a A `SIGHUP` that arrives while a fetch runs starts one more fetch as soon as that one ends,
      however many signals arrived meanwhile
- [x] 1.6 Measure how often git fails when the processes of four roles fetch into their own refs
      and check out their own worktrees of one repository at the same moment, and how long one fetch
      takes. The figures are in the Rationale entry *A failed fetch opens no condition* of
      `openspec/specs/lore-pull/decisions.md`
- [ ] 1.7 Test, with the shipped compose file and #192's image, the scenarios *Compose forces a
      fetch the same way* and *Compose still restarts a process that was made to fetch*. `kill` is
      run through `sh`, whose own `kill` it uses, because the image's base has no `kill` program
- [ ] 1.8 Pass `-c safe.directory=<checkout>` to every git command of tasks 1.3, 2.1 and 2.2, because
      #192's image sets `safe.directory` in the system-wide git configuration, which those commands
      do not read, and without it git refuses a checkout that another user owns. Any other git command in the checkout, such as the `rev-parse` that loads the
      configuration, reads that configuration, as the scenario *A git call in the lore checkout keeps
      the host's configuration* of `worker-user` (#175) requires. Test the option in a checkout owned by another user, and test under the shipped
      compose file that the image's user can write the checkout's `.git`, and under the shipped
      systemd unit that the service can write it too, with the `ReadWritePaths` that
      `worker-user` (#175) leaves in the unit
- [ ] 1.9 Tests: the scenarios of every requirement from *`igor serve` fetches its lore repository
      each poll interval* through *While a routing key is set the process starts no git command*,
      and of *A pull can be forced with SIGHUP*, *The shipped unit and compose file can send the
      signal* and *`igor run` reads the checkout as it finds it*

## 2. Reading one commit

- [ ] 2.1 Create or repair the process's own worktree at `.igor/worktrees/<role>` inside the lore
      checkout, with `git -c core.hooksPath=/dev/null worktree add --detach` and `git worktree
      repair .igor/worktrees/<role>`, naming that one path so that no other process's worktree is
      rewritten, with no system-wide or per-user git config, and append `.igor/` to
      `.git/info/exclude` where that line is missing. Never run `git worktree prune`: another
      process recreating its worktree leaves its directory missing for a moment, and a prune then
      would remove its entry
- [ ] 2.2 Before each cycle start's lore read, in the worktree, run `git -c
      core.hooksPath=/dev/null checkout --force --detach <commit>` and then `git clean -ffdx`,
      with no system-wide or per-user git config. After a refused read or a local fault, check
      out the `applied` commit again with the same two commands. Where that fails too, run the cycle on the
      configuration and lore entries of the last passing read, kept in memory, read nothing from
      the worktree, and try the checkout again at the next cycle start; each cycle start where it
      fails is a local fault toward task 3.4's count. A read of one file mid-cycle reads the
      worktree as it stands
- [ ] 2.3 Load the configuration, role files, seat files and lore entries from the
      worktree, with the loading code that exists today, given the worktree as its root. A
      relative path resolves against the directory holding `igor.config.yaml` in the lore
      checkout; where the result lies inside the checkout, read that path in the worktree, and
      where it lies outside, read that file
- [ ] 2.3a Extend the reading of the key file `seatKey` names. `seat-files` (#171) builds it: it
      reads the file at start and when `seatKey`'s path changes, and holds the key in memory. Make a
      changed path take effect only once the process applies the commit that changes it and the new
      path passes the probe of task 5.9 of `worker-user` (#175), which checks that no worker can
      read the file; where the probe fails, keep the held key. Load the new key before decrypting
      that commit's seat files
- [ ] 2.4 Each cycle report names the commit applied
- [ ] 2.4a Test that a worktree at `.igor/worktrees/<role>`, older than the age at which the sweep of
      abandoned worker trees reclaims one, survives a start. The sweep removes only directories
      named with the prefix of a worker's tree, so it needs no change
- [ ] 2.5 Tests: the scenarios of every requirement from *A process applies one lore commit at a
      time, whole* through *A stuck working tree is tried again at each cycle start*

## 3. Starting and applying

- [ ] 3.1 At start, fetch and read `fetched`; with no `applied` ref, the configuration holds the
      seats the fetched commit holds; with no `fetched` ref and a failed fetch, set it from the
      checkout's remote-tracking ref. Where the commit `fetched` names fails the startup checks and `applied` exists and passes,
      start on `applied` with `lore:config:<role>` open; with no `applied`, or an `applied` that fails
      too, refuse to start, naming the commits read. A first read that fails for a local reason
      exits with status 1, with no fallback. Judge `applied` with every seat file it holds, so
      that a removed seat cannot make the commit that held it fail, then leave out every seat
      task 4.1 leaves out, even where that leaves a role with no seat. Where GitHub does not answer the App
      check, the process exits with status 1, which the supervisor restarts, not with 78, the
      status of a refused start
- [ ] 3.1a Until the process has taken over its role, which `one-process-per-role` (#242, built
      before this change) specifies, write no condition row to the execution log, not even
      for a seat's `seat:<id>:decrypt`, move no `applied` ref, post no seat notice and create no notice record. Keep in memory
      what its reads would have written until then, and write it at the first cycle start as
      the serving process. A
      process that never takes over writes none of it. Tests: the scenarios of *A process
      records nothing until it serves its role* and *A process that starts serving writes what
      it held back*
- [ ] 3.1b While the process is stopped, as `role-process` (#242) defines it, make no lore read at a
      cycle start, and log nothing at a cycle but the one line #242 requires. Keep fetching.
      Tests: the scenarios of *A stopped process makes no lore read*
- [ ] 3.2 At start, report in the log each uncommitted change, and each local commit the
      `fetched` commit does not hold, as not applied, naming them
- [ ] 3.3 At the start of each cycle, read the commit `fetched` names, decrypting seat files as
      `seat-budget` says. A configuration that no longer declares the process's role, or lacks
      its role file, fails. Only a passing read opens or clears `seat:<id>:file`, `seats:filename`
      and `seat:<id>:decrypt`. By tasks 2.2 and 3.9b of `seat-files` (#171), a process also
      remembers which files it found malformed or undecryptable; only a passing read changes that. An App check GitHub does not answer, or whose credential GitHub
      refuses, neither passes nor refuses the read: `applied` stays where it is, and the cycle runs
      on the applied commit with no condition. A passing
      read moves `applied` to it. A refused read keeps the commit `applied` names, with the seats
      task 4.1 leaves out, and opens `lore:config:<role>` where it is not open. Its report
      names the commit, the check, and the file or, for the App check, whatever a start
      refused by that check would name (a repository, or two accounts),
      and quotes no value from a file, and its row in
      the execution log records the refused commit. A passing read clears it in two cases. One: the commit read is the
      refused one or descends from it (`git merge-base --is-ancestor <refused> <read>`). Two: the
      commit read is the process's fetched head, the fetch that brought it started after the
      process first knew the condition was open, and the head does not descend from the refused
      commit. Where the object store
      lacks the refused commit (`--is-ancestor` exits 128, not 1), count
      the commit as not in the fetched head's history once a fetch this process made has
      succeeded; until then, its absence clears nothing. A passing read of any other commit leaves it open. To judge when a fetch started,
      keep in memory whether each fetch began after the process first knew (at its own refusal,
      or at its first cycle start that reads the condition as open in the execution log), and never compare a
      clock with another server's
- [ ] 3.4 A read that fails while putting the commit in the worktree or reading a file from it
      (`worktree add` or `repair`, the forced checkout, the clean, or a read of a file that exists and cannot be read) is a local fault, whatever git's message says: run the cycle on `applied`, open or
      clear no `lore:config:<role>`, and read again at the next cycle start. A check on what was
      read, the check that each file the configuration needs exists included, is a refused
      commit. At the third local fault in a row, counted in memory from zero at each start, open
      `lore:read:<role>` naming the failed operation and the kind of fault, with no path outside
      the checkout and no text of git's error; the process's next cycle start that is not a
      local fault clears it
- [ ] 3.5 A worker's run holds the configuration and lore entries of the cycle that started it
      until it publishes or hands off, whatever later cycles apply, with two exceptions: a removed
      seat file (section 4), and a seat file that no longer lists the role once a cycle start
      applies it, after which `follow-the-two-gate-workflow` (#150, built before this change)
      refuses those of the run's later calls that it would otherwise admit together with the run
      each follows (a fix round, the read after it, an archive step, a pre-push step). This change
      builds nothing of that refusal;
      test that #150's seat gate reads the seat file of the commit the newest cycle start
      applied, not that of the run's own cycle
- [ ] 3.5a In `loadConfig` in `src/config.ts`, refuse a `destination` that does not resolve to the
      root of the git checkout holding the config file. Where a process reads a commit in its
      own worktree, `destination` still resolves against the lore checkout (task 2.3), so compare
      it with the lore checkout's root, not the worktree's. In
      `igor.config.example.yaml`, replace the two-line comment above `destination` with this one,
      which may be reworded:

      ```yaml
      # Where entries are written, relative to this config file. It must be the root of the
      # repository this file is in; any other path is refused.
      ```

      Tests: the scenarios of `lore-store`'s *The lore destination is configured and bounded*
- [ ] 3.5b Cap the number of workers run at once at the `workers` the process started with, until it
      restarts. While the applied commit's `workers` is higher, each cycle report says so, in these
      words, which may be reworded:

      ```text
      workers is now <new>, but this Igor started with <old> and runs at most that many at once until it is restarted.
      ```
- [ ] 3.6 Tests: the scenarios of every requirement from *`igor serve` starts on the newest commit
      that passes* through *`lore:read:<role>`'s report quotes nothing from the
      server*

## 4. Removed seat files

- [ ] 4.1 After each fetch, even mid-cycle, list every seat file that a commit since the
      applied one deleted, and every one that the fetched commit lacks, with these two commands, and apply each
      removal at once through `seat-budget`'s *A removed seat file always takes effect*, even where the fetched commit fails the startup checks:

      ```sh
      git log --no-renames -m --no-show-signature --diff-filter=D --name-only <applied>..<fetched> -- seats/
      git diff --no-renames --diff-filter=D --name-only <applied> <fetched> -- seats/
      ```

      The first lists a deletion made by any commit in the range, a merge's resolution included;
      `--no-renames` lists a renamed seat file as deleted. The second catches a file the fetched
      commit lacks where `fetched` does not descend from `applied`, as after a force-push. Both
      read the object store and decrypt nothing. Leave each such seat out of the configuration in
      force until a read that passes holds its file again, through later refused reads and
      restarts. The read of the `applied` commit that a start falls back to does not bring a seat back. A process with no `applied` ref removes nothing
- [ ] 4.2 Build the removal itself: drop the seat's token, except the copy that credential redaction
      (built by #217) keeps, start no model step or probe on the seat, kill each
      worker using the seat (its `claude -p` child and every process owned by the
      operating-system user that worker runs as), and hand off that worker's item, with the Igor
      process still running. A triage call, startup check or probe already running finishes. Take the seat from the set new
      workers draw on before ending the workers using it, so that no worker started during the
      removal receives its token. Where the ended worker belongs to an answer-only run
      (#140), post no handoff.
      Once a run's worker has done the item's work, the run may make more Claude calls, such as one that
      checks the work; these are not workers. Where the removal ends one of those calls, it does not by
      itself end the run or hand off the item. The run may make such a
      call again on another of the role's seats. In a run of #150's two-phase workflow, report such an
      ended call to `runItem` with the cause *seat file removed*, which #150's task 13.49 adds. #150's code
      then decides how the run goes on. Tests: the
      scenarios of `seat-budget`'s *A removed seat file always takes effect*, *A removed seat need
      not end a run whose worker is done*, *A removed seat leaves an answer-only run's mention waiting*
      and *A removed seat's token is dropped*
- [ ] 4.3 Tests: the scenarios of *A removed seat file applies as soon as a fetch brings it*, *A
      worker started during a removal does not keep the seat*, *A removed seat stays out until a
      passing read holds it* and *A seat removal holds across a restart*
- [ ] 4.4 Test that the commands list a seat file renamed in a commit, one deleted on a merged
      side branch, one deleted only in a merge commit's resolution, and one missing after a
      force-push to a commit that does not descend from `applied`

## 5. The seat notice

- [ ] 5.1 When a lore read passes, compare its commit's seat files with those of the commit the
      applied ref names, before moving the ref, path by path with git's rename detection off
      (`--no-renames`); a process with no applied ref compares nothing
- [ ] 5.2 Add to `src/state.ts` a create-only write: a Contents API `PUT` without a `sha`, which
      reports whether it created the file, found it existing, or failed otherwise, a lost answer included. `writeState`
      cannot serve, since it reads the current `sha` and sends it, so it overwrites. The new
      write passes its content and commit message through the credential redaction `writeState`
      and `appendRecord` apply. Before posting the notice, call on its text the redaction that
      `redact-state-branch` (#217) adds for every comment Igor posts; #217 comes before #171 in
      the build order, so it is built. Test against GitHub that a `PUT`
      without a `sha` on an existing file is refused
- [ ] 5.3 For each `seats/<seat-id>.yaml` changed or added, never one deleted, whose `<seat-id>` has
      a seat id's form, create `notices/seats/<seat-id>/<commit-id>.json`
      on the state branch with that write, the commit being the file's changing commit. It holds
      `{"startId": "<start id>"}`, the start id #242 has the process write in its serving record.
      Where the write finds the file existing, read it, and go on only where it holds this
      process's start id. After a post with no answer, list the comments where the notice goes and
      look for one by the App with the notice's text, made since the first try. Keep in memory
      which notices were posted. At each later passing lore read while the process runs, retry a write that failed for any
      reason but the file existing, a read of the file that failed, and a post not found to have
      landed.
      `openspec/specs/lore-pull/model/SeatNotice.tla` models these steps
- [ ] 5.4 Post on the merged pull request that brought the changing commit, found through GitHub's
      list of pull requests for a commit; where none, post a commit comment. Mention the owners
      named by two requirements, *A seat notice mentions the owner from before the change* and
      *An added seat file's notice mentions the owner it names*, including an owner
      whom `seat-budget`'s workflow already mentioned on that pull request. Leave out the owners
      that two requirements exclude: *A notice skips an owner who opened and pushed the change* and
      *A notice with no one to mention is not posted*. Read who made a push from
      GitHub's list of repository activities for the pull request's head repository, which gives
      each push's actor and the commits before and after it; where the App cannot read that list,
      as for a fork it is not installed on, or the list no longer holds the push, no owner is
      skipped for having pushed. The owner a removed file last named, which the
      notice of a file added back needs, is the `owner` in the newest
      commit before the changing one, on the branch's first-parent history, that holds the file. The notice reads as follows, and may be reworded:

      ```text
      @<owner>: this change to `seats/<seat-id>.yaml` has landed, and Igor now reads it.
      If you did not expect it, revoke your token at Anthropic.
      ```
- [ ] 5.5 Tests: the scenarios of every requirement from *Igor announces each applied seat-file
      change* through *A notice that may not have landed is posted again*. The
      test of *A rotated token is announced once* has the processes of three roles apply one
      commit and finds exactly one notice.

- [ ] 5.6 Add a GitHub workflow that runs TLC, the TLA+ model checker, as
      `.github/workflows/tla-probe-claim.yml` of `probe-claim` (#228) does. It checks
      `openspec/specs/lore-pull/model/SeatNotice.tla` twice, once with
      `SeatNotice.cfg`, which must pass, and once with `negative/RecordNotReadBack.cfg`, which must
      fail on `EveryChangeIsAnnounced`

## 6. Text elsewhere that says a lore change needs a person

- [ ] 6.1 Before archiving, replace this change's copy of `stuck-conditions`' *A fix the process
      does not reread takes effect at a start* with the requirement's text as
      `openspec/specs/stuck-conditions/spec.md` holds it at that time, and make again the two
      edits this change makes to it: the sentence on a fix to a file of the lore repository, and
      the steps of the scenario *A fix in the lore repository while the service runs*. In
      `openspec/specs/stuck-conditions/decisions.md`, rewrite the Rationale entry of *A fix the process does not reread takes effect at a
      start*, which says that nothing in Igor updates the server's lore checkout, to say that the
      process fetches and applies a lore fix itself
- [ ] 6.2 `docs/deployment.md` says how a merged lore change reaches a running Igor: the Igor
      fetches it within one poll interval, or at once after `systemctl reload igor@<role>` or `docker compose exec
      <service> sh -c 'kill -HUP 1'`, and applies it at its next cycle start. It says that a refused change shows as the condition `lore:config:<role>`, and a
      fault on the server's disk or worktree as `lore:read:<role>`. It says that the service's
      user must be able to write the lore checkout's `.git`, that local edits on the server are
      not applied by `igor serve`, and that `igor run`, `igor budget` and `igor doctor` on the
      server read the shared checkout, which Igor never updates, so a person pulls it before
      running any of them, even where a condition's report told them to run `igor doctor`. It says not to send the
      signal with `docker compose kill -s HUP`, because Docker then counts the container as stopped
      by a person and no longer starts it again after a crash. It says that a new key put in the
      file `seatKey` names is read only when the Igor restarts, and that a raised `workers`
      takes effect only then. Remove every sentence
      saying that a lore change reaches the server only once a person pulls it, or needs a
      restart; a change to the unit's environment file still needs a restart
- [ ] 6.3 Correct the text of `seat-files` (#171) that has the operator update the server's lore
      checkout and restart Igor after a seat file changes. In `docs/deployment.md`, the passages on
      rotating a lent seat, taking in a seat and removing one say instead that the running Igor picks
      the change up by itself: a removal within one poll interval of the merge, since it
      must stop spending at once, and any other change at the first cycle start after the fetch that
      brings it. `igor seat add` writes one pull request body for a new seat and one for a rotation.
      The first line below replaces the last sentence of the new seat's body, and the second
      replaces the last sentence of the rotation's body. Both may be reworded:

      ```
      Igor starts using the seat by itself soon after this is merged.
      Igor starts using the new token by itself soon after this is merged.
      ```

- [ ] 6.4 Before archiving, search the specs, decision records, docs and shipped templates,
      as main holds them at that time, for text that has a person pull or reset the lore checkout, has a restart apply a
      lore change, or has a lore file read only at start, and fix each hit. Fix two known
      places as well. The test that task 3.9 of `seat-files` (#171) adds writes the changed seat file
      straight into the checkout; have it bring the change by a fetched commit. The code comment at
      the top of `templates/seat-notice.yml` says `It posts nothing after a change lands.`; add after
      it this line, which may be reworded:

      ```
      # Igor itself posts a notice once a changed or added seat file has landed.
      ```

## 7. Closing out

- [ ] 7.1 `docs/architecture.md` §6.7 says that `igor serve` applies the lore repository's branch
      as fetched, never the server checkout's local edits
- [ ] 7.2 Archive this change with `openspec archive` once every requirement in its spec deltas
      holds. A task no requirement depends on may still be open then. Before archiving, file an
      issue for each open task, tick it though its work is not done, and write the issue's number
      beside it, so that the archived list says where the work went
