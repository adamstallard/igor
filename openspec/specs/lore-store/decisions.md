# lore-store: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a GitHub link is compared with its source when an entry is validated, not only when it is proposed (the requirements *A GitHub link and its source name one repository*, *Which links are in a GitHub repository* and *GitHub's own pages are in no repository*), on which spec reviews keep raising two kinds of finding: which links count, and items whose link is in another repository than their source.**
  Because: a wrong `source` does harm in a private lore repository too, where the check before proposing to a public one never runs.
  Evidence: the lore-search spec reads an entry's `source`s to decide which worker runs may be given the entry, whatever the lore repository's visibility, so a private source mistyped as a public one would give private lore to a run working on an issue in an internal repository, [*No entry reaches a run more visible than its sources* at 902a52c5](https://github.com/adamstallard/igor/blob/902a52c54ca65de56d5faa8e580ab7a3f3e67e5a/openspec/changes/lore-search/specs/lore-firing/spec.md#L96-L104); `checkProvenanceVisibility` runs only in `propose`, and returns at once for a lore repository that is not public, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L97-L122)
  Holds while: no consistency read, spec-check's review of a change against the other specs, finds a new kind of finding in this comparison.
  Paths: openspec/specs/lore-store/spec.md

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
- **Rationale: A GitHub link and its source name one repository.**
  The check before proposing reads only the `source`. So a person who mistyped it beside a link into
  a private repository could name a public one, and the private lore would be published. Rejecting the
  item as it is written tells that person while they can still correct it. The names are compared as
  text, with no lookup, so validation works offline and its answer does not change when a repository
  does. As a consequence, a link under a repository's old name and a `source` under its new one are
  rejected, though both lead to one repository. The fix is to write both the same way.
  Evidence: `checkProvenanceVisibility`, which reads the repository from the link, refused an item linking a pull request in a private repository, run on 2026-12-31 for a public lore repository, a refusal that reading only the `source` would lose, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L89-L122)
  Evidence: GitHub redirects a renamed repository's old links to its new name, so both names stay in use, [GitHub's documentation on renaming a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
- **Rationale: GitHub's own pages are in no repository.**
  The names are written out because validation asks GitHub nothing. The list is knowingly partial. A
  page it leaves out costs little: the item is rejected, and passes once the `url` is dropped.
  Evidence: on 2026-12-31 GitHub's API found no account under any of the listed names, so no repository had one of them as its owner, by [its request for a user](https://docs.github.com/en/rest/users/users#get-a-user)
