## 0. Sequencing

- [x] 0.1 `condition-backoff` is implemented and archived: conditions are rebuilt from the execution
      log, keyed by cure key, with scope, count and next-probe time
- [ ] 0.2 Build on the code of #171 (`seat-files`), whose branch holds #143's and #228's code too: the
      read-cleared kind, the seat's line in `igor budget`, seat probes and probe rows. Nothing here
      waits for #174, #175, #208 or #242: each later change sends the start checks it adds through the
      exit path that task 1.3 builds, and tests them itself
- [ ] 0.3 Archive this change after #143, #171 and #228 and before #208 (`lore-pull`), which modifies
      *A fix the process does not reread takes effect at a start*

## 1. Running on through every condition

- [ ] 1.1 Nothing in `igor serve`'s loop ends the process because a condition is open, whatever
      its scope
- [ ] 1.2 Each cycle's report names every open condition, as *Each cycle's report names every open
      condition* requires, a condition that leaves the role working included
- [ ] 1.3 One exit path for start checks, in `igor serve` and `igor run`, that later changes' checks use
      too: it logs which check failed and exits 78, or exits 1 where GitHub or the model provider
      did not answer or GitHub refused the App's credential. The checks that exist are config
      validation, `lore-store`'s checks on where the store and the configuration sit, and the App
      checks in `src/app.ts`. Where #113's code is on the branch, `AppError.failure` gives the cause:
      `unanswered` exits 1. That code does not class a 408 as `unanswered`, and the spec
      counts it as no answer, so add it. Its other
      causes mix a credential GitHub refused, which exits 1, with faults that exit 78: a missing or
      malformed key, an App that is not installed, and a missing permission. Separate them
- [ ] 1.4 Under `IGOR_REFUSAL_WAIT=1`, that exit path logs its reason, waits 30 seconds and then
      exits. A stop signal ends the wait, and the process, `igor run` included, then exits with the
      status that signal gives a running `igor serve`
- [ ] 1.5 In `deploy/igor.service`, `Restart=always` becomes `Restart=on-failure`, `RestartSec=30`
      becomes `RestartSec=30s`, and the unit gains `RestartPreventExitStatus=78`, with this comment
      above the three, which may be reworded:

      ```text
      # A crash is restarted; a clean exit (status 0) is not. A process that refuses to start
      # exits 78 (EX_CONFIG) and is not restarted: fix what the journal names, then start it again.
      # A start GitHub or the model provider did not answer, or where GitHub refused the App's
      # credential, exits 1 and is retried every 30 seconds, slowly enough that systemd's
      # start-rate limit does not trip.
      ```

      #175's tasks on the systemd unit carry the same lines; whichever is built second keeps the lines the
      first added
- [ ] 1.6 `deploy/docker-compose.yml` keeps `restart: unless-stopped` and gains
      `IGOR_REFUSAL_WAIT: "1"` under `environment:`, with this comment above the two, which may be
      reworded:

      ```text
      # Compose restarts every exit, a crash included, after a delay of Docker's own that falls to a
      # tenth of a second once a run lasts 10 seconds. A start that fails a check therefore waits 30
      # seconds before it exits, so a bad setup is retried about every 30 seconds: fix what
      # `docker compose logs` names.
      ```

- [ ] 1.7 A test for each `stuck-conditions` scenario of this change that sections 1 and 2 build, each
      naming its scenario with `@scenario stuck-conditions: <Scenario name>`. The scenarios on what
      systemd or compose does are tested by reading the two files in `deploy/` and asserting the
      setting that makes each true:
      - the unit's `Restart=on-failure` and `RestartPreventExitStatus=78`: *systemd does not
        restart a refusal* and *A clean exit is not restarted*
      - the unit's `RestartSec=30s`: *systemd retries an exit 1 slowly*
      - the unit's `EnvironmentFile=` lines: *A fix in the environment file waits for a restart*
      - the unit not setting `IGOR_REFUSAL_WAIT`: *Under the shipped unit a refusal exits without
        waiting*
      - the compose file's `env_file: .env`: *Recreating the container applies a fix in compose's
        environment*
      - the compose file's `restart: unless-stopped` and `IGOR_REFUSAL_WAIT: "1"`: *Compose retries a
        refusal slowly*

## 2. Listing every open condition

- [ ] 2.1 One read of the conditions rebuilt from the execution log, shared by the cycle report, the
      listing and the budget line, as *The reports of open conditions share one read* requires.
      `recordedConditions` in #171's `src/conditions.ts` keeps a seat's condition whatever token the
      machine resolves, as the listing needs. `conditionsFrom` drops one whose token the
      machine cannot read or resolves differently, so the listing cannot use it
- [ ] 2.2 `igor conditions [role]` prints one line per open condition of every role, holding what *The
      listing shows each condition as its kind defines it* and *The listing shows a probe's time as
      when its cooldown passes* require
- [ ] 2.3 Given no role, the command reads the execution log with the person's own `gh` login; given a
      role, as that role's GitHub App, with the credentials `igor run` uses for the role. A test for
      each scenario of the `surface-adapter` requirement, tagged `@scenario surface-adapter:
      <Scenario name>`

## 3. The seat's line in `igor budget`

- [ ] 3.1 Write one function that says what clears a condition of any kind, and use it for the listing
      and for the seat's line. `standing` in #171's `src/conditions.ts` writes that line, and now says
      what clears a condition only for a refused credential: have it call the function instead. Test it with
      `@scenario seat-budget: A seat Igor cannot decrypt says that a read clears its condition`

## 4. Documentation

- [ ] 4.1 `docs/deployment.md`'s "Checking on it" says what `igor conditions` lists, beside what it says
      of `igor budget`. It says that a condition on a refused App credential may be missing from the
      listing, since GitHub can refuse the write that records it, and that the Igor's cycle report
      names it
- [ ] 4.2 `docs/deployment.md` says:
      - under systemd, a unit that shows `failed` is one that refused to start, and `journalctl -u igor@<role>` gives the
        reason; a change to the unit's environment file takes effect when the operator restarts the
        unit
      - a change merged to the lore repository reaches the server once a person pulls it into the
        server's lore checkout, and a file read only at start then takes effect at a restart
      - under compose, a container that restarts about every 30 seconds is probably failing its
        start, `docker compose logs` gives the reason, and `docker compose ps` shows it as running
        while it waits
      - a change to `.env` takes effect when `docker compose up -d` recreates the container, and not
        at a restart by compose's restart policy, at `docker compose restart`, or at `docker compose
        stop` followed by `docker compose start`

## 5. Closing out

- [ ] 5.1 File an issue for `on_condition_command`, which this change leaves unbuilt: a setting
      that holds a command the operator names, such as a script that posts to a team's chat, and
      that Igor would run when a condition opens. The issue says what evidence would justify
      building it: an Igor found stopped on a condition long after the condition opened, where the
      conditions listing and the budget line existed and nobody read either. Write the issue's link
      into this task's text
