## ADDED Requirements

### Requirement: A seat is a file under `seats/`, and its filename is its id

Every seat but `igor run`'s implicit one SHALL be a YAML file at `seats/<id>.yaml` in the
lore repository (the one at the configuration's `destination`), and nowhere else. Its id SHALL be the filename without extension, of
lowercase letters, digits and hyphens, starting with a letter or digit. A seat file SHALL NOT carry
an `id` field. Files in `seats/` other than `*.yaml` are not seats.

#### Scenario: A seat file declares a seat

- **WHEN** `seats/bob.yaml` declares an owner, a reserve of 0.5, `roles: [generalist]` and an
  `encrypted_token`
- **THEN** a seat `bob` is declared with that owner, reserve, role and token

#### Scenario: An id outside the format is refused

- **WHEN** `seats/Bob_1.yaml` declares a seat
- **THEN** it is refused, naming the file and saying a seat's id is lowercase letters, digits and
  hyphens, starting with a letter or digit

#### Scenario: A redundant id is refused

- **WHEN** a seat file declares an `id` field
- **THEN** it is refused, naming the file and saying the filename is the seat's id

#### Scenario: The public key is not a seat

- **WHEN** `seats/` holds `recipient.txt` beside the seat files
- **THEN** it is not read as a seat

### Requirement: With no seat file no role can spend

With no seat file, no role SHALL spend under `igor serve`, so an organization with no lenders declares a seat from its own
token.

#### Scenario: No seat files means no role can spend

- **WHEN** the lore repository has no `seats/` directory, or one holding no seat file, and `igor
  serve` starts for the first time, with no earlier commit that passed at load to fall back to
- **THEN** each role is refused at load, saying a seat file must list it, and `igor serve`
  refuses to start
- **AND** nothing runs on a stored Claude login in a seat's place

#### Scenario: An organization with no lenders declares a seat from its own token

- **WHEN** nobody lends a seat, and the operator adds a seat file listing every role, by `igor
  seat add` or as a `token_env` seat file
- **THEN** `igor serve` starts, and its roles spend from that seat

### Requirement: A seat file names its token only by ciphertext or its own variable

A seat file SHALL name its token with exactly one of `encrypted_token` and `token_env`, so every seat names a token source and none runs on a stored Claude login (*A spend with no seat behind it
is not made*). A seat file naming neither, or both, SHALL be refused, naming the file and both keys.
A seat file naming `token_command` or `token_file` SHALL be refused, naming the file and the key,
and saying a seat file names its token only with `encrypted_token` or `token_env`.

#### Scenario: A command is refused, naming the key

- **WHEN** a seat file declares `token_command`
- **THEN** it is refused, naming the file and `token_command`
- **AND** the refusal says a seat file names its token only with `encrypted_token` or `token_env`

#### Scenario: A file path is refused, naming the key

- **WHEN** a seat file declares `token_file`
- **THEN** it is refused, naming the file and `token_file`

#### Scenario: Both forms are refused

- **WHEN** a seat file declares both `encrypted_token` and `token_env`
- **THEN** it is refused, naming the file and both keys

#### Scenario: A seat naming no token is refused

- **WHEN** a seat file names neither `encrypted_token` nor `token_env`
- **THEN** it is refused, naming the file and both keys, and its seat is taken out
- **AND** nothing is spent on a stored Claude login in its place

### Requirement: A malformed seat file takes only its own seat out

A seat file is *malformed* where it does not parse as YAML, or a rule on its id, keys or values
refuses it. Except for a plain token in `encrypted_token`, a malformed seat file SHALL NOT fail the
configuration. Its seat SHALL be ineligible: seat choice SHALL NOT pick it, and no token SHALL be
read from it. A lore read that finds it malformed SHALL open `seat:<id>:file`, a read-cleared
condition (`stuck-conditions`) on that seat, or `seats:filename` where the filename is not a seat
id.

#### Scenario: A malformed seat file takes only its seat out

- **WHEN** `seats/bob.yaml` declares `reserv: 0.5`, and `seats/adam.yaml` is well formed
- **THEN** the configuration loads, and roles served by `adam` keep working
- **AND** `bob` is never chosen or probed, and `seat:bob:file` opens, its report naming
  `seats/bob.yaml` and saying it is malformed

#### Scenario: A reserve outside 0 to 1 takes only its seat out

- **WHEN** `seats/bob.yaml` declares `reserve: 50`, which *A seat's reserve is a fraction of its
  remaining window* does not allow, and `seats/adam.yaml` is well formed
- **THEN** the configuration loads, `bob` is never chosen or probed, and `seat:bob:file` opens
- **AND** only this file's validation fails, not the configuration's, an exception to *A seat
  reserve out of range is refused*, a scenario of *A seat's reserve is a fraction of its remaining
  window*

#### Scenario: A fixed seat file clears its condition

- **WHEN** `seat:bob:file` is open and a later lore read finds `seats/bob.yaml` well formed
- **THEN** the condition clears, and `bob` is eligible again

#### Scenario: A plain token still fails the configuration

- **WHEN** a seat file's `encrypted_token` is a plain token
- **THEN** the configuration is refused at load, and the refusal tells the holder to revoke the
  token

### Requirement: A stale process does not reopen a malformed file's condition

As an exception to *A malformed seat file takes only its own seat out*, once another process's lore
read has cleared `seat:<id>:file` or `seats:filename`, a process whose own
last lore read before the clearing found the file malformed, or any file badly named, SHALL NOT
reopen the condition until a lore read of its own finds that no longer so. Otherwise a process whose
fetches fail would reopen it from its older commit at each cycle start.

#### Scenario: A process whose fetches fail does not reopen the condition

- **WHEN** processes A and B have both read a commit in which `seats/bob.yaml` is malformed, B then
  reads a newer commit that fixes the file and clears `seat:bob:file`, and A's fetches fail, so
  that A's next lore read is of the older commit again
- **THEN** A's read appends no condition row, and A still gives `bob` to no worker
- **AND** B can use `bob`

#### Scenario: A file malformed again after the fix opens the condition again

- **WHEN** B's lore read of a commit that fixes `seats/bob.yaml` has cleared `seat:bob:file`, A has
  read that commit too, and a later commit makes the file malformed again
- **THEN** the first lore read of that later commit, whether A's or B's, opens `seat:bob:file`

### Requirement: Removing a broken seat file clears its condition

As `stuck-conditions`' *A rule may name the reads that clear its read-cleared condition* allows, a
lore read SHALL also clear `seat:<id>:file` and `seat:<id>:decrypt` where its commit lacks the seat's
file, because no read can find a removed file good, and `seats:filename` where the name of every `*.yaml` file
in `seats/` has a seat id's form.

#### Scenario: Removing a malformed seat file clears its condition

- **WHEN** `seat:bob:file` is open, and a later lore read's commit lacks `seats/bob.yaml` and
  passes the checks a starting process makes
- **THEN** `seat:bob:file` clears on that read

#### Scenario: Removing a seat file Igor cannot decrypt clears its condition

- **WHEN** `seat:bob:decrypt` is open, and a later lore read's commit lacks `seats/bob.yaml` and
  passes the checks a starting process makes
- **THEN** `seat:bob:decrypt` clears on that read

#### Scenario: The filename condition clears with the last badly named file

- **WHEN** `seats:filename` is open for `seats/Bob_1.yaml` and `seats/Eve_1.yaml`, and a commit
  that passes the checks a starting process makes removes the first and leaves the second
- **THEN** `seats:filename` stays open after the lore read of that commit
- **AND** it clears on the lore read of a later commit that passes those checks and renames the
  second to `seats/eve.yaml`

#### Scenario: A removed file that comes back broken opens its condition again

- **WHEN** `seat:bob:file` has cleared because a commit removed `seats/bob.yaml`, and a later commit
  adds the file back, still malformed
- **THEN** `seat:bob:file` opens on the first lore read that finds it malformed

### Requirement: A seat's token travels as ciphertext in its file

A seat file's `encrypted_token` SHALL be an age ciphertext, encrypted to the public key committed as
`seats/recipient.txt` and base64-encoded on one line. Its plaintext SHALL be `<id>:<token>`: Igor
SHALL split it at the first colon and use the rest as the seat's token. A plaintext with no colon,
with an empty token, or whose id is not its file's seat id SHALL count as a failed decryption.
Wherever a rule compares or hashes such a seat's credential, it SHALL use that token, never the
ciphertext.

#### Scenario: Ciphertext is decrypted

- **WHEN** `seats/bob.yaml`'s `encrypted_token` is `bob:<token>` encrypted to the server's public
  key, and `seatKey` names the matching private key
- **THEN** the seat's token is `<token>`

#### Scenario: Ciphertext copied into another seat file is refused

- **WHEN** `seats/eve.yaml` carries the `encrypted_token` copied from `seats/bob.yaml`, which
  decrypts to `bob:<token>`
- **THEN** seat choice never picks `eve`, and #143's probe does not probe it
- **AND** the condition `seat:eve:decrypt` opens, and its report names `eve` and the id `bob`
  that the plaintext holds, and not `eve`'s owner
- **AND** `bob` itself is unaffected

#### Scenario: A plaintext with no seat id is refused

- **WHEN** a seat file's `encrypted_token` decrypts to a token with no `<id>:` before it
- **THEN** the seat is under the condition `seat:<id>:decrypt`, and no part of the plaintext is
  used as a token

#### Scenario: A plaintext with an empty token is refused

- **WHEN** `seats/bob.yaml`'s `encrypted_token` decrypts to `bob:` with nothing after the colon
- **THEN** the seat is under the condition `seat:bob:decrypt`, and is never chosen

#### Scenario: Re-encrypting a token is the same credential

- **WHEN** a holder encrypts the same token a second time and the new ciphertext merges
- **THEN** the seat's credential is unchanged, so its hash is unchanged and an open credential
  condition stays open

### Requirement: A role's seats are the seats whose files list it

Except under `igor run`, a role SHALL draw on the seats whose files list it, and no other. A role
MAY name one seat with `seat:`, and then SHALL draw on it alone.

#### Scenario: A role draws on every seat that lists it

- **WHEN** `seats/fleet-1.yaml` and `seats/adam.yaml` both list `generalist`, and
  `seats/sarah.yaml` does not
- **THEN** `generalist` may draw on `fleet-1` and `adam`, and not on `sarah`

#### Scenario: A role naming one seat draws on it alone

- **WHEN** `frontend` names `seat: fleet-1`, and `fleet-1` and `adam` both list `frontend`
- **THEN** `frontend` draws on `fleet-1` only

#### Scenario: Taking a role off a seat takes effect on the next load

- **WHEN** a merged change removes `generalist` from a seat file's `roles`
- **THEN** `generalist` no longer draws on that seat once the configuration is next loaded

### Requirement: A role no seat file serves is refused at load

Except under `igor run`, a role SHALL be refused at load where it names a seat with no seat file, naming
that seat and the seats declared; where it names a seat whose file does not list it, naming the file
and saying its holder adds the role; or where it names none and no seat file lists it. *A role a
malformed seat file may serve hands off* and *A role naming a malformed file's seat is not refused*
make exceptions.

#### Scenario: A named seat that does not list the role is refused

- **WHEN** `frontend` names `seat: adam` and `seats/adam.yaml` does not list `frontend`
- **THEN** the role is refused at load, naming `seats/adam.yaml`

#### Scenario: A role no seat serves is refused

- **WHEN** no seat file lists `docs`, and `docs` names no seat
- **THEN** the role is refused at load, saying a seat file must list it

#### Scenario: A role named in no seat file is not refused under `igor run`

- **WHEN** no seat file lists `docs`, and a developer runs `igor run docs` with `IGOR_RUN_TOKEN`
  set
- **THEN** `docs` is not refused at load

### Requirement: A refused role's message shows unknown names in seat files

Where a role that names no seat is refused at load because no seat file lists it, the refusal SHALL also
show every listed name that has no role file, each with the seat file that lists it. Where a role
names a seat and is refused because that seat's file does not list the role, the refusal SHALL show such
names from that file alone. One of them may be the role, mistyped.

#### Scenario: A refusal shows the mistyped name that caused it

- **WHEN** the only seat file, `seats/bob.yaml`, lists `frontnd`, which has no role file, and the role
  `frontend` exists
- **THEN** `frontend` is refused at load, and the refusal says that `seats/bob.yaml` lists `frontnd`

#### Scenario: A role that names a seat is shown that seat's unknown names alone

- **WHEN** `ops` names `seat: bob`, `seats/bob.yaml` lists only `opps`, `seats/adam.yaml` lists only
  `docz`, and neither `opps` nor `docz` has a role file
- **THEN** `ops` is refused at load, and the refusal shows `opps` with `seats/bob.yaml`, and not `docz`

### Requirement: A role draws on the seat with the most headroom

Among the seats that serve a role and on which every other rule lets it spend now, the gate SHALL
choose the one with the most headroom, as *A seat's headroom covers only the windows it has* defines
it. Ties SHALL go to the seat whose week window resets soonest, a seat with no known week reset
coming after every seat with one, and then to id order.

#### Scenario: A seat at reserve 0 is drawn on before a reserved one

- **WHEN** a role that declares no reserve is served by a seat at reserve 0 and a seat at
  reserve 0.5, both read at 40% in both windows, early in their weeks
- **THEN** the seat at reserve 0 is chosen, because its line is higher

#### Scenario: Load spreads across seats at reserve 0

- **WHEN** two seats at reserve 0 serve a role, one read at 70% and one at 30%
- **THEN** the seat at 30% is chosen

#### Scenario: The sooner reset breaks a tie

- **WHEN** two seats have equal headroom and one's week resets tomorrow and the other's in five
  days
- **THEN** the seat whose week resets tomorrow is chosen

#### Scenario: A seat with no known week reset comes last in a tie

- **WHEN** two seats have equal headroom, and only one has a known week reset
- **THEN** the seat with the known reset is chosen

#### Scenario: Seats still tied go in id order

- **WHEN** seats `alpha` and `beta` have equal headroom and the same week reset
- **THEN** `alpha` is chosen

#### Scenario: An unread seat at reserve 0 is drawn on

- **WHEN** a new seat at reserve 0 has no reading, another seat serving the role is read
  at 50%, and the role declares no reserve
- **THEN** the new seat is chosen, with its headroom counted from 0% used

#### Scenario: A reserved seat with an unread window is not drawn on

- **WHEN** every seat at reserve 0 serving a role is at its line, and the only other seat declares
  a reserve and has a window that has not been read since it last reset
- **THEN** no seat is chosen, and the reserved seat is not spent from on a guess

### Requirement: A seat with no token is chosen only after every seat with one

As an exception to *A role draws on the seat with the most headroom*, an eligible seat whose
`token_env` variable is unset or empty SHALL rank after every eligible seat that has a token, whatever
their headroom, because a run on it cannot start. Where every eligible seat lacks a token, one is
still chosen, so that on an item that needs no triage the failed run's handoff names the seat and the variable.

#### Scenario: A seat with a token is chosen over a less used seat with no token

- **WHEN** two eligible seats serve a role, and the one with more headroom has no value in its token
  variable
- **THEN** the role draws on the other seat, and the reason names the seat passed over as having no
  token

#### Scenario: A seat with no token is held at its line

- **WHEN** a seat with no value in its token variable has a recorded reading at or past its line
- **THEN** the role does not draw on that seat, the same as for a seat with a token

#### Scenario: A seat with neither token nor reading needs a reserve of 0

- **WHEN** a seat with no value in its token variable has no unreset reading of a window it has
- **THEN** it is judged as *A seat with no reading is drawn on only where its line is the whole
  window* says: a role may draw on it only where the seat's reserve and the role's are both 0

#### Scenario: An item handed over is told which variable to set

- **WHEN** a person hands an item to a role, and the only eligible seat serving it has no value in its token
  variable
- **THEN** the role draws on that seat, and the run fails before a worker starts
- **AND** the handoff on the item names the seat and the variable, and the item is not deferred
- **AND** an item that the role found by itself is left untriaged instead, because no triage call can be
  made on that seat, as *The reason the call did not happen does not change the handling* says

### Requirement: A seat's headroom covers only the windows it has

A seat's headroom for a role SHALL be the smallest, over the windows the seat has, of the role's
line on the window minus the seat's reading of it, in percentage points. A window the seat has but
that has not been read since it last reset SHALL count as 0% used, where *A seat with no reading is
drawn on only where its line is the whole window* lets the seat be drawn on. Which seats have no
session window is stated by *A seat with no session window is judged on its week alone*.

#### Scenario: The tighter window decides a seat's headroom

- **WHEN** a seat has 60 points of headroom in its week and 10 in its session
- **THEN** its headroom is 10

#### Scenario: A seat with no session window is ranked on its week alone

- **WHEN** a seat with a reserve has no session window, and its week is read at 20% against a line
  of 90%
- **THEN** its headroom is 70, and no session window is counted as 0% used

### Requirement: A pull request that changes a seat file mentions that seat's owner

The lore repository SHALL carry a workflow, shipped as `templates/seat-notice.yml` and installed by
`igor init`, that comments on each pull request changing, renaming or deleting `seats/<id>.yaml`,
@-mentioning the `owner` in the default branch's copy of that file.

#### Scenario: An operator's change mentions the lender

- **WHEN** an operator opens a pull request adding a role to `seats/bob.yaml`, whose `owner` on the
  default branch is `bob`
- **THEN** a comment on the pull request mentions `@bob`

#### Scenario: A pull request from a fork is noticed too

- **WHEN** a pull request from a fork changes `seats/bob.yaml`
- **THEN** `@bob` is mentioned on it

#### Scenario: The owner is taken from the default branch

- **WHEN** a pull request changes `seats/bob.yaml`'s `owner` from `bob` to `mallory`
- **THEN** `@bob` is mentioned, and `@mallory` is not

#### Scenario: A renamed seat file mentions its owner

- **WHEN** a pull request renames `seats/bob.yaml` to `seats/robert.yaml`
- **THEN** `@bob` is mentioned

#### Scenario: A deleted seat file mentions its owner

- **WHEN** a pull request deletes `seats/bob.yaml`
- **THEN** `@bob` is mentioned

#### Scenario: A new seat file mentions nobody

- **WHEN** a pull request adds `seats/carol.yaml`, which the default branch does not have
- **THEN** no one is mentioned for it, and the workflow's run passes

### Requirement: What a workflow's `GITHUB_TOKEN` does mentions nobody

GitHub starts no run of the seat-notice workflow for an event that another workflow causes with its
`GITHUB_TOKEN`, so no owner SHALL be mentioned for such an event. This is an exception to two
requirements: *A pull request that changes a seat file mentions that seat's owner* and *The
seat-notice workflow runs on every pull request, from `pull_request_target` alone*.

#### Scenario: A push made with a workflow's token mentions nobody

- **WHEN** another workflow of the lore repository, using its `GITHUB_TOKEN`, pushes a change to
  `seats/bob.yaml` to an open pull request
- **THEN** no run of the seat-notice workflow starts, and `@bob` is not mentioned for that push
- **AND** `@bob` is mentioned when a person who is not `bob` then pushes another change to
  `seats/bob.yaml` to that pull request

### Requirement: The seat-notice workflow skips an owner's own events

The seat-notice workflow SHALL NOT mention an owner for an event they caused on a pull request they
opened. It SHALL NOT read earlier comments to decide whom to mention.

#### Scenario: The lender's own pull request does not mention them

- **WHEN** `bob` opens a pull request rotating the token in `seats/bob.yaml`
- **THEN** no one is mentioned for it

#### Scenario: Someone else's push to the lender's pull request mentions them

- **WHEN** `bob` opens a pull request changing `seats/bob.yaml`, and a maintainer then pushes a
  commit to it that changes the file's roles
- **THEN** `@bob` is mentioned

#### Scenario: No comment can silence a mention

- **WHEN** a comment posted as `github-actions[bot]`, by a workflow another pull request brought,
  is shaped like the workflow's notice and mentions `@bob`, and a later push changes
  `seats/bob.yaml`
- **THEN** the workflow still mentions `@bob`

### Requirement: `igor seat add` lends a seat in one step

`igor seat add <id>`, run by a holder, SHALL encrypt `<id>:` and the token the holder pastes, as *A
seat's token travels as ciphertext in its file* requires, to the key in `seats/recipient.txt` on the
lore repository's default branch on GitHub, and open a pull request against that branch with `gh`,
adding `seats/<id>.yaml` or changing only its `encrypted_token`. The `owner` of a file it adds SHALL
be the holder's GitHub login as `gh` reports it.

#### Scenario: A first seat is lent

- **WHEN** a holder runs `igor seat add bob --reserve 0.5 --roles generalist` in a clone of the
  lore repository, which they may push to, and `seats/bob.yaml` does not exist on the default
  branch
- **THEN** a pull request from a new branch of the lore repository, against its default branch, adds
  `seats/bob.yaml`
- **AND** that file's `owner` is the holder's GitHub login as `gh` reports it, its `reserve` is
  `0.5` and its `roles` list `generalist`
- **AND** its `encrypted_token` is ciphertext only the server's key decrypts, of `bob:` followed by
  the token, base64-encoded on one line

#### Scenario: The key comes from the default branch

- **WHEN** the holder's working tree has a `seats/recipient.txt` different from the default
  branch's
- **THEN** the token is encrypted to the default branch's key

### Requirement: `igor seat add` checks the reserve and roles before the token

A seat is *new* where the lore repository's default branch has no `seats/<id>.yaml`. For a new seat,
`igor seat add` SHALL accept a reserve from 0 to 1, and any list of roles, even an empty one, whose
role files are on that branch and none of which is the org base, the role others extend. Where
`--reserve` or `--roles` gives any other value, it SHALL refuse before it asks for the token.

#### Scenario: A bad flag is refused before the token

- **WHEN** a holder lending a new seat runs `igor seat add bob` with `--reserve 50`, or with
  `--roles docx` where the default branch has no `roles/docx.yaml`
- **THEN** the command refuses before asking for the token, naming the flag, the value given and
  what it accepts
- **AND** it writes and pushes nothing

### Requirement: `igor seat add` asks for a left-out reserve and roles

For a new seat, before it asks for the token, `igor seat add` SHALL ask for a reserve where
`--reserve` is not given, and for roles where `--roles` is not, saying what a reserve is and what
a seat's roles are. It SHALL ask
again after an answer that *`igor seat add` checks the reserve and roles before the token* does not
accept.

#### Scenario: A left-out reserve and roles are asked for

- **WHEN** a holder runs `igor seat add bob` without `--reserve` or `--roles`, and
  `seats/bob.yaml` does not exist
- **THEN** before reading the token, the command asks for the reserve, saying it is how
  much of each usage window Igors try to leave for the holder, from 0 to 1, that it shrinks as the
  window's time runs out, and that runs already under way can go past it
- **AND** it asks again until it gets a number from 0 to 1
- **AND** it asks for the roles, listing those the default branch defines and saying the seat
  serves only the roles named
- **AND** the seat file it writes carries the answers

#### Scenario: An empty roles answer is a seat that serves nothing yet

- **WHEN** a holder lending a new seat gives an empty answer to the roles prompt
- **THEN** the seat file it writes lists no roles

#### Scenario: An unknown role typed at the prompt is asked for again

- **WHEN** a holder answers the roles prompt with `docx`, and the default branch has no
  `roles/docx.yaml`
- **THEN** the command names `docx` as unknown and asks for the roles again

### Requirement: `igor seat add` finds the lore repository and prints it

`--lore <owner/repo>` names the lore repository. Without it, `igor seat add` SHALL use, inside a
clone of it or of a fork, the repository of the `upstream` remote, or of `origin` where there is no
`upstream`, and outside a clone SHALL refuse before it asks for the token. Before it reads the token it SHALL print
the lore repository, and the remote it came from where `--lore` did not name it.

#### Scenario: Outside a clone, --lore is required

- **WHEN** a holder runs `igor seat add bob` in a directory that is no clone, without `--lore`
- **THEN** the command refuses before asking for the token, saying it needs `--lore <owner/repo>`

#### Scenario: Inside a clone, the lore repository is inferred

- **WHEN** a holder runs `igor seat add bob` without `--lore` in a clone whose `origin` is
  `acme/igor-lore` and which has no `upstream` remote
- **THEN** the pull request is opened against `acme/igor-lore`
- **AND** before the token is read, the command prints `acme/igor-lore` and that it came from the
  `origin` remote

#### Scenario: Inside a clone, `--lore` decides the lore repository

- **WHEN** a holder runs `igor seat add bob --lore acme/igor-lore` in a clone whose `origin` is
  `bob/other-lore`
- **THEN** the pull request is opened against `acme/igor-lore`, not the clone's remote

#### Scenario: Inside a fork's clone, `upstream` is the lore repository

- **WHEN** a holder runs `igor seat add bob` without `--lore` in a clone whose `origin` is
  `bob/igor-lore` and whose `upstream` is `acme/igor-lore`
- **THEN** the pull request is opened against `acme/igor-lore`
- **AND** before the token is read, the command prints `acme/igor-lore` and that it came from the
  `upstream` remote

### Requirement: `igor seat add` commits through the GitHub API

`igor seat add` SHALL commit through the GitHub API, on a new branch that starts at the tip of
the lore repository's default branch. The branch SHALL be in the lore repository where the holder may
push there, and otherwise in their fork. The command SHALL NOT clone the lore
repository, commit in a clone on the holder's disk or push from one, since git in a clone may act as
another account than `gh` does.

#### Scenario: A holder without write access lends from a fork

- **WHEN** a holder who cannot push to the lore repository, and has no fork of it, runs
  `igor seat add bob`
- **THEN** the command creates their fork, commits on a new branch there, and opens the pull request
  from that branch

#### Scenario: A clone's own git account is not used

- **WHEN** a holder signed in to `gh` as `bob` runs `igor seat add bob` in a clone of the lore
  repository whose git pushes as `robert`
- **THEN** the branch and commit are made on GitHub as `bob`
- **AND** the clone gains no branch and no commit

#### Scenario: A seat is lent from outside a clone

- **WHEN** a holder who may push to `acme/igor-lore` runs `npx igor-agent@<version> seat add bob
  --lore acme/igor-lore --reserve 0.5 --roles generalist`, with the version the lender guide names,
  on a machine without Igor installed and in a directory that is no clone
- **THEN** a pull request against `acme/igor-lore` adds `seats/bob.yaml`, committed on a new branch
  of `acme/igor-lore`
- **AND** nothing is cloned to the holder's disk
- **AND** before the token is read, the command prints `acme/igor-lore` as the repository the
  token is encrypted for and the pull request opened against

### Requirement: `igor seat add` readies a fork before it asks for the token

Where the holder may not push to the lore repository, `igor seat add` SHALL ready their fork as its last
step before asking for the token: create it where there is none, wait at most 60 seconds where GitHub is
still creating it, and update it where GitHub cannot start the new branch without that. Where the
fork is still not ready, it SHALL end without asking for the token, saying what
failed and what the holder can do.

#### Scenario: Forking is forbidden

- **WHEN** a holder who cannot push to the lore repository, and has no fork of it, runs
  `igor seat add bob`, and GitHub refuses to create the fork
- **THEN** the command ends without asking for the token, giving GitHub's reason and saying that the
  operator can allow forks or give the holder write access

#### Scenario: GitHub is still creating the fork after 60 seconds

- **WHEN** `igor seat add bob` has created the holder's fork, and GitHub does not yet serve it 60
  seconds later
- **THEN** the command ends without asking for the token, saying to run it again in a few minutes
- **AND** the next run uses that fork, and creates no other

#### Scenario: The fork cannot be updated

- **WHEN** the new branch cannot start at the tip of the lore repository's default branch until the
  holder's fork is updated, and GitHub refuses to update it
- **THEN** the command ends without asking for the token, naming the fork and saying to update it on
  GitHub

### Requirement: `igor seat add` names a branch that does not exist yet

The branch `igor seat add` creates SHALL be named `seat/<id>`, or, where the repository it creates the
branch in has a branch of that name, `seat/<id>-2` or the next number that is free.

#### Scenario: A branch left from an earlier pull request does not stop a rotation

- **WHEN** a holder runs `igor seat add bob`, and the branch `seat/bob` already exists where the
  command would create it
- **THEN** the command commits on a new branch, `seat/bob-2` or the next number that is free, and
  opens the pull request from it
- **AND** the branch `seat/bob` is unchanged

### Requirement: `igor seat add` leaves the holder's GitHub credential to `gh`

`igor seat add` acts as the holder's own `gh` login, as surface-adapter's *A command that takes no
role is a person's* says. The command SHALL neither read nor store that login's credential, which
`gh` keeps.

#### Scenario: `igor seat add` makes a GitHub call without handling the credential

- **WHEN** `igor seat add` makes a GitHub call
- **THEN** it makes the call through `gh`, and neither reads nor stores the holder's GitHub credential

### Requirement: `igor seat add` refuses what it can before reading the token

Before it asks for the token, `igor seat add` SHALL refuse, saying why and writing and pushing
nothing, where `gh` is not installed or not signed in, where `<id>` does not have a seat id's form, or
where the lore repository's default branch has no `seats/recipient.txt`. It SHALL refuse likewise
where that branch's `seats/<id>.yaml` is not valid YAML, names `token_env`, or names neither
`token_env` nor `encrypted_token`.

#### Scenario: A holder without `gh` is refused

- **WHEN** `gh` is not installed, or not signed in
- **THEN** the command refuses before asking for the token, saying it needs `gh` signed in
- **AND** it writes and pushes nothing

#### Scenario: An invalid id is refused before the token

- **WHEN** the holder runs `igor seat add Bob_1`, whose capital letter and underscore no seat id has
- **THEN** the command refuses before asking for the token, and opens no pull request

#### Scenario: No public key, no token read

- **WHEN** the default branch has no `seats/recipient.txt`
- **THEN** the command refuses before asking for the token, saying the operator commits the
  server's public key there

#### Scenario: A seat file that is not valid YAML or names neither token key is refused

- **WHEN** a holder runs `igor seat add bob`, and the default branch's `seats/bob.yaml` is not valid
  YAML, or names neither `encrypted_token` nor `token_env`
- **THEN** the command refuses before asking for the token, naming the file and which of those two
  faults it has, and telling the holder to fix or delete the file in a pull request before running
  the command again

#### Scenario: An operator's seat is not rotated this way

- **WHEN** a holder runs `igor seat add adam` and the default branch's `seats/adam.yaml` names
  `token_env`
- **THEN** the command refuses before asking for the token, saying that seat's token is set on the
  server by its operator

### Requirement: `igor seat add` reads the token without showing or keeping it

Before it reads the token, `igor seat add` SHALL print the steps for creating one. It SHALL read the
token without showing it on the terminal, and refuse an empty one. The unencrypted token SHALL
reach no disk, argument list or process environment.

#### Scenario: The holder is told how to create the token

- **WHEN** `igor seat add` reaches the point of reading the token
- **THEN** it first prints the steps for creating one: run `claude setup-token` in another
  terminal, signed in to the subscription being lent, and paste the token it prints
- **AND** only then reads the token, without echoing it

#### Scenario: The token is not echoed or kept

- **WHEN** the holder pastes the token
- **THEN** it is not shown on the terminal, and it is in no file, argument list or process's
  environment

#### Scenario: An empty token is refused

- **WHEN** the holder enters an empty token
- **THEN** the command refuses, and opens no pull request

### Requirement: Rotating a seat changes only its token

Where `seats/<id>.yaml` on the lore repository's default branch names `encrypted_token`, `igor seat
add <id>` *rotates* the seat: it changes only that key's value, and asks for no reserve or roles.
Given `--reserve` or `--roles`, it SHALL refuse before it reads the token, saying that it changes only
the token, and that the holder changes the reserve or roles by editing the seat's file in a pull
request of their own.

#### Scenario: A rotation asks for no reserve or roles

- **WHEN** a holder runs `igor seat add bob` without `--reserve` or `--roles`, and
  the default branch's `seats/bob.yaml` names `encrypted_token`
- **THEN** the command asks for neither, and the pull request changes only `encrypted_token`

#### Scenario: A rotation given a reserve or roles is refused

- **WHEN** a holder runs `igor seat add bob` with `--reserve 0.5`, or with `--roles generalist`, and
  the default branch's `seats/bob.yaml` names `encrypted_token`
- **THEN** the command refuses before asking for the token, saying that rotating changes only the
  token, and that the holder changes the reserve or roles by editing `seats/bob.yaml` in a pull
  request of their own
- **AND** it writes and pushes nothing

### Requirement: A lender is told that Anthropic has not confirmed lending

Before it reads a token, `igor seat add` SHALL quote what Anthropic's terms say about sharing account
credentials, with a link. It SHALL say that lending a seat rests on Igor's own reading of those
terms, that Anthropic has not confirmed that reading, and that any enforcement would fall on the
account of the subscription being lent.

#### Scenario: The lender sees Anthropic's terms before pasting a token

- **WHEN** a holder runs `igor seat add bob`, for a new seat or to rotate its token
- **THEN** the quotation, its link and the statement are printed before the token is asked for

### Requirement: A lent seat is decrypted only where the worker has a user of its own

No worker of a process decrypting `encrypted_token` SHALL be able to read the key `seatKey`
names. `igor serve` meets this by running each worker as a *worker user*, as #175's `task-execution`
defines it. `igor run`, whose worker runs as the Igor's own user, SHALL decrypt no lent seat and
raise no condition for one. Where `igor run` can read the key, it SHALL refuse to start before
any model call, naming the path.

#### Scenario: `igor run` refuses where it can read the server's key

- **WHEN** `igor run` starts as a user who can read the file `seatKey` names
- **THEN** it refuses before any model call, naming that path
- **AND** no worker starts

#### Scenario: A worker of `igor serve` cannot read the server's key

- **WHEN** `igor serve` decrypts a lent seat and spawns a worker that draws on it
- **THEN** the worker runs as its worker user, and cannot read the file `seatKey` names

#### Scenario: `igor run` decrypts no lent seat

- **WHEN** `igor run` starts, and the seats serving its role are one naming `encrypted_token` and
  one naming `token_env`
- **THEN** no seat's `encrypted_token` is decrypted
- **AND** neither seat is drawn on or probed, and no condition is raised for either

### Requirement: `igor run` spends its own token as an implicit local seat

Under `igor run`, Igor SHALL spend only from an implicit local seat, and from no seat file's seat.
The implicit seat has no file and nothing in the lore repository, and its token is `IGOR_RUN_TOKEN`
in the environment `igor run` started in. No seat file need list the run's role. Where the variable
is unset or empty, `igor run` SHALL refuse to start.

#### Scenario: A run spends its own token

- **WHEN** a developer runs `igor run generalist` with `IGOR_RUN_TOKEN` set, and seat files list
  `generalist`
- **THEN** every model call the run makes uses that token, and is charged to the implicit
  seat
- **AND** no seat file's seat is drawn on
- **AND** Igor says, when the run starts, that it spends the token in `IGOR_RUN_TOKEN`

#### Scenario: Without the variable, the run refuses

- **WHEN** a developer runs `igor run generalist` with `IGOR_RUN_TOKEN` unset or empty
- **THEN** `igor run` refuses before any model call, naming `IGOR_RUN_TOKEN` and printing the
  steps for creating a token with `claude setup-token`
- **AND** no stored Claude login and no seat file's seat is used in its place

### Requirement: The implicit seat of `igor run` has an id for each token

The implicit seat SHALL have a separate id for each token, because one developer's readings and
conditions would otherwise hold back another's runs. The id is `_run-` and the token's full SHA-256
hash, made as *A seat's refused credential is a condition on that seat* makes one.

#### Scenario: One developer's reading does not hold back another's run

- **WHEN** a run on Alice's `IGOR_RUN_TOKEN` records a reading that shows her seat's window spent,
  and Bob then runs `igor run generalist` with a token of his own
- **THEN** the gate does not apply Alice's reading to Bob's run, and the run starts

#### Scenario: One developer's refused token does not stop another's run

- **WHEN** the provider has refused Alice's token, so a condition is open on her implicit seat, and
  Bob then runs `igor run generalist` with a token of his own
- **THEN** Bob's run starts

#### Scenario: The implicit seat's id names nobody

- **WHEN** a run's record on the state branch names the implicit seat
- **THEN** the id is `_run-` and the token's hash, with no name, login or part of the token in it

### Requirement: A spend with no seat behind it is not made

Every model call Igor makes, a worker's included, under `igor serve` and `igor run`, SHALL be made
with the token of the seat the gate chose for the role, and charged to it; where the gate names no
seat, the call SHALL NOT be made. A seat probe is instead made with, and charged to, the seat it
reads. Igor SHALL NOT make a model call on a stored Claude login or any other credential no seat
names, whether instead of a seat's token or as well as one.

#### Scenario: No seat, no spend

- **WHEN** the gate names no seat for a role, because every seat that serves it is spent or none
  can be used
- **THEN** no model call is made on that role's behalf
- **AND** no credential is substituted for the seat's

#### Scenario: A spend no seat pays for is refused, not recorded as paid by a stored login

- **WHEN** a call could only be made on a credential no seat names
- **THEN** it is refused
- **AND** it is not made and recorded against a stored login instead

#### Scenario: Igor never chooses a stored login

- **WHEN** the host running Igor holds a stored Claude login, under `igor serve` or `igor run`
- **THEN** Igor passes every model call a seat's token, and never a stored login in its place

#### Scenario: A call that runs names the seat that paid

- **WHEN** the gate names a seat and the call is made
- **THEN** the call uses that seat's credential
- **AND** the record names that seat as having paid

### Requirement: A decrypted seat token never touches the server's disk

A seat's decrypted token SHALL be held only in the Igor process's memory, and reach a worker only
through its environment, as #175's `task-execution` requires. Igor SHALL NOT write it to a file,
an argument list, a log, the state branch, a condition's report or record, an error message, or
crash output such as a stack trace or an uncaught error's message. A report names the seat, never
the token. This covers what Igor writes, not what a worker does with the token.

#### Scenario: A run leaves the token in nothing Igor wrote

- **WHEN** a run has used a seat whose decrypted token is a known test value
- **THEN** that value appears in no log, transcript, handoff, condition report or file on the
  state branch, and in no argument list of a process Igor started
- **AND** the worker's environment held it

#### Scenario: A failure that names a seat does not print its token

- **WHEN** a worker spawn or a seat probe fails, or Igor crashes, while a seat's token is decrypted
- **THEN** the error message and any crash output name the seat and not the token

### Requirement: A seat file accepts only `owner`, `reserve`, `roles` and a token key

A seat file SHALL refuse any key but these, naming the file, the key and the accepted ones: `owner`,
optional, defined by *A seat file's `owner` is whoever is told of its changes*; `reserve`, optional, as *A seat's reserve is a fraction of its remaining window* defines it; `roles`, required; and `encrypted_token` or `token_env`. A *lent seat* is
one whose file names `encrypted_token`: a person's subscription, lent to the team's Igors.

#### Scenario: A key nobody reads is refused

- **WHEN** a seat file declares `reserv: 0.5`
- **THEN** it is refused, naming the file, the key `reserv` and the accepted keys

#### Scenario: A `dedicated` key is refused

- **WHEN** a seat file declares `dedicated: true`
- **THEN** it is refused, naming the file, the key `dedicated` and the accepted keys

#### Scenario: A seat file with no reserve has reserve 0

- **WHEN** `seats/bob.yaml` names no `reserve`
- **THEN** the seat `bob` is declared with a reserve of 0

### Requirement: A seat file's `owner` is whoever is told of its changes

A seat file that gives an `owner` SHALL give the GitHub login of the seat's *holder*, the person whose
subscription the seat is. Where the holder has no GitHub account, it SHALL give the login of the operator,
who passes on to them what the notice of a changed seat file says. Igor does not check whose login it is.

#### Scenario: A holder without a GitHub account lends through the operator

- **WHEN** a holder with no GitHub account pastes their token into `igor seat add bob`, run by the operator
  on the operator's machine
- **THEN** the `owner` of `seats/bob.yaml` is the operator's login, which is the one `gh` is signed in with

### Requirement: A seat file's `roles` lists role files other than the org base

`roles` SHALL be a list of role names, and SHALL NOT include the org base, the role others extend. The
seat SHALL serve each listed role that has a file under `roles/`. A listed name that has none SHALL
NOT make the seat file malformed. `igor budget` and the configuration's validation SHALL show that
name with the seat file. The list MAY be empty: a seat that serves nothing, which a holder may want
while they decide.

#### Scenario: A seat file without roles is refused

- **WHEN** a seat file omits `roles`
- **THEN** it is refused, naming the file and the missing key

#### Scenario: Roles that are not a list are refused

- **WHEN** a seat file declares `roles: generalist`
- **THEN** it is refused, naming the file and saying `roles` is a list of role names

#### Scenario: A seat serves its other roles where one listed name has no role file

- **WHEN** `seats/bob.yaml` lists `generalist` and `frontnd`, and `roles/` holds `generalist.yaml` and no
  `frontnd.yaml`
- **THEN** `generalist` draws on `bob`, and the condition for a malformed file, `seat:bob:file`, does
  not open
- **AND** `igor budget` shows that `seats/bob.yaml` lists `frontnd`, which has no role file

#### Scenario: A role whose file comes back is served again

- **WHEN** `seats/bob.yaml` lists `docs`, `roles/docs.yaml` has been deleted, and a later commit adds it back
- **THEN** `docs` draws on `bob` once the configuration is next loaded, with `seats/bob.yaml` unchanged

#### Scenario: The org base is not a role a seat can serve

- **WHEN** a seat file lists the org base among its `roles`
- **THEN** it is refused, naming the seat file and the org base, and saying a seat serves only
  role files other than the org base

#### Scenario: A seat file may list no roles

- **WHEN** `seats/bob.yaml` declares `roles: []`
- **THEN** the seat `bob` is declared, and no role draws on it

### Requirement: A seat's `token_env` is fixed by its id

A seat file's `token_env` SHALL be `IGOR_SEAT_` followed by the seat's id uppercased, with every
character other than a letter or digit replaced by `_`. A seat file whose `token_env` is any other
name SHALL be refused, naming the file, the name it gave and the name it must give. The variable
holds a plain token the operator put in the server's environment.

#### Scenario: Another variable is refused

- **WHEN** `seats/bob.yaml` declares `token_env: GH_TOKEN`, or `token_env: IGOR_SEAT_ADAM`
- **THEN** it is refused, naming the name it gave and `IGOR_SEAT_BOB`

#### Scenario: The name follows the id

- **WHEN** `seats/fleet-1.yaml` declares `token_env: IGOR_SEAT_FLEET_1`
- **THEN** it is accepted

### Requirement: A `token_env` that may be a token is not repeated

As an exception to *A seat's `token_env` is fixed by its id*, where `token_env` holds any character
other than a letter, a digit or `_`, its refusal SHALL NOT repeat the value. A token from
`claude setup-token` begins `sk-ant-`, so the value may be one pasted there by mistake. The refusal
SHALL say that a token pasted there must be revoked.

#### Scenario: A token pasted into `token_env` is not printed

- **WHEN** `seats/bob.yaml` gives a token as its `token_env`, and the operator runs `igor budget`
- **THEN** the refusal names the file and `IGOR_SEAT_BOB`, and says that a token pasted there must
  be revoked
- **AND** the token is not printed

### Requirement: A refusal prints no Claude token and no control character from a seat file

Wherever Igor prints a value from a seat file (to refuse it, or as a listed role with no role file), or a
file's name under `seats/` that is not a seat id, it SHALL hide everything from `sk-ant-`, which begins
every `claude setup-token` token, to the next quote mark (`"` or a backtick) or the value's or name's end,
and say to revoke the hidden text if it is a token. It SHALL show control characters as escapes, so none
can forge an output line. This overrides every rule to show the value or name.

#### Scenario: A token pasted as a role is not printed

- **WHEN** `seats/bob.yaml` lists a token among its `roles`, and the operator runs `igor budget`
- **THEN** the line that shows the pasted text as an unknown role gives the file, hides the text, and says
  to revoke it if it is a token

#### Scenario: Control characters in a role's name are shown as escapes

- **WHEN** `seats/bob.yaml` lists a role whose name holds a newline and a terminal escape, and no
  role file has that name
- **THEN** `igor budget` shows the name on one line, with both characters written out, the newline as
  `\u000a` for example

### Requirement: A malformed seat file's condition quotes nothing from it

The report of `seat:<id>:file` SHALL name the file and say it is malformed, quoting nothing else
from it. A file whose name is not a seat id names no seat, and its `roles` are not read: all such
files share one read-cleared condition, `seats:filename`, whose report SHALL say only that a file
under `seats/` has a name that is not a seat id. The refusal's own text, naming the offending key or
value, SHALL be reported by the configuration's validation and shown by `igor budget`.

#### Scenario: A file whose name is not a seat id names no seat

- **WHEN** `seats/Bob_1.yaml` is present beside well-formed seat files
- **THEN** the configuration loads, and `seats:filename` opens, its report saying a file under
  `seats/` has a name that is not a seat id, without the name

#### Scenario: `igor budget` shows a malformed file's refusal

- **WHEN** `seats/bob.yaml` declares `reserv: 0.5`, and an operator runs `igor budget`
- **THEN** `igor budget` shows the refusal naming the key `reserv`
- **AND** the report of `seat:bob:file` does not contain `reserv`

### Requirement: A malformed file's valid `roles` keeps its roles handing off

Where a malformed file's `roles` is itself valid, by *A seat file's `roles` lists role files other than
the org base*, its seat SHALL still count as serving those roles, though no role may draw on it. Such a role
SHALL NOT be refused at load. Where it has no eligible seat, it SHALL hand off any item it holds rather
than stop.

#### Scenario: A role whose only seat file is malformed hands off

- **WHEN** the only seat file listing `generalist` is malformed, and its `roles` still reads as
  `[generalist]`
- **THEN** `generalist` is not refused at load, does not stop, and hands off any item it holds
  naming `seat:<id>:file`

### Requirement: A role a malformed seat file may serve hands off

A malformed file whose `roles` cannot be read or is not valid, or whose name is not a seat id, may be
meant for any role. While one is present, a role that no other seat file lists SHALL NOT be refused at load for want of a seat, and SHALL hand off any item it holds, naming
each such file's open condition.

#### Scenario: A seat file that does not parse leaves unlisted roles handing off

- **WHEN** `seats/bob.yaml` is not valid YAML, and no other seat file lists `generalist`
- **THEN** `generalist` is not refused at load, and hands off any item it holds naming
  `seat:bob:file`

### Requirement: A role naming a malformed file's seat is not refused

A role whose `seat:` names a malformed file's seat SHALL NOT be refused at load. It SHALL
use no other seat, so it hands off until the file is fixed.

#### Scenario: A role naming a malformed file's seat is not refused

- **WHEN** `frontend` names `seat: bob`, and `seats/bob.yaml` is malformed
- **THEN** `frontend` is not refused at load, draws only on `bob`, which is ineligible, and hands
  off any item it holds naming `seat:bob:file`

### Requirement: A plain token in a seat file fails the configuration

An `encrypted_token` that does not begin with `YWdlLWVuY3J5cHRpb24ub3JnL3Yx`, the base64 of
`age-encryption.org/v1`, SHALL be refused at load, naming the file, and saying that a plain token
committed to the repository is to be revoked at Anthropic and replaced with ciphertext. Unlike every
other refusal of a seat file, this one fails the configuration.

#### Scenario: A plain token in a seat file is refused

- **WHEN** a seat file's `encrypted_token` is a `setup-token` beginning `sk-ant-`
- **THEN** it is refused at load, naming the file
- **AND** the refusal says to revoke that token at Anthropic and replace it with ciphertext

### Requirement: A seat's private key lives at `seatKey`, outside the lore checkout

Igor SHALL decrypt `encrypted_token` with the age identity at the path `igor.config.yaml` names as
`seatKey`, resolved against the config file's directory, except while
#175's *A seat key path a lore pull brings is probed before it is read* keeps the previous key in use. `seatKey` is optional: a
configuration with no `encrypted_token` needs none.

#### Scenario: A key path outside the lore checkout is read

- **WHEN** `igor.config.yaml` in `/srv/lore` names `seatKey: /etc/igor/seat.key`
- **THEN** Igor reads the private key from `/etc/igor/seat.key`

#### Scenario: A configuration without ciphertext needs no key

- **WHEN** every seat file names `token_env`, and `igor.config.yaml` declares no `seatKey`
- **THEN** the configuration loads, and nothing reports a missing key

### Requirement: The private key at `seatKey` is never written out

Igor SHALL NOT write any part of the private key to a file, an argument list, a log, the state
branch, a condition's report or record, or an error message. It SHALL register the key with
credential redaction, #217's rule that replaces known secrets in text Igor keeps or posts, before any
such text can hold it, and keep it registered for the process's life.

#### Scenario: A damaged key is reported without being shown

- **WHEN** the only key in the file that `seatKey` names is damaged
- **THEN** each lent seat is reported unreadable, naming the key's path, and giving as the reason that the
  key is damaged
- **AND** the report shows no part of the key

#### Scenario: A recorded error that quotes the key is redacted

- **WHEN** an error message that Igor records on the state branch quotes the private key
- **THEN** the record holds `[redacted]` in the key's place

### Requirement: A private key given as `seatKey` is refused

A `seatKey` whose value holds an age private key instead of a path SHALL be refused at load, without
showing the key, and with the advice to make a new key pair.

#### Scenario: A key pasted as `seatKey` is not printed

- **WHEN** `igor.config.yaml` gives `seatKey` a private key instead of the path of the file that holds it
- **THEN** the configuration is refused at load, saying that `seatKey` takes a path, and that the
  pasted key must be replaced by a new pair
- **AND** the key is not printed

#### Scenario: A key file named like a key is accepted

- **WHEN** `igor.config.yaml` names `seatKey: /etc/igor/age-secret-key-1.txt`
- **THEN** the configuration loads, and Igor reads the key from that file

### Requirement: A private key pasted into configuration is hidden

Igor SHALL hide any private key in a seat file's value that it prints, in a message refusing
`igor.config.yaml`, and in a name under that file's `reviewers` or `experts`. It hides from the key's start to
the next double quote or backtick, or the text's end, in case the key was split. An age private key is
`AGE-SECRET-KEY-1` or `AGE-SECRET-KEY-PQ-1`, in upper or lower case, then at least 20 letters or digits. With
fewer, as in `age-secret-key-1.txt`, the text is shown.

#### Scenario: A key that breaks the configuration's YAML is not printed

- **WHEN** a private key pasted on the line after `seatKey:` leaves `igor.config.yaml` invalid as YAML
- **THEN** the file is refused, and the message gives the number of the line at fault but none of its text

#### Scenario: A key pasted as a reviewer is hidden

- **WHEN** `reviewers` in `igor.config.yaml` lists a private key, and `igor reconcile` reports a stale
  pull request
- **THEN** the report shows a placeholder where the reviewer's name would be

#### Scenario: A key pasted as a role is not printed

- **WHEN** `seats/bob.yaml` lists a private key among its `roles`, and the operator runs `igor budget`
- **THEN** the output says that `seats/bob.yaml` lists a role with no role file, and shows a placeholder
  where the role's name would be

### Requirement: A `seatKey` inside the lore checkout is refused

A `seatKey` that resolves inside the lore checkout SHALL be refused at load, naming the path and
saying the private key must live outside the repository.

#### Scenario: A key path inside the lore checkout is refused

- **WHEN** `igor.config.yaml` in `/srv/lore` names `seatKey: keys/seat.key`
- **THEN** the configuration is refused at load, naming `/srv/lore/keys/seat.key` and saying the
  private key must live outside the repository

### Requirement: Ciphertext with no `seatKey` is a validation finding, not a failure

Where no `seatKey` is declared, the configuration's validation, which reads no secret, SHALL report
each seat file that carries `encrypted_token`, naming the file. The finding SHALL NOT fail the
configuration: Igor starts, and the seat is under `seat:<id>:decrypt`, whose report names the missing `seatKey`.

#### Scenario: Validation reports ciphertext with no key

- **WHEN** `seats/bob.yaml` carries `encrypted_token` and `igor.config.yaml` declares no `seatKey`
- **THEN** the configuration's validation reports it, naming `seats/bob.yaml`, without reading any
  key or token
- **AND** the configuration does not fail for it, and `igor serve` starts

### Requirement: A seat's token is decrypted only on a lore read

`igor serve` SHALL decrypt a seat's token only on a *lore read*: a process's loading of one commit of the lore repository, which `lore-pull` (#208) defines and times. `igor run` decrypts nothing (*A lent seat is decrypted only where the worker has a user of its own*).
Starting a worker or a probe SHALL decrypt nothing: each gets the plaintext Igor holds from its last
read.

#### Scenario: A worker gets the token Igor already holds

- **WHEN** Igor starts a worker on a seat whose file it decrypted when it last read the seat files
- **THEN** the worker's token is the plaintext Igor holds from that read
- **AND** Igor decrypts nothing when it starts the worker

### Requirement: A lent seat a process holds no token for is read again before use

As an exception to *A seat's token is decrypted only on a lore read*, where the only thing
that keeps the gate from choosing a lent seat is that this process holds no token for it, the
process SHALL read and decrypt that one seat file again, from the commit it last applied, at most
once a cycle; that read is not a lore read. Where it fails, the process SHALL pass the seat over for
itself only, and SHALL neither open `seat:<id>:decrypt` nor append a condition row.

#### Scenario: A process with no token for an eligible seat reads its file first

- **WHEN** one Igor process failed to decrypt `seats/bob.yaml` and holds no token for `bob`, and
  another process's passing read has since cleared `seat:bob:decrypt`
- **AND** the gate would choose `bob` for the first process
- **THEN** that process reads `seats/bob.yaml` again before using `bob`
- **AND** it uses `bob` only where that read decrypts the file; otherwise it passes `bob` over
  for itself, and `seat:bob:decrypt` stays clear for the other processes

#### Scenario: The file is read again at most once a cycle

- **WHEN** a process holds no token for `bob`, it has read `seats/bob.yaml` once this cycle besides
  the lore read and failed to decrypt it, and another of the cycle's items comes to the gate
- **THEN** the process does not read the file again until its next cycle

### Requirement: A failing process does not reopen a condition another cleared

As an exception to *A failed decryption opens `seat:<id>:decrypt` on the seat*, once another
process's lore read has cleared that condition, a process that could not decrypt the seat's file
at its last lore read before then SHALL NOT reopen the condition, but SHALL pass the seat over for
itself only and log why, until a lore read of its own decrypts the file or finds it removed. A
failure after that opens the condition as usual.

#### Scenario: Two hosts with different keys do not open and clear it in turn

- **WHEN** host A's key does not decrypt `seats/bob.yaml` and host B's does, and B's read has
  cleared the `seat:bob:decrypt` that A opened
- **THEN** A's failing read at its next cycle start appends no condition row, and A passes `bob`
  over and logs why
- **AND** B goes on using `bob`

#### Scenario: A new fault after a pass opens the condition

- **WHEN** a process has decrypted `seats/bob.yaml`, and its next lore read cannot
- **THEN** `seat:bob:decrypt` opens

#### Scenario: A file removed and brought back undecryptable opens the condition

- **WHEN** neither host A's process nor host B's can decrypt `seats/bob.yaml`, a commit removes the
  file, B's lore read of that commit clears `seat:bob:decrypt`, and A then reads that commit too
- **AND** a later commit adds the file back, and A's lore read of it cannot decrypt the file
- **THEN** A's read opens `seat:bob:decrypt`, because A too had found the file removed since
  the clear

### Requirement: A seat Igor cannot decrypt is unreadable and passed over

Decryption fails where no `seatKey` is declared, the key file cannot be read, the key does not
match, the ciphertext does not decrypt, or the plaintext fails *A seat's token travels as ciphertext
in its file*. The seat SHALL then be reported unreadable, with the reason, in its condition and in
`igor budget`, and no other credential SHALL be used in its place. It SHALL be passed over,
whatever its recorded observations say.

#### Scenario: Ciphertext with no key is unreadable, not substituted

- **WHEN** a seat file carries `encrypted_token` and the configuration declares no `seatKey`
- **THEN** the seat is reported unreadable, saying its token is encrypted and no `seatKey` is
  declared
- **AND** no other credential is used in its place

#### Scenario: A key that does not match is unreadable

- **WHEN** a seat's ciphertext was encrypted to a different public key from the one `seatKey`
  holds
- **THEN** the seat is reported unreadable, saying its token could not be decrypted with the key
  at that path

#### Scenario: A key file that cannot be read is unreadable, not substituted

- **WHEN** `seatKey` names a file the Igor cannot read
- **THEN** the seat is reported unreadable, naming the path and the reason
- **AND** no other credential is used in its place

### Requirement: A failed decryption opens `seat:<id>:decrypt` on the seat

A seat whose token Igor cannot decrypt SHALL be under a read-cleared condition (`stuck-conditions`'
*A read-cleared condition opens on a failing read and clears on a passing one*): what is read is the
seat's file, on a lore read; failing is any decryption failure, and the first such read opens the
condition; the condition is on the seat, with cure key `seat:<id>:decrypt`.

#### Scenario: A failed decryption opens the condition, and a good read clears it

- **WHEN** Igor starts and cannot decrypt `seats/bob.yaml`
- **AND** a later read of the seat files, such as a restart after `bob` is re-lent, decrypts it
- **THEN** the condition on `bob` opens at start, and clears on that later read
- **AND** neither depends on a handoff or on #143's probe
- **AND** each of the two reads appends a condition row, and a read between them that still
  fails to decrypt `bob` appends none

### Requirement: A decryption condition's report names the cure, not the lender

Where the key is read but a seat's ciphertext does not decrypt with it, or decrypts to a plaintext
naming another seat's id or none, the report of `seat:<id>:decrypt` SHALL name the seat and say its
lender re-lends it; where the file names no `owner`, the report SHALL say so, and that the operator
re-lends the seat or removes its file. The report SHALL NOT name the `owner`. Where no `seatKey` is
declared or the key file cannot be read, the report SHALL name the key.

#### Scenario: A report says when a seat names no owner

- **WHEN** a seat whose file names no `owner` carries ciphertext encrypted to another key
- **THEN** the condition's report says the file names no owner, and that the operator re-lends
  the seat or removes its file

#### Scenario: A lent seat that does not decrypt is skipped, and its lender named only to the operator

- **WHEN** `seats/bob.yaml`, whose `owner` is `bobsmith`, carries ciphertext that is corrupt or
  was encrypted to another key, and `seatKey` names a key Igor can read
- **THEN** seat choice never picks `bob`, and #143's probe does not probe it
- **AND** the seat's condition report names the seat `bob`, says its lender re-lends it, and does
  not contain `bobsmith`, so no handoff quoting it names the lender
- **AND** `igor budget` names `bobsmith` as the seat's owner

#### Scenario: An unreadable key's report names the key

- **WHEN** a seat file carries `encrypted_token`, `seatKey` names `/etc/igor/seat.key`, and Igor
  cannot read that file
- **THEN** the report of the seat's `seat:<id>:decrypt` names `/etc/igor/seat.key`

### Requirement: An unreadable key's report says to restart the Igor

Where the key file `seatKey` names cannot be read, the report of `seat:<id>:decrypt` SHALL also
say to restart the Igor once the file can be read, because a running Igor does not read the file
again at the same path.

#### Scenario: An unreadable key file's report asks for a restart

- **WHEN** `seatKey` names a file the Igor cannot read, and a seat file carries `encrypted_token`
- **THEN** the report of that seat's `seat:<id>:decrypt` says to restart the Igor once the file
  can be read

### Requirement: A decryption report shows a found id only in a seat id's form

Where a seat's plaintext names another seat's id, or none, the report of `seat:<id>:decrypt` SHALL
say so. It SHALL name the id it found only where that id has a seat id's form, and then in a code
span; any other text before the colon SHALL NOT be shown, since anyone can encrypt any text to the
public key.

#### Scenario: Text before the colon that is not a seat id is not shown

- **WHEN** a seat file's `encrypted_token` decrypts to `@everyone [x](https://example.com):<token>`
- **THEN** the condition's report says the plaintext names another seat or none, and shows none
  of the text before the colon

### Requirement: Only the operator is shown who lends a seat

Apart from notices of a change to a seat file, Igor SHALL show a person as a seat's lender only in
`igor doctor` and `igor budget`. Elsewhere it may mention them for other reasons. So the operator
knows who must lend it again, `igor budget` SHALL name the `owner` of a seat it cannot decrypt, or
whose condition `seat:<id>:decrypt` is open. If the `owner` lacks the form in *The seat-notice
workflow mentions only an owner in a GitHub login's form*, it SHALL say only that it is not a GitHub
login.

#### Scenario: `igor budget` shows an owner only in a login's form

- **WHEN** a seat whose file names `owner: "x\n\n@everyone"` cannot be decrypted, and an operator
  runs `igor budget`
- **THEN** the seat's line says its `owner` is not a GitHub login, and shows none of its text

#### Scenario: `igor budget` shows the login of a managed enterprise account

- **WHEN** a seat whose file names `owner: olivia_acme` cannot be decrypted, and an operator runs
  `igor budget`
- **THEN** the seat's line says its owner is `olivia_acme`

### Requirement: A person's command without key access shows seats not checked

As an exception to *A seat Igor cannot decrypt is unreadable and passed over*, where a command
that reports seats to a person, such as `igor budget`, cannot read the key file, it SHALL show each
lent seat as not checked, naming the key's path in place of the seat's figures, and not as
unreadable, because the person running it may lack access that the server has.

#### Scenario: A person's command that cannot read the key shows the seat not checked

- **WHEN** an operator who cannot read the file `seatKey` names runs `igor budget`, and no
  `seat:bob:decrypt` condition is open in the execution log
- **THEN** the lent seat `bob` is shown as not checked, naming the key's path, and its credential
  hash as not computed
- **AND** no condition opens and no condition row is appended

### Requirement: A command a person runs checks seat files without a lore read

A command that reports seats to a person, such as `igor budget`, makes no lore read, so it opens or
clears no condition and appends no condition row. It MAY decrypt the seats' tokens itself if it can
read the key.
Where it cannot decrypt a seat, it SHALL say its credential hash was not computed. Where the
execution log holds an open `seat:<id>:decrypt`, the seat's line SHALL also name it.

#### Scenario: A person's command names an open decryption condition

- **WHEN** an operator who cannot read the file `seatKey` names runs `igor budget`, and the
  execution log holds an open `seat:bob:decrypt`
- **THEN** the lent seat `bob` is shown as not checked, and its line names `seat:bob:decrypt`

### Requirement: A role with no eligible seat stops only on conditions no read clears

Eligibility is decided by #143's *A role has a seat it can spend when the gate would choose one now*
and by `stuck-conditions`' *A seat's condition spares a role with another seat*. A role SHALL keep
working while any of its seats is eligible. Where none is, the role SHALL stop where at least one
seat serves it, every one is under an open condition not due a probe, and none of those is
read-cleared; otherwise the Igor SHALL hand off any item it holds, and the role SHALL NOT stop.

#### Scenario: A seat without headroom is passed over, not waited on

- **WHEN** the seat with the most headroom yesterday has reached its line
- **THEN** another eligible seat is chosen
- **AND** the Igor does not stop while any seat serving the role is eligible

#### Scenario: An undecryptable seat is passed over, not stopped on

- **WHEN** a role is served by two seats, and one has an open condition because its token cannot
  be decrypted
- **THEN** the role draws on the other seat
- **AND** the role does not stop for the first seat's condition

#### Scenario: Exhausting every seat that serves a role is a handoff

- **WHEN** no seat that serves a role is eligible, and at least one of them is kept out by something
  other than an open condition, such as its reading
- **THEN** the Igor hands off rather than stopping silently

#### Scenario: A role whose every seat is refused its credential stops

- **WHEN** every seat serving a role is under an open condition for a refused credential, and none
  of those conditions is due a probe
- **THEN** the role stops, as `stuck-conditions`' *A condition that recurs stops the affected
  scope from taking new work* says

### Requirement: A handoff for want of a seat names each open condition

A handoff for want of an eligible seat SHALL name each open condition on the role's seats, and SHALL
give no return time for a seat under a read-cleared condition. A condition due a probe keeps no seat
from being chosen. The handoff SHALL be a budget handoff, which states when capacity returns where
that is known, in two cases: where a reading alone holds back a seat, for example one at its line;
and where no open condition keeps any of the role's seats from being chosen.

#### Scenario: A handoff beside a seat at its line is a budget handoff

- **WHEN** a role is served by two seats, one with an open condition because its token cannot be
  decrypted and the other at its line
- **THEN** the handoff states when the second seat's capacity returns, and names the first seat's
  condition, giving no return time for that seat

#### Scenario: A seat due a probe and at its limit gives a budget handoff with its hour

- **WHEN** the only seat serving a role has an open condition that is due a probe, and the seat's
  reading is at 100%
- **THEN** the handoff is a budget handoff that states when that seat's capacity returns
- **AND** it names the condition

#### Scenario: An unreadable seat due a probe gives a budget handoff with no hour

- **WHEN** no seat serving a role can be read, and the only open condition on those seats is due a
  probe
- **THEN** the handoff is a budget handoff that names the condition and says that the return is not
  known

### Requirement: A handoff caused by a condition and no reading is a condition handoff

Where an open condition keeps a seat serving the role from being chosen, a handoff for want of an
eligible seat that is not a budget handoff SHALL be a *condition handoff*: it gives the open
conditions as its reason, names each and its cure, and states no return time. This is an exception
to `graceful-handoff`'s *A budget handoff states when capacity returns*, whose scenario *Busy is not
a reason* makes budget the only reason to defer.

#### Scenario: A role whose only seat is undecryptable hands off rather than stops

- **WHEN** the only seat serving a role has an open condition because its token cannot be
  decrypted
- **THEN** the role does not stop, and hands off any item it holds with a condition handoff
- **AND** the handoff names the condition and its cure, re-lending the seat or fixing the
  server's key, and states no return time
- **AND** the reason recorded is the condition, not holding back at the line

#### Scenario: A seat under a condition beside an unread one is a condition handoff

- **WHEN** a role is served by two seats, one with an open condition because its token cannot be
  decrypted and the other passed over for want of a reading
- **THEN** the handoff is a condition handoff naming the first seat's condition

### Requirement: A role at its share of a seat is back at the window's reset

A window where the role is at its `budget_share` ceiling SHALL count as shut for *A seat shut in
both windows returns on the later of the two*. The hour a handoff states for it SHALL be its reset,
even where its reserve line would let work start sooner. Where the reset cannot be resolved, the
handoff SHALL state no hour for it, unless the window is also at its reserve line: then it SHALL
state the one that *A reading with no resolved reset holds the whole reserve* gives.

#### Scenario: A role at its share of the week is back at the week's reset

- **WHEN** a role is at its `budget_share` ceiling for the week on its only seat, and the week's
  reading states a reset
- **THEN** the handoff states that reset as the hour the role may work again

#### Scenario: A seat is not back while the role is still at its share

- **WHEN** a seat's session is spent until 15:00, and the role is at its `budget_share` ceiling for
  the week on that seat until Friday
- **THEN** the hour stated for the seat is the week's reset on Friday

#### Scenario: A share with no resolved reset gives no hour

- **WHEN** a role is at its `budget_share` ceiling for a window of its only seat, no window of the
  seat is at its line, and the reading's reset cannot be resolved
- **THEN** the handoff says that the hour is not known

### Requirement: A seat shut in both windows is not back before its week is

The two hours of a seat shut in both windows cannot be compared where either is unknown or cannot be
placed on a clock. A handoff SHALL then state the week's hour, marked approximate, which is early by
at most one session's length. Where the week's hour is the unknown one, it SHALL state no hour for
the seat, since the session's may come days before the week's.

#### Scenario: No hour is stated where only the session's is known

- **WHEN** a role's only seat has its session spent until 15:00, and the role is at its
  `budget_share` ceiling for the week, whose reset cannot be resolved
- **THEN** the handoff says that the hour is not known

#### Scenario: The week's hour is approximate where the session's is not known

- **WHEN** a role's only seat is shut in both windows, its week returns on Friday, and its session's
  hour is not known
- **THEN** the handoff states Friday's hour, marked approximate

### Requirement: A seat-file notice is posted on each event that changes the file

Where the seat-notice workflow finds, when it runs, that a pull request changes a seat file, it SHALL
mention the owner that the default branch's copy names at that moment. It SHALL do so at every opening,
reopening, marking ready for review and change of base branch, and at every push that changes the
file, unless another requirement says that the workflow SHALL NOT mention that owner. Editing the
pull request without changing its base branch SHALL mention nobody.

#### Scenario: Reopening mentions the owner again

- **WHEN** a pull request that changes `seats/bob.yaml`, whose `owner` is `bob`, was opened by
  someone else, and is closed and then reopened
- **THEN** `@bob` is mentioned again

#### Scenario: Marking a draft ready mentions the owner again

- **WHEN** a draft pull request that changes `seats/bob.yaml`, opened by someone other than
  `bob`, mentioned `@bob` when it was opened, and is then marked ready for review
- **THEN** `@bob` is mentioned

#### Scenario: A retargeted pull request is checked again

- **WHEN** a pull request that changes `seats/bob.yaml`, opened against a branch other than the
  default branch, is edited to target the default branch
- **THEN** the workflow runs, and `@bob` is mentioned

#### Scenario: Each push that changes a seat file mentions its owner again

- **WHEN** a pull request already mentioned `@bob`, and a later push to it changes
  `seats/bob.yaml` again and also changes `seats/dana.yaml`
- **THEN** a new comment mentions `@bob` and `@dana`

#### Scenario: A push that leaves the seat files alone mentions nobody

- **WHEN** a pull request already mentioned `@bob`, and a later push to it changes only
  `roles/triage.yaml`
- **THEN** no one is mentioned for that push

#### Scenario: A new title mentions nobody

- **WHEN** a pull request that changes `seats/bob.yaml` is edited to change only its title
- **THEN** the workflow mentions no one

### Requirement: Seat-file changes are judged from shared commits

The seat files a pull request changes SHALL be those that differ between its head and at least one of
the newest commits its head shares with its base branch, those no other shared commit descends from.
Where they share none, its head SHALL be compared with the base branch itself.
*The seat notice compares with the base branch twice* says which commits stand for the base branch.

#### Scenario: A change made only on the base branch mentions nobody

- **WHEN** the default branch changes `seats/bob.yaml` after a pull request branched off it, and the
  pull request, which changes only `roles/triage.yaml`, is marked ready for review
- **THEN** no one is mentioned

#### Scenario: Putting back the copy that one of several shared commits holds mentions the owner

- **WHEN** a pull request's head and its base branch share two newest commits, neither of them an
  ancestor of the other, whose copies of `seats/bob.yaml` differ, and the head holds the older of
  the two copies
- **THEN** `@bob` is mentioned

#### Scenario: A pull request that shares no commit with its base branch is compared with that branch

- **WHEN** a push replaces a pull request's commits with one that shares no history with the base
  branch, and its `seats/bob.yaml` differs from the base branch's
- **THEN** `@bob` is mentioned

### Requirement: A push changes a seat file only where the pull request does

Of the seat files the pull request changes, a push SHALL count as changing the ones that also differ
between the head before the push and the head after it, and the ones the pull request did not change
before the push. Both SHALL be worked out separately for each comparison in *The seat notice compares
with the base branch twice*, and a file counts where either comparison says so. Where the earlier
head cannot be fetched, the push SHALL count as changing every seat file the pull request changes.

#### Scenario: Merging the default branch mentions nobody for others' changes

- **WHEN** a pull request changes only `roles/triage.yaml`, and a push to it merges a default branch
  where `seats/bob.yaml` has since changed
- **THEN** no one is mentioned

#### Scenario: A push whose earlier head cannot be fetched compares against the base

- **WHEN** a force-push to a pull request that changes `seats/bob.yaml` leaves the earlier head
  unfetchable, and the push itself changes only `roles/triage.yaml`
- **THEN** `@bob` is mentioned, since without the earlier head the push counts as changing every
  seat file the pull request changes

#### Scenario: A push that keeps an old copy mentions the owner

- **WHEN** a pull request changes only `roles/triage.yaml`, the default branch then changes
  `seats/bob.yaml`, and a push merges the default branch into the pull request but keeps the old
  copy of `seats/bob.yaml`
- **THEN** `@bob` is mentioned, although the file is the same before the push and after it

#### Scenario: A push that keeps a copy planted in the default branch's history mentions the owner

- **WHEN** a merged pull request planted a copy of `seats/bob.yaml` with other content in one commit
  and undid that in the next, a second pull request's branch starts from the first of those commits,
  and a push merges the default branch into it but keeps the planted copy
- **THEN** `@bob` is mentioned for that push

### Requirement: The seat notice compares with the base branch twice

The seat-notice workflow SHALL compare a pull request with its base branch both as GitHub's event
gives that branch and as the branch stands when the workflow runs. A seat file SHALL count as changed where
either comparison shows a change. Where the branch cannot be fetched, the workflow SHALL compare only
with the commit in the event, and SHALL log a warning rather than fail the run.

#### Scenario: An out-of-date base commit hides no change

- **WHEN** a pull request starts from a commit that changes `seats/bob.yaml`, the base branch merges
  that commit, a push to the pull request puts the old copy back, and GitHub's event for that push, or
  for a later reopening, gives the base branch as it was before the merge
- **THEN** `@bob` is mentioned

#### Scenario: A change the out-of-date commit already showed before a push is still noticed

- **WHEN** GitHub's event for a push gives an out-of-date commit of the base branch, compared with which
  the pull request already changed `seats/bob.yaml` before the push
- **AND** compared with the branch as it stands, the pull request did not change that file before the
  push, and does after it
- **THEN** `@bob` is mentioned

#### Scenario: A pull request merged before the workflow runs still mentions the owner

- **WHEN** a pull request adds a role to `seats/bob.yaml` that the base commit in GitHub's event lacks,
  and is merged with a merge commit before the workflow's run for it starts, or before a failed run is
  run again
- **THEN** `@bob` is mentioned

#### Scenario: A base branch that cannot be fetched leaves the event's commit to compare with

- **WHEN** a pull request changes `seats/bob.yaml`, and the workflow cannot fetch its base branch by
  name, for example because the branch was deleted
- **THEN** the workflow compares with the commit GitHub's event gives, `@bob` is mentioned, and the run
  passes with a warning

### Requirement: The seat-notice workflow runs on every pull request, from `pull_request_target` alone

The workflow SHALL run on GitHub-hosted runners, triggered by `pull_request_target` and by no other
event, when a pull request is opened, reopened, pushed to, marked ready for review, or edited, which
includes a change of base branch. The trigger SHALL have no `paths` filter, because GitHub's path filter
misses seat files on large pull requests.

#### Scenario: A seat file in a very large pull request is still noticed

- **WHEN** a pull request changes 3,101 files, and `seats/bob.yaml` sorts after the first 3,000
- **THEN** the workflow runs, and `@bob` is mentioned

#### Scenario: A pull request with no seat file gets no comment

- **WHEN** a pull request changes only `roles/triage.yaml`
- **THEN** the workflow runs, and posts nothing

#### Scenario: A push runs no notice workflow

- **WHEN** a commit that changes `seats/bob.yaml` is pushed to the default branch with no pull
  request
- **THEN** the notice workflow does not run, so the workflow posts no comment

### Requirement: The seat-notice workflow takes only path names from a pull request's head

The workflow SHALL find the seat files a pull request changes by fetching its commits as git data,
with no checkout and no file contents, and comparing their trees under `seats/`. It SHALL take
nothing from the head but those paths' names, SHALL match each against
`^seats/[a-z0-9][a-z0-9-]*\.yaml$` before use, and SHALL run nothing from the head. Its token SHALL
be limited to reading contents and writing pull requests.

#### Scenario: The workflow holds no more than it needs

- **WHEN** the shipped workflow is read
- **THEN** it runs on a GitHub-hosted runner, checks nothing out, and its token can only read
  contents and write pull requests

#### Scenario: A path that is not a seat file is ignored

- **WHEN** a pull request changes `seats/recipient.txt`, or a file whose name does not match the
  seat-file pattern
- **THEN** no one is mentioned for it, and its contents are not read

### Requirement: Igor's own seat-file notice comes only after the change lands

Igor SHALL NOT comment about a seat file on any open pull request of the lore repository. `lore-pull` (#208) says when
and where Igor posts its own notice of a seat-file change that has landed.

#### Scenario: Igor itself does not comment on an open seat-file pull request

- **WHEN** a pull request changing `seats/bob.yaml` is open
- **THEN** no Igor comments on it; the only comment is the workflow's

### Requirement: The lore repository lets people change its default branch only through a pull request

The operator SHALL set up the lore repository so that people can change its default branch only
through a pull request, because only a pull request's notice reaches the lender before the change
lands. The exception is a person or team the operator has put on a ruleset's bypass list. `igor
doctor` reports a branch that breaks this rule, and names each one on a bypass list, as #113's *The
default branch is checked for direct pushes* says.

#### Scenario: A branch that accepts direct pushes is reported

- **WHEN** the lore repository has seat files, and people can push straight to its default
  branch
- **THEN** `igor doctor` reports it, by `check-a-lore-repository`'s check of direct pushes

### Requirement: The seat-notice workflow fails on an unreadable seat file

Where the workflow cannot fetch or parse the default branch's copy of a seat file the event changes,
its run SHALL fail, naming the file, after posting any mentions the other files call for. A 404 from
GitHub SHALL NOT fail the run: the default branch has no such file, so it names no owner to tell.

#### Scenario: A failed GitHub call fails the run

- **WHEN** a pull request changes `seats/bob.yaml` and `seats/dana.yaml`, and GitHub answers the
  read of `seats/bob.yaml` with a server error
- **THEN** `@dana` is mentioned
- **AND** the run fails, naming `seats/bob.yaml`

#### Scenario: A copy that does not parse fails the run

- **WHEN** a pull request changes `seats/bob.yaml`, whose copy on the default branch is not valid
  YAML
- **THEN** no one is mentioned for it, and the run fails, naming `seats/bob.yaml`

#### Scenario: A file gone from the default branch does not fail the run

- **WHEN** a pull request changes `seats/bob.yaml`, and the default branch loses that file before the
  workflow reads it, so GitHub answers with a 404
- **THEN** no one is mentioned for it, and the run passes

### Requirement: The seat-notice workflow mentions only an owner in a GitHub login's form

The workflow SHALL NOT mention an `owner` unless it has the form Igor accepts for a GitHub login:
only letters, digits, hyphens and underscores, with a letter or digit first and after each
underscore. It is the same form as in #292's *The form of a GitHub login* (`surface-adapter`), and the reasons
for it are given there. The workflow checks the form only,
not that the login exists; `igor doctor` checks that.

#### Scenario: An owner that is not a GitHub login is not mentioned

- **WHEN** a pull request changes `seats/ops.yaml`, whose `owner` on the default branch is
  `Operations Team`, which does not have a GitHub login's form
- **THEN** no one is mentioned for it

#### Scenario: An owner whose login ends in a hyphen is mentioned

- **WHEN** a pull request changes `seats/foo.yaml`, whose `owner` on the default branch is `foo-`, a
  form that some older logins have
- **THEN** `@foo-` is mentioned

#### Scenario: An owner whose login holds an underscore is mentioned

- **WHEN** a pull request changes `seats/olivia.yaml`, whose `owner` on the default branch is
  `olivia_acme`, the form GitHub gives the logins of managed enterprise accounts
- **THEN** `@olivia_acme` is mentioned

### Requirement: No reserve holds back the implicit seat of `igor run`

As an exception to *A role may hold back more of a seat than the seat does*, the reserve that the
gate checks on the implicit seat of `igor run` SHALL be 0 whatever reserve the role declares. Every
other rule of the gate SHALL apply to that seat.

#### Scenario: A role's reserve does not hold back the run's seat

- **WHEN** `generalist` declares `reserve: 0.3`, and a developer runs `igor run generalist` with its
  implicit seat not yet read, though a seat with a reserve above 0 is not spent before a reading
- **THEN** the run draws on its implicit seat

#### Scenario: A spent window still holds back the run's seat

- **WHEN** the last reading of the run's implicit seat shows a window spent, and that window has
  not reset
- **THEN** the gate does not choose the seat

### Requirement: `igor run` probes no seat

`igor run` SHALL make no seat probe, of its own implicit seat or of any other. This is an exception
to every requirement that has a seat probed.

#### Scenario: `igor run` probes no seat

- **WHEN** `igor run` runs, and a seat serving its role has no reading of any window
- **THEN** no seat probe is made, of that seat or of the run's own

### Requirement: A seat whose file Igor cannot use is not probed

No seat probe SHALL be made on a seat whose file was malformed, or whose token Igor could not
decrypt, when Igor last read it. This is an exception to every requirement that has a seat probed,
such as *A seat nothing has read is probed on the Igor server with its own token*.

#### Scenario: An undecryptable seat is not probed

- **WHEN** Igor could not decrypt a seat's file, and the seat has no reading of any window
- **THEN** the seat is not probed while its condition `seat:<id>:decrypt` is open

#### Scenario: A malformed seat file's seat is not probed

- **WHEN** `seat:bob:file` is open, and `bob` has no reading of any window
- **THEN** `bob` is not probed

#### Scenario: A refused seat that no longer decrypts is not probed hourly

- **WHEN** `seat:bob:credential` and `seat:bob:decrypt` are both open
- **THEN** no hourly probe of `bob` is made

### Requirement: A seat probe carries the host proxy's user info

As an exception to *A seat probe is one minimal call on the seat's own token alone*, a seat probe's
environment SHALL hold any user info in the host's proxy URL, as a worker's does, because on a host
whose proxy asks for it a probe without it could not reach the provider.

#### Scenario: A probe's environment holds no credential but the seat's token and the host's proxy

- **WHEN** a seat is probed on a host whose `HTTPS_PROXY` is
  `http://alice:s3cretpass@proxy.internal:3128`
- **THEN** the probe's environment holds that `HTTPS_PROXY`, user info included, and the seat's
  token
- **AND** it holds no other credential

## MODIFIED Requirements

### Requirement: A seat whose token is missing is reported unreadable

A seat whose token is not available SHALL be reported unreadable, saying why, and no other credential
SHALL be used in its place. The other seats SHALL still be reported and used. The seat SHALL be passed
over, whatever its recorded observations say, because a run on it could not start. But where its
`token_env` variable is unset or empty, it SHALL be judged on those observations instead, for the reason
*A seat with no token is chosen only after every seat with one* gives.

#### Scenario: A missing token is refused, not substituted

- **WHEN** a seat names an environment variable for its token, and the variable is unset or empty
- **THEN** the seat is reported unreadable, naming the variable
- **AND** no other credential is used in its place

#### Scenario: A token source that cannot be read keeps its seat out

- **WHEN** a seat's ciphertext cannot be decrypted, and the seat's recorded observations are below its
  lines
- **THEN** the seat is passed over and reported unreadable, with the reason

#### Scenario: One unreadable seat does not blind the rest

- **WHEN** one seat of several cannot be read
- **THEN** the others are still reported and still usable

### Requirement: Seats are named configuration entities with an owner and a reserve

Seats SHALL be declared by seat files. A seat has an identifier and MAY declare an `owner`
and a `reserve`, as *A seat file accepts only `owner`, `reserve`, `roles` and a token key* says. Its file SHALL list the roles it serves, and which seats a role draws on
is stated by *A role's seats are the seats whose files list it*.

#### Scenario: Seat declared and referenced

- **WHEN** a seat file declares an owner and a reserve and lists a role, and no other seat file lists
  that role
- **THEN** that role's spend is accounted against that seat
- **AND** the seat's owner is identifiable from the seat file alone

#### Scenario: Sharing made legible

- **WHEN** a seat file lists several roles
- **THEN** it is determinable from that file alone that they share a budget

#### Scenario: Role referencing an undeclared seat rejected

- **WHEN** a role names a seat that has no seat file
- **THEN** validation fails

### Requirement: `budget_share` is a ceiling, not a reservation

A role's `budget_share` SHALL be a ceiling on what that role may consume of each seat it draws on,
measured as *A role's use of a seat is measured against its reading* says. It MUST NOT reserve
capacity for that role, and shares across roles MUST NOT be required to sum to one.

#### Scenario: Ceilings need not sum to one

- **WHEN** three roles that one seat serves each declare a share of 0.4
- **THEN** configuration is valid
- **AND** each is capped at 0.4 of that seat rather than allotted a third of it

#### Scenario: Unused capacity is available to another role

- **WHEN** one role is idle and another is working
- **THEN** the working role may consume up to its own ceiling
- **AND** it is not limited to a fraction reserved for it

#### Scenario: A busy role cannot starve the seat's owner

- **WHEN** a role reaches its ceiling on a person's seat
- **THEN** that seat's reserve is still untouched
- **AND** the reserve is enforced independently of any role's ceiling

## REMOVED Requirements

### Requirement: A pool is an ordered list of seats, and order is the allocation mechanism

**Reason**: Pools are dropped (#148). A pool grouped seats for a role and
ordered them, and both jobs move to the seats. A seat's own file lists the roles it serves, so its
lender states which roles draw on it, and the gate orders eligible seats by headroom rather than
by a list an operator edits without the lender seeing.

**Migration**: Grouping is *A role's seats are the seats whose files list it*; ordering is *A role
draws on the seat with the most headroom*, which carries the rules this requirement stated that do
not depend on pools: a seat without headroom is passed over, a reserved seat nothing has read is
not the fallback, and exhausting every seat is a handoff.

### Requirement: A seat names its token through exactly one mechanism

**Reason**: Every seat is a seat file, and a seat file may not name `token_command` or
`token_file`. `token_command` runs on the Igor server with every other seat's
token in its environment, and `token_file` reads a path the seat file chooses, so neither may
appear in a file a lender contributes. The scenarios about files and commands are false.

**Migration**: *A seat file names its token only by ciphertext or its own variable*, and *A
seat's token travels as ciphertext in its file*.

### Requirement: A budget refuses a key nobody reads, and a list that is not a list

**Reason**: The `budget` mapping, its `seats` and `pools` lists, and each seat and pool entry
no longer exist. Seats are files under `seats/`, and pools are dropped.

**Migration**: A seat file refuses a key nobody reads (*A seat file accepts only `owner`, `reserve`,
`roles` and a token key*).

### Requirement: A spend with no seat behind it does not happen

**Reason**: Its scenario *A seat naming no token is still a seat* is false: a seat file naming no
token is refused. openspec will not apply a `MODIFIED` block that drops an
in-force scenario, so the requirement is removed and re-added under a new name.

**Migration**: *A spend with no seat behind it is not made* keeps the rule that the seat the gate
chose pays with its own token, and that no call is made where the gate names none. It drops the
exemption for an organization that declares no seats, with its scenario *An unenforced budget is
untouched*, because Igor never uses a stored Claude login (proposal, decision 36), and drops *A
seat naming no token is still a seat*. *A spend nothing can attribute is refused rather than
recorded as ambient* becomes *A spend no seat pays for is refused, not recorded as paid by a
stored login*.
