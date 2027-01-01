## 1. The agreement (gate one — this pull request)

- [x] 1.1 Fourteen `setup-check` requirements: the command; one for each thing it checks (roles,
      direct pushes, required approvals, the reconciliation workflow, the state branch, whether each
      role can push to it, and each role's App); two further rules (existing checks invoked, with
      the configuration validated and no secret's value read; no report line that GitHub Actions would
      run as one of its `::` commands); and the four
      constraints:
      the command changes nothing, every finding names its remedy and who performs it, a check that
      cannot be made is skipped and said, and the exit status tells a finding from a clean run
- [x] 1.2 Say which rows of `docs/deployment.md`'s "When something is wrong" table become
      checks and which stay prose, and why each one that dissolves does
- [x] 1.3 Say that the nested-store check is dissolved by
      [#111](https://github.com/adamstallard/igor/pull/111) rather than omitted
- [x] 1.4 `design.md` for the fact not yet measured, and `openspec/specs/setup-check/decisions.md` for the
      evidence behind the requirements

## 2. The local half — no credential needed

- [x] 2.1 The destination has an `origin` remote naming a GitHub repository. Do not check
      that the destination directory exists or is in a git repository: the loader refuses it otherwise, and task 2.7 reports
      what the loader refuses. Reuse the failures `repoFromCheckout` already words rather
      than wording them twice
- [x] 2.2 Every role under the destination resolves: call the same resolution `loadRole` makes,
      catch per role, report the role that failed and keep going. This covers the
      undeclared-seat row of `docs/deployment.md`'s "When something is wrong" table, before anyone runs
      the role, and a role with no seat where seats are
      declared, since resolving it fails. Resolve a base with `resolveRole`, which leaves out the
      seat check `loadRole` adds, so a base with no seat is no finding
- [x] 2.3 Every role names at least one source, since nothing else refuses a role with none;
      each role naming none is a finding. A base (`org`, or a file another file's `extends` names)
      gets the resolution check of task 2.2 and no other: skip it here and in tasks 2.4 (removals),
      2.6 (seats) and 3.7 (the App check), and name it as a base in the report. `listRoles` returns
      bases among the roles, so filter them out. Test: *A base is not checked as a role*
- [x] 2.4 For every role whose effective `allow` includes `pr` or `draft-pr`, the effective
      `commands` list, after what it inherits from `roles/org.yaml` and any narrowing of its own,
      permits removing a tracked file; a role whose list does not is a finding naming it. `git rm:*` and
      any broader entry such as `git:*` permit it. A role with
      neither action publishes no file change, so skip it. Test: *Removals are not permitted*, *Which
      entries permit a removal* and *A role that opens no pull request needs no removal*. Igor publishes a change
      made only of removals ([#88](https://github.com/adamstallard/igor/pull/88)), so an Igor that
      cannot run `git rm` fails work it would otherwise publish
- [x] 2.5 The report renders with no credential present: every credentialled check unchecked
      with its reason, every check that needs no credential made, exit zero where
      those pass, and a line saying that nothing on the code host
      was checked
- [x] 2.6 Check that every role has a seat to spend from, also where the configuration declares none. A role with none is a finding naming the role, once: where seats are declared
      2.2 reports it as a role that does not resolve and 2.6 does not report it again; where none
      are, 2.6 reports it. Test: the
      scenario *A role with no seat*, with seats declared and with none
- [x] 2.7 Invoke the configuration loader's validation in a mode that reads no secret, no private
      key file and no token, and report the failure it stops at, naming the
      configuration file and setting. `loadConfig` reads none of them, so it is that mode. A configuration that fails to load is a finding, and every other check is then unchecked. Test: *A configuration that fails to load*
- [x] 2.8 Print text taken from repository files or the code host so that no report line begins
      with `::`, with or without leading whitespace, or contains `##[` anywhere, the two forms the
      GitHub Actions runner reads as a workflow command. Test: *A file name cannot inject a workflow command* and *The older command
      form cannot be injected either*
- [x] 2.9 Establish which lines the Actions runner parses as workflow commands, with leading
      whitespace and in the `##[` form, and record the result in
      `openspec/specs/setup-check/decisions.md`

## 3. The credentialled half

- [x] 3.1 Confirm against the live API which endpoints answer with which permission: effective
      branch rules, classic protection, ruleset definitions with their bypass actors, and
      repository permission for the authenticated account. Include whether a ruleset read
      without administrative access omits its bypass list with no error, since an omitted list must
      read as unchecked and never as empty. Record what the readings said in
      `openspec/specs/setup-check/decisions.md`
- [ ] 3.1a As an administrator of a repository that has a ruleset of its own, run this, which only reads.
      Put the repository in place of `OWNER/REPO`, twice:

      ```sh
      gh api repos/OWNER/REPO/rulesets --jq '[.[] | select(.source_type == "Repository")][0].id' |
        xargs -I ID gh api repos/OWNER/REPO/rulesets/ID --jq 'has("bypass_actors")'
      ```

      - `true`: an administrator is shown the bypass list, so `doctor` can judge it. Record the result in
        `openspec/specs/setup-check/decisions.md`, and delete the first question in `design.md`.
      - `false`: an administrator is not shown it, so `doctor` reports the two checks that question names
        as unchecked wherever a ruleset decides them. Record the result and delete the question. The
        spec needs no change, since *A credential that may not read a setting* covers it.
      - `HTTP 404` or no output: the repository has no ruleset of its own, or this login may not see
        the ruleset. Nothing is measured; try another repository.
- [ ] 3.1b In a throwaway organization repository, with a ruleset that requires a pull request for
      `main` and has one bypass entry, push a commit straight to `main` and record in
      `openspec/specs/setup-check/decisions.md` whether GitHub accepts it. Do it with only the
      maintain role on the list, as an administrator. Then do it with only the write role, as an
      administrator and from a workflow with `contents: write`. Correct this change's `spec.md`
      where a result contradicts it, and delete the questions in `design.md` that the results answer
- [x] 3.2 Direct pushes to the default branch are prevented — a pull request is required, and
      administrators cannot bypass it: of the protections that require the pull request or refuse
      every update to the branch, at least one binds administrators. Classic protection binds them
      when `enforce_admins` is on. A ruleset binds them when its bypass actors include neither the
      write role nor an administrator of the repository, organization or enterprise. Where
      administrators can bypass it, the finding says that an administrator can push straight to the
      default branch. Where the write role can push past every protection of the branch, the finding
      says that everyone with write access can push there. Name any other actor that may bypass the
      rule, with no finding. Test: *Direct pushes to the default branch are possible*,
      *Administrators can push past the pull-request rule*, *Everyone with write access can push
      past the rule* and *Another account can push past the pull-request rule*
- [x] 3.3 Where a pull request needs N approvals, at least N + 1 people must have write access: its
      author, who cannot approve it, and N others. An Igor is not counted, since its approval never
      counts; a code owners' rule is graded per path,
      where a path with fewer than two owners who have write access is a finding and a path that no code-owners rule names is left out;
      unchecked where the account list cannot be read
- [x] 3.4 The reconciliation workflow, `.github/workflows/reconcile-on-merge.yml`, is present **on the default branch**, not merely in the
      working tree, since an uncommitted workflow never runs. Its `on: push` matches the default
      branch, whether by name, by pattern or by having no branch filter; it is not disabled; and
      Actions are on. The template `igor init` copies, `templates/reconcile-on-merge.yml`, names only
      `main`, so it never runs where the default branch has another name. Test: *The reconciliation workflow is absent*
      and *The reconciliation workflow never runs*
- [x] 3.5 Check that GitHub Actions, the actor the workflow pushes as, may bypass whichever rule on
      the default branch blocks a direct push, such as one requiring a pull request. A rule that
      forbids only deleting the branch or force pushing to it does not block a direct push. Checked
      only where a rule blocks a direct push and the workflow is present, and reported unchecked
      where reading the bypass list needs administrative permission that the credential lacks. Test:
      *The workflow's actor cannot bypass the protection*, *The workflow may hold a role that may
      bypass the rule* and *An administrators' bypass does not let the workflow push*
- [x] 3.6 The state branch is read, or reported as not yet created where the credential may read the
      repository and the branch does not exist. GitHub answers 404 both for a branch that does not
      exist and for a private repository the credential cannot see, so read the repository first,
      and report the check as unchecked where the repository cannot be read. Do not judge whether an Igor can push by the permission of the login
      `doctor` runs with. An Igor pushes as its App, and the role's App check already requires Contents
      write on the lore repository. Where the App lacks Contents write, that check's finding also says
      that the role cannot write the state branch. Test: *A role's App cannot push
      to the state branch*, *An App check that stops before reading permissions*, *A credential
      that cannot push is not a finding*, *An unreachable state
      branch*, *A state branch the credential cannot see* and *A state branch not yet created*
- [x] 3.7 Invoke, for every role, the check `igor run` and `igor serve` make before discovery
      (surface-adapter's *An Igor that cannot act as its App does not start* and *An Igor's access is
      its installation's permissions*), `startApp` in `src/app.ts`. `startApp`
      needs no claimed item, so `doctor` can call it before any Igor has run. The environment holds at
      most one role's App key, so one run can check only that role's App. `doctor` reports every other role's as
      unchecked and says how to check it. `startApp`
      stops at its first failure, so where it stops before reading permissions, report the role's
      permission to push to the state branch as unchecked. A role that claims only on Linear is checked the same way.
      Unchecked: an environment with no App credentials or only another role's, a key file that
      exists and may not be read, a role that did not resolve, and GitHub unreachable or answering with a rate
      limit or a server error. Every other refusal is a finding. So where `GITHUB_APP_IDENTITY`
      names the role, a missing App ID or key, a key file that does not exist and both key variables
      being set are findings. A warning is printed, and is not a finding. `AppError` does not tell these
      apart by type, so give it a reason `doctor` can read rather than matching its message. Test:
      each scenario of *Each role's App is checked by the start-up check*
- [x] 3.8 Every credentialled check degrades individually: an unreadable endpoint skips only the
      checks that need it, not the run. Test: *The code host does not answer a check* and *A check that depends on a failed
      one*

## 4. The report and the exit status

- [x] 4.1 Three states per check — pass, finding, unchecked — visually distinct, with unchecked
      never rendering as a pass
- [x] 4.2 Every finding carries its remedy and who performs it: a command to run, a setting
      on the code host that is the operator's to change, or a file or environment variable to edit
- [x] 4.3 `igor budget` reports whether a seat's token can be read. The report says that `doctor` did not check
      it, and names `igor budget`
- [x] 4.4 Non-zero with any finding, zero otherwise; a run that skipped every check of
      the code host says that nothing there was checked rather than reporting a clean setup
- [x] 4.5 Tests: a clean setup, each finding in isolation, a run with no credential, a run whose
      credential reads some endpoints and not others, and the exit status of each

## 5. Documentation

- [x] 5.1 `README.md`, "Setting up a lore repository": a final step that runs `igor doctor` to
      confirm the setup, at the end of the section as [#112](https://github.com/adamstallard/igor/pull/112)'s
      `init` rewrote it. Say that confirming a whole setup takes two kinds of run. One is by a
      person with their own `gh` login, which checks everything but the Apps. The other is once per
      role on the host that serves it, as the service user and with that role's environment file: it
      checks the role's App, and that user has no `gh` login, so the repository settings are
      unchecked there. Say to put no App key in the lore repository's Actions secrets, since a
      workflow added to that repository could then act as the App
- [x] 5.2 `README.md`, the two manual GitHub steps — branch protection and the Actions actor on
      the bypass list — point at the command instead of relying on being remembered. The
      warnings stay; what changes is that they end with a way to confirm
- [x] 5.3 `docs/deployment.md`, "When something is wrong": the section has a table
      of symptoms and their causes. Name `igor doctor` on the rows whose cause it finds, and not on
      the rows that need human judgement — whether an Igor's App
      *should* hold the permissions it was granted is not a question a command answers
- [x] 5.4 `docs/architecture.md` §5.0.3: one sentence that the section's principle, feedback rather
      than documentation, also produced a setup check, naming where it is documented. The list of
      two stays two, because both of those are about a role's effective behaviour and this is
      about a repository's wiring
