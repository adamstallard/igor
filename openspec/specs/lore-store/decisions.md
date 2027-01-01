# lore-store: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A provenance item with a url names its source.**
  If only mined items needed a `source`, an item without one would have to count as a person's, and a
  miner that left it out would have its entries proposed into a public repository unchecked. The cost
  is one more value for a person who pastes a link.
  Evidence: an item records only its `url`, `author` and `at`, so nothing tells a mined item from a person's, [`ProvenanceItem` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/entry.ts#L12-L18)
- **Rationale: A source names a host and an identifier.**
  A bare `acme/widgets` could be a GitHub repository or a GitLab project. The check before proposing
  would have to assume GitHub, and could ask about a different repository from the one cited. With
  the host named, Igor can tell that it has no way to check a source, and say so. If a
  `source` could be a url, Igor would have to parse it to learn the host, and would learn nothing from
  a url of an unexpected shape.
  Evidence: a GitLab project is addressed by a namespace path, which can be a user's or a group's name, as a GitHub repository is by its owner, [GitLab's documentation on namespaces](https://docs.gitlab.com/user/namespace/)
- **Rationale: A source is recorded, never read back from a url.**
  Whatever fetched an artifact knows where it fetched it from. Parsing the link later loses that for
  every link of an unexpected shape.
  Evidence: `checkProvenanceVisibility`, which parses each link with a pattern for `github.com/<owner>/<name>`, raised nothing for an item linking a GitLab merge request or a Jira issue, run on 2026-12-31 for a public lore repository, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L89-L122)
- **Rationale: No visibility is stored on a provenance item.**
  Storing `public` when an item is written would save a network call at each proposal. But a
  repository made private after that would still read as public, so its lore would pass the check
  into a public repository.
  Evidence: a repository's visibility can be changed after it is created, [GitHub's documentation on repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
