## Purpose

`igor doctor` reports whether a configured lore repository is wired to work, covering what
its configuration alone cannot show, and changes nothing.

## ADDED Requirements

### Requirement: Setup is reported by one command, over what configuration alone cannot show

A single command SHALL report whether a configured lore repository is wired to work, checking the
destination, every role, the default branch, the reconciliation workflow, the state branch and
each role's GitHub App. *The credential* is the code-host credential the command runs with, such
as a person's `gh` login or a CI token.

#### Scenario: The credential and the App keys

- **WHEN** a check reads a repository setting or the state branch's files
- **THEN** it reads it with the code-host credential the command runs with
- **AND** a role's App check reads that App with the App's own key, never with the credential

#### Scenario: A destination with no remote on the code host

- **WHEN** the destination's git repository has no `origin` remote naming a repository on the code
  host
- **THEN** it is reported as a finding naming what is missing

#### Scenario: A clean setup says what it checked

- **WHEN** every check passes
- **THEN** the report says so, naming what was checked rather than printing nothing

### Requirement: Each role is checked, and a base is not

The command SHALL check that every file under the destination's `roles/` resolves. For each role, it
SHALL also check its sources, its seat and its effective `commands`. A base is not a role: it is
`org`, or a file that another file's `extends` names.

#### Scenario: A base is not checked as a role

- **WHEN** `roles/org.yaml`, or a file that another role extends, names no source, or no seat, or
  neither
- **THEN** that is not a finding, even where seats are declared and a role would have to name one
- **AND** the report names the file as a base

#### Scenario: A role names no source

- **WHEN** a role names no source
- **THEN** it is reported as a finding, because such a role discovers nothing and says nothing

#### Scenario: A role that does not resolve

- **WHEN** the file of a role or of a base fails to resolve, such as a role file that names a seat
  nobody declared
- **THEN** it is reported as a finding naming that role or base
- **AND** the remaining roles are still checked

#### Scenario: A role's seat is the one `igor serve` would spend

- **WHEN** the command decides whether a role has a seat
- **THEN** it resolves the seats the role draws on, as `seat-budget` defines them
- **AND** the role has a seat if at least one of them is declared, whether or not that seat has
  budget left, and has none otherwise

#### Scenario: A role with no seat

- **WHEN** a role has no seat to spend from, whether or not the configuration declares any seat
- **THEN** it is reported as a finding naming that role, once
- **AND** the remaining roles are still checked

#### Scenario: Removals are not permitted

- **WHEN** a role's effective `allow` includes `pr` or `draft-pr`, and its effective `commands` list,
  after what it inherits from `roles/org.yaml` and any narrowing of its own, permits no removal of a
  tracked file
- **THEN** it is reported as a finding naming that role
- **AND** the finding states that the role's worker cannot delete a file, because its `git rm` is
  refused, and that the refusal comes only after the worker's run is paid for

#### Scenario: Which entries permit a removal

- **WHEN** the command decides whether a `commands` list permits a removal
- **THEN** an entry permits one if it lets the worker run `git rm` on every tracked file, as `git rm:*`
  and `git:*` do
- **AND** no other entry permits one, such as `rm:*`, `git mv:*` or `git rm --cached:*`, since none
  lets the worker run `git rm` on the file itself

#### Scenario: A role that opens no pull request needs no removal

- **WHEN** a role's effective `allow` includes neither `pr` nor `draft-pr`, and its effective
  `commands` list permits no removal of a tracked file
- **THEN** it is not a finding, since that role publishes no file change

### Requirement: The default branch is checked for direct pushes

The command SHALL report a finding where the default branch accepts a push without a pull request,
whether from everyone with write access or only from administrators.

#### Scenario: Direct pushes to the default branch are possible

- **WHEN** the default branch neither requires a pull request before merging nor refuses every direct
  push by a person
- **THEN** it is reported as a finding
- **AND** the finding states that an entry committed directly stays provisional and never fires

#### Scenario: A branch closed to direct pushes needs no pull-request rule

- **WHEN** no rule requires a pull request, and a ruleset that restricts updates to the default branch
  lets no person push past it, even if it lets some people merge a pull request
- **THEN** it is not a finding

#### Scenario: Administrators can push past the pull-request rule

- **WHEN** the default branch requires a pull request before merging, and administrators may push past
  that rule, as with `enforce_admins` off in classic branch protection, or with the
  administrator, maintain or write role in a ruleset's bypass list, since a bypass for the maintain or
  write role also covers administrators. Administrators are those of the repository, its organization and
  its enterprise
- **AND** not everyone with write access can push past that rule, and administrators' pushes
  are not refused by another protection, such as a ruleset that restricts updates to the branch and that
  administrators may not bypass
- **THEN** it is reported as a finding, which states that an administrator can push straight to the
  default branch
- **AND** the report does not call the branch protected against direct pushes

#### Scenario: Everyone with write access can push past the rule

- **WHEN** the default branch requires a pull request before merging, the bypass list of each ruleset
  that requires one lets the write role push past it, and no other protection stops the push
- **THEN** it is reported as a finding, which states that everyone with write access can push straight
  to the default branch
- **AND** its remedy is to take the write role off the bypass list of any one of those rulesets,
  since a push has to get past them all. A ruleset that also restricts
  updates to the branch refuses merges by anyone who may not bypass it, so there the remedy is to let
  the role bypass it for pull requests only

#### Scenario: Another account can push past the pull-request rule

- **WHEN** the default branch requires a pull request before merging, and a team, a person, a
  deploy key or an App may bypass that rule
- **THEN** the report names each of them beside the check, and that is not a finding
- **AND** where the maintain role or the write role may bypass that rule, and another protection stops
  administrators' pushes, the report names that role too, and that is not a finding

#### Scenario: A custom repository role can push past the pull-request rule

- **WHEN** a repository role that an organization defined itself may bypass the pull-request rule, and
  no other protection stops administrators' pushes
- **THEN** whether administrators can push is reported as unchecked, naming that role, since whether its
  bypass covers administrators is not known
- **AND** it is a finding instead where administrators are known to get past every protection without
  the custom role's bypass

#### Scenario: A bypass that covers only pull requests

- **WHEN** an entry of a ruleset's bypass list, whether a person, a team, a role, a deploy key or an
  App, has the bypass mode `pull_request`, which allows merging a pull request past the rules and not
  pushing past them
- **THEN** no check counts that entry as able to push past the ruleset

#### Scenario: GitHub offers the repository no protection

- **WHEN** GitHub refuses the command's read of the default branch's rules because the account's plan
  offers a private repository no branch protection, and its answer about the branch itself says that
  the branch is unprotected
- **THEN** it is reported as a finding that gives GitHub's reason, and not as unchecked, since the
  answer about the branch shows that direct pushes are possible
- **AND** its remedy is first to move the repository to a plan that offers branch protection, or else make
  it public, and then to require a pull request. It says that a public repository shows all its lore to
  everyone

### Requirement: Required approvals are checked against who could give them

Where the destination requires N approving reviews on a pull request, the command SHALL report a
finding unless at least N + 1 people have write access: the author and N others who can approve.
Where it requires a code owners' review, the command SHALL report a finding for each path that has code
owners but fewer than two with write access, because an owner's own change needs another to approve it.

#### Scenario: Approvals are required

- **WHEN** the destination requires N approving reviews on a pull request
- **AND** fewer than N + 1 people with write access could approve, counting the pull request's
  author among them
- **THEN** it is reported as a finding
- **AND** the finding states that no account may approve its own pull request

#### Scenario: Approvals are required where somebody else can give one

- **WHEN** the destination requires N approving reviews
- **AND** at least N + 1 people with write access could approve, and no code owners' review is
  required that only the pull request's author could give
- **THEN** the check passes, and the report states that requiring approvals blocks self-merge

#### Scenario: A path with only one code owner who can approve

- **WHEN** the destination requires review from code owners
- **AND** for some path under the destination the only code owner with write access is one person
- **THEN** it is reported as a finding naming that path, which states that only a bypass of the rule can
  merge that person's own pull requests touching that path

#### Scenario: A path with no code owner who can approve

- **WHEN** the destination requires review from code owners, and for some path under the destination
  none of the code owners named has write access
- **THEN** it is reported as a finding naming that path
- **AND** a path that no code-owners rule names is neither a finding nor reported as unchecked

#### Scenario: Approvals that cannot be graded

- **WHEN** the destination requires an approving review, and the list of people who could
  approve cannot be read
- **THEN** the approval check is reported as unchecked, with the reason

### Requirement: The reconciliation workflow is checked

The command SHALL report a finding where the default branch carries no reconciliation workflow, where
that branch's reconciliation workflow does not run on a push to it, and where a rule on that branch
blocks direct pushes and the actor the workflow pushes as is not allowed to bypass it.

#### Scenario: The reconciliation workflow is absent

- **WHEN** the default branch carries no `.github/workflows/reconcile-on-merge.yml`, the path
  `igor init` writes
- **THEN** it is reported as a finding naming that path
- **AND** the finding states that promotion then depends on someone running reconciliation by
  hand

#### Scenario: The reconciliation workflow never runs

- **WHEN** the default branch carries the workflow, and one of these holds: the workflow is disabled,
  Actions are off for the repository, or the workflow runs only on a push to another branch, as one
  naming `main` does where the default branch is `trunk`
- **THEN** it is reported as a finding, stating that no merge is reconciled until that is changed

#### Scenario: The workflow's actor cannot bypass the protection

- **WHEN** a rule on the default branch blocks a direct push, as one requiring a pull request does,
  the workflow is present, and the actor the workflow pushes as is not allowed to
  bypass that rule
- **THEN** it is reported as a finding
- **AND** the finding states that the workflow's own push is blocked by the rule it exists to
  work around

#### Scenario: A repository role's bypass does not let the workflow push

- **WHEN** a rule on the default branch blocks a direct push, only administrators or other repository
  roles may bypass it, and the workflow pushes as GitHub Actions
- **THEN** it is reported as a finding, since the token of GitHub Actions holds no repository role

#### Scenario: The workflow pushes with a deploy key

- **WHEN** the workflow's checkout takes a deploy key from a secret of its job's environment, that
  environment holds a secret of that name, and a rule on the default branch blocks a direct push
- **THEN** the check passes where every protection that blocks the push is a ruleset with deploy keys on
  its bypass list
- **AND** it is reported as unchecked where classic branch protection blocks some direct pushes and not
  all, since whether it lets a deploy key past is not known

#### Scenario: The workflow's push needs a deploy key

- **WHEN** a rule on the default branch blocks the workflow's push
- **THEN** it is reported as a finding, whose remedy names whichever of these steps are not done yet:
  replace a workflow file that takes no deploy key with the one `igor init` writes, set the key in the environment's
  secret, replace any classic protection that blocks the push with a ruleset, and put deploy keys on the
  bypass list of each ruleset that blocks the push
- **AND** a key kept in a repository or organization secret does not count as set, since workflows on any
  branch could use it

### Requirement: The environment that holds the deploy key is checked

Where the workflow takes a deploy key from an environment, the command SHALL also report a finding
unless that environment admits the default branch and nothing else. A workflow whose key is not set
takes none, unless a rule on the default branch means that it needs one.

#### Scenario: The key's environment admits only the default branch

- **WHEN** the environment admits selected branches and tags, and the default branch is the only one
- **THEN** this check passes

#### Scenario: No key is set and none is needed

- **WHEN** the environment holds no key, and no rule on the default branch blocks a push with the token
  that GitHub gives each run
- **THEN** this check passes, whatever the environment admits, since the workflow then pushes with that
  token

#### Scenario: The key's environment admits more than the default branch

- **WHEN** the environment admits every branch, every protected branch, any tag, another branch, or any
  pattern, even one that matches the default branch
- **THEN** it is reported as a finding that names what else the environment admits
- **AND** where that is every branch, the finding states that anyone who can push a branch could use
  a key kept there
- **AND** the remedy names the environment's setting and what to change in it

#### Scenario: The key's environment does not admit the default branch

- **WHEN** nothing that the environment admits could match the default branch
- **THEN** it is reported as a finding, which states that the workflow cannot push and no merge is
  reconciled

#### Scenario: The key's environment does not exist

- **WHEN** a rule blocks a push with the token GitHub gives each run, and the repository has no
  environment of the name the workflow gives
- **THEN** it is reported as a finding, since GitHub creates that environment when a run first names it,
  and then it admits every branch and tag

#### Scenario: The key's environment cannot be read

- **WHEN** GitHub refuses to show the environment or what it admits, or does not answer, or the command
  cannot tell from the workflow where its key comes from
- **THEN** this check is reported as unchecked, and never as a pass

### Requirement: The state branch is checked

The command SHALL report a finding where the state branch exists and reading it fails for a reason
other than the credential or GitHub not answering.

#### Scenario: An unreachable state branch

- **WHEN** the credential may read the repository, GitHub's list of its branches includes the state
  branch, and GitHub answers a read of the state branch's files with an error
- **AND** that error is neither about the credential, nor a server error, nor a rate limit
- **THEN** it is reported as a finding

#### Scenario: A state branch the credential cannot see

- **WHEN** GitHub does not answer, or the credential is not allowed to read the repository, which
  GitHub can report as the repository not being found
- **THEN** the state-branch check is reported as unchecked, with the reason, and the report does not
  say that the branch is not yet created

#### Scenario: A state branch not yet created

- **WHEN** the credential may read the repository and the state branch does not exist, as before any
  Igor has run against the repository
- **THEN** it is not a finding, and the report says it is created when first needed

### Requirement: State-branch push permission is read from each role's App

An Igor pushes to the state branch as its App, so the command SHALL read whether a role can push
there from the permissions its App check reads, and SHALL NOT judge it by the credential's
permission. Where that check read no permissions, the command SHALL report that role's push
permission as unchecked.

#### Scenario: A role's App cannot push to the state branch

- **WHEN** a role's App check finds that its installation covering the lore repository lacks Contents
  write
- **THEN** the finding for that missing permission also says that the role cannot write the state
  branch, and no second finding reports it

#### Scenario: An App check that stops before reading permissions

- **WHEN** a role's App check is a finding because the App is not installed on the lore repository
- **THEN** that role's push permission is reported as unchecked, not as passing

#### Scenario: A credential that cannot push is not a finding

- **WHEN** the command runs in CI with a `GITHUB_TOKEN` that has no push permission and with no App
  key
- **THEN** each role's push permission is reported as unchecked, and the token's own permission is not
  a finding


### Requirement: Each role's App is checked by the start-up check

For every role, the command SHALL invoke the check that `igor run` and `igor serve` make before they
look for work, which surface-adapter's *An Igor that cannot act as its App does not start* and *An
Igor's access is its installation's permissions* define. Where that check refuses because the App
cannot act, the command SHALL report a finding. Where it refuses because it could not read what it needs,
*A check that cannot be made is skipped and said, not failed* applies.

#### Scenario: A role's App lacks an installation

- **WHEN** a role's App is not installed on a repository the role works or on the lore repository
- **THEN** it is reported as a finding naming that role and that repository

#### Scenario: A role's App lacks a permission

- **WHEN** a role's App is installed, and its installation lacks a permission the start-up check
  requires
- **THEN** it is reported as a finding naming the role, the account the App is installed on and the
  permission

#### Scenario: A role whose App key is not available

- **WHEN** `GITHUB_APP_IDENTITY` is unset or names another role than the one checked, or it names that
  role and the environment gives a key file, and the person running the command has no permission to read that file
- **THEN** that role's App check is reported as unchecked, naming what is missing
- **AND** the report says how to make the check: run the command on the host that serves the role, as
  the user its `igor serve` runs as, with that role's environment file

#### Scenario: A role's App credentials are set up wrongly

- **WHEN** `GITHUB_APP_IDENTITY` names a role, and the App ID or the key is missing, the key file named
  does not exist, or both a key and a key file are set
- **THEN** it is reported as a finding naming the role and each variable to correct, since an Igor with
  that environment does not start

#### Scenario: A warning from the start-up check is not a finding

- **WHEN** the start-up check passes and warns that the installation lacks Workflows write
- **THEN** the report shows the warning beside that role's passing check
- **AND** the warning does not make the exit status non-zero

#### Scenario: A role that claims only on Linear

- **WHEN** a role claims only on Linear
- **THEN** its App check still runs, on the repositories it works and on the lore repository, since
  it acts on GitHub as its App

### Requirement: The check invokes Igor's existing checks and validates without reading a secret

The command MAY invoke a check another part of Igor already makes, and SHALL NOT re-implement
one. It SHALL invoke the configuration loader's validation in a mode that reads no secret: no
private key file, no token, and no token command run. It SHALL report the failure that validation stops at, naming the configuration file and setting. Where a condition is reported only at runtime, such as a seat
whose token cannot be read, the report SHALL name the command that covers it, here `igor budget`.

#### Scenario: A configuration that fails to load

- **WHEN** the configuration fails the loader's validation
- **THEN** the failure the validation stops at is reported as a finding naming the
  configuration file and setting, and no key file or token is read to produce it
- **AND** every other check is reported as unchecked, since each finds what it checks through the
  configuration

#### Scenario: A condition another command already reports

- **WHEN** a seat names a token source
- **THEN** the report says the token was not checked and names `igor budget`, which reads it

### Requirement: Report text cannot start a workflow command

Text the report takes from repository files or from the code host, such as a file name, a key or a
seat's owner, SHALL be printed so that it cannot act as a GitHub Actions workflow command. Such text
SHALL NOT cause a line of the report to begin with `::`, whether or not whitespace comes first, or to
contain `##[` anywhere.

#### Scenario: A file name cannot inject a workflow command

- **WHEN** a role file is named `::add-mask::x.yaml` and the report runs in GitHub Actions
- **THEN** no line of the report begins with `::`, with or without leading whitespace

#### Scenario: The older command form cannot be injected either

- **WHEN** a role file is named `##[warning]x.yaml`
- **THEN** no line of the report contains `##[`, at its start or after other text

### Requirement: The check reports and never repairs

The command SHALL make no change to the destination, to its repository's settings, or to
anything on the code host, except that the start-up check mints an App installation token, which
expires by itself. The command SHALL offer no option to repair what it
finds.

Where a property cannot be read without writing — whether a branch can actually be pushed to —
the command SHALL report the permission that governs it rather than performing the write.

#### Scenario: A finding is not corrected

- **WHEN** branch protection is off
- **THEN** it is reported
- **AND** branch protection is not enabled, and no setting on the code host is altered

#### Scenario: No repair option exists

- **WHEN** the command is invoked asking it to fix what it finds
- **THEN** no such option is accepted

#### Scenario: Writability is read, not tested

- **WHEN** the state branch's writability is checked
- **THEN** nothing is pushed, committed or created to find out

### Requirement: Every finding names its remedy and who performs it

Every finding SHALL state what to do about it and who can do it, distinguishing three remedies: one
the operator performs on the code host, one a command performs, and an edit the operator makes to a
file or an environment variable.

#### Scenario: A remedy only a person can perform

- **WHEN** the workflow pushes with a deploy key, and the default branch's ruleset has no deploy keys on its
  bypass list
- **THEN** the finding names the setting to change on the code host
- **AND** states that it is the operator's to change, not the command's

#### Scenario: A remedy a command performs

- **WHEN** the reconciliation workflow is absent
- **THEN** the finding names the command that writes it

#### Scenario: A remedy that is an edit to a file

- **WHEN** a role names no source
- **THEN** the finding names the role's file and the key to add

### Requirement: A check that cannot be made is skipped and said, not failed

Where a check cannot find out what it checks, whether because GitHub does not answer, the credential
lacks a permission or an App's key is not available, the command SHALL skip that check, report it as
unchecked with the reason, and continue with the rest. It SHALL NOT abort the run, and SHALL NOT report
an unchecked condition as passing. A failed read of the state branch's files can be a finding instead,
as *The state branch is checked* says.

#### Scenario: No credential at all

- **WHEN** no code-host credential is available
- **THEN** every check needing one is reported as unchecked, with that reason
- **AND** the checks that read only the destination and its files still run

#### Scenario: The code host does not answer a check

- **WHEN** GitHub cannot be reached for a check, or answers it with a server error or a rate limit
- **THEN** that check is reported as unchecked, with the reason

#### Scenario: A check that depends on a failed one

- **WHEN** a role does not resolve, so the repositories its App check would read are unknown
- **THEN** that role's App check is reported as unchecked, naming the role's own finding as the reason

#### Scenario: A credential that may not read a setting

- **WHEN** the credential cannot read the default branch's protection or its bypass list, or GitHub
  answers with a ruleset that leaves the bypass list out
- **THEN** those checks are reported as unchecked, naming the permission they would need
- **AND** the remaining checks still run

#### Scenario: Unchecked is not passing

- **WHEN** a check is skipped
- **THEN** the report distinguishes it from a check that passed

### Requirement: The exit status distinguishes a finding from a clean run

The command SHALL exit non-zero when it has at least one finding, and zero otherwise. A skipped
check is not a finding and SHALL NOT by itself make the exit status non-zero. A run in which every
check that reads the code host was skipped SHALL say plainly that nothing on the code host was
checked, so that a green exit is never mistaken for a verified setup.

#### Scenario: Something is wrong

- **WHEN** at least one check reports a finding
- **THEN** the command exits non-zero

#### Scenario: Everything checked passes

- **WHEN** every check that ran passed, and some were skipped
- **THEN** the command exits zero
- **AND** the report states which were skipped

#### Scenario: Nothing on the code host could be checked

- **WHEN** every check that reads the code host was skipped, and the checks of the configuration and
  the roles passed
- **THEN** the command exits zero
- **AND** the report states that nothing on the code host was checked, rather than reporting a clean
  setup
