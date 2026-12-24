# Design

## Open Questions

For Adam, each with a recommendation:

- **From when a role with no seat is a finding.** This change's scenario *A role with no
  seat* reports every such role as a finding. The in-force `seat-budget` spec lets a deployment that
  declares no seats run with no budget. Every role in such a deployment has no seat, so each is a finding and
  `doctor` exits non-zero on every such deployment until #171, built after this change, removes
  the exemption. Such a deployment spends through a stored login, the credentials `claude`
  keeps in a home directory. *Recommended:* make it a finding from the day `doctor` ships,
  since #171 and #175 already decided that Igor never runs on a stored login.
- **How `doctor` reads every role's App.** A role's App key is read only from the environment of
  the process running that role, such as its environment file `/etc/igor/<role>.env`, so one
  `doctor` process holds at most one role's key, and no other credential can read that App's
  installation for the check. *Recommended:*
  on the host where `igor serve` runs, run `doctor` once per role with that role's environment
  file; elsewhere each App check is unchecked, naming the missing key.
- **App keys in CI.** Running the App check in CI would put every role's private key in the lore
  repository's Actions secrets, where repository code can reach them. *Recommended:* place no
  App key in CI; there the App checks are reported unchecked.
- **Which principal the state-branch check reads.** An Igor pushes to the state branch as its App
  (surface-adapter), but the check reads the permission of *the credential*, a person's `gh`
  login or a CI token, which says little about the App's; in CI, `GITHUB_TOKEN` reads as having no push permission, so
  the check would always fail there. A person's permission matters only to `igor observe`, the
  one command that writes the state branch as the person. Until this is decided, the spec reads
  the credential. *Recommended:* the state-branch check reads whether each role's App may push, from the
  permissions the App check already reads, instead of the credential's.
- **A lore repository used only through `igor run`.** Under #171, `igor run` spends a token from
  the developer's own environment and needs no seat file, but this change reports every role with
  no seat, so `doctor` always exits non-zero there. *Recommended:* keep the finding; such a
  repository can skip `doctor` in CI.
- **Required approvals against lore-review.** The spec passes a branch that requires approvals
  wherever enough people could approve (*Approvals are required where somebody else can give one*),
  while lore-review says *"Require approvals" SHALL NOT be recommended* and the README says not to
  enable it. *Recommended:* keep the pass, since the report still says requiring approvals blocks
  self-merge, and passing a setting does not recommend it.
- **Repository names in public CI logs.** App-check findings name the repositories a role works,
  which may be private. In CI on a public lore repository, the log is public, so the name leaks.
  *Recommended:* when the run is in CI and the lore repository is public, refer to a private
  repository by its position in the role's list, not by its name.

Facts not yet measured, each with a task:

- Which endpoints answer with which permission, and whether a ruleset read without administrative
  access comes back without its bypass list (task 3.1). Where an endpoint refuses the credential, or
  answers with a field left out, `doctor` reports that check as unchecked and names the permission the
  credential lacks.
