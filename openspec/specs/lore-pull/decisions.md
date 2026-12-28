# lore-pull: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A failed fetch opens no condition.**
  Processes that share a lore checkout could fail on each other's git locks. Such a failure is
  rare and gone at the next try, so it needs no condition and no retry of its own.
  Evidence: measured on 2026-12-28, four processes at the same moment each fetching into a ref of its own, with `--no-auto-gc`, `--no-write-fetch-head`, `--no-tags` and `--no-recurse-submodules`, and checking out a worktree of its own in one repository. No command failed in 1,000 rounds with git 2.39.5 on Linux, nor in 100 with git 2.56.0 on macOS. With all four worktrees deleted and created again in every round, no command failed on a lock, but on Linux some failed on a worktree that another process had half created. Those runs logged 35 such failures in 600 rounds, and no process failed in two rounds in a row. One fetch of a new commit of this repository from GitHub took 0.19 to 0.23 seconds in ten tries, https://github.com/adamstallard/igor/pull/208
- **Rationale: A fetch acts as the App and moves only its own fetched ref.**
  Skipping git's system-wide and per-user files is not enough to keep a fetch on the App's
  credential alone. git also takes configuration from the environment of the command, so a
  header, a proxy or a credential helper set in the environment `igor serve` was started with
  would reach the fetch unless the fetch's environment is cleared of it.
  Evidence: git's documentation of `GIT_CONFIG_COUNT` says "all environment pairs GIT_CONFIG_KEY_<n> and GIT_CONFIG_VALUE_<n> up to that number will be added to the process's runtime configuration", read on 2026-12-23, https://git-scm.com/docs/git-config
- **Rationale: The shipped unit and compose file can send the signal.**
  Where a container's main process is an init such as `tini` and not `igor`, a signal sent to the
  container reaches `igor serve` only if that init passes it on, which `tini` does. `docker compose
  kill -s HUP` delivers the signal too, but Docker marks a container signalled that way as stopped
  by a person, and `restart: unless-stopped` then leaves it down after its next crash. A signal sent
  from inside the container, with `docker compose exec`, leaves no such mark.
  Evidence: tini's README says "All Tini does is spawn a single child (Tini is meant to be run in a container), and wait for it to exit all the while reaping zombies and performing signal forwarding", read on 2026-12-23, https://github.com/krallin/tini
  Evidence: Docker's `killWithSignal` sets `HasBeenManuallyStopped` for every signal, in version 29.10.2, https://github.com/moby/moby/blob/d47b4722349508a1cdad9fe684a649feedec33de/daemon/kill.go#L96
  Evidence: measured on 2026-12-28 with Docker 29.10.2 and Compose 5.8.1, three runs of services with `init: true`, `restart: unless-stopped` and `stop_signal: SIGTERM`, each running a node process that handles `SIGHUP` and later exits with status 1. The handler ran after `docker compose kill -s HUP` and after `docker compose exec <service> sh -c 'kill -HUP 1'`. After the exit, Docker restarted the service signalled with `exec` and one never signalled in every run, and the one signalled with `kill` in none, https://github.com/adamstallard/igor/pull/208
- **Rationale: A seat notice goes where its change landed.**
  Igor keeps no record of which pull request brought which commit, so it asks
  GitHub, which can answer that for any commit.
  Evidence: GitHub's REST documentation of "List pull requests associated with a commit" says the endpoint "Lists the merged pull request that introduced the commit to the repository", read on 2026-12-23, https://docs.github.com/en/rest/commits/commits
- **Rationale: A notice's record names the process that created it.**
  The record is created by a write that sends no `sha`, the parameter naming the version of the
  file that a write replaces. GitHub requires the `sha` to update a file, so such a write can only
  create, and of the processes that apply one
  change, only one creates the record. A write that first read the file's
  version and sent it would succeed for every process, and each would post. The start id in the record lets the process
  whose create got no answer learn that the record is its own.
  Evidence: GitHub's REST documentation of "Create or update file contents" says of its `sha` parameter "Required if you are updating a file", read on 2026-12-23, https://docs.github.com/en/rest/repos/contents
- **Rationale: A notice skips an owner who opened and pushed the change.**
  Whether an owner made the push is read from GitHub's list of a repository's activities, which
  gives each push's actor with the commits before and after it. The list belongs to the repository that holds the pull
  request's source branch. Where that is a fork the App is not installed on, Igor cannot read the
  list, and *Where Igor cannot learn who pushed, the owner is mentioned* then applies.
  Evidence: GitHub's REST documentation of "List repository activities" says the endpoint "Lists a detailed history of changes to a repository, such as pushes, merges, force pushes, and branch changes", read on 2026-12-23, https://docs.github.com/en/rest/repos/repos
