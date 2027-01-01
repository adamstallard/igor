Every task here is built and pushed on this branch once the specification is approved.

## 1. Role configuration

- [ ] 1.1 Read `workers` in role files and bases: a whole number of at least 1, default 1, merged
  as an override setting (the most specific level wins); refuse any other value, naming it. Report
  it, with its level, in `igor role explain`.

## 2. Serving record and lock

- [ ] 2.1 Add a module for the role's lock: a lock directory beside the lore checkout, holding a
  random id written once and a lock per role that the operating system releases when its holder
  ends (an exclusive `flock`, or a listening Unix socket a live holder answers on, whichever 2.4
  shows to be exclusive on every shipped deployment).
- [ ] 2.2 Write the serving record at `serving/<role>.json` on the state branch: start id,
  counter, host name, process id, lock directory id. Read the commit at the head of the branch and
  the record in that commit, then write the record with `createCommitOnBranch`, giving that commit
  as `expectedHeadOid`. Where the branch is gone, create it first with `ensureStateBranch`, whose
  root commit holds no record. After a refusal because another commit landed first, read again and
  try again up to four times, each after a random wait of a few seconds.
- [ ] 2.3 Measure the age of the process's last landed record write on the larger of elapsed
  monotonic and elapsed wall-clock time, and test it across a suspend on the target hosts.
- [ ] 2.4 Keep the lock directory on storage that outlives a restart: beside the lore clone on a
  host, and on the bind-mounted volume under Compose. No worker user can write it. Measure that
  the lock is exclusive on each shipped deployment (local disk, a bind mount, Docker Desktop file
  sharing); where it is not, state in `docs/deployment.md` that such a deployment cannot run `igor
  serve`.
- [ ] 2.5 At takeover, on the process's host, kill every process of each of the role's worker
  users that exist, slots above the current `workers` included, as #175 kills every process a
  worker user owns, before removing a tree or starting a worker.
- [ ] 2.6 For files other than the serving record, after a write refused because the branch moved
  or because the file's `sha` changed, read the file again and re-apply the change.
- [ ] 2.7 After a refused record write, read the head of the branch again. Take the refusal as a
  lost race only where the head is not the `expectedHeadOid` sent, and never from the error: a
  lost race is a GraphQL error of type `FORBIDDEN`, as a missing permission can be. Test both: a
  refusal with a moved head, and one with an unmoved head.

## 3. Startup guard and takeover

- [ ] 3.1 Before the first cycle: take the lock or exit 78; read the record; take over at once
  where it names this lock directory, at this or any later read; otherwise watch for 30 minutes,
  reading every 5, exiting 78 when a write from another lock directory lands and 1 when the record
  disappears.
- [ ] 3.2 Take over with one record write, sent only while the record is the one read at start or
  names this lock directory. Exit 78 where a process with another lock directory has written the
  record, and exit 1 where a record it had found is gone, the record cannot be read, the write
  gets no answer, or 2.2 and 2.7 allow no further try.
- [ ] 3.3 Log a refusal in this form, which may be reworded but must name the other process:

  ```text
  refusing to start: another process serves <role> (host <host>, pid <pid>, start id <id>); stop it, or wait for its record to stop changing
  ```

  A process that cannot take the lock has not read the record, so it logs this instead, also
  rewordable:

  ```text
  refusing to start: another process holds the lock for <role> in <lock directory>; stop it first
  ```

## 4. Serving

- [ ] 4.1 Run the record timer every 5 minutes, independent of the poll interval, the cycle and
  the workers: at each firing, stand down (stop every worker, post nothing, stay up) if the last
  landed write was sent 20 minutes ago or longer. If not, send the next conditional write, unless
  an earlier one is still in flight. A write that fails because the record names another start id
  stops every worker and exits 1.
- [ ] 4.2 Check the same age before every claim, publication, post or other write to the state
  branch, a watermark's included, and stand down instead where it is 20 minutes or more.
- [ ] 4.3 On a stand-down and every 5 minutes after it, read the serving record. Where it names
  this process's start id, take over again with one conditional write, then run the takeover steps
  of 2.5 and section 5. Read again at once where the write is refused because another commit
  landed first, up to four times; wait for the next try where the read or the write fails for any
  other reason, such as no answer or a refused credential; exit 1 where the record is gone or
  names another start id. Keep the lock throughout. Where the process has been asked to stop, exit
  on the stand-down instead, and exit at once if asked while stopped; until its last run ends, a
  process asked to stop goes on running the record timer.
- [ ] 4.4 While stopped, have each cycle discover, triage and claim nothing. Emit the existing
  `credential-refused` event where the credential is refused, and otherwise the existing
  `cycle-failed` event with this error, which may be reworded:

  ```text
  workers stopped: the serving record for <role> cannot be rewritten (<the error the last try ended with>); trying again every 5 minutes
  ```

- [ ] 4.5 Define the 5-minute write period, the 20-minute stand-down and the 30-minute watch as
  constants in one place, read by no configuration, and refuse a role-file key for any of them.

## 5. Adoption

- [ ] 5.1 After taking over and before new claims, list every open item carrying the role's label,
  whatever the watermark. Keep each whose label the Igor's own bot account added. Keep one whose
  label a person added only where a comment by the Igor with `CLAIM_MARKER` (a catch-up's claim
  message carries `CATCH_UP_MARKER` instead) came after the label, no later comment by the Igor
  gives that claim up (a handoff, a stop receipt, a withdrawal, or a message that it lost the
  claim or could not release it), and `verifyClaim` does not find the claim lost. Add a hidden
  marker to every message that gives a claim up, so that this check needs no reading of prose.
- [ ] 5.2 Before the first cycle, take each item that 5.1 keeps through these steps:
  - Where a stop was said since the Igor's latest claim message there, however old, and no later
    go-ahead lifts it, remove the label and post a stop receipt. On an item a person labelled, no
    go-ahead lifts a stop, because the stop cancelled the hand-over.
  - Put any other item through the checks that `planCycle` (`src/loop.ts`) makes, by calling the
    same functions in the same order. Where the item has the Igor's open pull request, make a
    catch-up's checks. Otherwise make those of an item a source's query returned, triage included,
    even where a person added the label: `findDirected`, which starts handed-over items without
    triage, does not apply, because the Igor's claim message already answered the hand-over. In both
    cases leave out `dropStopped`, which could find a stop from before the claim.
  - Where a catch-up's checks pass, update the pull request if it no longer merges, and give the
    claim back. Where the other checks pass, work the item under a fresh claim message.
  - Where a check rules the item out, as when triage skips it, make no later check, and give the
    claim back with a comment saying why, which names an unanswered handoff or closed pull request.
    Record nothing about this comment in `deferred.json`: a deferral there would hold the item for
    every role.
  - Keep the claim where a check can neither pass the item nor rule it out: a read gets no answer,
    the triage call fails, or `planCycle` would leave the item untriaged, as where no seat can pay
    for the call, the cycle's limit on calls is reached, or a condition stops the role. The next
    cycle takes the item through these steps again, and does not also treat it as a candidate of its
    own search.

  Giving a claim back leaves a person's label on; only a stop, or a repository less visible than the
  lore store (5.4), takes it off. Where a person's label stays, the comment also says that removing
  the label and adding it again hands the item over again. Test each scenario of *A process that
  takes over adopts or gives back every claim of its role*; the one about a closed pull request
  needs #141 on `main`.
- [ ] 5.3 Remove every tree named for the role and this process's lock directory, with its outbox
  and every other directory Igor made beside it, such as #175's `<tree>-git` and `<tree>-prompt`,
  whatever its age; leave every other tree, `igor run`'s included, to the sweep at the
  abandoned-tree threshold.
- [ ] 5.4 Once #220 is on `main`, add its check of a repository's visibility to 5.2's steps, right
  after the step for a stop. Each cycle, also make that check for each adopted item still waiting
  for a slot or a seat. Where the item's repository is less visible than the lore store, let go of
  the item as #220 does: post its handoff and remove the label, even one a person added. Where
  GitHub does not answer the visibility read for a waiting item, keep the claim and do not start the
  item until a later cycle's read is answered. Test letting go of an item with a left claim and of
  an adopted item that waits.

## 6. Workers

- [ ] 6.1 Replace the cycle's sequential item loops with dispatch to worker slots `1..workers`:
  claim and start each item in the cycle's order while a slot and a seat are free, without
  awaiting the worker; hold the watermark below items left unclaimed.
- [ ] 6.2 Keep the set of items workers are working. Before triage, skip those items and every
  adopted item waiting for a slot or a seat. Leave a stop on an item being worked to its run, and
  post no receipt for it from the cycle. When somebody says stop on an adopted item that waits,
  remove the label, whoever added it, and post a stop receipt at once.
- [ ] 6.3 Make the budget gate choose, per item, a seat as it otherwise would, from those no
  running worker of the process holds.
- [ ] 6.4 Count surface failures in the order runs end, each toward the cycle running when it
  ends, or the next; two in a row stop that cycle, as `work-claiming` has it.
- [ ] 6.5 On SIGINT or SIGTERM, claim nothing more, start no adopted item that still waits, leave
  every running worker to complete or hand off, and exit after the last ends.
- [ ] 6.6 Name trees `igor-tree-<role>-<slot>-<lock directory id>-<random>`, and `igor run`'s
  with no lock directory id; leave every tree not named for this
  process's role and lock directory to the age sweep.
- [ ] 6.7 Retry a state write the branch refuses because it moved, re-reading and re-applying
  the change. Use `updateState` (`src/state.ts`), which `item-comments` adds for `deferred.json`, for
  each JSON state file that a process reads and changes, except the serving record. `updateState`
  takes the content and the file's `sha` from one read, and gives up after five tries, with the last
  error. Today `discovery.json` (`src/discovery.ts`) and `reconcile.json` (`src/reconcile.ts`) go
  through `writeState`, which reads the `sha` just before it writes, so GitHub accepts content built
  from an older read, and another process's write is lost. Give each of the two saves the change to
  make, such as the watermarks to advance, not a whole state, so that a retry applies it to what the
  file then holds. `writeState` stays for a file that one run writes once, such as a transcript. The
  logs keep `appendRecord`, which takes the content and `sha` from one read: where its write is
  refused, read the log again, add the line to that, and give up after five tries too. Test
  `discovery.json` and `reconcile.json` each with a write by another process that lands between the
  read and the write.
- [ ] 6.8 For `igor serve` workers on the process's host, run slot 1 as #175's `igor-worker-<role>` and
  slot `k` of 2 and above as `igor-worker-<role>-<k>`: extend #175's user setup and sudoers rule
  to create and name each slot user, give each slot's tree and outbox its user's group, and give
  the unit every slot's group in `SupplementaryGroups` and every slot's home in `ReadWritePaths`.
- [ ] 6.9 Once #171 is on `main`, add to this change a `MODIFIED` *A role draws on the seat with
  the most headroom* that chooses among the seats the process's running workers do not hold.
- [ ] 6.10 Where `workers` is 2 or more, refuse to start `igor serve` for a role where
  `igor-worker-<role>-<workers>` passes 32 characters, naming the role and the limit; keep #175's
  refusal to start where a worker user does not exist, and apply it to every slot's user.
- [ ] 6.11 Test that a local worker meets *Every worker is kept apart and can be ended*: it
  cannot read the App's private key or a token the process holds, nor another slot's tree, and
  ending its run ends every process it started.
- [ ] 6.12 Once #175 is on `main`, add to this change `MODIFIED` copies of these #175
  requirements, each changed from the role's one worker user to every slot user. The words in
  parentheses say which part of each requirement names the worker user:
  - *A kill, a release and a sweep reach what the worker owns* (its kill, release and startup
    sweep);
  - *Isolation is proved before any work is taken* (the start check);
  - *A failed worker spawn is a condition on its instance* and *A sudoers condition clears only
    on a passing check at a cycle's start* (the sudoers condition);
  - *The worker runs as a separate, unprivileged user*, which names the one worker user. This
    change's *Every worker is kept apart and can be ended* extends the isolation it requires;
  - *A kill reaches the worker's whole process tree*, *A kill by worker user follows a check that
    sudo allows it* and *Igor forwards the termination it is sent* (the kill);
  - *A sudo that passes a secret is preceded by a check that passes none* and *A model step with
    no tree runs as the worker user* (which user a command runs as);
  - *The Igor stages only after its checks, and #153's trailers bind the last staging* (the kill
    before each staging);
  - *A cycle-start check is logged only where it clears the condition* (the sudoers condition);
  - *The start check proves what the worker user cannot read*, *The start check proves six
    credential files are gone*, *The start check proves what the worker user cannot write*, *The
    start check proves root and cloud metadata are out of reach* and *The start check proves the
    host can run a separate worker* (the start check);
  - *Under serve, a role's trees sit in its own directory of the state directory* and *Under
    serve, the worker cannot read the lore or the Igor's state* (who may enter the role's trees).
- [ ] 6.13 Once #220 is on `main`, have its visibility guard use what the serving process knows
  about its own workers. At a mismatch, the guard leaves alone an item that a run of the Igor is active
  on, and lets go of any other. `owedAtMismatch` (`src/loop.ts`) infers whether a run is active
  from the item's comments and label changes. In `igor serve`, change that function in three ways:
  - An item a worker is working: do nothing, and leave any stop on it for the worker's run to answer
    (6.2). The worker is working the item once its run is about to set the label or post a claim
    message, and stops working it when the run has posted its last comment and tried to remove the
    label.
  - A left claim at takeover, or an adopted item still waiting (5.4): no run is active, whatever
    claim message the earlier process posted.
  - Any other item: a claim or catch-up message that one of this process's own runs posted does not
    count as the start of a run, since that run has ended. To recognise these messages, remember
    the link `tracker.report` returns for each, and add the link to `Comment`.

  Leave the rest of the inference as it is, for `igor serve` and `igor run` alike: neither process
  can see the other's runs, and a restarted process remembers no links. Test, at a mismatch, that
  `igor serve`:
  - lets go of an item whose label a person removed and added again while a worker was publishing
    the pull request, where the run then ended without a comment. Its claim message is then the
    Igor's last comment, and would otherwise count as a run still active;
  - leaves alone an item a worker is working, and an item an `igor run` claimed after a worker's
    run on it ended.

## 7. `igor run`

- [ ] 7.1 Confirm `igor run` neither reads nor writes the serving record, takes no serving lock,
  and runs one worker at a time whatever `workers`; it keeps #174's lock on its own files.

## 8. Docs

- [ ] 8.1 `docs/architecture.md`: rewrite each passage that assumes several processes per role:
  - §1: the Discord bullet *"One role may run as several interchangeable processes"*, and
    *"any process of the role, or a restarted one, carries on"*;
  - §2.1: the paragraph on `concurrent-instances`, and the bullet *"Processes of an Igor are
    interchangeable"*;
  - §5.0.2: *"sooner where several processes share one"* App installation;
  - §6.3.4: the overshoot of *"one run per process"*, now one run per seat;
  - §6.7.1: *"every process of a role can share its App"*;
  - §6.7.2: the age-only sweep, now slot trees at takeover and age for the rest;
  - §6.9: *"instances of a role are interchangeable"*;
  - §8, item 3: *"per-role instance counts"*;
  - §6.7.2: the caveat about sharing a branch between worktrees, *"Moot for the first Igor, which
    runs one task at a time"*.
- [ ] 8.2 `docs/deployment.md`: replace *"Processes of one role share its App."*; describe
  `workers`, the startup watch and its wait, the lock directory, exits 78 and 1, and a process
  that stays up with its workers stopped. Correct *"it will finish the item it holds"* and *"the
  item in hand finishes"* for several items in hand. Add, rewordable:

  ```text
  Do not point `igor run` at a role a process serves: the two claim with the same label and cannot tell their claims apart.
  ```

- [ ] 8.3 `docs/architecture.md` §5.0.2, *State is a cache; correctness never depends on it*: say
  that the serving record is the exception, since it keeps a second process out.
- [ ] 8.4 `docs/deployment.md`, the troubleshooting row *an item was claimed and nothing
  happened*: add as a cause a process that stopped its workers because it could not rewrite its
  serving record. Each cycle's log line says so. The next process to take over, which can be the
  same one once it can write again, adopts the claims that the stopped process left.

- [ ] 8.5 `README.md`, *Vocabulary*, **Igor**: replace *"Its processes are interchangeable and
  hold no durable state."* with a sentence saying that one process serves the role at a time and
  holds no durable state.

## 9. Tests

- [ ] 9.1 Tag each test with the scenario it checks, under spec-trace.
- [ ] 9.2 Keep TLC's configurations passing in CI, and every negative configuration violating.
- [ ] 9.3 In the commit that archives this change, point `tla-one-process-per-role.yml` at the
  archived `model/` directory: its `paths` filters, both `working-directory` lines and the paths
  in its comments. Without that the workflow never runs again, and no check reports it.
