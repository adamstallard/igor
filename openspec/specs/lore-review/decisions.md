# lore-review: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A public destination refuses privately-sourced entries.**
  Opening the pull request is what publishes an entry, and closing it does not take the text back.
  So a source Igor knows nothing about is refused rather than let through. A warning instead would
  arrive with the entry already published.
  Visibility is looked up when an entry is proposed, and not stored in the entry, because a repository
  that was public when the entry was written may be private by then.
  Evidence: commits pushed to GitHub may stay readable through the pull requests that reference them, even after they are removed from the repository, [GitHub's documentation on removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
  Evidence: a repository's visibility can be changed after it is created, [GitHub's documentation on repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
  Evidence: `checkProvenanceVisibility`, which skips a link it cannot parse, raised nothing for an item linking a GitLab merge request or a Jira issue, run on 2026-12-31 for a public lore repository, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L89-L122)
- **Rationale: A refusal says why a source's visibility is unknown.**
  A refusal that called an unreadable repository private would send its reader to look for private
  lore when the credential is at fault, or the name is misspelt.
  Evidence: GitHub answers 404 for a private repository the credential cannot see, as it does for a repository that does not exist, [GitHub's REST API troubleshooting page](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#404-not-found-for-an-existing-resource)
- **Rationale: Configuration may declare a source public.**
  Without a declaration, a team that mines a host Igor cannot check could propose none of that lore
  to a public repository, however public the host is. A GitHub repository needs no declaration, since
  Igor can ask GitHub, and a declared one that later became private would still pass.
  Evidence: Igor can ask only GitHub whether a source is public, [`isPublic` in `src/github.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/github.ts#L25-L28)
  Evidence: a repository's visibility can be changed after it is created, [GitHub's documentation on repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
- **Rationale: The visibility check reads each item's source.**
  An item with neither a `url` nor a `source` is treated as hand-written and citing nothing. If a miner left out both, its
  entry would be proposed unchecked, and no check could tell that item from a person's. Refusing
  every such item would instead keep hand-written lore out of public repositories.
  Evidence: an item records only its `url`, `author` and `at`, so nothing tells a mined item from a person's, [`ProvenanceItem` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/entry.ts#L12-L18)
