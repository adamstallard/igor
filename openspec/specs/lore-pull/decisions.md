# lore-pull: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A fetch acts as the App and moves only its own fetched ref.**
  Skipping git's system-wide and per-user files is not enough to keep a fetch on the App's
  credential alone. git also takes configuration from the environment of the command, so a
  header, a proxy or a credential helper set in the environment `igor serve` was started with
  would reach the fetch unless the fetch's environment is cleared of it.
  Evidence: git's documentation of `GIT_CONFIG_COUNT` says "all environment pairs GIT_CONFIG_KEY_<n> and GIT_CONFIG_VALUE_<n> up to that number will be added to the process's runtime configuration", read on 2026-12-23, https://git-scm.com/docs/git-config
- **Rationale: The shipped unit and compose file can send the signal.**
  Where a container's main process is an init such as `tini` and not `igor`, a signal sent to the
  container reaches `igor serve` only if that init passes it on, which `tini` does.
  Evidence: tini's README says "All Tini does is spawn a single child (Tini is meant to be run in a container), and wait for it to exit all the while reaping zombies and performing signal forwarding", read on 2026-12-23, https://github.com/krallin/tini
- **Rationale: A seat notice goes where its change landed.**
  Igor keeps no record of which pull request brought which commit. It asks GitHub for the pull
  requests associated with the changing commit, and a commit GitHub associates with none gets
  the notice as a commit comment.
  Evidence: GitHub's REST documentation of "List pull requests associated with a commit" says the endpoint "Lists the merged pull request that introduced the commit to the repository", read on 2026-12-23, https://docs.github.com/en/rest/commits/commits
- **Rationale: A state-branch record keeps a seat notice from posting twice.**
  The record is created by a write that sends no `sha`, the parameter naming the version of the
  file that a write replaces. GitHub requires the `sha` to update a file, so such a write can only
  create, and of the processes that apply one
  change, only the one whose write created the record posts. A write that first read the file's
  version and sent it would succeed for every process, and each would post.
  Evidence: GitHub's REST documentation of "Create or update file contents" says of its `sha` parameter "Required if you are updating a file", read on 2026-12-23, https://docs.github.com/en/rest/repos/contents
- **Rationale: A notice skips an owner who opened and pushed the change.**
  Whether an owner made the push is read from GitHub's list of a repository's activities, which
  gives each push's actor with the commits before and after it. The list belongs to the repository that holds the pull
  request's source branch. Where that is a fork the App is not installed on, Igor cannot read the
  list, and *Where Igor cannot learn who pushed, the owner is mentioned* then applies.
  Evidence: GitHub's REST documentation of "List repository activities" says the endpoint "Lists a detailed history of changes to a repository, such as pushes, merges, force pushes, and branch changes", read on 2026-12-23, https://docs.github.com/en/rest/repos/repos
