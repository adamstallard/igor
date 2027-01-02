This change's code is built on `read-seat-windows-from-the-stream` (#143), which contains `condition-backoff` (#101)
and `probe-claim` (#228). These tasks wait for the code of other changes:
- 3.3a and 3.3b for `redact-state-branch` (#217), whose `rememberSecret` they call;
- all of section 8 but 8.4 and 8.4a for `check-a-lore-repository` (#113), which adds `igor doctor`;
- 8.4 and 8.4a for `worker-user` (#175), which is built after this change (proposal, decision 11). Whoever builds #175
  builds and ticks them. Gate two of this change, the review of its implementation, does not wait for them.

Line numbers below are a rough guide: they are `main`'s from before this change and the ones it is
built on, which move them. The names are what to find. *Gate two* is the review of the implementation, after Adam approves this
specification. Where a task quotes text in a fenced block, that text is the deliverable: unless the
task itself says who may reword it, it may be reworded only where a measurement in section 1
contradicts it, and then `design.md` records the measurement.

## 1. Measure what the guides depend on

- [x] 1.1 Confirm `age-encryption` decrypts what `age -r <recipient> | base64 | tr -d '\n'`
      produces on macOS and Linux, after `base64 -d`, and that `age-keygen -y` derives the same
      recipient the package derives from the identity. Confirmed 2026-10-18, both ways and across
      the two systems: `design.md`, *Encryption and decryption use the `age-encryption` package*
- [x] 1.2 Find how the holder of a `claude setup-token` token revokes it. Answered by Adam,
      2026-10-19: through the claude.ai web interface; he did not give the exact page.
      `design.md`, *How the token reaches the server*, records it, and the lender guide says so
      (9.4, 9.7)

- [x] 1.3 Before gate two, create a throwaway `setup-token`, revoke it through the claude.ai web
      interface (where to revoke is decision 61; this measurement is decision 74), and confirm
      that a model call with it is then refused. Confirmed 2026-12-31 with one token, whose call right
      after revoking was refused: `design.md`, *How the token reaches the server*

## 2. Seats from files

- [x] 2.1 Replace `parseOrgBudget` with a reader of `<destination>/seats/*.yaml`, in
      `src/seat-file.ts`, that returns the seats, each with its `roles`. The id is the filename; the keys are those of
      *A seat file accepts only `owner`, `reserve`, `roles` and a token key*, any other refused by `keyCheck` in the shape every other level uses. `Pool`,
      `OrgBudget.pools`, `POOL_KEYS`, `BUDGET_KEYS` and `requireList`'s pool use go, and so do the
      `dedicated` key and the `Seat.dedicated` field
- [x] 2.2 Refusals, worded so:

      ```
      seats/<file>: the filename is the seat's id, so a seat file does not declare `id`
      seats/<file>: a seat's id is lowercase letters, digits and hyphens, starting with a letter or digit
      seats/<id>.yaml: `reserve` is <given>. It must be a number from 0 to 1: how much of each usage window Igors try to leave for the seat's holder
      seats/<id>.yaml: `roles` is required: the list of roles this seat serves, which may be empty
      seats/<id>.yaml lists "<role>", the org base, which is not a role a seat serves. Roles: <names>
      ```

      A file is not refused for listing a name with no role file. That name is shown by the
      configuration's validation, by `igor budget`, and in the refusal of a role that no seat file
      lists, worded so:

      ```
      seats/<id>.yaml lists role "<name>", which has no file under roles/, so the seat serves no role by that name.
      ```

- [x] 2.2a A seat file that a refusal of 2.2 or 3.2 names, or whose YAML does not parse, is
      malformed and takes only its own seat out (proposal, decisions 67 and 72; *A malformed seat
      file takes only its own seat out*). The configuration loads; the seat is ineligible and
      skipped by #143's probe, under the read-cleared condition `seat:<id>:file`, which a later
      lore read finding the file well formed clears. Every file whose name is not a seat id
      shares one condition, `seats:filename`. A lore read also clears `seat:<id>:file` where its commit
      lacks the seat's file, and `seats:filename` where every `*.yaml` file in
      `seats/` is named for a seat id (*Removing a broken seat file clears its condition*). 3.2's plain-token refusal still fails the
      configuration. For every other refusal, the configuration's validation reports its text without failing,
      and `igor doctor` (8.3a) and `igor budget` show it. The condition's report quotes nothing from the file but
      its name, worded so (may be reworded; it must name no key, value or owner from the file):

      ```
      seats/<id>.yaml is malformed, so no role draws on seat "<id>". `igor doctor` says what is wrong with it.
      A file under seats/ has a name that is not a seat id, so it declares no seat. `igor doctor` names it.
      ```

      Where a malformed file's `roles` is still valid, its seat counts as serving those roles, but none may
      draw on it. A file whose
      `roles` is not valid, or whose name is not a seat id, may be meant for any role.
      So as long as one is present, a role that no seat file is known to list is not refused at
      load, and hands off naming the open conditions. A role whose `seat:` names a malformed file's
      seat is not refused. Each process keeps in memory whether its last lore read found each
      seat's file malformed, and whether it found any file badly named, so that it can tell when *A
      stale process does not reopen a malformed file's condition* applies to it. Tests: the scenarios of *A malformed seat file takes only its own seat out*, of
      *A stale process does not reopen a malformed file's condition* and of *Removing a broken seat file clears its condition*, except the one on
      `seat:<id>:decrypt`, which task 3.9 tests
- [x] 2.2b A refusal hides a token pasted anywhere in the file and escapes control characters, per *A refusal
      prints no Claude token and no control character from a seat file*. Built in `src/printable.ts`. Tests:
      both scenarios of that requirement. The one for the pasted token reads what `igor budget` prints
- [x] 2.3 `src/config.ts`: `budget` leaves `CONFIG_KEYS`. `seatKey` joins `CONFIG_KEYS`: a string
      path, resolved against the config file's directory. A `seatKey` that resolves inside the
      lore checkout is refused at load, worded so:

      ```
      seatKey <path> is inside the lore repository. The private key must live outside it: a file inside the repository can be committed, and everyone who can read the repository could then read the key.
      ```
- [x] 2.4 `Config.budget` is filled from the seat files at load, so callers of `config.budget` keep
      working
- [x] 2.5 Tests: each scenario of *A seat is a
      file under `seats/`, and its filename is its id*, *A malformed seat file takes only its own
      seat out*, *A malformed seat file's condition quotes nothing from it*, *A malformed file's
      valid `roles` keeps its roles handing off*, *A role a malformed
      seat file may serve hands off*, *A seat file accepts only `owner`,
      `reserve`, `roles` and a token key* and *A seat file's `roles` lists role files other than
      the org base*; no `seats/` refuses each role at load (4.1's third refusal);
      `recipient.txt` is not read as a seat

## 3. The token: ciphertext in the file, or the seat's own variable

- [x] 3.1 `TokenSource` becomes `encryptedToken` or `tokenEnv`. `resolveToken` loses the
      `tokenFile` and `tokenCommand` branches, and `runTokenCommand` and
      `TOKEN_COMMAND_TIMEOUT_MS` go
- [x] 3.2 Refusals, worded so. The last fails the configuration at load; each other takes its
      seat out (2.2a):

      ```
      seats/<id>.yaml names `token_command`. A seat file names its token only with encrypted_token, the token encrypted to seats/recipient.txt, or token_env: IGOR_SEAT_<ID>, a variable in the server's environment.
      seats/<id>.yaml names `token_file`. A seat file names its token only with encrypted_token, the token encrypted to seats/recipient.txt, or token_env: IGOR_SEAT_<ID>, a variable in the server's environment.
      seats/<id>.yaml names no token. A seat file names its token with encrypted_token, the token encrypted to seats/recipient.txt, or token_env: IGOR_SEAT_<ID>, a variable in the server's environment.
      seats/<id>.yaml names both encrypted_token and token_env. Keep one.
      seats/<id>.yaml names token_env: <given>. The token variable of seat "<id>" must be IGOR_SEAT_<ID>.
      seats/<id>.yaml: token_env does not hold a variable's name. If it holds a token, that token is now in this repository's history: revoke it at Anthropic. The token variable of seat "<id>" must be IGOR_SEAT_<ID>.
      seats/<id>.yaml: encrypted_token is not an age ciphertext. If it is a token, it is now in this repository's history: revoke it at Anthropic, then run `igor seat add <id>` with a new one.
      ```

- [x] 3.3 Add the `age-encryption` dependency. Read the key file `seatKey` names once,
      when a lore read first decrypts a seat, and hold its identity in memory. Until #208 is built, Igor reads
      `igor.config.yaml` only at start, so the path cannot change while it runs. Once #208 has Igor apply a pulled
      configuration, #175's *A seat key path a lore pull brings is probed before it is read* says how Igor takes up a changed path. Decrypt each seat's
      `encryptedToken` with that identity on each lore read, and hold the plaintext in memory until the
      next one; `resolveToken` returns the held value and never decrypts. This change's `igor serve`
      makes a lore read only at start. Write the read as one function, which `lore-pull` (#208)
      calls at each cycle start too; a test of a later read calls that function again. Nothing is decrypted when a worker or a probe starts (proposal, decision 37).
      The plaintext is `<id>:<token>`: split it at the first colon, and fail decryption where
      there is no colon or the id is not the file's own; the seat's token is the part after the
      colon (proposal, decision 40). Tests: *Ciphertext copied into another seat file is refused*
      and *A plaintext with no seat id is refused*
- [ ] 3.3a Register each seat's token with credential redaction, so redaction matches it by
      value: pass it to `rememberSecret` in `src/redact.ts`, which `redact-state-branch` (#217)
      builds, at the lore read that reads it.
      - For an `encrypted_token`, pass the token part after the colon, never the whole
        `<id>:<token>` plaintext. An empty token part would register nothing, but none
        gets here: `decryptSeatToken` in `src/seat-file.ts` refuses it.
      - For a `token_env` seat, pass the value of its `IGOR_SEAT_<ID>` variable. Redaction's
        rule for variables matches only names holding a word such as `TOKEN`, and this name
        holds none.
      - Both calls are wanted: the one at the lore read, and the one #217 makes in
        `resolveToken`. Whoever merges the two changes keeps #217's call there. Text can quote a token before any
        worker starts, and the lore read is earlier.

      Credential redaction is a backstop on the state branch. The requirement *A decrypted seat
      token never touches the server's disk* still forbids the token in any record, log or
      message. A token stays registered for the life of the process, as #217's *Each listed secret is
      registered before text can hold it* says, even once the process no longer uses the
      seat the token belongs to. Test: a seat token quoted in an error message
      that the state branch records has the literal text `[redacted]` in its place there.
      This task waits for #217, which builds `rememberSecret`.
- [ ] 3.3b Register the `age` identity that `seatKey` names with credential redaction (proposal,
      decision 77). At each read of the key file (3.3), pass each `AGE-SECRET-KEY-1…` line of the file, trimmed, to `rememberSecret`. Test: the identity
      quoted in an error message that the state branch records has the literal text `[redacted]`
      in its place there.
      This task waits for #217, which builds `rememberSecret`.
- [x] 3.3c Refuse a `seatKey` that is itself a private key, in `parseSeatKey` (`src/config.ts`), as *A
      private key given as `seatKey` is refused* requires. Hide a private key, as *A private key pasted
      into configuration is hidden* requires. `requireStringArray` hides one in each name under
      `reviewers` and `experts`, `printable` (`src/printable.ts`) in what Igor prints from a seat file, and
      `ConfigError` in every refusal of `igor.config.yaml`
- [x] 3.4 Decryption failures report the seat unreadable, worded so, after the existing `seat
      "<id>"` subject:

      ```
      carries an encrypted token, and igor.config.yaml names no seatKey to decrypt it with.
      carries an encrypted token, and the key at <path> could not be read: <reason>. Once the file can be read, restart the Igor.
      carries a token encrypted to a different key from the one at <path>. Its holder re-encrypts it to seats/recipient.txt with `igor seat add <id>`.
      carries an encrypted token that could not be decrypted: <reason>
      carries a token encrypted for seat `<found>`, not for this seat. Its holder encrypts a token for this seat with `igor seat add <id>`.
      carries an encrypted token with no seat id before it. Its holder re-encrypts it with `igor seat add <id>`.
      ```

- [x] 3.5 #101's credential digest is taken of the decrypted token, without the seat id before it.
      Test: the same token encrypted twice yields one digest
- [x] 3.6 Tests: each scenario of *A seat file names its token only by ciphertext or its own
      variable*, *A seat's `token_env` is fixed by its id*, *A `token_env` that may be a token is
      not repeated*, *A seat's token travels as ciphertext in its file*, and every requirement that stands in the `seat-budget` delta from *A plain token in a
      seat file fails the configuration* to *A command a person runs checks seat files without a
      lore read*; the plaintext appears in
      no record, transcript or handoff; the existing `token_file` and `token_command` tests in
      `test/budget.test.ts` are removed with the code they test
- [x] 3.7 `src/execute.ts`'s worker environment: a lent seat's worker gets the plaintext held
      from the last read of the seat files, per the `task-execution` delta. Test: with the key
      file made unreadable after start, a worker on a seat decrypted at start still gets its
      token, and no decryption runs at spawn. The file and command cases and their tests go
- [x] 3.7a A decrypted token is held in memory only and reaches a worker only through its
      environment (*A decrypted seat token never touches the server's disk*). Test: a run with a
      seat whose token is a known test value, then a search of every log, transcript, handoff,
      condition report and file on the state branch that the run wrote, and of the argument
      lists of processes Igor started, finds the value nowhere; a forced spawn failure and a
      forced crash print the seat's id and not the value. The tests force these failures: a worker that cannot be
      started, one that exits with an error, triage with `claude` missing, a probe that throws, and a crash
      of the Igor process
- [x] 3.8 Under `igor run`, the only seat is the implicit local seat, whose token is
      `IGOR_RUN_TOKEN`'s value and whose id is `_run-` and that token's hash, the one 3.5 takes, with reserve 0 and no role reserve applied (proposal, decision 39). No seat file's seat is drawn on, and no `encrypted_token` is decrypted. No seat file
      needs to list the role. At start Igor prints, worded so:

      ```
      igor run spends the token in IGOR_RUN_TOKEN, as seat "_run-<hash>". It draws on no seat under seats/.
      ```

      Where the variable is unset or empty, `igor run` refuses before any model call, worded so:

      ```
      igor run needs a Claude token in IGOR_RUN_TOKEN. It spends that token and no other. To create one:
        1. In another terminal, run: claude setup-token
        2. Sign in with the Claude account whose subscription igor run should spend.
        3. Copy the token it prints, set IGOR_RUN_TOKEN to it, and run igor run again.
      ```

      Tests: the scenarios of *`igor run` spends its own token as an implicit local seat*, *The
      implicit seat of `igor run` has an id for each token* and
      *A lent seat is decrypted only where the worker has a user of its own*. The last one's scenario *A worker of
      `igor serve` cannot read the server's key* is tested under task 8.4 instead.
- [x] 3.8a Where the configuration names a `seatKey` and `igor run` can read the file at that
      path, `igor run` refuses to start before any model call (proposal, decision 65), worded so:

      ```
      igor run can read the seat key at <path>, and its worker runs as the same user, so it could read every lent token. Run igor run as a user that cannot read <path>.
      ```

      Test: *`igor run` refuses where it can read the server's key*
- [x] 3.8b `igor serve` decrypts no seat's `encrypted_token`, and neither draws on nor probes a
      lent seat, raising no condition for it, while its code has no worker users (#175's
      `task-execution`; proposal, decision 78). Test that such a `serve` decrypts no lent seat; the spec carries no scenario for this interim state (`design.md`, *Settled by the agents*), so the test carries no spec-trace `@scenario` tag. Such a seat serves no role there: a role whose only seats are lent is
      refused at load, and `igor budget` shows the seat as not used, saying this `serve` has no
      worker users. Test that refusal and that `igor budget` display too, linking them to no scenario.
      Task 8.4a lifts this guard with #175's build. Until #175's code lands, no `serve` decrypts
      a seat, so the tests of decryption under `serve`, such as task 3.9's, stand in a fake
      worker-user setup for #175's, passed to the code under test.
- [x] 3.9 A seat whose file Igor fails to decrypt, for any reason, on a lore read, opens a condition on the seat, and a later read that decrypts it
      clears the condition, as does a lore read whose commit lacks the file
      (*Removing a broken seat file clears its condition*). The seat is ineligible, #143's probe skips it,
      and its condition stops no role: a role with no other
      usable seat hands off rather than stops, with a condition handoff naming the condition and
      its cure and stating no return time (proposal, decision 63). Where the key is read but the
      ciphertext does not decrypt with it, the condition's report, which a handoff quotes, names
      the seat and never its `owner`, since a handoff may sit on a public issue (proposal,
      decision 58). `igor budget` names the `owner` on the seat's line, shown only where it has a
      GitHub login's form. Task 3.4's line is the seat's unreadable report, which `igor budget`
      shows, unless the user running it cannot read the key file: then it shows the seat as not
      checked, naming the key's path. Where the plaintext names another seat's id, or none, the condition's
      report adds task 3.4's line for that case. For a missing `seatKey` or a key file that
      cannot be read, the condition's report is task 3.4's line for that case, which names the key. Worded so, one line per case (may be reworded;
      each must name the seat and who re-lends it, and no owner):

      ```
      seat "<id>" carries a token this Igor cannot decrypt, so no role draws on it. Its lender re-lends it with `igor seat add <id>`; `igor budget` names the lender.
      seat "<id>" carries a token this Igor cannot decrypt, so no role draws on it. Its seat file names no owner: the operator re-lends it with `igor seat add <id>` or removes the file.
      ```

      Tests: the scenarios *A lent seat that does not decrypt is skipped, and its lender named
      only to the operator*, *`igor budget` shows an owner only in a login's form*, *A failed
      decryption opens the condition, and a good read clears it*, *Removing a seat file Igor cannot
      decrypt clears its condition*, *A role whose only seat is
      undecryptable hands off rather than stops*, and `stuck-conditions`' *An undecryptable
      seat's condition stops no role*. *A failed decryption opens the condition, and a good read clears it* needs a later lore read
      that decrypts the file. Its test writes ciphertext the key decrypts into the checkout's seat
      file, then calls 3.3's lore-read function again

- [x] 3.9a Where the gate would choose a lent seat for which the process holds no plaintext,
      because another process's passing read cleared the condition this process's read opened,
      the process first reads that seat's file again, not as a lore read, from the commit it last applied
      (proposal, decisions 60 and 71), at most once a cycle. A pass gives it the plaintext; a
      failure passes the seat over for this process only and appends no condition row. Test: *A process with no token for an
      eligible seat reads its file first*

- [x] 3.9b *A failing process does not reopen a condition another cleared*: the process keeps in
      memory, for each seat, whether its last lore read failed to decrypt the file. When another
      process's lore read clears the condition, by decrypting the file or by finding it removed, a
      process that could not decrypt the file at its last lore read before then does not reopen the
      condition until a lore read of its own decrypts the file or finds it removed. A failure after
      that opens the condition. Tests: the requirement's three scenarios

- [x] 3.10 No model call Igor makes, under `igor serve` or `igor run`, is given a stored Claude
      login in place of a seat's token (proposal, decision 36; *A spend with no seat behind it is
      not made*).
      Triage, worker runs and probes each carry the chosen seat's token, and where the gate names
      no seat no call is made. Test: with a stored login in the home directory of the user Igor
      runs `claude` as, and no seat serving the role, a cycle makes no model call; with a seat, every call carries
      that seat's token. This test leaves out the startup skills check, which #174 builds later and covers in its own
      task 3.3 (proposal, decision 42). The reset
      that removes a stored login from a worker's home is #174's and #175's. Task 3.12 confirms that
      under `igor serve` no stored login exists. Under `igor run`, #174's task 0.3 found that Claude Code uses
      the token in the environment even beside a stored login (proposal, decision 45)
- [x] 3.11 #143's probe skips a seat whose condition `seat:<id>:decrypt` or `seat:<id>:file` is
      open, `igor run` makes no seat probe, and a probe's environment carries the user info of the
      host's proxy URL (proposal, decisions 41 and 80). Tests: the scenarios of *`igor run` probes
      no seat*, *A seat whose file Igor cannot use is not probed* and *A seat probe carries the
      host proxy's user info*
- [ ] 3.12 Confirm, on a server set up by the operator guide, that the service user's home holds
      no stored Claude login, so that under `igor serve` none exists (proposal, decisions 45 and
      68). Do it before gate two. If one can exist there, that goes back to Adam.
      Open: it needs a server set up by following that guide

## 4. Which seats a role draws on

- [x] 4.1 `src/role.ts` `checkSeat` (`:531`): a role's seats are the seat files listing it;
      `seat:` narrows to one, which must list the role. Refusals, worded so:

      ```
      role "<role>" names seat "<seat>", which has no seat file. Seats: <ids>
      role "<role>" names seat "<seat>", and seats/<seat>.yaml does not list it. The seat's holder lists the roles it serves in that file.
      role "<role>" is served by no seat. A seat serves a role when its file under seats/ lists the role in `roles`. With no lender, declare one from your own token: docs/deployment.md, "Declaring a seat by hand".
      role "<role>" is served by no seat this igor serve can use: its seats are lent, and this version of igor serve has no worker users, so it decrypts no lent seat. Until you install a version that has them, declare a seat by token_env: docs/deployment.md, "Declaring a seat by hand".
      ```

- [x] 4.2 `poolFor` is replaced by a function returning the seats serving a role, and `budgetGate`
      (`src/budget.ts:1024`) uses it. The fallback to `org.pools[0]` (`:1042`) goes
- [x] 4.3 `igor role explain` shows the seats a role draws on, each with the file that lists it
- [x] 4.4 Tests: each scenario of *A role's seats are the seats whose files list it* and *A role no
      seat file serves is refused at load*

## 5. Choosing a seat by headroom

- [x] 5.1 `chooseSeat` (`src/budget.ts:732`): compute eligibility with the existing rules, then
      rank by headroom, the soonest week reset, then id, as *A role draws on the seat with the most
      headroom* states, with headroom as *A seat's headroom covers only the windows it has* defines
      it. Rewrite `chooseSeat`'s doc comment to describe ranking instead of pool order
- [x] 5.2 `poolVerdict` takes the seats serving the role, not a pool. Every
      user-facing "pool" in `src/budget.ts`, `src/handoff.ts` and `src/triage.ts` becomes "the
      seats serving role "<role>"", or "the role's seats" where the role is already named
- [x] 5.3 The chosen-seat reason names the runner-up, so a reader sees why this seat won.
      In the messages below, `<seat>` is the chosen seat and `<n>` is its headroom. Where a message names
      `<seat2>`, that is the runner-up, the seat ranked second, and `<m>` is its headroom. The third message
      is used whenever the chosen seat has a token and the runner-up has none, even if the runner-up also has
      less headroom. Its last clause states the requirement *A seat with no token is chosen only after every
      seat with one*:

      ```
      <seat> has <n> points of headroom, the most of the seats serving <role> (next: <seat2>, <m>)
      <seat> has <n> points of headroom, and is the only seat <role> can draw on now
      <seat> has <n> points of headroom. The next seat, <seat2>, has <m> points and no token, and a seat with no token ranks below every seat with one, whatever its headroom
      <seat> and <seat2> both have <n> points of headroom; <seat>'s week resets sooner
      <seat> and <seat2> both have <n> points of headroom; only <seat>'s week has a known reset
      <seat> and <seat2> both have <n> points of headroom, and neither's week is known to reset sooner; <seat> comes first by id
      ```

- [x] 5.4 Tests: each scenario of task 5.1's two requirements, and of *A role with no eligible seat
      stops only on conditions no read clears* and *A handoff caused by a condition and no reading
      is a condition handoff*. The pool-order tests in `test/budget.test.ts` ('pool order is the
      allocation mechanism' and the tests #143's task 7.8 names) are rewritten against ranking
- [x] 5.5 Where no seat of a role has a return time to give, its handoff says that the return is not
      known, as *A budget handoff with no return to state says so* (#143) requires. Make
      `unspendable` in `src/handoff.ts` say it where the usage of every seat could not be read, and
      where seats were passed over for different reasons. Test the scenario *An unreadable seat due a probe gives a budget handoff
      with no hour*
- [x] 5.6 *A role at its share of a seat is back at the window's reset*: `judge` in `src/budget.ts`
      works out when each window, and then the seat, lets the role work again, as *A seat shut in
      both windows is not back before its week is* says, and the gate takes the earliest over the
      role's seats. Test each scenario of both
- [x] 5.7 Tests: each scenario of *A seat with no token is chosen only after every seat with one* and of
      *A seat whose token is missing is reported unreadable*, and that three runs in a row that fail for
      want of a token keep the seat out until a probe is due

## 6. Moving `adamstallard/igor-lore`'s seat

- [ ] 6.1 In `adamstallard/igor-lore`, on a branch and pull request: add `seats/adam.yaml` with
      `owner: adamstallard`, `reserve: 0.5`, `roles: [generalist]` and
      `token_env: IGOR_SEAT_ADAM`; delete `budget` from `igor.config.yaml`; delete `seat: adam` and
      its comment from `roles/org.yaml`. The token stays in the server's env file as
      `IGOR_SEAT_ADAM`, put there by hand from the keychain entry `claude-adam-personal`. Open: it is
      a pull request in Adam's lore repository, left to him

## 7. `igor seat add`

- [x] 7.1 `src/cli.ts`: `igor seat add <id> [--lore <owner/repo>] [--reserve <r>] [--roles <a,b>]`.
      `--lore` names the lore repository. In a clone of the lore repository, or of a fork of it,
      `--lore` may be left out, and the lore repository comes from the clone's `upstream` remote
      where there is one, and otherwise `origin`. Outside a clone, a missing `--lore` is refused
      before the token is read. Before reading the token, print the lore repository, and the
      remote it came from where it was inferred, worded so:

      ```
      Lending to <owner/repo> (from the clone's <remote> remote).
      ```

      The holder's login comes from `gh api user`
- [x] 7.1b For a new seat, prompt for whichever of `--reserve` and `--roles` is left out, before
      the token is read (proposal, decision 69). A rotation prompts for neither. The reserve is
      asked again until it is a number from 0 to 1; the roles are asked again while a name has no
      role file on the default branch or is the org base, and an empty answer writes `roles: []`. Worded so; Adam
      may reword it:

      ```
      Reserve: how much of each usage window, five-hour or weekly, Igors try to leave for you, from 0 to 1. It shrinks steadily as the window's time runs out: 0.5 keeps half the window for you at its start, a quarter of the window halfway through, and nothing by its end. 0 keeps nothing. Runs already under way can go past the reserve. https://github.com/adamstallard/igor/blob/main/docs/seats.md has the details.
      Reserve:
      ```

      ```
      Roles: the kinds of Igor work your seat pays for. Your seat serves only the roles you name here. Roles defined in <owner/repo>: <names>
      Roles (comma-separated, or empty to serve none yet):
      ```

      Test: *A left-out reserve and roles are asked for*
- [x] 7.1a Check `owner` with `gh api users/<owner>` before writing the seat file (proposal,
      decision 12). With the owner taken from `gh api user` the check passes in every ordinary
      case; it is kept so that `owner` is checked the same way wherever it is written. A login it
      does not find is refused, worded so:

      ```
      <owner> is not a GitHub login, so no change to seats/<id>.yaml could mention you.
      ```
- [x] 7.2 Read `seats/recipient.txt` from the lore repository's default branch with `gh api`. Then
      print this text, for a new seat and for a rotation. The first paragraph may be reworded only if
      it still says all that *A lender is told that Anthropic has not confirmed lending* requires:

      ```
      Anthropic's Consumer Terms (effective October 8, 2025), which cover Free, Pro, Max and Ultra plans, say: "You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else." Igor is built on its own reading that lending a seat to your team's Igor server is still your own use of that seat. Anthropic has not confirmed that reading, and any enforcement would fall on your Claude account. The terms:
        https://www.anthropic.com/legal/consumer-terms
        https://code.claude.com/docs/en/legal-and-compliance

      To lend your seat, create a token for it:
        1. In another terminal, run: claude setup-token
        2. Sign in with the Claude account whose subscription you are lending.
        3. Copy the token it prints. It is shown once.
      Paste it here. It will not be shown, and it is encrypted before it leaves this command.
      ```

      Read the token with echo off. Encrypt `<id>:<token>` with `age-encryption`, base64 on one
      line (proposal, decision 40). Tests: the ciphertext decrypts to the seat id, a colon and the
      token; and the scenario of *A lender is told that Anthropic has not confirmed lending*
- [x] 7.3 A new seat: write `seats/<id>.yaml`. The file it writes:

      ```yaml
      # <id>'s seat: a Claude subscription lent to this team's Igors, on the terms below.
      # To withdraw, or if you object to how it is used, revoke the token at Anthropic.
      # Once Anthropic refuses it, Igor can run nothing new on the seat. The guide for lenders:
      # https://github.com/adamstallard/igor/blob/main/docs/seats.md
      owner: <login>
      # How much of each usage window Igors try to leave for you, from 0 to 1. It shrinks steadily
      # as the window's time runs out, and runs already under way can go past it.
      reserve: <r>
      # The roles that may draw on this seat.
      roles: [<roles>]
      # Your token, encrypted to the Igor server's key in seats/recipient.txt. Only the server can
      # decrypt it. Rotate it with `igor seat add <id>`.
      encrypted_token: <ciphertext>
      ```

- [x] 7.4 An existing seat naming `encrypted_token`: replace that key's value and change nothing
      else in the file. If the holder gives `--reserve` or `--roles` for such a seat, refuse before the token is read, with this message,
      not to be reworded:

      ```
      Rotating seat "<id>" changes only its token, so igor seat add does not take --reserve or --roles for it. To change its reserve, its roles or anything else, open a pull request that edits seats/<id>.yaml. To rotate the token, run igor seat add <id> without them.
      ```

      An existing seat naming
      `token_env` is refused before the token is read, worded so:

      ```
      seats/<id>.yaml names token_env: its token is set on the Igor server by the operator, so `igor seat add` does not rotate it.
      ```

      An existing seat file that is not valid YAML, or names neither `encrypted_token` nor
      `token_env`, is refused before the token is read, with
      the first or the second of these lines, which may be reworded:

      ```
      seats/<id>.yaml is not valid YAML, so igor seat add cannot tell what it holds. Fix or delete the file in a pull request, then run igor seat add <id> again.
      seats/<id>.yaml names neither encrypted_token nor token_env, so igor seat add has no token to replace. Fix or delete the file in a pull request, then run igor seat add <id> again.
      ```
- [x] 7.5 Commit on branch `seat/<id>`. If the repository committed to has that branch already, use `seat/<id>-2`, or the next
      free number. Commit in the lore repository if `gh api` says the holder may push there.
      Otherwise commit in their fork, which 7.5a readies before the token is read. Create the
      branch and commit the file through the GitHub API with `gh api`, inside a clone as outside one,
      and run no `git` command that writes to a clone or pushes. Start the branch at the tip of the
      lore repository's default branch. Open the pull request through `gh`. Its body:

      ```
      Lends seat <id> to this team's Igors: <reserve> reserve, serving <roles>. The token is encrypted to seats/recipient.txt, so only the Igor server can read it. To withdraw the seat, its lender revokes the token at Anthropic: once Anthropic refuses it, Igor can run nothing new on the seat. The seat takes effect once this is merged and the operator updates the server's lore checkout and restarts Igor.
      ```

      and, for a rotation:

      ```
      Rotates seat <id>'s token. Nothing else about the seat changes. The new token takes effect once this is merged and the operator updates the server's lore checkout and restarts Igor.
      ```

- [ ] 7.5a Ready the fork before the token is read (*`igor seat add` readies a fork before it asks for
      the token*), once every check of 7.6 that comes before the token has
      passed and the reserve and roles are known. Create a missing one with `gh repo fork --clone=false`. GitHub creates a fork in the
      background, so ask for the fork's own default branch every 5 seconds, for at most 60
      seconds, until GitHub serves it. Update the fork's default branch through GitHub's
      `merge-upstream` call wherever the fork lacks the lore repository's newest commit. Where the fork's default branch has
      commits of its own, the call would add a merge commit to a branch the holder uses for other work:
      do not make it, and end with the third message below, whose <reason> is then `it has commits that
      <owner/repo> does not have`. Where the call succeeds and the fork still lacks the commit, <reason> is `it still lacks the newest
      commit of <branch>`, naming the lore repository's default branch. The messages, worded so, where <reason> is otherwise what GitHub answered:

      ```
      igor seat add could not create your fork of <owner/repo>: <reason>. Ask the operator to allow forks or to give you write access, then run igor seat add <id> again. You have not given a token.
      GitHub is still creating your fork <login/repo>. Run igor seat add <id> again in a few minutes. You have not given a token.
      igor seat add could not update your fork <login/repo> to match <owner/repo>: <reason>. Update the fork on GitHub, then run igor seat add <id> again. You have not given a token.
      ```

      All of this is built. Open: measure, in a real fork, whether the API lets a fork's branch start at a
      commit that only the lore repository has, and record the answer in `design.md`. If it does, the update is
      unneeded: remove it, the third message, the requirement's clause on updating the fork and the
      scenario *The fork cannot be updated*.

- [x] 7.6 Refusals before the token is read: `gh` not installed or not signed in; no
      `seats/recipient.txt` on the default branch; an invalid id; a seat naming `token_env` (7.4);
      a seat file that is not valid YAML or names neither token key (7.4);
      a rotation given `--reserve` or `--roles` (7.4).
      Outside a clone, a missing `--lore`. For a new seat, a bad `--reserve` or `--roles`, by the
      checks 7.1b makes of the prompts' answers. An empty token is refused too, once it
      is read. The fork is readied (7.5a) after all of these but the empty token. The refusals of a bad flag, worded so, with <names> the roles a seat can serve:

      ```
      --reserve is <given>. It must be a number from 0 to 1: how much of each usage window Igors try to leave for you.
      --roles names "<role>", which is not a role a seat can serve in <owner/repo>. Roles: <names>
      ```

      The `--lore` refusal, worded so:

      ```
      igor seat add is not running in a clone of the lore repository, so it needs --lore <owner/repo> to know where to open the pull request.
      ```

      The `gh` refusal, worded so:

      ```
      igor seat add opens your pull request through gh, so it needs gh installed and signed in: https://cli.github.com, then `gh auth login`.
      ```
- [x] 7.7 Tests, with a fake `gh` that works, a fake `gh` that is signed out, and no `gh` at all. They cover the scenarios of every requirement
      from *`igor seat add` lends a seat in one step* to *Rotating a seat changes only its token*, as
      they stand in the `seat-budget` delta, and that no argument list, written file or child environment contains the
      unencrypted token

## 8. `igor doctor`

Adds to the `igor doctor` command that `check-a-lore-repository` (#113) builds. Every task here but
8.4 and 8.4a waits for that command's code; those two wait for #175's.

- [ ] 8.1 The key match, per *The check says whether the server's key matches the committed one*,
      with a test for each of its scenarios. A key file the person running the check cannot read
      is reported unchecked with the reason, the way `check-a-lore-repository` reports a check it
      cannot make
- [ ] 8.1a The wrong extension, per *A seat file with the wrong extension is a finding*, with a test
      for its scenario
- [ ] 8.2 The notice workflow, per *The check says whether seat owners are told of changes to
      their seat files* and *A failed seat-notice run is reported while it can be re-run*,
      with a test for each scenario of both. Read the workflow file from the default branch,
      the way #113's reconciliation-workflow check reads its file. The finding, worded so:

      ```
      .github/workflows/seat-notice.yml is missing from <branch>, so no lender is told when a pull request changes their seat file, and revoking their token is their only veto. Run `igor init` to write it.
      ```

      Where the file is present, read the workflow's state and whether Actions are enabled for
      the repository; a disabled workflow, or Actions off, is a finding, and an unreadable state
      is unchecked. Read the workflow's runs created in the last 30 days, since GitHub
      allows no re-run after that. Each whose latest attempt has completed with a conclusion other than `success` is a finding, worded so (may be reworded):

      ```
      The seat notice failed: <run URL>. A lender may not have been told that a pull request changes their seat file. The run's log names each seat file it could not read. Fix on <branch> any it says is not valid YAML, then choose "Re-run jobs" on that run, which mentions each owner it missed whom <branch> still names. If the pull request has merged and removed a seat file or changed its owner, tell the earlier owner yourself: the re-run reads <branch> as it is now, which no longer names them.

      ```

      These scenarios need the workflow's state or runs faked: *A disabled notice workflow*, *A failing notice workflow is reported*, *A later run that
      passes does not hide a failed one*, *A failed run that passes when run again is no longer
      reported* and *The workflow's state cannot be read*
- [ ] 8.2a The notice workflow's content, per *The check says whether the notice workflow is the
      one `igor init` writes*: compare the default branch's `seat-notice.yml` with the file this
      version's `igor init` writes, byte for byte. The finding, which may be reworded:

      ```
      .github/workflows/seat-notice.yml on <branch> differs from the one `igor init` writes, so it may not tell lenders when a pull request changes their seat file. Run `igor init --force seat-notice` to restore it.
      ```

      Tests: *An edited notice workflow is reported* and *The workflow `igor init` writes passes*
- [ ] 8.3 The configuration's validation, which reads no secret, reports a seat file carrying
      `encrypted_token` while `igor.config.yaml` declares no `seatKey` (proposal, decision 43).
      `configFindings` in `src/config.ts` already reports it, in words that name no remedy. Left to
      do: give the finding these words:

      ```
      seats/<id>.yaml carries an encrypted token, and igor.config.yaml names no seatKey, so Igor cannot decrypt the token and does not use that seat. The operator sets seatKey, in a pull request, to the path of the private key whose public half is seats/recipient.txt.
      ```
- [ ] 8.3a `igor doctor` as #113 builds it reports the one failure at which the configuration's
      validation stops, and nothing where the validation passes. Have it also print, where the
      configuration loads, every fault the validation found in a file under `seats/`: 8.3's finding, the
      refusal of each malformed seat file (2.2a), and 2.2's line for each listed name with no role file.
      `configFindings` already returns them all. Print 8.3's finding in its own words. Print the
      first line below for a malformed file. Print that line for a listed name with no role file too, with
      2.2's line in the place of `<the refusal's text>`. Print only the second line for a file whose name is not a seat id. Both may be reworded, but must name the
      file, the fault, the remedy and who makes it:

      ```
      <the refusal's text>. The seat's holder, or the operator, corrects the file in a pull request.
      seats/<file> declares no seat: a seat's id is lowercase letters, digits and hyphens, starting with a letter or digit. The seat's holder, or the operator, renames the file in a pull request.
      ```

      Tests: the scenarios of *The check
      shows each seat-file fault that lets the configuration load*
- [ ] 8.4 Test that worker-user's (#175) start check covers `seatKey`: the worker user cannot
      read the file `seatKey` names, and a start where it can is refused, naming the path. #175
      already lists that path (its task 0.1), so this task is the test alone, with the start
      check's other paths. Built by whoever builds #175, and ticked then
- [ ] 8.4a Once #175 is built, remove task 3.8b's guard, so `igor serve` decrypts lent seats on
      a lore read: its workers now run as worker users of their own. Built by whoever builds
      #175, and ticked then, like task 8.4. Test: a lent seat is decrypted and drawn on
      under `igor serve` with #175's worker users. In the same commit, remove every passage that says
      `igor serve` uses no lent seat. Where Igor prints the passage, remove the test of it too:
  - `docs/deployment.md`: in *Taking in a seat*, the paragraph that starts "This release's `igor serve`
    then leaves a lent seat unused"; in *The first seat, for an organization with no lenders*, the last
    sentence, which says that `igor seat add` can lend that subscription too, loses its second half,
    "but [this release's `igor serve` uses no lent seat](#taking-in-a-seat)"; and the row of the symptom table for
    `role "x" is served by no seat this igor serve can use …`
  - `docs/seats.md`: the paragraph that starts "This release's `igor serve` leaves your token encrypted"
  - `README.md`: the sentence that starts "This release's `igor serve` leaves such a seat unused"
  - `src/role.ts`: the refusal in task 4.1 that says "is served by no seat this igor serve can use", and the
    line "not used: it is lent" in what a role draws on
  - `src/budget.ts`: the "not used: its token is lent" line of `igor budget`, and "this version of igor
    serve uses no lent seat" in its list of tokens
- [ ] 8.5 The owner check, per *The check says whether each seat's owner is a GitHub login*, with a
      test for each of its scenarios. The finding, worded so:

      ```
      seats/<id>.yaml names owner <owner>, which is not a GitHub user's login, so the notice workflow cannot reach the seat's holder about a change to that file. The seat's holder, or the operator for a holder with no GitHub account, sets owner to a GitHub login in a pull request.
      ```

      An `owner` not in a login's form is reported without calling `gh api`, and without showing it,
      since a report shows only inert text from a seat file (proposal, decision 48), worded so:

      ```
      seats/<id>.yaml names an owner that is not in a GitHub login's form, so the notice workflow cannot reach the seat's holder about a change to that file. The seat's holder, or the operator for a holder with no GitHub account, sets owner to a GitHub login in a pull request.
      ```

      An `owner` that `gh api users/<owner>` reports as an organization gets the first finding above
- [ ] 8.6 When #113's code is merged into this branch, the comment at the top of
      `templates/reconcile-on-merge.yml` conflicts. Take #113's paragraph on the deploy key, and
      delete this branch's, which says to add the GitHub Actions actor to the ruleset's bypass list:
      GitHub refuses that. `README.md` and `src/init.ts` merge without a conflict, and hold
      #113's deploy-key step after the merge.
      Open: it waits for #113's code

## 9. Docs and templates

Done means a newcomer follows the operator guide on a fresh server and a fresh lore repository,
then the lender guide, and ends with a working seat. Every key and token the flow uses is covered:
where it is created, where it lives, who can read it, how it is rotated, and what to do if it
leaks.

- [x] 9.1 `deploy/igor.service`: the `LoadCredential=` example and its comment go
- [x] 9.2 `deploy/env.example`: the `LoadCredential=` and `token_file` paragraph goes. The seat
      variable paragraph says the name is fixed and when to use one:

      ```
      # A seat whose token you hold yourself, named IGOR_SEAT_ plus the seat's id, uppercased,
      # with anything but a letter or digit becoming an underscore: seat `fleet-1` reads
      # IGOR_SEAT_FLEET_1. Its seat file under seats/ in the lore repository names the same
      # variable with token_env, and Igor refuses any other.
      #
      # A seat lent through `igor seat add` is not set here: its token is encrypted in its seat
      # file, and Igor decrypts it with the key igor.config.yaml names as seatKey.
      ```

- [x] 9.3 `docs/deployment.md`, the operator guide. The seat step of *Before it can run* says that a seat is
      a file under `seats/`, and points at the new sections for adding one. *When a seat token
      expires* says that the holder of a lent seat rotates it with `igor seat add <id>`, which takes
      effect once the pull request it opens is merged and the operator updates the server's lore checkout and restarts Igor, and that the operator rotates a
      `token_env` seat by putting the new token in `/etc/igor/env` and restarting Igor. New sections replace *Adding a seat
      somebody has given you* and *Keeping the token out of your shells*, covering:
  - **The server keypair, first and prominently, since it is the whole protection:**
    `age-keygen -o /etc/igor/seat-key.txt` as the service user, `0600`, owned by the service
    user; commit `age-keygen -y` of it as `seats/recipient.txt`; name its path as `seatKey`; back
    it up off the server where only the operator can read it, and what losing it costs (every
    holder re-encrypts); rotating it (a new keypair, the new public key committed, every holder
    runs `igor seat add`); a leaked key (rotate, and every holder revokes at Anthropic and
    re-issues, because old ciphertext in history decrypts with the old key)
  - **Taking in a seat:** what to check in the pull request (the file's `roles` and `reserve`, and
    that `recipient.txt` is untouched), that lenders need no access beyond what opening a pull request takes, from a
    fork if need be, that the operator of a private lore repository, whose forks GitHub lets an owner
    forbid, has to allow forks or give each lender write access, and that the seat takes effect once the operator updates the server's lore checkout and restarts Igor
  - **Declaring a seat by hand:** a seat file naming `token_env: IGOR_SEAT_<ID>`, and the token in
    `/etc/igor/env`; a secret store's output goes there too. Give the steps for creating the
    token, as 9.5 gives them: `claude setup-token`, signed in with the Claude account whose
    subscription the seat is
  - **A token on your own machine:** the shell wrapper that reads a token from a keychain into the
    environment of one `igor` process, moved here from *Keeping the token out of your shells*
  - **The first seat, for an organization with no lenders:** Igor never uses a stored Claude
    login, so nothing runs until a seat file lists each role. The operator creates a token from
    the organization's own subscription and declares it by hand, as above, or lends it with
    `igor seat add` like any lender. No lent seat can be used until `igor serve` runs each worker as
    an operating-system user of its own (#175), because Igor decrypts no seat before that. With no seat file at all, `igor serve` refuses to
    start, naming each role that no seat serves
  - **What to show a lender first:** before taking a token from a person who does not run
    `igor seat add`, the operator shows that person the lender guide's paragraph on Anthropic's
    terms (9.4)
  - **What the lender keeps:** they can revoke their token at any time, which stops the seat, and
    that is how they answer an edit to their seat file they did not agree to. The
    `seat-notice.yml` workflow mentions them on any pull request changing their file; keep it
    installed (`igor init` puts it there), and tell a lender whose `owner` is not a GitHub login
    about a change some other way. Before merging a pull request that changes a seat
    file and that another workflow opened or pushed to with its `GITHUB_TOKEN`, tell that seat's lender
    yourself, since GitHub does not run `seat-notice.yml` for that workflow's events. Require a pull request before merging to the default branch,
    since only a pull request's notice comes before the change lands; `igor doctor` reports a branch that
    does not
  - **Checking it:** `igor doctor`, and `igor budget` showing the new seat as readable
  - **When things go wrong:** removing a seat (delete its file by a pull request, then update the server's lore checkout and restart Igor, and for a `token_env` seat also
    remove its `IGOR_SEAT_<ID>` variable from the server's env file, since a later pull request
    adding a file of that id would spend whatever token the variable still holds); a lender withdrawing (they revoke
    the token; delete the file); a leaked server key (above); a leaked seat token (its holder
    revokes it at Anthropic and runs `igor seat add` with a new one)
  - The *When something is wrong* table gains the refusals of tasks 2.2, 3.2, 3.4 and 4.1, and
    loses its `pool:` rows
  - Every passage saying that a seat may name no token, or that a login on the server can answer
    for a seat, goes, such as step 4's sentence that "an ambient login or a keychain can answer
    for a seat that names no token source"
- [x] 9.4 `docs/seats.md`, the lender guide, rewritten around the seat file. The guide opens with this
      paragraph, which may be reworded only if it keeps all it says:

      ```markdown
      Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms) (effective October 8, 2025), which cover Free, Pro, Max and Ultra plans, say: "You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else." Igor is built on its own reading that lending a seat to your team's Igor server is still your own use of that seat. Anthropic has not confirmed that reading, and any enforcement would fall on your Claude account. Read those terms and Claude Code's [legal and compliance page](https://code.claude.com/docs/en/legal-and-compliance) before you lend.
      ```

      The rest of this task lists what the guide covers, not its wording.

      **Before lending:** you choose the roles your seat serves and the reserve it keeps,
      in your own pull request; you trust the server's operator, who can use your token within your
      subscription and can edit your seat file after it merges; what the operator does to protect the token (the token travels encrypted in a file anyone may be able to read, and only the server's
      private key opens it); what bounds that trust, namely how little a `setup-token` can reach (the paragraph quoted at the end of this task), the reserve that limits Igor's share, and the usage you can watch at claude.ai; the fact that, as long as `owner` is your GitHub
      login, you are mentioned on a pull request that changes your seat file when it is opened and
      at each push that changes the file, except for what you do yourself on a pull request you
      opened, and for what a workflow does with its `GITHUB_TOKEN`;
      and **revoking the token at Anthropic, through the claude.ai web interface, is how you
      withdraw, and the only objection that needs nobody else to act: once Anthropic refuses the token, Igor can run nothing new on the seat, whatever
      any file says**. The guide says that nobody has tested a run already under way when its token is revoked. The guide
      may say that a revoked token was refused on the next call the one time this was tried (task 1.3). It
      promises no speed for it, and names no page more exact than claude.ai, since Adam gave none
      (task 1.2).
      On what the token can reach, the guide says this, which may be reworded so long as it claims no more
      than was measured (task 9.4a):

      ```markdown
      Your token lets Igor make model requests on your plan. When we tried such a token, it could also read the list of models and the account's Claude Code policy limits. It was refused the account's details, files, connectors and cloud sessions. If your account belongs to an organization that manages its Claude Code settings, the token may be able to read those settings, which we have not tested. We only tried reading: we did not test whether a token can create or change anything.
      ```
- [x] 9.4a Measure what a `setup-token` can read besides making model requests: try it against the
      account and organization endpoints a person's login reaches, and record in `design.md` what
      each returned. Measured 2026-12-31; creating or changing something was not
      tried: `design.md`, *What a lender's control rests on*
- [x] 9.5 `docs/seats.md`, **getting the token:** the steps, numbered: run `claude setup-token`
      once, in your own terminal; sign in with the Claude account whose subscription you lend;
      copy the token it prints, which is shown once; and paste it when `igor seat add` asks,
      which prints the same steps (7.2). Why it never goes into chat, email, or a file
      unencrypted. A plain token
      pasted into a pull request is public as soon as it is pushed, before Igor can refuse it, and
      is to be revoked at once
- [x] 9.6 `docs/seats.md`, **lending it:** one path, `npx igor-agent@<version> seat add <id> --lore <owner/repo>`, naming the exact version of the release the guide ships with (task 12.3b), with Node and
      `gh`, installed and signed in, as the prerequisites: what it asks for, and that it opens the
      pull request through `gh`. A person with no GitHub account lends through the operator, whose
      login is then the seat file's `owner`. No manual `age` steps and no route through a clone
- [x] 9.7 `docs/seats.md`, **afterwards:** watching your usage at claude.ai, and what to do when
      you are mentioned on a pull request changing your seat file (say so there if you object; revoke
      the token if it merges anyway); **changing your mind:** rotating (`npx igor-agent@<version> seat add`
      again, changing only `encrypted_token`), changing roles or reserve (a pull request to your
      file), withdrawing or objecting (revoke the token at Anthropic, through claude.ai), and the one-year expiry (#145).
      **Removing your seat file** gets this text, which Adam may reword:

      ```text
      Revoking your token at Anthropic is the only real withdrawal. Removing your seat file only stops Igor's own use of your token.
      ```
- [x] 9.8 `docs/seats.md` *What the floor rests on* and *Several people, one fleet* describe the
      line (#143) and choice by headroom, with no pool and no listed order
- [x] 9.8a `docs/seats.md` gives the details of the reserve that `igor seat add`'s prompt points to
      (7.1b). Keep what #143's version of the page says of them:
      - how much of a window Igors leave at each moment, with its table;
      - that the same holds for the five-hour window and the week, or for the week alone where the
        account has no five-hour limit;
      - that a run already under way finishes even when the seat reaches its *line*, the point at
        which Igors start no new work on it, so each worker using the seat can go past the line by about one run.

      Leave out the model calls #150 lets an item's run make past the reserve once its worker has
      finished, such as a fix round. #150 is built later, and #150's own task 12.4 adds them to
      the page
- [x] 9.9 `README.md`: the quick start declares a seat file and puts the token in the
      environment, with the shell wrapper `docs/deployment.md` keeps (9.3); `token_command` and
      `token_file` go. *Budgets* loses `pools:` and `pool:engineering`, and its sample `igor budget`
      output loses the `pool engineering:` line, and its `dedicated: true` seat goes. The note
      "(#148 replaces `pools:` …)" goes, since it describes this change as future. The install
      section says Igor installs from npm as `igor-agent`, in place of "Igor is not on npm yet".
      "Declare no seats at all and budget is not enforced, and roles need not name one." goes:
      every role needs a seat, and the quick start's seat file is how an organization with no
      lenders gets one. The README's `npm unlink -g igor-lore` becomes `npm unlink -g igor-agent`.
      In the quick start's step on `igor init`, "It writes four files" becomes five, with
      `.github/workflows/seat-notice.yml` added to the list. The values that this step tells the reader to fill in become `reviewers` and
      `experts` in `igor.config.yaml`, a seat file under `seats/`, and `sources` in
      `roles/maintenance.yaml`. Reword its sentence "Nothing in the file is secret: `token_env` names a variable rather than
      holding a token" to cover every file the step names, and to say that `token_env` is in the seat file. The example `roles/frontend.yaml` loses its `seat:
      pool:engineering` line. "Then `seat: me` on the role" and the sentence after it, that every role
      must name a seat, go: the seat file lists the role. Before the commit, search `README.md` and
      `docs/` for `must name one`, `pool:`, `pools:`, `token_file`, `token_command` and links to the two
      `docs/deployment.md` sections that 9.3 replaces, and correct each passage this change makes false.
      Where the README runs `igor run`, it first sets `IGOR_RUN_TOKEN` to a token from `claude
      setup-token`, and says `igor run` spends that token and no seat under `seats/` (proposal,
      decision 39)
- [x] 9.10 `docs/architecture.md` §6.5.1: a seat file lists the roles it serves, and the seat is
      chosen by headroom; "Order is the whole allocation mechanism today" and the `pools:`
      example go, and the heading loses its "being replaced (#148)" marker. §6.3.2's list of
      token mechanisms becomes `encrypted_token` and `token_env`. §6.7.1's "One secret store for
      seat tokens, on the server" describes a lent token as ciphertext in its seat file. §6.6,
      "Distribution: public repository now, npm later", loses its **planned** marker and its
      "when a second adopter appears" rule, and says Igor is published to npm as `igor-agent`; §8's list of deferred work loses publishing to npm
      (proposal, decision 19)
- [x] 9.10a `docs/architecture.md` §6.8, *Igor is necessarily self-hosted*: replace its first
      paragraph and the second paragraph's first sentence, "This is a consequence of the auth model
      rather than a preference, and it has two effects.", with this text, which may be reworded:

      ```markdown
      An Igor runs on Claude subscription seats, and Anthropic does not let an outside vendor run
      Igors for other people on their seats. Claude Code's
      [legal and compliance page](https://code.claude.com/docs/en/legal-and-compliance)
      does not permit third-party developers "to route requests through Free, Pro, Max, or Ultra
      plan credentials on behalf of their users", and says that developers "may not collect, store,
      or intermediate Claude.ai credentials or session tokens". The page does
      let a platform host Claude Code where each user signs in with their own subscription, but an Igor runs unattended, on a token the subscription's owner handed over. So there is no managed-service version
      of Igor, and every team runs its own.

      Whether a team may run Igors on its own server, on seats its members lend, is not settled.
      Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms) say: "You may
      not share your Account login information, Anthropic API key, or Account credentials with
      anyone else. You also may not make your Account available to anyone else." Neither those terms nor
      the legal and compliance page speaks of a team's own server. Igor is built on its own reading that a lent seat is still
      its owner's own use. Anthropic has not confirmed that reading, and if it is wrong,
      enforcement would fall on the lender's account, and could reach whoever runs the
      server.

      That no vendor runs Igors for others follows from the legal and compliance page and is not a
      preference. It has two effects.
      ```

      `docs/deployment.md`'s first paragraph also says that no vendor can run Igors for others;
      replace it with this, which may
      be reworded:

      ```markdown
      Igor is self-hosted, and not by preference. An Igor runs on Claude subscription seats, and
      Anthropic does not let an outside vendor run Igors for you on yours. Every team runs its own.
      [§6.8](architecture.md#68-igor-is-necessarily-self-hosted--constraint) quotes the terms, and
      says what they leave open about seats lent to a team's own server.
      ```
- [x] 9.11 `igor.config.example.yaml`: `budget` goes, replaced by a comment pointing at `seats/`
      and `seatKey`:

      ```yaml
      # Seats are files under seats/, one per Claude subscription, each stating the roles it
      # serves and the reserve it keeps. For lending one, see
      # https://github.com/adamstallard/igor/blob/main/docs/seats.md
      # and for running the server, docs/deployment.md beside that page.
      #
      # Where the server keeps its private key, made with the tool `age`. The key decrypts the
      # encrypted_token of each seat file that has one. Seat files that name token_env need no key.
      # seatKey: /etc/igor/seat-key.txt
      ```

- [x] 9.12 `test/documented-config.test.ts`: the `budget` and `seats` levels become one `seat`
      level, read by the seat-file reader, and every `igor:budget` and `igor:seats` fence in the
      docs is retagged `igor:seat`
- [x] 9.13 `igor budget` names, for each seat, the roles its file lists

## 10. Telling a lender about a change to their seat file

- [x] 10.1 `templates/seat-notice.yml`, worded so. The wording of the comment it posts is part of the deliverable:

      ```yaml
      # Tells a seat's owner about a pull request that changes their seat file, by mentioning them
      # on it when it is opened, reopened, marked ready or given another base branch, and on every
      # push to it that changes that file. It doesn't mention an owner for what they do to their own
      # pull request. The owner is the seat's lender. Revoking the token is their veto over how the
      # seat is used, and this workflow is how they hear about a change before it lands. It posts
      # nothing after a change lands.
      # GitHub does not run this workflow for anything that another workflow does with that other
      # workflow's GITHUB_TOKEN. Before merging a seat-file change made that way, tell the seat's
      # owner yourself.
      #
      # It runs on pull_request_target, so it also runs for pull requests from forks, with a token
      # that can comment. That trigger runs with this repository's permissions, so this job takes
      # nothing from the pull request's head but the names of the paths it changes. To find those
      # names it fetches the head's commits and trees as git data, with no checkout and no file
      # contents, and runs nothing from them. Each name is matched against the seat-file pattern
      # before use. The owner comes from the default branch's copy of the file. Keep it that way:
      # don't read or run the head's files here. Code from a fork that runs here holds a token that
      # can write to this repository, and a file that is read can end up being run.
      #
      # The trigger has no paths filter, and must not get one: GitHub's filter misses a seat file
      # that sorts after a pull request's first 3,000 files, so a padded pull request could hide a
      # change from its lender. The cost is a runner job for every push to a pull request and every
      # edit of one, as well as for the other events above. The job makes two git fetches, three for a
      # push, and none for an edit such as a new title. Where the pull request changes no seat file, the
      # job then ends and posts nothing.
      #
      # It reads no earlier comment, not even to avoid mentioning an owner twice. Every workflow in
      # this repository posts as github-actions[bot], and a pull request from a branch here can
      # bring its own workflow, so no comment, whoever it seems to come from, proves an owner was
      # told.
      name: Notify seat owners

      on:
        pull_request_target:
          types: [opened, reopened, synchronize, ready_for_review, edited]

      permissions:
        contents: read
        pull-requests: write

      jobs:
        notify:
          runs-on: ubuntu-latest
          steps:
            - name: Mention the owner of each seat file this event changes
              env:
                GH_TOKEN: ${{ github.token }}
                REPO: ${{ github.repository }}
                PR: ${{ github.event.pull_request.number }}
                BASE: ${{ github.event.pull_request.base.sha }}
                BASE_REF: ${{ github.event.pull_request.base.ref }}
                DEFAULT: ${{ github.event.repository.default_branch }}
                AUTHOR: ${{ github.event.pull_request.user.login }}
                SENDER: ${{ github.event.sender.login }}
                ACTION: ${{ github.event.action }}
                BEFORE: ${{ github.event.before }}
                BASE_CHANGED: ${{ github.event.changes.base.ref.from != '' }}
              run: |
                set -euo pipefail
                # An edit that leaves the base branch alone, such as a new title, changes no file.
                [[ "$ACTION" == edited && "$BASE_CHANGED" != true ]] && exit 0
                export GIT_DIR="$RUNNER_TEMP/pr.git"
                git init -q --bare "$GIT_DIR"
                gh auth setup-git
                url="https://github.com/$REPO"
                git fetch -q --no-tags --filter=blob:none "$url" \
                  "+$BASE:refs/igor/base" "+refs/heads/$DEFAULT:refs/igor/default" \
                  "+refs/pull/$PR/head:refs/igor/head"
                # The commit GitHub's event gives for the base branch can be an old one, which hides a
                # change that undoes what the branch has gained since. So the pull request is compared
                # with the branch as it stands now too. Keep both: after a merge commit the branch holds
                # the pull request's commits, and only the event's commit still shows what they changed.
                # `+refs/heads/` before BASE_REF and the colon after it make git read BASE_REF as one
                # branch's name or refuse it. This fetch fails where the branch is gone, and the event's
                # commit then has to do.
                bases=(refs/igor/base)
                if git fetch -q --no-tags --filter=blob:none "$url" \
                  "+refs/heads/$BASE_REF:refs/igor/base-now" 2>/dev/null; then
                  bases+=(refs/igor/base-now)
                else
                  echo "::warning::Could not fetch the base branch, so the pull request was compared only with the commit GitHub gave for it."
                fi
                # The seat files that a pull request whose head is $2 changes, compared with the base $1:
                # those that differ between $2 and at least one of the newest commits it shares with $1.
                # Branches that merged each other can share several. git would pick one by date, and if
                # that one held the same old copy that $2 puts back, the change would not show.
                changes() {
                  local shared
                  # git exits with 1 where they share none, and with another status where it failed.
                  shared=$(git merge-base --all "$1" "$2") || {
                    local status=$?
                    [[ "$status" == 1 ]] || exit "$status"
                    shared=$1
                  }
                  for from in $shared; do
                    git diff --name-only --no-renames -z "$from" "$2" -- seats/
                  done | sort -zu
                }
                # Of those, a push counts as changing the ones that differ between the head before it and
                # the head after it, and the ones the pull request did not change before it. Where the
                # head before it cannot be fetched, as after some force-pushes, it counts as changing
                # them all.
                pushed=0
                if [[ "$ACTION" == synchronize ]] &&
                  git fetch -q --no-tags --filter=blob:none "$url" "+$BEFORE:refs/igor/before" 2>/dev/null; then
                  pushed=1
                  git diff --name-only --no-renames -z refs/igor/before refs/igor/head -- seats/ \
                    > "$RUNNER_TEMP/edited"
                fi
                for n in "${!bases[@]}"; do
                  changes "${bases[n]}" refs/igor/head > "$RUNNER_TEMP/changed.$n"
                  [[ "$pushed" == 0 ]] || changes "${bases[n]}" refs/igor/before > "$RUNNER_TEMP/earlier.$n"
                done
                sort -zu "$RUNNER_TEMP"/changed.* > "$RUNNER_TEMP/changed"
                # Whether the event changes the seat file $1, compared with either base. Each base is
                # judged alone. An out-of-date base can show that the pull request already changed the
                # file before the push, where the branch as it stands shows that the push changed it.
                counts() {
                  for n in "${!bases[@]}"; do
                    grep -qxzF -- "$1" "$RUNNER_TEMP/changed.$n" || continue
                    if [[ "$pushed" == 1 ]] && ! grep -qxzF -- "$1" "$RUNNER_TEMP/edited" &&
                      grep -qxzF -- "$1" "$RUNNER_TEMP/earlier.$n"; then continue; fi
                    return 0
                  done
                  return 1
                }
                # The owner comes from the default branch, so only files that branch has are read.
                # Reading every new file as well would let a pull request that adds enough of them
                # use up the token's hourly API calls, leaving none to read and mention the owner of
                # a file it changes.
                git ls-tree -r --name-only -z refs/igor/default -- seats/ > "$RUNNER_TEMP/existing"
                lines=()
                failed=0
                while IFS= read -r -d '' path; do
                  [[ "$path" =~ ^seats/[a-z0-9][a-z0-9-]*\.yaml$ ]] || continue
                  grep -qxzF -- "$path" "$RUNNER_TEMP/existing" || continue
                  counts "$path" || continue
                  # This call names no branch, so GitHub returns the default branch's copy. The `raw` in the
                  # header asks for the file itself: GitHub's usual answer leaves out the contents of a file
                  # over 1 MB.
                  if ! gh api -H 'Accept: application/vnd.github.raw+json' "repos/$REPO/contents/$path" \
                    > "$RUNNER_TEMP/copy" 2> "$RUNNER_TEMP/err"; then
                    # On a 404 the default branch has lost the file since the fetch above, so it
                    # names no owner to tell.
                    grep -qF '(HTTP 404)' "$RUNNER_TEMP/err" && continue
                    echo "::error::Could not read the default branch's $path, so its owner was not mentioned."
                    failed=1
                    continue
                  fi
                  if ! owner=$(yq -r '.owner // ""' < "$RUNNER_TEMP/copy" 2>/dev/null); then
                    echo "::error::The default branch's $path is not a seat file yq can read, so its owner was not mentioned."
                    failed=1
                    continue
                  fi
                  # Skip an owner not in a login's form, which `igor doctor` reports. A letter or digit must
                  # follow each underscore, or Markdown could turn part of the comment's mention into
                  # emphasis, as in `@bob-_x_`.
                  [[ "$owner" =~ ^[A-Za-z0-9](_?[A-Za-z0-9]|-)*$ ]] || continue
                  me=$(tr A-Z a-z <<<"$owner")
                  # An owner needs no notice of anything they do to their own pull request, but does
                  # of what anyone else does to it.
                  [[ "$me" == "$(tr A-Z a-z <<<"$AUTHOR")" && "$me" == "$(tr A-Z a-z <<<"$SENDER")" ]] && continue
                  lines+=("- @$owner: this pull request changes your seat file, \`$path\`.")
                done < "$RUNNER_TEMP/changed"
                [[ ${#lines[@]} -eq 0 ]] && exit "$failed"
                body="$(printf '%s\n' "${lines[@]}")"$'\n\n'
                body+="Your seat serves the roles its file on the default branch states, and Igors try to leave you the reserve stated there, though runs already under way can go past it. "
                body+="If you don't agree to this change, say so here. "
                body+="To withdraw your seat, revoke its token at Anthropic: once Anthropic refuses it, Igor can run nothing new on your seat, whatever this change does."
                gh api "repos/$REPO/issues/$PR/comments" -f body="$body" > /dev/null
                exit "$failed"
      ```

- [x] 10.2 `src/init.ts`: `igor init` installs `seat-notice.yml` beside `reconcile-on-merge.yml`,
      under the same rules for an existing file, and it can be named as a target, `seat-notice`, per the
      `lore-store` delta. The refusal of a bare `--force` says "Overwriting all of them at once" in place of
      "all four", since there are now five files. The comments in `src/init.ts` and `test/init.test.ts` that say
      `igor init` writes four files lose the count too
- [x] 10.2a `src/init.ts`, in the same commit as task 9.11: `budget` leaves `UNCHOSEN`, since `igor init` refuses an
      example config that lacks a block the list names, and the comment above `UNCHOSEN` loses its
      clause "and a declared seat makes every role that names none refuse to load". In the role stub, the comment on `seat` becomes:

      ```yaml
      # The seats whose files under seats/ list this role pay for its reasoning. To draw on
      # one of them alone, name it here.
      # seat: <seat id>
      ```

      In what `igor init` prints (*`init` names what it leaves undone*), the lines from "Four values"
      through the two on `seat` become these, which may be reworded. Each `<…>` in the
      right-hand column stands for that file's or directory's full path, and `<id>` is printed as it is:

      ```
      These values are nobody's to guess but yours, and this is not a runnable Igor until
      reviewers, experts, a seat file and sources are filled in. The last two are for lent seats only:
        reviewers, experts   <igor.config.yaml>
                             who may approve an entry, and whose provenance outweighs a drive-by
        seats/<id>.yaml      <seats/>
                             the seat that pays for the reasoning: the roles it serves, its reserve, and
                             its token, as token_env or encrypted_token
        sources              <roles/maintenance.yaml>
                             the tracker query this Igor looks for work with
        seats/recipient.txt  <seats/>
                             the public key that encrypts a lent seat's token, once somebody
                             lends one
        seatKey              <igor.config.yaml>
                             where the server keeps the private key that decrypts lent seats' tokens
      ```

      Tests in `test/init.test.ts`: the config written from the example has no `budget`; an example
      without `reviewers` is still refused; and the printed text names each value above and no
      `budget.seats`, `token_file`, `token_command` or `pool:`. `loadRole` refuses the role `igor init`
      writes until a seat file lists it (task 4.1), so each test there that loads that role has to write such a
      seat file before loading it. Delete the test *declares no seat, so no role is refused for naming a seat nobody chose*
- [x] 10.3 Tests in `test/template.test.ts`: the template parses; its only trigger is
      `pull_request_target`, with no `paths` or `paths-ignore` filter; its permissions are exactly
      `contents: read` and `pull-requests: write`; it runs on `ubuntu-latest`; it has no
      `uses:` step and no `actions/checkout`; and no expression in it reads
      `github.event.pull_request.head`
- [x] 10.4 Tests of the script, run under bash with `gh` faked and a local repository standing in
      for GitHub's: each scenario of these requirements: *A pull request that
      changes a seat file mentions that seat's owner*; *Seat-file changes are judged from shared
      commits*; *A push changes a seat file only where the pull request does*; *The seat notice compares
      with the base branch twice*; and every one whose title begins *The seat-notice workflow* or *A
      seat-file notice*. Test too a path such as `seats/$(touch x).yaml` or one containing a space,
      a newline or `*`, which is neither run nor expanded; a pull request of 3,101 files whose seat file sorts
      after the first 3,000; a push whose earlier head cannot be fetched, which falls back to the
      base; and an earlier comment shaped like the notice, from any author, which changes nothing
- [ ] 10.5 In `adamstallard/igor-lore`, with task 6.1: add `.github/workflows/seat-notice.yml`
      from the template. Open: it goes in task 6.1's pull request, left to Adam
- [x] 10.7 Measure whether GitHub starts a `pull_request_target` workflow filtered on `seats/**` for
      a pull request that changes more than 300 files, one of them a seat file. Measured 2026-10-19:
      it ran at 351 files, and at 3,101 files missed a seat file sorting after the first 3,000.
      `design.md`, *The lender hears about a change to their seat file*, records it. The workflow
      has no such filter (decision 46)
- [x] 10.9 Install the shipped `seat-notice.yml` in a scratch repository and see what it does for pull
      requests from that repository's own branches. Cover these events: opening a pull request that
      changes a seat file; a push that changes the file again, a push that leaves it alone and a push that
      puts it back; a push by another workflow with its `GITHUB_TOKEN`; an opening and a push whose head
      commit's message holds `[skip ci]`; a push that merges the base branch; and reopening a pull
      request after its base branch moved. Some results come from a copy of the script that writes its
      comment to the log. Measured 2026-12-31: `design.md`, *What the workflow did on GitHub*, has
      the results
- [ ] 10.9a Before the template ships, run `seat-notice.yml` on a pull request from a fork that changes a
      seat file. Push a second commit that changes the file again, and confirm that both the opening and the
      push mention the seat's owner. Push a third that leaves the file alone, and confirm that it mentions
      nobody: if the workflow cannot fetch the earlier head of a fork's pull request, it counts that push as
      changing the file. Record the results in `design.md`, *What the workflow did on GitHub*. Open: it
      needs a fork of a scratch repository
- [ ] 10.9b Before the template ships, confirm that a run starts, with `github.event.changes.base` set,
      when GitHub itself retargets a pull request because its base branch was merged and deleted. Record
      the result in `design.md`, *What the workflow did on GitHub*. Open: deleting the branch with git or
      the REST API closes the pull request instead. What is left to try is the *Delete branch* button on
      the merged pull request's page, or the repository setting that deletes merged branches
- [x] 10.9c `templates/seat-notice.yml` also compares the pull request with its base branch as it stands
      when the workflow runs, per *The seat notice compares with the base branch twice*. What a pull
      request changed before a push is worked out for each of the two comparisons alone. Tests in `test/seat-notice.test.ts`: each scenario of that requirement,
      and base branch names that look like options, refspecs or shell commands. Checked on GitHub
      2026-12-31: `design.md`, *What the workflow did on GitHub*

## 11. Matching condition-backoff (#101)

#101 is in force before this change is built. The `stuck-conditions` delta here modifies three of
its requirements and adds requirements that except four others. Build each against #101's code:

- [x] 11.1 *A seat's refused credential is a condition on that seat*: the hash is of the decrypted
      token of a lent seat, never the ciphertext, and the ambient-credential case goes, since
      every seat file names a token source. Test: the same token encrypted twice leaves an open
      condition open
- [x] 11.2 *Reporting tells a refused credential from an unreadable one, and clears nothing*: the
      report's remedy for an unreadable seat names the seat's `IGOR_SEAT_<ID>` variable or the
      private key file that `seatKey` names, or says to have the lender lend the seat again; *A
      decryption condition's report names the cure, not the lender* says which fault gets which. It
      never names a token file path
- [x] 11.3 *A seat's condition spares a role with another seat*: a seat under an open condition is
      taken out of every role's choice until the condition is due a probe. An unset `token_env`
      variable takes no seat out until three runs in a row have failed for it:
      *A seat whose token is missing is reported unreadable*, as this change modifies it, judges that
      seat on its recorded observations. A role stops where every seat serving it is kept out by an open condition that
      is neither read-cleared nor due a probe; a seat whose file Igor could not decrypt, or whose
      file is malformed, stops no role (3.9, 2.2a). A role with no eligible seat where only some
      seats are kept out by conditions, and the rest are at their lines, makes a budget handoff
      rather than stopping, and names each condition in it. So does a role whose seat is due a probe
      but is blocked by its reading. Test each scenario of *A seat's condition spares a role with
      another seat* and of `seat-budget`'s *A handoff for want of a seat names each open condition*,
      and the scenario *A refused seat whose file no longer decrypts names both* of *A seat refused
      and unreadable at once is reported as both*

- [x] 11.4 *A condition that recurs stops the affected scope from taking new work*, in the
      exception to recurrence it states: a seat file Igor fails to decrypt opens the seat's
      condition on its first occurrence, and a later read
      that decrypts the file clears it, as does its removal under `seat-budget`'s *Removing a broken seat file clears its condition*, with no cooldown and no probe item (proposal, decision
      31; task 3.9). It is a read-cleared condition, built once as *A read-cleared condition opens
      on a failing read and clears on a passing one* states, so the condition #208 opens
      on a refused configuration reuses the same code (proposal, decision 38). The code takes, from the rule using
      it, how many failing reads in a row open it, one by default. Tests: the first failed read
      opens it; with a count of three, the third failed read in a row opens it and the first two
      do not; a good read clears it; no probe item is ever taken for it; it stops no role by itself; and the scenario of *A read-cleared condition's count is fixed by its rule*
- [x] 11.5 *A read-cleared condition opens on a failing read and clears on a passing one*: a read-cleared
      condition takes no probe item and waits for no cooldown; it clears only on a passing
      read, or on the reads the rule using it names instead (*A rule may name the reads that clear its
      read-cleared condition*; proposal, decision 38). Tests: the scenarios *A passing read clears it,
      with no probe* and *A passing read the rule leaves out does not clear the condition*
- [x] 11.6 Work out a condition's next test in one place: `conditionsFrom` in `src/conditions.ts`
      returns each condition with one `next` field, and every report words that field the same way.
      `src/evaluate.ts` judges the seats for the gate, `igor budget` and the handoff of a refused
      run. Test the scenario of *An Igor whose clock is off does not choose a seat due a probe*

## 12. Publishing to npm as `igor-agent`

- [x] 12.1 `main` already builds to `dist/` with `tsc`, `prepack` runs the build, `bin.igor` is
      `./dist/cli.js`, and `files` is declared. Test that a tarball from `npm pack`, installed
      where no TypeScript tooling is, runs `igor --help`, and add to `files` whatever the installed
      package reads that it lacks
- [x] 12.2 `package.json`: `name` becomes `igor-agent`, `bin` stays
      `igor`, and `description` is the README's opening line, verbatim and not reworded:

      ```
      AI teammates that find their own work, claim it in the open, and draw on what the team has already learned.
      ```
- [x] 12.2a A licence check, run by 12.3 before publishing: the package's own `license` field and
      every dependency's licence are each on an allowlist kept in the repository, and any that is
      not fails the release, naming the package and its licence. The
      allowlist holds exactly these SPDX identifiers; any other, copyleft
      included, fails until someone adds it on purpose:

      ```
      MIT
      ISC
      BSD-2-Clause
      BSD-3-Clause
      Apache-2.0
      0BSD
      CC0-1.0
      Unlicense
      BlueOak-1.0.0
      ```
- [ ] 12.3 A release workflow under `.github/workflows/`, triggered by pushing a version tag, on
      GitHub-hosted runners: it builds, runs the licence check, and publishes through npm trusted
      publishing (OIDC), with `id-token: write` in its permissions and no npm token stored
      anywhere. Trusted publishing adds provenance to each version. The workflow is
      `.github/workflows/release.yml`. Still to do: npm lets a package trust a workflow only once
      the package exists, so Adam publishes the first version by hand (proposal, decision 59), then
      configures `igor-agent` on npm to trust this workflow
- [ ] 12.3a A GitHub ruleset on the repository that publishes `igor-agent` restricts creating and
      updating tags matching `v*` to the repository's administrators, so a writer cannot publish a
      release by pushing a tag. The publish workflow runs in a GitHub environment whose
      deployment rule admits only `v*` tags, and `igor-agent`'s trusted-publisher setting on npm
      names that environment, so a run from a branch cannot publish, and with the ruleset, neither can an edited workflow,
      since only an administrator can push the tag it would need.
      Measure that a run from a branch is refused, and record the result in `design.md`. `igor doctor` does not check it: doctor reads the lore
      repository, and this ruleset lives on Igor's source repository. `.github/workflows/release.yml` already runs its
      publish job in the environment `npm`. Open: Adam creates the ruleset, that environment's deployment rule
      and the npm setting, and then the refusal can be measured
- [x] 12.3b A test fails where `docs/seats.md`, the lender guide (task 9.6), tells a lender to run
      `npx igor-agent` with no version, or with one other than `package.json`'s. Whoever raises the
      version in `package.json` for a release therefore changes the guide in the same commit: the
      release workflow runs the tests, and publishes nothing where one fails
- [x] 12.3c The package bundles its dependencies (`"bundleDependencies": true`), so
      `npx igor-agent@<version>` runs the dependency versions the release was tested with, not
      whatever their ranges resolve to. `design.md`, *Publishing to npm*, says why it ships no
      `npm-shrinkwrap.json`
- [ ] 12.4 Test from a clean machine with only Node and a signed-in `gh` installed that
      `npx igor-agent@<version> seat add <id> --lore <owner/repo>` works outside any clone, after the first
      release. Record the result in `design.md`

## 13. Archiving

- [ ] 13.1 Archive this change only after each of these has archived:
      - #143. This change's `MODIFIED` blocks apply to its in-force text, and to that of #101, which has already archived (proposal, decision 32);
      - #113. It creates the `setup-check` spec this change's delta adds to. It also modifies
        *`init` names what it leaves undone*, and this change's `MODIFIED` block is #113's text with
        seat files added to the values `init` names;
      - #228 and #175, which the proposal's `Builds on:` lines also name because this change modifies requirements of theirs;
      - #75 and #217, whose text task 13.2 edits;
      - #120 and #137, which #175 archives after; nothing in this change rests on either (proposal, *Impact*).

      Archive this change in its own commit, not in #143's (proposal, decision 82); in-force text
      that contradicts #143 between the two archives needs no action
- [ ] 13.2 Just before archiving, search for text that this change makes false. Search every `spec.md` and
      `decisions.md` under `openspec/specs/`, and the changes of every other open pull request, for:
      - each title under `REMOVED Requirements` in this change's deltas;
      - `token_command`, `token_file` and "token command", which no seat file can name;
      - "pool", where it means an ordered list of seats, since a role's seats now come from the seat files;
      - "declares seats", "declares no seats" and "no seat", since Igor has no seatless deployment;
      - "names no token", since every seat names one, and "stored login", since no call uses the login
        stored on the machine;
      - `SEAT_`, where it begins a seat's variable, such as `SEAT_A`: each is now `IGOR_SEAT_<ID>`.

      Read each hit, and act only on one that is false under this change:
      - **In a requirement or scenario in force,** add the edit to this change's delta: a `MODIFIED` block
        where only a requirement's text changes, or `REMOVED` and a re-added copy under a new title
        where a scenario has to be taken out, because `openspec archive` refuses a `MODIFIED` block that
        drops a scenario.
      - **In a `decisions.md`, or in a spec's Purpose,** correct it in the archive commit, as 13.2a to 13.2c
        do for the ones known now.
      - **In another open change,** report it on that change's pull request and leave the text alone.

      The known cases, in force or still in an open change, are:
      - #75: *A refusal with no seat behind it records nothing*, *A refusal with no seat stops the
        stage too*, and "whether or not a seat was named for it" in *One refusal is one observation,
        however many calls met it*; and in *A refused triage call leaves one triage refusal
        record*, three things: the scenario *A refusal with no seat is still kept*, the words
        ", whether or not a seat was named for the call", and the words "where one was named";
      - #99: *A program fails and prints why*, in which the command that fetches a seat's credential fails, since no
        seat file can name a command;
      - #113: in *A base is not checked as a role*, the words "and a role would have to name one",
        since a seat file lists the roles it serves, so a role need not name its seat; and in *The check invokes Igor's existing checks and validates
        without reading a secret*, the words ", and no token command run", since no seat file can
        name a command;
      - #141: in its `work-triage` delta, "Where the organization declares seats", in the rule that the
        Igor asks whether to try an item again after its pull request was closed unmerged;
      - #143: *A seat that cannot be probed reports its cooldown*, in which the seat names no token;
      - #175: *A worker gets a secret only through the Igor, which registers it*, which cites
        *The worker is given an explicit environment holding no credential but its seat's*, a title this
        change removes;
      - #216: its `task-execution` delta and its entries in `task-execution/decisions.md` and
        `lore-firing/decisions.md`, which cite that title too;
      - #217: *A credential handed to a worker is redacted*, whose seat names no token; *A seat token
        is redacted by its value*, whose variable is `SEAT_A`; and the words on a seat's
        `token_command` in `task-execution/decisions.md`;
      - #257: "the seat in the pool that has room" in `directed-interaction/decisions.md`.

      Where a citation of the title that #175's bullet says this change removes has to be
      replaced, whether edited here or reported on another pull request, the title to give is *The worker
      is given an explicit environment holding no credential but its seat's token*
- [ ] 13.2a In the archive commit, correct the entry *Rationale: A proxy URL in the Igor's environment
      is registered each time credential redaction runs* in
      `openspec/specs/task-execution/decisions.md`, which #217 adds. Two things in it
      become wrong. It cites the worker-environment requirement by the title this change
      removes, and it says that requirement counts no network setting as a credential, where this
      change's text counts a proxy URL's user info as one. Replace the first two sentences of its
      second paragraph, from "Under the requirement" to "can then hold too.", with this text, which may be
      reworded:

      ```text
      Under the requirement *The worker is given an explicit environment holding no credential but its seat's token*, the Igor forwards the network settings of the machine it runs on to a worker. One of them, a proxy URL, can hold a password. That requirement allows the password in the worker's environment as a credential besides the token, and a worker's output can then hold it too.
      ```
- [ ] 13.2b In the archive commit, correct the entry *Rationale: Reporting tells a refused credential from
      an unreadable one, and clears nothing* in `openspec/specs/stuck-conditions/decisions.md`. It says
      that whoever runs the Igor fixes every token this machine could not read, which this change
      makes untrue of a lent seat. After its first sentence, ending "by whoever owns the seat.", add
      this text, which may be reworded:

      ```text
      One unreadable token is not fixed on the machine: where a lent seat's ciphertext does not decrypt with the machine's key, its lender lends the seat again.
      ```
- [ ] 13.2c In the archive commit, in the Purpose of `openspec/specs/seat-budget/spec.md`, correct the
      sentence "Each seat is named in configuration with that owner and reserve." This change declares
      seats in files of the lore repository, and makes the owner and the reserve optional. Replace the
      sentence with this one, which may be reworded:

      ```text
      Each seat is declared by a file in the lore repository, which may name its owner and the reserve.
      ```
- [ ] 13.2d State the form of a GitHub login once. #292's *The form of a GitHub login* in `surface-adapter`
      is the copy that stays. Where #292 has archived first, take the form out of this change's *The
      seat-notice workflow mentions only an owner in a GitHub login's form* and refer to #292's
      requirement instead. Where this change archives first, ask on #292's pull request for a `MODIFIED`
      block there that makes the same edit to *The seat-notice workflow mentions only an owner in a
      GitHub login's form*
- [ ] 13.3 spec-trace is in force on main (`.github/workflows/spec-trace.yml`), and its CI fails
      each scenario with neither a tagged test nor a line in `openspec/spec-trace-baseline.txt`.
      Tag a test for each scenario this change adds. Add no line to the baseline,
      as its header says, and remove the baseline lines for scenarios
      this change removes or renames. For a scenario
      no test in this repository can run, such as *A push made with a workflow's token mentions nobody*,
      do what spec-trace provides for such a scenario, or ask Adam if it provides nothing
