## Context

The proposal says what must be true, and opens with the decisions, who made them and the
alternatives they turned down. This file gives the reasoning, for the parts that could be built more
than one way: how a token reaches the server, how a seat is chosen without pools, and what a
lender's control over their seat rests on.

**Build order.** Building is when a change's code lands.

- This change's code is built on `read-seat-windows-from-the-stream` (#143), which contains
  `condition-backoff` (#101) and `probe-claim` (#228).
- Registering tokens for redaction waits for the code of `redact-state-branch` (#217), and the
  additions to `igor doctor` wait for the code of `check-a-lore-repository` (#113).
- `worker-user` (#175) is built after this change, because it hands a worker its seat's token. Until
  this change removes `token_file`, `token_command` and a `token_env` of any name, a seat's token
  could be the GitHub App's key, which would then reach a worker, and building this change first
  closes that sooner (proposal, decision 11).
- `pinned-skills` (#174) is built after #175. Its startup check assumes this change's rule that every
  call spends a seat, as #174's decision 30 says.

**Archive order.** Archiving is when a change's requirements enter `openspec/specs/`.

- #175, though built after this change, archives before it, because this change's deltas modify
  requirements #175 adds. So this change's specs build on #175's text.
- #174 archives after this change: no delta here modifies a requirement of #174's, and #174's specs
  cite rules of this change's.
- `lore-pull` (#208) archives after this change, so between the two archives the in-force specs use its
  term *lore read* without defining it. The repository's owner permits that, and issue #204 records it
  (proposal, decision 81).

**Terms.**

- A seat's *line* for a usage window, from #143, is the share of the window Igor may spend. It rises
  from `1 − reserve` just after a reset to 100% at the next reset, using the larger of the seat's and
  the role's reserve.
- A *reading*, from #143, is the percentage of the window already used, as last observed since that
  window reset.
- A *lore read*, from #208, is a process loading its configuration, role files and seat files from one
  commit of its lore checkout.
- *Headroom* is defined in *How a seat is chosen without pools*, below.

## How the token reaches the server

**The holder encrypts their token to the server's public key, and the ciphertext goes in their
seat file,** as `encrypted_token`. Delivering the token needs no GitHub secret, workflow or runner. A
lender needs no access to the lore repository beyond opening a pull request, so they can contribute
from a fork.

1. The server has an age X25519 keypair, made with `age-keygen` as the service user. The private
   key stays on the server at the path `igor.config.yaml` names as `seatKey`. The public key is
   committed as `seats/recipient.txt`.
2. The holder runs `claude setup-token`, encrypts the token to that public key, and opens a pull
   request adding `seats/<id>.yaml` with the ciphertext in it. `igor seat add` does all of it.
3. Once the pull request merges and the server's lore checkout has it, Igor decrypts the token on
   each lore read: at start, and at each cycle start where `lore-pull` (#208) makes a lore read. It
   holds the private key in memory. A worker or a probe gets the plaintext Igor holds from that
   read, and starting one decrypts nothing.

To rotate, the holder runs `igor seat add` again, which opens a pull request replacing the file's
ciphertext. To revoke, a lender revokes the token at Anthropic, through the claude.ai web interface.
The operator can also remove the seat file, which takes effect once Igor reads the lore checkout
without it. No guide promises how soon Anthropic refuses a revoked token (proposal, decision 18).

**Measured 2026-12-31 (task 1.3): a revoked token was refused on the next call.** A throwaway token
from `claude setup-token` made a model call that worked. It was then revoked through the claude.ai web
interface, and the same call, made right away, was refused. This was one token, tried once. The exact
times and what `claude -p` printed for the refused call were not recorded. Nobody has tested a run
that is already under way when its token is revoked.

**The error text, from task 9.4a.** Its 19 GET requests (the table in *What a lender's control rests
on*) were repeated after the token was revoked on claude.ai:

- `/api/oauth/usage` answered 429, as it had while the token was live.
- The other 18 answered 401 `authentication_error`, "OAuth access token has been revoked.", among them
  `/v1/models` and `/api/claude_code/policy_limits`, which the live token could read.
- A made-up token gets the same status and type with the text "OAuth access token is invalid."

None of these requests went to `/v1/messages`, so they don't show what `claude -p` prints or puts in
its stream for a revoked token.

### The server's private key is the whole protection

Anyone who can read the lore repository can read a seat file, and on a public one that is anyone at
all. Only the private key keeps the token secret, so its handling is the part of this design an
operator must get right:

- **Who can read it:** the service user and root. The file is `0600`, owned by the service user.
- **Backup:** kept somewhere off the server that only the operator can read. If the key is lost, every
  seat is unreadable until its holder re-encrypts to a new key.
- **Rotation:** a new keypair, the new public key committed, and every holder re-encrypting with
  `igor seat add`.
- **A leak:** treat every seat token as leaked. Rotating the key is not enough, because the old key
  still reads the old ciphertext. Every holder also revokes their token at Anthropic and issues a new
  one.
- **Who must not read it: the worker.** A worker running as the Igor's own user could read the key,
  and with it every lent token. `worker-user` (#175) runs each worker under `igor serve` as a Unix
  user of its own. Without those worker users `igor serve` decrypts no lent seat (proposal, decision
  78). `igor run` never decrypts one, because its worker always runs as the Igor's own user (*`igor
  run` spends its own token*, below). So a lent seat is usable only once #175's worker users exist.

**A token Igor cannot decrypt makes its seat ineligible**, whether the cause is no `seatKey`, a key
file Igor cannot read, a wrong key or a corrupt file. Seat choice never picks the seat, #143's probe
skips it, and it is under the condition `seat:<id>:decrypt`. What the condition's report says depends
on whose cure it is:

- **A wrong key or a corrupt file:** the cure is for the lender to lend the seat again, which
  encrypts the token to the committed public key. The report names the seat and says so. Where the
  server's private key does not match the committed public key, lending again cures nothing until
  the operator corrects that, and `igor doctor` reports the mismatch to them. The report does not
  name the lender, because a handoff may quote the report on a public issue. The operator finds the
  lender's login in `igor budget`.
- **A missing `seatKey` or an unreadable key file:** the operator cures it, and the report names the
  key, in the wording task 3.4 gives.

**Lore reads open and clear that condition.** Under #101 a condition is a fault recorded so every
Igor sees it. #101 opens a seat's condition when handoffs, which return an item to a person, keep
naming the same fault. It clears the condition with #143's probe, the minimal model call that reads
how full a seat is. Neither reaches a seat that is never picked and never probed. So Igor opens this
condition when a lore read fails to decrypt the seat's file, and clears it when a later lore read
finds the file removed or decrypts it, as when the lender re-lends (*Removing a broken seat file
clears its condition*).

**The condition stops no role** (*A seat's condition spares a role with another seat*, in the
`stuck-conditions` delta). A role with no other usable seat hands off. Where a reading holds back
another of its seats, such as one at its line, that is a budget handoff, which states when that seat's
capacity returns and names the condition too. Otherwise it is a condition handoff, naming the
condition and its cure, with no return time, since no reset brings the seat back. Graceful-handoff's
rule that a budget handoff states when capacity returns does not reach a condition handoff.

**A process with no token for an eligible seat reads its file first.** Every Igor process rebuilds
the conditions from the one execution log, but holds only the plaintext of its own last read. So
when one process's read fails and another's passes, the condition clears, and the failing process
finds the seat eligible with no token for it. Since the other process's read shows that the file can
be decrypted, it reads that seat's file again before using the seat, from the commit it last
applied, at most once a cycle:

- A pass gives it the token.
- A failure passes the seat over for this process only, and opens nothing (proposal, decision 71).
  Another process's read has just shown that the file decrypts. Reopening the shared condition would
  take the seat from every process that holds a good token, and the two processes would reopen and
  clear it in turn until they agreed. They disagree mostly while one has applied a newer lore commit
  than the other, which ends at the other's next cycle.

### Ciphertext in git history adds little risk

Ciphertext stays in history forever, readable by anyone who later holds the key. But a decrypted token
is useful only while it is valid: a `setup-token` expires after a year (#145), its holder can revoke it
at any time, and after a rotation the old ciphertext decrypts to a dead token. So history exposes only
tokens still valid when the key leaks. Every design exposes those to a compromised server, because the
server must hold every token it uses.

### Options rejected

- **Plain repository secrets:** every writer can read every token, since a workflow on any pushed
  branch runs with the repository's secrets and can send them anywhere.
- **Secrets delivered by a deploy workflow on a self-hosted runner:** on a public repository a
  fork's pull request can bring its own `runs-on: self-hosted` workflow and run code on the server,
  which holds every decrypted token. The only guards are a private repository or an organization's
  runner group restricted to the deploy workflow, and this project's own lore repository,
  `igor-lore`, is public and on a personal account, which has no runner groups. Lenders would also
  need `write`, to set a secret.
- **A pull model,** where a GitHub-hosted workflow publishes a short-lived ciphertext artifact and
  the server polls for it: it costs a workflow and repository secrets, and the artifact's short life
  does not stop a determined attacker, who can copy it while it lives.
- **Environment secrets restricted to `main`:** safe, but only an admin can add a seat.
- **A secrets manager with write-only drop paths:** needs another service.
- **A one-time drop page on the server:** needs a public endpoint, which Igor's polling design
  avoids.
- **Each holder runs their own runner:** breaks the rule that nothing keeps running on a seat
  holder's machine: no runner, daemon or scheduled job. A one-off command, such as `igor seat
  add`, is fine.

### An operator's own seat may name `token_env` instead

A seat file carries `encrypted_token` or `token_env`, never both. `token_env` names a variable in
the server's env file whose value is a plain token; Igor runs no command to get it. It serves two
cases: a token the operator holds and puts there by hand, such as the one for `igor-lore`'s `adam`
seat or for a fleet seat bought for the team, and a token a secret store writes there. *Rejected:*
requiring ciphertext in every seat file. An operator would encrypt their own token to their own
server only to decrypt it again, and a token from a secret store would need re-encrypting each time
the store rotates it.

**Removing a `token_env` seat removes its variable too** (task 9.3). Unlike ciphertext, nothing binds
the variable to a file. If the seat's `IGOR_SEAT_<ID>` variable stayed in the env file, a later pull
request adding a file of the same id, naming `token_env`, would spend that leftover token on whatever
roles and reserve it sets.

**A seat file naming neither key is refused.** It would spend whatever login the server holds, which
can be a pay-per-use API key. *Rejected:* allowing such a file behind a flag the operator sets.

**Igor never uses a stored Claude login, and no organization is exempt.** Where no seat is declared,
no role has a seat, so the configuration fails validation. `igor serve` then refuses to start unless
`lore-pull` (#208) gives it an earlier commit that passed validation. An organization with no
lenders declares one seat itself. The operator makes a token with `claude setup-token`, signed in to
the organization's own subscription, and declares it with a `token_env` seat file, or with `igor
seat add` once `igor serve` has worker users (proposal, decision 78). The operator guide gives those
steps.

`igor run` never uses a stored login either, even on a developer's machine that has one. #174's task
0.3 measured that Claude Code uses the token Igor passes: a valid token wins over the login, and an
invalid one fails rather than falling back to the login. If a later version preferred the login,
that would be a bug to fix (proposal, decision 45, which names the version measured).

### `token_env` is fixed by the seat's id

A seat file's `token_env` must be `IGOR_SEAT_` plus the id, uppercased, with every character
other than a letter or digit replaced by `_`. `deploy/env.example` states the same convention. A seat id
holds only lowercase letters, digits and hyphens, so no two ids map to the same name.

Without this rule, a contributed seat file could name `GH_TOKEN`, and Igor would hand the GitHub
token to `claude`. Or it could name another seat's variable, and spend that seat with a reserve and
roles its holder never chose. Both are one line in a file an operator may merge without much
scrutiny, since lending is meant to be easy.

### A malformed seat file takes only its own seat out

A seat file is malformed where it names no token, has an `id` field, an unknown key or a reserve
outside 0 to 1, lists the org base (`org.yaml`, the role others extend) in `roles`, or does not parse as YAML. Its seat is under the
condition `seat:<id>:file`, which is *read-cleared*: a later lore read clears it. The configuration
loads, so roles with other seats keep working. Refusing the whole configuration would, for one file,
stop every role at start, and under `lore-pull` (#208) refuse the whole pull.

**A plain token pasted into `encrypted_token` does refuse the whole configuration.** The refusal
says that the token is now in git history and that its holder must revoke it, and the operator, who
reads it, has to pass that on. A condition on one seat is too easy to miss. Where `token_env` may
hold a pasted token, the refusal says the same but takes only that seat out: Igor cannot tell a
pasted token from a mistyped variable name, and stopping every role over a typo costs too much.

**The condition's report names the file, says it is malformed, and quotes nothing else from it**, since
a handoff may carry it to a public issue. The refusal's own text, which names the key or value at fault,
goes only where the operator reads: the configuration's validation, `igor doctor` and `igor budget`.

**A file whose name is not a seat id names no seat.** Every such file shares one condition,
`seats:filename`, whose report names none of them. Its `roles` are not read.

**A seat keeps serving its other roles where its file lists a name with no role file.** The name may be
a typo, or a role whose file was deleted. Once a role file with that name exists, the seat serves that
role too, with no edit to the seat file. *Rejected:* calling such a file malformed.
Deleting or renaming one role's file would then take every seat that lists the role away from all its
other roles. No holder would be told, because the notice workflow speaks up only for a pull request that
changes a seat file. The cost of this choice is that a typo is easy to miss, since the seat stays in
use: only `igor budget`, `igor doctor` and the refusal of a role for want of a seat show the name.

**A role whose only seat file is malformed hands off rather than stops.** Where the file's `roles` is
still valid, the roles in it have a seat, though none may draw on it. Where the file's
`roles` is not valid, or where the file's name is not a seat
id, Igor cannot tell which roles the file was meant to serve. So while such a file is present, a role that no other seat file lists is not refused
at load for want of a seat. It hands off naming the open conditions on malformed seat files
(proposal, decision 72).

### The ciphertext is one line, and says what it is

`encrypted_token` holds the binary age ciphertext, base64-encoded on one line with no wrapping, so
it sits in YAML as a plain scalar. Igor checks that it begins with `YWdlLWVuY3J5cHRpb24ub3JnL3Yx`,
which is `age-encryption.org/v1`, the start of every age file, in base64. A value that does not is
refused at load as a pasted plain token.

*Rejected:* ASCII-armored age (`age -a`). It is multi-line and its parser rejects re-wrapped lines,
which a YAML block scalar indented wrongly produces.

### The ciphertext names its seat

`igor seat add` encrypts `<id>:<token>`, not the bare token. On decrypting, Igor splits at the first
colon, which no seat id can contain, and refuses the seat unless the id is its file's own. A refused
seat is under `seat:<id>:decrypt`, like any seat Igor cannot decrypt.

The id stops one attack. Ciphertext is public, so anyone could copy `seats/bob.yaml`'s
`encrypted_token` into `seats/eve.yaml`, list other roles and set `reserve: 0`, and spend Bob's
subscription on terms Bob never set. Bob would not be told, because the workflow that mentions
owners (*The notice workflow*, below) reads an owner from the default branch, and `eve.yaml` is not
there yet. With the id inside, `eve.yaml`'s plaintext says `bob`, and Igor refuses it.

*Rejected:* refusing two seats whose tokens decrypt equal. That catches a copy only while the
original file is still there, and says nothing about which file is the copy.

### Encryption and decryption use the `age-encryption` package

The package is Filippo Valsorda's TypeScript implementation of the age format. *Rejected:* shelling out
to `age`, as Igor does to `git`, `gh` and `claude`. A lender runs `npx igor-agent@<version> seat add` on
their own machine, and with the package they need only Node and a signed-in `gh`, no `age` binary. Igor
itself only encrypts and decrypts; the operator makes the server's keypair once, with `age-keygen`.

The decrypted token lives only in the Igor process and the worker it spawns. Nothing writes it to disk
or to an argument list.

**Measured 2026-10-18 (task 1.1): the package and the `age` CLI read each other's output.** On
macOS (arm64, `age` 1.3.2) and Linux (`node:22-bookworm`, Debian's `age` 1.1.1), with npm
`age-encryption` 0.3.1:

- `age-keygen -y` derives the same recipient as the package's `identityToRecipient`.
- `age -r <recipient> | base64 | tr -d '\n'` produces a value starting
  `YWdlLWVuY3J5cHRpb24ub3JnL3Yx`, and the package decrypts it after `base64 -d`. The `tr -d '\n'` is
  needed because GNU `base64` wraps at 76 columns.
- What the package encrypts, `age -d` decrypts.
- Ciphertext made on macOS decrypts on Linux, by the package and by the CLI.

The release requires Node 26 (proposal, decision 19), which this did not measure. The round-trip tests
of task 3.6 run on the release's Node.

### Decryption composes with #101's credential condition

#101's *A seat's refused credential is a condition on that seat* keys the condition by a full
SHA-256 hash of the credential the seat resolved. For a lent seat that is the decrypted token, as *A
seat's token travels as ciphertext in its file* requires, never the ciphertext. age encryption is
randomized, so re-encrypting the same token gives a different ciphertext. A hash of that would read
as a new credential and clear the condition, though the provider would refuse the token again.

### `igor run` spends its own token

`igor run` takes its token from `IGOR_RUN_TOKEN` in its own environment, as an implicit local seat
with no file. Nothing about it goes in the lore repository. Without the variable it refuses to start,
naming it.

It spends no seat file's seat, one rule that covers every kind:

- **A lent seat:** Igor decrypts none there, because the worker runs as the developer's own user and
  could read the key.
- **The operator's `token_env` seats:** they name variables only the server sets.
- **A seat file of the developer's own:** it would show their seat, and the roles it serves, to every
  reader of the lore repository.

**The implicit seat's id is `_run-` and the full SHA-256 hash of its token.** Every developer's run
records its usage readings on the one shared state branch, under the seat's id. With one id for all
of them, one developer's spent subscription would hold back another developer's run. The hash tells
them apart and names nobody, and the state branch already holds the same kind of hash for a token
the provider refused. No seat file's id can start with `_`, and a condition on a seat is recorded
under a name that holds the seat's id, such as `seat:<id>:decrypt`, so a condition on the implicit
seat can never be taken for, or clear, a seat file's.

**Its reserve is 0, and the role's own `reserve` does not apply to it.** `igor run` makes no probe,
so a reserve would hold the seat back until a reading arrived, and the run that would record one
could not start. At reserve 0 a new token, which starts with no reading, is spent all the same.

**`igor run` refuses to start where it can read the file `seatKey` names.** If somebody ran it on
the server as the service user, its worker would run as that user too, and could read the key and so
every lent token.

## How a seat is chosen without pools

**Grouping.** A role's seats are every seat whose file lists it in `roles`. A role naming `seat:
<id>` draws on that seat alone, and that seat's file must list the role. Otherwise `seat:` could
claim a seat with nothing in the holder's own file showing it. A role naming a seat that does not
list it is refused at load, naming the seat file to change.

**Priority.** Among the seats that serve the role and that no rule passes over, the Igor picks
the one with the most headroom:

1. **Eligible** means every rule but this ranking lets this role spend on the seat now. Those rules
   are listed here. The `seat-budget` requirement *A role with no eligible seat stops only on
   conditions no read clears* restates none of them, and cites #143's *A role has a seat it can
   spend when the gate would choose one now* instead.
   - #143's line, set by *A window's reserve line is 1 − r × remaining*. A seat with no reading is
     eligible only as item 3 says.
   - `budget_share`, a ceiling on what the role may use of the seat.
   - #101's open conditions on the seat, such as a refused credential or a token that cannot be
     decrypted.
2. **Headroom** of a window is the role's line on that seat minus the reading, in percentage
   points. A seat's headroom is the smallest over the windows it has, because the window with
   the least room is the one that stops it. A seat with no session window is ranked on its week
   alone, as #143's *A seat with no session window is judged on its week alone* judges it.
3. **An eligible seat with no reading** of a window it has counts as 0% used there, so its headroom
   there is its line. Only a seat whose line uses a reserve of 0, because both the seat's reserve and the
   role's are 0, is eligible without a reading: its line is 100% throughout the window, and no reading
   could be above it. Such a seat is usually a new one that no person also uses, and its first run gives
   it the reading that ranks it from then on.
4. **Ties** go to the seat whose week resets soonest, because capacity left at the reset is lost. The
   week decides because a session refills within hours. A seat with no known week reset sorts after every
   seat with one. Seats still tied are taken in id order, so the choice is the same on every Igor.
5. **A seat whose `token_env` variable is unset or empty ranks after every seat that has a token**,
   whatever their headroom. A run on it cannot start, and since it is never spent from, its headroom
   would stay high: ranked by headroom alone, it could be chosen while a seat that works waits.

   It stays eligible, which changes #143's rule that a seat whose token is missing is passed over. Where
   no seat with a token is eligible, an item that needs no triage, such as one a person handed over, gets a
   run that fails before a worker starts. Its handoff on the item names the seat and the variable, so the
   people waiting on that item learn why nothing is being done; the cycle report and `igor budget` reach
   only whoever runs the Igor. The item is not deferred, so once the variable is set it can be handed
   over again at once. After three runs in a row, on this item or others, have failed so, #101's condition
   `seat:<id>:token` keeps the seat out until a probe is due.

   An item the role finds by itself needs a triage call first, on the same seat. That call is not made, so
   the item waits untriaged with nothing posted on it, as it would if the seat were passed over. No run is
   recorded, so this never opens the condition. *Rejected:* passing the seat over, as #143
   does, because a handoff on a handed-over item would then not say which variable to set.

   Igor cannot ask the provider how full such a seat is, so it judges the seat on the observations
   recorded earlier. A window with an unreset reading is held against its line, as any seat's is. A window with none counts as 0% used, and
   the seat is eligible only where its reserve for the role is 0 (item 3).

**With no eligible seat, a role hands off any item it holds, or stops taking work.** It stops, as
#101 says, only when conditions keep out every seat serving it and none of them is read-cleared. In
every other case, such as every seat at its line, or some seats under a condition and the rest at
their lines, it hands off, and the handoff names each condition. There are two kinds. A *budget
handoff* states the hour when a seat's capacity returns, where that is known. A *condition handoff*
gives the conditions as its reason, and no hour.

**A seat whose condition is due a probe makes a budget handoff.** Once a condition's cooldown has
passed, it is due a probe and keeps its seat out no longer, because the next item the seat takes is
the probe. If that seat still cannot be chosen, its reading is what blocks it, as where the seat is
at its line. So the handoff states the hour the seat is back, and names the condition too. The cost
is that this hour can be too early, if the probe meets the fault again (proposal, decision 87).

An Igor whose clock is more than 2.5 minutes off bids for no probe, so it cannot take that next
item. It keeps the seat out as if the cooldown were still running, and its report says that the
clock is why. An Igor with a right clock can still take the probe.

**A role at its `budget_share` ceiling is back at the window's reset.** The ceiling is measured
against the window's reading, which falls for certain only at the reset, so the reset is the one
hour known to end it. The provider sometimes empties a window sooner; once a reading shows that, the
role works sooner. Where the window is at its reserve line too, the reset still gives the hour,
because the line lets work start again at the reset or before it. Where the reset is not known, the
ceiling gives no hour. If the window is at its line too, the handoff states the hour that #143 gives
for the line, one window length after the reading. A seat is back once both its windows let the role
work, and a role once its first seat does. *Rejected:* giving no hour for a ceiling, which hid an
hour that was known; and giving the hour of the other window alone, at which the role would still be
at its ceiling; and estimating an hour where the reset is not known, since the case is rare, "not
known" is true, and an estimate needs more code.

**A seat one Igor cannot read is out of use for all of them.** Here, to read a seat is to read its
file and decrypt its token. Igors on one server share its key file, so what one cannot read, none
can. The exception is an Igor started before the key file was fixed: it still holds the old key, and
can keep the seat out for the others until it restarts. Where roles run on different servers and
share a lent seat, a wrong key file on one server keeps that seat idle for the others, until an Igor
that can read it makes its next lore read, its reading of the seat files. In the same way, an Igor
started later from an old checkout, whose seat file still has the fault, can reopen a condition that
another Igor has cleared, and the seat is idle again until an Igor that can read it makes its next
lore read. If either happens in practice, change the design so that each Igor goes by its own last
read.

**One place judges the seats.** `src/evaluate.ts` judges them on their files, their readings, the
execution log, the capacity log and the time. The gate, `igor budget` and the handoff of a refused
run all call it. Each condition from `src/conditions.ts` carries one field, `next`. It says what
will show whether the condition still holds, and when. Where nothing this Igor can do will show
that, as when its clock is off, it says why. Every report takes its words from that field, so two
reports cannot disagree about one condition.

Most headroom prefers a seat at reserve 0 over a lent seat with a reserve, without anyone ordering
them: a lent seat's line sits lower, so it has less headroom at the same reading. It also spreads
load, where a listed order would drain one seat before touching the next.

*Rejected:*

- **Pools, or an `order` key, beside the seat files.** Either gives the operator an ordering the lender
  never stated. A holder who wants their seat used last raises its reserve, which lowers its headroom.
- **A `dedicated` key for a seat no person uses.** It would do nothing: any seat may keep a reserve,
  every seat's reserve defaults to 0, and this ranking already prefers a reserve-0 seat at the same
  reading.

## What a lender's control rests on

**The lender states the terms, and revoking the token is their veto.** Their own pull request adds
`seats/<id>.yaml` with the roles their seat serves and the reserve it keeps, in a file whose history
shows who changed what. Afterwards the operator can edit that file like any other, and nothing in
Igor or GitHub asks the lender first. Revoking the token at Anthropic ends the seat, wherever the
token is and whatever any file says. A veto is only as good as the lender's chance to use it, so a
pull request changing their file mentions them (*The lender hears about a change to their seat
file*, below).

*Rejected:* a CODEOWNERS line per seat file, with code-owner review required, so the lender approves
every change. It needs settings only an administrator controls and can turn off, checks to notice
when they are off, and a stand-in for a lender without a GitHub account. A lender rotating their own
token would wait on a review only they could give. Revoking needs none of that, and works the same
without a GitHub account.

**Measured 2026-12-31 (task 9.4a): what a `setup-token` can read.** A fresh token from `claude
setup-token` was tried with 19 GET requests: `/v1/files` and the other paths below on
`api.anthropic.com`, and two on claude.ai. A made-up token got a 401 "OAuth access token is
invalid." from every one of them, so any other answer below means that the address recognized the
real token. The 429 is the exception: that address also gave it to the revoked token, so it does not
show that a token works.

|answer|address|
|-|-|
|200|`/v1/models`, the list of models; `/api/claude_code/policy_limits` (fields `restrictions`, `compliance_taints`, `monitoring_notice` and `defaults`; no field's value was looked at)|
|404 `not_found_error`|`/api/claude_code/settings`|
|429|`/api/oauth/usage`|
|403, missing scope|`/api/oauth/profile`, `/api/oauth/account/settings`, `/api/oauth/claude_cli/roles`, `/api/claude_cli/bootstrap`, `/v1/files`, `/v1/messages/batches`, `/v1/mcp_servers`, `/v1/environment_providers`|
|401 "OAuth token lacks a scope this endpoint accepts"|`/v1/code/sessions`, `/v1/code/triggers`, `/v1/agents`|
|403, this kind of token not accepted|`/v1/organizations/users`, `/v1/organizations/api_keys`; on claude.ai, `/api/organizations` and `/api/account`|

- The 404 does not show that the token lacks permission, only that nothing was found. Where the
  account's organization has managed Claude Code settings, the token may be able to read them. That
  is untested.
- The 429 says nothing about what the token may read. When an earlier `setup-token` was tried
  there, it was refused with a 403 for a missing scope (`docs/architecture.md` §6.3.3).
- Three addresses gave this live token a 401, so a 401 from them does not by itself mean that a token is
  dead. Igor's rules count a 401 as a refused credential only when a model call gets it: a worker's run
  or a seat's probe.
- Nothing that creates or changes something was tried, such as making an API key.

Claude Code's [authentication page](https://code.claude.com/docs/en/authentication) also says that such a token
can't establish Remote Control sessions or fetch claude.ai connectors.

**Whether Anthropic's terms allow lending is not known.** The proposal's *Why* quotes the terms and
gives Igor's own reading: a lent seat's use stays its lender's own, since the lender states, in
their own pull request, which roles the seat serves and what reserve it keeps, and can revoke the
token. Nothing from Anthropic confirms that reading.

**A lender with no GitHub account lends through the operator.** Lending for yourself needs a GitHub
account, to run `igor seat add` with `gh` and to be @-mentioned when their file changes. Someone
without one gives the operator their token, and the operator's login is the seat file's `owner`. The
proposal's decision 24 also accepts that `gh api users/<owner>` shows only that a login exists, not
that it belongs to the holder.

**Who controls `seats/recipient.txt`.** Whoever can merge to the lore repository's default branch
can replace it, and every token encrypted afterwards is readable by whoever holds the matching
private key. That is the operator, who is trusted with every token anyway, since the server
decrypts them. `igor seat add` reads it from the default branch, never from a pull request, so a
pull request cannot redirect a lender's token before it merges.

**A merged seat file reaches the server when the server's lore checkout is updated.** `lore-pull`
(#208, for [#176](https://github.com/adamstallard/igor/issues/176)) specifies Igor pulling its own
lore checkout between cycles.

## The lender hears about a change to their seat file

**A pull request touching `seats/<id>.yaml` @-mentions that seat's owner on the pull request**, so
their veto does not depend on watching the file's history.

**After a seat-file change lands, the only notice is Igor's, posted when it pulls the lore change.**
`lore-pull` (#208) specifies both the pull and that notice. Igor posts nothing on an open lore pull
request.

**The operator sets up the lore repository so that people can change its default branch only through
a pull request**, because only a pull request's notice reaches the lender before the change lands.
`check-a-lore-repository` (#113) reports a default branch that accepts direct pushes from people,
and a pull-request rule that administrators can bypass. `reconcile-on-merge.yml` pushes straight to
that branch after a merge, so lore setup puts deploy keys on that rule's bypass list on purpose,
which lets past any deploy key that can write to the repository. The README that #113 changes gives
the steps for the workflow's key, and #113's `igor doctor` checks that the workflow's push is let
past.

### The notice workflow

**It runs on GitHub-hosted runners, triggered by `pull_request_target` on every pull request, and by
nothing else.** It ships as `templates/seat-notice.yml`, and `igor init` installs it beside
`reconcile-on-merge.yml`. Each time a pull request is opened, reopened, pushed to, marked ready
or edited to change its base branch, it lists the seat files the event changes, renames or
deletes, and posts one comment mentioning the owner of each. It mentions an owner again on every
later push that changes their file. An event that touches no seat file gets no comment.

**It has no `push` trigger.** Igor itself mentions the lender after a changed or added seat file
lands, so a push trigger would mention them twice for the same landing. The seat-notice workflow
therefore says nothing about what `reconcile-on-merge.yml` commits after a merge. That commit goes
straight to the default branch, and a push there is no pull request event. This holds whether
`reconcile-on-merge.yml` pushes with its deploy key, whose pushes do start workflows, or with its
own `GITHUB_TOKEN`, whose pushes do not.

**The trigger has no `paths` filter**, because GitHub's filter can miss a seat file on a large pull
request. Measured 2026-10-19 (task 10.7) in a scratch repository, with a `pull_request_target` workflow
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

GitHub documents the filter as seeing only a pull request's first 300 files, but that cut did not
apply at 351 files. The exact cut was not pinned down; 3,000, the pull-request files API's cap, is
the likely value. So anyone could hide a seat-file change from its lender by padding a pull request
with 3,000 files that sort before `seats/`. *Rejected:* keeping the filter and documenting the gap.
The notice is how a lender hears of a change in time to revoke, and a gap anyone can open makes it
no notice.

**The workflow finds the seat files itself with git.** It fetches the pull request's commits and
trees only (`--filter=blob:none`) and compares trees under `seats/`. With no checkout, no file of
the pull request is written to disk, and git runs no hook or filter from it. An edit that leaves the
base branch alone, such as a new title, costs no fetch. Any other run costs two: one for the event's
base commit, the default branch and the pull request's head, and one for the base branch by its name.
A run started by a push costs a third, for the head before that push. Where the pull request changes no
seat file, the job exits after the diff. The 3,000-file limit belongs to the filter and the files
API, and `git diff` with a pathspec uses neither. So no measurement on a padded pull request is
needed, and the workflow's own test uses an ordinary small pull request that changes a seat file
(task 10.9).

**The pull request changes a seat file** where the file at its head differs from the file at one or
more merge bases, each a newest commit the head shares with its base branch (`git merge-base
--all`). Branches that have merged each other can have several. A head that shares no commit with
its base branch is compared with that branch's newest commit. *Rejected:* comparing with the one
commit that git picks by date. Where that commit holds an old copy of a seat file, a pull request
that puts the old copy back shows no change.

**The workflow makes that comparison twice:** with the base commit in GitHub's event, and with the base
branch as it stands when the workflow runs. A file counts where either shows a change. The event's
commit can be out of date, and then hides a pull request that undoes a change the branch has since
taken in (*What the workflow did on GitHub*). *Rejected:* comparing only with the branch as it stands.
Once a pull request is merged with a merge commit, the branch contains its head, so a run that starts
after the merge, or is rerun after it, would find no change. Where the branch cannot be fetched by
name, for example because it was deleted, the workflow compares with the event's commit alone and
logs a warning.

**A push counts as changing two kinds of those files:** the ones that differ between the pull
request's old head and its new one, and the ones that the pull request did not change before that
push. *Rejected:* leaving out the second kind. A push could then change what the pull request does
to a seat file with no mention and a passing run:

- The default branch changes `seats/bob.yaml`, and a push merges that change but keeps the old copy.
- An earlier pull request sets `seats/bob.yaml` to any content in one commit, undoes it in the next,
  and is merged. A second pull request's branch starts from the first of those commits, and a push
  merges the default branch but keeps the planted copy.

What the pull request changed before the push is judged for each of the two base commits alone.
*Rejected:* counting a file as changed before the push where either base commit shows it. The
out-of-date commit can show that the pull request had already changed the file before the push, while
the branch as it stands shows that the push changed it. The owner would then not be mentioned.

Both choices err toward an extra mention: comparing with several commits can count a file whose
copies differ only between those commits. So does a push whose earlier head cannot be fetched, as
after some force-pushes: it counts as changing every seat file the pull request changes.

**In five situations, a change still passes without its lender being mentioned:**

- **The base branch takes in a commit that the pull request starts from.** Bob's pull request changes
  `seats/bob.yaml`. A second pull request starts from Bob's commit and puts the old copy back, so it
  shows no change to the file. Once Bob's is merged with a merge commit, the second one undoes his
  change. No run starts then, since the workflow runs only for a pull request's own events. A later push
  that leaves the file alone doesn't count, because the pull request already changed the file before it.
- **A run fails, for example because GitHub answered with an error, and the next push leaves the
  file alone.** The workflow looks only at the event that started it. The failed run stays red on the
  commit before that push, and nobody is mentioned until someone reruns it.
- **Another workflow acts on the pull request with its own `GITHUB_TOKEN`**: opening it, pushing to
  it, reopening it, marking it ready or changing its base. GitHub [starts no `pull_request_target`
  run](https://docs.github.com/en/actions/concepts/security/github_token) for that, so the change
  can be merged with its lender never mentioned. Where the pull request changes or adds the file,
  the lender first hears from the notice Igor posts after the change lands (#208). Where the pull
  request deletes the file, #208 posts no notice, and the lender hears nothing. `igor doctor` cannot
  report it, since there is no failed run to find. Someone who can push a branch to the lore
  repository can do it on purpose: their pull request adds a workflow that pushes the seat-file
  change to that same pull request. A person still has to merge that pull request, and the operator
  guide has them tell the lender first.
- **The pull request is merged before its run starts, or before a failed run is rerun**, and one of these
  holds:
  - It deletes or renames the file. The default branch then no longer has it, so nobody is mentioned.
  - It changes the file's `owner`. The default branch then names the new owner, who is mentioned in
    place of the old one.
  - GitHub's event gives an out-of-date base commit that doesn't show the change. After a merge commit,
    the base branch contains the pull request's head, so it doesn't show the change either.
- **GitHub gives an out-of-date base commit that doesn't show the change, and the base branch cannot be
  fetched by name**, for example because GitHub answered with an error. The run logs a warning and
  passes.

### What the workflow did on GitHub

Measured 2026-12-31 (task 10.9) in the private repository `adamstallard/igor-throwaway-tests`, with the
shipped `seat-notice.yml` on its default branch. All pull requests came from branches of that repository,
none from a fork. The test seat's `owner` was `adamstallard`.

**Posted comments:** the workflow skips an owner only for what they do to a pull request they opened. So
the App `igor-generalist` opened the pull request in this table, and `adamstallard` pushed to it.

| Event | Run | Comment |
|---|---|---|
| opened, changing the seat file | 53077800403 | mentions `@adamstallard` |
| a push that changes the file again | 53077886714 | a second one, the same |
| a push that leaves the file alone | 53077924572 | none |
| a push that puts the file back as the base branch has it | 53077962544 | none, since the pull request no longer changes the file |

**Results read from a log:** `adamstallard` opened every other pull request, so the shipped workflow
skipped the owner and posted nothing. A temporary workflow beside it ran the same script with the author
left blank, and wrote the comment to its log instead of posting it. Run ids in the *Run* column and below
the table are the temporary workflow's. The `[skip ci]` rows check that nobody can use that marker, which
stops GitHub starting a run for some triggers, to hide a change from the owner.

| Event | Run | Result |
|---|---|---|
| opened with `[skip ci]` in the head commit's message | 53077974847 | a run starts, and mentions the owner |
| a push whose head commit's message holds `[skip ci]` | 53078087092 | a run starts, and mentions the owner |
| a push by another workflow (run 53078224374) with its `GITHUB_TOKEN` | none | no run starts |
| a person's push to that pull request afterwards, changing the file | 53078340921 | mentions the owner |
| a push that merges the base branch, where only the base branch had changed the file | 53078099369 | mentions nobody |
| a person changes the pull request's base branch | 53078631913 | a run starts, with `github.event.changes.base` set and the new base branch's newest commit in `github.event.pull_request.base.sha`; it mentions nobody, since the pull request doesn't change the file against that branch |

**Deleting a base branch closed the pull request and started no run.** This was tried on two pull
requests, each time just after the base branch had been merged into the default branch: one base branch
was deleted with `git push --delete`, the other through the REST API. GitHub retargeted neither pull
request, so a run for a retarget that GitHub itself makes is not measured (task 10.9b).

**`github.event.pull_request.base.sha` can be older than the base branch's newest commit.** It was the
newest commit when a pull request was opened and when a push had just merged the base branch. It was an
older one each time a pull request was reopened after the base branch had moved (runs 53078143642,
53078249596 and 53078442646), and on two pushes made after the base branch had moved that did not merge
it (53078340921 and 53078555408).

**Comparing only with an out-of-date `base.sha` hides a change.** Before the workflow compared with the base branch as it
stands, two runs mentioned nobody where the owner should have been mentioned. Each pull request started
from a commit that changed the seat file, and the base branch then merged that commit:

- **Reopening** (53078442646): the pull request had put the old copy back before the merge, and was
  closed and reopened after it.
- **A push** (53078555408): the push put the old copy back 30 seconds after the merge.

Both pull requests undo the change that the merge brought in. The commit GitHub gave still has the old
copy, so compared with it neither changes the file. The temporary workflow's log shows this. The template
as it then was, installed beside it, missed both changes too: its runs for the same two events
(53078442665 and 53078555424) were given the same commits.

**With both comparisons, the workflow finds both changes, and also finds a change after a merge** (task
10.9c). On the same day, in the same
repository, a temporary workflow ran the new script and wrote its comment to the log. GitHub gave an
out-of-date `base.sha` in the first three rows:

| Event | Run | Result |
|---|---|---|
| reopened after the base branch merged the change that the pull request undoes | 53082761994 | mentions the owner |
| a push that puts the old copy back after that merge | 53082710015 | mentions the owner |
| the next push, which leaves the file alone | 53082747713 | mentions nobody |
| a run rerun after its pull request was merged with a merge commit | 53082554862, attempt 2 | mentions the owner; only the event's commit shows the change |
| the same run, rerun after the base branch was deleted | 53082554862, attempt 3 | logs the warning, passes, and mentions the owner |

### Keeping the notice workflow safe

`pull_request_target` can comment on a pull request from a fork, which is where most lenders' and some
operators' changes come from. It runs the default branch's copy of the workflow with a token that can
write to the repository, so a workflow that ran a fork's code or data would run it with that token. This
workflow takes only the names of changed paths from the head, and runs nothing from it:

- **Everything it runs is in the workflow file on the default branch:** `git`, `gh api` calls and a
  shell script.
- **Changed paths** are read NUL-separated, quoted, and matched against
  `^seats/[a-z0-9][a-z0-9-]*\.yaml$` before they are used at all. A path is never expanded by the shell or
  interpolated into the workflow with `${{ }}`. Once matched, it is only looked up in the workflow's own
  lists of files, passed to the `gh api` read of the default branch's copy, and named in the comment or
  an error message.
- **The owner comes from the default branch's copy** of each matching file, never from the pull
  request's. A seat file the pull request adds has no default-branch copy, so it mentions nobody.
  Usually its author is the lender, or an operator declaring a seat by hand. Where it is a copy
  of another seat's ciphertext, the seat id inside the ciphertext catches it (*The ciphertext names its
  seat*), and the notice does not.
- **Only a missing default-branch copy is passed over**, since no lender is on record there to tell.
  On any other error from GitHub, or a copy that does not parse as YAML, the run fails, because a
  run that passed would hide that a lender was not told. A 404 for a file the default branch loses
  between the fetch and the read is passed over too.
- **It calls GitHub's API only for seat files the default branch has**, which it learns by fetching that
  branch's tree. The workflow's token gets
  [1,000 API requests an hour](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)
  for the whole repository. If each added file cost a request too, a pull request adding 1,000 seat
  files would use them all up, and the workflow could not mention the owner of another seat file that
  the same pull request changes.
- **The token is scoped** to `contents: read` and `pull-requests: write`.
- **No earlier comment decides a mention.** Every workflow of the lore repository posts as
  `github-actions[bot]`, and a writer's pull request from a branch of the lore repository can
  bring its own `pull_request` workflow. So a comment shaped like the notice proves nothing about who was
  told. *Rejected:* mentioning an owner once per pull request. It needs a check of earlier comments, so a
  forged one could keep a later change from its lender.
- **The owner's own change needs no notice; anyone else's does.** An owner is skipped only for
  an event they caused on a pull request they opened. A maintainer's push to a lender's pull
  request mentions the lender.

**The workflow checks that `owner` has a GitHub login's form, not that the login exists.** Only
`igor seat add` and `igor doctor` check that it exists. So a seat file written by hand may name an
`owner` nobody holds, or one a stranger later registers, and the lender hears nothing. `igor doctor`
reports an `owner` that is not a GitHub user's login, an organization's included, so that the
operator fixes the file. It cannot tell a stranger's login from the lender's. Where the workflow
cannot reach a lender, the operator guide has the operator tell them directly.

**Igor accepts as a login only letters, digits, hyphens and underscores, starting with a letter or
digit.** GitHub's API lists users named `foo-`, `x--` and `john--doe`, read on 2027-01-01, so a
hyphen may come last or next to another. A few logins from 2009 start with a hyphen, such as
`-DNA-`. Igor doesn't accept those, and their holders get no notice. That gap is accepted: such
logins are rare, and accepting them would help only if GitHub links a mention of one, which is not
known. Underscores are allowed because [GitHub ends the login of a managed enterprise account with
an underscore and the enterprise's short
code](https://docs.github.com/en/enterprise-cloud@latest/admin/managing-iam/iam-configuration-reference/username-considerations-for-external-authentication),
as in `olivia_acme`.

**A letter or digit must follow each underscore**, so that the comment needs no escaping. Markdown
ends emphasis only at an underscore with no letter or digit after it. Without this rule, an `owner`
of `bob-_x_` would be posted as `@bob-` followed by an *x* in italics, and a user whose login is
`bob-` could be mentioned instead.

**One function checks a login's form once #292 (`handoff-operator`) is on the same branch.** #292's
`githubPeople.isHandle` and this change's `isLogin` do the same job with the same pattern, so #292's
task 2.8 deletes either one of the two functions. The form will be stated once too: #292's copy, in `surface-adapter`, stays. The copy
in *The seat-notice workflow mentions only an owner in a GitHub login's form* goes, by an edit in whichever
of the two changes archives second (task 13.2d).

### Other ways to tell the lender, rejected

- **A line in the pull request template** asking the author to mention the owner. The author who would
  skip it is the one making a change the lender would object to.
- **A CODEOWNERS line per seat file without a review requirement.** GitHub would request the owner's
  review, which notifies them. But a code owner must have write access to the repository, so a lender
  contributing from a fork cannot be one, and every seat would need its CODEOWNERS line maintained.
- **The `pull_request` trigger.** A pull request from a fork gets a read-only token under it and
  cannot comment.
- **A self-hosted runner**, for the reason in *Options rejected*.
- **Igor commenting on open lore pull requests.** Igor watches its roles' sources, not the lore
  repository's pull requests, and a notice that waits on the server being up is no notice when it
  is down.

### What the notice does not cover

**A plain token pasted into a pull request is an accepted risk.** It is public once pushed, before Igor
can refuse it at load, and the workflow cannot catch it because it reads no file content from the head.
The lender guide tells a lender this, and to revoke such a token.

**`igor doctor` reports a missing `seat-notice.yml`.** Without it no lender is told before a
change lands, and nothing else fails or reports it. The check reads the default branch, as the
reconciliation-workflow check in `check-a-lore-repository` does.

**A change to `seats/recipient.txt` notifies nobody.** A new public key affects only tokens
encrypted after it lands; every earlier one stays encrypted to the old key. So the change by itself
stops no lent seat, and each lender's next rotation uses the new key. Once the server uses the new
private key, every holder has to lend again (*Rotation*, above), and the operator asks them to.

## How `igor seat add` opens the pull request

**`igor seat add` requires `gh`, installed and signed in.** It commits the seat file through the GitHub
API on a new branch, in the lore repository where the holder may push and otherwise in their fork, and
opens the pull request with `gh`. Without `gh`, or signed out, it refuses before reading the token. Igor
never holds the lender's GitHub credentials: `gh` holds its own login.

*Rejected:* GitHub's prefilled new-file link as a fallback without `gh`. Finding the lore
repository, the holder's login (which becomes `owner`) and, where the lore repository is private,
the server's public key in it needs `gh` or a clone anyway. And the link cannot replace an existing
file, so a rotation could not use it.

**`--lore <owner/repo>` names the lore repository**, required outside a clone and inferred inside one
from the clone's `upstream` remote, or `origin` where there is no `upstream`. The command reads a clone
for nothing else, so a lender with only Node and `gh` clones nothing.

*Rejected:* committing locally and running `git push` inside a clone. The clone's git may push as
another account than the `gh` login that opens the pull request and becomes the file's `owner`, and
the API path is needed anyway where there is no clone. Using the API alone leaves the holder with no
local branch in their clone.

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

**A tag push runs a release workflow on GitHub-hosted runners.** It runs the tests, builds the
JavaScript, runs the licence check, and publishes through **npm trusted publishing**: npm trusts
this workflow by its OIDC identity, so no npm token is stored anywhere, and each version gets
provenance linking it to the workflow run and commit that built it. *Rejected:* an npm token held
as a repository secret. Any writer can read one (*Options rejected*), so any writer could publish
`igor-agent`, which lenders run through `npx`.

**Three jobs keep a dependency's code away from what is published.** An install script could
rewrite the bundled dependencies, so `package` runs none until it has built the tarball and uploaded
it. The tests need those scripts, so they run in a job of their own, `test`, which calls CI's
workflow, `.github/workflows/ci.yml`. A release therefore passes the same tests, in the same
container, as a pull request. Only `publish` holds npm's OIDC identity, and it runs no code from the
repository or its dependencies. The jobs of a run share its artifacts, so code that escaped from the
test container could upload another tarball in place of the one `package` built. `publish` therefore
downloads by the ID that `package`'s upload got. A replacement deletes the original and has a
different ID, so nothing is left to download under the original's ID and the download fails: the
download action's source says so, but no run has shown it.

**The first version is published by hand**, since npm lets a package trust a workflow
[only once the package exists](https://docs.npmjs.com/cli/v11/commands/npm-trust).

**The licence check covers the package and every dependency.** The package's
own `license` field and each dependency's licence must be on an allowlist kept in the repository,
or the release fails, naming the package and its licence. The allowlist is
MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0, Unlicense and BlueOak-1.0.0.
Any other licence, copyleft included, fails the release until someone adds it on purpose.

## Settled by the agents

The AI agents that wrote this change settled these, each from the specs and issue #204's rules, or
because it is cheap to reverse.

- **This change's delta specs hold no rules for an `igor serve` without worker users.** #175
  archives before this change, and its rule runs every `igor serve` worker as a separate Unix user,
  the worker user. A rule for a `serve` without worker users would describe a case that cannot occur
  once this change archives, and no test could reach it. The spec holds the lasting rule, that no
  worker of a process decrypting a token can read the key, with a scenario under `igor serve`. This
  change's code is built before #175's, though, so for that time it needs a guard, which decision 78
  asks for and task 3.8b built. Under the guard a role whose only seats are lent is refused at load,
  and `igor budget` shows each lent seat as not used. Task 8.4a removes that guard once #175 is
  built.
- **Requirement titles stay as they are.** The title of the requirement on the worker's environment says
  it holds no credential but the seat's token, while its body allows the proxy URL's user info. A title
  names a requirement and only its body is the rule, so an inexact title does no harm. Renaming it later
  costs no more than renaming it now.

## Open Questions

All three are about GitHub and wait for a measurement, not for a decision.

- **Can a branch of a fork start at a commit that only the lore repository has?** Task 7.5a measures
  it. Until then `igor seat add` updates a fork that lacks the newest commit. If the branch can, the
  update is removed, with its scenario *The fork cannot be updated*.
- **Does the seat-notice workflow work on a pull request from a fork?** Task 10.9a measures it. If it
  cannot fetch the head before a push, that push counts as changing every seat file the pull request
  changes, which mentions an owner too often but never too seldom. If a fork's pull request starts no
  run, or its run cannot comment, *A pull request that changes a seat file mentions that seat's owner*
  is corrected before the template ships.
- **Does a seat-notice run start when GitHub itself retargets a pull request?** Task 10.9b measures it.
  If none starts, *A seat-file notice is posted on each event that changes the file* is corrected before
  the template ships.

## Reasoning the requirements do not carry

Each paragraph explains the requirement it names in bold, including requirements of #101 and of triage
that this change modifies. The requirement states the rule; this is why.

**A person's command without key access shows seats not checked.** An operator other than the
service user usually cannot read the file `seatKey` names, so `igor budget` run by them shows each
lent seat as not checked. A failed read in that process says nothing about the seat, so it is never
shown as unreadable on that ground.

**`igor seat add` lends a seat in one step.** The `owner` it writes comes from `gh`, so it is
always a GitHub login. A hand-written seat file's `owner` may not be one, which is why `igor doctor`
checks each owner.

**A spend with no seat behind it is not made.** The rule tests only whether the gate named a seat.
Every seat file names its token, so a seat the gate names always has a credential of its own. What
has no seat behind it is a call the gate refused to choose one for, such as one for a role whose
every seat is at its line. This is the spending side of *A seat Igor cannot decrypt is unreadable
and passed over*: nothing is used in place of an unavailable token. Igor can't charge a seat the
gate did not name, or attribute a credential to no seat. It matters most for a model call that does
not go through a worker, such as triage's model stage, which would otherwise reach a stored login
with nothing in the record naming what paid.

- *Rejected:* attributing such a spend instead of refusing it. A record saying an unnamed login paid is
  honest about a call that should not have been made, and leaves the seat's `budget_share` ceiling
  unenforced. On a host with no stored login the call fails with `claude`'s message about not being
  logged in, which misleads: the real cause is that the gate is holding every seat back.
- *Rejected:* exempting a deployment that declares no seats. A stored login is whatever account last
  signed in on that host, a pay-per-use API key or a person's own subscription, and nothing records whose
  it is.

**Seats are named configuration entities with an owner and a reserve.** A reserve is one setting,
read by one rule, on every seat. On a lent seat it holds capacity back for the holder. On a seat
nobody works on it holds capacity back for work that arrives later in the window, so Igor's use is
spread across it. A seat's reserve is 0 unless its file names one, because spending early is not
waste when the work is there. At 1 the whole window is held back just after its reset and released
evenly across its length.

**The texts a lender reads say that runs under way can go past the reserve, and not which runs.**
Those texts are the prompt for the reserve, the comment in the seat file and the notice comment
(tasks 7.1b, 7.3 and 10.1). Under #143 a worker already running when the seat reaches its line
finishes its run. #150, built after this change, also lets a run make some model calls past the
reserve once its worker has finished, such as a fix round (*A call admitted with the run before it
may spend into the reserve*). The texts stay true either way, which matters because a lender agrees
to them when lending, and nothing asks for that agreement again once #150 is built. `docs/seats.md`
gives the details, so when the details change, only that page is edited.

**`budget_share` is a ceiling, not a reservation.** The reading counts the owner's use too, so on a
shared seat a role reaches its ceiling sooner than its own spend alone would carry it, which errs
toward holding the role back. Several roles' ceilings can sit on one seat with no coordination when
the fleet changes, and a role file may only lower the ceiling set by the base configuration it extends, as with
every other permission. *Rejected:* reservations. They idle capacity a quiet role is not using, and
adding a role would mean editing every other role to make room.

**`igor run` probes no seat.** It never spends a seat file's seat, so it needs no reading of one, and its
own seat, at reserve 0, may be spent with no reading (*No reserve holds back the implicit seat of `igor
run`*, *`igor run` spends its own token as an implicit local seat*, *A lent seat is decrypted only where
the worker has a user of its own*).

**A seat whose file Igor cannot use is not probed.** Seat choice never picks the seat until a later lore
read clears its condition, so a probe would read a seat nothing can spend.

**A read-cleared condition opens on a failing read and clears on a passing one.** Many other
conditions clear only once Igor has worked an item on trial and the fault did not recur. A file
needs no trial, since reading cleanly already shows that the fault is gone. A seat under such a
condition is never chosen and never probed, so reading its file again, or finding it removed, is the
only observation there is.

**A condition that recurs stops the affected scope from taking new work.** An Igor stuck on its own
configuration is not stuck on anything an item can fix: the loop claims, spends a worker and hands
back every poll interval, and each attempt notifies a person who cannot act on it either. The first
handoff, naming, say, a refused command, is how the cure is found. The twentieth is waste. The
condition for a refused App credential opens on the first refusal, because an Igor whose App is
refused can do nothing on GitHub, so no item it takes could find the cure.

**The worker is given an explicit environment holding no credential but its seat's token.** The
worker edits files in a disposable tree; claiming, commenting, branching and publishing happen in
the loop afterwards with the loop's credentials. An inherited environment would put credentials the
worker never needs one shell command away from a worker that an item's text has steered. The search
path and home directory hold no credential, and a missing toolchain variable shows as a toolchain
error, never as the worker authenticating as something else. A proxy URL's user info is passed
because a proxy that needs it is the worker's only way to the network, and it opens only that proxy,
none of the Igor's surfaces. #217 registers it for redaction, so a worker that prints the URL leaks
nothing into what the Igor stores or posts.

**Triage's model call is made only where a seat can pay for it.** Triaging work that the Igor cannot
take is wasted, and a spend no seat can be named for is outside every ceiling the budget exists to
impose. Cost is not the reason: triage costs cents against items costing dollars, and a rule derived
from those figures would call it too cheap to gate. The gate sits at the model call because no
earlier place works. Comments are fetched per discovered candidate, and triage's stop and deferral
checks, which come before the model call, both read that fetch. A stop directed at the Igor, or the
reply that answers a handed-back item, arrives as a comment on a discovered item. So an Igor that
stopped discovering while out of capacity would go deaf exactly when somebody is most likely trying
to reach it.

**A cycle that triaged nothing says why, and when triage can resume.** An Igor that goes quiet for
hours without explaining itself is a second failure on top of the first. Telling spent seats from
unusable ones separates a fault the operator fixes from a wait they only have to understand. Only
spent seats mean that the budget ran out. Where no seat serves the role, looking at spend is looking in
the wrong place. Without the report, an operator who ran `claude` by hand would see only its
complaint that it is not logged in, since no seat token is in their shell. They would sign in on a
host where Igor never uses a stored login and whose only problem is that every seat is held.

**A candidate left untriaged is not a candidate triage decided about.** The source's watermark, the
point triage has read up to, stays below an item that nothing has examined. Every other skip is a
decision, and the edit or reply that reverses one lifts the item by itself. Nothing about an
untriaged item produced the outcome and nothing about it will change to lift it, so a mark allowed
past it drops it for good, which would make skipping the call worse than the spend it prevents. This
is the reading of *Running out of budget is not a decision about the item* one stage earlier.

- **Where the cap, the limit on triage model calls in one cycle, is the reason, the newest are
  left.** That is not a preference about which work comes first. The mark must stay below the oldest
  candidate left. If the ones left were picked arbitrarily, some triaged candidates would be newer
  than that one, so the next cycle would triage them again and the backlog would never drain. Taking
  the oldest first leaves every untriaged candidate later than every triaged one, so the backlog
  clears a cap's worth at a time.
- **Holding back fails in one case, a tie.** A candidate is separable, and so can be held, where
  some instant lies between it and every one its source triaged. Tracker timestamps are seconds, so
  one bulk edit can tie a page of items. Holding a tied candidate would pay to triage the others
  again every cycle for as long as the tie lasts, so the mark passes it and it is dropped. This is a
  limit the clock imposes, not a result worth keeping: narrowing what counts as separable drops more
  items for good.
- **Separability is judged by the candidate's own source's verdicts**, because marks advance per
  source. Comparing across every source's verdicts would drop candidates that their own source could
  have held.
- **A call that was made and failed is a different fact**, since the item was examined and paid for, and
  is #78's matter.

**The check says whether the server's key matches the committed one.** A mismatched key fails
silently: every token encrypted from then on is unreadable on the server, and nothing says so until
each seat is reported unreadable in turn.
