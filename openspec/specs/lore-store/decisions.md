# lore-store: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: The reconciliation workflow can push past a pull-request rule.**
  The key is in a job of its own because the code that one step runs can leave programs, hooks and
  settings behind for the later steps of its job. That code can also become root on a GitHub-hosted
  runner, so it could read a key that only the last step is given. A later job starts on a new machine.
  The job that runs Igor still gets the token GitHub gives each run, with write access to the
  repository's contents, since reconciliation keeps a record on
  the state branch of how far it has read. That token
  expires with the job, and it cannot push past a ruleset. Write access to contents does [let it merge](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens)
  an open pull request.
  Evidence: the workflow that `igor init` writes, with a probe step added to each job, 2026-12-31, on a [GitHub-hosted runner](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners) in an organization's public repository, with the key set. Right after Igor ran, the probe searched the first job as root: the git configuration, the checkout's `.git`, the runner's temporary folder, the home folder, every process's environment and the runner's memory. It found no key, and the name of the secret gave that job an empty value. The same search in the second job found the key in the temporary folder and in memory
  Evidence: the same workflow, repository and day, under a ruleset [requiring a pull request](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-a-pull-request-before-merging): the second job's push was refused with an empty bypass list. With deploy keys on the list, running only that job again pushed, while an administrator's push was refused. The accepted push started the workflow once more, and that run found nothing to reconcile and skipped the second job. With no key and no rule, the second job pushed with GitHub's token
  Evidence: the same repository and day: with only read access to contents in the first job, four runs of [`igor reconcile`](https://github.com/adamstallard/igor/blob/main/src/reconcile.ts) saved nothing on the state branch and reported no error. With write access, every run saved it
