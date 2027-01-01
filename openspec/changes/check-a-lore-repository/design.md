# Design

## Open Questions

- **Does an administrator's read of a ruleset include its bypass list?** GitHub's [REST
  reference](https://docs.github.com/en/rest/repos/rules#get-a-repository-ruleset) says that GitHub
  shows the list to a user with write access to the ruleset, which an administrator has. Nobody has
  measured an administrator's read. Running the command in task 3.1a will answer the question. If
  the list is left out, `doctor` reports two checks as unchecked wherever a ruleset decides them:
  whether administrators can push straight to the default branch, and whether the reconciliation
  workflow can. It does the same for any reader who is not shown the list.
- **Does a bypass for a repository role also cover the roles above it?** `doctor` takes the write
  role to cover everyone with write access, administrators included. So the write role on a
  ruleset's bypass list is a finding, which says that everyone with write access can push. `doctor`
  only names the maintain role, as it does any role other than administrator and write. Doing task
  3.1b will answer the question. If a bypass covers only the role itself, that finding is still
  right, since people who hold that role can push, but its words "everyone with write access" name
  too many people and need correcting. If it covers the roles above, a maintain-role bypass lets
  administrators push too, and should be a finding.
- **Does the workflow's token hold a repository role that a bypass list can name?** Doing task 3.1b
  will answer the question. Until then, `doctor` reports the workflow's push as unchecked where such
  a role is on the list and GitHub Actions is not.
