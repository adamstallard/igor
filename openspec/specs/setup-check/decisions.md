# setup-check: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: Required approvals are checked against who could give them.**
  task-execution's *A person approves every Igor pull request* counts no Igor's approval, so the check
  must not count an App's bot among those who could approve. The two App bots measured, neither of
  them an Igor's, read as having no push permission, so a list of accounts that have it leaves them out.
  GitHub's list of accounts with push permission includes administrators, so they are counted.
  Evidence: the collaborator-permission endpoint answers `push: false` for `dependabot[bot]` and `github-actions[bot]`, two GitHub Apps' bots, measured 2026-10-04 with `gh api repos/adamstallard/igor/collaborators/<bot>/permission`, recorded in [#113's design at 10a55789](https://github.com/adamstallard/igor/blob/10a55789/openspec/changes/check-a-lore-repository/design.md)
  Evidence: measured 2026-12-31 with `gh api`: the collaborator list of [adamstallard/igor](https://github.com/adamstallard/igor), filtered with `permission=push`, names its administrator, in GitHub's [List repository collaborators](https://docs.github.com/rest/collaborators/collaborators#list-repository-collaborators)
- **Rationale: Report text cannot start a workflow command.**
  The Actions runner reads two forms as a command, `::name::` and the older `##[name]`. It trims
  leading whitespace and then requires a line to start with `::`, but it finds `##[` anywhere in a
  line, so `role ##[warning]x: names no source` runs as a command.
  Evidence: the runner's parser, `TryParseV2` and `TryParse` in [ActionCommand.cs](https://github.com/actions/runner/blob/55f52e57985ab40b2bce0e5747564787525abaae/src/Runner.Common/ActionCommand.cs)
- **Rationale: A check that cannot be made is skipped and said, not failed.**
  A setting that GitHub hides from a credential can look like a setting that is absent. Reading the
  two alike would report a wrong setup where the credential only lacks a permission, or a sound setup
  where nothing was read. Two of GitHub's answers do this to a reader without administrative access.
  A ruleset comes back with status 200 and no `bypass_actors` field, so a missing field means that the
  list was not shown, never that it is empty. Classic branch protection answers such a person 404,
  the status an administrator gets where no classic protection is set.
  For classic protection, the branch settles which it is, for any reader of the repository: its
  `protection.enabled` is true where classic protection is set and false where it is not. Its
  `protected` field is also true where only a ruleset applies.
  Evidence: a measurement with `gh api`, 2026-12-31, by a person's login and by an App, neither an administrator, of the ruleset [vitest-dev/vitest 16737607](https://api.github.com/repos/vitest-dev/vitest/rulesets/16737607) (no `bypass_actors`) and of the branches [cli/cli trunk](https://api.github.com/repos/cli/cli/branches/trunk) (classic: `enabled` true) and [vitest-dev/vitest main](https://api.github.com/repos/vitest-dev/vitest/branches/main) (ruleset only: `enabled` false, `protected` true)
  Evidence: a measurement the same day of classic protection read by a person who does not administer the repository: `gh api repos/cli/cli/branches/trunk/protection` answered 404, "Not Found", though [that branch](https://api.github.com/repos/cli/cli/branches/trunk) has classic protection
  Evidence: a measurement the same day on [adamstallard/igor-lore](https://github.com/adamstallard/igor-lore), which has no protection, where the person administers the repository and the App does not: branch protection answered the person 404 and the App 403, `actions/permissions` answered only the person, and the branch's rules, the workflow's state, the files and the list of people with push access answered both
  Evidence: a measurement the same day on [vitest-dev/vitest](https://github.com/vitest-dev/vitest), where neither the person nor the App has write access: the collaborator list and `actions/permissions` answered 403, and the branch's rules and the workflow's state answered
  Evidence: a measurement with `gh api`, 2026-12-31, in an organization's public repository: the repository's administrator read a ruleset with [Get a repository ruleset](https://docs.github.com/rest/repos/rules#get-a-repository-ruleset), and the answer held `bypass_actors`
- **Rationale: The default branch is checked for direct pushes.**
  On GitHub's free plan a private repository has no branch protection, and GitHub refuses even its
  administrator's read of the rules. The branch itself still reads as unprotected, so it is known
  that the branch accepts a direct push. Calling that unchecked would hide the problem behind a
  permission that nobody can grant.
  A ruleset's bypass for the maintain or write role also covers the roles above it. So
  where either role is on a ruleset's bypass list, an administrator can push, though no entry names
  administrators.
  Evidence: a measurement with `gh api`, 2026-12-31, on private repositories on GitHub's free plan, which offers them no branch protection: [the branch's rules](https://docs.github.com/rest/repos/rules#get-rules-for-a-branch) and its protection answered their own administrator 403, "Upgrade to GitHub Pro or make this repository public to enable this feature", and the branch answered that it is not protected, which is correct
  Evidence: pushes to `main` by the administrator of an organization's public repository, 2026-12-31, under a ruleset [requiring a pull request](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-a-pull-request-before-merging): refused with an empty bypass list, and accepted with only the maintain role, only the write role, or only organization administrators on it, in mode `always`
  Evidence: the same repository and day, with no bypass: ["restrict updates"](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#restrict-updates) refused the administrator's push, and refused to merge a pull request, both times saying "Cannot update this protected ref"; a merge queue refused the push, "Changes must be made through the merge queue"
  Evidence: the same repository and day, under a ruleset with both a pull-request rule and "restrict updates": with the administrator role on the list [for pull requests only](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository#granting-bypass-permissions-for-your-branch-or-tag-ruleset), the administrator's push was refused and the merge of a pull request accepted
- **Rationale: The reconciliation workflow is checked.**
  GitHub does not accept GitHub Actions on a ruleset's bypass list. It also refuses a workflow's push
  where the maintain or the write role is on the list, though the workflow's token has
  `contents: write`, so the check takes the token to hold no repository role. A deploy key is what gets
  the workflow's push through.
  The key belongs in an environment that admits only the default branch. GitHub gives a
  [repository secret](https://docs.github.com/en/actions/reference/security/secrets) to a workflow on any branch. If the key were a repository secret, anyone who can
  push a branch could use it to push past the ruleset. The bypass list cannot name one deploy key: its entry covers every deploy
  key that has write access.
  Evidence: pushes to `main` by a workflow with `contents: write` in an organization's public repository, 2026-12-31, under a ruleset [requiring a pull request](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-a-pull-request-before-merging): refused with an empty bypass list, with only the maintain role on it, and with only the write role on it, and accepted with no ruleset
  Evidence: `gh api`, 2026-12-31, adding the GitHub Actions App, id 15368, to the [bypass list](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository#granting-bypass-permissions-for-your-branch-or-tag-ruleset) of a ruleset in an organization's repository and in a personal one: both refused with 422, "Actor GitHub Actions integration must be part of the ruleset source or owner organization"
  Evidence: a one-job version of the workflow that `igor init` writes, 2026-12-31, in an organization's public repository whose ruleset requires a pull request, with a deploy key in its [environment](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments): its push was refused with an empty bypass list, and accepted with deploy keys on it, while an administrator's push was refused both times. The accepted push started the workflow once more, and that run found nothing to reconcile and pushed nothing
  Evidence: the same organization's repository and day, with the [environment](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) admitting only the branch `main`: jobs on another branch and on a tag named `main` were "not allowed to deploy", and a job that did not name the environment read the secret as empty
  Evidence: the same repository and day: GitHub accepted a deploy key's id in a [bypass list](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository#granting-bypass-permissions-for-your-branch-or-tag-ruleset) entry and stored the entry without it, `"actor_id": null`
- **Rationale: The environment that holds the deploy key is checked.**
  GitHub gives a [repository secret](https://docs.github.com/en/actions/reference/security/secrets)
  to a workflow on any branch, and an environment's secret only to the branches and tags that it
  admits. So an environment that admits more than the default branch lets more people use the key. A
  setting that admits every protected branch is a finding even where the default branch is the only
  one protected, since protecting another lets it in.
  Evidence: `gh api`, 2026-12-31, reading the [environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) of public repositories: `deployment_branch_policy` was `null` for one without a restriction, `protected_branches: true` for one that admits protected branches, and `custom_branch_policies: true` for one that admits a list of names and patterns. The endpoint `deployment-branch-policies` gives that list, with each one's type, branch or tag
