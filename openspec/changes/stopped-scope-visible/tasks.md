## 0. Sequencing

- [x] 0.1 `condition-backoff` is implemented and archived: conditions are rebuilt from the execution
      log, keyed by cure key, with scope, count and next-probe time
- [x] 0.2 Build on the code of #171 (`seat-files`), whose branch holds #143's and #228's code too.
      From that branch this change uses the conditions that a lore read clears, the seat's line in
      `igor budget`, seat probes and probe rows. Nothing here waits for #174, #175, #208 or #242.
      Any of them that adds a start check sends it through the exit path that task 1.3 builds, and
      tests it itself
- [ ] 0.3 Archive this change after #171, whose text of *A command that takes no role is a
      person's* it builds on, and so after the changes #171 builds on: #113, #143, #175 and #228.
      That orders the archiving only; 0.2 says whose code to wait for. Archive it before #208
      (`lore-pull`), which modifies *A fix the process does not reread takes effect at a start*, a
      requirement this change adds

## 1. Running on through every condition

- [x] 1.1 Nothing in `igor serve`'s loop ends the process because a condition is open, whatever
      its scope
- [x] 1.2 Each cycle's report names the conditions that *Each cycle's report names this Igor's open
      conditions* requires, including a condition that does not stop the role. A broken seat file
      whose `roles` cannot be read, or whose name is not a seat id, may turn out to serve the role
      once it is fixed, so the report names it. In #171's `src/budget.ts`, those files are the
      entries of `OrgBudget.faults` that have no `roles`. Don't use the `unread` list that
      `seatsServing` returns: it is empty where another seat's file lists the role. Where the role
      names one `seat:`, leave out `seat:<id>:file` of any other seat, since the role can never draw
      on it. Name `seats:filename` even then, since nobody can tell whose file it is
- [x] 1.3 One exit path for start checks, in `igor serve` and `igor run`, that later changes' checks
      use too: it logs which check failed and exits 78, or exits 1 where GitHub or the model
      provider did not answer or GitHub refused the App's credential. On #171's branch the checks
      are: config validation, which holds `lore-store`'s checks on where the store and the
      configuration sit, in `src/config.ts`; the role file's, in `src/role.ts`; that the lore
      checkout has a GitHub `origin`, in `src/github.ts`; that the flags of `igor run` do not
      contradict each other, in `src/cli.ts`; the App's, in `src/app.ts`; that `igor run` cannot
      read the key at `seatKey`, in `localConfig` in `src/config.ts`; and that `igor run` has an
      `IGOR_RUN_TOKEN`, in `src/budget.ts`. Refusing the item that `igor run --claim` names is no
      start check, since the fault is the item's: it still exits 1. Where #113's code is on the
      branch, `AppError.failure` gives the cause: `unanswered` exits 1. #113's code does not give
      `unanswered` for a 408, which the spec counts as no answer, so make it do so. Another of its
      values covers both a credential that GitHub refused and a fault in the setup. Give a refused
      credential, which exits 1, a value of its own, apart from the faults that exit 78: a missing
      or malformed key, an App that is not installed, or a missing permission
- [x] 1.4 Under `IGOR_REFUSAL_WAIT=1`, that exit path logs its reason, waits 60 seconds and then
      exits. A stop signal ends the wait, and the process, `igor run` included, then exits with
      status 0, as a running `igor serve` does on that signal
- [x] 1.5 In `deploy/igor.service`, `Restart=always` becomes `Restart=on-failure`, `RestartSec=30`
      becomes `RestartSec=60s`, and the unit gains `RestartPreventExitStatus=78`, with this comment
      above the three, which may be reworded:

      ```text
      # A crash is restarted; a clean exit (status 0) is not. A process that refuses to start
      # exits 78 (EX_CONFIG) and is not restarted: fix what the journal names, then start it again.
      # A start GitHub or the model provider did not answer, or where GitHub refused the App's
      # credential, exits 1 and is retried every 60 seconds. GitHub asks a client it has rate-limited
      # to wait at least that long, and at that pace systemd's start-rate limit does not trip.
      ```
- [x] 1.6 `deploy/docker-compose.yml` keeps `restart: unless-stopped` and gains
      `IGOR_REFUSAL_WAIT: "1"` under `environment:`, with this comment above the two, which may be
      reworded:

      ```text
      # Under this setting, a start that fails a check waits 60 seconds before it exits. Compose then
      # restarts it, as it restarts a crash, so a bad setup is retried about every 60 seconds until you
      # fix what `docker compose logs` names. Docker's own delay would not slow every retry: it drops to a
      # tenth of a second after any run of 10 seconds, and a check can take that long to fail.
      ```

- [x] 1.7 Sections 1 and 2 build scenarios of `stuck-conditions`. Each of those scenarios has a test
      that names it with `@scenario stuck-conditions: <Scenario name>`. The scenarios on what
      systemd or compose does are tested by reading the two files in `deploy/` and asserting the
      setting that makes each true:
      - the unit's `Restart=on-failure` and `RestartPreventExitStatus=78`: *systemd does not
        restart a refusal* and *A clean exit is not restarted*
      - the unit's `RestartSec=60s`: *systemd retries an exit 1 slowly*
      - the unit's `EnvironmentFile=` lines: *A fix in the environment file waits for a restart*
      - the unit not setting `IGOR_REFUSAL_WAIT`: *Under the shipped unit a refusal exits without
        waiting*
      - the compose file's `env_file: .env`: *Recreating the container applies a fix in compose's
        environment*
      - the compose file's `restart: unless-stopped` and `IGOR_REFUSAL_WAIT: "1"`: *Compose retries a
        refusal slowly*

## 2. Listing every open condition

- [x] 2.1 One function reads the conditions from the execution log, and the cycle report, the
      listing and the budget line each call it, as *The reports of open conditions share one read*
      and *The cycle report and the budget follow the credential this machine resolves* require; *A
      report says when it cannot tell what is open* covers a failed read. In #171's
      `src/conditions.ts`, `recordedConditions` keeps a refused-credential condition whatever token
      the machine resolves, and the listing uses it. Where the machine resolves a different token,
      the condition is closed for that token: `conditionsFrom` drops it, and the cycle report and
      the budget line leave it out. Where the machine cannot read the token, `conditionsFrom` keeps
      the condition only if one on the seat's file is open too. The cycle report and the budget line
      name the refused-credential condition either way. Don't change `conditionsFrom` for this: the
      budget gate calls it too, and the gate has to choose the same seats as before
- [x] 2.2 `igor conditions` takes no role and prints one line per open condition of every role,
      holding what *The listing shows each condition as its kind defines it* and *The listing shows
      a probe's time as when its cooldown passes* require. The time to show for a refused
      credential's next test comes from `nextCredentialProbe` in `src/seat-probe.ts`, which needs
      the capacity log. Whenever the command cannot read that log, it lists nothing and exits with
      an error that names the log, and the person runs it again. Running it again is enough, since
      the command has just read the execution log from the same branch, so the fault is nearly
      always a passing one
- [x] 2.3 The command reads the execution log and the capacity log with the `gh` login of the person
      who runs it, as `igor budget` does. Test it with
      `@scenario surface-adapter: Listing conditions acts as the person who runs it`

## 3. The seat's line in `igor budget`

- [x] 3.1 Write one function that says what clears a condition of any kind, and use it for the
      listing and for the seat's line. `standing` in #171's `src/conditions.ts` writes that line. As
      #171 leaves it, it says what clears a condition only for a refused credential: have it call
      the function instead. Test it with
      `@scenario seat-budget: A seat Igor cannot decrypt says that a read clears its condition` and
      `@scenario seat-budget: A refused credential is named as stopping its seat` and
      `@scenario seat-budget: A condition whose probe is due is named as not stopping its seat`.
      #171's *A command a person runs checks seat files without a lore read* also has the seat's
      line name a `decrypt` condition; keep its tests passing. Write a tag without a line break,
      since a tag ends where its line ends
- [x] 3.2 Test that a condition on a role or an App changes nothing in `igor budget`, with
      `@scenario seat-budget: A stop on a role or on the App credential is not in the budget`. #171's code
      already leaves both out

## 4. Documentation

- [x] 4.1 `docs/deployment.md`'s "Checking on it" says what `igor conditions` lists, beside what it says
      of `igor budget`. It says that a condition on a refused App credential may be missing from the
      listing, since GitHub can refuse the write that records it, and that the Igor's cycle report
      names it. The page says to run `igor conditions` under
      your own login, from a checkout of the lore repository, where the command finds its
      configuration
- [x] 4.2 `docs/deployment.md` says:
      - under systemd, a unit that shows `failed` is one that refused to start, and `journalctl -u igor@<role>` gives the
        reason; a change to the unit's environment file takes effect when the operator restarts the
        unit
      - a change merged to the lore repository reaches the server once a person pulls it into the
        server's lore checkout, and a file read only at start then takes effect at a restart
      - under compose, a container that restarts about every 60 seconds is probably failing its
        start, `docker compose logs` gives the reason, and `docker compose ps` shows it as running
        while it waits
      - a change to `.env` takes effect when `docker compose up -d` recreates the container, and not
        at a restart by compose's restart policy, at `docker compose restart`, or at `docker compose
        stop` followed by `docker compose start`

## 5. Closing out

- [x] 5.1 File an issue for `on_condition_command`, which this change leaves unbuilt: a setting
      that holds a command the operator names, such as a script that posts to a team's chat, and
      that Igor would run when a condition opens. The issue says what evidence would justify
      building it: an Igor found stopped on a condition long after the condition opened, where the
      conditions listing and the budget line existed and nobody read either. The issue is
      [#301](https://github.com/adamstallard/igor/issues/301)
