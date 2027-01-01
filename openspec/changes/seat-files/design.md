## Context

The proposal says what must be true. This file covers the parts where how is a choice: how a token
reaches the server, how a seat is chosen without pools, and what a lender's control over their
seat rests on.

This change's code is built on `read-seat-windows-from-the-stream` (#143), which contains `condition-backoff`
(#101) and `probe-claim` (#228). Registering tokens for redaction waits for the code of `redact-state-branch`
(#217), and the additions to `igor doctor` wait for the code of `check-a-lore-repository` (#113). After this
change come `worker-user` (#175) and then `pinned-skills` (#174). #175's code comes after this change's because #175 hands a worker its
seat's token, and the token sources this change removes could make that token the GitHub App's key
(proposal, decision 11). #174's code comes after this change's because its startup check assumes
this change's rule that every call spends a seat, as #174's decision 30 says. Building is when a change's code lands; archiving is when its requirements enter `openspec/specs/`. #175 still archives before this change, because this change's deltas modify requirements #175 adds, and so this change's specs build on #175's text. #174 archives after this change: no delta here modifies a requirement of #174's, and #174's specs cite rules of this change's.

Two terms come from #143, *line* and *reading*. A seat's *line* for a usage window is the share of the window Igor
may spend: it rises from `1 − reserve` just after a reset to 100% at the next reset, using the
larger of the seat's and the role's reserve. A *reading* is the seat's most recent observation of
the window taken since that window last reset. This file defines *headroom* itself, in *How a seat
is chosen without pools*, below. A *lore read*, a term from `lore-pull` (#208), is a process loading its
configuration, role files and seat files from one commit of its lore checkout. #208 archives after this change, so between the two archives the in-force specs use a term they do not
yet define. The repository's owner permits that, and issue #204 records it (proposal, decision 81).

The decisions, with who made them and the alternatives they turned down, open the proposal.
This file gives the reasoning behind them.

## How the token reaches the server

**The holder encrypts their token to the server's public key, and the ciphertext goes in their
seat file.** The pull request that adds `seats/<id>.yaml` carries it, as `encrypted_token`. The
server reads the seat file from its lore checkout and decrypts the token with its private key when
it reads the seat. Delivering the token needs no GitHub secret, workflow or runner, and a lender
needs no access to the lore repository beyond opening a pull request, so they can contribute from
a fork.

1. The server has an age X25519 keypair, made with `age-keygen` as the service user. The private
   key stays on the server at the path `igor.config.yaml` names as `seatKey`. The public key is
   committed as `seats/recipient.txt`.
2. The holder runs `claude setup-token`, encrypts the token to that public key, and opens a pull
   request adding `seats/<id>.yaml` with the ciphertext in it. `igor seat add` does all of it.
3. Once the pull request merges and the server's lore checkout has it, Igor decrypts the token
   with the private key, which it holds in memory, on each lore read: at start, and at each cycle
   start where `lore-pull`
   (#208) makes its lore read. A worker or a probe gets the plaintext Igor holds from that read, and
   starting one decrypts nothing.

Rotating is the same pull request with new ciphertext: `igor seat add` again. A lender revokes by
revoking the token at Anthropic, through the claude.ai web interface; the operator can also remove the seat file, which takes effect
once Igor reads the lore checkout without it. No guide promises
how soon Anthropic refuses a revoked token (proposal, decision 18).

**Measured 2026-12-31 (task 1.3): a revoked token was refused on the next call.** A throwaway token
from `claude setup-token` made a model call that worked. It was then revoked through the claude.ai web
interface, and the same call, made right away, was refused. This was one token, tried once. The exact
times and what `claude -p` printed for the refused call were not recorded. Nobody has tested a run that is already under way when its token is
revoked.

The error text comes from task 9.4a, which sent 19 GET requests with a live token (the table in *What a
lender's control rests on*). That token was then revoked on claude.ai too, and the same requests were made
again. `/api/oauth/usage` answered 429, as it had while the token was live. The other 18 answered 401
`authentication_error`, "OAuth access token has been revoked.", among them `/v1/models` and
`/api/claude_code/policy_limits`, which the live token could read. A made-up token
gets the same status and type with another text, "OAuth access token is invalid." These are answers to direct
requests, none of them to `/v1/messages`, so they don't show what `claude -p` prints or puts in its stream for
a revoked token.

### The server's private key is the whole protection

Anyone can read a seat file, and on a public lore repository that means anyone at all. What
keeps the token secret is the private key alone, so its handling is the part of this design an
operator must get right:

- **Who can read it:** the service user and root. The file is `0600`, owned by the service user.
- **Backup:** kept somewhere off the server that only the operator can read. Lost, every seat goes
  unreadable until each holder re-encrypts to a new key.
- **Rotation:** a new keypair, the new public key committed, and every holder re-encrypting with
  `igor seat add`. Old ciphertext stays readable by the old key, so a rotation after a leak also
  needs every holder to revoke their token and issue a new one.
- **A leak:** treat every seat token as leaked. Rotate the key, and every holder revokes at
  Anthropic and re-issues.
- **Who must not read it: the worker.** A worker running as the Igor's own user could read the
  key, and with it every lent token. `worker-user` (#175) runs each worker under `igor serve` as
  a Unix user of its own. With #175 built, the worker runs as the Igor's own user only under
  `igor run`, and there Igor decrypts no lent seat; `igor run` never spends a
  seat file's seat anyway, lent or not (*`igor run` spends its own token*, below). Without #175's
  worker users, `igor serve` runs every worker as the Igor's own user too, so it decrypts no lent seat either (proposal, decision 78). So a lent seat is usable only once #175's worker users exist.
- **A token Igor cannot decrypt**. Whatever the reason (no `seatKey`, a key
  file Igor cannot read, a wrong key, or a corrupt file), the seat is ineligible: seat choice
  never picks it and #143's probe skips it, and it is under the condition `seat:<id>:decrypt`. For a wrong
  key or a corrupt file the cure is the lender's, so the condition's report names the seat and
  says its lender re-lends it. It does not name the lender: a handoff may quote the report on a
  public issue, so a lender's login appears only in `igor doctor` and `igor budget`, which the
  operator reads. For a missing `seatKey` or an unreadable key file the
  cure is the operator's, and the report names the key, in the wording task 3.4 gives.
- **That condition is tied to reading seat files**. Under
  `condition-backoff` (#101), a condition is a fault recorded so every Igor sees it; #101 opens a
  seat's condition when handoffs keep naming it, and clears it with #143's probe, the minimal
  model call that reads how full a seat is. A seat that is never
  picked causes no handoff, and the probe skips it, so neither path reaches it. Instead Igor
  opens the condition when a lore read, `lore-pull`'s (#208) term defined above, fails to decrypt the seat's file, and clears it when a later lore read decrypts
  the file, as when the lender re-lends. Removing the file clears it too, as *Removing a broken seat file
  clears its condition* says. The condition stops no role: a role with no other
  usable seat hands off rather than stops. Its handoff is a condition handoff, naming the
  condition and its cure, with no return time, since no reset brings the seat back. A condition handoff is not a budget handoff, so graceful-handoff's rule that a
  budget handoff states when capacity returns does not reach it. In the
  `stuck-conditions` delta, *A read-cleared condition opens on a failing read and clears on a passing
  one* says how it opens and clears, and *A seat's condition spares a role with another seat* says it
  stops no role that another seat serves.

- **A process with no token for an eligible seat reads its file first**.
  A condition is shared by every Igor process, each rebuilding it from the one execution log,
  while each process holds only the plaintext of its own last read. So when one process's read
  fails and another's passes, the passing read clears the condition, and the failing process
  would find the seat eligible with no token for it. Before using a lent seat it holds no
  plaintext for, a process reads that seat's file again, from the commit it last applied, at
  most once a cycle. A pass gives it the token. A failure passes the seat over for this process
  only, and opens nothing (proposal, decision 71): another process's passing read has just shown
  that the file decrypts, so reopening the shared condition would take the seat from every
  process that holds a good token, and the two processes would reopen and clear it in turn for
  as long as they disagree. They disagree mostly while one has applied a newer lore commit than
  the other, which ends at the other's next cycle.

### Why ciphertext in history no longer rules this out

The 2026-09-28 model rejected an encrypted file in git because the ciphertext stays in history
forever, readable by anyone who later holds the key. That permanence adds little:

- A decrypted token is useful only while it is valid. A `setup-token` expires after a year (#145),
  its holder can revoke it at any time, and after a rotation the old ciphertext decrypts to a dead
  token.
- What history exposes is therefore tokens still valid when the key leaks. Every design is
  exposed to a server-key leak the same way, because the server must hold every token it uses:
  under the 2026-09-28 model, where tokens were GitHub secrets, a compromised server exposed the same live tokens through its env file.

### Options rejected

- **Plain repository secrets:** every writer can read every token, since a workflow on any pushed
  branch runs with the repository's secrets and can send them anywhere.
- **Secrets delivered by a deploy workflow on a self-hosted runner,** the 2026-09-28 model. On a
  public repository a fork's pull request can bring its own `runs-on: self-hosted` workflow and run
  code on the server, which holds every decrypted token. The only guards are a private repository
  or an organization's runner group restricted to the deploy workflow, and `igor-lore` is public
  and on a personal account, which has no runner groups. It also needs lenders to have `write`, to
  set a secret.
- **A pull model:** a GitHub-hosted workflow publishes a short-lived ciphertext artifact, and the
  server polls for it. It costs a workflow and repository secrets, and its exposure is no better
  against a determined attacker, who can read the artifact while it lives.
- **Environment secrets restricted to `main`:** safe, but only an admin can add a seat.
- **A secrets manager with write-only drop paths:** needs another service.
- **A one-time drop page on the server:** needs a public endpoint, which Igor's polling design
  avoids.
- **Each holder runs their own runner:** breaks the rule that nothing keeps running on a seat
  holder's machine: no runner, daemon or scheduled job. A one-off command, such as `igor seat
  add`, is fine.

### An operator's own seat may name `token_env` instead

A seat file carries `encrypted_token` or `token_env`, never both. `token_env` serves the seat
whose token the operator holds and puts in the server's env file by hand, such as `igor-lore`'s
`adam` seat or a fleet seat bought for the team, or a token a secret store writes there. It names
a variable and runs nothing, and it costs the operator no encryption step for a token already on
the server. Its value is a plain token. Unlike ciphertext, nothing binds the variable to a file.
Suppose an operator removes a `token_env` seat's file but leaves its `IGOR_SEAT_<ID>` variable in
the server's env file. A later pull request that adds a file of the same id, naming `token_env`,
then spends that leftover token, on whatever roles and reserve the pull request sets. So removing
a `token_env` seat removes its variable too (task 9.3).

A seat file naming neither key is refused. It would spend whatever login the
server holds, which can be a pay-per-use API key. *Rejected:* allowing such a file behind a flag
the operator sets.

Igor never uses a stored Claude login at all, and no organization is exempt
from that rule. Where no seat is
declared, no role has a seat, so the configuration fails validation, and `igor serve` refuses to
start unless `lore-pull` (#208) gives it an earlier commit that passed to start on. An organization with no
lenders declares one seat itself: the operator makes a token with `claude setup-token`, signed in to
the organization's own subscription, and declares it with a `token_env` seat file, or with
`igor seat add` once `igor serve` has worker users (proposal, decision 78). The operator guide gives
those steps.

Igor uses no stored login under `igor run` either, on a developer's machine that has one. #174's task 0.3
measured that Claude Code uses the token Igor passes: a valid token wins over the login,
and an invalid one fails rather than reaching it. If a later version preferred the login, that would be
a bug to fix (proposal, decision 45, which names the version measured).

`token_env` is kept rather than requiring every seat to carry ciphertext: an operator would
otherwise encrypt their own token to their own server only to decrypt it again, and a seat whose
token lives in a secret store would need a re-encryption each time the store rotates it.

### `token_env` is fixed by the seat's id

A seat file's `token_env` must be `IGOR_SEAT_` plus the id, uppercased, with every character
other than a letter or digit replaced by `_`. That is the convention `deploy/env.example` already
states, made a rule.

Without it, a contributed seat file could name `GH_TOKEN`, and Igor would hand the GitHub token to
`claude` as a seat credential. Or it could name another seat's variable, and spend that seat under
its own id, with a reserve and roles that seat's holder never chose. Both are one line in a file
an operator may merge without much scrutiny, since lending is meant to be easy. A seat id holds only lowercase letters,
digits and hyphens, so no two ids map to the same name.

### A malformed seat file takes only its own seat out

A seat file takes only its own seat out where it names no token, has an unknown key, an `id` field or
a reserve outside 0 to 1, lists a role that has no file, or does not parse as YAML. Its seat is under the read-cleared
condition `seat:<id>:file`, and the configuration loads, so roles with other seats keep working.
Refusing the whole configuration instead would stop every role at start, and under `lore-pull`
(#208) refuse the whole pull, for one file.

A plain token pasted into `encrypted_token` stays a refusal of the whole configuration. That
refusal tells its holder that the token is now in git history and must be revoked, and a condition
on one seat is too easy to miss. Where
`token_env` may hold a pasted token, the refusal says the same but takes only that seat out: Igor
cannot tell a pasted token from a mistyped variable name, and stopping every role over a typo costs
too much.

The condition's report names the file and says it is malformed, and quotes nothing else from it,
since a handoff may carry it to a public issue. The refusal's own text, which names the key or
value at fault, goes only where the operator reads: the configuration's validation, `igor doctor` and
`igor budget`. A file whose name is not a seat id names no seat, so every such file
shares one condition, `seats:filename`, and its report names none of them. Its `roles` are not
read.

Where a malformed file's `roles` still reads as a list of known roles, those roles are served by
a seat that is ineligible, and hand off rather than stop. Where it does not, as when one name in it
is a typo, or where the file's name is not a seat id, Igor cannot tell every role the file was meant to serve. So while such a file is present, a role that no other seat file
lists is not refused at load for want of a seat; it hands off naming the open conditions on
malformed seat files (proposal, decision 72).

### The ciphertext is one line, and says what it is

`encrypted_token` holds the binary age ciphertext, base64-encoded on one line with no wrapping, so
it sits in YAML as a plain scalar. Igor checks that it begins with `YWdlLWVuY3J5cHRpb24ub3JnL3Yx`,
which is `age-encryption.org/v1`, the first line of every age file, in base64. A value that does
not is refused at load, and the refusal tells the holder to revoke the token: a plain token in a
seat file is a credential committed to git.

Rejected: ASCII-armored age (`age -a`). It is multi-line and its parser rejects re-wrapped lines,
which a YAML block scalar indented wrongly produces.

### The ciphertext names its seat

`igor seat add` encrypts `<id>:<token>`, not the bare token. On decrypting,
Igor splits at the first colon, which no seat id can contain, and refuses the seat unless the id
is its file's own.

The id stops one attack. Ciphertext is public, so anyone could copy `seats/bob.yaml`'s
`encrypted_token` into `seats/eve.yaml`, list other roles and set `reserve: 0`, and spend Bob's
subscription on terms Bob never set. Bob would not be told: the notice workflow, which mentions a
seat's owner on a pull request that changes their seat file, reads the owner from the default
branch, and `eve.yaml` is not there yet. With the id inside, `eve.yaml`'s plaintext says `bob`,
and Igor refuses it. The refused seat is under `seat:<id>:decrypt`, the read-cleared condition for
any seat Igor cannot decrypt, so no new rule is needed for what follows.

*Rejected:* refusing two seats whose tokens decrypt equal. That catches a copy only while the
original file is still there, and says nothing about which file is the copy.

### Encryption and decryption use the `age-encryption` package

Igor shells out to `git`, `gh` and `claude` rather than reimplementing them, so shelling out to
`age` would be the house style. The package is chosen instead because of who runs `igor seat
add`: a lender, on their own machine, through `npx igor-agent@<version> seat add`. With the package, that
lender needs no `age` binary: Node and the signed-in `gh` that `igor seat add` requires are all. Igor itself only encrypts and decrypts; the server's
keypair is made once by the operator with `age-keygen`, the standard tool (step 1 above). The
package is Filippo
Valsorda's TypeScript implementation of the same format.

The decrypted token lives only in the Igor process and the worker it spawns, which is where it
has to be. Nothing writes it to disk or to an argument list.

**Measured 2026-10-18 (task 1.1): the package and the `age` CLI read each other's output.** On
macOS (arm64, `age` 1.3.2) and Linux (`node:22-bookworm`, Debian's `age` 1.1.1), with npm
`age-encryption` 0.3.1. The release requires Node 26 (proposal, decision 19), which this did not
measure; the round-trip tests of task 3.6 run on the release's Node:
- `age-keygen -y` derives the same recipient as the package's `identityToRecipient`.
- `age -r <recipient> | base64 | tr -d '\n'` produces a value starting
  `YWdlLWVuY3J5cHRpb24ub3JnL3Yx`, and the package decrypts it after `base64 -d`.
- What the package encrypts, `age -d` decrypts.
- Ciphertext made on macOS decrypts on Linux, by the package and by the CLI.

GNU `base64` wraps at 76 columns unless `tr -d '\n'` follows, which is why the pipeline in task
1.1 has it.

### Decryption composes with #101's credential condition

#101's *A seat's refused credential is a condition on that seat* keys the condition by a full
SHA-256 hash of the credential the seat resolved. For a lent seat that is the decrypted token, as
*A seat's token travels as ciphertext in its file* requires. age encryption is randomized, so a
holder who re-encrypts the same token produces a different ciphertext, and a hash of that would
read as a new credential and clear a condition the provider would only refuse again.

### `igor run` spends its own token

`igor run` takes its token from `IGOR_RUN_TOKEN` in its own environment, as an implicit local seat
with no file. Nothing about it goes in the lore repository, and lent seats are
never used. Without the variable it refuses to start, naming it.

A developer running `igor run` on their own machine has no other seat Igor may spend. Igor decrypts
no lent seat there, because the worker runs as the developer's own user and could read the key.
The operator's `token_env` seats name variables only the server sets. A seat file of the
developer's own would show their seat, and the roles it serves, to every reader of the lore
repository.

Three details follow from the rule rather than being stated in it:
- `igor run` draws on no seat file's seat, `token_env` seats included, so one rule says what it
  spends.
- The implicit seat's id is `_run-` and the full SHA-256 hash of its token. Every developer's run
  records its usage readings on the one shared state branch, under the seat's id. With one id for
  all of them, a reading of one developer's spent subscription would hold back another developer's
  run. The hash tells them apart and names nobody, and the state branch already holds the same kind
  of hash for a token the provider refused. A developer's new token starts with no reading, and
  is spent all the same, since only a seat with a reserve above 0 waits for one. A seat file's id
  holds only lowercase letters, digits and hyphens, so no seat file can have an id that starts with
  `_`. A condition is recorded under its cure key, such as
  `seat:<id>:decrypt`, so a condition on the implicit seat can never be taken for, or clear, a
  seat file's.
- Its reserve is 0, and the role's own `reserve` does not apply to it. `igor run` makes no probe,
  so a reserve would hold the seat back until a reading arrived, and no reading would arrive.

Decrypting nothing does not keep the key from a worker that can read it itself. Someone who runs
`igor run` as the service user on the server gives its worker, running as that same user, the key
and so every lent token. So `igor run` refuses to start where it can read the file `seatKey`
names.

## How a seat is chosen without pools

A pool did two jobs, grouping and priority. Both move to the seats.

**Grouping.** A role's seats are every seat whose file lists it in `roles`. A role naming
`seat: <id>` draws on that seat alone, and that seat's file must list the role. A role naming a
seat that does not list it is refused at load, naming the seat file to change. Otherwise
`seat:` would be a second link the holder cannot see, which is what this change removes.

**Priority.** Among the seats that serve the role and that no rule passes over, the Igor picks
the one with the most headroom:

1. **Eligible** means every other rule lets this role spend on the seat now. Those rules belong
   to #143 (the line, set by *A window's reserve line is 1 − r × remaining*; a seat
   with no reading, eligible only as item 3 says), to `budget_share` (a ceiling on what the role
   may use of the seat), and to #101 (an open condition on the seat, such as a refused credential or a
   token that cannot be decrypted). Seat-budget's *A role with no eligible seat stops only on conditions no read clears*
   cites #143's *A role has a seat it can spend when the gate would choose one now* for those rules and restates none. A seat under
   such a condition is passed over, so a role with another eligible seat keeps working. A role stops, as #101 says, only when every seat serving it is under a condition
   and none of those is read-cleared. In every
   other case where the role has no eligible seat, such as some seats under a condition and the
   rest at their lines, it hands off rather than stops, and the handoff names each condition.
2. **Headroom** of a window is the role's line on that seat minus the reading, in percentage
   points. A seat's headroom is the smallest over the windows it has, because the window with
   the least room is the one that stops it. A seat with no session window is ranked on its week
   alone, as #143's *A seat with no session window is judged on its week alone* judges it.
3. **An eligible seat with no reading** of a window it has counts as 0% used there, so its headroom
   there is its line.
   Only a seat whose line uses a reserve of 0, because both the seat's reserve and the role's
   are 0, is eligible without a reading, because its line is 100% throughout the window and no reading could be above it. Such a seat is usually a new one that no person
   also uses, and its first run gives it the reading that ranks it from then on.
4. **Ties** go to the seat whose week resets soonest, because capacity left at the reset is lost.
   The week is the window that is actually lost; a session refills within hours. A seat with no
   known week reset sorts after every seat with one. Seats still tied are taken in id order, so
   the choice is the same on every Igor.

Most headroom prefers a seat at reserve 0 over a lent seat with a reserve, without anyone ordering
them: a lent seat's line sits lower, so it has less headroom at the same reading. It also spreads
load, where a pool's listed order drained one seat before touching the next.

A seat file has no `dedicated` key. In the configuration this change replaces,
`dedicated: true` marked a seat no person uses: it refused that seat a reserve and set its reserve
to 0. After #143 any seat may keep a reserve and every seat's reserve defaults to 0, so the key
would do nothing, and this ranking already spends a reserve-0 seat first.

Exhausting every seat that serves the role is a handoff, as exhausting a pool was.

**Rejected: keeping pools, or an `order` key, beside the seat files.** Either brings back an
operator-controlled ordering the lender never stated. A holder who wants their seat used last
raises its reserve, which lowers its line and so its headroom.

## What a lender's control rests on

**The lender states the terms, and revoking the token is their veto.** Their own pull request adds
`seats/<id>.yaml` with the roles their seat serves and the reserve it keeps, so the terms on which
it is used are theirs, in a file whose history shows who changed what. Afterwards the operator can
edit that file like any other in the lore repository, and nothing in Igor or GitHub asks the
lender first. What stops a use the lender did not agree to is revoking the token at Anthropic,
which ends the seat, wherever the token is and whatever any file says. A veto is only as
good as the lender's chance to use it, so a pull request changing their file mentions them
(*The lender hears about a change to their seat file* below).

**Measured 2026-12-31 (task 9.4a): what a `setup-token` can read.** A fresh token from
`claude setup-token` was tried with 19 GET requests: `/v1/files` and the other paths below on
`api.anthropic.com`, and two on claude.ai. A made-up token got
a 401 "OAuth access token is invalid." from every one of them, so any other answer below, except the 429, means that the address recognized the real token.

|answer|address|
|-|-|
|200|`/v1/models`, the list of models; `/api/claude_code/policy_limits` (fields `restrictions`, `compliance_taints`, `monitoring_notice` and `defaults`; no field's value was looked at)|
|404 `not_found_error`|`/api/claude_code/settings`|
|429|`/api/oauth/usage`|
|403, missing scope|`/api/oauth/profile`, `/api/oauth/account/settings`, `/api/oauth/claude_cli/roles`, `/api/claude_cli/bootstrap`, `/v1/files`, `/v1/messages/batches`, `/v1/mcp_servers`, `/v1/environment_providers`|
|401 "OAuth token lacks a scope this endpoint accepts"|`/v1/code/sessions`, `/v1/code/triggers`, `/v1/agents`|
|403, this kind of token not accepted|`/v1/organizations/users`, `/v1/organizations/api_keys`; on claude.ai, `/api/organizations` and `/api/account`|

- The 404 says that nothing was found, not that the token may not look. Where the account's organization has managed Claude Code settings, the
  token may be able to read them. That is untested.
- The 429 says nothing about what the token may read. When an earlier `setup-token` was tried
  there, it was refused with a 403 for a missing scope (`docs/architecture.md` §6.3.3).
- `/v1/code/sessions`, `/v1/code/triggers` and `/v1/agents` gave this live token a 401, so a 401 from them does
  not by itself mean that a token is dead. Igor's rules count a 401 as a refused credential only when a model call gets it: a worker's run or a
  seat's probe.
- Nothing that creates or changes something was tried, such as making an API key.

Claude Code's [authentication page](https://code.claude.com/docs/en/authentication) also says that such a token
can't establish Remote Control sessions or fetch claude.ai connectors.

**Whether Anthropic's terms allow lending is not known.** The proposal's *Why* quotes what
Anthropic's terms say and gives Igor's own reading of them. That reading
is that a lent seat's use stays its lender's own, since the lender states the terms and can revoke
the token. Neither control confirms the reading.

**Rejected: a CODEOWNERS line per seat file, with code-owner review required.** It made the lender
approve every change to their file. It needs settings only an administrator controls and that an
administrator can turn off, warnings and checks to notice when they are off, a stand-in for a
lender without a GitHub account, and a lender who wants to rotate their own token waiting on a
review only they could give. Revoking already gives the lender a veto that needs none of it, and
that works the same for a lender with no GitHub account.

**A lender with no GitHub account lends through the operator.** Lending for
yourself needs a GitHub account, to run `igor seat add` with `gh` and to be mentioned. Someone
without one gives the operator their token, and the operator's login is the seat file's `owner`.
The proposal's decision 24 also accepts that `gh api users/<owner>` shows only that a login exists, not that it
belongs to the holder.

**Who controls `seats/recipient.txt`.** Whoever can merge to the lore repository's default branch
can replace it, and every token encrypted afterwards is readable by whoever holds the matching
private key. That is the operator, who is trusted with every token anyway, since the server
decrypts them. `igor seat add` reads it from the default branch, never from a pull request, so a
pull request cannot redirect a lender's token before it merges.

**A merged seat file reaches the server when its lore checkout does.** Igor reads seats from the
checkout on each lore read. Igor pulling its own lore checkout between cycles is specified by
`lore-pull` (#208, for [#176](https://github.com/adamstallard/igor/issues/176)).

## The lender hears about a change to their seat file

**A pull request touching `seats/<id>.yaml` @-mentions that seat's
owner on the pull request**, so their veto does not depend on watching the file's history.

**After a seat-file change lands, the only notice is Igor's, posted
when it pulls the lore change.** `lore-pull` (#208) specifies both the pull and that notice. Igor posts nothing on an open lore pull request:
the comment before merging comes from the seat-notice workflow, chosen below. That workflow has
no `push` trigger, for two reasons. A push trigger would mention a lender a second time for a
change Igor also announces. And it would miss the case it was meant for: lore setup lets GitHub
Actions push to the default branch past its pull-request rule, so the reconciliation workflow
can commit merged lore, and such a push uses the workflow's own `GITHUB_TOKEN`, for which GitHub
starts no workflow.

**Chosen: a workflow on GitHub-hosted runners, triggered by `pull_request_target` on every pull
request, and by nothing else.**
It ships as `templates/seat-notice.yml`, and `igor init` installs it beside
`reconcile-on-merge.yml`. Each time a pull request is opened, reopened, pushed to, marked ready
or edited to change its base branch, it lists the seat files the event changes, renames or
deletes, and posts one comment mentioning the owner of each. It mentions an owner again on every
later push that changes their file, and reads no earlier comment to decide. A
push that touches no seat file, or a pull request that touches none, gets no comment.

**The trigger has no `paths` filter, and the workflow finds the seat
files itself with git.** GitHub's path filter can miss a seat file on a large pull request.
Measured 2026-10-19 (task 10.7) in a scratch repository, with a `pull_request_target` workflow
filtered on `seats/**`:

| Pull request | Files | Where the seat file sits in the file list | Ran? |
|---|---|---|---|
| control | 2 | – | yes |
| control, no seat file | 2 | none | no |
| large | 351 | last of 351 | yes |
| large | 351 | first | yes |
| large, no seat file | 350 | none | no |
| very large | 3,101 | after file 3,000, which the files API omits | no: not run after 5 minutes of watching |
| very large | 3,101 | first | yes, within 10 seconds |

GitHub documents the filter as seeing only a pull request's first 300 files. That cut did not
apply at 351 files. At 3,101 files the filter missed a seat file that sorted after the first
3,000, so anyone could hide a seat-file change from its lender by padding a pull request with
3,000 files that sort before `seats/`. The exact cut was not pinned down; 3,000, the pull-request
files API's cap, is the likely value. Because of that cap, the workflow does not list files
through the API either.

Instead it fetches the pull request's commits as git data and compares trees under `seats/`. The
pull request changes a seat file where its head differs from at least one of the newest commits that
the head shares with its base branch (`git merge-base --all`). Two branches that have merged each
other can share several. *Rejected:* comparing with the one commit that git picks by date. Where that
commit holds an old copy of a seat file, a pull request that puts the old copy back shows no change.
A head that shares no commit with its base branch is compared with that branch's newest commit.

Of those files, a push counts as changing the ones that differ between the head before it and the
head after it, and the ones that the pull request did not change before it. *Rejected:* leaving out
the second kind. A push could then change what the pull request does to a seat file with no mention
and a passing run:

- The default branch changes `seats/bob.yaml`, and a push merges that change but keeps the old copy.
- An earlier pull request sets `seats/bob.yaml` to any content in one commit, undoes it in the next,
  and is merged. A second pull request's branch starts from the first of those commits, and a push
  merges the default branch but keeps the planted copy.

Both choices err toward an extra mention: comparing with several commits can count a file whose
copies differ only between those commits. So does a push whose earlier head cannot be fetched, as
after some force-pushes. It counts as changing every seat file the pull request changes, even one
it left alone.

Two changes still pass without a mention, since the workflow runs only for a pull request's own
events and looks only at the event that started it:

- **The base branch takes in a commit that the pull request starts from.** Bob's pull request changes
  `seats/bob.yaml`. A second pull request starts from Bob's commit and puts the old copy back, so it
  shows no change to the file. Once Bob's is merged with a merge commit, the second one undoes his
  change. No run starts then, and a later push that leaves the file alone doesn't count, because the
  pull request already changed the file before it.
- **A run fails, for example because GitHub answered with an error, and the next push leaves the
  file alone.** The failed run stays red on the commit before that push, and nobody is mentioned
  until someone reruns it.

The fetch takes trees and
commits only (`--filter=blob:none`), with no checkout, so no file of the pull request is written
to disk, and git runs no hook or filter from it. Running on every pull request costs one such
fetch per push; on a pull request with no seat file the job exits after the diff.

**No one is mentioned for what another workflow does with its own `GITHUB_TOKEN`.** Whatever a
workflow does to a pull request with that token (opening it, pushing to it, reopening it, marking it
ready or changing its base), GitHub
[starts no `pull_request_target` run](https://docs.github.com/en/actions/concepts/security/github_token).
So a seat-file change made that way can be merged with its lender never mentioned. Where it changes
or adds the file, the lender first hears from the notice Igor posts after the change lands
(`lore-pull`, #208). Where it deletes the file, #208 posts no notice, and the lender hears nothing.
`igor doctor`
cannot report it, since there is no failed run to find. Someone who can push a branch to the lore
repository can do it on purpose: their pull request adds a workflow that pushes the seat-file change
to that same pull request. A person still has to merge that pull request, and the operator guide has
them tell the lender first.

The 3,000-file limit does not reach this comparison. `git diff` with a pathspec walks the two
trees under `seats/` and never pages through a list of the pull request's files; the limit
belongs to GitHub's `paths:` filter and its files API. So no measurement on a padded pull
request is needed, and the workflow's own test uses an
ordinary small pull request that changes a seat file (task 10.9).

*Rejected:* keeping the filter and documenting the gap. The notice is how a lender hears of a
change in time to revoke, and a gap anyone can open by padding a pull request makes it no notice.

`pull_request_target` is the trigger that can comment on a pull request from a fork, which is
where most lenders' and some operators' changes come from. It runs the default branch's copy of
the workflow with a token that can write to the repository, which is exactly why it is dangerous
when a workflow uses the pull request's head: a fork's code or data would run with that token.
So this workflow takes only the names of changed paths from the head, and runs nothing from it:

- **No checkout.** It runs `git`, `gh api` calls and a shell script that are all in the workflow
  file on the default branch. It fetches the head's commits and trees as data, and no file
  content.
- **Only the names of changed paths**, from git's tree comparison above, read NUL-separated,
  quoted, and matched against `^seats/[a-z0-9][a-z0-9-]*\.yaml$` before they are used at all. A
  path is never expanded by the shell, interpolated into the workflow with `${{ }}`, or passed to
  anything but that match and the `gh api` read of the default branch's copy, in the next bullet.
- **The owner comes from the default branch's copy** of each matching file, never from the pull
  request's. A seat file the pull request adds has no default-branch copy, so it mentions nobody.
  Usually its author is the lender, or an operator declaring a seat by hand. Where it is a copy
  of another seat's ciphertext, as in the `eve.yaml` attack above, the notice does not catch it:
  the seat id bound inside the ciphertext does, and Igor refuses the copy.
- **Only a missing default-branch copy is passed over.** Where the default branch has no such file, no
  lender is on record there to tell. The workflow fetches the default
  branch's tree, which lists the seat files that branch has, and calls GitHub's API for those files
  only. The workflow's token gets
  [1,000 API requests an hour](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
  for the whole repository. If each file a pull request adds cost a request too, a pull request
  adding 1,000 seat files would use them all up, and the workflow could not mention the owner of
  another seat file that the same pull request changes. A 404 can still come
  back for a file the default branch loses between the fetch and the read. On any other error from GitHub, or a
  copy that does not parse as YAML, the run fails, because a run that passed would hide that a lender was not told.
- **The token is scoped** to `contents: read` and `pull-requests: write`.
- **No earlier comment decides a mention.** Every workflow of the lore repository posts as
  `github-actions[bot]`, and a writer's pull request from a branch of the lore repository can
  bring its own `pull_request` workflow. So a comment shaped like the notice, even one from
  `github-actions[bot]`, proves nothing about who was told. *Rejected*:
  mentioning an owner once per pull request, which needed exactly such a check of earlier
  comments, so a forged one could keep a later change from its lender.
- **The owner's own change needs no notice; anyone else's does.** An owner is skipped only for
  an event they caused on a pull request they opened. A maintainer's push to a lender's pull
  request mentions the lender.

An owner is mentioned only when the default-branch file's `owner` has a GitHub login's form: the
workflow checks the form, not that the login exists. A seat file written by hand may name an
`owner` of that form that is no GitHub login, since only `igor seat add` and `igor doctor` check
that a login exists. The workflow then mentions a name nobody holds, or a stranger who later
registers it, and the lender hears nothing; `igor doctor` reports such an `owner` so the operator
fixes the file, and the operator guide says to tell such a lender some other way.

**Rejected alternatives:**

- **A line in the pull request template** asking the author to mention the owner. It relies on the
  author, and the author who would skip it is the one making a change the lender would object to.
- **A CODEOWNERS line per seat file without a review requirement.** GitHub would request the
  owner's review, which notifies them. But a code owner must have write access to the repository,
  so a lender contributing from a fork cannot be one, and it brings back the per-seat CODEOWNERS
  maintenance that dropping CODEOWNERS removed.
- **The `pull_request` trigger.** A pull request from a fork gets a read-only token under it and
  cannot comment.
- **A self-hosted runner.** Ruled out for this repository already: a fork's pull request can bring
  its own self-hosted workflow and run code on the server.
- **Igor commenting on open lore pull requests.** Igor watches its roles' sources, not the lore
  repository's pull requests, and a notice that waits on the server being up is no notice when it
  is down. This rejects only the before-merge comment: Igor's notice after a change lands, when
  it pulls it (#208), is decided above.

**The lore repository's default branch requires a pull request before
merging.** Only a pull request's notice reaches the lender before the change lands; Igor's
notice, when it pulls the change, comes after it. `check-a-lore-repository` (#113) reports a
default branch that accepts direct pushes from people. The GitHub Actions bypass that lore setup
grants on purpose is expected, and #113 checks that it is there. #113 also reports a pull-request rule that administrators can bypass.

**A plain token pasted into a pull request is an accepted risk.** It is
public once pushed, before Igor can refuse it at load, and the workflow cannot catch it because it
reads no file content from the head. The lender guide tells a lender this, and to revoke such a token.

**`igor doctor` reports a missing `seat-notice.yml`.** Without it no
lender is ever told of a change, and nothing else fails or reports it. The check reads the default
branch, as the reconciliation-workflow check in `check-a-lore-repository` does.

**A change to `seats/recipient.txt` notifies nobody.** A new public
key affects only tokens encrypted after it lands; every token already on the server stays as it
was. Each lender meets the new key when they next rotate, since `igor seat add` reads it from the
default branch.

## How `igor seat add` opens the pull request

**`igor seat add` requires `gh`, installed and signed in.** It commits
the seat file through the GitHub API on a new branch, in the lore repository where the holder may push
and otherwise in their fork, and opens the pull request with `gh`. Without `gh`, or signed out, it
refuses before reading the token. Igor never holds the lender's GitHub credentials: `gh` holds its
own login.

*Rejected:* GitHub's prefilled new-file link as a fallback without `gh`. The steps before the link
still needed `gh` or a clone, to find the lore repository, the holder's login (which becomes
`owner`) and the public key, which a private repository serves only to a signed-in client. And a
rotation could not use it, because the new-file link cannot replace a file that already exists.

**`--lore <owner/repo>` names the lore repository**, required outside
a clone and inferred inside one from the clone's `upstream` remote, or `origin` where there is
no `upstream`. The command reads a clone only to find the lore repository.
It creates the branch and commits through the GitHub API wherever it runs, so a lender with only Node
and `gh` clones nothing.

*Rejected:* committing locally and running `git push` inside a clone. The clone's git may push with
an SSH key or credential helper of another account than the `gh` login that opens the pull request
and becomes the file's `owner`, and the command would need the API anyway, to commit where there is no
clone. Committing through the API alone costs the holder a local branch in their clone.

## Publishing to npm

**Igor is published as `igor-agent`**, with `bin` `igor`, so
`npx igor-agent@<version> seat add`, with a signed-in `gh`, is a lender's whole install.
`<version>` is the release the lender guide ships with, pinned so a lender never runs a release
newer than the guide (proposal, decision 85). The description is the README's opening
line, verbatim, so the package and the README cannot drift into two pitches (#27).

**The package carries its dependencies inside it** (`bundleDependencies`), so a lender runs the
versions the release was tested with. *Rejected:* shipping `npm-shrinkwrap.json`. npm 12
[no longer reads one](https://github.com/npm/cli/blob/v12.0.0/CHANGELOG.md) and names
`bundleDependencies` as the replacement, and npm 11 also installs the development dependencies that
an `npm-shrinkwrap.json` lists. Measured on 2026-12-31 on macOS, installing from a local registry:

| Package ships | npm | Dependency versions | Development dependencies |
|---|---|---|---|
| `npm-shrinkwrap.json` | 11.16.0 | as locked | installed |
| bundled dependencies | 11.16.0 | as locked | none |
| bundled dependencies | 12.2.3 | as locked | none |

A tag push runs a release workflow on GitHub-hosted runners. It runs the tests, builds the
JavaScript, runs the licence check, and publishes through **npm trusted publishing**: npm trusts
this workflow by its OIDC identity, so no npm token is stored anywhere, and each version gets
provenance linking it to the workflow run and commit that built it. *Rejected:* an npm token held
as a repository secret. Any writer can read a repository secret (*Options rejected*), so any
writer could have published `igor-agent`, which lenders run through `npx`.

**Three jobs keep a dependency's code away from what is published.** An install script could
rewrite the bundled dependencies, so `package`, which builds the tarball, runs none. The tests
need those scripts, so they run in a job of their own, `test`. Only `publish` holds npm's OIDC
identity, and it runs no code from the repository or its dependencies. The jobs of a run share its
artifacts, so code in `test` could upload another tarball in place of the one `package` built.
`publish` therefore downloads by the ID that `package`'s upload got. A replacement has a different
ID, so the download fails: the download action's source says so, but no run has shown it.

**The first version is published by hand**, since npm lets a package trust a workflow
[only once the package exists](https://docs.npmjs.com/cli/v11/commands/npm-trust).

**The licence check covers the package and every dependency.** The package's
own `license` field and each dependency's licence must be on an allowlist kept in the repository,
or the release fails, naming the package and its licence. The allowlist is
MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0, Unlicense and BlueOak-1.0.0.
Any other licence, copyleft included, fails the release until someone adds it on purpose.

## Settled by the agents

These were open questions until the agents settled them, each from the specs and issue #204's
rules, or because it is cheap to reverse.

- **This change's delta specs no longer hold the interim rules for an `igor serve` without worker users.** #175 archives
  before this change, and its rule, in force by the time this change archives, runs every `igor serve` worker
  as a separate Unix user, the worker user. A spec rule for a `serve` without worker users would then describe a case that cannot occur, and
  no test could reach it. Decision 78 still governs this change's code, which is built before #175's: task 3.8b built the guard decision 78 asks for, with the two consequences decision 78 names, and task 8.4a removes that guard once #175 is built. The
  spec keeps the lasting rule, that no worker of a process decrypting a token can read the key,
  now with a scenario under `igor serve`. The clause and four scenarios that described the
  interim state are removed: *`igor serve` without worker users decrypts no lent seat*, *A role
  whose only seat is lent is refused without worker users*, *igor budget shows a lent seat
  unused without worker users* and *Without worker users, a removal kills the worker's process
  group*. They sat in `ADDED` requirements, which are not in force until this change archives, so dropping them removes nothing anyone relies on.
- **Requirement titles stay as they are.** *The worker is given an explicit environment holding no
  credential but its seat's token* denies something its body
  allows, the proxy URL's user info. A title names a
  requirement and only its body is the rule, so an inexact title does no harm. Renaming it later costs no more than
  renaming it now.
- **Decision records are left to spec-check's archive pass.** A decision record is a capability's `decisions.md`, holding the reasoning behind its requirements; at archive, spec-check moves such reasoning out of `design.md` into it. The reasoning for *A condition clears by not recurring, and a probe is what observes that* and *A condition's scope is its cure's scope* is not in `design.md`, so whoever archives this change checks that the `stuck-conditions` decision record holds it.

## Reasoning the requirements do not carry

Each paragraph explains the requirement it names in bold, including requirements of #101 and of triage that this change modifies. The requirement states the rule; this
is why.

**A person's command without key access shows seats not checked.** An operator other than the
service user usually cannot read the file `seatKey` names, so `igor budget` run by them shows each
lent seat as not checked. A failed read in that process says nothing about the seat, which is why
it is never shown as unreadable on that ground.

**`igor seat add` lends a seat in one step.** The `owner` it writes comes from `gh`, so it is
always a GitHub login. A hand-written seat file's `owner` may not be one, which is why `igor doctor`
checks each owner.

**A spend with no seat behind it is not made.** The rule tests only whether the gate named a seat.
Every seat file names its token, so a seat the gate names always has a credential of its own; what
has no seat behind it is a call the gate refused to choose one for, such as one for a role whose
every seat is at its line. It is the spending side of the rule that a seat Igor cannot read a token for is reported, not replaced (*A seat Igor cannot decrypt is unreadable and passed over*): a seat whose
token is unavailable is reported unreadable and nothing is used in its place, and likewise a seat
the gate did not name cannot be charged and a credential no seat names cannot be attributed. It
matters most for a model call that does not go through a worker, such as triage's model stage,
which would otherwise reach a stored login with nothing in the record naming what paid.

**A spend with no seat behind it is not made**, continued. Attributing such a spend instead of refusing it is
rejected. A record saying an unnamed login paid is honest about a call that should not have been
made, leaves the seat's `budget_share` ceiling unenforced, and does nothing on a host with no stored
login. There the call fails with `claude`'s message about not being logged in, which misleads: the
real cause is that the gate is holding every seat back.

**A spend with no seat behind it is not made**, continued. A deployment that declares no seats is not exempt
because a stored login is whatever account last signed in on that host, a pay-per-use API key or a
person's own subscription, and nothing records whose it is.

**Seats are named configuration entities with an owner and a reserve.** A reserve is one setting,
read by one rule, on every seat. On a lent seat it holds capacity back for the holder. On a seat
nobody works on it holds capacity back for work that arrives later in the window, so Igor's use
is spread across the window rather than spent as work comes. A seat's reserve is 0 unless its file
names one, because spending early is not waste when the work is there. At 1 the whole window is
held back just after its reset and released evenly across its length, so the window is spent
evenly.

**The texts a lender reads say that runs under way can go past the reserve, and not which runs.**
Those texts are the prompt for the reserve, the comment in the seat file and the notice comment
(tasks 7.1b, 7.3 and 10.1). Under #143 a worker already running when the seat reaches its line
finishes its run. #150, built after this change, also lets a run make some model calls past the
reserve once its worker has finished, such as a fix round (*A call admitted with the run before it
may spend into the reserve*). The three texts stay true either way, which matters because a lender
agrees to these texts when lending, and nothing asks for that agreement again once #150 is built.
`docs/seats.md` gives the details, so a change to them edits one page.

**`budget_share` is a ceiling, not a reservation.** The reading counts the owner's use too, so on a
shared seat a role reaches its ceiling sooner than its own spend alone would carry it, which errs
toward holding the role back. Reservations are rejected: they idle capacity a quiet role is not
using, and adding a role would mean editing every other role to make room. A ceiling composes,
inherits monotonically like every other permission, and needs no coordination when the fleet
changes.

**`igor run` probes no seat.** It never spends a seat file's seat, so it needs no
reading of one, and its own seat, at reserve 0, may be spent with no reading (*No reserve holds back the implicit seat of `igor run`*, *`igor run` spends its own
token as an implicit local seat*, *A lent seat is decrypted only where the worker has a user of its
own*).

**A seat whose file Igor cannot use is not probed.** Only a later lore read clears its condition, by finding
the file good or as *Removing a broken seat file clears its condition* says, and until then seat choice never picks the seat, so a probe would read a seat nothing can spend.

**A read-cleared condition opens on a failing read and clears on a passing one.** A read is its
own observation of the cure. A probe item takes work to find out whether a fault recurs; a file
that reads cleanly has already shown it. A seat under such a condition is never chosen and never
probed, so reading its file again, or finding it removed, is the only observation there is.

**A condition that recurs stops the affected scope from taking new work.** An Igor stuck on its
own configuration is not stuck on anything an item can fix: the loop claims, spends a worker and
hands back every poll interval, and each attempt notifies a person who cannot act on it either. A first occurrence is information: the handoff naming, say, a refused command is how the cure is found. The twentieth is waste. A refused
App credential opens at once because an Igor whose App is refused can do nothing on GitHub, so no
item it takes could find the cure.

**The worker is given an explicit environment holding no credential but its seat's token.** The
worker edits files in a disposable tree; claiming, commenting, branching and publishing happen in
the loop afterwards with the loop's credentials, so an inherited environment is credentials
nothing in the worker uses, one shell command from a worker an item's text has steered. The
search path and home directory hold no credential, and a missing toolchain variable shows as a
toolchain error, never as the worker authenticating as something else. A proxy URL's user info is
passed because a proxy that needs it is the worker's only way to the network, and it opens only
that proxy, none of the Igor's surfaces. #217 registers it for redaction, so a worker that
prints the URL leaks nothing into what the Igor stores or posts.

**Triage's model call is made only where a seat can pay for it.** The boundary sits at the model
call because no earlier place works. Comments are fetched per discovered candidate, and triage's stop and deferral checks, which come before the model call, both read that fetch. An Igor that stopped discovering while out of
capacity would stop reading comments too. A stop directed at it, or the reply that answers a
handed-back item, arrives as a comment on a discovered item, so it would go deaf exactly when
somebody is most likely trying to reach it. Cost is not the reason for the gate: triage costs
cents against items costing dollars, and a rule derived from those figures would call it too cheap
to gate. The reason is that finding work it cannot take is wasted motion, and a spend no seat can
be named for is outside every ceiling the budget exists to impose.

**A cycle that triaged nothing says why, and when triage can resume.** An Igor that goes quiet for
hours without explaining itself is a second failure on top of the first. Telling spent seats from
unusable ones separates a fault the operator fixes from a wait they only have to understand: only
spend means the budget ran out, and an operator sent to look at spend for a role no seat serves
looks in the wrong place. Without the report, an operator who ran `claude` by hand would see only
its complaint that it is not logged in, since no seat token is in their shell, and would sign in
on a host where Igor never uses a stored login and whose only problem is that every seat is held.

**A candidate left untriaged is not a candidate triage decided about.** An item dropped before
anything examined it holds back the source's watermark, the point triage has read up to; every other skip is a decision, and the edit or reply
that reverses one lifts the item by itself. Nothing about an untriaged item produced the outcome
and nothing about it will change to lift it, so a mark allowed past it drops it for good, which
would make skipping the call worse than the spend it prevents. This is the reading of *Running
out of budget is not a decision about the item* one stage earlier. Where the cap is the reason,
leaving the newest is not a preference about which work comes first: a mark held below an
arbitrary remainder is pulled under candidates the same cycle triaged, so the next cycle triages
them again and the backlog never drains; taking the oldest first puts the cap above everything
decided, so the backlog clears a cap's worth at a time. Holding back fails in one case, a tie: tracker timestamps are seconds, so one bulk edit ties a page of items, and no instant lies
between an untriaged candidate and one its source triaged. Holding it would buy the same verdicts
every cycle for as long as the tie lasts. This is a limit the clock imposes, not a result worth
keeping: narrowing what counts as separable brings the loss back. Separability is judged by the
candidate's own source's verdicts because marks advance per source; a comparison across every
source's verdicts concedes candidates their own source could have held cleanly. A call that was
made and failed is a different fact, since the item was examined and paid for, and is #78's
matter.

**The check says whether the server's key matches the committed one.** A mismatched key fails
silently: every token encrypted from then on is unreadable on the server, and nothing says so until
each seat is reported unreadable in turn.
