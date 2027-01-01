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
- **Rationale: The default branch is checked for direct pushes.**
  On GitHub's free plan a private repository has no branch protection, and GitHub refuses even its
  administrator's read of the rules. The branch itself still reads as unprotected, so it is known
  that the branch accepts a direct push. Calling that unchecked would hide the problem behind a
  permission that nobody can grant.
  Evidence: a measurement with `gh api`, 2026-12-31, on private repositories on GitHub's free plan, which offers them no branch protection: [the branch's rules](https://docs.github.com/rest/repos/rules#get-rules-for-a-branch) and its protection answered their own administrator 403, "Upgrade to GitHub Pro or make this repository public to enable this feature", and the branch answered that it is not protected, which is correct
