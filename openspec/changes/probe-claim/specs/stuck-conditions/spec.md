## ADDED Requirements

### Requirement: The rows that record a probe

A *condition*, a fault that has recurred often enough, stops new work in its *scope*. On a role, or
on a seat (a Claude subscription), the stop lasts a *cooldown*, a wait from the row recording the
recurrence, the *occurrence row*. An Igor, an agent process working for a role, runs one item
as a *probe*, to see whether the fault is gone. Where nothing goes wrong, the log SHALL then hold a
*probe row*, by which the Igor asks to run it; the item's *run row*; and a *judgement row*, the
verdict.

#### Scenario: A probe that finds the fault gone leaves its rows in order

- **WHEN** a condition's cooldown has passed, only one Igor asks for the probe item, and the item's
  run sees the scope without the fault
- **THEN** the log holds, in this order, the cooldown's occurrence row, the Igor's probe row, the
  run row, and a judgement row that clears the condition

### Requirement: Storage order is the order a read of the log returns rows in

Storage order SHALL be the order in which a read of the whole log returns its rows: UTC-day
partitions, earlier first, each in the order the store accepted its rows. A row is filed in the partition of the UTC day
its writer's clock shows as it stamps the row, and it lands once the store accepts it. Timestamps SHALL never order rows.

#### Scenario: A row accepted late into the earlier day comes first in storage order

- **WHEN** a row stamped just before midnight is accepted into the earlier day's partition after
  another row was accepted into the next day's partition
- **THEN** the first row comes before the second in storage order, though the store accepted it
  later and whatever stamps the two rows carry

### Requirement: A bid for a probe is a probe row that asks for its item

An Igor SHALL bid for a condition's probe by appending a probe row that asks to run the probe item.
The bid wins, and its row is said to *decide*, where the row is the first in storage order of the
condition's probe rows that have not ended, as *The first unended probe row in storage order decides
who takes its item* says in full. An Igor whose bid does not win voids its row: it appends a void
row naming it.

#### Scenario: The first of two bids in the log wins

- **WHEN** two Igors bid for one probe, both probe rows land, and no other probe row for that
  condition is unended
- **THEN** the row that is first in storage order decides, and the other Igor voids its own

### Requirement: What becomes of a probe row

A probe row SHALL stand until it *ends*: when the item's run row lands, when a void row naming the
probe row lands, or as *What ends a probe row* says. While it stands, deciding or not, it *holds*
its condition's scope: only an Igor whose row decides may take an item or bid for a probe there, only for the item in that row. The row's Igor appends *keepalive rows* while it is alive. A row
*lapses* where an Igor not working its item finds it stale, too long without a keepalive row, and
voids it.

#### Scenario: A probe row stands until the run row of its item

- **WHEN** an Igor's probe row has decided, and the Igor is running the probe item
- **THEN** the probe row holds the condition's scope, and it ends once the item's run row lands

### Requirement: An Igor's reread after its probe row lands is fresh, in storage order

An Igor's reread after its probe row lands SHALL show every row landed before the reread, in storage
order. It SHALL read uncached every partition dated from its own clock's yesterday on, from a
complete list of them, and SHALL fail whole if one of them, or their list, is unreadable.

#### Scenario: A row accepted late into yesterday's partition is read

- **WHEN** an Igor has read yesterday's partition, and then another Igor's probe row, stamped just
  before midnight, is accepted into it while its writer still waits on that append
- **THEN** the first Igor's reread reads that partition again rather than reuse its
  earlier read, and shows the late row

#### Scenario: A later day's partition from a host whose clock is ahead is read

- **WHEN** another Igor's host, whose clock is ahead of the reader's, has filed a probe row in a
  partition dated after the reader's today
- **THEN** the reader's reread reads that partition fresh, and shows the row

#### Scenario: A partition that cannot be read fails the read

- **WHEN** one of the partitions from yesterday on, or the list of partitions, cannot be read
  during the reread
- **THEN** the read fails as a whole

#### Scenario: A log of more than 1,000 partitions is listed whole

- **WHEN** the log holds more than 1,000 day partitions, more than a single listing of a directory
  through GitHub's contents API returns
- **THEN** the reread's list of partitions still holds every one, and the read shows the rows of
  the newest days

#### Scenario: A row landed in today's partition is read

- **WHEN** another Igor's probe row landed in today's partition before the reread
- **THEN** that read shows the row

### Requirement: A probe row names its bid, and a void row the probe row it ends

An Igor bids with a probe row per key its item probes. The row SHALL name that key, the occurrence
row its bid read as current, the item and a unique identifier, and SHALL count in that row's
cooldown wherever it is filed. A void row SHALL name the probe row it ends, and SHALL end no other
probe row.

#### Scenario: A void row names the probe row it ends

- **WHEN** an Igor appends a probe row for a role's condition key and item X, and later voids it
- **THEN** the probe row names that key, the occurrence row the Igor read as current, X and the
  row's identifier
- **AND** the void row names that probe row

#### Scenario: A void ends only the row it names

- **WHEN** two Igors that cover the same work, such as two roles set up to do it, append probe rows
  naming the same item, and the one that lost appends its void row
- **THEN** the winner's probe row still holds the scope until its own run row or void row lands

#### Scenario: A probe row filed after a new occurrence stays in its own cooldown

- **WHEN** at midnight a probe run row that meets the condition is accepted late into the earlier
  day's partition, ahead in storage order of a probe row whose bid read the earlier occurrence as
  current
- **THEN** that probe row counts in the earlier occurrence's cooldown and is judged with it, not in
  the cooldown that the late run row starts

### Requirement: Which probe runs settle a condition

Where a probe item's run row ends its probe row, and is not marked under *A run row marked as ended
by a stop counts as nothing*, the run SHALL count as meeting its condition if the condition recurred
in it, and as clearing if it observed the scope without the condition recurring. A run that counts
as either *settles* the condition: it gives evidence for *A cooldown's verdict is clear, stop again
or probe again*. A row of any run or check in which the condition recurred is a *meeting row*.

#### Scenario: A probe run meets its condition or counts as clearing by what it observes

- **WHEN** a probe item's run row is its probe row's end and is not marked as ended by a stop
- **THEN** the run meets the condition if the condition recurred in it, and counts as clearing if it
  observed the scope without the condition recurring

### Requirement: Every row of a probe item's run names its probe rows

Every row a probe item's run writes SHALL name each probe row by which its Igor took the item. The
first of them to follow such a probe row in storage order SHALL be its run row. The rest SHALL count
toward the condition as nothing, even one that storage order, which puts an earlier day's file
first, places ahead of the probe row. Where a clear not made by a probe run ended the probe row, *A
clear without a probe makes the run no probe of its condition* says how all the run's rows count.

#### Scenario: A probe item's run row names each of its probe rows

- **WHEN** an Igor's item probes a role's condition and a seat's, its probe rows for both keys
  decide, and it runs the item
- **THEN** the item's run row names the identifiers of both probe rows, and ends both

#### Scenario: A probe run's later meeting row starts no cooldown

- **WHEN** a probe item's run row meets the condition and starts the next cooldown, and a later
  step of the same run writes a row that meets the condition again
- **THEN** that later row names the probe row, is not its end, and counts as nothing, so the run
  counts as one recurrence

#### Scenario: A probe run's later row filed after a clearing judgement counts as nothing

- **WHEN** a probe item's run row counts as clearing, the cooldown is judged clearing, and a
  later step of the same run writes a row meeting the condition, filed after the judgement row
- **THEN** that later row names the probe row and counts toward the condition as nothing, so the
  closed condition's count does not grow from it

### Requirement: A probe item that observes nothing settles nothing

A probe run that observes nothing, and a probe item whose probe row was voided with no run row,
SHALL neither meet the condition nor count as clearing. The requirement *A run the model never
answered counts as nothing* covers one such run. *A cooldown's verdict is clear, stop
again or probe again* decides what happens to the condition next.

#### Scenario: A probe run that observes nothing settles nothing

- **WHEN** a condition's probe item runs and its run observes nothing, as when it has no worker
- **THEN** the condition neither clears nor stops its scope again, and an Igor may take the probe
  again once it is due

#### Scenario: A probe worker killed before the model answers settles nothing

- **WHEN** a condition on a seat's refused credential has stopped the seat, and a probe item's worker
  is killed, for producing nothing for too long or for running too long, before the model has
  answered the worker once
- **THEN** the run's row ends the item's probe row
- **AND** the condition neither clears nor stops the seat for a longer cooldown, and the probe is due
  again at once

#### Scenario: A voided probe item settles nothing

- **WHEN** an Igor took a condition's probe item, ended it with no run row and voided its probe row
- **THEN** the condition neither clears nor stops its scope again, and an Igor may take the probe
  again once it is due

### Requirement: A run the model never answered counts as nothing

A run whose worker ended before the model answered it once SHALL count as nothing toward a condition
that did not recur in the run: it neither adds to the condition's count, nor sets the count back to
zero, nor clears the condition. This SHALL hold whether or not the run was the condition's probe, and
however its worker ended. A run in which the condition did recur, as where the provider refused the
worker's credential, SHALL count as it would had the model answered.

#### Scenario: A run the model never answered keeps the count of refusals

- **WHEN** three refusals of a seat's credential in a row would stop the seat, and the provider has
  refused two runs, one after the other
- **AND** the next run's worker is killed, for producing nothing for too long or for running too long,
  before the model has answered it once
- **AND** the provider refuses the run after that
- **THEN** that is the third refusal in a row, so the seat stops

#### Scenario: A worker that gives up before the model answers counts as nothing

- **WHEN** a run's worker cannot reach the provider, as where the network is down, and gives up by
  itself, reporting an error, before the model has answered it once
- **THEN** a condition on the run's seat that has not recurred often enough to stop the seat keeps the
  count it has
- **AND** where the condition has stopped the seat and the run was its probe, the condition neither
  clears nor stops the seat for a longer cooldown, and the probe is due again at once

#### Scenario: A worker killed after the model answered can still clear a condition

- **WHEN** a run's worker is killed, for producing nothing for too long or for running too long, after
  the model has answered it at least once, and no refusal of the seat's credential is recorded
- **THEN** the run counts as one in which the condition on that credential did not recur: it sets the
  count of refusals back to zero, and as the condition's probe it counts as clearing

### Requirement: An occurrence row carries an identifier, and a cooldown has one occurrence row

Every run row and `check` row, either of which may start a cooldown, SHALL carry an identifier
unique to it; a probe row names its occurrence row by it. Of the meeting rows a cooldown counts
under *In a stopped scope, only probe runs settle its condition*, the first in storage order in a
reader's read SHALL be the occurrence row starting the next cooldown.

#### Scenario: A run row and a check row carry identifiers

- **WHEN** one Igor appends a run row, and another a `check` row (a row recording an observation of
  the condition that spent no item)
- **THEN** each carries an identifier no other row in the log carries

#### Scenario: A probe row names its occurrence row's identifier

- **WHEN** an Igor bids for a condition's probe, and the occurrence row starting the current
  cooldown, as it reads the log, is a run row
- **THEN** its probe row names that run row's identifier

#### Scenario: A meeting run row accepted late ahead of the occurrence row replaces it

- **WHEN** a reader has taken one meeting run row as a cooldown's occurrence row, and a second
  meeting run row of the same cooldown is then accepted late into the earlier day's partition,
  ahead of it in storage order
- **THEN** the reader's next read takes the second as the occurrence row, and a probe row naming
  either still counts in the cooldown the occurrence row starts

### Requirement: A later meeting row of a cooldown is no further recurrence

Where a cooldown counts more than one meeting row, each one after the first in storage order SHALL
count as no further recurrence, and a probe row naming such a row as its occurrence row SHALL count
in the cooldown that the first starts.

#### Scenario: Two meeting run rows at midnight start one cooldown

- **WHEN** two probe items of one cooldown both meet the condition, and at midnight their run rows
  land in either order
- **THEN** the first of the two in storage order is the occurrence row starting the next cooldown,
  counted as one recurrence, which lengthens the next cooldown once, and a probe row naming either
  counts in that cooldown

### Requirement: A row that starts a cooldown is its occurrence row

Whatever row starts a cooldown, including the row opening a condition, SHALL be that cooldown's
occurrence row. Only these rows SHALL start a cooldown: a run row or `check` row that opens the
condition, and the probe run row that *An occurrence row carries an identifier, and a cooldown has
one occurrence row* makes the next cooldown's occurrence row.

#### Scenario: The row that opens a condition is its first cooldown's occurrence row

- **WHEN** a run row reaches the condition's recurrence threshold, the count of recurrences that
  opens it, so the condition opens and stops its scope taking new items
- **THEN** that row is the first cooldown's occurrence row, and each probe row of that cooldown
  names its identifier

### Requirement: What ends a probe row

A probe row SHALL end only as these requirements say: *A run row or a void row ends a probe row,
whichever is first*; *A probe row that the judgement row leaves out has ended*; *A probe row whose
occurrence row counts in no cooldown ends*; and, where its condition clears other than by a probe
run, *A clear without a probe ends only its condition's probe rows*. A lapse is an end by a void row.

#### Scenario: An end accepted late into yesterday's partition is read

- **WHEN** an Igor has read yesterday's partition before a void row or run row, stamped just
  before midnight, is accepted into it
- **THEN** once that Igor reads the partition again, it reads as ended the probe row that the void
  row or run row ends

### Requirement: A probe row holds its scope until the reader reads its end

A probe row SHALL hold the scope of the condition key it names, as each Igor sees the log, until
that Igor's read shows the row's end, one of the ends *What ends a probe row* lists.

#### Scenario: A probe row of an earlier cooldown holds the scope after a later occurrence

- **WHEN** a probe row of one cooldown is unended, its void row still on its way, and a meeting run
  row starting the next cooldown lands
- **THEN** no Igor takes a probe item of the new cooldown until its own read shows that probe row
  ended, so no probe item of the new cooldown is judged meanwhile

#### Scenario: A row whose Igor died lapses

- **WHEN** an Igor dies after its probe row decided, before its run row or void row
- **THEN** the row holds the scope until it lapses: another Igor, reading it more than 20 minutes
  after the newest stamp in it or its keepalives, appends a void row naming it, and every Igor
  whose read shows that void row reads the probe row as ended

#### Scenario: A probe row whose run row and void row are both refused holds the scope until its lapse

- **WHEN** an Igor's probe row has landed, whether or not it then took the item, and the state
  branch then refuses every write, so that neither a run row nor a void row naming it lands
- **THEN** the probe row holds the scope until it lapses
- **AND** it lapses once the branch accepts writes again and any Igor of the scope, including the one
  that wrote the probe row, lands a void row naming it
- **AND** no cooldown starts from that probe, and once the row
  lapses the probe is due again at once, since its cooldown has already passed

### Requirement: A run row or a void row ends a probe row, whichever is first

A probe row SHALL have one end. Where the log holds its run row or a void row naming it, that end
SHALL be the first of them in storage order, even where an earlier read showed another end. A clear
without a probe may be the end even then, as *A clear without a probe ends only its condition's
probe rows* says. A run row that does not name the probe row SHALL NOT end it.

#### Scenario: A run row that lands after another end was read is the end

- **WHEN** an Igor reads a probe row as ended because a row filed late left its occurrence row in no
  cooldown, and the probe item's run row then lands
- **THEN** that Igor and one that first reads the log afterwards both take the run row as the probe
  row's end

#### Scenario: A run that began before the probe row does not end it

- **WHEN** a run of item X began before an Igor appended a probe row to take X as a probe item, and
  that run's row lands after the probe row
- **THEN** the probe row still holds the scope: that run row does not name the probe row, and a run
  row ends only a probe row it names

#### Scenario: A void row that lands ahead of the probe row it names still ends it

- **WHEN** an Igor gave up on its probe-row append and appended a void row naming that probe row,
  the void row landed, and the store then accepts the probe row, after the void row in storage order
- **THEN** the probe row is ended, and holds no scope

### Requirement: A run row settles only as its probe row's end

A run row that is not marked as ended by a stop SHALL settle for a probe row, counting in that row's
cooldown as meeting its condition or as clearing, where and only where it is that row's end under *A
run row or a void row ends a probe row, whichever is first*.

#### Scenario: A run row after a void row naming its probe row settles nothing

- **WHEN** the log holds a void row naming a probe row and, after that void row in storage order, a
  run row that names the same probe row and meets the condition, though no requirement here lets an
  Igor run an item whose probe row it voided
- **THEN** every reader reads that run as settling nothing: it neither stops the scope again nor
  starts a cooldown, and the cooldown is judged from its other probe items

#### Scenario: A run row that is its probe row's end settles

- **WHEN** a probe item's run row is the first row in storage order that ends its probe row, and
  it counts as clearing
- **THEN** it counts as clearing in that probe row's cooldown, judged with the cooldown's other
  probe items

#### Scenario: A run row after a lapse settles nothing

- **WHEN** an Igor's keepalives fail for 25 minutes, another Igor voids its probe row as stale, and
  the first Igor's run row is then filed after that void row in storage order, meeting the condition or
  counting as clearing
- **THEN** the run neither stops the scope again nor clears the condition, starts no cooldown, and
  the cooldown is judged from its other probe items

#### Scenario: A run row filed late ahead of the void row is its probe row's end

- **WHEN** an Igor other than a probe row's own voids it as stale just after midnight, and the probe row's run
  row, which its append stamped before midnight, is accepted afterwards into the earlier day's
  partition, which comes before the void row's partition in storage order
- **THEN** the run row is the probe row's end and settles, and it is judged together with any
  probe item taken after the void row landed

#### Scenario: A run row that lands before any void row settles

- **WHEN** an Igor's keepalives fail for 25 minutes, no Igor has yet voided its probe row, and its
  run row lands
- **THEN** the run row is its probe row's end and settles, however old the probe row's newest stamp

### Requirement: A held scope stops only claims and bids

While a probe row holds its key's scope for an Igor, that Igor SHALL NOT take a new item there, in
the sense of *A condition that recurs stops the affected scope from taking new work*, nor bid there
for a probe, save that an Igor whose own row decides may bid for the other conditions its item would
probe and, once its row for each decides, take the item. The hold SHALL stop nothing else; the open
condition's own rules decide what else may go on.

#### Scenario: A held scope stops claims and bids, nothing else

- **WHEN** a probe row holds a key's scope, and in that scope the loop has an action to take that
  needs no claim, which the open condition's rules let go on
- **THEN** no Igor takes a new item there, save the bidding Igor its probe item, and none bids for
  a probe there, while the hold does not stop the action

#### Scenario: The bidding Igor still takes its probe item and bids for its further keys

- **WHEN** an Igor's probe row holds a key's scope, and the item it bid for probes a further key
- **THEN** that Igor, as the row's own bidder, still bids for the further key and, once its rows
  decide, takes the item

### Requirement: A clear without a probe ends only its condition's probe rows

Where a condition clears without a probe, that is, other than by a probe run, each of its probe rows
naming an occurrence row from before the clear SHALL end, even one landing after the clear. Once a
log row records the clear, those probe rows SHALL stay ended, even if the condition reopens. Where
the row's item also has a probe row for another key, whose condition is open, the clear SHALL NOT
end that other row. The item's run row SHALL still end it and count as any probe row's end does.

#### Scenario: A probe row holds nothing once its condition clears without a probe

- **WHEN** a condition has a discriminator, a value that identifies what its fault was seen on, such
  as a credential's hash
- **AND** its scope yields a new discriminator, which clears the condition, while its probe item runs
  and the probe row is unended
- **THEN** for every Igor that reads the condition cleared, the probe row has ended and holds
  nothing, and this condition no longer stops the scope taking new items
- **AND** where the item probes other keys too, whose conditions have not cleared, its run row still
  ends their probe rows and counts in their cooldowns

#### Scenario: A probe row that lands after a clear without a probe holds nothing

- **WHEN** an Igor's probe-row append is under way as its condition clears without a probe, and the
  row, naming the occurrence row from before the clear, lands after the clear
- **THEN** the row holds nothing, even where the condition reopens before its void row lands, and
  its Igor, finding at its reread that the condition cleared during its row's cooldown, takes no item and voids the
  row, whether or not the condition has reopened by then

#### Scenario: A probe row ended by a clear stays ended when its condition reopens

- **WHEN** a condition's probe item is running, the condition clears without a probe, as by a new
  discriminator, and it opens again before that item's run row lands
- **THEN** the earlier probe row holds nothing and is no unended row of an earlier cooldown, so
  the reopened condition's probe falls due as its own cooldown allows, while the earlier run, a run
  under way in a scope the reopened condition stops, ends once its Igor reads that stop, as *A stop ends the runs under way in its scope as handoffs* has it

### Requirement: A clear no row records lasts as long as its discriminator

A clear by a new discriminator that no row in the log carries SHALL hold only until the scope again
yields the one the condition was observed against. The condition, its probe rows and their runs SHALL
then be read as if that clear had not happened. No Igor SHALL write a row only to record such
a clear.

#### Scenario: An old credential returns before any row carries the new one

- **WHEN** a seat's credential is replaced while the probe item of its credential condition runs, and
  the old credential is put back before any row in the log carries the new one's hash
- **THEN** every Igor, one that restarted meanwhile included, reads the condition as stopping the
  seat and the probe row as holding it until its run row, a void row or a lapse ends that row
- **AND** a run row naming the probe row that landed in between settles as its probe row's end
- **AND** no row was written to record the clear or its undoing

#### Scenario: An old credential returns once a row carries the new one

- **WHEN** a seat's credential is replaced while the probe item of its credential condition runs, a
  run row carrying the new credential's hash lands, and the old credential is then put back
- **THEN** the condition stays cleared, and the probe row stays ended

### Requirement: A clear without a probe makes the run no probe of its condition

Where a clear other than by a probe run ended a condition's probe row, every row of that probe row's
item's run SHALL count, for that condition alone, as a row of a run that never probed it.

#### Scenario: The run of a probe row a clear ended counts as any run's

- **WHEN** something other than its probe clears a condition while its probe item runs, and the
  item's run then writes its rows
- **THEN** for that condition every one of those rows, the run row that names the probe row
  included, counts as it would had the run never been a probe of that condition

### Requirement: The first unended probe row in storage order decides who takes its item

In a reader's read, a probe row SHALL decide for its key while it is first in storage order among
the unended probe rows of its own cooldown, that cooldown is current and no earlier cooldown's probe
row is unended. Deciding names the one Igor that may take the item; whether it does is for
*Exactly one Igor takes a due probe, decided by the log
after it writes*.

#### Scenario: Storage order, not stamps, picks the deciding row

- **WHEN** Igor A's and Igor B's probe rows for one key and cooldown are unended, A's filed first in
  storage order though B's carries the earlier stamp
- **THEN** every Igor that reads both reads A's row as deciding, and B takes no item

### Requirement: A probe's append deadline and probe settle interval are fixed in code

The append deadline, 30 seconds, is how long an Igor waits for a probe row's or keepalive's
append before treating it as failed; a probe row's append is not retried. The probe settle
interval is 5 minutes 30 seconds. It is not the claim settle interval,
which every spec that says only "settle interval" means. Both SHALL be fixed in code, the same for
every role.

#### Scenario: An append past its deadline counts as failed

- **WHEN** an Igor's probe-row append has not landed by the append deadline
- **THEN** the Igor treats the append as failed

#### Scenario: The probe settle interval covers a row stamped before midnight on a slow clock

- **WHEN** Igor B's probe row lands just after midnight, and Igor A, whose clock runs up to 5
  minutes slower than B's, begins a probe row up to 5 minutes later and stamps it before
  midnight, and A's append lands within the append deadline
- **THEN** A's row is ahead of B's in storage order, and B's read after the probe settle interval
  shows it

#### Scenario: Every Igor waits the same probe intervals

- **WHEN** two Igors in a scope run roles whose configurations set different intervals
- **THEN** both use the same append deadline and probe settle interval, the ones Igor's code
  fixes

#### Scenario: The probe settle interval is 5 minutes 30 seconds

- **WHEN** an Igor's probe row lands
- **THEN** that Igor rereads the log 5 minutes 30 seconds after the row lands, by its own clock:
  the 30-second append deadline plus 5 minutes, which is longer than twice the deadline

### Requirement: A probe is due once its cooldown has passed and no probe row holds the scope

The probe of a condition that clears by a probe item SHALL be due while its cooldown has passed, no
probe run row of the cooldown has met the condition or counted as clearing, and no probe row for the
condition's key, even an unended one of an earlier cooldown, holds the scope. An Igor SHALL bid for
a probe only where it reads the probe as due.

#### Scenario: A probe held by an earlier cooldown's row is not due

- **WHEN** a condition's cooldown has passed, and a probe row of an earlier cooldown has not ended
- **THEN** the probe is not due, and no Igor bids for it until that row ends

#### Scenario: A probe is due once its cooldown passes with nothing holding the scope

- **WHEN** a condition's cooldown has passed, no probe run row of the cooldown has met the condition
  or counted as clearing, and every probe row for its key has ended
- **THEN** the probe is due

### Requirement: Exactly one Igor takes a due probe, decided by the log after it writes

An Igor that finds a probe due SHALL append a probe row and reread the log a probe settle interval
after it lands. It SHALL take the item if that read shows its row deciding for each key and no probe
run row of the cooldown that met the condition or counted as clearing, and if its claim holds;
otherwise it SHALL NOT.

#### Scenario: Two Igors find the probe due together

- **WHEN** two Igors in one scope read the probe as due, and each appends a probe row that lands
  within its deadline, away from midnight
- **THEN** only the Igor whose row comes first in storage order takes an item
- **AND** the other takes no item and appends a void row naming its own row

#### Scenario: A row that lands later does not change who decides

- **WHEN** an Igor's probe row is the first unended one in storage order, and another Igor's row
  is filed after it in storage order
- **THEN** the first Igor's row still decides, for every Igor that reads both

#### Scenario: No bid follows a settling run row

- **WHEN** a probe item's run row in a cooldown has met the condition or counted as clearing
- **THEN** no Igor bids for that cooldown's probe, and an Igor whose bid began on an earlier read,
  and whose reread comes after that row landed, takes no item and voids its row

### Requirement: One Igor at a time takes a condition's probe item

While the probe row of an Igor that took a probe item is unended, no other Igor SHALL take a probe
item for that condition; once that row has ended, the probe can be due again. Should a second item
be taken beside the first all the same, by a path these rules missed, the two SHALL be judged together
under *A condition's probe items are judged together*.

#### Scenario: A probe item under way keeps other Igors from taking one

- **WHEN** an Igor took a probe item and its probe row is unended, and another Igor in the scope
  reads the log
- **THEN** that other Igor reads the probe as not due, bids for none and takes no probe item

### Requirement: An Igor that bid for a probe and takes no item voids its row

An Igor that appended a probe row and takes no item SHALL append a void row naming it, including
when its row loses to a row earlier in storage order, its read fails, its row decides for one key
and not another, or its claim on the item is lost to somebody else.

#### Scenario: A failed read or a lost claim voids the row

- **WHEN** an Igor's read after the probe settle interval fails, or its row decides and its claim
  on the item is lost to somebody else
- **THEN** it takes no item, and appends a void row naming its row

#### Scenario: A probe row nobody is taking does not hold the scope

- **WHEN** the probe row that decided has ended, and other Igors' probe rows for the same
  condition are still in the log, each with its void row landed
- **THEN** none of those rows holds the scope, and the next item may probe

### Requirement: A probe-row append that failed takes no item

An Igor whose probe-row append failed, or whose append's outcome it cannot tell, SHALL take no item,
and SHALL append a void row naming the row it tried to write.

#### Scenario: A failed append takes no item

- **WHEN** an Igor's probe-row append fails, or it cannot tell whether the append landed
- **THEN** it takes no item, and appends a void row naming the row it tried to write

#### Scenario: A probe row the state branch refused holds nothing

- **WHEN** the state branch refuses an Igor's probe-row append, and then refuses its void row
- **THEN** it takes no item, no row of that attempt holds the scope, no cooldown starts from it,
  and the probe stays due

### Requirement: An Igor that took a probe item and ends with no run row voids its row

An Igor that took a probe item and ends it without appending a run row, as when the comment
announcing its claim fails to post, its worker cannot start, or a condition other than the one it
probes stops the item's scope before the worker runs, SHALL append a void row naming its probe row,
so that the row stops holding the scope before its lapse.

#### Scenario: A probe item whose worker cannot start voids its row

- **WHEN** an Igor has taken a probe item whose worker cannot start, and no run row is appended
- **THEN** it appends a void row naming its probe row, and the row no longer holds the scope

### Requirement: An Igor keeps its probe row alive until the row ends

From starting its probe row's append until its run or void row lands or it gives up appending that
row, an Igor SHALL append a keepalive row naming it every 5 minutes, the keepalive interval, fixed
in code, each within the 30-second append deadline. Where
one fails, it SHALL keep trying until one lands or the next is due; its bid or run goes on.

#### Scenario: A failed keepalive is tried again before the next is due

- **WHEN** an Igor's keepalive append fails, and its retry lands 2 minutes after the failed one
  was due, before the next is due
- **THEN** the retry's stamp is 7 minutes after the stamp before it, within the 10 minutes that a
  live row's stamps can be apart, one interval for the failed keepalive and one for its retry,
  and no Igor reads the row as stale

#### Scenario: A probe run longer than the lapse bound keeps its row

- **WHEN** an Igor's probe item runs for two hours, and its keepalive rows land every 5 minutes
- **THEN** its probe row holds the scope until its run row lands, and no Igor voids it as stale

#### Scenario: A role's intervals leave the keepalive interval unchanged

- **WHEN** a role sets every interval it may set
- **THEN** its Igor appends a keepalive every 5 minutes, the same interval a role that sets no
  interval gets

### Requirement: A keepalive row settles, spends and revives nothing

A keepalive row SHALL settle nothing and spend nothing, and SHALL bring no ended probe row back.

#### Scenario: A keepalive row settles and spends nothing

- **WHEN** a keepalive row lands for a probe row whose condition is open
- **THEN** it neither meets nor clears the condition, and spend attribution counts no spend for it

#### Scenario: A keepalive after a lapse revives nothing

- **WHEN** an Igor's keepalives fail for 25 minutes, another Igor voids its probe row as stale, and
  a keepalive naming the row then lands, whether one its Igor gave up earlier or a new one
- **THEN** the probe row stays ended and holds no scope, whatever stamp the keepalive carries

### Requirement: A stale probe row lapses by a void row, not by its age

A probe row is stale to an Igor whose clock shows its newest stamp, the row's own or a keepalive's,
as more than 20 minutes old. An Igor that reads an unended stale probe row SHALL append a void row
naming it, unless the Igor is still working that row's item, and the row lapses where
that void row is its end. The 20 minutes, the probe lapse bound, SHALL be fixed in code.

#### Scenario: A dead Igor's row lapses once another Igor voids it

- **WHEN** an Igor dies while working a probe item, and another Igor in the scope reads the probe
  row more than 20 minutes, by its own clock, after the newest stamp in the row or its keepalives
- **THEN** that Igor appends a void row naming the probe row, and once a read shows the void row
  the probe row has ended and the probe can be due again

#### Scenario: A stale row holds its scope until a void row lands

- **WHEN** an Igor reads a probe row 25 minutes after its newest stamp, and the append of its void
  row fails
- **THEN** the probe row still holds the scope for every Igor, that one included, and the next
  Igor to read the row as stale appends a void row naming it

#### Scenario: An Igor working a probe item does not void its own row

- **WHEN** every keepalive append of an Igor working a probe item has failed for 25 minutes, and its
  next periodic read shows its probe row unended
- **THEN** it appends no void row for that row, and its run goes on

#### Scenario: Two Igors void one stale row

- **WHEN** two Igors each read one probe row as stale, and both their void rows land
- **THEN** the first of the two in storage order is the probe row's end, and the second changes
  nothing

#### Scenario: A row whose keepalives all fail lapses while its run goes on

- **WHEN** every keepalive append of an Igor working a probe item fails for 25 minutes, and
  another Igor voids its probe row as stale
- **THEN** its run goes on until its own Igor's read of the log shows the row ended, and another
  Igor may take a probe item for the condition meanwhile
- **AND** at that read the run, no longer the condition's probe item, ends as *A stop ends the runs under way in its scope as handoffs* has it; its run row, marked as ended by a stop and filed after the void row, settles nothing

#### Scenario: A reader's clock within the skew does not lapse a live row

- **WHEN** a probe row's Igor is still working its item, its keepalives landing, and another
  Igor's clock runs 5 minutes ahead of the first Igor's host
- **THEN** that other Igor appends no void row for the row: it reads the row's newest stamp as at
  most 15 minutes 30 seconds old, which is 10 minutes between a live row's stamps, 30 seconds
  for the newest to land and 5 minutes of skew

#### Scenario: A role's intervals leave the probe lapse bound unchanged

- **WHEN** a role sets every interval it may set, among them its claim settle interval and the
  wait before it takes an item again that a person stopped
- **THEN** its Igor voids another Igor's probe row only where the row's newest stamp is more than
  20 minutes old, the same bound a role that sets no interval gets

### Requirement: An item that would probe several conditions bids for them one at a time

An Igor whose item would probe several conditions SHALL bid for them one at a time, in key order,
ascending by the bytes of each key. It SHALL append its row for the next key only once its row for the previous key decides,
winning that key, and SHALL take the item only once its row for each key decides.

#### Scenario: One item probing two conditions

- **WHEN** an Igor's item would probe both a role's condition and a seat's, and the role's key
  sorts first
- **THEN** it appends its probe row for the role's key, and appends one for the seat's key only
  once that row decides
- **AND** where its seat row then does not decide, it takes no item and voids both rows

### Requirement: A due probe is eventually taken

Once the cooldown of a condition that clears by a probe item has passed, while some Igor in the
scope keeps running, has an item it would take and has a clock within 2.5 minutes of GitHub's, one
Igor SHALL eventually take a probe item. This holds wherever appends eventually stop failing, stop
passing their deadline and stop landing ahead at midnight, claims stop being lost to somebody else,
and reads of the log stop failing and stop missing rows that had landed.

#### Scenario: A due probe is taken

- **WHEN** the cooldown of a condition that clears by a probe item has passed, and some Igor in the
  scope keeps running, has an item it would take and has a clock within 2.5 minutes of GitHub's
- **THEN** one Igor takes a probe item, once four things hold: every append lands within its deadline;
  none lands, at midnight, in the earlier day's partition ahead of rows already read; claims are no
  longer lost; and reads of the log no longer fail or miss rows that had landed

### Requirement: Every bid for a probe is decided on its own

Processes of one role are one Igor under `role-config`, yet two bids for one probe can come from one
Igor: one from `igor run` and one from the process serving its role, or two from that process. Each
bid SHALL follow these requirements as if it came from an Igor of its own, and SHALL count as its
own only the probe row it appended, never another bid's row for the same item.

#### Scenario: Two bids from one process for one probe

- **WHEN** the process serving `backend` makes two bids for one probe, each appending a probe row
- **THEN** only the bid whose row comes first in storage order takes an item

#### Scenario: Two processes of one role find the probe due together

- **WHEN** `igor run backend` and the process serving `backend` both read the probe as due, and
  each appends a probe row
- **THEN** only the process whose row comes first in storage order takes an item
- **AND** the other takes no item and appends a void row naming its own row

### Requirement: A condition's probe items are judged together

For a condition that clears by a probe item, a cooldown's probe items SHALL be judged together once
every probe row of the cooldown in the log has ended. *A cooldown's verdict is clear, stop again or
probe again* gives the verdict.

#### Scenario: A clearing run does not clear while another probe row is open

- **WHEN** two probe items of one cooldown run, and the run row of the one that counts as clearing
  lands while the other's probe row has not ended
- **THEN** the condition does not yet clear, and is judged once that probe row ends

#### Scenario: A probe item still running is judged with the others

- **WHEN** two Igors, A and B, have each taken a probe item of one cooldown, and B's run row, counting
  as clearing, lands while A's item still runs and A's probe row has not ended
- **THEN** the condition is not judged until two things hold: a probe settle interval has passed
  since the judging Igor first read B's run row, and A's probe row has ended
- **AND** A's probe item is then judged with B's

### Requirement: A cooldown's verdict is clear, stop again or probe again

The verdict on a cooldown's probe items SHALL be to clear the condition where a probe run counting
in the cooldown counts as clearing and none meets the condition, and to stop the scope for the next
cooldown where one meets it. Where no probe run counting in the cooldown does either, there SHALL be
no verdict and no judgement row, and an Igor of the scope SHALL take the probe again.

#### Scenario: A meeting probe run outweighs a clearing one

- **WHEN** two probe items of one cooldown each have a run row that ends its probe row, and one run
  counts as clearing while the other meets the condition
- **THEN** the condition does not clear, and the scope stops for a longer cooldown

#### Scenario: A meeting run that lands first still outweighs a clearing one

- **WHEN** two probe items of one cooldown run, the run row of the one that meets the condition
  lands first, and the other's run row, which counts as clearing, lands after
- **THEN** the condition does not clear, and the scope stops for a longer cooldown

#### Scenario: A cooldown whose probe runs observed nothing gets no verdict

- **WHEN** every probe row of a cooldown has ended, and no probe run counting in it met the
  condition or counted as clearing, as where the probe row of its one probe item was voided
- **THEN** no judgement row is written, the probe is due again, and an Igor of the scope takes
  it again, with an item it has already probed with or another

### Requirement: In a stopped scope, only probe runs settle its condition

While a condition that clears by a probe item stops its scope, only a probe run row that ends its
probe row SHALL count toward it. Every other row filed in storage order after the row that stops the
scope, until a judgement row or another row clears the condition, SHALL count as nothing, unless *A
row may clear a stopped condition at once* has it clear the condition.

#### Scenario: A run's row whose append raced the stop counts as nothing

- **WHEN** condition C, which clears by a probe item, stops a role while the role has a run whose
  item isn't C's probe item, even if it is another condition's
- **AND** that run's row was already on its way to the log, and lands after the stop, showing that C
  recurred in the run or that it didn't
- **THEN** the row neither clears C nor counts as a recurrence of it, and starts no cooldown of C;
  C's cooldown is judged from its probe items as though the row had not landed

#### Scenario: A check row that clears nothing counts as nothing

- **WHEN** a `check` row lands while the condition stops its scope, meeting the condition or not,
  and no requirement has it clear the condition at once
- **THEN** it neither clears the condition nor counts as a recurrence, and starts no cooldown

### Requirement: A row may clear a stopped condition at once

While a condition that clears by a probe item stops its scope, a row of that scope SHALL clear it at
once where the row's discriminator, such as a credential's hash, differs from the one the condition
was observed against, or where another requirement says the row does so. Both are a *clear without a
probe*: no judgement of probe runs made it. A run row marked as ended by a stop, or counted as
nothing by *A run the model never answered counts as nothing*, SHALL NOT clear it either way.

#### Scenario: A token check inside a stop clears at once or counts as nothing

- **WHEN** a seat's credential condition stops the seat, and a row lands that records a check of the
  seat's token, a check that takes no item
- **THEN** the row clears the condition at once, a clear without a probe that ends the condition's
  probe rows, where another requirement says that the result the row records clears the condition
- **AND** in every other case, as where the token was refused or the check failed, the row
  counts as nothing: it neither counts as a recurrence nor enters any judgement

### Requirement: A stop ends the runs under way in its scope as handoffs

In this requirement a stop is a condition's, never a person's stop of an item (`work-claiming`).
Where a condition that clears by a probe item stops a scope, each run under way there SHALL end once
its Igor reads the stop, save a run on that condition's probe item whose probe row has not ended. The
run SHALL publish no more of its work and SHALL be handed off, as is any run that cannot go on.

#### Scenario: A run under way when its role stops ends as a handoff

- **WHEN** condition C, which clears by a probe item, stops a role while the role has a run under way
  whose item isn't C's probe item, even if it is another condition's
- **THEN** that run's Igor ends the run at its first read of the log that shows the stop, and from
  then the run makes no push, pull request, review request or label, and no comment that carries its work
- **AND** the Igor posts the handoff that `graceful-handoff`'s *An Igor never goes silent on a
  claimed item* requires and gives the claim back as `work-claiming`'s *A claim that cannot be
  kept is given back, out loud* requires
- **AND** the run's row records its cost and outcome as any run row does, is marked as ended by
  a stop, and neither meets nor clears any condition
- **AND** once the role takes items again, the handoff does not keep the item from being a
  candidate, even with no reply to the handoff. `work-triage`'s *An item handed back is not
  re-worked until something answers* does not hold back an item whose handoff has a cause that lies
  with the Igor, such as an unset seat token. A condition stopping the Igor's role or seat is
  another such cause, since that stop would have ended a run of any item

#### Scenario: An item whose worker has not started has no run under way

- **WHEN** an Igor has taken an item and reads a stop of the item's scope before it starts the
  item's worker
- **THEN** it starts no worker, writes no run row, and hands the item off and gives the claim back as
  for a run under way
- **AND** where the item is a probe item of another condition, it voids the item's probe row as *An
  Igor that took a probe item and ends with no run row voids its row* requires

#### Scenario: A probe item's run goes on through the stop

- **WHEN** a condition that clears by a probe item stops a role while that condition's probe item
  runs and its probe row has not ended
- **THEN** the probe item's run goes on and publishes as any run does

#### Scenario: A condition that takes no probe ends no run

- **WHEN** a condition that does not clear by a probe item, so takes no probe, stops a scope
  while a run there is under way
- **THEN** that run goes on, as the condition's own rules have it

### Requirement: A run row marked as ended by a stop counts as nothing

The run row of a run that a stop ends SHALL be marked as ended by a stop, whether the stop is a
condition's (*A stop ends the runs under way in its scope as handoffs*) or a person's stop of the
run's item (`work-claiming`). A run row marked so SHALL count as nothing for every condition: it
settles no condition and changes no count. It still ends the run's probe rows.

#### Scenario: Another condition's probe item ended by a stop settles nothing

- **WHEN** a seat's condition, which clears by a probe item, stops a seat while a probe item of a
  role's condition runs on it
- **THEN** the run ends and writes its run row, marked as ended by a stop, which ends its probe
  row for the role's condition
- **AND** whatever the run observed before it ended, that row settles nothing for the role's
  condition, so the role's probe can be taken again in the same cooldown

#### Scenario: A probe item a person stops settles nothing

- **WHEN** a condition on a seat's refused credential has stopped the seat, its cooldown has passed,
  an Igor has taken one probe item, and a person stops that item while its worker runs
- **THEN** the run's row is marked as ended by a stop and ends the item's probe row
- **AND** whatever the run observed before it ended, the condition stays open: no judgement row is
  written, and no new cooldown starts
- **AND** since no probe row holds the seat now, the probe is due again, and an Igor of the scope
  takes it with another item

#### Scenario: A run a person stops leaves a condition's count as it was

- **WHEN** a condition on a seat's refused credential opens at three refused runs in a row, two have
  been refused, and a person stops the next run on the seat before the provider has answered it
- **THEN** that run's row neither adds to the count nor sets it back to zero, so one more refused
  run opens the condition

### Requirement: A run under way rereads the log once per keepalive interval

An Igor with a run under way SHALL read the log, as *An Igor's reread after its probe row lands is
fresh, in storage order* reads it, at least once per keepalive interval, the interval of *An Igor
keeps its probe row alive until the row ends*. Once such a read shows a stop, *A stop ends the runs
under way in its scope as handoffs* ends the run. A read that fails SHALL NOT end the run.

#### Scenario: A stop is read within a keepalive interval

- **WHEN** condition C, which clears by a probe item, stops a role while the role has a run under way
  whose item isn't C's probe item, even if it is another condition's
- **THEN** that run's Igor reads the stop within one keepalive interval of the stop's row landing,
  and ends the run

#### Scenario: A failed periodic read leaves the run going

- **WHEN** an Igor's periodic read of the log fails while its run is under way
- **THEN** the run goes on, and the Igor reads the log again within a keepalive interval

### Requirement: A run rechecks the stop just before each write that publishes its work

Just before each write by which a run publishes its work, such as a push, its Igor SHALL read the
log as *An Igor's reread after its probe row lands is fresh, in storage order* reads it. Where the
read shows a stop by which *A stop ends the runs under way in its scope as handoffs* ends the run,
the Igor SHALL NOT make the write. A write made SHALL NOT be undone.

#### Scenario: A stop that lands before the push stops the push

- **WHEN** a run's worker has finished, and a condition that clears by a probe item stops its role
  before the run pushes
- **THEN** the read just before the push shows the stop, and the run pushes nothing and ends

#### Scenario: A write made before the stop is read stays made

- **WHEN** a run has pushed, and the read just before its next write, opening its pull request,
  shows a condition that clears by a probe item stopping its role
- **THEN** the run opens no pull request and ends, its push stays on the branch it pushed to,
  and its handoff links that branch, as `graceful-handoff`'s *A handoff states what was done,
  what remains, and who could continue* has a handoff link partial work

#### Scenario: The handoff of a run a stop ends waits on no read

- **WHEN** a condition's stop ends a run, and the log cannot be read when its Igor comes to post the
  handoff
- **THEN** the Igor posts the handoff and gives the claim back all the same: neither publishes
  the run's work

### Requirement: A failed read before a publishing write ends the run

Where the read that *A run rechecks the stop just before each write that publishes its work*
requires fails, the Igor SHALL NOT make the write, and SHALL end the run in every respect as *A stop
ends the runs under way in its scope as handoffs* ends one: handed off, publishing no more, and with
a run row marked as ended by a stop.

#### Scenario: A failed read before a write ends the run as a handoff

- **WHEN** a run's worker has finished, and the read of the log just before the run's push fails
- **THEN** the run, a probe item's included, pushes nothing and is handed off, its handoff saying
  that it could not read the log, and its run row is marked as ended by a stop and counts as nothing
- **AND** where the append of its run row fails as the read did, the run's probe rows stay unended
  until they lapse

### Requirement: A probe row whose occurrence row counts in no cooldown ends

A probe row with no run or void row in the log SHALL end, holding no scope, once a read shows its
occurrence row neither starting a cooldown nor being a later meeting row of one, under *A later
meeting row of a cooldown is no further recurrence*.

#### Scenario: A probe row ends when a row filed late undoes its occurrence row

- **WHEN** a row opens a condition, an Igor's probe row names it as its occurrence row, and a row
  of the same scope observing it without the condition, accepted late at midnight, is then filed
  ahead of the opening row, so the condition no longer opens there
- **THEN** on the next read the probe row has ended and holds nothing
- **AND** if its item's run row or a void row naming it lands later, every read from then on takes
  that row as its end instead

### Requirement: A probe row a run or void row ended keeps that end

A probe row's run row or void row SHALL be its end though its occurrence row counts in no cooldown.
In that case, a run row that is the end and met the condition SHALL open the condition, at the run
row's own place in storage order, and start a cooldown. Where the condition is already open at that
place, the run row SHALL count as nothing.

#### Scenario: A meeting probe run row that stands opens the condition again

- **WHEN** a probe item's run row met the condition and ended its probe row, and a row filed late
  at midnight then means the condition no longer opens at that probe row's occurrence row
- **THEN** the probe row keeps the end its run row gave it, and that run row is the occurrence that
  opens the condition at it, starting a new cooldown

#### Scenario: A meeting probe run row that lands later opens the condition too

- **WHEN** a probe row has ended because its occurrence row counts in no cooldown, and its item's run
  row then lands, meeting the condition, at a place where the condition is not open
- **THEN** that run row opens the condition and starts a new cooldown

#### Scenario: One such run row is enough

- **WHEN** the run row that opens the condition again is the only row that met it since it last
  cleared
- **THEN** the condition opens all the same, an exception to the rule that a first occurrence opens no
  condition, which *A condition that recurs stops the affected scope from taking new work* states

#### Scenario: A second meeting run row counts as nothing

- **WHEN** two probe items named one occurrence row, which now counts in no cooldown, and both their
  run rows end their probe rows and met the condition
- **THEN** the first of the two in storage order opens the condition, and the second counts as nothing

### Requirement: The App-credential condition does not clear by a probe item

As an exception to the requirement *A condition clears by not recurring, and a probe is what
observes that*, the Igor-scoped condition on a refused GitHub App credential SHALL clear as
`surface-adapter` says, never by a probe item: no Igor takes a probe item for it, and it has no
cooldown. The rules this capability states only for a condition that clears by a probe item SHALL
NOT apply to it.

#### Scenario: An accepted App credential clears its condition

- **WHEN** the Igor-scoped condition on a refused App credential is open, and the Igor's check of
  its App credential, made outside any item, finds that GitHub accepts it again; the check records a
  `check` row that does not meet the condition
- **THEN** the condition clears and the Igor takes work again, spending no item, though that row is
  no probe
- **AND** this is the recovery that the scenario *A credential refused mid-run stops new work and
  recovers* of `surface-adapter` describes

### Requirement: A judging read is made after the probe settle interval and is fresh

An Igor SHALL judge a cooldown only from a judging read that succeeds. A judging read SHALL be made
at least a probe settle interval, by the Igor's own clock, after its first read that showed a probe
run row of the cooldown that met the condition or counted as clearing, and SHALL read the log as *An
Igor's reread after its probe row lands is fresh, in storage order* reads it.

#### Scenario: A judging read shows a probe row landed before it

- **WHEN** a probe row of a cooldown has landed and its item still runs, and an Igor makes its
  judging read
- **THEN** the read shows that probe row, and the Igor judges nothing until it has ended

#### Scenario: A read before the probe settle interval judges nothing

- **WHEN** an Igor reads the log before a probe settle interval has passed, by its own clock, since
    its first read that showed a probe run row of the cooldown that met the condition or counted as clearing
- **THEN** it judges nothing from that read

#### Scenario: A judging read that fails judges nothing

- **WHEN** an Igor's judging read cannot read a partition dated, by the Igor's own clock,
  yesterday or later
- **THEN** it judges nothing, and appends no judgement row

### Requirement: A cooldown's judgement is a row in the execution log

The Igor that judges a cooldown SHALL append a judgement row naming the condition key, the
cooldown's occurrence row, the verdict and every probe row of the cooldown its judging read showed.
Every Igor SHALL take the cooldown's judgement from its first judgement row in storage order.

#### Scenario: A judgement row lists the probe rows it judged

- **WHEN** an Igor judges a cooldown whose log shows two probe rows, one ended by a clearing run row
  and one by a void row
- **THEN** it appends a judgement row naming the condition key, the occurrence row that started the
  cooldown, the verdict, that the condition clears, and both probe rows

#### Scenario: Two judgement rows for one cooldown agree

- **WHEN** a judgement row whose append ended with no answer lands late, after another Igor appended
  a judgement row for the same cooldown, and no run row landed between the two Igors' reads
- **THEN** both name the same verdict, though they may list different probe rows, as where a given-up
  probe row landed between the two reads
- **AND** every Igor takes the judgement from the first in storage order

#### Scenario: A run row filed late after the judgement changes no verdict

- **WHEN** a lapsed probe row's item is still running when its cooldown is judged as clearing, and its
  run row, which met the condition, is then filed late at midnight ahead of the void row that lapsed
  the probe row
- **THEN** the run row becomes the probe row's end, and the verdict stays the judgement row's: the
  condition stays cleared, and the run row starts no cooldown

#### Scenario: Two judgement rows that disagree

- **WHEN** two Igors each judge one cooldown, and between their reads the run row of a lapsed probe
  row is filed late ahead of the void row that lapsed it, so their judgement rows name different
  verdicts
- **THEN** every Igor takes the verdict of the first of the two in storage order

### Requirement: A probe row that the judgement row leaves out has ended

A probe row that its cooldown's first judgement row in storage order does not list SHALL be treated
as given up: it has ended, holds no scope and takes no item.

#### Scenario: A probe row that lands after the judgement row is given up

- **WHEN** a probe row whose append its Igor gave up lands once the cooldown's judgement row has
  been appended, yet ahead of that judgement row in storage order, which does not list it
- **THEN** every Igor that reads it treats it as given up: it holds no scope, and the judgement
  stands

#### Scenario: A probe row given up before judging leaves the judgement

- **WHEN** a condition's probe items have been judged, and a probe row lands after the judging,
  ahead in storage order of rows already read; its Igor had given up its append before the judging
- **THEN** that Igor takes no item and voids the row, and the judgement stands

### Requirement: A judgement row that does not land is written again

Where the append of a judgement row fails or ends unanswered, an Igor that later finds no judgement
row for the cooldown SHALL judge it again.

#### Scenario: A judgement row that fails to land is written again

- **WHEN** the Igor that judged a cooldown has its judgement row's append fail, or end with no
  answer
- **THEN** an Igor that next reads the log and finds no judgement row for the cooldown judges it
  again from the log and appends a judgement row

### Requirement: An Igor whose clock is more than 2.5 minutes off bids for no probe

Before each probe bid, keepalive, void row for another Igor's probe row and judging read, an Igor
SHALL compare the `Date` header of its latest response from GitHub with its own clock's reading when
that response arrived. While they are more than 2.5 minutes apart, a bound fixed in code, it SHALL
do none of those four, an exception to every requirement that has an Igor do one of them.

#### Scenario: An Igor whose clock is 3 minutes off bids for no probe

- **WHEN** an Igor's clock is 3 minutes behind the `Date` header of its latest response from
  GitHub, and a probe is due in its scope
- **THEN** it appends no probe row and takes no probe item
- **AND** it still takes an item that probes no condition

#### Scenario: An Igor whose clock is 3 minutes ahead judges no cooldown

- **WHEN** an Igor's clock is 3 minutes ahead of the `Date` header of its latest response from
  GitHub, and a cooldown's probe items look ready to judge
- **THEN** it appends no judgement row: its clock is more than 2.5 minutes from GitHub's
- **AND** it still takes an item that probes no condition

#### Scenario: An Igor whose clock steps back during a probe run stops its keepalives

- **WHEN** an Igor's clock falls 10 minutes behind GitHub's while its probe item runs, and stays
  that far off until its run row is written
- **THEN** it appends no keepalive meanwhile and its run goes on; where another Igor voids its
  probe row as stale before its run row lands, that run row settles nothing, and otherwise the
  run row is its probe row's end and settles

#### Scenario: An Igor whose clock is off voids no other Igor's row

- **WHEN** an Igor's clock is 30 minutes ahead of the `Date` header of its latest response from
  GitHub, and it reads another Igor's probe row whose newest stamp is 2 minutes old by GitHub's clock
- **THEN** it appends no void row for that row, though its own clock reads the stamp as 32
  minutes old

#### Scenario: An Igor whose clock is 1 minute off bids as usual

- **WHEN** an Igor's clock is 1 minute ahead of that header, and a probe is due in its scope
- **THEN** it bids for the probe as these requirements say

### Requirement: An Igor whose clock is off says so in its own output

While *An Igor whose clock is more than 2.5 minutes off bids for no probe* keeps an Igor from the
four acts it names, the Igor SHALL write the offset between its clock and GitHub's to its process's
output, not to the execution log.

#### Scenario: An Igor whose clock is off writes the offset to its output

- **WHEN** an Igor finds its clock 3 minutes off GitHub's before a probe bid
- **THEN** it writes to its own output that its clock is 3 minutes off, and appends no row about it
  to the execution log

## MODIFIED Requirements

### Requirement: A condition that recurs stops the affected scope from taking new work

Where handoffs repeatedly record one *cure key*, naming what would cure the fault, the scope that
key names SHALL stop taking new items until the condition clears. Its Igors SHALL say which key
stopped it and its cure.

A first occurrence opens no condition, with two exceptions. A refused GitHub App credential opens
the Igor-scoped condition, as the Igor can do no work. One probe run that shows the fault can open a
condition, as *A probe row a run or void row ended keeps that end* says.

#### Scenario: A recurring condition stops the scope

- **WHEN** one cure key has been recorded as the cause of a handoff enough times
- **THEN** the scope that key names takes no new items

#### Scenario: A first occurrence is not a condition

- **WHEN** a cure key is recorded for the first time, and neither exception holds
- **THEN** the scope goes on taking items

#### Scenario: A refused App credential stops at once

- **WHEN** GitHub refuses the Igor's App credential once
- **THEN** the Igor-scoped condition opens, and the Igor takes no new item

#### Scenario: The stop names its cure

- **WHEN** a scope stops on a condition
- **THEN** its Igor's report gives the cure key and what a person would have to change, and does not
  say only that the scope is unavailable

#### Scenario: The record says which kind of idle this is

- **WHEN** a cycle takes no work because a condition is open
- **THEN** the decision record names the condition and its key, distinctly from an exhausted
  budget, from pacing, and from an empty queue

### Requirement: A condition is rebuilt from the execution log alone

A condition SHALL be rebuilt from the execution log on the state branch, with no condition state
stored apart from that log. It is rebuilt from the run rows carrying its cure key and from the rows
an Igor appends about it for what no run shows, such as those of *The rows that record a probe*.
Every Igor appends to the one log, so Igors that hit one fault, under one cure key, share one
condition. Every row but a run row carries a kind naming what it is, so code that counts runs skips
it.

#### Scenario: One cure met by several Igors is one condition

- **WHEN** five Igors each hand back on the same cure key, having observed it against the same
  thing
- **THEN** it is one condition, counted once toward its recurrence and cleared once

#### Scenario: A probe is taken once

- **WHEN** a condition's cooldown has passed and one Igor's probe row decides, under *Exactly one
  Igor takes a due probe, decided by the log after it writes*
- **THEN** no other Igor takes a probe item for that condition until that probe row has ended

#### Scenario: The count survives the process

- **WHEN** a loop restarts while a condition is open
- **THEN** the condition and its count are read back rather than starting again from zero

### Requirement: A condition clears by not recurring, and a probe is what observes that

A condition SHALL clear by being observed not to recur, and SHALL need no outside signal of the
cure. After a cooldown an Igor of the scope SHALL take the condition's probe: the next item it
would take. An item whose run opened this or any other condition now due a probe SHALL come last.
One verdict on every probe item the cooldown had SHALL clear the condition or stop the scope for
longer.

A condition SHALL also clear at once when what its fault was seen on, its *discriminator*, is
replaced.

#### Scenario: A cured condition clears itself

- **WHEN** the cooldown passes and the probe item's run counts as clearing
- **THEN** the condition is closed and the scope resumes

#### Scenario: A condition still present backs off further

- **WHEN** the probe meets the same condition again
- **THEN** the scope stops again and the next cooldown is longer

#### Scenario: One item, not a resumption

- **WHEN** a scope is probing
- **THEN** one Igor of the scope takes one item, and no other Igor takes a probe item for the
  condition until that item's probe row has ended

#### Scenario: A changed discriminator clears without a probe

- **WHEN** a seat resolves a credential other than the one an open condition on that seat was
  observed against
- **THEN** the condition closes at once, without waiting for the cooldown and without spending
  an item

#### Scenario: The same credential still clears by probe

- **WHEN** the cooldown passes and the probe runs on the unchanged credential, and its run counts
  as clearing
- **THEN** the condition closes, exactly as it would for a condition carrying no discriminator

#### Scenario: The probe is not the item that tripped it

- **WHEN** the item being worked when a condition opened is suppressed, closed, or claimed by
  somebody else
- **THEN** the probe is whichever item the scope would take next, and the condition can still
  clear

#### Scenario: The probe skips the item in work when the condition opened

- **WHEN** the cooldown passes, and in one cycle an Igor could take the item in work when the
  condition opened and could also take another item
- **THEN** it bids for the probe with that other item, even where the item in work when the
  condition opened would be taken first

#### Scenario: The only item an Igor could take may be the probe

- **WHEN** the cooldown passes, and in a cycle that looked for every item, an Igor could take only
  the item in work when the condition opened: its checks before a claim rule out every other item,
  such as one that triage declined, a person stopped, the Igor deferred or somebody else holds, or
  the cycle's cap on triage left those other items out
- **THEN** it bids for the probe with that item
- **AND** where another Igor of the scope bids with another item, only one of the two is the probe

#### Scenario: An Igor told to work the item that opened the condition does not probe with it

- **WHEN** the cooldown passes, and a person has an Igor work one named item, the one in work when
  the condition opened, so that the Igor looks for no other
- **THEN** it does not bid for the probe with that item

#### Scenario: Two items that each opened a condition do not bar each other

- **WHEN** the probes of two conditions are due, and an Igor could take only two items, each the one
  in work when one of the conditions opened
- **THEN** it takes the first of the two items as it would any probe item, and bids with it for the
  probe of every due condition, the one its own run opened included
