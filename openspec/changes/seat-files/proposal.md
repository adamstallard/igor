Builds on: probe-claim (adamstallard/igor#228)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: worker-user (adamstallard/igor#175)

The specs of the changes named above archive before this one's. The code of #175 is built after this change's (decision 11).

## Decisions

1. **One file per seat, `seats/<id>.yaml`, and pools are dropped**. The
   lender's own pull request adds the file, naming the roles the seat serves and its reserve.
2. **A lent token travels as age ciphertext in the seat file**, encrypted to
   `seats/recipient.txt` and decrypted with the private key `seatKey` names.
   *Rejected:* GitHub secrets delivered by a deploy workflow on a self-hosted runner, the
   2026-09-28 model: on a public repository a fork's pull request can run its own self-hosted
   workflow on the server. `design.md` lists the other options and why each was rejected.
3. **The lender's control is their token**. Revoking it at Anthropic stops the
   seat, and that is their veto over anything the operator does with it. *Rejected:* a
   CODEOWNERS line per seat file with code-owner review required, which needs administrator
   settings, checks that they stay on, and a stand-in for a lender with no GitHub account.
4. **An operator's own seat may name `token_env`, fixed to `IGOR_SEAT_<ID>`; `token_command` and
   `token_file` are refused in a seat file**. A free variable
   name could hand `claude` the GitHub token, or spend another seat under this one's id.
5. **A role draws on the seat with the most headroom**; ties go to the soonest week reset, then
   the seat id (#147). Whatever its headroom, a seat with no value in its
   token variable comes after every seat that has a token, because a run on it cannot start. Where every eligible
   seat lacks a token, one is still chosen, whereas #143 passes them all over, so that, on an item that
   needs no triage, the failed run's handoff names the variable to set
   (`design.md`, *How a seat is chosen without pools*). A role naming `seat: x` is refused unless `seats/x.yaml`
   lists it. *Rejected:* keeping pools or an `order` key, which brings back an ordering the
   lender never stated.
6. **A pull request changing a seat file @-mentions its owner**, through
   `templates/seat-notice.yml`, which `igor init` installs. It runs only on
   `pull_request_target` (decision 26), on every pull request (decision 46), on GitHub-hosted
   runners, and takes nothing from the pull request's head but the names of the paths it changes.
   *Rejected:* a pull request template line, CODEOWNERS
   without review, the `pull_request` trigger, a self-hosted runner, and Igor commenting on open
   lore pull requests (`design.md`). The before-merge comment is the workflow's; Igor posts its
   own notice only after a seat-file change lands and Igor pulls it (`lore-pull`, #208, for #176).
7. **`igor doctor` reports a missing `seat-notice.yml`, and a server private key (`seatKey`) whose
   public half does not match `seats/recipient.txt`**. A change to
   `recipient.txt` notifies no lender, because it changes no token already on the server; each
   lender meets the new key when they next rotate.
8. **Smaller choices, as `design.md` proposed them**: the
   ciphertext is base64 on one line, made with the `age-encryption` package, so a lender needs no
   `age` binary; a seat id is lowercase letters, digits and hyphens; `roles` is required and may be
   empty; where a seat file lists a name with no role file, the seat serves the other roles listed; the config key is `seatKey`; a role's own
   `reserve` key, which #143 adds, stays on the role; `work-triage` says "the seats serving a role"
   in place of "pool".
9. **No code handles a configuration written before seat files**: no migration,
   and no message for a leftover `budget` or `pools`, since Igor has no users yet. `igor-lore`'s
   one seat is moved by hand (task 6.1).

10. **A seat file must name its token**. One naming neither `encrypted_token`
    nor `token_env` is refused; decision 67 makes that refusal take only its seat out, not fail the configuration. *Rejected:* allowing it behind a flag the operator sets.
    Such a file would spend whatever login the server holds, which can be a pay-per-use API key.
11. **This change's code is built before worker-user's (#175)**. The reason is the GitHub App's key. Without this
    change, a seat's token sources (`token_env` with any variable name, `token_file` and `token_command`) could
    name the App's key, or a variable holding it, as a seat's token, which would hand the key to
    a worker. This change removes all but `token_env: IGOR_SEAT_<ID>` (decision 4), so building
    it first closes that sooner. The cost is `seatKey`: until #175 is built, every worker runs as the same Unix user as the
    Igor process, so it could read `seatKey`, and with it every lent token. So `igor serve`
    decrypts no lent seat until then (decision 78); `igor-lore`'s one seat names `token_env`
    (task 6.1). Once #175
    is built, its start-up probe checks, as the worker user, that the worker cannot read the
    Igor's credentials. #175's task 0.1 already lists the file `seatKey` names among them, so task
    8.4 is the test that the check covers it.
12. **`igor seat add` and `igor doctor` check that `owner` is a GitHub login**, with
    `gh api users/<owner>`, because the notice workflow can mention only a
    GitHub login.
13. **A plain token pasted into a pull request is public before Igor can refuse it, and that is
    accepted**. The notice workflow must not read the pull request's head, so
    nothing can catch it there. The lender guide says so (task 9.5).
14. **The operator sets up the lore repository so that people can change its default branch only
    through a pull request**, so that the lender is told of a change to their seat file before it
    lands, with the exceptions below. `check-a-lore-repository` (#113) reports a default branch that
    people can push straight to. Deploy keys may still push past the rule, so that the
    reconciliation workflow can use its deploy key to push the commit it makes after a merge (#113).
    The reconciliation workflow changes no seat file, but anything else that pushes with a deploy
    key could change one, and that is accepted. A seat file changed by such a push reaches the
    lender only through Igor's notice, the comment Igor posts mentioning the owner once it pulls the
    change into its lore checkout (decision 26; `lore-pull`, #208). Igor's notice covers a changed
    or added file (decision 75); the lender is told nothing of one deleted or renamed by such a
    push, since #208 gives those no notice. Where branch protection does not bind administrators, an
    administrator can push past the rule too, and #113 reports that (decision 76).
15. **An undecryptable seat is passed over where the role has another usable seat**. Under #101 it
    would otherwise stop every role its file lists. This decision states the whole rule for a role
    with no eligible seat, as it and decisions 25, 31 and 33 settle it: the role stops, as #101 says
    (task 11.3), only when every seat serving it is kept out by an open condition of its own, and
    none of these conditions is due a probe (decision 87) or read-cleared. The condition on a seat
    whose file Igor could not decrypt is a read-cleared one. In every other case it hands off any
    item it holds, naming each condition. A stopped role's process keeps running (decision 33).
16. **The `dedicated` seat key is dropped**. After #143 any seat may keep a
    reserve, and a reserve lowers a seat's headroom,
    so of two equally used seats choice by most headroom spends the one with no reserve first.
17. **Nothing keeps running on a seat holder's machine**: no runner, daemon or
    scheduled job. This rules out a runner per lender, which `design.md` rejects for delivering
    the token, and allows `igor seat add`, a one-off command the lender chooses to run.
18. **No guide promises how soon a revoked token is refused**. In the one trial, a call made right
    after revoking was refused (task 1.3). The lender guide says revoking the
    token is how a lender withdraws, and promises no speed.
19. **Igor is published to npm in this change**: package `igor-agent`, `bin`
    `igor`, its description the README's opening line verbatim (#27). `package.json` declares
    `files` and `engines: node >= 26`. Publishing is a tag-triggered workflow on GitHub-hosted
    runners using **npm trusted publishing (OIDC)**, so no npm token is stored anywhere and
    provenance is built in. *Rejected:* an npm token held as a repository
    secret, which any writer could read and use to publish `igor-agent`, which lenders run
    through `npx`. Before publishing, a **licence check covers both the package's own licence
    field and every dependency's licence**, against an allowlist, and fails the release otherwise. Section 12 of `tasks.md` holds the work.
20. **The keys are X25519 keys in age's format**.
21. **The lender guide documents one path, `npx igor-agent@<version> seat add`**, pinned to the release the guide ships with (decision 85), with Node and a
    signed-in `gh` as the prerequisites (the `gh` prerequisite is decision 22). It has no manual `age` section and no route through a clone.
22. **`igor seat add` requires `gh`, installed and signed in, and opens the pull request
    through it**. Without `gh` it refuses. Igor never holds the lender's GitHub
    credentials: `gh` keeps its own login. *Rejected:* opening GitHub's prefilled new-file link
    where `gh` is missing, which still needed `gh` or a clone to find the lore repository, the
    holder's login and the public key, and could not replace an existing file for a rotation.
23. **Igor refuses to decrypt a lent seat where the worker runs as the Igor's own user**. Under `igor run`, the one command where #175 runs the worker as the Igor's own user, a worker could read
    `seatKey` and so every lent token. Lending requires the worker-user setup of #175. Decision
    39 has `igor run` spend only its own token, so today no lent seat reaches `igor run` anyway;
    this decision stays as the rule for any future command where the worker runs as the Igor's
    own user: Igor decrypts no lent seat there.
24. **A lender needs a GitHub account to lend for themselves, and that is accepted**. Someone without one lends through the operator, whose login is then the seat
    file's `owner`. That `gh api users/<owner>` proves a login exists, not that it is the
    holder's, is accepted too.
25. **A role with no eligible seat, where some seats are under an open condition and the rest are
    at their reserve lines, hands off, naming the condition in the handoff**.
    Decision 15 states the whole rule.
26. **The notice workflow has no `push` trigger; `seat-notice.yml` runs on `pull_request_target`
    only**. The only notice after a change lands comes from Igor, when it pulls the lore change
    (`lore-pull`, #208). *Rejected:* a push trigger as well, which would mention a lender twice for
    one change, and would still miss a change that a workflow pushes to the default branch with its
    own `GITHUB_TOKEN`, since GitHub starts no run for that.
27. **`igor doctor` (#113, `check-a-lore-repository`) is built before this change's additions to it**. Section 8 of `tasks.md` lists those additions. The rest of this change's code can be built without #113's, but #113 merges before this change does, because this change's docs and condition reports tell people to run `igor doctor`.
28. **`igor seat add` takes `--lore <owner/repo>`, required outside a clone and inferred inside
    one**. It commits through the GitHub API, inside a clone or outside one, and opens the
    pull request with `gh`. Either way `gh` is required (decision 22).
29. **A lent seat whose file the server cannot decrypt is ineligible**: seat
    choice never picks it, and #143's probe skips it. It is under a condition on the seat, as
    every seat whose token cannot be read is. For a wrong key or a corrupt file, that
    condition names the seat and says its lender re-lends it, and `igor budget` names the lender
    (decision 58); for a missing `seatKey` or
    an unreadable key file it names the key, whose cure is the operator's. Decision 31 says how
    the condition opens and clears. A lent seat left undecrypted because the worker runs as the Igor's own user (decision
    23) is ineligible and skipped by the probe the same way; there is no fault in its file, so it
    raises no condition. Since decision 39, `igor run` spends no seat file's seat, so no role
    under `igor run` hands off for want of one.
30. **The licence allowlist of decision 19 is MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0,
    0BSD, CC0-1.0, Unlicense and BlueOak-1.0.0**. Any other licence, copyleft
    included, fails the release until someone adds it to the list on purpose.
31. **An undecryptable seat's condition is tied to reading seat files**. Igor
    opens the condition when it fails to decrypt a seat file, at start and at each cycle start where
    #208 makes its lore read, and clears it when a later lore read decrypts the file, or as
    *Removing a broken seat file clears its condition* says.
    A role with no other usable seat hands off rather than stops, and the handoff names the
    condition. It states no moment when the seat's reserve line will cross its usage reading,
    since the seat may have no reading (decision 63). Being read-cleared, such a condition never
    stops a role; decision 15 states the resulting rule.
    *Rejected:* #101's way of opening and clearing a seat condition, from recurring handoffs and
    from #143's probe, which never reach a seat that is never picked or probed.

32. **Where this change's `stuck-conditions` delta modifies a requirement that a change archiving
    before it also modifies**, such as *A condition that recurs stops the
    affected scope from taking new work* (#228), this change's copy of the requirement starts from that change's text and makes its own
    edit to it, because archiving a `MODIFIED` requirement replaces its whole text, and a copy without the
    earlier change's text would undo that change. Where this change only
    makes an exception to another change's rule, it states the exception in a new requirement that names the rule,
    which leaves that rule's own text untouched.
33. **`igor serve` never exits at runtime because of a condition**, whether it is on a seat, on the
    role (such as a command the role's `commands` refused, under #101), or on the Igor's GitHub App
    credential. #82 (`stopped-scope-visible`) specifies this. A role whose seats are all under open
    conditions, none of them read-cleared or due a probe, takes no work; decisions 15 and 25 and
    #101 call this stopping. Where every seat is under an open condition and at least one of the
    conditions is read-cleared or due a probe, the role hands off instead (decisions 73 and 87). Its
    process keeps polling, probes on #101's cooldown and reports what is stopped. A role whose only
    seats are undecryptable keeps polling and hands off each item it holds (decisions 31 and 63).

34. **A removed seat file always takes effect**. When a lore pull removes a
    seat file, the removal applies even if the rest of the pull is refused for failing the
    *startup checks*, the checks a starting process makes. #176's body records that refusal.
    Igor drops the seat's decrypted token from memory, gives the seat to no new worker, and kills any worker
    using it, the `claude -p` child and every process its worker user owns, handing off each
    item. The Igor process keeps running. Igor cannot recall copies: a worker that held the
    token could have saved or sent it, and the encrypted file stays in git history. So the
    lender guide says that revoking the token is the only real withdrawal. The removal applies as
    soon as a fetch brings it. Until the code of `lore-pull` (#208), which pulls the checkout, is built, a seat file leaves
    the checkout only when someone updates it by hand. Decision 36 covers removing the last seat file.
    #208 states and builds this decision's rule, for the last seat file and any other.
35. **A decrypted seat token never touches the server's disk**. It is held in
    Igor's memory only, and reaches a worker only through that worker's environment; no log,
    state-branch file, condition report, error message or crash output carries it.

36. **Every seat has a Claude token, and Igor never uses a stored Claude login**, under `igor serve` and `igor run` alike. A stored login is the credentials
    `claude` keeps in a home directory. Creating a token is trivial given clear steps, so the
    guides give the steps for creating a token with `claude setup-token` (tasks 9.3 and 9.5),
    `igor seat add` prints those steps before it reads the token (task 7.2), and an
    organization with no lenders declares one seat from its own token (task 9.3). A
    configuration with no seat files gives no role a seat, so each role is refused at load and
    `igor serve` refuses to start. Before this decision such a configuration ran on the server's
    login with no seat budget enforced. When a pull removes the last seat
    file serving a role, the role has no usable seat: its process hands off the items its
    workers held, takes no new item and keeps running, and never falls back to a login. The
    reset of a worker's home that #174 (`pinned-skills`) specifies replaces `~/.claude` and
    `~/.claude.json` whole, so no worker's home keeps a stored login; #174 and #175
    (`worker-user`) carry that on their own branches.
    *Rejected:* exempting an organization that declares no seats, which ran on whatever login
    the server held.
37. **Seat files are decrypted only when Igor reads its lore checkout**: at
    start, and at each cycle start where #208 makes its lore read. Starting a worker or a probe decrypts
    nothing; it is given the plaintext Igor holds from its last read, so no decryption can fail
    when a worker is spawned.
38. **Decision 31's condition is the first of a kind, the read-cleared condition**: opened by a read that fails, cleared by a later read that passes, never by a
    probe item, and stopping nothing by itself. The `stuck-conditions` delta defines the kind
    once, in *A read-cleared condition opens on a failing read and clears on a passing one*.
    `lore-pull` (#208) cites it for a configuration that fails the startup checks on a running
    process's lore read, and #82 (`stopped-scope-visible`) lists a passing read among the ways a
    condition clears. Every read-cleared
    condition is an exception to *A condition clears by not recurring, and a probe is what observes
    that*, and takes no probe item. Decision 31's condition,
    on a seat, has the cure key `seat:<id>:decrypt`. Each rule that uses the kind says how many
    failing reads in a row open its condition. A decrypt failure opens it on
    the first. #208's lore read that fails on one server, from a git lock or a full disk rather
    than from what the commit holds, opens its own condition on the third in a row, since such a
    fault often clears by itself. *Rejected:* each
    change restating how its condition opens and clears.
39. **`igor run` spends a token from its own environment, `IGOR_RUN_TOKEN`, as an implicit local
    seat**. Nothing about it goes in the lore repository, no seat file needs
    to list the role, and lent seats are never used. Without the variable, `igor run` refuses to
    start, naming it. Requirement *`igor run` spends its own token as an implicit
    local seat*; task 3.8.
    Three details follow from the rule rather than being stated in it: `igor run` draws on
    no `token_env` seat either; the implicit seat's id is `_run-` and the
    SHA-256 hash of its token, which keeps one developer's readings from holding back another's. No
    seat file can have that id, since a seat file's id has no `_` (*The implicit seat of
    `igor run` has an id for each token*);
    and its reserve is 0, with no role's `reserve` applied under `igor run`.
    *Rejected:* a `token_env` seat file of the developer's own, either in the shared lore
    repository, where every reader sees it, or in a lore repository of the developer's own, which
    the developer would have to keep in step with the team's.
40. **A lent ciphertext is bound to its seat**. `igor seat add` encrypts
    `<seat-id>:<token>`. On decrypting, Igor refuses a seat whose plaintext names an id other
    than its file's, or none, and raises the read-cleared condition `seat:<id>:decrypt`, as for
    any seat it cannot decrypt. Ciphertext copied into another seat file, with other roles and
    `reserve: 0`, then spends nothing. Carried by *A seat's token travels as ciphertext in its file* and *`igor seat add` lends a seat in one step*; tasks 3.3 and 7.2. *Rejected:* refusing two seats
    whose tokens decrypt equal, which catches a copy only while the original file still exists.
41. **This change states its exceptions to #143's probe rules in requirements of its own**: *`igor
    run` probes no seat*, *A seat whose file Igor cannot use is not probed* and *A seat probe
    carries the host proxy's user info*. Task 3.11.
42. **#174's startup skills check is charged like a probe when it is one, and otherwise spends a
    seat through the gate**. The
    gate is the budget check that chooses which seat a model call is charged to. Under `igor
    serve`, where a seat is due a probe when Igor starts, the check's call is that first probe:
    it is charged to the seat it reads, as every probe is, and its `rate_limit_event` is that
    seat's first reading. Where no seat is due a probe, and always under `igor run`, which makes
    no probe, the check goes through the gate like any other call. So the gate chooses the seat
    for every call but two: the seat probe, charged to the seat it reads, and, until #175 is built,
    #143's live `/usage` read (decision 64). #174's rule for the check is *The startup check spends a
    seat it may probe, or else the gate's*, which #174's task 3.3 tests. *Rejected:* letting
    the check skip the gate even when it is no probe, an exception of its own.
43. **`igor doctor` invokes the configuration's validation, which reads no secret, and reports
    its findings, each named with its source**. Among them is a seat file
    carrying `encrypted_token` where no `seatKey` is declared, which the validation reports and
    `doctor` no longer checks itself. #113 records that `doctor` may invoke an existing check and
    never re-implements one. *Ciphertext with no `seatKey` is a validation finding, not a
    failure*; the
    `setup-check` delta; task 8.3.
44. **Two rules confirmed**: the notice workflow does not mention a lender on
    a seat-file pull request they opened themselves, for their own opening or push, since they
    know of their own change; and an `encrypted_token` that is not age
    ciphertext, such as a plain token pasted there, is refused at load, telling the holder to
    revoke it. *The seat-notice workflow skips an owner's own events* and *A seat's
    token travels as ciphertext in its file*.
45. **Under `igor run`, a call spends the token Igor passes, never the developer's stored login.** #174's
    task 0.3 measured this on version 2.1.303 of Claude Code (#174's `design.md`, *Measured before
    building, 2026-10-18 (task 0.3)*): beside a stored login, a call with a valid token is charged to that token's
    subscription, and a call with an invalid one fails rather than reaching the login. If a later version preferred the login, that would be a bug to fix, not something Igor accepts. Under `igor serve` the operator guide never has anyone sign `claude` in as the service user, so no stored login exists there; task 3.12 confirms it before gate two, the review of the implementation (decision 68). *A spend with no seat
    behind it is not made*; tasks 3.10 and 3.12.
46. **The notice workflow runs on every pull request, with no `paths` filter**. It lists the seat files a pull request changes with `git diff --name-only`
    between its head and the newest commits the head shares with its base branch, after fetching the pull request's commits as git
    data, and runs nothing from them, so `pull_request_target` stays safe. Task 10.7 measured
    that GitHub's path filter misses a seat file sorting after a pull request's first 3,000
    files, which would let a padded pull request hide a change from its lender (`design.md`,
    *The lender hears about a change to their seat file*). *Rejected:* keeping the filter and
    documenting the gap.

Smaller choices:

47. **A seat's headroom is the smallest over the windows it has**, so a seat with no session
    window is ranked on its week alone. Where a seat may be drawn on with no reading, because its
    line's reserve is 0, any of its windows not read since it last reset counts as 0% used. A
    seat with no known week reset sorts after every seat with one in a tie, and seats still tied go
    in id order.
48. **A report shows only inert text from a seat file.** `igor budget` shows an `owner` only
    where it has a GitHub login's form; any other `owner` is reported as not a GitHub login, with
    none of its text. A condition report names no `owner` at all (decision 58). Anyone can encrypt
    any text to the public key, so the id a mismatched plaintext names appears only where it has
    a seat id's form.
49. **A read appends a condition row only when it opens or clears a read-cleared condition**,
    not on every read. The `stuck-conditions` definition states it for every such condition.
50. **Inside a clone, `igor seat add` takes the lore repository from the `upstream` remote, or
    `origin` where there is none**, so a holder working in a fork's clone opens the pull request
    against the team's repository.
51. **A command a person runs that cannot read the server's key shows a lent seat as not
    checked**, never as unreadable because of its own failed read, such as `igor budget` run by an operator
    other than the service user. Where the execution log holds an open `seat:<id>:decrypt`, the
    seat's line also names that condition, as #82 says. Where the command can read the key, it
    may decrypt the seat files in its own process to report them, opening and clearing nothing.
52. **The validation's finding of ciphertext with no `seatKey` does not fail the
    configuration.** Igor starts, and the seat is under a condition naming the key (decision 29),
    so a role with another seat keeps working.
53. **`owner` is optional in a seat file.** A file without one is accepted; no change to it
    mentions anyone, and its condition report says the operator re-lends the seat or removes the
    file.
54. **A `seatKey` inside the lore checkout is refused at load.** A key there can be
    committed, and everyone who can read the repository could then read it.
55. **`igor seat add` prints the lore repository it will use before reading the token**, and
    which remote it came from where it inferred it, so a clone whose `upstream` points elsewhere
    does not receive the token unnoticed.
56. **`igor doctor` reports an `owner` that is an organization**, whose mention notifies nobody,
    and each notice-workflow run of the last 30 days whose latest attempt failed.

Answers to the questions this change left open:

57. **A lore read at every cycle start is approved, through #208's rule.** Decision 37 limits
    decryption to lore reads, and #208 makes one at every cycle start, even with no new commit,
    so a seat lent again clears its condition within a cycle. This change keeps citing #208
    for it.
58. **Besides the notices of a change to a seat file, only `igor doctor` and `igor budget` show who
    lends a seat.** No handoff or condition report shows it, even where the lore repository is
    private, since a handoff may sit on a public issue. They name a seat only by its id. A handoff
    may still mention a lender for a different reason: they opened the item, for example. *Only the
    operator is shown who lends a seat*.
59. **Adam makes the first publish of `igor-agent` by hand**, since npm lets a package trust a
    workflow only once the package exists. Task 12.3.
60. **A process holding no token for a seat reads that seat's file again, not as a lore read, before using it.** A condition is shared by every Igor process, but a decrypted token is not, so a
    condition another process's passing read cleared could otherwise have this process use a seat
    it cannot decrypt. *A lent seat a process holds no token for is read again before use*; task
    3.9a.
61. **A lender revokes a `setup-token` through the claude.ai web interface.** The exact page is not
    named. The lender guide says so (tasks 1.2, 9.4 and 9.7).
62. **Task 10.8 is dropped.** `git diff --name-only` with a `seats/` pathspec filters by path
    itself and never pages through the pull request's other files; the 3,000-file limit task 10.7
    found belongs only to GitHub's `paths:` filter and its files API. The test made when the
    workflow is built uses an ordinary small pull request that changes a seat file (task 10.9).
63. **A role whose only seats are undecryptable makes a condition handoff:** it names the condition
    and its cure, re-lending the seat or fixing the key, with no return time. It hands off rather
    than stops. A condition handoff is not a budget handoff, so the rule that a budget handoff
    states when capacity returns does not reach it, and this change leaves that requirement's text
    in `graceful-handoff` as it is. *A handoff caused by a condition and no reading is a condition
    handoff*.
64. **#143's live `/usage` read is removed in the first change built after this one's code**. That change is #175, whose
    task 1.10 removes the read. Specs archive in a different order from the code:
    #175's archive before this change's. By then the read is out of the specs in force, so no
    requirement of this change names it.
65. **`igor run` refuses to start where it can read the file `seatKey` names**, since its worker
    runs as the same user and could read every lent token without Igor. *A lent seat is decrypted
    only where the worker has a user of its own*; task 3.8a.
66. **The notice workflow mentions an owner on every push that changes their seat file.** A push that
    only merges in another pull request's change to the file does not count. The
    once-per-pull-request rule goes, and with it the check of earlier comments for the workflow's
    marker, which a writer's own `pull_request` workflow, posting as `github-actions[bot]` from a
    branch of the lore repository, could forge. *A pull request that changes a seat file mentions
    that seat's owner* and *The seat-notice workflow skips an owner's own events*; task 10.1.
67. **A malformed seat file takes only its own seat out**, under a read-cleared condition naming
    the file, and fails nothing else. A plain token pasted into `encrypted_token` stays a refusal
    of the whole configuration, the one place its holder is told to revoke it. *A malformed seat
    file takes only its own seat out*; task 2.2a.
68. **Task 3.12 is confirmed before gate two**, the review of the implementation: on a server set up by the operator guide, the
    service user's home holds no stored Claude login.
69. **`igor seat add` prompts for `--reserve` and `--roles` when they are left out**, explaining
    each. *`igor seat add` asks for a left-out reserve and roles*; task 7.1b.

More smaller choices:

70. **What counts as a push changing a seat file** (decision 66). Only a seat file that the pull
    request itself changes can count. Of those, a push counts as changing the ones that differ
    between the head before it and the head after it, and the ones the pull request did not change
    before it. Where the earlier head cannot be fetched, as after some force-pushes, it counts as
    changing them all, which may mention an owner whose file that push left alone. Every other
    event counts all the seat files the pull request changes, except an edit that leaves the base
    branch unchanged, such as a new title, which mentions nobody. *A push changes a seat file only
    where the pull request does*; task 10.1.
71. **A re-read under decision 60 that fails opens nothing**, unlike any other failing read: the
    process passes the seat over for itself only, and re-reads at most once a cycle. Another
    process's passing read has just shown the file decrypts, so reopening the shared condition
    would take the seat from every process holding a good token, and the two would reopen and
    clear it in turn while they disagree. They disagree mostly while one has applied a newer lore
    commit than the other, which lasts until the other's next cycle.
72. **How a malformed seat file is keyed and reported** (decision 67). Its condition is
    `seat:<id>:file`; every file whose name is not a seat id shares one condition,
    `seats:filename`. *Removing a broken seat file clears its condition* says how a removal clears
    these two and `seat:<id>:decrypt`. A condition report names the file and says it is malformed, with no other
    text from it. The refusal's own text, naming the key or value at fault, is shown by the
    validation, so by `igor doctor`, and by `igor budget`. Where a malformed file's `roles` cannot
    be read, Igor cannot tell which roles it serves, so while one is present a role that no other
    seat file lists hands off rather than being refused at load. A role whose `seat:` names a
    malformed file's seat is not refused either, whatever its `roles` holds, and draws on it alone.
73. **Where conditions keep out all of a role's seats and at least one of them is read-cleared, the
    role makes a condition handoff** (decisions 63 and 87). Adam's answer named a role whose only
    seats are undecryptable. The same handoff serves any mix in which every seat is under a
    condition and at least one is read-cleared, since no reset brings any of them back.

Further answers:

74. **Revoking at claude.ai was tried before gate two** (task 1.3). Adam named where a lender
    revokes (decision 61); the lender's veto (decision 3) also needs a revoked `setup-token` to be
    refused. Task 1.3 revoked a throwaway token, and a call made with it right after was refused.
75. **A seat file added back with old ciphertext gets Igor's notice, like any added file.** The
    old ciphertext still decrypts to a live token under the same id, so decision 40's id binding
    does not refuse it. A
    lender who withdraws by having their seat file deleted, without revoking the token, leaves
    its ciphertext in git history, and anyone whose pull request is merged can add the file again
    under the same id. The notice workflow mentions nobody for an added file, since the default
    branch has no copy. After the merge, Igor's notice treats the file as added and mentions the
    `owner` the added file names, which whoever adds the file writes, and the owner the removed file last named (decision 84). #208's own decision 38 already
    mentions the added file's owner, replacing its rule that an added seat file gets no notice;
    and it mentions the removed file's last owner too.
76. **`igor doctor` reports a pull-request rule that administrators can bypass** (#113's
    decision 12). With `enforce_admins` off, an administrator can push a seat-file change straight
    to the default branch, with no notice before it, so #113 reports that rather than reporting
    the branch as protected.
77. **The `age` identity `seatKey` names is registered with credential redaction**, so text quoting the key is redacted (task 3.3b), as text quoting a seat's token
    is (task 3.3a). A seat's token stays registered after its seat is removed;
    #217's *Each listed secret is registered before text can hold it* states that rule too,
    in its last sentence.

78. **A lent seat is decrypted only where the worker has a user of its own, under `igor serve`
    too**. `igor serve` decrypts no `encrypted_token` while its code has no
    worker users, as #175's `task-execution` defines them; with this change built before #175,
    `serve` uses no lent seat until #175's code lands (task 3.8b). A lent seat under such a
    `serve` raises no condition, as under `igor run`, and serves no role. Two consequences
    follow, both confirmed by Adam on 2026-10-21: a role whose only seats are lent is refused at
    load, as a role with no seat is; and `igor budget` shows each lent seat as not used.
    The spec states only the lasting rule, that no worker of a process decrypting a token can read the key; the interim guard lives in tasks 3.8b and 8.4a (`design.md`, *Settled by the agents*). *Rejected:* relying on decision 11's instruction that no seat be lent until #175 is built.
    Nothing in the code enforced that instruction, and the lender guide and `igor-agent`, which
    invite lending, ship with this change.
79. **A proxy URL's user info is the one credential besides the seat's token that the worker
    gets**. `task-execution`'s requirement *The
    worker is given an explicit environment holding no credential but its seat's token* said no
    network setting is a credential. But a proxy URL can hold a user name and password, which #217
    redacts as it does a credential. The `task-execution` requirement now says a network setting can
    carry this user info. Its title is unchanged (`design.md`, *Settled by the agents*).
80. **A seat probe's environment carries the proxy URL's user info too**, which follows from decision 79. The probe's
    environment is built as a worker's, and on a host whose proxy needs the user info, a probe
    without it could not reach Anthropic, so the seat would never be read. *Rejected:* keeping the
    probe to the seat's token alone, which would break every probe on such a host.

81. **This change may cite `lore-pull` (#208) ahead**: its *lore read*, at start and at each
    cycle start, which says when seat tokens are decrypted; and its pull, which says when a
    removed seat file takes effect. Igor also posts a notice once a seat-file change has
    landed; the specs describe it in their own words and cite nothing of #208's for it. #208
    archives after this change; issue #204's citing-ahead list records that Adam allows this.
82. **#143 and this change archive one by one**, each in its own commit;
    issue #148's note of 2026-10-18 withdrew the plan to archive the two in one. Between #143's
    archive and this change's, in-force text that only this change replaces contradicts #143,
    such as the pool requirement naming `capacity_estimate`, a key #143 removes. Igor's code does
    not read the specs, so that affects no running code.
    *Rejected:* one commit archiving both. Other changes archive between the two, so that commit would have had to hold them too. A change
    archives only once its code is built, so #143's archive would wait for the code of all of those and of this change.
83. **`budget_share`, the role key giving the most of a window a role may spend, caps a role's
    spend of each seat.** A seat's `roles` list, and the role's share applied to each seat, are
    how one role is favoured over another. A cap across seats would have no single window to be
    a share of, since each seat's windows reset on their own schedule. *Rejected:* a
    cap across all of a role's seats.
84. **A re-added seat file's notice also mentions the owner its removed file last named, and
    `igor doctor` checks the notice workflow's content.** Anyone whose pull request is merged can add a removed seat file
    back naming any `owner`, so the real lender would not be told, and can edit `seat-notice.yml`
    so it mentions nobody, which a check of presence and last run cannot see. The content check
    reports such an edit when `igor doctor` next runs, not when it merges; until then a lender
    whose seat file changes gets Igor's notice after the change lands, but none before. `lore-pull` (#208)
    carries the notice's mention of the removed file's last owner; *The check says whether the notice workflow is the one `igor init`
    writes* and task 8.2a carry the content check. A workflow on the
    default branch could also push a seat-file edit with the deploy key, with no notice before it lands.
    That gap is accepted (decision 14). *Rejected:*
    code-owner review on `seats/`, which decision 3 already turned down.
85. **Release tags are protected and the lender guide pins a version.** A GitHub ruleset limits
    who may push `v*` tags on the repository that publishes `igor-agent`, only a `v*` tag may run
    the publish, the package pins its dependencies, and the guide runs
    `npx igor-agent@<version> seat add`, naming the release it ships with, so a writer cannot
    publish a release a lender then runs unreviewed. Tasks 12.3a, 12.3b, 12.3c and 9.6. `igor doctor`
    does not check the ruleset, since doctor reads the lore repository and the ruleset lives on Igor's source repository.

86. **Lending goes ahead on Igor's own reading of Anthropic's terms, and the docs say so.** Known:
    what the Consumer Terms and the legal and compliance page say, quoted under *Why*. Not known:
    whether Anthropic applies either to a team that runs its own server on seats its members lend.
    Anthropic has not confirmed Igor's reading. The lender guide and `igor seat add` both quote the
    Consumer Terms on sharing an account and say that the reading is Igor's own and unconfirmed: the guide in
    its opening paragraph, the command before it asks for the token. *A lender is told
    that Anthropic has not confirmed lending*; tasks 7.2, 9.3, 9.4 and 9.10a. *Rejected:*
    holding lending back until Anthropic confirms the reading, which it may never do; and giving up
    lending, which leaves a team only the operator's own seats. If Anthropic says that lending is
    not allowed, people stop it by hand, and no code is added for it. The operator removes the lent
    seats' files, and `seats/recipient.txt`, without which `igor seat add` refuses to lend a seat. Once the
    removal is merged into the lore repository, Igor stops using the seat when someone updates the
    server's lore checkout and restarts Igor or, with `lore-pull` (#208) built, by itself. A lender can also
    revoke their token. When task 1.3 revoked a throwaway token, a call made with it right after was refused.

87. **A condition due a probe keeps no seat from being chosen, so it makes no condition handoff.** A
    condition stays open until a probe clears it. Once its cooldown has passed, the seat no longer
    waits for the condition: the next item the seat takes is the probe. Where such a seat still
    cannot be chosen, something other than the condition blocks it: the seat is at its reserve line
    or at 100%, the role is at its `budget_share` ceiling there, or the seat could not be read. The
    handoff is then a budget handoff, which states the hour the seat is back where one is known, and
    names the condition. The cost is that the hour can be too early: if the probe meets the fault
    again, the seat stops for another cooldown. *Rejected:* a condition handoff, which would hide an
    hour that is known.

**Still open.** What remains open is listed below:

- **Findings of a further consistency read on 2026-10-21, new and not fixed here,** for whoever next
  edits this change. A read-cleared condition that opens only after several failing reads writes no
  row to the execution log for the reads before the one that opens it, so the number of failing
  reads so far lives only in memory and resets on restart, against the rule that a condition is
  rebuilt from the log. Until #175's code lands, the operator and lender guides invite lending a seat that no Igor will use yet. Both say so, but a lender can still lend one that sits idle. #82 (`stopped-scope-visible`)
  says that a read-cleared condition stops nothing. Such a condition stops no role, but it keeps its
  seat out of use for every Igor, so #82's wording has to change. When the last seat file serving a
  role is removed, the role hands its item back to the tracker, and no spec defines the reason that
  handoff gives.
- **Findings of a consistency read after decision 77, still open.** None is fixed here, and none blocks approving the rules above.
  - Rationale and rejected alternatives sit inside `seat-budget` requirement text, such as why
    the variable name is fixed; they belong in `design.md`.
  - On a push, the notice workflow compares the pull request's head before the push with its
    head after it. Nobody has measured whether it can fetch the head before the push of a
    pull request from a fork. If it never can, every push to such a pull request counts as changing every seat
    file the pull request changes, and *A push that leaves the seat files alone mentions nobody* fails for
    forks. Task 10.9a measures it.
  - Several SHALLs, not listed here, have no scenario.

Pulling the lore checkout is specified by the open change `lore-pull` (#208, for #176), which
archives after this one. It defines a *lore read*: a process loading its configuration, role
files and seat files from one commit. Until #208
pulls the checkout, the seat files change only when someone updates the checkout by hand.

## Why

A seat is someone's Claude subscription. Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms),
effective October 8, 2025, which cover the Free, Pro, Max and Ultra plans, say: "You may not share your Account login
information, Anthropic API key, or Account credentials with anyone else. You also may not make your
Account available to anyone else." Claude Code's
[legal and compliance page](https://code.claude.com/docs/en/legal-and-compliance)
says: "Anthropic does not permit third-party developers to offer Claude.ai login into their own
applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of
their users. Moreover, developers may not collect, store, or intermediate Claude.ai credentials or
session tokens". It also says that advertised plan limits "assume ordinary, individual usage of
Claude Code and the Agent SDK".

Read literally, the Consumer Terms count against lending: the operator's server holds a credential
of the lender's account. The same terms also bar access "through automated or non-human means" except with an
API key or "where we otherwise explicitly permit it". Claude Code's
[authentication page](https://code.claude.com/docs/en/authentication) offers `claude setup-token`
for "CI pipelines, scripts, or other environments where interactive browser login isn't available",
but does not mention a server that works for a team. Team and Enterprise plans come under the
[Commercial Terms](https://www.anthropic.com/legal/commercial-terms) instead. No text quoted here
speaks of a team that runs its own server on seats its members lend, or says whether such a team
is one of the developers the legal and compliance page means. This change
is built on Igor's own reading, that lending is allowed: a lender who directs their seat is
directing their own agent. The roles in their seat file are its standing instructions, so the use is still the
lender's, even where a teammate opened the issue being worked on. Anthropic has not confirmed that reading. If it is wrong, enforcement would fall on the lender's Claude account, and could reach whoever runs the server, so before handing
over a token a lender is told that the reading is unconfirmed and that their account bears the risk
(decision 86).

The reading rests on two things, and neither needs GitHub to require anyone's review of a seat file:

- **The lender states the terms themselves, in a pull request of their own.** It adds
  `seats/<id>.yaml`, which names the roles their seat serves and the `reserve` it keeps. The
  operator merges it. Without this change, the operator writes every seat in the one
  `igor.config.yaml`, and pool membership, which the lender never sees, decides which roles draw on a seat.
- **The lender can revoke their token at any time, and that stops the seat.** It is their
  veto over anything the operator does with the seat afterwards, including an edit to their file
  they did not want. Withdrawing and objecting are the same act: revoking the token at Anthropic.

The token has to reach the server too. Without this change, a holder sends their `setup-token` to the operator
over a trusted channel, which every team improvises. This change makes lending one pull request:
the holder encrypts the token to the server's public key and puts the ciphertext in their seat
file, so only the server can read it, and they can open the pull request from a fork.

Tracked in [#148](https://github.com/adamstallard/igor/issues/148), with the seat-choice rule
from [#147](https://github.com/adamstallard/igor/issues/147).

## What Changes

- **Every seat is a file, `seats/<id>.yaml`, in the lore repository**, the way a role is
  `roles/<name>.yaml`. The filename is the seat's id. It declares the holder (`owner`), the
  `reserve`, the `roles` it serves, and its token, which every seat file must name.
- **Every model call is paid by a seat's token.** Igor never uses a stored Claude login. An
  organization with no lenders declares one seat from its own token, and under `igor serve` a
  configuration with no seat files refuses each role at load. `igor run` spends the token in
  `IGOR_RUN_TOKEN` instead, as an implicit local seat.
- **A lent token is decrypted only when Igor reads its lore checkout**, at start and at each
  cycle start where #208 makes a lore read,
  never when it starts a worker.
- **`budget` leaves `igor.config.yaml`.** Seats are read from `seats/`, and pools are gone, so the
  mapping has nothing left in it.
- **A lent seat's token travels as ciphertext in its file**, as `encrypted_token`, encrypted with
  age to the public key committed as `seats/recipient.txt`. Igor decrypts it with the private key
  whose path `igor.config.yaml` names as `seatKey`. Delivering the token needs no GitHub secret,
  workflow or runner. The private key is the whole protection, and the operator guide treats it
  so.
- **An operator's own seat may name `token_env` instead**, which must be `IGOR_SEAT_` plus the
  seat's id, for a token the operator puts in the server's env file. `token_command` and
  `token_file` are refused in a seat file, naming the key. Neither remaining form runs or reads
  anything else, so Igor never needs to know who wrote a seat file.
- **Pools are removed.** A role's seats are every seat whose file lists it. Among those it can
  use, the Igor picks the one with the most headroom under its line, and the soonest weekly reset
  breaks a tie. A role may still name a single seat, which must list it.
- **A pull request that changes a seat file mentions its owner**, through a workflow `igor init`
  installs, so the lender hears of a change in time to revoke. It runs on `pull_request_target`
  for every pull request, on GitHub-hosted runners, and takes only the names of changed paths
  from the pull request's head. Igor's own notice after a change lands comes with pulling the
  lore checkout (#208, for #176), which this change does not build.
- **`igor seat add`** lends a seat in one step: it reads the token without echoing it, encrypts
  it, writes the seat file, and opens the pull request through `gh`, which it requires. Run
  again, it rotates the token.
- **Igor is published to npm as `igor-agent`**, so a lender runs `npx igor-agent@<version> seat add` with
  nothing installed but Node and a signed-in `gh`.
- **The `work-triage` requirements stop saying "pool"**, and speak of the seats serving a role.
- **Docs for both sides.** The operator guide in `docs/deployment.md`; the lender guide in
  `docs/seats.md`, which says what a lender trusts the operator with and that revoking the token
  is how they withdraw or object. The lender guide documents one path, `npx igor-agent@<version> seat add`.

## Capabilities

### New Capabilities

None. `setup-check` gains requirements here. `check-a-lore-repository` (#113) creates it, since
it archives first.

### Modified Capabilities

- `seat-budget`: seats come from seat files, the token from ciphertext in the file or the seat's
  own variable. Pools and the budget mapping's key checks are removed. Seat choice is by headroom.
  #143's rule that a seat whose token is missing is passed over no longer covers a seat whose
  `token_env` variable is unset or empty (decision 5).
  New requirements exempt an undecryptable or malformed seat, and `igor run`, from #143's seat probe, let a probe carry the host proxy's
  user info, and hold no reserve against `igor run`'s seat. `igor run` spends
  only `IGOR_RUN_TOKEN`, as an implicit local seat, and a lent ciphertext is bound to its seat. The spend requirement
  is removed and re-added under a new name, without its scenario of a seat naming no token or
  its exemption for an organization with no seats, because openspec will not apply a `MODIFIED`
  block that drops a scenario. A lent token is decrypted only when the seat files are read. A
  malformed seat file takes only its own seat out, and `igor run` refuses where it can read the
  server's key.
- `work-triage`: the model-stage and untriaged-reporting requirements are worded for the seats
  serving a role instead of a pool. Two are re-added under new names, because their scenario names
  said "pool".
- `setup-check`: `igor doctor` reports whether the committed public key matches the server's
  private key, whether a seat carries ciphertext while no `seatKey` is declared, and whether the
  seat-notice workflow is on the default branch.
- `task-execution`: the worker-environment requirement says a seat's token comes from its
  variable or is decrypted from its file; a token file and a token command are gone. It is removed
  and re-added under its full name, "…but its seat's token" (the in-force name stops at "its
  seat's"), because openspec will not apply a `MODIFIED` block that drops an in-force scenario,
  and the file-and-command scenario must go.
- `lore-store`: `igor init` also writes the seat-notice workflow, a target its force option can
  name, and names the seat files and the server's key among what it leaves undone.
- `surface-adapter`: `doctor` and `seat` join the commands that take no role and keep the person's own `gh`
  login, in *A command that takes no role is a person's*. The block starts from #143's text, and #143 has already dropped `observe` from that list.
- `stuck-conditions` (#101's, in force first): a new requirement defines the read-cleared
  condition, opened by a failing read and cleared by a passing one (decision 38); a seat file Igor
  fails to decrypt opens such a condition on its first occurrence, beside #101's refused GitHub App credential, and the
  condition clears on a good read, or one that finds the file removed, and stops no role (decisions 31 and 32); an unreadable seat
  is passed over by a role with another eligible seat; a lent seat's credential is its decrypted token, and no credential is a stored login; the report's remedy
  names the seat's `IGOR_SEAT_<ID>` variable or the private key file that `seatKey` names. A seat
  whose credential was refused and whose file cannot be read is reported as both.

## Impact

- `src/budget.ts`: `parseOrgBudget`, `Pool`, `poolFor` and pool order in `chooseSeat` give way to
  ranking by headroom. `resolveToken` loses the file and command branches, and returns a lent seat's
  token from memory.
- `src/seat-file.ts` reads the files under `seats/`. `src/lore-read.ts` and `src/seat-token.ts` decrypt the
  tokens in those files on a lore read.
- `src/evaluate.ts` judges the seats for the gate, `igor budget` and a refused run's handoff.
  `src/conditions.ts` gives each condition its next test, as `next`.
- `src/config.ts`: `budget` leaves `CONFIG_KEYS`; `seatKey` joins it.
- `src/role.ts`: a role's seats come from the seat files; `checkSeat` checks that the named
  seat lists the role.
- `src/seat-add.ts`: `igor seat add`. `src/cli.ts`: the command itself, and `igor run` reading `IGOR_RUN_TOKEN`. `src/init.ts` and `templates/seat-notice.yml`: the notice
  workflow.
- A new dependency on the `age-encryption` package.
- `package.json` (renamed `igor-agent`, its description replaced) and a release workflow under
  `.github/workflows/`.
- `docs/deployment.md`, `docs/seats.md`, `docs/architecture.md` §6.5.1, `README.md`,
  `igor.config.example.yaml`, `deploy/`.
- `adamstallard/igor-lore`: `seats/adam.yaml`.
- Build order: this change's code is built on `read-seat-windows-from-the-stream` (#143), which contains
  `condition-backoff` (#101) and `probe-claim` (#228). Registering tokens for redaction waits for the
  code of `redact-state-branch` (#217), and the additions to `igor doctor` wait for the code of
  `check-a-lore-repository` (#113), which also merges before this change (decision 27). The code of `worker-user` (#175), and then that of `pinned-skills` (#174), is built on top of this change's code (decision 11, and
  #174's decision 30). Build order and archive order differ for
  #175: it is built after this change but archives before it (design.md's *Context* says why). #174 archives after this change. Each change archives in its own commit (decision 82). Issue #272 gives the archive order. Between #143's archive and this change's, the specs in force still name `capacity_estimate`, a key #143 removes, in text that only this change replaces; Igor's code does not read the specs, so that affects no running code (decision 82). Once this change archives, no in-force requirement names `capacity_estimate` or the seat-file key `dedicated`, which decision 16 drops. The word
  "dedicated" survives only as plain English in two scenario titles of #143's: *A role reserve with
  a dedicated seat is valid* and *A dedicated seat runs uncalibrated*. #143 also withdraws the open changes
  `scheduled-observation` and `budget-pacing`, which keep a job on a lender's machine and pool
  order; this change depends on that. The `MODIFIED` blocks here are
  written against #143's text where #143 modifies the same requirement.
- worker-user (#175) also modifies the worker-environment requirement. This change removes that
  requirement and adds it again with a longer title, which ends "its seat's token". Task 13.2
  corrects each rule that still cites the old title.
