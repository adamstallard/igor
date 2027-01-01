# lore-store: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: The reconciliation workflow can push past a pull-request rule.**
  The key is in a job of its own because the code that one step runs can leave programs, hooks and
  settings behind for the later steps of its job. That code can also become root on a GitHub-hosted
  runner, so it could read a key that only the last step is given. A later job starts on a new machine.
  Evidence: the workflow that `igor init` writes, 2026-12-31, in an earlier version where the first job's token could write. A probe step was added to each job. It ran on a [GitHub-hosted runner](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners) in an organization's public repository, with the key set. Right after Igor ran, the probe searched the first job as root: the git configuration, the checkout's `.git`, the runner's temporary folder, the home folder, every process's environment and the runner's memory. It found no key, and that job read the secret as empty. The same search in the second job found the key in the temporary folder and in memory
  Evidence: the same workflow, repository and day, under a ruleset [requiring a pull request](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-a-pull-request-before-merging): the second job's push was refused with an empty bypass list. With deploy keys on the list, that job was run again and its push was accepted, while an administrator's push was refused. The accepted push started the workflow once more, and that run found nothing to reconcile. With no key and no rule, the second job pushed with GitHub's token

- **Rationale: The job that pushes lore saves the reading position.**
  The job that runs Igor gets a token that can only read, because write access to the repository's contents
  would also [let it merge](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens)
  an open pull request. The second job saves Igor's reading position, and that needs no permission beyond the
  write access to contents that its push of lore needs.
  A compromised Igor can still hand over a wrong position. A time that is too early makes the next run read
  pull requests again, and one that is too late, up to the present, makes it skip some. Only Igor's own code
  can tell that a time is wrong, and the second job runs none of it, so this risk stays.
  Evidence: the same repository as above, 2026-12-31: with only read access to contents in the first job, four runs of [`igor reconcile`](https://github.com/adamstallard/igor/blob/main/src/reconcile.ts) saved nothing on the state branch and reported no error. With write access, every run saved its reading position
  Evidence: the same repository, 2027-01-01, with only read access in the first job and the second job saving the position. In each of five runs GitHub refused the first job's token a push to a new branch, a merge of an open pull request and a new branch through its API. A refused push of lore left the saved position as it was, and running the job again after the ruleset admitted deploy keys pushed the lore and saved the new position. A later merge that held no lore also moved the saved position
