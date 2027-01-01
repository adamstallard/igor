# lore-review: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A public destination refuses privately-sourced entries.**
  Opening the pull request is what publishes an entry, and closing it does not take the text back.
  So a source Igor knows nothing about is refused rather than let through. A warning instead would
  arrive with the entry already published.
  Visibility is looked up when an entry is proposed, and not stored in the entry, because a repository
  that was public when the entry was written may be private by then.
  One risk is accepted: a private repository is renamed, a new public one takes its old name, and an
  entry whose `source` still holds the old name passes. Igor looks up names, so it would ask about the
  new repository. Nothing in the entry says the name has changed hands.
  Evidence: commits pushed to GitHub may stay readable through the pull requests that reference them, even after they are removed from the repository, [GitHub's documentation on removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
  Evidence: a repository's visibility can be changed after it is created, [GitHub's documentation on repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
  Evidence: a renamed repository's old name can be given to a new repository, and links to the old name then stop leading to the renamed one, [GitHub's documentation on renaming a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
  Evidence: at 6fc2dad7 the check read an item's link and skipped one it could not parse, so an item linking a GitLab merge request or a Jira issue passed unchecked into a public lore repository, run on 2026-12-31, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L89-L122)
- **Rationale: A refusal says why a source's visibility is unknown.**
  A refusal that called an unreadable repository private would send its reader to look for private
  lore when the credential is at fault, or the name is misspelt.
  Evidence: GitHub answers 404 for a private repository the credential cannot see, as it does for a repository that does not exist, [GitHub's REST API troubleshooting page](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#404-not-found-for-an-existing-resource)
- **Rationale: Configuration may declare a source public.**
  Without a declaration, a team that mines a host Igor cannot check could propose none of that lore
  to a public repository, however public the host is. A GitHub repository needs no declaration, since
  Igor can ask GitHub, and a declared one that later became private would still pass.
  Igor matches a declaration to a `source` by its text. So where entries write
  `gitlab:` for both gitlab.com and a team's own GitLab server, declaring a project public on the
  first lets through lore from a project of the same name on the second. No rule refuses this,
  because Igor cannot tell which server was meant. The comment on `publicSources` in
  `igor.config.example.yaml` tells the operator to name each server differently.
  Evidence: Igor can ask only GitHub whether a source is public, [`isPublic` in `src/github.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/github.ts#L25-L28)
  Evidence: a repository's visibility can be changed after it is created, [GitHub's documentation on repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
  Evidence: GitLab runs as a public service and on a team's own servers, [GitLab's documentation on its offerings](https://docs.gitlab.com/subscriptions/choosing_subscription/)
- **Rationale: The visibility check reads each item's source.**
  An item with neither a `url` nor a `source` is treated as hand-written and citing nothing. If a miner left out both, its
  entry would be proposed unchecked, and no check could tell that item from a person's. Refusing
  every such item would instead keep hand-written lore out of public repositories.
  Evidence: neither the fields an item had at 6fc2dad7, `url`, `author` and `at`, nor the `source` added since says whether a miner or a person wrote it, [`ProvenanceItem` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/entry.ts#L12-L18)
