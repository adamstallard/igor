## Purpose

Keep each running `igor serve` process on its organization's current lore repository with no
person pulling or restarting on the server. Each process fetches the lore repository on a timer
of its own, as its role's GitHub App, and at each cycle start reads its whole configuration from
one fetched commit. A commit that passes the startup checks applies for that cycle; one that fails
them is refused, and the process keeps the last commit that passed. A removed seat file applies at
once, and when Igor applies a change to a seat's file it tells the seat's owner, except in the cases this capability's seat-notice requirements exclude.

Terms used throughout: the *lore checkout* is the server's shared git working tree holding the
`igor.config.yaml` that `igor serve` loads, whether found by searching up from its working
directory or given as a path. The *lore repository* is the
GitHub repository that the branch checked out in the lore checkout tracks, and the lore checkout's *branch* is the branch it tracks in that repository. A
*fetch* downloads that branch's new commits. A *lore read* is a process loading, from one commit,
its configuration, role files, seat files and lore entries. One commit holds them all:
`destination`, the `igor.config.yaml` key giving the path of the checkout that holds roles, seats
and lore entries, is always the root of the lore checkout, as `lore-store`'s *The lore destination
is configured and bounded* requires. A *pull* is a fetch and the lore read that follows it. The *configuration in
force* is the one the process's last passing lore read loaded, without any seat whose file a commit fetched since then deletes or lacks; the requirement *A
removed seat stays out until a passing read holds it* says how long such a seat stays out. The *startup checks* are the checks a commit must pass to be applied, listed in *The startup checks are the checks a lore
read makes*. A cycle start is a *local fault* where
its lore read fails for a local reason, as *A read failed by git or the filesystem refuses no
commit* defines that, or where the process's own working tree cannot be made to match the applied commit
again after a read that was refused or failed. The *state branch* is the branch of the lore repository that holds Igor's
records, such as the execution log and the records of seat notices. One process serves a role at a time, as `role-process` requires,
so *the process* below is the one `igor serve` process of its role.

## ADDED Requirements

### Requirement: `igor serve` fetches its lore repository each poll interval

An `igor serve` process SHALL fetch once per its role's poll interval in the configuration in
force, or once per the interval `igor serve --poll` gives where that option is set, on a timer of its own, apart from its cycle, its workers and the timer on which it rewrites its
serving record, the record `role-process` has a serving process keep.

#### Scenario: A merged change is fetched without a person

- **WHEN** a person merges a change to the lore repository while `igor serve` runs
- **THEN** within one poll interval the process has fetched the commit, with no pull or restart
  on the server

#### Scenario: A fetch runs while a worker does

- **WHEN** a worker has been running for longer than a poll interval
- **THEN** the process has fetched at least once while the worker ran

#### Scenario: A slow fetch does not delay the serving record

- **WHEN** a fetch is still running when the serving record is due to be rewritten, as
  `role-process`'s *A serving process rewrites its serving record every 5 minutes* requires
- **THEN** the record is rewritten on time

#### Scenario: A lengthened poll interval spaces the fetches out

- **WHEN** a process started on the 10-minute poll interval applies a commit that sets 30 minutes
- **THEN** each later fetch starts 30 minutes after the start of the fetch before it

#### Scenario: A `--poll` override spaces the fetches whatever a commit sets

- **WHEN** a process started with `--poll 5`, which sets 5 minutes, applies a commit that sets a 30-minute poll interval
- **THEN** each later fetch still starts 5 minutes after the start of the fetch before it

### Requirement: Each process keeps a fetched ref and an applied ref

Each process SHALL keep two refs of its own in the lore checkout, named by its role, that survive a
restart: the *fetched* ref, which each fetch moves, and the *applied* ref, which
a passing lore read moves to the commit it read.

#### Scenario: The refs survive a restart

- **WHEN** the `backend` process restarts
- **THEN** its fetched ref and its applied ref name the commits they named before it stopped

#### Scenario: Two roles may apply different commits for a while

- **WHEN** the `backend` and `frontend` processes share a lore checkout, both have fetched a new
  commit that passes, and only the `backend` process has started a cycle since
- **THEN** the `backend` process's applied ref names the new commit, and its cycle runs on it
- **AND** the `frontend` process's applied ref still names the old commit, on which it keeps
  running until its own next cycle start

### Requirement: A failed first fetch falls back to the remote-tracking ref

A process with no fetched ref whose first fetch fails SHALL set its fetched ref to the commit that
the lore checkout's remote-tracking ref for its branch's upstream names, with no network call.

#### Scenario: A first fetch that fails falls back to the remote-tracking ref

- **WHEN** a process with no fetched ref starts and its first fetch fails
- **THEN** its fetched ref names the commit the lore checkout's remote-tracking ref names, and
  no network call made it

### Requirement: A process writes to the checkout only under its role's lock

A starting `igor serve` process SHALL fetch, move either of its refs, and create or change its
working tree only once it holds its role's lock (`role-process`: *A starting process first takes
its role's lock*), because a second process of the role started from the
same lore checkout would write the same refs and working tree.

#### Scenario: A second process from the same checkout changes nothing

- **WHEN** a person runs `igor serve backend` in the lore checkout that a running `backend`
  process already uses
- **THEN** the second process exits without fetching, moving a ref or changing a working tree

### Requirement: A fetch acts as the App and moves only its own fetched ref

A fetch SHALL name the repository's `https://github.com/<owner>/<repo>` URL, act as the role's
GitHub App, read no system-wide or per-user git configuration and none that the process's
environment carries, run no git hook, recurse into no submodule, move only the process's own
fetched ref, and change no file in any working tree.

#### Scenario: A fetch acts as the App, runs no hook and touches only its own fetched ref

- **WHEN** the process fetches the lore repository
- **THEN** git authenticates with the App's token for that one command, reads no system-wide or
  per-user git configuration, and runs no hook
- **AND** only the process's fetched ref has moved, no git config holds a credential, and no file in
  any working tree has changed

#### Scenario: A fetch does not recurse into submodules

- **WHEN** the lore repository's branch adds a submodule
- **THEN** the fetch brings no commit of the submodule's repository

#### Scenario: Git configuration in the environment does not reach the fetch

- **WHEN** `igor serve` is started with `GIT_CONFIG_COUNT=1`, `GIT_CONFIG_KEY_0=http.extraHeader`
  and a `GIT_CONFIG_VALUE_0` in its environment
- **THEN** the fetch sends no such header

### Requirement: A fetch still running when the next is due is ended

A fetch still running when the next is due SHALL be ended and count as failed. While no
configuration is in force, as before a start's first lore read, a fetch SHALL be ended once it
has run for the interval `--poll` gives, or, where that option is not set, for the default poll
interval, which a role has when its file sets no interval.

#### Scenario: A hung fetch is ended when the next is due

- **WHEN** a fetch is still running one poll interval after it started
- **THEN** the process ends it, counts it as failed, and starts the next fetch

#### Scenario: A hung fetch at start is ended

- **WHEN** the fetch a starting process makes before its first lore read gets no answer
- **THEN** the process ends it after the interval `--poll` gives, or else the default poll interval, and counts it as failed, and the
  start goes on to its first lore read

### Requirement: A failed fetch opens no condition

A fetch that fails, for any reason, SHALL open no condition. The one exception is GitHub refusing the
App's credential, which SHALL open that credential's condition as `stuck-conditions` says. A failed
fetch SHALL leave the fetched ref where it was, and the process SHALL fetch again when the next fetch
is due. Each cycle report made after a failed fetch, until a fetch succeeds, SHALL say how long ago the process's last successful fetch
was, or "none since start" where none has succeeded.

#### Scenario: A failed fetch keeps the process on the commit it has

- **WHEN** fetches fail because GitHub does not answer, for three poll intervals
- **THEN** the process keeps applying the commit it applied before, opens no condition, and each
  cycle report until a fetch succeeds says when its last fetch succeeded, or "none since start"

#### Scenario: An App credential refused at a fetch opens its condition

- **WHEN** a fetch fails because GitHub refuses the App's credential
- **THEN** the condition on that credential opens, as after any other GitHub call refused for the
  same reason, and no other condition opens

#### Scenario: A commit fetched before a failed fetch is still applied

- **WHEN** one fetch brings a commit that passes, and the next fetch fails before a cycle starts
- **THEN** the next cycle start applies that commit

### Requirement: `igor serve` refuses an upstream not on GitHub over HTTPS

`igor serve` SHALL refuse to start where the lore checkout has no branch checked out, its branch
has no upstream, that upstream's remote is not `origin` (the remote Igor takes the state branch's repository
from), or the remote's URL is not an `https://github.com/` URL free of credentials. Each refusal names the checkout and what is wrong.

#### Scenario: A checkout whose upstream is not GitHub over HTTPS refuses the start

- **WHEN** `igor serve` starts in a lore checkout whose branch has no upstream, or whose upstream's
  remote is `git@github.com:acme/lore.git`
- **THEN** it refuses to start, naming the checkout and what is wrong

#### Scenario: A detached checkout refuses the start

- **WHEN** `igor serve` starts in a lore checkout with no branch checked out
- **THEN** it refuses to start, naming the checkout and what is wrong

#### Scenario: A remote URL that carries a credential refuses the start

- **WHEN** `igor serve` starts in a lore checkout whose upstream's remote URL is
  `https://x-access-token:TOKEN@github.com/acme/lore.git`
- **THEN** it refuses to start, naming the checkout and what is wrong, and not the credential

#### Scenario: An upstream on a remote other than `origin` refuses the start

- **WHEN** `igor serve` starts in a lore checkout whose branch tracks a branch of a remote named
  `mirror`, whatever repository `mirror` names
- **THEN** it refuses to start, naming the checkout and what is wrong


### Requirement: Git config that reroutes a fetch refuses the start

`igor serve` SHALL refuse to start where the lore checkout's git configuration sets a *routing
key*: any key under `url.`, `http.`, `credential.`, `filter.`, `include.`, `includeIf.` or
`submodule.`, or `core.fsmonitor`, `core.sshCommand`, `core.gitProxy`, `core.askPass`,
`core.alternateRefsCommand`, `extensions.worktreeConfig` or `extensions.partialClone`.

#### Scenario: A checkout that would route around the App refuses the start

- **WHEN** `igor serve` starts in a lore checkout whose config sets `url.<base>.insteadOf` or
  `http.extraHeader`
- **THEN** it refuses to start, naming the checkout and the key

### Requirement: A routing key is named by its section and last part only

A refusal over a routing key SHALL name the checkout and the key. Wherever this capability names a
routing key, in a refusal or a cycle report, it SHALL give the key's section and last part only, because the middle part of a `url.` key can hold a credential.

#### Scenario: A URL rewrite's base is not printed

- **WHEN** a refusal or a cycle report names the key `url.https://alice:secret@github.com/.insteadOf`
- **THEN** it prints `url.*.insteadOf`, and `secret` appears nowhere in the output

### Requirement: While a routing key is set the process starts no git command

The process SHALL check the lore checkout's git configuration again before each git command it runs
in the checkout, and while a routing key is set there it SHALL run none in it: a fetch due then
counts as failed, a lore read due then fails for a local reason (see *A read failed by git or the
filesystem refuses no commit*), and each cycle report names the key.

#### Scenario: A key added to the checkout's config while the process runs is not used

- **WHEN** someone adds `http.extraHeader` to the lore checkout's `.git/config` while `igor serve`
  runs
- **THEN** the process runs no further fetch or checkout there, and each cycle report names the
  key
- **AND** the lore read at each cycle start fails for a local reason, and the third such failure in
  a row opens `lore:read:<role>`, as *Three git or disk faults in a row open `lore:read:<role>`*
  says

### Requirement: A process applies one lore commit at a time, whole

An `igor serve` process SHALL make each lore read from one commit, in a working tree of its own
named by its role and detached at that commit, never in the lore checkout's own working tree, and
SHALL create, repair and update that working tree with no git hook run and no system-wide or
per-user git configuration read. Each cycle report SHALL name the commit applied.

#### Scenario: A seat file being rewritten in the shared checkout is not read as removed

- **WHEN** a person checks out a commit in the lore checkout that rewrites `seats/bob.yaml`, while
  a process makes a lore read
- **THEN** the process reads `seats/bob.yaml` whole, from the commit it applies
- **AND** no worker using `bob` is killed

#### Scenario: A hook in the checkout does not run when the working tree is updated

- **WHEN** the lore checkout's `.git/hooks/post-checkout` exists and is executable, and the
  process creates its working tree and checks out a new commit in it
- **THEN** the hook does not run

#### Scenario: A filter in the server's git configuration does not run

- **WHEN** the system-wide or the service user's git configuration sets a command as
  `filter.lfs.smudge`, and the lore repository's `.gitattributes` gives `seats/bob.yaml` the
  attribute `filter=lfs`
- **THEN** updating the working tree does not run the command, and `seats/bob.yaml` there holds
  the bytes the commit holds

#### Scenario: Each cycle report names the commit applied

- **WHEN** a cycle report is written
- **THEN** it names the lore commit the process applied during that cycle

### Requirement: A lore read's working tree matches its commit exactly

Before each cycle start's read the process SHALL make its working tree match the commit exactly,
and where that read is refused or fails for a local reason SHALL make it match the applied commit
again before the cycle runs.

#### Scenario: A change written into a process's working tree is discarded

- **WHEN** something other than the process's lore read, such as an operator's edit by hand,
  writes a longer `commands` list into `roles/backend.yaml` in the `backend` process's working tree, or adds
  a file there
- **THEN** the next lore read discards the change and removes the added file, and reads the role
  file as the commit holds it

### Requirement: A file read during a cycle is read at the applied commit

Between cycle starts the working tree SHALL hold the commit the cycle applies, and a read of one
file during the cycle SHALL read that file in the working tree, without checking out another
commit. The one exception is a working tree that cannot be made to match that commit, which *A stuck working tree keeps the last passing read in force* covers.

#### Scenario: A refused commit does not reach the cycle's lore entries

- **WHEN** a cycle start's read of a fetched commit is refused, and the cycle then works an item
- **THEN** the lore entries injected for that item, and any seat file the cycle reads again, are
  read from the commit the applied ref names

### Requirement: A configured path resolves as in the lore checkout

A relative path in `igor.config.yaml` SHALL resolve against the directory holding
`igor.config.yaml` in the lore checkout. A result inside the lore checkout SHALL be read in the
process's working tree, and one outside it at the resolved path.

#### Scenario: A key file beside the checkout is still found

- **WHEN** `igor.config.yaml` names `seatKey: ../seat.key`
- **THEN** the process reads the key from beside the lore checkout, not beside its own working
  tree

#### Scenario: A path inside the checkout is read from the working tree

- **WHEN** `igor.config.yaml` sets `destination: .`, which resolves to the lore checkout's root,
  and `roles/backend.yaml` in the lore checkout was edited by hand
- **THEN** the process reads `roles/backend.yaml` as its applied commit holds it, from its own
  working tree, and not the edited file

#### Scenario: A `seatKey` path that fails its probe refuses no commit

- **WHEN** a commit that passes the startup checks changes `seatKey` to a path that fails the
  probe of `task-execution`'s *A seat key path a lore pull brings is probed before it is read*
- **THEN** the commit is applied and `lore:config:<role>` does not open, and the Igor keeps the
  key it holds, as that requirement says

### Requirement: The key file is read at start and when its path changes

An `igor serve` process SHALL read the key file only at its start and where a commit it applies
changes `seatKey` to a path that passes the probe of `task-execution`'s *A seat key path a lore
pull brings is probed before it is read*, since only at those times does Igor check that the
worker cannot read the file. It SHALL read such a commit's key before it decrypts that commit's
seat files. At any other time it SHALL decrypt seat files with the key it already holds.

#### Scenario: A key rotated in one commit decrypts that commit's seats

- **WHEN** a commit that passes the startup checks changes `seatKey` to a path that passes the
  probe, and encrypts `seats/bob.yaml` for the key at that path
- **THEN** the lore read that applies the commit decrypts `seats/bob.yaml` with the new key, and
  `seat:bob:decrypt` does not open

#### Scenario: A key file replaced at the same path waits for a restart

- **WHEN** `seat-budget`'s condition `seat:bob:decrypt` is open because the file `seatKey` names
  held the wrong key when the process started, and the operator puts the right key in that file
  while the process runs
- **THEN** the process does not read the file again, and `seat:bob:decrypt` stays open at each
  later cycle start of that process
- **AND** once the operator restarts the process, it reads the right key, and its first lore read
  that decrypts `seats/bob.yaml` clears `seat:bob:decrypt`

### Requirement: A stuck working tree keeps the last passing read in force

The process SHALL keep in memory everything its last passing lore read loaded. Where
its working tree cannot be made to match the applied commit, the cycle SHALL run on what memory
holds, taking each file it reads, a seat file's re-read included, from memory and not from the working tree.

#### Scenario: A working tree that cannot match the applied commit keeps the process working

- **WHEN** the `backend` process's read is refused, and making its working tree match the applied
  commit then fails
- **THEN** the cycle runs on the configuration and lore entries of the last passing read, held in
  memory, and reads nothing from the working tree

### Requirement: A stuck working tree is tried again at each cycle start

While its working tree does not match the applied commit, the process SHALL try again at each
cycle start to make it match, and once it matches SHALL go back to reading the cycle's files in the working
tree, not from memory.

#### Scenario: A working tree that matches again is read again

- **WHEN** the `backend` process's working tree could not be made to match the applied commit at
  one cycle start, and can be at the next
- **THEN** the next cycle start makes it match, and that cycle reads its files in the working
  tree

### Requirement: `igor serve` starts on the newest commit that passes

At start the process SHALL fetch, then make its first lore read from the commit its fetched ref
names, the newest it has, falling back as *A start falls back to the applied commit* says.

#### Scenario: A start reads the commit its fetch brought

- **WHEN** a process restarts after two commits landed on the lore branch while it was down
- **THEN** its first cycle runs on the newer of the two, where that commit passes the startup
  checks

### Requirement: An App check GitHub does not complete refuses no commit

Where a startup check cannot finish because GitHub did not answer it, or refused the App's
credential, the lore read neither passes nor is refused. At a cycle start the process SHALL stay
on the commit it applied, open no condition for the read and read again at the next cycle start.

#### Scenario: GitHub not answering at a cycle start refuses no commit

- **WHEN** GitHub does not answer the App check during a cycle start's lore read
- **THEN** the process runs that cycle on the commit it applied, and opens no condition

#### Scenario: A refused credential at a cycle start refuses no commit

- **WHEN** GitHub refuses the App's credential during a cycle start's lore read
- **THEN** the process runs on the commit it applied, and opens no `lore:config:<role>`
- **AND** it takes no new item until Igor can mint an App token again, as the scenario *A credential refused mid-run stops new work and
  recovers* of `surface-adapter`'s *An Igor that cannot act as its App does not start* says

### Requirement: A start ended by an outage does not fall back

Where `stuck-conditions`' *A start failed by an outage or a refused credential exits 1* ends a
start because GitHub did not complete a startup check, the process SHALL exit without
trying the applied commit, because GitHub would not complete that commit's check either.

#### Scenario: A start GitHub does not answer exits 1, with no fallback

- **WHEN** a process that has an applied ref starts while GitHub does not answer the App check
- **THEN** it exits with status 1, which the supervisor restarts, and does not start on its
  applied commit

### Requirement: A start falls back to the applied commit

Where the fetched commit fails the startup checks at start and the applied commit passes them,
the process SHALL start on the applied commit, and the refused read opens `lore:config:<role>`
where it is not open, once the process serves its role. Where the process has no applied ref, or the
applied commit fails too, the process SHALL refuse to start.

#### Scenario: A restart after a bad commit landed starts on the last good one

- **WHEN** a process that has an applied ref restarts, and the newest commit it fetches deletes
  `roles/backend.yaml`
- **THEN** it starts on the commit its applied ref names, with `lore:config:backend` open
- **AND** it does not exit

#### Scenario: A start that falls back does not exit with status 78

- **WHEN** the fetched commit fails a startup check at start, and the applied commit passes every
  startup check
- **THEN** the process starts on the applied commit
- **AND** the fetched commit's failure does not end the start with status 78, since `stuck-conditions`'
  *A process that refuses to start exits with status 78* covers only a start that is refused

#### Scenario: A first start on a failing commit is refused

- **WHEN** a process with no applied ref starts, and the commit it fetches fails the startup
  checks, as when one of its configuration files fails validation
- **THEN** it refuses to start

#### Scenario: A restart whose applied commit no longer passes is refused

- **WHEN** a process restarts after an Igor upgrade, and both its fetched commit and its applied
  commit fail the startup checks
- **THEN** it refuses to start, naming both commits

### Requirement: A start judges the applied commit with every seat it holds

At start the applied commit SHALL be judged as it stands, with every seat file it holds, including
a seat that a later commit removed. The removal takes no part in the checks; it keeps the seat out
of use, as *A seat removal holds across a restart* says.

#### Scenario: A removal does not make the applied commit fail

- **WHEN** a process restarts, the commit it fetches fails the startup checks and deletes
  `seats/bob.yaml`, and the applied commit holds seats `bob` and `carol`
- **THEN** the process starts on the applied commit, judged with `bob`'s file, and gives seat
  `bob` to no worker

### Requirement: A process records nothing until it serves its role

Until a starting process has taken over its role, as `role-process`'s *A process takes over its
role with one conditional write* has it do, it SHALL NOT open or clear any condition, move its
applied ref, post a seat notice or create a notice record, because it may yet stand aside for
another server's process of the role.

#### Scenario: A process that stands aside has written nothing

- **WHEN** a `backend` process starts on a second server, its first lore read refuses a commit,
  and it then finds another server's process serving `backend` and never takes over
- **THEN** it has opened no `lore:config:backend`, posted no seat notice and created no notice
  record

#### Scenario: A process that stands aside opens no seat condition

- **WHEN** a `backend` process on a second server cannot decrypt `seats/bob.yaml` at its first
  lore read, and never takes over because another server's process serves `backend`
- **THEN** it has not opened `seat:bob:decrypt`

### Requirement: A process that starts serving writes what it held back

A process's first cycle start as the serving process of its role SHALL write, in the order
they arose, every condition opening or clearing, seat notice, notice record and move of its applied
ref that it held back since it started.

#### Scenario: A refusal at start is recorded once the process serves

- **WHEN** a starting process's first lore read refuses a commit, the process starts on its
  applied commit, and it then takes over its role
- **THEN** its first cycle start as the serving process opens `lore:config:<role>`, naming the
  refused commit

#### Scenario: A process that dies before it serves loses no seat notice

- **WHEN** a starting process's first lore read passes a commit that changes `seats/bob.yaml`, and
  the process crashes before it takes over its role
- **THEN** the applied ref still names the commit before that change, and the next process of the
  role that starts from the same checkout and serves posts the notice of the change

### Requirement: A stopped process makes no lore read

A *stopped process*, as `role-process` defines it, still runs its cycles, with its workers stopped.
Each such cycle SHALL make no lore read, so the applied ref stays where it is, and SHALL log only the
one line that `role-process`'s *A stopped process logs why at each cycle* requires, whatever else this
capability asks of a cycle report. The first cycle start after the process takes over its role again
SHALL make its lore read as usual.

#### Scenario: A seat change fetched while stopped is announced after the takeover

- **WHEN** a stopped process fetches a merged commit that changes `seats/bob.yaml`, and later takes
  over its role again
- **THEN** its cycles while stopped leave the applied ref where it was and post no seat notice
- **AND** its first cycle start after the takeover applies the commit and posts the notice

#### Scenario: A stopped process that exits loses no seat notice

- **WHEN** a stopped process fetches a merged commit that changes `seats/bob.yaml`, and exits
  because another process has taken over the role
- **THEN** the applied ref in its lore checkout still names the commit before that change

### Requirement: A seat removal holds across a restart

Whichever commit a starting process starts on, every seat whose file its fetched commit lacks, or
a commit between its applied and its fetched commit deletes, SHALL stay out of the
configuration in force, as *A removed seat stays out until a passing read holds it* says of a
running process. A start's read of its applied commit SHALL NOT bring such a seat back.

#### Scenario: A restart whose fetch fails keeps a seat removal

- **WHEN** a process fetched a commit that removes `seats/bob.yaml` and fails the startup checks,
  and restarts while its fetch fails
- **THEN** it starts on the commit its applied ref names, without `bob`

#### Scenario: A restart that removes a role's last seat still starts

- **WHEN** a process restarts, its fetched commit removes `seats/bob.yaml`, the only seat serving
  its role, and fails the startup checks, and its applied commit passes them
- **THEN** it starts on the applied commit without `bob`, and takes no work that needs a seat

#### Scenario: A branch pushed back to the applied commit returns the seat

- **WHEN** a process has started on its applied commit without `bob`, because its fetched commit
  removes `seats/bob.yaml` and is refused, and the lore branch is then force-pushed back to the
  applied commit
- **THEN** the process fetches the applied commit, its next lore read passes, and `bob` is back in
  the configuration in force, as in a process that did not restart

#### Scenario: A restart does not hold a removal the branch no longer has

- **WHEN** a refused commit removed `seats/bob.yaml`, the branch is force-pushed to a commit that
  is refused too, holds the file and has no deletion of it since the applied commit, and the
  process then restarts
- **THEN** it starts on its applied commit with `bob`, since a start finds removals only in its
  fetched commit and that commit's history, and neither removes the seat

### Requirement: A commit that drops the process's role is refused

A configuration that no longer declares the process's role, or lacks that role's file, SHALL fail
the startup checks, so a running process stays on its last configuration and does not exit.

#### Scenario: Removing the role a process runs is refused

- **WHEN** a fetch brings a commit that deletes `roles/backend.yaml`, or removes `backend` from
  `igor.config.yaml`, while a `backend` process runs
- **THEN** that commit fails the startup checks, and the process keeps running on its last commit
  that passed, and does not exit
- **AND** `lore:config:backend` names the file that no longer holds the role

### Requirement: `igor serve` reports local edits and does not apply them

The process SHALL apply no uncommitted change in the lore checkout's working tree, and no commit
made in the lore checkout that its fetched commit's history lacks, and at start SHALL report each in its log, naming the changed file or the commit and saying that
`igor serve` does not apply it.

#### Scenario: Local edits and commits on the server are reported, not applied

- **WHEN** `igor serve` starts in a lore checkout where `roles/backend.yaml` has an uncommitted
  edit and the branch holds one commit the fetched commit does not
- **THEN** its log reports both as not applied, naming the file and the commit
- **AND** it runs on the configuration the fetched commit holds

### Requirement: A cycle start applies what passes and refuses what fails

At each cycle start the process SHALL make a lore read from the commit its fetched ref names. A
passing read SHALL apply its commit for that cycle and move the applied ref to it. A read whose commit fails the startup checks SHALL be refused: the process SHALL keep the applied commit's
configuration and SHALL NOT exit.

#### Scenario: A passing commit is applied at the next cycle start

- **WHEN** a fetch brings a commit that changes `roles/backend.yaml`, and the configuration at
  that commit passes the startup checks
- **THEN** the `backend` process's next cycle runs on the changed role file
- **AND** its cycle report names that commit

#### Scenario: A failing commit is refused, and the process keeps working

- **WHEN** a fetch brings a commit in which `igor.config.yaml` has a key the configuration does not
  accept, which validation refuses
- **THEN** the process's next cycle runs on the last commit that passed, and the process does not
  exit
- **AND** `lore:config:backend` opens, naming the commit, `igor.config.yaml` and the check it
  failed, and quoting no value from the file

#### Scenario: A commit that moves the destination elsewhere is refused

- **WHEN** a running process fetches a commit that changes `destination` to a path other than
  the lore checkout's root, so that its configuration fails to load, as `lore-store`'s *The lore
  destination is configured and bounded* requires
- **THEN** its next cycle start refuses the commit, and `lore:config:<role>` opens

#### Scenario: A check that would refuse a start ends no running process

- **WHEN** a running process's cycle-start read fails a check whose failure at a start would exit
  with status 78, under `stuck-conditions`' *A process that refuses to start exits with status 78*
- **THEN** the process does not exit, with status 78 or any other, and runs its next cycle on the
  commit it had applied

#### Scenario: An App that lost access refuses the read

- **WHEN** the App is uninstalled from a repository the role works, at a commit that passed
  before, while GitHub still accepts the App's credential
- **THEN** the next cycle start's read is refused, and `lore:config:backend` opens, its report
  naming the repository
- **AND** once the App is installed on the repository again, the next read of that commit passes
  and clears the condition

### Requirement: The last read of a seat file is the last one that passed

Wherever another capability speaks of a seat file, or of its seat's token, as Igor last read or loaded
it, those words SHALL mean the file or token as Igor's last passing lore read found it. They SHALL leave
out a seat that *A removed seat stays out until a passing read holds it* keeps out. A read that does not
pass SHALL change nothing about any seat; a removal in a refused commit applies through the fetch.

#### Scenario: A seat broken only in a refused commit stays in use

- **WHEN** a process whose applied commit holds a good `seats/bob.yaml` refuses a commit in which that
  file is malformed
- **THEN** the process goes on giving `bob` to workers and probing it, with the token it holds

### Requirement: Only a passing read lets a process reopen a condition another cleared

`seat-budget`'s *A stale process does not reopen a malformed file's condition* and *A failing process
does not reopen a condition another cleared* keep a process from reopening a seat-file condition that
another process cleared, until a lore read of its own finds the file good or removed. Only a read that
passed SHALL count as that read.

#### Scenario: A refused read does not let a stale process reopen a condition

- **WHEN** a process's last passing read found `seats/bob.yaml` malformed, another process has since
  cleared `seat:bob:file`, and the first process refuses a commit in which the file is well formed
- **THEN** a later read by the first process of its older commit does not reopen `seat:bob:file`

### Requirement: Only a passing read opens or clears a seat-file condition

Only a lore read that passes SHALL open or clear `seat:<id>:file`, `seats:filename` or
`seat:<id>:decrypt`, because after any other read the process keeps the applied commit's seat
files. This is an exception to `seat-budget`'s *A malformed seat file takes only its own seat out*,
*A failed decryption opens `seat:<id>:decrypt` on the seat* and *Removing a broken seat file clears
its condition*, under which any lore read opens or clears them.

#### Scenario: Broken seat files in a refused commit open no condition

- **WHEN** a running process holds working tokens for seats `bob` and `carol`, and refuses a
  commit whose `igor.config.yaml` fails validation, whose `seats/bob.yaml` is malformed and whose
  `seats/carol.yaml` does not decrypt
- **THEN** neither `seat:bob:file` nor `seat:carol:decrypt` opens, and the process goes on using
  both seats

#### Scenario: A seat file fixed in a refused commit clears no condition

- **WHEN** `seat:bob:file` is open because the applied commit's `seats/bob.yaml` is malformed, and
  the process refuses a later commit that fixes that file and breaks `igor.config.yaml`
- **THEN** `seat:bob:file` stays open, and the process gives `bob` to no worker
- **AND** the condition clears at the first passing read that finds `seats/bob.yaml` well formed

#### Scenario: A removal in a refused commit does not yet clear the condition

- **WHEN** `seat:bob:file` is open, and a lore read refuses a commit that removes `seats/bob.yaml`
  and breaks `igor.config.yaml`
- **THEN** `seat:bob:file` stays open, although *A removed seat file applies as soon as a fetch brings
  it* already keeps `bob` out of use
- **AND** it clears at the first later passing read whose commit lacks the file

#### Scenario: A start that falls back judges the applied commit's seat files

- **WHEN** a process restarts while `seat:carol:decrypt` is open, refuses its fetched commit
  because `igor.config.yaml` there fails validation, and starts on its applied commit
- **AND** `seats/bob.yaml` is malformed in the fetched commit
- **AND** in the applied commit `seats/bob.yaml` is well formed, and `seats/carol.yaml` decrypts
  with the key the process read at this start
- **THEN** `seat:carol:decrypt` clears at the process's first cycle start as the serving process of
  its role, the moment *A process that starts serving writes what it held back* sets
- **AND** `seat:bob:file` does not open

### Requirement: The startup checks are the checks a lore read makes

Each lore read, at start and at each cycle start, SHALL make the *startup checks*, which are these
two and no others:

- the commit's configuration, role and seat files pass the validation that loading them makes;
- the role's App can act on every repository the role works and on the lore repository, as
  `surface-adapter`'s *An Igor that cannot act as its App does not start* judges it.

#### Scenario: A cycle start makes no model call to check its configuration

- **WHEN** a process whose start made a check that spends a model call starts a later cycle
- **THEN** that cycle start's lore read makes no model call

#### Scenario: An App that lost the lore repository refuses the read

- **WHEN** the App is uninstalled from the lore repository while GitHub still accepts its
  credential
- **THEN** the next cycle start's read is refused, and that cycle runs on the applied commit

### Requirement: Any other start check refuses a start with no fallback

A check that refuses a start and is not one of the startup checks, such as a check of the server
or `visibility-guard`'s comparison of the repositories' visibility, SHALL refuse only a start, and no
lore read SHALL make that check. Where it fails at start, the process SHALL NOT fall back to the applied commit.

#### Scenario: A private source beside a public lore repository refuses a restart

- **WHEN** a running process applies a commit that adds a private repository to the role's
  sources, the lore repository is public, and the process then restarts
- **THEN** the restarted process refuses to start, as `visibility-guard`'s *No start with a store
  more visible than a source's repository* says, where the store is the lore repository
- **AND** it does not fall back to its applied commit

### Requirement: A raised `workers` adds slots only at the next start

Where a commit applied by a running process raises the role's `workers` above the number the
process started with, the process SHALL keep to the number it started with until it restarts,
because only a start checks a worker slot's Unix user. This is an exception to
`role-process`'s *A role's workers run at once, each in a slot of its own*. Until then,
each cycle report SHALL say that the raise waits for a restart.

#### Scenario: A raise waits for a restart

- **WHEN** a process started with `workers: 1` applies a commit that sets `workers: 3`
- **THEN** it goes on running one worker at a time, and each cycle report says that the raise
  waits for a restart
- **AND** once restarted, with its start checks passed, it runs up to three at once

### Requirement: A worker's run keeps the commit its cycle applied

A commit fetched or applied after a cycle starts SHALL NOT change the configuration or lore entries
of that cycle, nor those of a worker the cycle started, whose whole run, publishing included, SHALL
use the commit its cycle applied. The two exceptions are *A removed seat
file applies as soon as a fetch brings it* and *A seat file that drops the role refuses a run's
later calls*.

#### Scenario: A running worker finishes on its cycle's commit

- **WHEN** a fetch brings a commit removing a command from `roles/backend.yaml`'s `commands`
  while a `backend` worker runs
- **THEN** that worker may still run the command until its item is published or handed off
- **AND** the next cycle runs under the narrowed list

#### Scenario: A worker that outlives its cycle keeps that cycle's commit

- **WHEN** a worker started by a cycle that applied commit A still runs when a later cycle applies
  commit B, which removes a command from the role's `commands`
- **THEN** the worker may still run the command, and a worker the later cycle starts may not

### Requirement: A seat file that drops the role refuses a run's later calls

#150 admits some later calls of a run, such as a fix round, together with the run before them.
Once a cycle start applies a commit in which a seat's file no longer lists the role, the seat
SHALL refuse each such call of a run of that role under way on it, as `two-phase-workflow`'s *Some
seats refuse even a call admitted with the run before it* says of a seat whose file drops the
role. The rest of the run's configuration SHALL stay that of the commit its cycle applied.

#### Scenario: A seat that stops listing a role refuses a run's fix round

- **WHEN** a `backend` run is under way on seat `bob`, a later cycle start applies a commit in
  which `seats/bob.yaml` no longer lists `backend`, and the run then comes to a fix round, which
  #150 would otherwise admit together with the run it follows
- **THEN** seat `bob` refuses the fix round
- **AND** the run's worker may still run a command that the same commit removed from
  `roles/backend.yaml`'s `commands`

### Requirement: `lore:config:<role>` opens on a refused read

`lore:config:<role>` is a read-cleared condition, of the kind `stuck-conditions` defines, on the
role's configuration. A refused lore read is the failing read that kind's rule speaks of, and one made
while the condition is not open SHALL open it, naming the refused commit. While the condition is open, a refusal of another commit SHALL NOT change the
commit it names.

#### Scenario: One bad commit is one condition for the role

- **WHEN** the `backend` process refuses the same commit at three cycle starts in a row
- **THEN** one condition, `lore:config:backend`, is open, and it was opened once

#### Scenario: A second refused commit does not change the one the condition names

- **WHEN** `lore:config:backend` is open on commit R, and the process refuses a later commit S,
  which descends from R
- **THEN** the condition still names R

#### Scenario: A new bad commit after a fix opens it again

- **WHEN** `lore:config:backend` has cleared on a passing read of commit P, and a later commit
  that descends from P fails the startup checks
- **THEN** the process's refused read of the later commit opens `lore:config:backend`, and the
  condition names the later commit

### Requirement: `lore:config:<role>`'s report says what failed

The report of `lore:config:<role>` SHALL name the refused commit, the startup check it failed and
what failed it: the file, or, for the App check, whatever a refusal to start names for the same
failure under `surface-adapter`'s *An Igor that cannot act as its App does not start*. It SHALL
quote no value from a file.

#### Scenario: The report quotes no value from the refused file

- **WHEN** `lore:config:backend` opens because `roles/backend.yaml` sets a key to a value
  validation refuses
- **THEN** its report names the commit, `roles/backend.yaml` and the check, and does not hold the
  value

#### Scenario: The report names both accounts where the repositories are on two

- **WHEN** the `backend` role works repositories on the account `acme`, and a commit adds a
  source on the account `globex`, which fails the App check because one App installation covers
  one account
- **THEN** the report of `lore:config:backend` names the commit, the App check, and the accounts
  `acme` and `globex`

### Requirement: `lore:config:<role>` clears on its commit or a descendant

A lore read that passes SHALL clear `lore:config:<role>` only where the commit read is the refused
commit or descends from it, or where *Once the refused commit is dropped, a
passing read clears* lets that read clear the condition. No other passing read SHALL clear it, as `stuck-conditions`' *A rule
may name the reads that clear its read-cleared condition* allows.

#### Scenario: A later passing commit clears the condition

- **WHEN** `lore:config:backend` is open and a fetch brings a commit that descends from the
  refused one and whose configuration passes
- **THEN** the next cycle runs on that commit, and the condition clears with no probe item taken

#### Scenario: A process behind the refused commit does not clear it

- **WHEN** a `backend` process refused commit R, opening `lore:config:backend`, and then stopped
- **AND** a second `backend` process starts on another server, in that server's lore checkout,
  which was last updated before R landed, and its fetches fail, so that it reads the commit
  before R, which passes
- **THEN** `lore:config:backend` stays open

### Requirement: Once the refused commit is dropped, a passing read clears

A passing read of the process's fetched head, the commit its own fetch last brought, SHALL also
clear `lore:config:<role>` where the refused commit is not in that head's history, unless *A fetch from
before the condition was known clears nothing* stops it. *A refused commit the checkout lacks
counts as dropped* says how a commit the checkout lacks is judged.

#### Scenario: A force-push that drops the refused commit clears it

- **WHEN** the `backend` process refuses a commit, opening `lore:config:backend`, and the lore
  branch is then force-pushed to a commit that does not descend from the refused one and passes
- **AND** the process's fetch brings that commit
- **THEN** its read of it passes, and `lore:config:backend` clears

#### Scenario: A force-push back to the refused commit's parent clears it

- **WHEN** `lore:config:backend` is open on commit R, and the lore branch is force-pushed back to
  R's parent, which passes
- **AND** the process, whose lore checkout's object store holds R and which knew the condition
  was open before its fetch started, fetches that commit
- **THEN** its read of R's parent passes, and `lore:config:backend` clears

### Requirement: A fetch from before the condition was known clears nothing

A fetched head SHALL NOT clear `lore:config:<role>` by lacking the refused commit where the fetch
that brought it started before the process first knew the condition was open, because such a head
may predate the refused commit.

#### Scenario: A head fetched before the process knew of the condition clears nothing

- **WHEN** `lore:config:backend` is open on commit R, still the branch's tip, and another role's
  process has fetched R into a lore checkout's object store, which every process of that
  checkout shares
- **AND** a `backend` process starts in that checkout, its own fetches fail from its start on,
  and it reads its older head, which passes
- **THEN** `lore:config:backend` stays open

### Requirement: A refused commit the checkout lacks counts as dropped

Where the lore checkout's object store lacks the refused commit, and a fetch the process made since
it started has succeeded, the process SHALL treat that commit as not in its fetched head's history,
because a successful fetch brings every commit in that history. While none of its fetches has
succeeded, the commit's absence from the object store SHALL clear nothing.

#### Scenario: A checkout that never held the dropped commit still clears

- **WHEN** `lore:config:backend` is open on commit R, the branch is force-pushed to a commit that
  drops R and passes, and a `backend` process on another server, in a lore checkout whose object
  store lacks R, knows the condition is open and then fetches the force-pushed commit and reads it
- **THEN** that process's read passes, and `lore:config:backend` clears

#### Scenario: A process whose fetches fail clears nothing by lacking the commit

- **WHEN** `lore:config:backend` is open on commit R, and a `backend` process starts in a lore
  checkout whose object store lacks R, while every fetch it makes fails
- **THEN** its passing read of the commit it has leaves `lore:config:backend` open

### Requirement: A process learns that `lore:config:<role>` is open

A process first knows that `lore:config:<role>` is open at its own refusal of a commit, or at the
first cycle start at which it reads, in the execution log on the state branch, that the condition
is open, whichever comes first. A process that restarts SHALL learn it again in the same two ways.

#### Scenario: A restarted process learns again that the condition is open

- **WHEN** `lore:config:backend` is open on commit R, and the `backend` process, which holds R,
  restarts
- **THEN** it knows the condition is open from its first cycle start, by reading the execution
  log
- **AND** when a fetch that starts after that cycle start brings a head without R, a passing
  read of that head clears the condition

### Requirement: A read failed by git or the filesystem refuses no commit

A lore read *fails for a local reason* where a git or filesystem operation that puts the commit in
the process's working tree, or reads a file from it, fails, rather than a check on what the commit
holds; such a read neither passes nor is refused. It SHALL NOT open or clear `lore:config:<role>`:
the process SHALL run that cycle on its applied commit and read again at its next cycle start.

#### Scenario: A git lock fails one read and opens no condition

- **WHEN** the `backend` process's cycle-start read fails because `packed-refs.lock` is held, and
  its next cycle start's read passes
- **THEN** it runs the first cycle on the commit its applied ref names, and opens no condition
- **AND** `lore:config:backend` is neither opened nor cleared by the failed read

### Requirement: A start whose read fails for a local reason exits 1

At start, a lore read that fails for a local reason SHALL end the start with status 1, with no
fallback to the applied commit, because the applied commit would go into the same working tree.

#### Scenario: A full disk at start exits 1

- **WHEN** a process starts and its first lore read fails because the disk is full
- **THEN** it exits with status 1, which the supervisor restarts, and does not exit 78
- **AND** it does not start on its applied commit

### Requirement: A start whose read fails locally waits as a failed start

A start that *A start whose read fails for a local reason exits 1* ends SHALL count as a failed
start under `stuck-conditions`' *Under the shipped compose file, a failed start waits before it
exits*.

#### Scenario: A full disk does not make compose restart at once

- **WHEN** `igor serve`, run by the shipped compose file, starts while the disk is full
- **THEN** it logs the reason and waits, as a failed start does, before it exits with status 1

### Requirement: Three git or disk faults in a row open `lore:read:<role>`

`lore:read:<role>` is a read-cleared condition, of the kind
`stuck-conditions` defines, on the process's use of its working tree, and each local fault (a working
tree that cannot be made to match the applied commit is one) is a failing read of that kind. The
condition SHALL open at the third local fault in a row, the count that kind lets a rule set,
kept in the process's memory since it started.

#### Scenario: Three local faults in a row open a condition for the process

- **WHEN** the `backend` process's read fails at three cycle starts in a row because the disk is
  full
- **THEN** `lore:read:backend` opens, and `lore:config:backend` is not opened

#### Scenario: Three cycles with a stuck working tree open the condition

- **WHEN** the `backend` process's working tree cannot be put back at three cycle starts in a row
- **THEN** `lore:read:backend` opens
- **AND** the process keeps working from memory

### Requirement: `lore:read:<role>` clears at a cycle start without a fault

`lore:read:<role>` SHALL clear at the process's next cycle start that is not a local fault, whatever
becomes of the lore read made there, a refusal included. `stuck-conditions`' *A rule may name the
reads that clear its read-cleared condition* allows a refused read to clear it.

#### Scenario: A refused read still clears the local-fault condition

- **WHEN** `lore:read:backend` is open, the disk has space again, and the next cycle start's read
  reaches the startup checks and is refused
- **THEN** `lore:read:backend` clears, and `lore:config:backend` opens

### Requirement: `lore:read:<role>`'s report quotes nothing from the server

The report of `lore:read:<role>` SHALL name the operation that failed and the kind of fault, and
SHALL quote no path outside the lore checkout, no file's content and no text of git's error,
because the report is written to the state branch, which may be public.

#### Scenario: A full disk is reported without a path

- **WHEN** `lore:read:backend` opens because the disk is full
- **THEN** its report names the failed operation and a full disk, and quotes no path outside the
  lore checkout

### Requirement: A removed seat file applies as soon as a fetch brings it

When a fetch brings a commit that lacks a seat file the configuration in force holds, or brings
several commits any of which deletes such a file, the process SHALL apply the removal at once, even
mid-cycle, as `seat-budget`'s *A removed seat file always takes effect* says.

#### Scenario: A removal reaches a running worker within one poll interval

- **WHEN** a person merges a commit removing `seats/bob.yaml` while a worker has been using `bob`
  for an hour
- **THEN** within one poll interval, mid-cycle, the process ends that worker, as `seat-budget`
  says of a removed seat, and the process itself keeps running

#### Scenario: A removal in a refused commit still applies, and stays

- **WHEN** a fetch brings a commit that removes `seats/bob.yaml` and whose `igor.config.yaml`
  fails validation, and the next cycle's read is refused
- **THEN** the removal of `bob` applies as soon as the fetch brings it, and the configuration the
  process keeps does not hold `bob`

#### Scenario: A force-pushed branch that drops a seat file still removes it

- **WHEN** the lore branch is force-pushed to a commit that does not descend from the applied
  commit and lacks `seats/bob.yaml`
- **THEN** the removal of `bob` applies after the fetch

#### Scenario: A seat file deleted and added back within one fetch is removed

- **WHEN** one fetch brings a commit that deletes `seats/bob.yaml` and a later one that adds it
  back, as a revert does
- **THEN** the removal of `bob` applies after the fetch, and `bob` comes back into the
  configuration in force at the next passing read

#### Scenario: A process with no applied ref removes nothing

- **WHEN** a process with no applied ref starts, and its fetched commit holds `seats/bob.yaml`,
  which an earlier commit of the branch deleted and a later one added back
- **THEN** its configuration in force holds `bob`, since it has nothing in force to remove from

### Requirement: A worker started during a removal does not keep the seat

A worker started while the process applies a seat's removal SHALL either never receive the seat's
token or be among the workers the removal ends.

#### Scenario: A worker starting during the removal does not keep the seat

- **WHEN** the process starts a worker on `bob` while it applies the removal of `seats/bob.yaml`
- **THEN** that worker either never receives `bob`'s token or is ended with the others

### Requirement: A removed seat stays out until a passing read holds it

Once a fetch has brought a removal that *A removed seat file applies as soon as a fetch brings it*
applies, that seat SHALL stay out of the configuration in force, through later refused reads, until a
passing lore read holds its file.

#### Scenario: A seat re-added in a refused commit stays out

- **WHEN** a refused commit removes `seats/bob.yaml`, and a later commit that adds it back is
  refused too
- **THEN** `bob` stays out of the configuration in force until a read that passes holds it

### Requirement: A pull can be forced with SIGHUP

An `igor serve` process SHALL install its `SIGHUP` handler before it reads its configuration or
makes any network call. On `SIGHUP` it SHALL fetch at once, and SHALL apply what that fetch brings
as it applies any fetch. The signal SHALL NOT end the process or interrupt a worker.

#### Scenario: A SIGHUP during start does not end the process

- **WHEN** `igor serve` receives `SIGHUP` after it has installed its handler and before the
  fetch its start makes has begun
- **THEN** it keeps starting, and that fetch answers the signal, so no second fetch is required

#### Scenario: A SIGHUP during a fetch is answered by a new fetch

- **WHEN** a commit is merged after a fetch began, and the process receives `SIGHUP` while that
  fetch still runs
- **THEN** the process fetches again as soon as the running fetch ends, and that fetch brings the
  commit

#### Scenario: A SIGHUP forces a fetch

- **WHEN** an operator sends the `backend` process `SIGHUP` right after a merge
- **THEN** the process fetches at once, and applies the commit at its next cycle start
- **AND** the process keeps running and its worker is not interrupted by the signal

### Requirement: The shipped unit and compose file can send the signal

The shipped systemd unit SHALL set `ExecReload=` to send the process `SIGHUP`, and under the
shipped compose file `docker compose exec <service> sh -c 'kill -HUP 1'` SHALL send it `SIGHUP`
too, through the init that runs as process 1. Neither SHALL keep the supervisor from starting the process again after it later ends.

#### Scenario: A reload forces a fetch

- **WHEN** an operator runs `systemctl reload igor@backend` right after a merge
- **THEN** the process fetches at once and keeps running

#### Scenario: Compose forces a fetch the same way

- **WHEN** an operator runs `docker compose exec backend sh -c 'kill -HUP 1'` under the shipped
  compose file
- **THEN** the process fetches at once and keeps running

#### Scenario: Compose still restarts a process that was made to fetch

- **WHEN** an operator has run `docker compose exec backend sh -c 'kill -HUP 1'`, and the process
  later exits with status 1
- **THEN** compose starts the container again

### Requirement: Igor announces each applied seat-file change

When an `igor serve` process's lore read passes, it SHALL compare the seat files of the commit it
reads with those of its applied commit, before moving the applied ref. For each seat file of the commit read that the applied commit lacks, or holds
with other content, Igor SHALL post one notice @-mentioning the owners that the seat-notice
requirements after this one name.

#### Scenario: A workflow mention before the merge does not stop the notice

- **WHEN** `seat-budget`'s seat-notice workflow mentioned `@bob` on a maintainer's pull request
  that changes `seats/bob.yaml`, and the pull request is merged
- **THEN** Igor's notice after the merge mentions `@bob` too: the workflow's earlier mention
  does not replace Igor's

#### Scenario: A token changed back is announced again

- **WHEN** a process has applied a commit that changes `seats/bob.yaml`
- **AND** a maintainer who is not the seat's owner then opens and pushes a pull request that
  changes the file back to its earlier content, and the pull request is merged
- **THEN** Igor posts a notice for the change back once the process applies it

#### Scenario: An added seat file is announced to its owner

- **WHEN** a merged commit adds `seats/carol.yaml`, whose `owner` is `carol`, and `carol` did not
  both open the pull request and push that commit
- **THEN** Igor's notice after the merge mentions `@carol`

#### Scenario: A refused commit is not announced

- **WHEN** a commit changing `seats/bob.yaml` fails the startup checks and is refused
- **THEN** Igor posts no notice for it until a commit holding that change is applied

#### Scenario: A change made while no process runs is announced at the restart

- **WHEN** a seat-file change lands while no `igor serve` process runs, and a process with an
  applied ref then starts and applies that commit
- **THEN** Igor posts the notice for it

### Requirement: Only a seat id's file, changed or added, gets a seat notice

Only a file `seats/<id>.yaml` whose `<id>` has a seat id's form SHALL get a notice. A deleted file
SHALL get none. A process with no applied ref SHALL compare no seat files and post no notice.

#### Scenario: A deleted seat file gets no notice from Igor

- **WHEN** a merged commit deletes `seats/bob.yaml`
- **THEN** Igor posts no notice for it, and the removal applies

#### Scenario: A file under `seats/` whose name is not a seat id gets no notice

- **WHEN** a merged commit adds `seats/Bob_1.yaml`, whose name does not have the form that
  `seat-budget`'s *A seat is a file under `seats/`, and its filename is its id* gives a seat id
- **THEN** Igor posts no notice for it

#### Scenario: A renamed seat file is one removed and one added

- **WHEN** a maintainer who is not `bob` opens and pushes a pull request that renames
  `seats/bob.yaml`, whose `owner` is `bob`, to `seats/robert.yaml` with its content unchanged,
  and it is merged
- **THEN** the removal of seat `bob` applies, and Igor posts no notice for `seats/bob.yaml`
- **AND** Igor treats `seats/robert.yaml` as an added file, and its notice mentions `@bob`

#### Scenario: A process with no applied ref posts nothing

- **WHEN** a process with no applied ref makes a lore read that passes, as at its first
  start
- **THEN** it compares no seat files, and posts no seat notice

### Requirement: A seat file's changing commit decides its notice

Igor SHALL take as a seat file's *changing commit* the most recent commit, on the first-parent
history of the commit read, in which the file differs from the file in that commit's own first
parent or exists in only one of the two, and
SHALL count the file as *added* where that commit's first parent holds no file at that path,
whatever the applied commit held there.

#### Scenario: A merge commit that brings a change is its changing commit

- **WHEN** a pull request changing `seats/bob.yaml` is merged with a merge commit, and no later
  commit on the branch touches the file
- **THEN** the merge commit is the file's changing commit

#### Scenario: A file the applied commit held can still be added

- **WHEN** the applied commit holds `seats/bob.yaml`, one later commit deletes it and another adds
  it back, and a process applies both at once
- **THEN** the file counts as added, since the first parent of its changing commit holds no file
  at that path

### Requirement: A seat notice mentions the owner from before the change

For a changed file Igor SHALL mention the owner the file names in its changing commit's first
parent, and also the owner the file names in the commit the process applied before this read, where
that is another person.

#### Scenario: The owner a superseded commit replaced is still told

- **WHEN** one commit changes `seats/bob.yaml`'s `owner` from `bob` to `mallory`, a second changes
  its token, and a process applies both at once
- **THEN** the notice mentions `@mallory`, the owner before the second commit, and `@bob`, the
  owner in the commit the process applied before

#### Scenario: A changed owner is not who is told

- **WHEN** a merged commit changes `seats/bob.yaml`'s `owner` from `bob` to `mallory`
- **THEN** the notice mentions `@bob`, and not `@mallory`

### Requirement: An added seat file's notice mentions the owner it names

For an added file Igor SHALL mention the owner the file names. Where an earlier commit on the lore
checkout's branch removed a file of the same name, Igor SHALL also mention the owner the
removed file last named, once if the two are the same person. Igor SHALL mention
both even where one of them opened the pull request and pushed the change, an exception to *A notice
skips an owner who opened and pushed the change*.

#### Scenario: A seat file added back from history is announced

- **WHEN** a process has applied a commit that deletes `seats/bob.yaml`
- **AND** someone other than `bob` then opens and pushes a pull request that adds the file again
  with the ciphertext it held before, and the pull request is merged
- **THEN** Igor's notice after the merge mentions `@bob`, the owner the added file names

#### Scenario: An owner who adds a removed seat file back is still mentioned

- **WHEN** `seats/bob.yaml`, last naming `owner: bob`, was removed, and `mallory` opens and pushes
  a pull request that adds it back naming `owner: mallory`, which is merged
- **THEN** Igor's notice mentions both `@mallory` and `@bob`

#### Scenario: An owner named by both the removed and the added file is mentioned once

- **WHEN** `seats/bob.yaml`, last naming `owner: bob`, was removed, and a pull request by `carol` that
  adds it back naming `owner: bob` is merged
- **THEN** Igor's notice mentions `@bob` once

### Requirement: A seat notice goes where its change landed

Each notice SHALL say that the change has landed and that Igor now reads the file as changed. It SHALL go on the
merged pull request that brought the file's changing commit, or, where no pull request brought
that commit, on the commit as a commit comment.

#### Scenario: A merged pull request's change is announced on it

- **WHEN** a pull request changing `seats/bob.yaml`, opened and pushed by a maintainer who is not the
  seat's owner, is merged
- **THEN** the notice is a comment on that pull request, saying that the change has landed and
  that Igor now reads the file as changed

#### Scenario: A change pushed without a pull request is announced on its commit

- **WHEN** a commit changing `seats/bob.yaml` reaches the branch without a pull request
- **THEN** the notice goes on that commit as a commit comment

### Requirement: A notice skips an owner who opened and pushed the change

Igor SHALL NOT mention an owner who both opened the pull request a notice goes on and made the push
that brought the file's changing commit into it. Where a squash or rebase merge made the changing commit, Igor SHALL instead find the last of
the pull request's own commits that changes the file, and judge the push that brought that commit
into the pull request.

#### Scenario: A maintainer's push to the lender's pull request is announced to the lender

- **WHEN** `bob` opens a pull request changing `seats/bob.yaml`, a maintainer pushes the commit
  that last changes it, and the pull request is merged
- **THEN** the notice mentions `@bob`

#### Scenario: A squash merge of the lender's own pushes is not announced to them

- **WHEN** `bob` opens a pull request changing `seats/bob.yaml`, pushes every commit in it
  himself, and it is squash-merged
- **THEN** Igor posts no notice mentioning `@bob`

#### Scenario: The lender's own push to their own pull request is not announced to them

- **WHEN** `bob` opens a pull request changing `seats/bob.yaml`, pushes every commit in it
  himself, and it is merged
- **THEN** Igor posts no notice mentioning `@bob`

### Requirement: Where Igor cannot learn who pushed, the owner is mentioned

Where Igor cannot learn who made the push that *A notice skips an owner who opened and pushed the change* judges, it SHALL mention the owner.

#### Scenario: A push whose author cannot be learned is announced

- **WHEN** `bob` opened the merged pull request that changed `seats/bob.yaml`, and GitHub does not
  tell Igor who pushed the commit that last changed the file
- **THEN** the notice mentions `@bob`

### Requirement: A notice with no one to mention is not posted

Igor SHALL NOT mention an `owner` without a GitHub login's form. Where the seat-notice requirements
leave no one to mention, Igor SHALL post no notice.

#### Scenario: An owner that is not a GitHub login gets no notice

- **WHEN** a merged commit changes `seats/ops.yaml`, whose `owner` before the change is
  `Operations Team`
- **THEN** Igor posts no notice for it

### Requirement: A notice's record names the process that created it

Before posting a notice, the process SHALL create the notice's record on the state branch, with a
call that fails if the record exists. The record SHALL be named by the seat's id and the file's
changing commit (*A seat file's changing commit decides its notice*), and SHALL hold the process's start id, the id `role-process` has each start pick
at random.

#### Scenario: A rotated token is announced once

- **WHEN** a pull request changing `seats/bob.yaml`, opened and pushed by a maintainer who is not
  the seat's owner, is merged, the processes of three roles on two servers each apply the commit,
  and GitHub answers each of their calls
- **THEN** exactly one notice @-mentioning `bob`'s owner is posted, on that pull request

### Requirement: A process posts a notice only under its own record

Where a notice's record already exists, the process SHALL read it. It SHALL post the notice only
where the record holds its own start id and it has not posted that notice before. So at most one
process posts a notice, however many apply the change, and it still posts where the answer to its
own create was lost.

#### Scenario: A record created without an answer still gets its notice

- **WHEN** a process's call creates a notice's record, but the answer is lost, and the process's
  next try finds that the record exists
- **THEN** it reads its own start id in the record, and posts the notice

#### Scenario: A record another process created is left to that process

- **WHEN** a process finds that a notice's record exists, and the record holds another process's
  start id
- **THEN** the process does not post the notice

#### Scenario: A crash between the record and the post loses the notice

- **WHEN** a process creates a notice's record and crashes before it posts the notice
- **THEN** no process posts that notice, since the record holds the start id of a process that no
  longer runs

### Requirement: A failed record call or post is tried again

Three calls SHALL each be tried again at each later passing lore read while the process runs: one
to create a notice's record that failed for a reason other than the record existing, one to read
the record that failed, and a post that failed.

#### Scenario: A record call that failed for another reason is tried again

- **WHEN** creating the record fails because GitHub does not answer
- **THEN** the process tries again at each later passing read while it runs, and posts once the
  record exists and holds its own start id

#### Scenario: A record call refused because the branch moved is tried again at once

- **WHEN** creating the record is refused because the state branch moved
- **THEN** the process tries again at once, as `role-process`'s *A state write refused because the
  branch moved is retried* has it, and at each later passing read where that fails too

#### Scenario: A post that failed after its record was created is tried again

- **WHEN** the process has created a notice's record, and GitHub refuses the post with a server
  error
- **THEN** the process tries the post again at each later passing read while it runs, until the
  notice is posted

### Requirement: A notice that may not have landed is posted again

Where a post gets no answer, the process SHALL look for the notice on the pull request or commit it
was posted to, as
`work-claiming`'s *A write says what the surface recorded* requires, and SHALL count the post as
failed unless it finds the notice there. An owner may so get a notice twice, because a second
notice does no harm, while a missing one leaves the owner unaware of the change.

#### Scenario: A notice found after a lost answer is not posted again

- **WHEN** GitHub records a notice but its answer is lost, and the process then finds the notice
  on the pull request
- **THEN** the process does not post it again

#### Scenario: A notice that cannot be looked for is posted again

- **WHEN** GitHub records a notice, and answers neither the post nor the read that looks for it
- **THEN** the process counts the post as failed and, without looking again, posts the notice at
  its next passing lore read, so the pull request holds it twice

### Requirement: `igor run` reads the checkout as it finds it

`igor run` SHALL NOT fetch the lore repository, and SHALL read its configuration from the lore
checkout's working tree as it finds it, uncommitted edits included.

#### Scenario: A developer's edit applies to a run by hand

- **WHEN** a developer edits `roles/backend.yaml` without committing and runs `igor run backend`
- **THEN** the run uses the edited file, and nothing is fetched
