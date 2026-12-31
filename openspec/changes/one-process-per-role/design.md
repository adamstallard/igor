## Context

`igor serve <role>` runs one cycle at a time and one worker at a time. Nothing stops a second
process of the same role from starting, and two such processes both claim with the role's
`igor:<role>` label, so neither can tell the other's claim from its own. #179 answered that by
running a role as several coordinating processes told apart by rank; #241 replaced that design
with this one: one process per role, with its throughput coming from workers inside it.

A role's process is light. Its workers, which edit trees and run builds, carry the cost, and a
role's seats usually cap how many workers it can run before its host does. So one process can
carry all of a role's workers: it runs up to the role's `workers` workers at once and
coordinates them in memory. The only coordination between processes left to specify is keeping
a second one out, including across a crash and a restart.

## Goals / Non-Goals

**Goals:**
- Up to `workers` items worked at once by one process, each in its own slot and on its own seat.
- A second process of a role, started by mistake, never works beside the first.
- A process starting after a crash or restart adopts or gives back every claim its role left.

**Non-Goals:**
- One role across several hosts, or a role that keeps working while its host is down.
- Failover. This change has each serving process rewrite a record on the state branch every 5
  minutes, and stop its workers once its last landed write is 20 minutes old; a starting process
  that sees the record change exits with status 78. That record is the lease the planned
  active/standby design needs: a standby would wait instead of exiting, and take over once the
  record stops changing. A standby is not built here.
- Coordinating `igor run` with a served role.

## Decisions

### Adam's, in #241

1. **One process per role.** A role's throughput comes from N concurrent workers inside its
   process. A role scales by a bigger host, by cloud-agent workers (which spend seats), or by
   splitting it into two roles.
2. **Never two servers for one role at once; a restart is the recovery.** Active/standby with
   a lease is the direction for failover, and this change leaves room for it (*Non-Goals*).
3. **`igor run` is a dev tool.** It keeps its label claim, and the docs say not to point it at
   a served role. Nothing else coordinates the two. The next two sentences are this change's, not Adam's.
   `igor run` takes no serving lock or record; the lock #174 gives a run on its own files is a
   different lock. `igor run` runs one worker at a time whatever `workers`, because #174 gives
   each run one home directory and leaves open what several workers sharing it would need.
4. **Duplicate roles are allowed, not recommended for redundancy.** A duplicate does not rescue
   a dead host's items, since the dead role's label still holds them; it doubles triage; and
   where both claim one item, the loser's retraction is noise on the item.

### Carried over from #179

Each is restated here for one process per role; the number is #179's decision.

5. **A second process is detected as a start id other than one's own, whose counter rises** (from
   #179's decision 63, which was Adam's, and its decision 72). The serving record holds the
   writer's start id, picked at random at each start, and a counter it raises at each write. #179
   kept a record per rank and watched for a rank's; here there is one record per role: the
   starting process watches it, and it takes any write that lands on the record to mean another
   live process. A late write from a process that has stopped its workers makes the starting
   process refuse too, which is safe. A record that disappears says nothing about whether another
   process is live, so the watch has to begin again. The starting process then exits with status
   1, and its supervisor starts it again, which needs no code for beginning a watch twice.
6. **Host names and process ids go on the state branch, even where it is public** (from #179's
   decision 74, Adam's). The serving record carries them so the operator can find the other
   process a refusal names.
7. **A stop said while the holder cannot answer is answered by whoever next holds the item**
   (from #179's decision 75, Adam's). Here that is the process taking over, at adoption.
8. **Where a claim is left on an item with the Igor's open pull request, the pull request is brought
   up to date and the claim released** (from #179's decision 15, Adam's). If the Igor handed back a
   conflict on that pull request and nobody has answered, the takeover releases the claim and leaves
   the pull request alone, as an ordinary cycle would. Which claims a takeover deals with is in *A
   left claim is told by its label and claim message*.
9. **A retried state write discards nothing** (from #179's decision 21, Adam's). Roles still
   share the state branch, and a write conflicts on the branch's ref whichever path it writes,
   so a refused write re-applies its own change to what the branch now holds.
10. **Trees are named by role and slot, and the process taking over removes its role's trees
    with no age check** (from #179's decision 18, Adam's). The name also carries the id of the
    process's lock directory (this document's decision 18), and the process taking over removes
    only trees named for its own lock directory. A process from another checkout can take over
    while the old process is paused, before the old one stands down; the old process's workers
    may still hold their trees, and the different id keeps them out of that removal. Every tree the process taking over does
    not remove at once, `igor run`'s included, is left to the age-based sweep at the in-force
    abandoned-tree threshold, which is the rule #175 relies on for `igor run`'s trees.
11. **A starting process that finds another live process exits with status 78** (from #179's
    decisions 24 and 32, Adam's). #82 (open) makes the shipped systemd unit leave a process that
    exits with status 78 stopped. Until it
    lands, the unit's `Restart=always` starts a refused process again every 30 seconds, and
    each start refuses again: safe, and noisy in the journal.
12. **A process stops its own workers on a timer the cycle cannot delay** (from #179's decision
    76). It fires every 5 minutes, whatever the cycle and the workers are doing. A firing that
    finds the last landed write 20 minutes old stops the workers, which is before a starting
    process's watch can end (decision 17). Stopping the workers without exiting is called a
    *stand-down* here; the process that has stood down is a *stopped process* (decision 30). The
    process also checks the age of its last landed write before each claim, publication, post or
    other write to the state branch, which covers a process resuming from a pause before its timer
    has fired. If state writes were left out of that check, such a process could save an old
    watermark over the one its replacement saved.

### Settled by this change

Each was settled because it has one good option, is cheap to reverse, can wait, or has a proof
behind it.

13. **`workers` is a role-file key, defaulting to 1, set like `poll_minutes`.** #241 placed it in
    `igor.config.yaml`. A role file already holds the role's other settings, and the most
    specific level winning lets an org base set a default that roles override. No upper bound:
    seats bound it (decision 15). *Cheap to reverse.*
14. **Items go to free slots in the order the cycle would claim them; a new claim waits for the
    next cycle.** Today's claim order is kept, and the poll interval bounds the wait for a slot
    freed mid-interval. Starting a cycle early when a slot frees is an optimisation for later.
    Leaving an item unclaimed for want of a slot is not the deferral graceful-handoff's *Busy is
    not a reason* forbids: that scenario is about a claimed item handed off, and nothing here is
    claimed. An adopted item is already claimed, so it is never given back for want of a slot or
    seat: it stays claimed and is worked before any new item, each as a slot and a seat free.
    *Cheap to reverse.*
15. **No two running workers of a process share a seat, and nothing opts in to sharing.** Igor
    sees its own spend on a seat only at the next reading, so each worker running on a seat can
    carry it past its reserve line by up to one run (`docs/architecture.md` §6.3.4); with one
    worker per seat, that stays one run. It also stays clear of the per-account concurrency
    limits §6.5 warns of. A role with fewer seats than workers runs as many workers as it has
    seats. The rule filters the seats the budget gate chooses among, so it holds whether the
    gate takes the first seat in a pool's order, as `seat-budget` has it now, or the one with the
    most headroom, as #171 proposes. An opt-in can be added once someone needs one. *Can wait.*
16. **The serving record is one file per role, and every write to it is a commit conditional on
    the head of the state branch.** Per-process files were rejected for two reasons. Two processes
    starting together would each see the other's file rise and both refuse. And a serving process
    would have to stop whenever another process's file rose, since that could be a second server;
    so a late write landing in the file of a process that had already stood down would stop the
    process that replaced it. With one conditional file, one of two simultaneous starters wins.
    - The process reads the commit at the head of the branch and the record in that commit, then
      commits the new record with GitHub's `createCommitOnBranch` mutation. Its `expectedHeadOid`
      is documented as [the commit "expected at the head of the branch prior to the
      commit"](https://docs.github.com/en/graphql/reference/commits#input-object-createcommitonbranchinput).
      Any other commit makes the write fail, as it makes a push fail: [Git refuses a push that is
      not a
      fast-forward](https://docs.github.com/en/get-started/using-git/dealing-with-non-fast-forward-errors).
    - The Contents API's condition, the file's `sha`, was rejected. A write that creates the file
      carries no `sha`, so it can land whenever there is no record, however late. TLC finds two
      processes serving that way, without a restart in `negative/FileWriteTwoCreations.cfg` and
      after one in `negative/FileWriteTwoLosses.cfg`.
    - A record write never creates the branch. One that did would be conditional only on there
      being no branch, and could land late in the same way. A process that finds no branch creates
      it first, from a new root commit without a record, as Igor's state code does. A write
      conditional on the deleted branch's head then never lands.
    - *Measured* on 2026-12-24, in a private scratch repository: of several writes that expect the
      same head, GitHub accepted one and refused the rest. There were 12 rounds with two writers
      and 12 with four, and in every round all the requests overlapped in time. Exactly one write
      succeeded each time, and every accepted commit was in the branch's history. Every other
      state file is written through the Contents API, and tried again when a write is refused. So
      24 more rounds sent it writes to one file with one `sha`, and again exactly one succeeded
      each time. All requests came from one machine and one user login, so this shows no double
      landing but doesn't prove there can't be one. If two takeover writes did both land, the
      record would name the later one, and the other process would stop its workers at its next
      write, within 5 minutes.
    - A refused `createCommitOnBranch` is a GraphQL error of type `FORBIDDEN`, with the message
      "is at <oid> but expected <oid>". A missing permission can have the same type, and the
      message is not documented, so the process reads the head again instead: a moved head means
      another commit landed first. The Contents API refuses a losing write with HTTP 409 and a
      message of the same form.
    - Another role's commit can refuse a write, so a refused write is tried again up to four times
      at random intervals of a few seconds. Before a stand-down, five tries at each of the firings
      5, 10 and 15 minutes after the last landed write must all fail, 15 in a row. The number is
      *cheap to reverse*.
    - The write is not a claim, so it does not touch `work-claiming`'s rule that claims never
      depend on a conditional write. *Proof:* TLC, `negative/NoConditionalWrites.cfg` and the two
      above.

    Separately, a lost record costs a starting process one restart: it exits with status 1, its
    supervisor starts it again, and it watches again. A live process writes the record again
    within 5 minutes of the loss, and every 5 minutes after, so the restarted process sees a write
    during its watch and refuses; with no live process, it takes over when that watch ends.
17. **The record's timing is fixed in code, the same for every process, and independent of the
    poll interval: a write every 5 minutes, a stand-down at 20 minutes without a landed write,
    and a watch of 30.** The record carries no interval, and a starting process watches for 30
    minutes whether or not a record exists.
    - Timing tied to each process's poll interval is unsafe. In that design each record would
      declare its writer's poll interval, and a starting process would watch for three of those
      intervals. With the record lost, the starting process would have no declared interval and
      would watch for three of its own. A live process whose interval is 1.5 times the starter's
      or more, and whose writes stop landing, stands down only at two of its own intervals, which
      is three or more of the starter's: at or after the watch's end, so both serve. TLC finds
      exactly that, at 3 times and at 1.5 times: `model/rejected/IntervalTimed.tla` is that
      timing, and its configurations `SlowPollLost.cfg` and `MidPollLost.cfg` violate
      `OneProcessWorks`. Watching for three times the longest poll interval any role may set would
      be safe, but if that were 30 minutes, every first start would wait 90.
    - A fixed timing leaves no mismatch to bound: every process writes, stands down and watches
      alike, which is the case the passing configurations under *What the model proves* check.
      `OneProcessPerRoleSlowPollLost.cfg`, `OneProcessPerRoleMidPollLost.cfg` and
      `OneProcessPerRoleSlowPollPause.cfg` give the two processes poll intervals of 30 or 15
      minutes against 10, and pass.
    - The values match what interval-tied timing gave a process polling every 10 minutes: the same
      write load, 12 writes an hour per role, against a REST limit of 5,000 requests an hour; the
      same tolerance, three writes that fail in a row before a stand-down; and a first start
      that waits 30 minutes, not 90. A 5-minute period with a 10-minute stand-down and a
      15-minute watch would halve the wait, but one failed write would then end every run.
    - #179 needed per-heartbeat declarations (a heartbeat was its equivalent of a record write) and a stand-down in the shortest interval applied
      (its decisions 49 and 76) because a process's interval could change while it ran; a
      fixed timing needs neither. *Proof:* TLC.
18. **A starting process takes its role's lock, and a restart from its own checkout takes over at
    once.** The lock lives in a lock directory beside the process's lore checkout, with a random
    id written there once, and the operating system releases it when its holder ends. Without it,
    every restart, including each upgrade, would wait 30 minutes before working. With it, a
    restart from the same checkout takes over at once, and a second process from that checkout is
    refused at once. A write the predecessor sent just before it ended can land after the restart
    has read the record, and then the restart's own write is refused. The restart reads the record
    again, finds its own lock directory in it, and takes over, where a refusal with status 78
    would leave the role down. Another checkout has another lock directory and id, so it watches
    as a process on another host does. *Proof:* TLC, `OneProcessPerRoleSameHost.cfg` and
    `negative/NoLock.cfg`.
19. **A displaced process, and a start that cannot reach GitHub, exit with status 1, not 78.** A
    serving or stopped process is displaced when it finds another process's start id in the
    record. #82 keeps 78 for a refusal at start. Status 1 is restarted, and the restart runs the
    startup guard (the lock, the watch and the conditional takeover), which either takes over
    (nobody else did) or refuses (somebody did). *One good option.*
20. **A refused start opens no condition.** #241 recommended one, naming both hosts. A
    condition, in `stuck-conditions`, is a recorded fault that stops a role, a seat or an Igor
    from taking new items, and the refused process is not running to take any; its log
    names both processes' hosts, and #82 leaves the unit failed. *Cheap to reverse.*
21. **A process measures the age of its last landed record write on a clock that counts time the
    host was suspended.** On Linux, `CLOCK_MONOTONIC`, which Node's monotonic timers read, does
    not count a suspend
    ([clock_gettime(2)](https://man7.org/linux/man-pages/man2/clock_gettime.2.html)), which would
    let a host resumed after a long suspend act on an age that is too young. The implementation
    takes the larger of the elapsed monotonic and elapsed wall-clock times. *One good option.*
22. **Two surface failures in a row still stop a cycle, counted in the order runs end.**
    `work-claiming` stops a cycle at two runs in a row that a surface did not answer. Runs now
    end in any order, some after the cycle that claimed them; a run counts toward whichever cycle
    is running when it ends, or, where none is, toward the next one. *One good option.*
23. **On its own host, slot 1 runs as #175's `igor-worker-<role>`; slot `k` of 2 and above as
    `igor-worker-<role>-<k>`.** This is how a local host meets decision 29's guarantees. Workers
    running at once need users of their own to stay out of each other's `/proc` and trees, as
    #175 requires, and #175 builds one user per role from the
    unit's `%i`, which carries no slot number. So the extra users are this change's: the setup
    that creates #175's user also creates `igor-worker-<role>-2` to `-<workers>`, #175's sudoers
    rule names them, each slot's tree and outbox take its own user's group, and the unit gives the
    Igor every slot's group and write access to every slot's home, where #175's unit names only
    `igor-worker-%i`'s. Keeping slot 1 on
    #175's name leaves a one-worker role exactly as #175 builds it, with #175's 20-character
    limit; naming every slot `-<k>` would cut that limit to 18 for every role, one worker or
    many. *Cheap to reverse.*
24. **The six-hour worker ceiling stays.** #179 removed it (its decision 18, Adam's), and #241
    lists that removal among what carries over. This change no longer needs it removed: the
    sweep of slot trees reads no age. The ceiling still bounds the age at which `igor run`'s
    crashed trees are swept, and `igor run` gains nothing here (decision 3), so removing the
    ceiling needs its own change with a sweep for those trees. *Can wait.*
25. **Three neighbouring rules are left to the changes that own them,** since one process per role
    needs none of them:
    - #228 (`probe-claim`) keeps a probe's log row alive while the probe runs. A probe is the one
      item let through to test whether a recurring fault has cleared.
    - #140 (`directed-interaction`) says, in its reply to a person, when a seat's usage limit
      resets.
    - #208 (`lore-pull`) has a serving process read its configuration again at each cycle.

    *Can wait.*
26. **In-force text that contradicts workers running at once is modified; the rest is left
    alone.** `work-claiming`'s *Two runs in a row that the surface failed stop a cycle* and
    `work-discovery`'s *Watermarks reduce reconsideration without governing it* now state
    decisions 14 and 22, since a refinement added beside either would leave contradicting text in
    force. The first one's rule on what a surface answers moves into *A write says what the
    surface recorded*, to keep each requirement under OpenSpec's 500 characters. Two requirements
    that other open changes rewrite get no `MODIFIED` copy, which would have to be kept in step
    with theirs. *The serving record's timings are fixed in code* is an exception to
    `role-config`'s *Timing values are configurable with stated defaults*, which #228 rewrites.
    `task-execution`'s *Igor forwards the termination it is sent*, which #175 rewrites, speaks of
    the one worker in hand, and *A graceful wind-down leaves every running worker running* extends
    it to several. *Cheap to reverse.*
27. **`seat-budget` gets no delta here.** #171, which archives first, removes *A pool is an
    ordered list of seats…* and adds *A role draws on the seat with the most headroom*, and
    spec-check simulates the archive against `main`, where #171's requirement is not yet in
    force, and a `MODIFIED` copy of a requirement not in force fails that simulation. Once #171 is on `main`, this change modifies that requirement to choose among seats
    the process's running workers do not hold (task 6.9). Until then the in-force *first seat in
    that list with headroom* reads as if a busy seat were chosen; role-process's seat rule governs.
    *Can wait.*
28. **Where `workers` is 2 or more, a role whose `igor-worker-<role>-<workers>` would pass 32
    characters is refused when `igor serve` starts.** Linux refuses to create such a user, so
    without this check the first item given to a slot with too long a name would fail after it was
    claimed. #175's check, a role name of at most 20 characters, stays for every role; this one is
    stricter only for several workers. `igor-worker-` takes 12 characters and `-<k>` two or more,
    so a role name may have at most 18 characters for up to 9 workers, and 17 for 10 to 99. *One
    good option.*
29. **What Igor guarantees about a worker is stated as properties, not as Linux users.** #175's
    *The worker runs as a separate, unprivileged user* already keeps a worker from the Igor's
    credentials and from another role's worker; *Every worker is kept apart and can be ended*
    extends it to every other worker of the same role, and requires that Igor can end the
    worker's run and everything it started.
    The worker users, their groups, the unit's paths, the takeover kill and the tree removals are
    how a process meets those on its own host, and each requirement for them is scoped to workers
    on the process's host. Igor intends to run workers as cloud Claude Code sessions, with
    `igor serve` as the coordinator, so that one process can run more workers than a host could.
    That cannot be built yet: the documented sessions give a caller no way to see their status,
    learn they finished, or stop them (#244). Requirements tied to Linux users would have to
    be rewritten for it; requirements stated as properties need only a new way of meeting them.
    Because workers may later run off the host, `workers` limits how many items a role works at
    once, not how many a host can hold. *Cheap to reverse.*

30. **A process that cannot rewrite its record for 20 minutes stops its workers and stays up, and
    serves again through its record** (Adam's,
    [2026-12-24](https://github.com/adamstallard/igor/blob/questions/questions/2026-12-24-in-igor-242-when-github-refuses-the-app-e1495c.md)).
    Exiting would restart it in a loop for as long as GitHub refuses the App's credential, where
    `surface-adapter`'s *A credential refused mid-run stops new work and recovers* and #82's *An
    open condition never ends a running service* both have it stay up. The rest is this change's:
    - The stopped process keeps its lock and its start id, and reads the record every 5 minutes.
      If the record still names its start id, no other process has served since, so it takes the
      role back with one record write and no watch, as a restart from its own checkout does. If
      the write is refused because another commit landed first, the process reads the record again
      at once, up to four times (decision 16). If the read or the write fails for any other
      reason, such as a refused credential, it reads the record again 5 minutes later. What the
      process does next depends only on its latest read.
    - If the record names another start id, or is gone, it exits with status 1 and its supervisor
      starts it again: the start's own checks then refuse it, or have it watch. Watching inside
      the stopped process would build the startup guard twice.
    - Where a process that was asked to stop has to stop its workers for an unwritten record, it
      exits instead of staying up. A stopped process exits as soon as it is asked to stop. Staying
      up is for serving again, which a process asked to stop must not do. The model has both exits
      as a crash of a stopped process. *One good option.*
    - A person learns that the workers are stopped from the line each cycle already logs when it
      takes no work: the one naming the refused identity, or the one giving a failed cycle's
      error. A refused credential also opens its condition, as `stuck-conditions` has it.

    *Proof:* TLC, `OneProcessPerRoleServesAgain.cfg` and `negative/UncheckedRetake.cfg`.

31. **A takeover also recovers an item a person labelled, once the Igor had claimed it.**
    Otherwise a crash leaves the item labelled, with nobody working it and nothing said, which
    `graceful-handoff`'s *An Igor never goes silent on a claimed item* forbids. The label's author
    alone cannot tell such an item from a hand-over nobody has taken up, so the process also reads
    the Igor's claim message.
    - A finished run needs no check of its own: its release takes the label off, and a label added
      later is newer than the claim message.
    - A claim message for a catch-up does not count. It answers no hand-over. A pull request left
      half caught up is not lost either, since any cycle finds one that no longer merges, whatever
      the item's label.
    - The takeover puts such an item through the checks an ordinary cycle makes of an item it finds
      by search, triage included, or through a catch-up's where the Igor's pull request is open. It
      calls the same checks, so one that another capability adds holds at a takeover too, and
      `role-process` states only what a takeover does differently.
    - The model's steps and properties need no change. Its `labelled` is the set of items the role
      has claimed and not yet finished or given back, however a process recognises them. Giving a
      claim back takes the item out of that set even where a person's label stays on. A process
      that ends with adopted items waiting leaves them in it for the next one.

## What the model proves

`model/OneProcessPerRole.tla` models the processes that may be started for one role: the lock, the
serving record, the watch, the conditional takeover, the record writes, the stand-down, a stopped
process taking over again, adoption, crashes, restarts, a pause, a lost record, a deleted state
branch, other commits on that branch at any time, and writes that fail, land late or never land.
Each process counts ticks itself, with counters that stop at the watch and stand-down bounds, so
the state space is finite without a time horizon. A running process's timer firing is urgent: time
does not advance past a firing that is due. A paused process does nothing while its counters still
advance. The workers inside one process are not modelled.

| Property | Requirement it proves |
| --- | --- |
| `OneProcessWorks` | *One process serves a role at a time* |
| `EveryClaimAccountedFor` | *A process that takes over adopts or gives back every claim of its role* |
| `StoppedServesAgain` | the takeover that *A stopped process serves again only through its record* requires: once GitHub answers, a stopped process serves again, unless it crashes, another process took over, or the record is gone |

Every configuration has two processes and two items, except that
`OneProcessPerRoleServesAgain.cfg` has one item. Only that configuration checks
`StoppedServesAgain`, which assumes that GitHub in the end answers and that other commits do not
refuse every try for ever. A tick is 5 minutes: a record write every tick, a stand-down at 4 ticks
(20 minutes) and a watch of 6 (30). Poll intervals are 2 ticks (10 minutes) unless a configuration
says otherwise. TLC 2.19 (tla2tools v1.7.4) ran each with no error found:

| Configuration | What it covers | Distinct states |
| --- | --- | --- |
| `OneProcessPerRole.cfg` | p1 serves on h1, p2 may start on h2; one pause; 3 starts, counting p1's | 1,686,380 |
| `OneProcessPerRoleLostRecord.cfg` | the same, with a lost record instead of a pause | 1,261,655 |
| `OneProcessPerRoleSameHost.cfg` | p1 serves, p2 may start from the same checkout; a pause | 126,588 |
| `OneProcessPerRoleFirstStart.cfg` | no record; both may start at once, on two hosts; a pause | 5,074,257 |
| `OneProcessPerRoleStale.cfg` | a crash on h1 left the record and claims; a pause | 5,493,721 |
| `OneProcessPerRoleSlowPollLost.cfg` | p1 polls every 30 minutes, p2 every 10; a lost record | 2,452,302 |
| `OneProcessPerRoleMidPollLost.cfg` | p1 polls every 15 minutes, p2 every 10; a lost record | 1,471,188 |
| `OneProcessPerRoleSlowPollPause.cfg` | p1 polls every 30 minutes, p2 every 10; a pause | 3,189,381 |
| `OneProcessPerRoleAllFaults.cfg` | two hosts; a pause and a lost record; 4 starts | 31,472,619 |
| `OneProcessPerRoleFirstStartLost.cfg` | no record; both may start at once, on two hosts; a lost record | 3,697,560 |
| `OneProcessPerRoleTwoLosses.cfg` | p1 serves on h1, p2 may start on h2; the record lost twice | 2,771,996 |
| `OneProcessPerRoleServesAgain.cfg` | p1 serves on h1, p2 may start once on h2; also checks `StoppedServesAgain` | 16,840 |

On a laptop, `OneProcessPerRoleAllFaults.cfg` takes seven minutes and each other one about a
minute or less. Each negative configuration removes or changes one guard, and TLC finds a
violation in it:

| Negative configuration | Guard removed | Violates |
| --- | --- | --- |
| `NoLock.cfg` | the role's lock, while a restart from the same checkout still takes over without watching | `OneProcessWorks` |
| `FileWriteTwoCreations.cfg` | writes conditional on the branch, replaced by writes conditional on the record's file; one loss of the record, no restart | `OneProcessWorks` |
| `FileWriteTwoLosses.cfg` | the same replacement; two losses of the record and a restart | `OneProcessWorks` |
| `NoWatch.cfg` | the watch | `OneProcessWorks` |
| `NoConditionalWrites.cfg` | conditional record writes | `OneProcessWorks` |
| `NoStandDownTimer.cfg` | the stand-down | `OneProcessWorks` |
| `LateStandDown.cfg` | the margin: stand-down at 30 minutes, equal to the watch | `OneProcessWorks` |
| `UncheckedRetake.cfg` | the stopped process's read of the record: it serves again without reading or writing the record | `OneProcessWorks` |
| `NeverRetakes.cfg` | the retry: a stopped process never tries to take over again | `StoppedServesAgain` |
| `NoAdoption.cfg` | adoption at takeover | `EveryClaimAccountedFor` |
| `rejected/SlowPollLost.cfg` | the fixed timing, replaced by `IntervalTimed.tla`'s; intervals 3 times apart | `OneProcessWorks` |
| `rejected/MidPollLost.cfg` | the fixed timing, replaced by `IntervalTimed.tla`'s; intervals 1.5 times apart | `OneProcessWorks` |

**What the model assumes:**
- A process's poll interval spaces only the claims its cycles make. The record's timing reads
  no poll interval, in the model as in the spec.
- A resumed process's overdue timer runs before anything else it does. When a suspended host
  resumes, the workers resume at the same moment as the process, but a worker changes only its own
  tree, because the serving process, not the worker, publishes; and that process checks the age
  before each claim, publication, post or write to the state branch.
- The lock directory is on a local filesystem, where the operating system's lock is exclusive, and
  its id is unique to it. The model does not cover a copied directory. One made by cloning a VM or
  restoring a volume keeps the id, but its lock is a separate operating-system lock that the
  original's holder does not hold. A process using the copy takes over at once beside a live one
  (*Risks*); nothing in the spec compares the record's host name to rule that out.
- A paused process's workers do nothing. When only `igor serve` is paused, as by SIGSTOP, its
  workers, each in a process group of its own, keep running. A process on another host then
  takes over after its watch and works their items again while they still spend seats, since
  its takeover kill reaches only its own host. The model does not check this case; *Risks*
  lists it.
- A write's age is counted from when it was sent, so a write that lands late makes its process
  stand down sooner, never later; *A serving process that cannot rewrite its record stops its
  workers* says so.
- A write a process stopped waiting for can still land while no other commit has landed on the
  state branch since the process read it. The record is lost when a commit removes its file or the
  whole branch is deleted; the branch is then created again with no record. The model does not set
  the branch back to an earlier commit (*Risks*).
- In the model, a crash ends a process's workers with it. Under systemd this is so: a worker dies
  with the unit, even when it was started through `sudo` (#175's measurement 6.15). Under Compose
  workers are expected to die with the container. A hand-run process killed with SIGKILL leaves
  them running, and *A process that takes over ends its predecessor's surviving workers* ends them
  after the takeover write and before the process removes a tree or starts a worker.

## Risks / Trade-offs

- **A restart from another checkout or host, and a role's first start, wait 30 minutes before
  working.** A restart from the same checkout does not wait.
- **A GitHub outage of 20 minutes ends every running worker's run**, whatever the poll interval.
  The process stays up, and once GitHub answers, unless another process has taken over, it takes
  over again, adopts the claims and works them again, so the seats pay twice for the same work.
  That is the price of never letting a process work after it may have been replaced.
- **An upgrade or a crash interrupts all N workers together**, and the process taking over works
  again each item without a pull request (#241's accepted costs).
- **Two open pull requests modify requirements this change also modifies.** The changes that
  #106 and #173 carry are archived after this change, and archiving a `MODIFIED` requirement
  replaces the requirement's whole text. So each of those two changes must write its copy of such
  a requirement as this change's text with its own edit made to it:

  - #106 (`role-keyed-watermark`) modifies *Watermarks reduce reconsideration without governing
    it*.
  - #173 (`pre-worker-breaker`) modifies *Two runs in a row that the surface failed stop a cycle*.
    It also modifies *A claim that cannot be kept is given back, out loud*, which this change does
    not.

  #140 (`directed-interaction`), #257 (`mention-work`) and #150 (`follow-the-two-gate-workflow`)
  modify none of the requirements that this change modifies, so they have no copy to keep in step
  with it.
- **This change is archived after the changes in #141, #171, #175 and #290, and once #220's code is
  on `main`.** It is built on #290, which adds the `updateState` that task 6.7 uses. The scenario *A
  label is left after a close nobody answered* cites #141's rule on a closed pull request. Tasks 5.4
  and 6.13 need #220's visibility guard, which lets go of an item whose repository is less visible
  than the lore store unless a run of the Igor is active on it. The `seat-budget` delta waits for
  #171 (decision 27). Task 6.12 lists the nineteen of #175's requirements that are written for the
  role's one worker user. Once #175 is on `main`, this change adds `MODIFIED` copies of them that
  cover every slot user. The two changes agree on where a worker may run: each states properties
  that any worker must meet, and requires worker users only for workers on the process's host.
- **A hand-run `igor serve` killed with SIGKILL leaves its workers running.** Each worker is in a
  process group of its own; under systemd they die with the unit, and under Compose they are
  expected to die with the container, but by hand they survive. The process that takes over kills
  them (task 2.5). Without that, the restart's fast takeover would remove their trees while they
  went on spending seats.
- **A paused `igor serve`'s workers can run beside a process on another host that took over**, each working the same item, until they end (*What the model assumes*).
- **An `igor run` worker can write the lock directory.** It runs as the Igor's own user, not as a
  worker user, so *A starting process first takes its role's lock* does not keep it out. By
  changing the directory's id it could make a restart watch for 30 minutes, and keep that restart
  from removing its predecessor's trees, which would then wait for the age-based sweep. Such a
  worker could also replace the lock itself, if the lock is a file, and leave the id. A second
  process from the same checkout could then lock the new file and take over without watching,
  beside the live one, until the live one's next write. Decision 3 accepts these risks, since
  `igor run` is a dev tool.
- **The takeover kill is by worker user, not by process group.** It reaches every process of the
  role's slot worker users on the host, including the workers of a paused process from another
  checkout on the same host, which is the intent: that process has been replaced. A process group
  kill would miss commands Claude Code starts in new sessions, as #175 measured. The kill at
  shutdown is the one *Igor forwards the termination it is sent* makes, which #175 extends to
  every process of the worker user.

- **A refused App credential stops, after 20 minutes, the workers of the process that acts as that
  App,** since GitHub then refuses every write the process makes to the state branch. The process
  stays up, claims nothing, and, once GitHub issues the App a token again, takes over again unless
  another process has (decision 30).
- **A crash just after a handoff can have the item worked again before anybody answers.** The Igor
  posts the handoff, removes its label, and only then records the deferral in `deferred.json`. The
  deferral gate learns of a handoff only from that file, not from the comment on the item, and
  neither #290 nor #141 changes that. So where the process crashes before it records the deferral,
  the next process may work the item: as a left claim where the label is still on, and as an item
  its search finds where the label is already off. This is accepted, because it is rare and a person
  who sees a new claim follow the handoff can say stop.
- **A copied lock directory lets two processes serve for up to 5 minutes,** until the process
  already serving makes its next write and finds itself displaced. A cloned VM or a restored
  volume keeps the directory's id, so a process using the copy takes over without watching (*What
  the model assumes*).
- **Setting the state branch back to an earlier commit can let two processes serve,** until the
  one already serving makes its next record write, normally within 5 minutes. Nothing in Igor does
  this; a person can, with a force-push or by restoring the deleted branch. TLC found this in a
  copy of the model changed to set the branch back; that copy is not kept. For example, A serves
  on one host and crashes, and B on another host takes over. A person sets the branch back to a
  commit whose record is A's. A is started again, finds its own lock directory in the record, and
  takes over without watching, while B still works. Deleting the branch does not have this effect:
  a new branch holds no record, so a starting process watches.

## Open Questions

Two facts the design relies on are unmeasured, each with a task that measures it before the code
depends on it:

- whether the clock behind the age check counts a suspend (task 2.3, decision 21);
- whether the lock is exclusive on a bind mount and on Docker Desktop's file sharing (task 2.4).
