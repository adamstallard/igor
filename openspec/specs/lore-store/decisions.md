# lore-store: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a GitHub link is compared with its source when an entry is validated, not only when it is proposed. Its requirements are *A GitHub link and its source name one repository*, *Which links are in a GitHub repository* and *A mismatch error says how to fix the item*. It settles two kinds of finding that spec reviews keep raising: which links count, and items whose link is in another repository than their source.**
  Because: a wrong `source` misleads whatever reads it, in a private lore repository as in a public one, and `igor propose` checks sources only for a public one.
  Evidence: the lore-search spec, proposed in [PR #216](https://github.com/adamstallard/igor/pull/216) and not built, would give an entry only to worker runs whose own repository is no more visible than the entry's sources. It would do so in private lore repositories too. There, a private source mistyped as a public one would let private lore into a run on a public repository, [*No entry reaches a run more visible than its sources* at 902a52c5](https://github.com/adamstallard/igor/blob/902a52c54ca65de56d5faa8e580ab7a3f3e67e5a/openspec/changes/lore-search/specs/lore-firing/spec.md#L96-L104); `checkProvenanceVisibility` runs only in `propose`, and returns at once for a lore repository that is not public, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L97-L122)
  Holds while: no read finds a new kind of finding in it. A read is spec-check's review of a change against the other specs, and a third kind of finding would show that this comparison costs more to keep right than it saves.
  Paths: openspec/specs/lore-store/spec.md

## Rationale
- **Rationale: A provenance item with a url names its source.**
  If only mined items needed a `source`, an item without one would have to count as a person's, and a
  miner that left it out would have its entries proposed into a public repository unchecked. The cost
  is one more value for a person who pastes a link.
  Evidence: neither the fields an item had at 6fc2dad7, `url`, `author` and `at`, nor the `source` added since says whether a miner or a person wrote it, [`ProvenanceItem` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/entry.ts#L12-L18)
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
  So `create` does not fill in a missing `source` even from a GitHub link. The link to an
  organization's GitHub Projects board, such as `https://github.com/orgs/acme/projects/3`, would
  give the source `github:orgs/acme`, which is no repository.
  Evidence: at 6fc2dad7 the check before proposing read each link with a pattern for `github.com/<owner>/<name>`, so an item linking a GitLab merge request or a Jira issue passed unchecked into a public lore repository, run on 2026-12-31, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L89-L122)
  Evidence: GitHub's public roadmap is an organization's Projects board, and its link names no repository, [github.com/orgs/github/projects/4247](https://github.com/orgs/github/projects/4247)
- **Rationale: Validation rejects a provenance item with an unknown field.**
  An item with neither a `url` nor a `source` counts as a person's own knowledge, and the visibility
  check lets it through. So if validation ignored a misspelt `source` on an item with no `url`,
  private lore could be published. Igor also refuses a configuration file with an unknown key, under
  this spec's *The config file refuses a key nobody reads*, since a misspelling it ignored would
  mislead whoever wrote the file.
  Evidence: Igor once ignored a misspelt key, `capacity_stimate`, in a live configuration, and reported that the capacity figure was missing though the file gave one, [the `strict-config-keys` proposal at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/openspec/changes/archive/2026-09-19-strict-config-keys/proposal.md#L3-L7)
- **Rationale: A GitHub link and its source name one repository.**
  The check before proposing reads only the `source`. So a person who mistyped it beside a link into
  a private repository could name a public one, and the private lore would be published. Rejecting the
  item as it is written tells that person while they can still correct it. The names are compared as
  text, with no lookup, so validation works offline and its answer does not change when a repository
  does. As a consequence, a link under a repository's old name and a `source` under its new one are
  rejected, though both lead to one repository. The fix is to write both the same way.
  Evidence: at 6fc2dad7 the check before proposing read the repository from the link, and refused an item linking a pull request in a private repository, run on 2026-12-31 for a public lore repository. A check that reads only the `source` would let that item through if its `source` named a public repository, [`src/propose.ts` at 6fc2dad7](https://github.com/adamstallard/igor/blob/6fc2dad7853a18a79398b85029fe35bf9e884a57/src/propose.ts#L89-L122)
  Evidence: GitHub redirects a renamed repository's old links to its new name, so both names stay in use, [GitHub's documentation on renaming a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
- **Rationale: Which links are in a GitHub repository.**
  The comparison makes no exception for GitHub's own pages, such as
  `https://github.com/orgs/acme/projects/3`, because that would take a list of them, which would go
  out of date as GitHub adds pages.
  Evidence: GitHub adds top-level pages over time, as with [GitHub Sponsors in 2019](https://github.blog/news-insights/product-news/announcing-github-sponsors-a-new-way-to-contribute-to-open-source/)
