## 0. Sequencing

- [x] 0.1 `condition-backoff` is implemented: it rebuilds conditions from the execution log, keyed
      by cure key, with scope, count and next-probe time. The tasks below that report a condition
      read those fields.
- [x] 0.2 `condition-backoff` has archived, so this change's `stuck-conditions` delta adds to an
      in-force spec
- [ ] 0.3 This change is archived before #208 (`lore-pull`) is, as issue #204 orders
- [ ] 0.4 Build section 3 only once the code of #143 and of #171 is built. The seat's line in
      `igor budget` adds to #143's headroom for each window and to #171's unreadable and
      not-checked lines, and it names #171's read-cleared conditions. Sections 1 and 2 wait for what they name: #171's read-cleared kind, #175's
      instance condition and start checks, #242's startup refusals, and #174's skills check;
      a check not yet built is left out of task 1.3's list until it is

## 1. Running on through every condition

- [ ] 1.1 Nothing in `igor serve`'s loop ends the process because a condition is open, whatever
      its scope: the Igor's own credential, its role, its instance on the host (#175), or every
      seat its role could spend from. The loop goes on polling, a stopped scope takes no
      new item, and each condition clears as the requirement defining its kind says. What a role with no usable seat does,
      stopping or handing the item back to a person, is #171's to build. A process that cannot
      rewrite its serving record, the file in which #242 has it say that it serves its role, also
      stays up, with its workers stopped; that is #242's to build
- [ ] 1.2 Each cycle's report says which scopes are stopped, and names every open condition
      with its cure key and what would cure it, as *An open condition never ends a running
      service* requires. That includes a condition that stops no scope, such as a read-cleared
      one
- [ ] 1.3 In `igor serve` and in `igor run`, every check a requirement says refuses a start
      logs which check failed and exits with status 78, where it fails as the process starts and
      not on a later reread; the failures that exit 1 instead follow the two lists. Before the first
      cycle: config validation, `lore-store`'s checks on where the store and the
      configuration sit, the App's variables in `role-config`, `surface-adapter`'s checks that
      the Igor can act as its App where they fail on the Igor's own setup, such as a missing key
      or a repository the installation does not reach, #175's start checks, and #242's refusal
      beside a live process of the role. Before the first model call: #174's
      check that the pinned skills load. A check that fails because GitHub or the model
      provider did not answer, or GitHub refused the App's credential, exits 1 instead. The same
      check failing on a later reread is not a refusal. Nothing but a refusal exits with 78.
      Under `IGOR_REFUSAL_WAIT=1`, a refusal, or a start check that exits 1, logs its reason,
      then waits 30 seconds after the first such start in a row, doubling with each further one,
      at most 30 minutes, then exits with its status. The count lives in a file in the
      container's own filesystem, outside every volume and so not under `/tmp`, where the
      shipped compose file mounts the shared trees volume. The starting process removes that
      file once the last check that refuses a start has passed, #174's before the first model
      call included. A stop signal ends the wait, and the process then exits as it does on a
      stop signal at any other time
- [ ] 1.4 Tests, one for each scenario of the requirements that section 1 builds:
      - an open condition on the Igor's own credential, on the role this process serves, or on
        every seat that serves the role leaves the loop running, which are the three scopes the
        scenarios name; a cure made while the loop runs is picked up by the probe without a
        restart; a read-cleared condition clears on a passing read with no probe;
      - a process started with a config that fails validation exits with status 78 before
        its first cycle, under `igor serve` and under `igor run`;
      - a start check exits with status 1 where GitHub does not answer it, where the model
        provider does not answer it, and where GitHub refuses the App's credential, as *A start
        failed by an outage or a refused credential exits 1* requires;
      - a process that an uncaught error ends exits with a status that is not 78, which is all
        the scenario *A crash is restarted* asserts, and does not wait;
      - with `IGOR_REFUSAL_WAIT=1` set, refusals in a row wait 30 s, 60 s, 120 s and so on up
        to 30 minutes; a start check that exits 1 adds to the same count of failed starts as a
        refusal; a start that passes every start check resets that count; and a stop signal
        ends the wait at once, after which the process exits with the status a serving
        process gives that signal, not with the failed start's status;
      - with `IGOR_REFUSAL_WAIT` unset, a refusal exits as soon as it has logged its reason
- [ ] 1.5 In `deploy/igor.service`, `Restart=always` becomes `Restart=on-failure`,
      `RestartSec=30` becomes `RestartSec=30s`, and the unit gains `RestartPreventExitStatus=78`,
      with this comment above the three, which may be reworded:

      ```text
      # A crash is restarted; a clean exit (status 0) is not. A process that refuses to start
      # exits 78 (EX_CONFIG) and is not restarted: fix what the journal names, then start it again.
      # A start GitHub or the model provider did not answer, or where GitHub refused the App's
      # credential, exits 1 and is retried every 30 seconds, slowly enough that systemd's
      # start-rate limit does not trip.
      ```

      The unit lists no other status there and sets no `SuccessExitStatus=`, since a clean exit
      is not restarted under `Restart=on-failure`. #175 carries the
      same lines in its unit tasks; of this change and #175, the one built second keeps the
      lines the first added
- [x] 1.6 Measure under systemd, with the unit settings of task 1.5: a process that exits 78 is
      not restarted and the unit shows `failed`; one that exits 0 is not restarted and the unit
      shows inactive; one that exits 1 is restarted. Measured 2026-10-18 on systemd 252 in a
      `debian:bookworm` container, and it confirms all three, recorded in `stuck-conditions`' decision record
- [ ] 1.7 `deploy/docker-compose.yml` keeps `restart: unless-stopped` and gains
      `IGOR_REFUSAL_WAIT: "1"` under `environment:`, with this comment above the two, which may be
      reworded:

      ```text
      # Compose restarts every exit, a crash included, after a delay of Docker's own. Measured,
      # that delay doubled from a tenth of a second to one minute while each run ended at once
      # or after 5 seconds, and stayed at about a tenth of a second while each run lasted 12
      # seconds. A process that refuses to start (status 78, EX_CONFIG) waits before it exits,
      # longer after each refusal in a row, so a bad setup retries slowly: fix what `docker
      # compose logs` names. A start GitHub or the model provider did not answer, or where
      # GitHub refused the App's credential, exits 1 and waits the same way.
      ```

      The wait itself is task 1.3's
- [x] 1.8 Measure compose's `restart: on-failure:3`. Measured 2026-10-18 on Docker Engine
      29.6.2: a refusal is retried three times and then left down, with every attempt in
      `docker compose logs`, and a clean exit is not restarted; Docker's documented rule that a restart
      policy takes effect only after 10 seconds of running does not stop a quick refusal from
      being retried; the count of three never resets while the container
      exists, so a container that has refused three times in its life is left down for good,
      which is why the shipped compose file keeps `unless-stopped` and task 1.3's wait slows
      the retries of a refusal;
      and a running container comes back after its daemon restarts, recorded in
      `stuck-conditions`' decision record
- [x] 1.9 Measure under the shipped compose file that a restart by `unless-stopped` after a crash
      keeps the environment the container was created with, even where `.env` has changed since, and that a file written in the container's own
      filesystem, outside every volume, survives a restart by `unless-stopped` and is gone after
      `docker compose up -d --force-recreate`. Measured 2026-12-23 on Docker Engine 29.10.2 with
      Compose 5.8.1, in Docker Desktop's Linux VM on macOS, with a stand-in image in place of
      Igor, and it confirms all three: the environment is kept, the file survives the
      restart, and the file is gone after the recreation. `docker compose restart` and `docker compose stop` then
      `start` also keep the environment and the file. `docker compose up -d` recreates the
      container when `.env`, another `env_file` or an `environment:` value has changed, and a
      file on a volume survives the recreation. Docker's delay before a restart was 0.1 seconds
      at the first restart of a container that exited at once, doubled to 51.2 seconds at the
      tenth and was 60 seconds from the eleventh on; a container that ran 5 seconds got the
      same delays, and one that ran 12 seconds was restarted about 0.1 seconds later every
      time. Recorded in `stuck-conditions`' decision record, in the Rationale entries for *A
      fix the process does not reread takes effect at a start*, *Under the shipped compose
      file, a failed start waits before it exits* and *A failed start's wait doubles, up to 30
      minutes*
- [ ] 1.10 Measure under the shipped compose file what task 1.9 did not, with its stand-in or
      with Igor:
      - on a Linux host's Docker Engine, each result of task 1.9;
      - Docker's delay before it restarts a container that ran 30 seconds or more. Under
        `IGOR_REFUSAL_WAIT=1` a failed start lasts at least 30 seconds, and task 1.9's longest
        run was 12 seconds;
      - how long a container must run for Docker's delay to stop doubling, which task 1.9
        places between 5 and 12 seconds;
      - across a restart of the Docker daemon: the container's environment, the file that
        holds the count, and Docker's delay before the next restart.

      Measure these before the wait of task 1.3 and the tests of it in task 1.4 are built;
      the rest of tasks 1.3 and 1.4 does not wait for them. Record each result as Evidence in
      the three Rationale entries task 1.9 names, and correct task 1.7's comment and task
      4.2's sentences where a result contradicts them. Where a result contradicts *A failed
      start's wait doubles, up to 30 minutes*, the wait is not built until that requirement
      has been amended and reviewed as any spec change is
- [ ] 1.11 Tests that read `deploy/igor.service` and `deploy/docker-compose.yml` and assert the
      settings the requirements name. Each test names, with `@scenario stuck-conditions:
      <Scenario name>`, the scenario that its setting makes true; task 1.4's tests carry the
      same kind of tag. The settings, each followed by its scenario:
      - the unit's `Restart=on-failure` and `RestartPreventExitStatus=78`: *systemd does not
        restart a refusal* and *A clean exit is not restarted*
      - the unit's `RestartSec=30s`: *systemd retries an exit 1 slowly*
      - that the unit has at least one `EnvironmentFile=` line: *A fix in the environment file
        waits for a restart*
      - that the compose file's service has `env_file: .env`: *Recreating the container
        applies a fix in compose's environment*
      - the compose file's `restart: unless-stopped` and `IGOR_REFUSAL_WAIT=1`: the scenario
        *Compose retries a refusal more slowly each time* of *Under the shipped compose file,
        a failed start waits before it exits*
      - that the unit does not set `IGOR_REFUSAL_WAIT`: *Under the shipped unit a refusal exits
        without waiting*

## 2. Listing every open condition

- [ ] 2.1 One read of the conditions rebuilt from the execution log, shared by the cycle report, the listing and the
      budget line, so the three cannot disagree
- [ ] 2.2 `igor conditions`, whose one argument is an optional role, prints one line per open
      condition, of every role whether or not a role is given. The line holds the condition's
      cure key, the scope it stops, its recurrence count where its kind keeps one, what a person
      would fix to cure it, and the event that clears it, which for a kind that clears by a
      probe is the instant its cooldown passes. Given no role, the command reads the execution
      log with the person's own `gh` login; given a role, it reads the log as that role's GitHub
      App, with the credentials `igor run` uses for the role
- [ ] 2.3 One condition met by several Igors prints once
- [ ] 2.4 Nothing open prints as nothing open, distinctly from an execution log that could not be read
- [ ] 2.5 The command is read-only: no clear, no reset, no cooldown change
- [ ] 2.6 A test for each scenario of the four requirements on the listing, which are *Every
      open condition is listed, role given or not*, *The listing shows each condition
      once and changes nothing*, *The listing shows each condition as its kind defines it* and
      *The listing shows a probe's time as when its cooldown passes*. Each test names its
      scenario with `@scenario stuck-conditions: <Scenario name>`
- [ ] 2.7 A test for each of the two scenarios of `surface-adapter`'s requirement on which
      identity `igor conditions` acts under. Each test names its scenario with `@scenario
      surface-adapter: <Scenario name>`

## 3. The seat's line in `igor budget`

- [ ] 3.1 `renderBudget` names each open seat-scoped condition on its seat's own line by its
      cure key, and states beside the key what clears the condition and whether it stops the
      seat. Those two facts come from the condition's kind. The line has no word of its own for
      a stopped seat: each condition named on it says whether it stops the seat
- [ ] 3.2 Naming a condition removes nothing from the seat's line. What `stuck-conditions`'
      *Reporting tells a refused credential from an unreadable one, and clears nothing*
      requires, #171's unreadable and not-checked lines, and #143's headroom for each window
      all stay as their requirements have them
- [ ] 3.3 A condition on a role or on the Igor's own App credential puts nothing in the report
- [ ] 3.4 Four tests of the seat's line, one for each seat of one rendered report: a seat
      whose refused-credential condition is open; one whose `seat:<id>:decrypt` is open; one
      with both open; and one whose refused-credential condition is open while the seat has
      headroom in both windows. Further tests: one of what task 3.3 builds, and one for each
      of the three scenarios of *Reading the budget changes no condition*. Each test names its scenario with `@scenario seat-budget:
      <Scenario name>`

## 4. Documentation

- [ ] 4.1 `docs/deployment.md`'s "Checking on it" gains the conditions listing beside `igor budget`
- [ ] 4.2 `docs/deployment.md` says that a unit shown failed refused to start, that `journalctl -u
      igor@<role>` gives the reason, and that a change to the unit's environment file
      takes effect when the operator restarts the unit. It says that a change merged to the lore
      repository reaches the server once a person pulls it into the server's lore checkout, and
      a file read only at start then needs a restart. Under compose it says that Igor waits before a failed start exits, 30 seconds at first and
      longer each time, and that Docker's own delay before a restart never passes one minute.
      So a container whose restarts have grown to more than one minute apart is failing its
      start, and `docker compose logs` gives the reason. It says that while Igor waits
      before a failed start's exit, the container shows as running in `docker compose ps`, so
      `docker compose ps` alone does not show a failed start. It says that a change to
      `.env` takes effect when `docker compose up -d` recreates the container. The change does
      not take effect when the same container is started again: by compose's restart policy,
      by `docker compose restart`, or by `docker compose stop` followed by `docker compose
      start`. Task 1.9 measured each of these

## 5. Closing out

- [ ] 5.1 File an issue for `on_condition_command`, which this change leaves unbuilt: a setting
      that holds a command the operator names, as a seat's `token_command` does, and that Igor
      would run when a condition opens. The issue says what evidence would justify building it:
      an Igor found stopped on a condition long after the fact, where the conditions listing and
      the budget line existed and nobody read either. File an issue too for each measurement
      of task 1.10 that has not been made when this change is archived. Write the issues'
      links into this task's text
