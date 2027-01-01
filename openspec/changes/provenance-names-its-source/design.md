## Open Questions

- **May `publicSources` name a GitHub repository?** *Configuration may declare a source public*
  allows any source, so a listed GitHub repository passes the check without Igor asking GitHub.
  1. No, recommended: loading the configuration refuses a listed `github:` source. Igor then always
     asks GitHub about a GitHub repository, and refuses lore from one that has become private. The
     cost is that nobody can propose lore from a GitHub repository to a public lore repository while
     Igor cannot read it.
  2. Yes, as the requirement says now: an operator can vouch for a GitHub repository Igor cannot
     read. The cost is that a listed repository that has become private still passes, and its lore is
     published.
- **Should the check also read a GitHub link?** *The visibility check reads each item's source* reads
  only `source`. So an item whose link is in a private GitHub repository passes when its `source`
  names a public one. A person who mistypes `--source` would create such an item.
  1. Yes, recommended: where a `url` is in a GitHub repository, that repository must be public too.
     The link would only add a refusal, and would never supply a missing `source`. The cost is that
     `igor propose` still parses GitHub links, and asks GitHub about one more repository where the
     link and the `source` differ.
  2. No, as the requirement says now: the check has one input. The cost is that a wrong `source`
     publishes private lore, where parsing the link would have refused it.
