# setup-check: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: Required approvals are checked against who could give them.**
  task-execution's *A person approves every Igor pull request* counts no Igor's approval, so the check
  must not count an App's bot among those who could approve. The two App bots measured, neither of
  them an Igor's, read as having no push permission, so a list of accounts that have it leaves them out.
  Evidence: the collaborator-permission endpoint answers `push: false` for `dependabot[bot]` and `github-actions[bot]`, two GitHub Apps' bots, measured 2026-10-04 and again 2026-12-24 with `gh api repos/adamstallard/igor/collaborators/<bot>/permission`, recorded in [#113's design at 10a55789](https://github.com/adamstallard/igor/blob/10a55789/openspec/changes/check-a-lore-repository/design.md)
- **Rationale: Report text cannot start a workflow command.**
  The Actions runner reads two forms as a command, `::name::` and the older `##[name]`. It trims
  leading whitespace and then requires a line to start with `::`, but it finds `##[` anywhere in a
  line, so `role ##[warning]x: names no source` runs as a command.
  Evidence: the runner's parser, `TryParseV2` and `TryParse` in [ActionCommand.cs](https://github.com/actions/runner/blob/55f52e57985ab40b2bce0e5747564787525abaae/src/Runner.Common/ActionCommand.cs)
