# Lore pull

Builds on: probe-claim (adamstallard/igor#228)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: rename-arrives-whole (adamstallard/igor#120)
Builds on: redact-state-branch (adamstallard/igor#217)
Builds on: worker-user (adamstallard/igor#175)
Builds on: pinned-skills (adamstallard/igor#174)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: seat-files (adamstallard/igor#171)
Builds on: one-process-per-role (adamstallard/igor#242)
Builds on: stopped-scope-visible (adamstallard/igor#82)
Builds on: visibility-guard (adamstallard/igor#220)
Builds on: provenance-names-its-source (adamstallard/igor#100)
Builds on: directed-interaction (adamstallard/igor#140)
Builds on: mention-work (adamstallard/igor#257)
Builds on: defer-a-closed-pull-request (adamstallard/igor#141)
Builds on: follow-the-two-gate-workflow (adamstallard/igor#150)


## Why

A merged change to the lore repository reaches a running Igor only after a person pulls it on
the server and, for a file read only at start, restarts the Igor
([#176](https://github.com/adamstallard/igor/issues/176)).

## What Changes

- Each `igor serve` process fetches its lore repository on a timer. At each cycle start it applies
  the newest commit it has fetched, where that commit passes the checks a starting
  `igor serve` makes on its configuration. No person pulls or restarts.
- `destination` in `igor.config.yaml` must be the root of the repository that holds
  `igor.config.yaml`. With any other path, the configuration fails to load.

## Requirements of `seat-files` that this change qualifies

`seat-files` (#171) archives first, with each lore change read only at a start. Once this change is
built, these requirements of its `seat-budget` delta hold with a limit that this change's own
requirements, named in parentheses, set:

- *A malformed seat file takes only its own seat out*, *A failed decryption opens
  `seat:<id>:decrypt` on the seat* and *Removing a broken seat file clears its condition*: a lore read
  that does not pass opens and clears none of their conditions (*Only a passing read opens or clears a
  seat-file condition*).
- *A seat Igor cannot decrypt is unreadable and passed over*, *A seat whose file Igor cannot use is
  not probed* and *A seat's token is decrypted only on a lore read*, whose text says Igor's *last read*
  of a seat file: read that as Igor's last read that passed the startup checks. A seat whose file is
  broken only in a commit that failed those checks stays in use, on the token Igor already holds (*Only a passing read opens or clears a
  seat-file condition*).
- *A role's seats are the seats whose files list it*: a run under way keeps its seat when a commit
  applied later takes the role off that seat's file, and only the run's later calls are refused (*A
  worker's run keeps the commit its cycle applied*, *A seat file that drops the role refuses a run's
  later calls*).
- *A lent seat a process holds no token for is read again before use*: once a fetch brings a
  commit that removes a seat's file, the process does not read that file again, although the commit it
  last applied still holds it (*A removed seat stays out until a passing read holds it*).
- *A seat's private key lives at `seatKey`, outside the lore checkout*, which has Igor
  decrypt with the key at that path: after the file there is replaced, a running Igor goes on
  decrypting with the key it read before, until its next start (*The key file is read at start and when its path changes*).
- *A role no seat file serves is refused at load*: a running process that loses its role's last seat
  file keeps running and takes no item (`seat-budget`'s *A removed seat file always takes effect*). The
  startup checks would refuse the configuration it then runs on. Running on it is safe, because it is
  one that passed them, less the removed seats, and having fewer seats can make the process take no
  work but cannot make it spend wrongly.
- *A role no seat file serves is refused at load* again, *A plain token in a seat file fails the
  configuration* and *A `seatKey` inside the lore checkout is refused*: where the newest commit breaks
  one of these three, a running process keeps the commit it last applied, and a starting process runs on
  that commit where that commit passes the checks (*A cycle start applies what passes and
  refuses what fails*, *A start falls back to the applied commit*).
