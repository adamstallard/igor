# Design

## Open Questions

- **How should the reconciliation workflow push to a default branch that requires a pull request?**
  The README, `igor init` and `doctor` tell the operator to put GitHub Actions on the ruleset's
  bypass list. GitHub refuses that entry in an organization's repository: "Actor GitHub Actions
  integration must be part of the ruleset source or owner organization". Until this is decided,
  `doctor` still gives that remedy, and an organization cannot follow it. The workflow could push
  with a deploy key, since GitHub accepts deploy keys on the list. It could also push as a GitHub
  App that the organization owns, which the words of the refusal suggest GitHub would accept.
  Neither push has been tested, and for either one the operator would have to create and store a
  credential.
- **Does GitHub accept GitHub Actions on the bypass list of a personal repository's ruleset?**
  GitHub's documentation does not say. To find out, create a disabled ruleset with that entry in a
  personal repository. A disabled ruleset blocks nothing. If GitHub refuses the entry there too,
  nobody can follow the remedy.
- **Does a bypass for a custom repository role let administrators past?** One for the maintain or
  write role does. `doctor` only names a custom role. If a custom role's bypass lets administrators
  past too, `doctor` wrongly reports that administrators cannot push to such a branch. Only GitHub's
  Enterprise plan has custom roles.
