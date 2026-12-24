## 1. The agreement (gate one — this pull request)

- [x] 1.1 Thirteen `setup-check` requirements: the command; one for each thing it checks (roles,
      direct pushes, required approvals, the reconciliation workflow, the state
      branch and each role's App); two further rules (existing checks invoked, validating with no
      secret read; report text that cannot start a workflow command); and the four constraints:
      the command changes nothing, every finding names its remedy and who performs it, a check that
      cannot be made is skipped and said, and the exit status tells a finding from a clean run
- [x] 1.2 Say which rows of `docs/deployment.md`'s "When something is wrong" table become
      checks and which stay prose, and why each one that dissolves does
- [x] 1.3 Say that the nested-store check is dissolved by
      [#111](https://github.com/adamstallard/igor/pull/111) rather than omitted
- [x] 1.4 `design.md` for the choices with alternatives: the name; the refusal of
      `--fix` and its consequence for writability; the three-outcome exit semantics, with
      approvals graded on who could approve; protection read across two API surfaces; the App
      check; and the seat definition the seat check borrows from `seat-budget`, with why each
      per-role check covers every role

## 2. The local half — no credential needed

- [ ] 2.1 The destination resolves, is inside a git repository, and has an `origin` remote
      naming a GitHub repository. Reuse the failures `repoFromCheckout` already words rather
      than wording them twice
- [ ] 2.2 Every role under the destination resolves: call the same resolution `loadRole` makes,
      catch per role, report the role that failed and keep going. This covers the deployment
      table's undeclared-seat row for roles nobody ran, and a role with no seat where seats are
      declared, since resolving it fails
- [ ] 2.3 Every role names at least one source, since nothing else refuses a role with none;
      each role naming none is a finding. A base (`org`, or a file another file's `extends` names)
      gets the resolution check of task 2.2 and no other: skip it here and in tasks 2.4 (removals),
      2.6 (seats) and 3.7 (the App check), and name it as a base in the report. `listRoles` returns
      bases among the roles, so filter them out. Test: *A base is not checked as a role*
- [ ] 2.4 Every role's effective `commands` list, after what it inherits from `roles/org.yaml`
      and any narrowing of its own, permits removing a tracked file; a role whose list does not is
      a finding naming it. Igor publishes a change
      made only of removals ([#88](https://github.com/adamstallard/igor/pull/88)), so an Igor that
      cannot run `git rm` fails work it would otherwise publish
- [ ] 2.5 The report renders with no credential present: every credentialled check unchecked
      with its reason, the local half run, exit zero
- [ ] 2.6 Every role has a seat to spend from, whether or not any seat is declared (proposal,
      decision 2). A role with none is a finding naming the role, once: where seats are declared
      2.2 reports it as a role that does not resolve and 2.6 does not report it again; where none
      are, 2.6 reports it. Test: the
      scenario *A role with no seat*, with seats declared and with none
- [ ] 2.7 Invoke the configuration loader's validation in a mode that reads no secret, no private
      key file and no token, and report each finding it makes, named with its source (proposal,
      decision 3). Where the validation has no such mode, add one rather than re-implementing a
      check. A configuration that fails to load is a finding, and the checks that do not need it
      still run. Test: *A configuration that fails to load*
- [ ] 2.8 Print text taken from repository files or the code host so that no report line begins
      with `::`, with or without leading whitespace, or contains `##[` anywhere, the two forms the
      GitHub Actions runner reads as a workflow command (`design.md`, *What the Actions runner reads
      as a command*). Test: *A file name cannot inject a workflow command* and *The older command
      form cannot be injected either*
- [x] 2.9 Establish which lines the Actions runner parses as workflow commands, with leading
      whitespace and in the `##[` form, and record the result in `design.md`

## 3. The credentialled half

- [ ] 3.1 Confirm against the live API which endpoints answer with which permission: effective
      branch rules, classic protection, ruleset definitions with their bypass actors, and
      repository permission for the authenticated account. Record what the reading actually
      said in `design.md`, including where it contradicts what that file assumed
- [ ] 3.2 Direct pushes to the default branch are prevented — a pull request is required, and
      administrators cannot bypass it: classic protection has `enforce_admins` on, and no ruleset
      lists the administrator role among its bypass actors. Where they can, the finding says that
      an administrator can push straight to the default branch. Test: *Direct pushes to the
      default branch are possible* and *Administrators can push past the pull-request rule*
- [ ] 3.3 Approvals are graded on whether N + 1 people with write access could approve a rule
      requiring N, since an Igor's approval never counts; a code owners' rule is graded per path;
      unchecked where the account list cannot be read
- [ ] 3.4 The reconciliation workflow is present **on the default branch**, not merely in the
      working tree, since an uncommitted workflow never runs. Its `on: push` matches the default
      branch, whether by name, by pattern or by having no branch filter; it is not disabled; and
      Actions are on. The template `igor init` copies, `templates/reconcile-on-merge.yml`, names only
      `main`, so it never runs where the default branch has another name. Test: *The reconciliation workflow is absent*
      and *The reconciliation workflow never runs*
- [ ] 3.5 The workflow's actor may bypass whichever rule on the default branch blocks a direct push,
      such as one requiring a pull request. A rule that forbids only deleting the branch or force
      pushing to it does not block a direct push. Checked only where such a rule exists and the workflow is present, and reported
      unchecked where reading the bypass list needs administrative permission that the credential
      lacks. Test: *The
      workflow's actor cannot bypass the protection* and *An administrators' bypass does not let the
      workflow push*
- [ ] 3.6 The state branch is read, or reported as not yet created where the credential may read the
      repository and the branch does not exist. GitHub answers 404 both for a branch that does not
      exist and for a private repository the credential cannot see, so read the repository first,
      and report the check as unchecked where the repository cannot be read. The credential holds the write permission pushing
      to the branch needs, read from the permission, never by writing. Test: *An unreachable state
      branch*, *A state branch the credential cannot see* and *A state branch not yet created*
- [ ] 3.7 Invoke, for every role, the check `igor run` and `igor serve` make before discovery
      (surface-adapter's *An Igor that cannot act as its App does not start* and *An Igor's access is
      its installation's permissions*), `startApp` in `src/app.ts`. `startApp`
      needs no claimed item, so `doctor` can call it before any Igor has run. A role that claims only on Linear is checked the same way.
      Unchecked: credential variables that are missing or belong to another role's App, a key file
      that cannot be read, and GitHub unreachable or answering with a server error. Every other
      refusal is a finding. A warning is printed, and is not a finding. `AppError` does not tell these
      apart by type, so give it a reason `doctor` can read rather than matching its message. Test:
      each scenario of *Each role's App is checked by the start-up check*
- [ ] 3.8 Every credentialled check degrades individually: one unreadable endpoint skips one
      check, not the run

## 4. The report and the exit status

- [ ] 4.1 Three states per check — pass, finding, unchecked — visually distinct, with unchecked
      never rendering as a pass
- [ ] 4.2 Every finding carries its remedy and who performs it: a command to run, or a setting
      on the code host that is the operator's to change
- [ ] 4.3 Where a condition belongs to another command — a seat token that cannot be read —
      name that command rather than reading it here
- [ ] 4.4 Non-zero with any finding, zero otherwise; an all-unchecked run exits zero and says
      nothing was checked rather than reporting a clean setup
- [ ] 4.5 Tests: a clean setup, each finding in isolation, a run with no credential, a run whose
      credential reads some endpoints and not others, and the exit status of each

## 5. Documentation

- [ ] 5.1 `README.md`, "Setting up a lore repository": a final step running the command and
      confirming, at the end of the section as [#112](https://github.com/adamstallard/igor/pull/112)'s
      `init` rewrote it
- [ ] 5.2 `README.md`, the two manual GitHub steps — branch protection and the Actions actor on
      the bypass list — point at the command instead of relying on being remembered. The
      warnings stay; what changes is that they end with a way to confirm
- [ ] 5.3 `docs/deployment.md`, "When something is wrong": name the command on the rows it
      evaluates, and leave the rows that need human judgement as prose — whether an Igor's App
      *should* hold the permissions it was granted is not a question a command answers
- [ ] 5.4 `docs/architecture.md` §5.0.3: one sentence that the same principle — feedback rather
      than documentation — produced a setup check, naming where it is documented. The list of
      two stays two, because both of those are about a role's effective behaviour and this is
      about a repository's wiring

## 6. At archive

- [ ] 6.1 Move into `openspec/specs/setup-check/decisions.md` each rejection or reason in
      `design.md` that has evidence of the kind a decision record requires (a failure, a
      measurement or an outside fact), such as the measurement that an
      App's bot reads `push: false` on the collaborator-permission endpoint
