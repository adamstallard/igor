# Design

## Where the count lives: rows in the execution log

**The count is rebuilt from `executions.ndjson`.** No store of its own holds it. Each failure
before the worker appends one row, unless it records a *cure key* (below), and the count is read back from the rows when the next such
failure happens.

```json
{"at": "…", "kind": "pre-worker", "item": "owner/repo#12", "role": "web",
 "cycle": "<start id>:<cycle count>", "source": "tree", "exitCode": 128,
 "fingerprint": "<SHA-256 of the masked message, hex>"}
```

**The row holds structured fields and no message text** (the proposal's
decision 15). The state branch is as visible as its repository, so on a public repository anyone
can read the row.

- `source` is which surface's call threw: `tracker`, `code-host`, `tree` or `igor`.
- `httpStatus` or `exitCode` holds the failure's status, where it has one.
- `fingerprint` is an unkeyed SHA-256 of the failure's masked message (*What "identical" means*,
  below). It exists to match repeats, and does not hide a message from anyone who can guess it:
  the limit the proposal's decision 33 accepts, stated in `work-claiming`'s decision record.

The failure's full message goes to the Igor process's own log on its server, which the server's
journal keeps, after credential redaction. That rule is `task-execution`'s requirement
*Credential redaction replaces every credential the Igor knows*, added for
[#213](https://github.com/adamstallard/igor/issues/213) by pull request #217; the requirement
says what the rule matches. #217 builds the rule's function, `redact`, before this change's code
(the proposal's decision 14).

A *cure key* is the name #101 records for a fault in the Igor's own setup, saying what would fix it,
such as `seat:<id>:token` for a seat whose token is unset. A failure that records one never counts,
so it writes no `pre-worker` row. It writes only its ordinary run row in the execution log, the row
without a `kind`, whose `cures` field lists the cure keys. #101 builds its *conditions*, its records
of a fault that stops a role or seat, from those run rows. For a thrown failure that records a cure
key, the in-force code writes no run row, so this change writes one. Nothing in the in-force code
gives a throw a cure key: the handler takes cures only from a result `execute` returned (`cures:
ran?.cures ?? []` in `src/loop.ts`), and `standIn`, which builds the result of a run that threw
after reaching the worker or the host, carries none by design. Task 3.4b gives a thrown failure its
cure key. A refused token mint inside a clone records none: the token source throws, and the throw
carries no cure. `serve` tries to mint a token at each cycle's start, and where GitHub refuses, that
attempt opens #101's condition for the App's credential. So the role stops at the cycle after the
failed clone.

Three places could hold the count: memory, `deferred.json` and the log. `work-claiming`'s decision
record turns down the first two.

- **Chosen: rows in the log.** An append sends the version of the file it read, so that the code
  host can refuse it where another process has written since. In #242's
  measurement of 2026-12-24, of several writes naming one version of a file, GitHub accepted one and
  refused the rest in each of 24 rounds. All were sent from one machine, so this does not prove that
  it always does. A refused append is then lost unless
  something retries it, and in the in-force code nothing does. #242 (`one-process-per-role`),
  which archives before this change, adds a retry: *A state write refused because the branch
  moved is retried*, re-applying the write on what the branch now holds. Task 0.3 checks that
  this retry covers appends to `executions.ndjson`. The log is already where a
  run is recorded, and #101 adds rows that are not runs, carrying a `kind`, so this adds a row
  kind rather than a mechanism. In the in-force code a failure before the worker that is thrown
  writes no row: `cli.ts` records a run only where `execute` returned a result for it, and a
  throw returns none. With this change every such failure leaves a row, a `pre-worker` row or a run
  row.

The log is read in two cases. The breaker reads it to count a failure before the worker or a refused
late finish. And at the start of each cycle for which the role has a set-down recorded, the Igor
reads it to see whether another role's success has lifted the set-down (A19). The log is kept on the `igor-state` branch, one file per day.
The breaker's read bypasses `readLog`'s cache for every day file dated from the day before the
reading host's own date onward, including a file dated later still that a host whose clock runs
ahead wrote. A row can land late in yesterday's file, so only older files come from the cache.
#228 (`probe-claim`) reads the log the same way where its read decides which Igor takes a probe. So after a process's
first read the breaker costs at least three requests to the code host: the list of day files,
yesterday's and today's.

**A set-down is saved in `deferred.json`, as every handoff is**, but before its post and not after it (A1).
The file is a cache: losing a handoff from it costs one repeated handoff. Here the loss
costs one claim and one message: the next identical failure finds a count past three and sets
the item down again.

### Counting

A *run row* is a row without a `kind`. For one item and one role, walk the rows newest first.
Rows are stored after credential redaction, so compare an item or role with a row's in its redacted
form. Apply to each row the first step that fits it:


1. Skip a `pre-worker` row that an `outage` row excludes (below). The `outage` row is looked up
   by role, cycle and item wherever it sits in the log, not met in the walk, since rows can
   land in any order.
2. Skip a run row marked `workerless`: its run started no worker. Five kinds of run start none: a
   failure before the worker that recorded a cure key, whose row carries `cures` (below); a failure
   before the worker that `execute` returned, whose run row stays beside its `pre-worker` row
   (below); a catch-up, which merges the base branch into the Igor's own pull request, whose merge
   came out clean; a resume for a read, where the resume ended before the read began and another rule counts that ending
   (A23); and
   a run that was stopped before its worker started. What stops such a run is a
   person, a condition, an exhausted budget, a seat nothing has read, so that its usage is unknown,
   its process stopping its workers (#242), or, for a run started only for a pull request's consistency
   read, a missing seat for that read. Task 4.1's code marks the row of a run stopped
   by a person, a budget, a seat of unknown usage or a missing seat for that read. A run that a condition stops before its worker starts
   writes no row (#228), and neither does one its process stops, because that process writes nothing
   more to the state branch (#242). A row without the mark started the worker, so a row written
   before #101 marked rows stops the count. That errs toward fewer set-downs (the proposal's
   decision 21).
3. Count a `pre-worker` row whose `source` and `fingerprint` match the failure in hand.
4. Stop at a run row whose run started the worker, including one that recorded a cure key after
   the worker started, or at a `pre-worker` row that does not match.
5. Stop at a `late-finish` row (below), which never matches a failure before the worker.
6. Skip rows of any other `kind`, such as #101's `probe` and `check` rows.

The walk runs only for a failure that records no cure key, and before that failure writes its own
row, so add one for that failure to the number the walk counted. At three or more, the item is set down, unless it is already
deferred for the role (*Where the set-down is said*, below).

**A read that fails sets nothing down, and so does a partial one** (the proposal's decision 16):
a day's file left unread would let the rows on either side of it join one count. In the in-force
code `readLog` reads a file that fails to read as empty and says nothing, so task 4.3 makes it
report any file it failed to read, and the breaker treats such a read as one that failed.
`work-claiming`'s decision record holds the evidence.

Which rows a failure before the worker writes:

- **Thrown, with no cure key:** a `pre-worker` row only.
- **Returned by `execute`, with no cure key**, such as a merge that fails in a catch-up: a
  `pre-worker` row, and the ordinary run row `execute`'s result already produces, marked
  `workerless`. The run row stays because of #101's *probe*, the one item #101 lets through
  after a fault in the Igor's setup to test whether the fault has cleared. #101 ends a probe on
  the probed item's run row, and voids the probe where the run wrote none. Keeping the row lets
  a returned failure end its probe, as it does under #101, instead of voiding it. A thrown
  failure that records no cure key writes no run row, so on a probe #101 voids the probe. A
  `pre-worker` or `outage` row carries no probe row's identifier and ends no probe (*A breaker row
  takes no part in a probe*).
- **Recording a cure key**, thrown or returned: its run row only, marked `workerless` (above).

**A failure that records a cure key never counts**. #101 records a cure key
for a fault in the Igor's own setup, such as a seat whose token is unset. #101's `work-triage`
delta says that for such a fault an item is never suppressed, that is, never held back as a
set-down item is. *Counting* skips that failure's run row (step 2), so the failure neither counts nor breaks the
sequence. Such a run also
takes no part in either two-in-a-row rule (the proposal's decision 28): it is
never one of a pair, and the function that applies both two-in-a-row rules (*Both cycles apply
both rules*, below) keeps the run before it as the previous run.

### Counting a refused late finish

A *late finish* (#150) makes, on a later cycle, the writes an ended run still owed after its push,
which that run's *run record* lists. It takes no claim and is no run. When a write of a late finish
is refused for a cause other than a missing App permission, and is not a review request, take the first such refusal and walk the rows of its item and role newest first. Count each `late-finish` row with the same run
record's commit, `source` and `fingerprint`. Stop at any other `late-finish` row, at a `pre-worker`
row that no `outage` row excludes, and at a run row whose run started the worker. Skip every other
row. Add one for the refusal in hand, whose row is not written yet.

```json
{"at": "…", "kind": "late-finish", "item": "owner/repo#12", "role": "web", "commit": "<sha>",
 "source": "tracker", "httpStatus": 422, "fingerprint": "<SHA-256 of the masked message, hex>"}
```

At three or more the late finish ends early, on the path #150 takes after 24 hours: it makes the
writes it can, posts one handoff on the pull request and closes the record. A late finish with no refusal that counts, such as
one whose writes fail on a 502 or for a missing App permission, appends no `late-finish` row and is left to
#150's 24 hours.

### After a lifted deferral

A count at or past three after a lifted deferral sets the item down on the first identical
failure. That is deliberate (spec, *Only a worker start or a different counted failure starts the count again*): the answer that
lifted the deferral did not cure the failure, and the alternative posts three more times. An
edit or a reply leaves no row here, so the sequence carries on through it.

## What "identical" means: source and masked message

**The source is which surface's call threw**: `tracker`, `code-host`, `tree` or `igor`. `runItem`
passes `execute` its tracker, code host and tree provider through thin wrappers that tag any
error thrown out of a call with the surface's name. An error with no tag is `igor`: a bug, or
something no surface raised.

**Only a call that got no answer is a surface failure** (the proposal's decision 4). The wrapper
also records whether the surface answered, by the response's status, as `unanswered` in
`src/claiming.ts` does for a claim: no status at all, a 5xx, a 408, a 429, or a 403 whose message
says it is a rate limit is no answer. GitHub can answer a rate limit with a 403, so a 403 needs its
message read (`work-claiming`'s decision record). Only a `tracker` or `code-host` failure with no
answer sets `surfaceFailed`, the mark on a run that the outage rule counts. A refused call, such as
a 404 for an item deleted since discovery, counts toward its own item's breaker and toward nothing
else (the proposal's decision 31). A 403 for a permission the App lacks counts toward nothing at
all, since its run records a cure key (decision 32). The Igor recognises a 403 caused by a missing
permission by minting a new token, whose response lists the installation's permissions, and
comparing them with those the start-up check requires. Two identical refused calls on different
items do not end the cycle under the identical-failure rule either, so the in-force scenario *A
refusal about the item does not stop the cycle* holds. Since a refused call never ends a cycle, it
leaves no item unreached on its account. So decision 12, which holds the discovery watermark below
the items an early-ended cycle never reached, never holds it back for a refused call. A refused call
whose run records a cure key, such as a missing App permission, holds the watermark back at its own
item instead, as the `work-discovery` delta says. A waiting item, one whose pull request by the Igor
was closed without merging, is the exception: it does not hold the watermark back, because #141 searches for waiting items in
every cycle and so finds it again. A carried candidate, an item #99 keeps by its id and offers again
because a triage call about it failed, is an exception to both holds: it does not hold the
watermark back where its claim is refused in a run that records a cure key, nor, against decision 12,
where a two-in-a-row rule ends the cycle before reaching it.

**A clone is the one working-tree call whose failure can be tagged as the code host's.** A clone
that fails because the code host did not answer is tagged `code-host`, with no answer, so two in a
row end the cycle as an outage. The tree provider also mints its git token through the code host's
credential. A mint inside a clone that gets no answer is tagged `code-host` with no answer too (the
proposal's decision 17); a refused mint stays `tree`, and counts as a working-tree failure. Where the
code host refuses the clone itself with a 403 or a 404, the Igor checks for a missing permission, as
it does for a tracker or code-host call refused with either status (agents' decision A17). Where none
is missing, the refused clone counts as a working-tree failure. So, unlike a refused call, it can be
one of the two failures of the identical-failure rule, which ends the cycle where every item's clone
is refused (*A failure every item meets ends the cycle*, below). git exits
128 for most failures, so the exit code tells nothing.

**The tree provider reads git's HTTP trace to tell an unanswered clone.** It sets `GIT_TRACE_CURL`
to a file of its own outside the tree, `GIT_TRACE_CURL_NO_DATA=1` and `GIT_TRACE_REDACT=1`, takes
from the file each attempt to connect, each request sent and each `HTTP/<version> <status>` line
received, and deletes the file. An attempt or a request with no status line after it got no answer,
and neither did one answered with a 5xx, a 408 or a 429. The trace is the transport's own record of
the exchange, not the error's wording. A clone that stalls after a 200 counts as a working-tree
failure, because its trace looks like that of a clone whose disk filled during the transfer. Through
a proxy, the trace also holds the proxy's reply to `CONNECT`, which the provider skips.
`work-claiming`'s decision record holds the measurements.

git waits without limit on a host that accepted the connection and then goes silent, so the provider
also passes `http.lowSpeedLimit=1` and `http.lowSpeedTime=60` (agents' decision A18).

**The message is masked before comparing**. The masks run on the message after
credential redaction, never on the raw one: replacing digit and hexadecimal runs first
could break up a token's shape before the redaction can match it. In order:

1. The run's own working-tree path becomes `<tree>`. The code knows that path, since it
   provisioned the tree, so the mask replaces it as text wherever it appears, rather than matching
   a pattern for tree names. A pattern written for the in-force `igor-tree-` prefix would stop matching under #242, for the reason `work-claiming`'s decision record gives. Replacing
   the known path as text works under any naming, so the trees of different slots mask to the same
   text.
   The path is known only if `provision` reports it: in the in-force code it makes the
   directory itself and, when the clone fails, removes it and rethrows, so the caller never
   learns it. Its random suffix is six characters that neither the hexadecimal nor the digit mask catches, so each failed
   clone would give a different signature. Task 3.1 has `provision` report the path it made
   with its failure. The tree's path is masked first, as `<tree>`, so that a tree inside the
   temporary directory does not become `<tmp>`, and one outside it is caught too, as a tree is under #175 (`worker-user`), which moves the
   trees out of the temporary directory.
   Any other path under the system's temporary directory becomes `<tmp>`.
2. Timestamps become `<time>`, and so do a date and a time of day on their own. A duration does too: a number, with or without
   decimals, and the unit of time right after it, or after one space. The units are `ms`, `s`, `sec`,
   `min`, `hr`, `millisecond`, `second`, `minute` and `hour`, and the plurals `secs`, `mins`, `hrs`,
   `milliseconds`, `seconds`, `minutes` and `hours`, matched as whole words in lower case. So `after 9 ms` becomes `after <time>`, while
   `HTTP 404 sent` and `exit status 128` stay as they are.
3. Hexadecimal runs of seven or more characters, either case, become `<hex>`. These are SHAs and
   request ids.
4. Item references and repository names: an issue or pull request number, `#` followed by
   digits, becomes `#<n>`; a Linear issue key, a team key of capitals and digits, a hyphen and
   digits such as `ENG-123`, becomes `<key>`; the number after `issues/` or `pulls/` in an API path,
   which `gh`'s error quotes, becomes `<n>`; and a repository's `owner/name` becomes `<repo>`, so two items'
   failures can match (agents' decision A5).
5. Remaining runs of four or more digits become `<n>`. These are process ids, ports and counts.

Runs of three digits or fewer stay. They hold HTTP statuses and exit codes, so a 404 and a 500
from the same call are not identical. The masked text is the failure's *signature*. The row holds
its fingerprint (above), and the text itself goes nowhere: the process's log holds the message
before masking.

The rejected alternatives, the masked message as readable text in the row, the source alone,
the raw message and masking every digit run, are in `work-claiming`'s decision record.

## Outages: an `outage` row excludes the cycle's failures

Either cycle, `serve`'s or `igor run`'s, ends on the second surface failure in a row. `igor run
--claim` works one item outside any cycle, so it ends nothing and no `outage` row excludes its
failure, which counts like any run's (the proposal's decision 30). Its
`pre-worker` row has no `cycle`. When a cycle does end, it appends:

```json
{"at": "…", "kind": "outage", "role": "web", "cycle": "<start id>:<cycle count>",
 "items": ["owner/repo#12", "owner/repo#15"],
 "failures": [{"item": "owner/repo#12", "source": "tracker", "httpStatus": 503,
               "fingerprint": "…"},
              {"item": "owner/repo#15", "source": "tracker", "httpStatus": 503,
               "fingerprint": "…"}]}
```

Each entry of `failures` holds the failure's item, source, status and fingerprint, and no message
text. The row itself holds the role and the cycle once.

Where the outage rule ended the cycle, `items` names every item whose failure in it writes a
`pre-worker` row, because the spec excludes every failure in a cycle the outage rule ended. Where one of the two surface failures
that ended the cycle came before the worker, its item is named too. Failures after the worker
are left out because only `pre-worker` rows count. A `pre-worker` row for a named item, of the
same role, whose `cycle` equals the outage row's, does not count. A cycle is named by the
process's start id and a count of its cycles; a run that ends between cycles, which #242 counts
toward the next, carries the next count, known before that cycle starts (the proposal's decision
18). Matching on the cycle, not on where the rows sit in the log, is deliberate: `serve` records a
run without waiting for the write, so the row of the failure that ended the cycle can land after
the outage row. `igor run` has its own start id, so an outage row of a served cycle never excuses
its failures, nor the other way round.

An outage row that lands late or never lets its cycle's failures count, so an item can be set
down early; `work-claiming`'s decision record accepts that cost under *The breaker's count is
rebuilt from the execution log* (the proposal's decision 19). Task 0.3 checks whether #242's
retry of a refused state write retries a refused append of the row; if it does not, a refused
append loses the row, with the same cost.

**The set-down does not wait for the outage row**. A third identical failure
sets its item down during its own run. If the next run's failure then ends the cycle, the
outage row excludes the failure from later counts, but the set-down already posted stands, and
the item comes back when answered.

Where the failing run is itself the second of the two runs that end the cycle, that is known
during the run. The function both cycles call to apply the two-in-a-row rules (*Both cycles
apply both rules*, below) keeps the previous run, and `runItem` asks that function before
counting, so that run neither counts nor sets its item down.

The set-down does not wait for the next run to show whether a two-in-a-row rule ends the cycle.
Waiting would need code to carry a pending post across items, and a crash or shutdown would lose
that post, leaving it to the item's next identical failure. The cost of not waiting is a set-down
posted for a failure a later run excludes, which a person's change lifts.

A single item that meets an outage, or a failure every item meets, alone in its cycle has no
second run to end the cycle, so its failure counts. That costs it one place in its count per
such cycle, which decision 7 accepts: with one run in the cycle, nothing can tell the
item's failure from an outage, which is why both cycle rules count two.

## A failure every item meets ends the cycle

A full disk or a clone token the code host refuses fails every item before the worker, and in the working
tree, so it is not a surface failure. Counted only per item, it would claim and post on every
item for three cycles and then set down the whole backlog, which would stay deferred after the
cause was fixed until someone answered each item.

So the loop applies the outage rule's test, two in a row, to failures before the worker: when
two runs in a row, of different items, fail with the same `source` and signature, the cycle ends.
Whichever cycle ended appends an `outage` row naming both items, the same row the surface rule
writes, so *Counting* excludes both failures with no new row kind. It names only the two, not
every failure in the cycle (the proposal's decision 20): the rule matched only that pair, so nothing shows any other failure
in the cycle to be the environment's rather than its item's. Where the two identical failures
are also surface failures, the outage rule ended the cycle, and its row names every item that
failed before the worker. This does not make a tree failure a surface failure: `surfaceFailed`
still follows only the tracker and code-host tags.

**Both cycles apply both rules: `serve`'s and the single cycle `igor run` runs**, for the reason
`work-claiming`'s decision record gives. This change adds one function, which both loops call,
that applies both two-in-a-row tests.

The comparison needs nothing from the log. The function keeps the previous run's item, source,
signature and whether it was a surface failure, and starts afresh when a cycle ends; a run that
ends between cycles counts toward the next, as #242 counts it, and is that cycle's first. A crash
loses the state at no cost: the next cycle starts comparing afresh. A run that records a cure key leaves the previous
run in place, neither joining a pair nor separating one (the proposal's decision 28). Runs are
compared in the order they end, as #242 counts them, except that a run that fails before the worker counts as ending when it asks whether it is the second of a pair (A13). A refused call is never one of a pair
(decision 31), but it becomes the previous run, so it separates the runs on either side of it,
as a failure that is not identical does.

## Where the set-down is said

**The set-down post names the failure and quotes none of it** (the proposal's decision 29). The item
may be public. In the in-force code a failure handoff posts the raw error message; a set-down's post
instead says in plain words where the run failed, from the row's `source`, and gives its HTTP status
or exit code, such as "Setting up the working tree failed (exit code 128)". The full message is in
the process's log. A *refused run* is one that gives its claim back and records no deferral, as the
two failures before a set-down do, so the next cycle may claim the item if discovery offers it. A
refused run's post, the *refusal post*, gives the same plain words in place of the raw message,
followed by "It will try again next cycle" (the proposal's decision 29). On the first two failures,
a run whose claim label the tracker refuses posts nothing, since its claim message was never sent.
Discovery then offers the item again only once something updates it, because the watermark, the
update time up to which discovery treats items as seen, passes it, unless the run records a cure key
(A9). Such a run does post `claimStuck` where the release could not confirm that the claim label is
off the item, as this change's *A claim nobody was told of is given back silently* requires; the
in-force code posts nothing there.

**A failure after the claim** is given back through `handOffFrom`, as in the in-force code. On
the third identical failure, its `failure` reason carries `next: 'set-down'`. An undirected
handoff's "It will try again next cycle" becomes the set-down sentence (`tasks.md` 3.2). A
directed handoff, whose tail is its relabel sentence alone, gets the set-down sentence first and
keeps the relabel sentence after it. When a person adds the role's label again, that
lifts the deferral, since it hands the item to the Igor. The relabel sentence asks for the label to be added again, so it needs no change.
Where a bot's label started the run, the set-down's post says that the Igor has stopped retrying and
that a person can add the label, and names nothing else that brings the item back (`tasks.md` 3.2).

**A failure in the claim window** is given back by `takeClaim`, and counts like any other failure
before the worker (the proposal's decision 22). On the first two failures, what it posts depends on
the claim message. Where the message may have landed, it posts `claimWithdrawn`, or `claimStuck` if
the release did not clear the label; where the message was never sent, it posts `claimStuck` if the
claim label may still be on the item, and otherwise nothing. Each of these posts names the failure
in plain words, as a refusal post does. For an item the Igor's own search found, it also says it
will try again next cycle; a directed claim has its relabel sentence instead. On the third identical
failure, it always posts one of the two, with the set-down sentence in it, and removes the role's
label, even where the claim message never landed, because that is the only word the item gets about
being set down (the proposal's decision 23). The run saves the set-down first. Where the
save or the post fails, the run is refused and the item is not deferred (agents' decision A1). One run is an exception to all of this: where a mention started the run and the
tracker did not answer its claim, it neither posts nor sets the item down (A22).

**One set-down per deferral** (the proposal's decision 27). `igor run --claim` can claim an item
its role has set down. Before it posts a set-down, the run reads the item's record in `deferred.json`, and asks
whether a set-down of its role there has lifted. Where one has not, the run posts no set-down and gives the
claim back with the refusal, leaving out its "It will try again next cycle", which the deferral
makes untrue (the proposal's decision 27). A set-down's record in `deferred.json` is keyed by item
and role (agents' decision A2).

A run that sets its item down returns `handed-off` with `handoff: 'failure'`. `shouldDefer` defers on that, so `serve` and
both loops of `igor run`'s cycle in `src/cli.ts` would save the deferral after the post; for a set-down the
run has saved it already, and they save nothing. `igor run --claim`, on an item whose own pull request has
fallen behind its base, runs `catchUpItem`, whose callers save no handoff; a
set-down there is saved by the run itself, so it defers the item as any other does (task 4.1).

## What lifts a set-down

**Whatever `work-triage` accepts as an answer to a deferral, a merge of the pull request
for the item by the role that set it down, or another role's successful run on the item** (the
proposal's decision 8). A run of another role is successful when it produced that role's work, such as a pull request it opened for the
item. An Igor's other activity on the item lifts nothing: another role's set-down post, its comments,
its label. Each role is a separate Igor, so without this rule
two roles that both meet one failure would lift each other's set-downs with their own posts, and
each would claim and post every cycle with no bound.

#141 (`defer-a-closed-pull-request`), which archives before this change, already lifts every
deferral on a reply or an edit (*Only a writer answers a deferral*) and on a merge (*A merged pull
request ends earlier deferrals*). It reads who made each reply and edit from GitHub's records, and accepts none made by a bot account. An Igor acts as a GitHub App, which
is a bot account. So a set-down is not lifted when another role adds its label, or when the
set-down itself removes its own role's label. This change adds only the lift by another role's
successful run. A set-down's record in `deferred.json` says that it is a set-down, so that the check
applies that lift to it alone.

**The execution log shows that success, not the item.** Every run row already carries the item, the
role, its time, its `outcome` and the `workerless` mark, and `outcome` is `produced` only where the
run left an artifact. #150 (`follow-the-two-gate-workflow`), which archives before this change, asks
more of its two-phase runs, those that publish a specification first and its implementation later:
under *An outcome row says `produced` only for published work*, such a run must have pushed its
worker's work onto a pull request. So the role that set the item down looks for a run row of another role, for
that item, later than its set-down, with `outcome` `produced` and no `workerless` mark. It reads no
post, and so cannot take another role's comment or set-down for a success.

**A role's own later success does not lift its set-down.** `igor run --claim` can work an item its
role has set down. If that run opens a pull request, the set-down makes no difference: while the
pull request is open, `work-triage` decides what the role does about it, as it would with any other deferral, and if it is closed without merging, #141 defers
the item until a writer answers, which lifts the set-down too. If the pull request is merged,
that merge lifts the set-down. `work-triage` lets no run of the role itself lift a deferral, and in the
TLA+ model a run that starts its worker leaves an
existing set-down in place.

## What the model proves

`openspec/specs/work-claiming/model/PreWorkerBreaker.tla` models the breaker in TLA+, and CI runs
TLC, the TLA+ model checker, on it (`.github/workflows/tla-pre-worker-breaker.yml`). The other paths
in this section are relative to that `model/` folder. It models one
role's serving process, its items, and each run's claim (post, verify). It models failures in the
claim window, and failures after verification that are thrown or returned, each with or without a
cure key (#101's mark of a fault in the Igor's own setup). It also models worker starts, the two
two-in-a-row rules with their `outage` rows, `igor run --claim` runs, which pair with nothing and
may claim an item already set down, set-downs lifted by a person's change or another role's
successful run, and another role's other posts on a deferred item. Rows reach the execution log
only when they land, which may be late, in any order, or never. Each set-down is checked against a
ghost record of every failure, in the order the runs decided them.

One run is modelled at a time. Under #242 a role's worker slots run at once, but each works an item
of its own, the count is per item, and a run that fails before the worker takes its place in the
two-in-a-row rules at the moment it decides, before it acts (A13), so one run at a time, in the
order runs decide, stands for them. The model's failure actions, `WindowFail` and `HeldFail`, each
decide and end in one step, which matches that rule.

**What passes, and under what.** Each rule of the change is a constant, TRUE in the change as
specified. One switch, `PromptRows`, is an assumption, not a rule: a row about an item lands before
any run next claims the item, and before any run already on the item decides its outcome, a
failure or a worker start.

Every configuration CI runs passes every invariant it checks. All but
`PreWorkerBreakerLateRows.cfg` assume `PromptRows`; that one drops it and checks the invariants
that hold without it. Each file in `negative/` turns one rule off, keeps `PromptRows`, and
checks only the invariant that breaks without the rule; TLC finds that invariant violated, which
shows the rule is needed. CI checks both kinds: the configurations must pass and the negatives must fail.
`findings/LateRows.cfg` drops `PromptRows` too, but checks an invariant that needs it, so it fails by
design (*What the assumption leaves out*, below), and CI does not run it.

| Invariant or property | Requirement it proves (`work-claiming`) |
| --- | --- |
| `NoSetDownWithoutThree`: at least three recorded failures with the set-down's signature | *A failure before the worker that repeats sets the item down* |
| `NoSetDownWithoutThreeInARow`: three that the spec counts in a row, skipping the excluded ones | the same; *Only a worker start or a different counted failure starts the count again*; *An outage is not the item's failure*; *A fault in the Igor's own setup is not the item's failure* |
| `NoDoubleSetDown`: one set-down per deferral | *One set-down per deferral* |
| `NoSetDownWithoutAnswer`: each set-down of an item after its first follows a person's change or another role's successful run | *What lifts a set-down* |
| `NoSetDownForCure`: no set-down for a failure that records a cure key | *A fault in the Igor's own setup is not the item's failure* |
| `NoCycleEndOnRefusal`: no cycle ends on a pair in which either run ended in a refused call | *A refused call never pairs, and separates its neighbours* |
| `RepeatedFailureSetDown`: an item that fails the same way before the worker on every run is set down | *A failure before the worker that repeats sets the item down* |

Results on TLC 2.19 (`tla2tools.jar` v1.7.4), one JVM: the others and the negatives on 2026-12-24, and
the base on 2026-11-13, since it has no cure keys and the model's rules changed only for those. `PreWorkerBreaker.cfg` is the base: two items, three signatures (a surface failure, a refused call and a failure of the working
tree), a claim-window failure, a lifted deferral and one `igor run --claim` run. In *Checks*,
three, in a row, once, answer, cure and refusal stand for `NoSetDownWithoutThree`,
`NoSetDownWithoutThreeInARow`, `NoDoubleSetDown`, `NoSetDownWithoutAnswer`, `NoSetDownForCure` and
`NoCycleEndOnRefusal`.

| Configuration | Differs from the base by | Checks | Distinct states | Result |
| --- | --- | --- | ---: | --- |
| `PreWorkerBreaker.cfg` | (the base) | three, in a row, once, answer, refusal | 38,943,207 | pass |
| `PreWorkerBreakerReturned.cfg` | returned failures and cure keys; no claim-window failure, no directed run, no lift, four runs | every invariant | 139,703 | pass |
| `PreWorkerBreakerLateRows.cfg` | no `PromptRows`: rows late, reordered, one lost; no directed run, no lift, four runs | three, once, answer, refusal | 776,799 | pass |
| `PreWorkerBreakerLiveness.cfg` | every run fails, each item with its own signature (`Sigs` `{"a", "b"}`, no refused-call signature); rows reordered, one lost; no directed run, no lift | liveness, three, in a row, once, answer | 5,515 | pass |

Each negative configuration turns off one rule and finds a violation, as required:

| Negative | Rule turned off | Violation TLC finds |
| --- | --- | --- |
| `NoIdenticalOnly.cfg` | only identical failures count in a row | `NoSetDownWithoutThree` |
| `NoReturnedRetried.cfg` | a returned failure is retried twice (decision 25) | `NoSetDownWithoutThree` |
| `NoSkipSecondOfPair.cfg` | the run that ends its cycle as the second of a pair is not counted | `NoSetDownWithoutThreeInARow` |
| `NoOutageExcludes.cfg` | an `outage` row excludes the failures it names | `NoSetDownWithoutThreeInARow` |
| `NoCureSkipped.cfg` | a failure that records a cure key does not count and writes no `pre-worker` row | `NoSetDownForCure` |
| `NoSetDownOnce.cfg` | no set-down on an item already deferred (decision 27) | `NoDoubleSetDown` |
| `NoIgorPostsLiftNothing.cfg` | another role's posts lift no set-down (decision 8) | `NoSetDownWithoutAnswer` |
| `NoRefusalsUnpaired.cfg` | a refused call is never one of a pair (decision 31) | `NoCycleEndOnRefusal` |

**Liveness holds within a bound on runs.** The model bounds the runs of a behaviour, so liveness
is checked as: an item that fails the same way on every run is set down before the runs run out.
Each item takes three runs, plus one for each lost row; a claim-window failure costs nothing
extra, since it counts like any other. A smaller `MaxRuns` than that makes the property fail only
because the runs run out. The liveness configuration assumes `PromptRows`; without it a row in
flight undercounts, and the bound grows with the rows in flight.

### What the assumption leaves out

- **A row that lands late, or is lost, can set an item down after fewer than three in a row**
  (`findings/LateRows.cfg`, which drops `PromptRows`): the accepted limit in `work-claiming`'s
  decision record, and the proposal's decision 19.

### What else the model includes, and what it leaves out

**A run that records a cure key takes no part in the two-in-a-row rules** (the proposal's
decision 28). In the model it forms no pair and leaves the previous run in place, so it neither
ends a cycle nor separates the two runs of a pair. **A refused call** forms no pair either
(decision 31), but becomes the previous run, so it separates the runs on either side of it. A
refused call's signatures are `RefusalSigs`.

**Not modelled:** several roles, since an item's count is kept per role, so in this model roles
share nothing; `Lift` and `OtherPost` stand for what another role does on the item. Also a
claim-window failure that records a cure key: the count treats a cured failure the same wherever
it happens, so a cured failure after verification stands for it. Also late finishes: they set
no item down, and a refused one can only reset the count of failures before the worker to zero, which
removes set-downs and adds none. Also a resume for a read, since its read stands for the worker's start. Also failures
after the worker; the masks, since a signature is a model value; a read of the count that
fails, since a run whose read failed counts nothing and posts no set-down, which can only remove
set-downs; a set-down whose save or post fails (A1), and a mention's unanswered claim (A22), so what the model proves about a repeated failure
holds only where the set-down is saved and posted, and for no such mention; a run
that ends between cycles, and so a pair of unanswered runs on one item, which only such a run makes
possible and which the outage rule counts; the role's label; and the discovery watermark.

## Agents' decisions

These settle what the proposal's decisions leave open. Each is cheap to reverse.

- **A1. A set-down whose post fails is refused, not deferred.** A deferred item nobody was told
  about waits for a person who has no reason to look. Where the run is refused instead, a later cycle takes the item again, and its next identical failure, at a count already past three, sets it down again and posts again.
  The set-down is saved before the post, because a post that says the Igor has stopped retrying would be false where
  the save then failed. The cost is a second write to `deferred.json`, which adds the post's link. Where the post fails and the
  set-down can't be taken out again, the process works the item as though it were not set down. A process that restarts before
  the removal succeeds finds the set-down in the file and obeys it, so the item then waits with nobody told.
- **A2. A set-down is keyed by item and role** (`work-triage`'s *Each role has its own set-down of
  an item*). One set-down per item would let a second role's set-down replace the first's.
  *One set-down per deferral* looks in the item's record only for a set-down by the run's own role. Any other handoff defers its item
  for every role, as #290 has it.
- **A3. The run row and deferral record of a failure before the worker carry the plain words its
  post uses, not the error message.** `work-claiming`'s *A failure's run row and deferral record
  hold no message text* states it; the reason is that those records are on the state branch, which may be public, and
  credential redaction does not strip a private repository's text.
- **A4. The run row a thrown failure that records a cure key writes is marked `workerless`.**
  Without the mark, *Counting* would read it as a worker start. #101 still reads it as the run
  that ends a probe, which is right: the probe saw the fault recur.
- **A5. The masks replace item references and repository names.** The identical-failure rule
  compares failures across items, which differ in exactly those parts. Decision 33's accepted limit, a short secret, is unchanged.
- **A6. A status not on decision 4's list counts as answered**, for the reason `work-claiming`'s
  decision record gives.
- **A7. Losing a set-down from `deferred.json` is an accepted cost.** `deferred.json` holds at most 500 items
  (#290's *The record of deferrals has a limit of 500 items*). An item whose set-down is dropped is claimed again, and
  its next identical failure, at a count past three, sets it down again at once: one claim and one
  post each time.
- **A8. A cycle the identical-failure rule ends is recorded as failed,** as one the outage rule
  ends is, since its remaining items were not attempted.
- **A9. A claim the tracker refuses before its claim message posts lets the watermark pass the
  item**, as the in-force rule has it, unless its run records a cure key (the proposal's decision
  12): the item changed nothing and has nothing to retry until someone changes it.
- **A10. The in-force scenario *Busy is not a reason* no longer says budget is the only reason to
  defer.** A set-down defers too, so this change's `graceful-handoff` copy keeps #143's text and
  drops only the line that says so.
- **A11. This change adds to `work-triage` rather than modifying it.** #141 rewrites *An item
  handed back is not re-worked until something answers*, and a modified copy here would have to
  repeat #141's text and follow each change to it. *Another role's successful run lifts a
  set-down* states the one exception to *An item handed back is not re-worked until something
  answers* and to *Only a writer answers a deferral*, and names both. *Which failures before the
  worker suppress their item* says when a failure before the worker is the Igor's own fault, so that its item is not suppressed.
- **A12. The role's App-permission cure key is scoped to the role**, for the reason
  `work-claiming`'s decision record gives.
- **A13. A run that fails before the worker takes its place in the two-in-a-row rules when it
  asks whether it is the second of a pair, not when it ends.** Under #242's concurrent slots, a
  run counts its failure toward its breaker, and may post, before it ends, so ordering runs by
  their end alone could later make a run whose failure already counted the second of a pair,
  whose failure must not count. The other fix, having the run count and post only after it
  ends, would delay its post and release for no gain. *A run that fails before the worker ends
  when it decides* states it.
- **A15. A thrown failure that records a cure key writes a run row**, for
  the reason `work-claiming`'s decision record gives. A claim-window refusal is not handed off,
  so `stuck-conditions`' recurrence requirement, which speaks of a cure key recorded as the cause
  of a handoff, does not by its words cover it. So this change's *A failure that records a cure
  key writes a run row* says that the run row counts toward the condition as a handoff's does.
- **A16. The missing-permission scenarios start from a permission lost while serving.**
  `surface-adapter` refuses to start without Issues write, so a claim label refused for a missing
  permission can only follow a permission revoked after the start-up check.
- **A17. A missing permission is read from a new token's permissions, not from the 403.** GitHub's
  403 says that a permission is missing in two places: its message, which the Igor would have to
  match by wording, and a header, which `gh`'s error leaves out. A new token's response lists what
  the installation holds, which the start-up check already reads. A 404 is checked the same way,
  since GitHub can answer one for a missing permission.
- **A18. A clone that hears nothing for 60 seconds is ended.** git's server sends a keepalive every
  5 seconds while it prepares a pack, so a minute of silence means that the connection is dead, not
  that the clone is slow. The number is one constant.
- **A19. A set-down lifted by another role's run brings its item back whatever the watermark says.**
  A person's reply or edit updates the item, so discovery finds it again. Another role's run row
  does not, so without *A lifted set-down brings its item back to discovery* the item would wait
  until something else updated it. The run that lifts a set-down
  usually leaves a pull request open, and triage skips the item while that is so. So each cycle
  considers the item until a cycle of `igor serve` claims it, or any cycle of the role skips it for a lasting reason, one that would still
  hold however much time passes and after any work on the item has ended. The cost is one read of the execution log in each cycle that
  starts while `deferred.json` holds a set-down by the role.

- **A20. The third identical refusal ends a late finish and does not defer its item.** Deferring the
  item would post a second handoff. It would also hold back the next review: under #150, a person's
  review may start a run once the record is closed. A deferral would also not stop every late finish: #150 makes one on a merged pull request
  whether or not the item is deferred.
- **A21. A refused late finish pairs with nothing.** The two-in-a-row rules compare runs, and a late
  finish is no run: it claims nothing and starts no worker.

- **A22. A mention's claim that the tracker did not answer posts nothing and sets nothing down.** #257's *How a run
  doing work ends* has such a mention wait with no reply and no limit on its tries. The failure still counts, so a later
  run that no mention started can set the item down.
- **A23. A run whose ending another rule counts is left out of the breaker.** #150 counts a run's unfinished ends, and #150 and
  `stuck-conditions` count the runs whose spec-check script could not run. The `work-claiming` requirement of this name points at #150's list instead of copying
  it, so an end that #150 adds to the list is counted once without a change here.

## Open Questions

All are for gate two, the implementation, which is pushed onto this change's branch once the
specification, gate one, is approved; none needs an answer before then.

- **A fact that a task measures.** Task 0.3: whether #242's retry covers appends to `executions.ndjson`.

- **Three is unmeasured.** Decision 1 fixes the breaker's threshold at three identical failures in
  a row, by reasoning (one trips on a blip, two can be coincidence), not by a measurement of how
  often a real transient failure repeats. The failures that `work-claiming`'s decision record
  holds were caused on purpose, so they do not show whether a threshold of three sets down items that a retry would have cured.
