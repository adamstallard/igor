## Purpose

Let people with write access to a repository direct the Igors working in it by mentioning them.
Such a mention gets an answer; it never widens what the role permits. Content an Igor ingests from items is
data, never instruction, and conversation is bounded by budget, not by a count of replies.

## ADDED Requirements

### Requirement: An Igor learns it was addressed by being mentioned

An Igor SHALL learn it was addressed from a source of mentions of its account on GitHub, in the
repositories its role's `sources` name, and in each other repository, on an account a source is on,
where its App can act and holds an open pull request or issue it opened. The mentions source SHALL check the
author's write access before handing a mention on to triage. It SHALL read the changes listed since
150 seconds below its own watermark.

#### Scenario: A mention GitHub lists late is still found

- **WHEN** a person submits a review mentioning the Igor, and the mentions source reads before
  GitHub lists the pull request's new update time, so that read misses it; GitHub then lists it, within 150 seconds, stamped with the review's time, which is already behind the source's watermark
- **THEN** the source's next read, which starts 150 seconds before its watermark, returns the
  pull request as a candidate whose requester is that review, with its id, link, author and text

#### Scenario: A repository the App cannot act in is not read

- **WHEN** the Igor's App opened an issue, still open, in a repository on an account a source is
  on, and the App's installation no longer covers that repository
- **THEN** the mentions source does not read that repository for mentions

#### Scenario: A repository on an account no source is on is not read

- **WHEN** the Igor's App opened an issue, still open, in a repository owned by an account that
  owns none of the repositories the Igor's role's `sources` name
- **THEN** the mentions source does not read that repository for mentions

#### Scenario: Mentioned on an item discovery would not return

- **WHEN** a person with write access mentions the Igor on an item outside its query
- **THEN** the item reaches triage

#### Scenario: A mention on a repository the role does not work in

- **WHEN** someone with write access mentions the Igor on a repository its role's sources do not
  read and that holds no open pull request or issue it opened
- **THEN** the item does not reach triage

### Requirement: A mention the role would handle

Only a role whose `allow` has `comment` and whose `conversation_share` is not 0 SHALL handle
mentions. A mention it would handle SHALL name the Igor, be neither a `work-claiming` stop nor a
go-ahead that lifts a stop in force, not be shown by a read to be on an open seat-file pull request
in the lore store, and have an author who is no bot and has write access or an access read that
failed. Later reads SHALL NOT change that for a waiting mention, so that the released path can still
take it.

#### Scenario: A bot's mention is ignored

- **WHEN** a bot account mentions the Igor, such as another Igor's App or `dependabot[bot]`
- **THEN** no reply is composed and no work is done, even if its permission read shows write
  access

#### Scenario: A mention on an open seat-file pull request is not handled

- **WHEN** someone with write access mentions the Igor on an open lore pull request changing
  `seats/bob.yaml`
- **THEN** the mention does not wait, and nothing is posted on the pull request, which
  `seat-budget`'s *Igor's own seat-file notice comes only after the change lands* lets no Igor
  comment on

#### Scenario: A role that may not comment handles no mention

- **WHEN** someone with write access mentions the Igor of a role whose `allow` lacks `comment`
- **THEN** the Igor posts nothing, and the mention does not wait

### Requirement: A mention the role would not handle is ignored

A mention that is not one the role would handle SHALL take the ignored path: the source posts
nothing about it and hands nothing on. A waiting mention stops being one only when its role stops
answering; the source SHALL then drop it from the waiting set, naming it in the cycle report and in
no execution-log record.

#### Scenario: A stranger's mention is ignored

- **WHEN** someone a read shows has no write access mentions the Igor, and the mention is not
  waiting
- **THEN** the source posts nothing about it, hands nothing on, and the mention does not wait

### Requirement: A mention waits until it is answered

After each cycle, each mention the role would handle that the cycle read SHALL be in the waiting
set, save where the cycle left it untouched, which keeps it in or out of the set as it was; took it
down the dropped or released path; took it down the kept-off path while it was not yet waiting; or
found it answered, as *An answered mention is not answered again* defines. A mention the skipped
path takes because a run of the process is answering it SHALL be in the set.

#### Scenario: A mention held back waits

- **WHEN** the mentions source holds a mention back, because the role has no seat it can spend
  or the item is stopped
- **THEN** the mention waits, and the source's watermark moves past it

#### Scenario: A failed permission read leaves the mention waiting

- **WHEN** the read of a mention's author's write access fails
- **THEN** the source hands nothing on for that mention and posts nothing, and the mention waits,
  so the next cycle checks it again


#### Scenario: A mention triage records as a skip still waits

- **WHEN** triage records a mention as a skip, and the mention is not yet answered
- **THEN** the mention still waits until it is answered

### Requirement: Each cycle takes a mention down one path

Each cycle, the source SHALL take each mention it reads down the first of these paths whose
condition holds, in this order: untouched; ignored; dropped; kept off; released; skipped;
unhanded; held; handed on. A path's condition and effect SHALL be only what the requirement naming
it says: *Where the later paths of a mention apply* names the last four, and each other path has a
requirement of its own.

#### Scenario: A public store's waiting mention of unknown visibility is not released

- **WHEN** the role's lore store is public, a waiting mention's repository's visibility read fails,
  and a read shows its author has lost write access
- **THEN** the mention stays waiting, unhanded, and the execution log gets no record of it

### Requirement: Where the later paths of a mention apply

A mention SHALL take the skipped path where a run of the process is answering it or it is answered
(*An answered mention is not answered again*); the unhanded path, to wait, where any of these reads
fails: the mention, its author's write access, its item's comments, its lore-store pull request's
files or, with that store private, its repository's visibility; the held path where a cause of *A
held mention is held for the highest-ranked of its causes* holds it; and otherwise the handed-on
path.

#### Scenario: A mention whose read by id fails is left unhanded

- **WHEN** a cycle's read of a waiting mention by its id fails
- **THEN** the source does not hand it on, posts nothing, and the mention keeps waiting

#### Scenario: A failed visibility read leaves the mention waiting

- **WHEN** the role's lore store is private, and the read of a mention's repository's visibility
  fails at a cycle
- **THEN** the source hands nothing on for that mention and posts nothing, its watermark moves
  past it, and the mention waits, so the next cycle checks it again

#### Scenario: A mention a run is answering is skipped, not held

- **WHEN** a cycle reads a waiting mention that one of the process's runs is answering, while the
  role has no seat it can spend
- **THEN** the source skips it, posts no reply about the seat, and the mention keeps waiting

#### Scenario: A held mention is not handed on

- **WHEN** a cycle reads a waiting mention whose item someone has stopped
- **THEN** the source holds it back and does not hand it on, and it keeps waiting

### Requirement: A waiting mention no run can answer is released

Unless an earlier path takes it, a waiting, unanswered mention no run is answering SHALL take the
released path, marked unanswerable in log and cycle report, where a read shows that its author
lacks write access or that it no longer names the Igor, is a stop, is a go-ahead lifting one, or is
on an open seat-file pull request. It SHALL also take that path once every read of one of the kinds
*Where the later paths of a mention apply* names for the unhanded path has failed for 24 hours.

#### Scenario: A held mention whose issue was transferred is released

- **WHEN** a mention is held back for a seat, and its issue is then transferred to another
  repository, so the read of the mention by its old id fails for 24 hours
- **THEN** the mentions source marks the mention unanswerable and no longer reads it, and the
  cycle's report names it

#### Scenario: A permission read that keeps failing is released

- **WHEN** every read of a mention's author's write access has failed for 24 hours
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads it, and the cycle's report names it

#### Scenario: A visibility read that keeps failing is released

- **WHEN** the role's lore store is private, and every read of a waiting mention's repository's
  visibility has failed for 24 hours
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads
  it, and the cycle's report names it

#### Scenario: A mention whose item's comments stay unreadable is released

- **WHEN** every read of the comments of a waiting mention's item has failed for 24 hours
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads
  it, and the cycle's report names it

#### Scenario: A held mention whose author lost write access is released

- **WHEN** a mention is held back for a seat, and a later read of its author's write access shows
  none
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads it, and the cycle's report names it

#### Scenario: A waiting mention edited into a stop is released

- **WHEN** a mention waits for a seat, and its author edits it into a `work-claiming` stop
- **THEN** the mentions source marks the mention unanswerable, posts nothing, hands nothing on,
  and no longer reads it, and the cycle's report names it
- **AND** whether the edit also stops work on the item is for `work-claiming` to say

#### Scenario: A waiting mention edited into a go-ahead is released

- **WHEN** a mention waits, a stop was already in force on its item when the mention was posted, and
  its author edits the mention into a go-ahead
- **THEN** the mentions source marks the mention unanswerable, posts nothing, hands nothing on, and no
  longer reads it, and the cycle's report names it

#### Scenario: A waiting mention whose pull request gains a seat file is released

- **WHEN** a mention waits on an open pull request in the lore store, and a later push makes that pull
  request change a seat file
- **THEN** the mentions source marks the mention unanswerable, posts nothing, hands nothing on, and no
  longer reads it, and the cycle's report names it

### Requirement: A waiting mention is read by its id

Each cycle, the mentions source SHALL read by id each waiting mention, and choose its path under
*Each cycle takes a mention down one path* from what that read returns, even where its repository is no longer one of the
repositories that *An Igor learns it was addressed by being mentioned* names.

#### Scenario: A mention on the Igor's last pull request in a repository is still answered

- **WHEN** a mention waits for a seat on the Igor's pull request in a repository its role's
  `sources` do not name, and that pull request, the Igor's last open item there, then merges
- **THEN** the source still reads the mention by its id each cycle and hands it on, and the
  mention is answered

#### Scenario: A held mention edited to drop the Igor is released

- **WHEN** a mention waits for a seat, and its author edits the comment so that it no longer
  mentions the Igor
- **THEN** the mentions source marks the mention unanswerable, posts nothing, and no longer reads it, and the cycle's report names it

### Requirement: The mentions source keeps a watermark of its own

Each cycle SHALL move the mentions source's own watermark to the GitHub time at which that cycle's
listing reads began, save where *Failed reads and mentions kept off the state branch hold the watermark* holds it.
It SHALL move past each waiting mention, since the waiting set keeps it, even where its
repository's visibility read failed, an exception to `visibility-guard`'s *An unanswered
visibility read at a cycle leaves its repository unworked*.

#### Scenario: A waiting mention does not hold the watermark

- **WHEN** a mention waits for a seat across several cycles
- **THEN** each cycle moves the watermark past it, and the waiting set keeps the mention

### Requirement: Failed reads and mentions kept off the state branch hold the watermark

The mentions source's watermark SHALL not move in a cycle where a read listing changed comments,
reviews or item bodies fails, since the next cycle must list those changes again. Nor SHALL it
move in a cycle where the lore store's visibility read fails. Nor SHALL it move past a new mention
that *A public store's mention of unknown visibility is kept off the state branch* keeps below it,
until that requirement lets the watermark pass.

#### Scenario: A failed listing keeps the watermark where it was

- **WHEN** one of the reads listing a repository's changed comments, reviews or item bodies fails
  at a cycle
- **THEN** the mentions source's watermark does not move that cycle, and the next cycle lists
  those changes again

#### Scenario: A failed read of the store's visibility keeps the watermark where it was

- **WHEN** a cycle's read of the lore store's visibility fails
- **THEN** the watermark does not move that cycle, since without that read the source cannot tell
  which mentions it may record on the state branch, as *A cycle that cannot read its lore store's
  visibility leaves every mention untouched* says

### Requirement: A cycle that cannot read the deferrals takes up no mention

In a cycle that fails as `work-triage`'s *A failed read of the record of deferrals fails the cycle*
says, every mention SHALL take the untouched path, as *A cycle that cannot read its lore store's
visibility leaves every mention untouched* describes it. The watermark SHALL then stay where it was,
an exception to *The mentions source keeps a watermark of its own*.

#### Scenario: A mention made before a failed cycle is found by the next

- **WHEN** a cycle fails because GitHub answers its request for the record of deferrals with a server
  error, and someone with write access mentioned the Igor shortly before that cycle
- **THEN** the failed cycle hands on no mention, and the next cycle that can read the record lists
  that person's mention

### Requirement: The mentions source's timings are fixed in code

The mentions source's 150-second margin below its watermark, the 24 hours of failed reads after
which it releases or drops a waiting mention or moves its watermark past a new mention, and its
30-day look-back, both when it has no watermark and when a repository joins its reads, SHALL be
fixed in code, and no role file or other configuration SHALL set them, an exception to
`role-config`'s *Timing values are configurable with stated defaults*.

#### Scenario: A role cannot change the mentions source's timing

- **WHEN** a role file sets every interval it can
- **THEN** the mentions source still reads from 150 seconds below its watermark, still releases or
  drops a waiting mention, or moves its watermark past a new one, after 24 hours of failed reads, and
  still looks back 30 days with no watermark and at most 30 days in a repository that joins its reads

### Requirement: A cycle that cannot read its lore store's visibility leaves every mention untouched

Where the read of the lore store's own visibility fails at a cycle, every mention SHALL take the
untouched path: the source hands on no mention and posts nothing, as `visibility-guard` already
has every repository left unworked while the store's visibility read goes unanswered, and,
beyond that rule, it writes nothing to the state branch, which may be public.

#### Scenario: A store whose visibility cannot be read answers no mention that cycle

- **WHEN** the read of the role's lore store's own visibility fails at a cycle, and someone with
  write access mentions the Igor
- **THEN** no run starts for the mention, the mentions source writes nothing to the state branch,
  and the next cycle reads the mention again

### Requirement: The waiting mentions are kept on the state branch

The source SHALL keep the set of waiting mentions on the state branch, writing it with the
watermark in one commit at each cycle's end. Where the branch is lost, the source SHALL rebuild
what it can by the listing *A mentions source with no watermark finds what still waits* sets.

#### Scenario: The waiting set and the watermark are written together

- **WHEN** a cycle ends having moved the watermark past a mention that now waits
- **THEN** the source writes the waiting set and the watermark in one commit, so the branch never
  holds a watermark past a mention its waiting set lacks

#### Scenario: A restart keeps the waiting mentions

- **WHEN** the role's process restarts while a mention waits, and the mention's item is deleted
  after the restart
- **THEN** the restarted source still has the mention waiting, reads it by id,
  and releases it as *A waiting mention no run can answer is released* says

### Requirement: A lost state branch may cost a waiting mention or one more run

After the state branch is lost, the source SHALL take every mention the rebuild finds down the
path *Each cycle takes a mention down one path* picks for it, and MAY lose a mention outside
the rebuild's listing or one it excludes as stopped, or one in a repository no longer read; a mention whose run row, or
whose release record in the execution log, went with the branch MAY get one more run. These are
exceptions to `work-discovery`'s *State is a cache and correctness never depends on it*.

#### Scenario: A lost state branch loses a mention in a repository no longer read

- **WHEN** a mention waits in a repository the role's `sources` do not name, every item the Igor's
  App opened there has closed, and the state branch is then lost
- **THEN** the rebuild does not find the mention, and it is not answered

### Requirement: A repository joining or leaving the mentions source's reads is read with no gap

When a repository joins those the mentions source reads because the Igor's App holds an open pull
request or issue there, the source SHALL read its changes back to when the oldest such item was
created, but no further back than 30 days, since the search finding the App's open items may list
one late. A repository SHALL leave those reads only once a cycle begun after its last such item
closed has listed its changes since the watermark.

#### Scenario: A mention made before the repository joined is found

- **WHEN** the Igor's App opens a pull request in a repository its role's `sources` do not name,
  someone with write access mentions the Igor on it, and search lists the pull request only some
  time after the mention
- **THEN** when the repository joins, the source reads its changes back to the pull request's
  creation and hands the mention on

#### Scenario: A repository joins with an item older than 30 days

- **WHEN** a repository joins the source's reads, and the oldest open issue the Igor's App holds
  there was created 40 days before
- **THEN** the source reads that repository's changes back 30 days, not 40

#### Scenario: A mention made just before the Igor's last item there closes is found

- **WHEN** someone with write access mentions the Igor on its pull request in a repository its
  role's `sources` do not name, and that pull request, its last open item there, merges before
  the next cycle
- **THEN** the next cycle still lists the repository's changes since the watermark, finds the
  mention, and only then stops reading the repository

### Requirement: A mentions source with no watermark finds what still waits

A mentions source with no watermark, as at first start or after a lost state branch, SHALL list the
open items updated in the last 30 days in the repositories it reads. It SHALL take each mention of
the Igor posted since then down its path under *Each cycle takes a mention down one path*, except
one answered by a reply, or followed on its item by a stop or by the removal of the Igor's label by
anyone else. Its look-back is separate from discovery's and bounded, as `work-discovery` requires.

#### Scenario: A mention whose unanswerable row was lost gets one more run

- **WHEN** a run's row marked a mention unanswerable because posting its reply failed, and the
  state branch is then lost
- **THEN** the mentions source, starting with no watermark, finds the mention with no reply
  answering it and hands it on, and one more run starts for it

#### Scenario: A mention that waited is found after the state branch is lost

- **WHEN** a mention has waited a day for a seat, and the state branch is then lost
- **THEN** the mentions source, starting with no watermark, finds the mention on its open item
  and hands it on, since the only reply linking it gives the hour a seat is back, which does not
  answer it

#### Scenario: A stopped mention is not listed again

- **WHEN** the state branch is lost, and an open item holds a mention of the Igor and, after it, a
  stop
- **THEN** the mentions source, starting with no watermark, does not hand that mention on, since it cannot tell whether the stop ended a run of the mention

#### Scenario: A label taken off after a mention keeps a rebuild from handing it on

- **WHEN** the state branch is lost, and a person took the Igor's label off an open item after a mention
  of the Igor there, though nothing on the item shows that a run had claimed it
- **THEN** the mentions source, starting with no watermark, does not hand that mention on, since the
  removal may have ended an answer-only run of it, which leaves no claim

#### Scenario: A mention on an item closed meanwhile is not listed

- **WHEN** a mention by someone with write access waits for a seat, its item is then closed, and
  the state branch is then lost
- **THEN** the mentions source, starting with no watermark, does not hand that mention on, since
  it lists open items only
- **AND** that mention goes unanswered, a loss accepted rather than also reading closed items,
  and the person can mention the Igor again

#### Scenario: A mention older than 30 days is not listed

- **WHEN** the state branch is lost, and an open item holds a 40-day-old mention of the Igor by
  someone with write access, with no reply answering it
- **THEN** the mentions source, starting with no watermark, does not hand that mention on

#### Scenario: A role's first start answers an old mention

- **WHEN** a role starts for the first time, and an open item in a repository it reads holds a
  week-old mention of its Igor by someone with write access, with no reply from the Igor
- **THEN** the mentions source hands that mention on

#### Scenario: An answered mention is not found again

- **WHEN** the state branch is lost, and an open item holds a mention that a reply from the Igor
  answering it links
- **THEN** the mentions source does not hand that mention on

### Requirement: A process checks its own live runs before starting one for a mention

Before starting a run for a mention, the process serving the role SHALL check, in its own memory,
its runs going or ended since the current cycle read the mention, and SHALL start none for a
mention one of them answered or is answering. A run whose process dies before it replies leaves
the mention to a later cycle. Since one process serves a role, and a process displaced from serving
it posts nothing from its runs, this check alone keeps a mention to one run at a time.

#### Scenario: Two cycles do not answer one mention

- **WHEN** a run is answering a mention, and another cycle reads the mention before the reply is
  posted
- **THEN** that cycle starts no run for the mention

#### Scenario: A run cut off before replying is not the answer

- **WHEN** the process running an answer dies before the run could post anything
- **THEN** the mention is answered on a later cycle

#### Scenario: A lost state branch does not start a second run in the same process

- **WHEN** a run is answering a mention, and the state branch is lost, and a later cycle reads the
  mention
- **THEN** that cycle starts no second run for the mention

#### Scenario: A run that replies after the cycle's read starts no second run

- **WHEN** the state branch is lost while a run answers a mention, a cycle then reads the
  mention, and the run replies and ends before that cycle starts a run for it
- **THEN** the cycle starts no second run for the mention

### Requirement: An answer-only run takes a worker slot and a seat

An answer-only run, one that only answers a mention, SHALL take a free worker slot and a seat as
any worker run does under `role-process`, its mention waiting while either is lacking. A mention's run is
new work, which `role-process` starts only after any item a process taking over from a predecessor
adopted, keeping its claim. Its worker SHALL run in a checkout of the item's repository: at the pull
request's head where the item is a pull request, and otherwise at the default branch.

#### Scenario: An answer on a pull request reads its head

- **WHEN** someone with write access mentions the Igor on a pull request, and on an issue in the
  same repository
- **THEN** the run answering the pull request's mention works in a checkout of the pull request's
  head commit, and the run answering the issue's mention works in a checkout of the default branch

#### Scenario: An adopted item takes a freed slot before a mention's run

- **WHEN** the role's one worker slot frees while an item the process adopted on taking over and a mention
  handed on for an answer both wait for it
- **THEN** the adopted item's run takes the slot, and the mention waits

#### Scenario: A mention that finds no free seat waits

- **WHEN** a worker slot of the role's process is free, but the role has no seat it can spend, and
  someone with write access mentions the Igor
- **THEN** no run starts for the mention, and the mention waits for a later cycle, with only the
  reply, if any, that *A held mention is told why it waits, once for each cause* gives

### Requirement: A mention's item is answered where it would be skipped for work

A mention's candidate SHALL get past `work-triage`'s *An item held by another party is never a
candidate*, *Items with work already in flight are skipped* and *A closed item is never a
candidate*, to be answered, and its reply SHALL need no claim, an exception to `work-claiming`'s
*An Igor claims before it starts*: a claim keeps two workers off one item's work, and a reply is
no work on the item. The Igor neither claims nor works the item.

#### Scenario: A mention on a held item is answered

- **WHEN** someone with write access mentions the Igor on an item another party holds
- **THEN** the Igor answers the mention
- **AND** it neither claims nor works the item

#### Scenario: A mention on an item with an open pull request is answered

- **WHEN** someone with write access asks the Igor "can you look at this?" on an issue that has
  an open pull request
- **THEN** the Igor answers the mention
- **AND** it neither claims nor works the item

#### Scenario: A mention on a closed item is answered

- **WHEN** someone with write access mentions the Igor on a closed issue to ask why it was closed
- **THEN** the Igor answers the mention, and does not reopen or work the item

### Requirement: A mention's candidate is not passed over for a worker on its item

A mention's candidate SHALL NOT be passed over because a worker of the process is working its item
or its item is an adopted one waiting for a slot or a seat. An answer-only run SHALL NOT count as
working its item, so discovery still has the item triaged. Both rules are exceptions to *An item a
worker holds is passed over, and a stop on it reaches that worker*, save what it says of stops, and
to *A role's workers run at once, each in a slot of its own*'s "each on a different item".

#### Scenario: A mention on an item a worker is working is answered

- **WHEN** a role has two worker slots, one working an issue, and someone with write access
  mentions the Igor on that issue
- **THEN** the mention is not passed over, and an answer-only run in the free slot, on a seat the
  first worker does not spend from, answers it

#### Scenario: A mention on an adopted item that waits for a seat is told why it waits

- **WHEN** a process that took over a role adopted an issue, the issue waits because the role has no
  seat it can spend, and someone with write access mentions the Igor on it
- **THEN** the mention is held for the lack of a seat and gets the reply that says so, and it is
  answered once a seat returns

#### Scenario: A mention on an adopted item that waits for a slot is answered

- **WHEN** an adopted issue waits because the role's own runs fill every worker slot, and someone
  with write access mentions the Igor on it
- **THEN** the mention is held for the full slots, not passed over, and is answered once a slot is
  free for it

#### Scenario: An item being answered is still triaged for work

- **WHEN** an answer-only run is answering a mention on an issue, and a cycle's discovery returns
  that issue
- **THEN** the cycle triages the issue as discovery's candidate

### Requirement: `igor run` answers no mention

`igor run` SHALL take, triage and reply to no mention, so a role's mentions are answered only by
the `igor serve` process running that role, and a role no `igor serve` process runs answers none.
Under `--plan` it SHALL list the mentions the mentions source would hand on or hold back, with any
reply `igor serve` would post, posting nothing and writing no record.

#### Scenario: `igor run` leaves a mention to `igor serve`

- **WHEN** someone with write access mentions the Igor, and `igor run` runs a cycle for its role
- **THEN** `igor run` starts no run for the mention, posts nothing to it and writes no record
  of it

#### Scenario: A plan lists the mentions

- **WHEN** `igor run --plan` runs for a role that has been mentioned
- **THEN** it lists the mentions the source would hand on or hold back, with any reply `igor
  serve` would post, and posts nothing and writes no record

### Requirement: A run a mention starts ends with a reply

A run a mention starts SHALL end with the role's bot account replying, linking the mention, except
where *How an answer-only run ends* has the run post nothing. Where posting
fails, the run's row SHALL mark the mention unanswerable, even if a retry could succeed.

#### Scenario: A run whose process stops its workers leaves the mention waiting

- **WHEN** a run is answering a mention, and the serving process stops its workers because it
  cannot rewrite its serving record, by which it shows that it still serves the role
- **THEN** the run posts nothing, and a new run answers the mention once this process, or another
  that takes over the role, serves again

#### Scenario: A finished run replies

- **WHEN** a run a mention started finishes its work
- **THEN** the role's bot account posts a reply linking the mention

#### Scenario: A mention that can no longer take a reply stops waiting

- **WHEN** a run's reply fails, as on a repository archived since the mention was posted
- **THEN** the run's row marks the mention unanswerable, the mentions source skips the mention
  and it no longer waits, and the next cycle's report names it

### Requirement: An answer-only run's run row says how it ended

An answer-only run's row SHALL name the run's mention and record the state that *How an answer-only
run ends* gives it. A run SHALL write no row where the process stopped its workers before the run
posted, and may write none where its process died; what such a run cost is recorded nowhere. Either
case is an exception to `task-execution`'s *Transcripts and outcomes are captured to the state
branch* and `seat-budget`'s *Every invocation records which role spent from which seat*.

#### Scenario: An answer-only run's row names its mention

- **WHEN** an answer-only run starts for a mention and later replies
- **THEN** the run's row names the mention and records the mention answered
- **AND** spend attribution counts the run once, from that row

#### Scenario: A process that stops its workers during a run's last read writes no row

- **WHEN** the serving process stops its workers while an answer-only run is reading its item just
  before posting, and the read fails, or finds that someone stopped the Igor there
- **THEN** the run posts nothing and writes no row, and the mention waits, even where the run found
  a stop: the next run to answer reads the item anew

### Requirement: A stopped answer's row says who stopped it and when

Where a stop on its item (`work-claiming`) ends an answer-only run, the run's row SHALL record the
login of the account that made the stop, and the time of the stop: when its comment was posted, or
when the Igor's label was taken off. If the tracker no longer names that account, the row SHALL
leave out the login. Where somebody edits a comment into a stop, the time of the stop is still when
the comment was posted, on the row and for the role's cooldown after a stop.

#### Scenario: A stopped answer's row names who stopped it

- **WHEN** a person stops the Igor on an item, by a comment or by taking the Igor's label off, while
  an answer-only run is under way there, and the run finds the stop when it reads the item just
  before posting
- **THEN** the run's row records that person's login and the time of the stop

#### Scenario: A stop by a deleted account is recorded by its time

- **WHEN** an answer-only run is ended by a stop on its item, and the tracker no longer names the
  account that made the stop
- **THEN** the run's row records the time of the stop and no login

### Requirement: How an answer-only run ends

What ended an answer-only run SHALL decide what it posts and its mention's state:

|Ended by|Posts|Mention|
|-|-|-|
|the serving process dying, or stopping its workers|nothing|waiting|
|a `work-claiming` stop|nothing|answered|
|a condition's stop, its fault in its probe's run, or a failed read for either stop|nothing|waiting|
|its seat's budget spent or file removed|nothing|waiting|
|another failure|failure reply|answered|
|its answer|answer|answered|
|a failed post|nothing|unanswerable|

#### Scenario: A stop said before the answer is posted

- **WHEN** someone stops the Igor on an item while a run answering a mention there has not yet
  posted its reply
- **THEN** the run posts nothing, and the mention counts as answered, since the stop tells the Igor
  to leave the item's work, answering included
- **AND** the run's row records the mention answered

#### Scenario: A label taken off during an answer gets no stop receipt

- **WHEN** a person takes the Igor's label off an item while a run answering a mention there has not
  yet posted its reply
- **THEN** the run posts no stop receipt, an exception to `work-claiming`'s *On GitHub, a label removed
  by anyone but the Igor is a stop*, which requires a receipt that names that person
- **AND** the run's row names that person instead, as *A stopped answer's row says who stopped it and
  when* says

#### Scenario: A stop and a removed seat file meet in one run

- **WHEN** a person stops the Igor on an item, the file of the seat that an answer-only run there is
  using is removed, and the run has posted nothing
- **THEN** where the file was removed before the run began to read the item for a stop, the run ends
  without that read, and the mention waits
- **AND** where the file was removed during that read, and the read finds the stop, the stop decides,
  and the mention counts as answered

#### Scenario: A failed read for a stop leaves the mention waiting

- **WHEN** an answer-only run's read of its item for a stop, just before it posts its reply, fails
- **THEN** the run posts nothing and writes a run row recording the mention waiting; the row counts
  the run's spend, and a new run answers the mention later

#### Scenario: A removed seat file leaves the mention waiting

- **WHEN** an answer-only run's worker is ended because the file of the seat it was using was removed
- **THEN** the run posts no handoff, since it holds no claim to give back, and no failure reply,
  since a new run will answer the mention
- **AND** its row records the mention waiting, and a new run answers the mention once the role has a
  seat it can spend

#### Scenario: A worker killed for silence or length gets the failure reply

- **WHEN** an answer-only run's worker is killed under `task-execution`, for producing no event for
  too long or at its time ceiling, before it reported its result
- **THEN** the table's "another failure" applies: the run posts the failure reply, and its row
  records the mention answered

### Requirement: A mention whose run a condition ends waits for a new run

Where a condition's stop, or a failed read of the execution log for
such a stop, ends an answer-only run, the
run SHALL post nothing, an exception to the handoff of `stuck-conditions`' *A stop ends the runs under way in its scope as handoffs*, since the run holds no
claim to give back. Its run row SHALL be marked as ended by a stop, so that it counts toward no
condition, as *A run row marked as ended by a stop counts as nothing* says. The mention SHALL wait for a new run.

#### Scenario: An answer under way when a seat condition opens is answered later

- **WHEN** an answer-only run is under way, and a condition about an unset seat token then stops
  the seat it runs on
- **THEN** the run ends and posts neither an answer nor a handoff
- **AND** its run row, marked as ended by a stop, records its cost and the mention waiting, and a
  new run answers the mention once the seat takes work again

#### Scenario: An answer whose last read of the log fails is answered later

- **WHEN** an answer-only run has its reply ready, and the read of the execution log that
  `stuck-conditions` requires just before the reply is posted fails
- **THEN** the run ends and posts nothing, and a new run answers the mention later
- **AND** its run row records the mention waiting, marked as if a condition's stop had ended the run

### Requirement: An answered mention is not answered again

A reply from the role's bot account linking a mention answers it, unless all it says is that the
answer waits, for a seat, a pause, or a spent `conversation_share` or `requester_share`. A mention
also counts as answered, so that no run starts for it again, where the row of the run it started
records it answered or unanswerable, even before a read shows any reply, and where *A waiting
mention no run can answer is released* released it. The Igor SHALL NOT answer it again.

#### Scenario: A wait reply is not an answer

- **WHEN** the role replied to a mention only with the earliest hour a seat of the role is back,
  that it is paused, or that the answer waits for `conversation_share`
- **THEN** the mention is still unanswered, and is answered once the wait ends

#### Scenario: An edit to an answered mention is not a new request

- **WHEN** someone edits a comment or body whose mention is answered, adding a new request
- **THEN** the Igor does not answer it again, and a new comment mentioning the Igor is how to
  ask again

#### Scenario: A run row saying it replied answers the mention before the reply is seen

- **WHEN** the row of the run a mention started records it answered, and no read yet shows the
  reply
- **THEN** the mention is answered, and no second run starts for it

#### Scenario: A reply makes the mention answered

- **WHEN** the Igor replied to a mention, linking it, and the item comes back through the
  mentions source because the reply updated it
- **THEN** the Igor does not answer the mention again

### Requirement: A failed answer-only run says so

The failure reply that *How an answer-only run ends* gives a failed run SHALL say that the Igor could not answer and that the person may mention it again once the cause is fixed.

#### Scenario: A failed run says so once

- **WHEN** a run answering a mention fails for a reason other than its seat's spent budget, its
  seat file's removal or the fault of a condition it is probing, and no stop, no failed read
  for one and no condition ends it before it replies
- **THEN** it replies, linking the mention, that it could not answer and that the person may
  mention the Igor again once the fault is fixed
- **AND** its run row records the mention answered, and no later cycle runs for the mention again

#### Scenario: A mention whose run's seat ran out of budget is answered later

- **WHEN** a run answering a mention fails because its seat's budget ran out
- **THEN** it posts no failure reply, its run row records the mention waiting, and the mention is
  answered on a later cycle

#### Scenario: A run that failed on the Igor's setup says so

- **WHEN** a run answering a mention fails because its seat's token is unset, is not the probe
  item of a condition on that fault, and no condition stops its seat when it would reply
- **THEN** it replies, linking the mention, that it could not answer and that the person may
  mention the Igor again once the fault is fixed, as for any other failure
- **AND** that reply is the mention's answer, so no later cycle runs for the mention, even once
  the token is set

#### Scenario: A probe mention that meets the fault again is answered later

- **WHEN** a held mention is a condition's probe item, and its run fails again on the
  condition's fault
- **THEN** no reply saying the Igor could not answer is posted, the mention stays held, and it is
  answered once the condition clears

### Requirement: A stop is read as a stop, never as a request

A `work-claiming` stop, or a go-ahead lifting one, SHALL NOT be answered or handed on as a
mention, nor read as a request: `work-claiming` reads a stop from anyone, and a go-ahead as it
says. A stop holds back answers on its item as *A held mention is held for the highest-ranked of
its causes* says, and an answer-only run meets a stop as *An answer-only run reads for a stop once,
just before posting* says.

#### Scenario: A stop that mentions the Igor

- **WHEN** someone comments "@igor-backend stop" on an item the backend Igor holds
- **THEN** the Igor stops, as for any stop
- **AND** it does not treat the comment as a request

#### Scenario: A stopped request is not run again

- **WHEN** a run a mention started is stopped, and the stop's cooldown later ends
- **THEN** no run starts for that mention again

#### Scenario: A stop command followed by a request is only a stop

- **WHEN** someone comments "@igor-backend stop retrying on 500s, add backoff" on an item the
  backend Igor holds, meant as a request to stop the retries
- **THEN** `work-claiming` reads the comment as a stop, since it opens with the Igor's name and
  "stop", and the Igor stops
- **AND** it composes no answer to the rest

#### Scenario: A stop when no seat is free

- **WHEN** someone comments "@igor-backend stop" while every seat of the role is spent
- **THEN** the Igor stops, and no reply giving a seat's return hour is posted

#### Scenario: A go-ahead when no seat is free

- **WHEN** someone with write access comments "@igor-backend go ahead" on an item where that Igor
  was stopped, while every seat of the role is spent
- **THEN** the go-ahead lifts the stop at once, and no reply giving a seat's return hour is posted

#### Scenario: A go-ahead that mentions the Igor

- **WHEN** someone comments "go ahead @igor-backend" on an item the backend Igor was stopped on
- **THEN** the stop is lifted, as for any go-ahead, and no reply is composed for it

#### Scenario: A stop holds back answers too

- **WHEN** someone stops the Igor on an item, and a person with write access then mentions it
  there before the role's cooldown after a stop ends
- **THEN** the Igor answers once a go-ahead lifts the stop or the cooldown ends, not before

#### Scenario: A stop drafted in a review counts from its submission

- **WHEN** a person drafts a line comment that stops the Igor, submits its review two hours later, and
  someone with write access then mentions the Igor on the pull request, where the role's cooldown
  after a stop is one hour
- **THEN** the cooldown runs from the submission, so the mention is held until an hour after it

### Requirement: An answer-only run reads for a stop once, just before posting

Once, just before it posts anything, an answer-only run SHALL read its item for any
`work-claiming` stop aimed at its Igor and said after the cycle that handed its mention on had
read the item, or made after that read by editing a comment posted before it. Holding no claim, it need not re-read at the checkpoints where
`surface-adapter`'s *Claim verification also reports a stop* has long-running execution re-read
its claim, though it may; that is an exception to that rule.

#### Scenario: A stop older than the cycle's read does not end the answer

- **WHEN** the role's cooldown after a stop on an item has ended, someone with write access then
  mentions the Igor there, and a cycle hands the mention on
- **THEN** the run's read just before posting does not count that stop, and the run posts its
  reply

#### Scenario: A comment edited into a stop ends the answer

- **WHEN** a cycle reads an item and hands on a mention there, and before the run's read just before
  posting, someone with write access edits a comment that the cycle had read into a stop aimed at
  the Igor
- **THEN** the run posts nothing, and its row gives the stop the time at which that comment was
  posted, not the time of the edit

#### Scenario: A stop lifted before the mention keeps no answer back after a rename

- **WHEN** a stop on an item was lifted before a cycle handed on a mention there, and the item's
  repository is renamed while the run works, so that each comment's link changes but not its id
- **THEN** the run's read just before posting does not count that stop, and the run posts its reply

### Requirement: A label taken off holds an answer only where a run was at work

`work-claiming`'s *On GitHub, a label removed by anyone but the Igor is a stop* counts only a
removal while a run of the Igor is at work. For a mention, that SHALL mean while a claim on its item
counts as held, or from the cycle's read of the item that led to an answer-only run until that run
ends. Any other removal SHALL hold no mention. One that counts SHALL hold every mention on the item
that no run is answering, as any stop does, and SHALL end an answer whose run sees it before
posting.

#### Scenario: A label taken off while no run is at work holds no mention

- **WHEN** a person adds the Igor's label to an issue and takes it off before any run claims the
  issue, and someone with write access then mentions the Igor there
- **THEN** the mention is answered without waiting out a cooldown

#### Scenario: A label taken off during an answer holds the item's other mentions

- **WHEN** an answer-only run is under way on an item that no run has claimed, a person takes the
  Igor's label off the item, and someone with write access then mentions the Igor there again
- **THEN** the run posts nothing, and the second mention is held until the cooldown after the removal
  ends or something else lifts the stop

### Requirement: The item shows whether a run had claimed it when its label was taken off

The mentions source SHALL read from the item itself whether a run held a claim when the Igor's label
was taken off. A claim SHALL count as held from when the Igor put its label on or posted its claim
message, until the Igor took the label off or posted a stop receipt. Where nothing on the item marks
a claim's end, as after a run that updated the Igor's pull request and left a person's label on, the
claim SHALL still count as held: that can hold an answer for a cooldown, but misses no stop.

#### Scenario: A label taken off during a claiming run holds a mention

- **WHEN** a person takes the Igor's label off an issue that a run of the Igor has claimed, and someone
  with write access then mentions the Igor there
- **THEN** the mention is held for the stop, even if the run never posts its stop receipt

#### Scenario: A label taken off after a claim has ended holds no mention

- **WHEN** a run of the Igor claims an issue and ends by taking the Igor's label off, a person later
  puts the label back and takes it off before any run claims the issue again, and someone with write
  access then mentions the Igor there
- **THEN** the mention is answered without waiting out a cooldown

#### Scenario: A label left on by a finished update holds a mention once taken off

- **WHEN** a run that updated the Igor's pull request for an issue has ended, the label that a person
  had added to the issue is still there, a person then takes that label off, and someone with write
  access mentions the Igor there
- **THEN** the mention is held for the cooldown, since nothing on the issue shows that the run had ended

### Requirement: The serving process remembers when its answer-only runs were at work

An answer-only run leaves no claim on its item, so the process that serves the role SHALL keep in
memory, for each such run, its item, the time by the tracker's clock at which it ended, and the
label removals that the cycle handing its mention on had read, to tell them from later ones. A
restarted process has lost that. So where the item shows no claim held when the Igor's label was
taken off, a removal during an answer SHALL hold no other mention once the process has restarted.

#### Scenario: A restarted process holds no mention for a label taken off during an answer

- **WHEN** a person takes the Igor's label off an item while an answer-only run is under way there and
  no run has claimed the item, the serving process then restarts, and someone with write access
  mentions the Igor there before the cooldown ends
- **THEN** that mention is answered without waiting out the cooldown

### Requirement: A held mention is held for the highest-ranked of its causes

The source SHALL hold back each mention the role would handle while one of these causes holds it,
ranked highest first: a stop on its item aimed at its Igor; any other rule that would keep its run
from starting, such as a `stuck-conditions` condition that governs that run; no seat the role can spend; a spent
`conversation_share` or `requester_share`; and the role's own runs filling every worker slot, or
every seat the role could spend were its own runs not on it.

#### Scenario: A condition on every seat holds a mention for the condition, not the seat

- **WHEN** a condition about an unset seat token stops every seat the role could answer on, so the
  role has no seat it can spend, and someone with write access mentions the Igor
- **THEN** the mention is held for the condition, which ranks above the lack of a seat, and not
  for the lack of a seat

#### Scenario: A mention held for a pause is answered once the pause ends

- **WHEN** a mention is held because a rule stops the role's new runs, and that rule then lets
  them start again, as when a condition clears
- **THEN** the mention is answered

#### Scenario: A bot's label frees no mention held for a stop

- **WHEN** a mention is held for a stop on its item, and a bot then adds the Igor's label to the item
- **THEN** the mention stays held, by `work-claiming`'s *A bot's hand-over lifts no stop*, until the
  cooldown after the stop ends or something else lifts the stop. A person adding the label lifts it

#### Scenario: A question asked while a refused-command condition pauses the role is answered

- **WHEN** a condition about a refused command stops the role, and someone with write access
  mentions the Igor on an issue, asking why a test fails
- **THEN** the mention is not held, gets no pause reply, and is answered, since that condition is not
  on something an answer-only run uses (`stuck-conditions`)

#### Scenario: A second condition still holds a mention back

- **WHEN** a condition about a refused command stops the role, a condition about an unset token
  stops every seat the role could answer on, and someone with write access mentions the Igor
- **THEN** the mention is held back for the unset-token condition, a rule that would stop its run,
  with the pause reply

### Requirement: The highest cause decides a held mention's reply

At each cycle, the mentions source SHALL give a held mention only the reply of the highest-ranked
cause holding it, where *A held mention is told why it waits, once for each cause* gives that
cause a reply, and at most once. A lower cause's reply SHALL wait while a higher cause holds the
mention, and SHALL be posted once the lower cause is the highest.

#### Scenario: A mention held for both a seat and a pause gets only the pause reply

- **WHEN** every seat the role has is spent, a condition about an unset token on every seat
  the role could answer on pauses the role, and someone with write access mentions the Igor
- **THEN** the mention gets the pause reply and no reply giving the hour a seat is back

#### Scenario: A mention held through a pause gets the seat reply once the pause lifts

- **WHEN** a mention got only the pause reply while the role had no seat it could spend, and the
  pause lifts while the role still has none
- **THEN** the mention gets the reply giving the hour a seat is back

### Requirement: How a held mention's causes are read

For a held mention's causes, a seat the budget gate would choose, were no running worker of the
process on it, SHALL count as one the role can spend, an exception to `seat-budget`'s meaning of
*a seat it can spend*. So a role whose seats are busy only with its own workers holds a mention
for the last cause, runs filling every worker slot or spendable seat. A mention taken as a
condition's probe item SHALL not be held for that condition, nor for the lack of a seat it
causes.

#### Scenario: Busy seats are not a missing seat

- **WHEN** every seat of the role is spendable but each is in use by a running worker of the
  process, and someone with write access mentions the Igor
- **THEN** the mention is held for runs filling every spendable seat, and gets no reply giving
  the hour a seat returns

### Requirement: A held mention is told why it waits, once for each cause

Where *What each wait reply says* gives a reply for the cause a mention is held for, the source
SHALL post that reply, linking the mention, once for each such cause.

#### Scenario: The hour a seat is back is given

- **WHEN** someone with write access mentions the Igor while every seat of its role is spent
- **THEN** the mentions source holds the mention back and replies, linking it, with the hour a
  seat is back

#### Scenario: The hour a seat is back is given while discovery returns the item

- **WHEN** every seat of the role is spent, and a discovery source returns the mentioned item
  in the cycle that holds the mention back
- **THEN** the Igor posts the reply in that cycle, once, an exception to `work-triage`'s ban on
  commenting on a candidate while the role has no seat

#### Scenario: The share's wait reply spends nothing of the share

- **WHEN** the Igor posts the reply saying a mention waits for the share
- **THEN** that reply is fixed text, no answering run is marked in the execution log, and the
  share is not spent by it

#### Scenario: Each reply is given once

- **WHEN** a later cycle reads a held mention that already got the reply of the cause it is held
  for
- **THEN** that reply is not posted again

#### Scenario: A mention told the hour a seat is back is told of a later pause

- **WHEN** a mention held for a seat got the reply giving the hour a seat is back, and a stuck
  condition then stops every seat the role could answer on
- **THEN** the mention also gets the pause reply

#### Scenario: A mention told of a seat is told of the share once the seat returns

- **WHEN** a mention held for a seat got the reply giving the hour a seat is back, and when a seat
  returns the share is still spent
- **THEN** the Igor replies, linking the mention, that the answer waits until the share allows

#### Scenario: A question under a refused-command condition still gets the seat reply

- **WHEN** a condition about a refused command stops the role, the role has no seat it can spend,
  and someone with write access mentions the Igor

- **THEN** the mention is not held for that condition, and gets the reply giving the hour a seat
  is back

#### Scenario: A mention on a stopped item gets no wait reply

- **WHEN** someone stops the Igor on an item, and while the share is spent a person with write
  access mentions the Igor there
- **THEN** the mention is held for the stop, and nothing is posted on it

#### Scenario: A mention whose visibility read fails gets no wait reply that cycle

- **WHEN** every seat of the role is spent, and the read of a mention's repository's visibility
  fails at a cycle
- **THEN** nothing is posted on the mention that cycle

### Requirement: What each wait reply says

For a condition or other rule that stops the role or every seat it could answer on, the reply SHALL
say that the role is paused and why: a condition's kind of fault, or what the rule stops the role
for. Where the role has no seat it can spend, it SHALL give the hour one returns, marked
approximate where a `seat-budget` handoff would mark it; where no hour can be stated, nothing SHALL
be posted. Where one of its answering shares is spent, it SHALL say that the answer waits for the
share.

#### Scenario: A paused role names the kind of fault

- **WHEN** a condition stops every seat the role could answer on, and someone with write access mentions the Igor
- **THEN** the mentions source replies once, linking the mention, that the role is paused and the
  kind of fault that stops it, naming no cure key, as *A fixed-text reply names no cure key* says

#### Scenario: A role stopped by another rule says why

- **WHEN** a rule in force that is not a stuck condition stops the role's new runs, and someone
  with write access mentions the Igor
- **THEN** the mentions source replies once, linking the mention, that the role is paused and what
  that rule stops it for

#### Scenario: No hour, no reply

- **WHEN** every seat of the role is spent and no seat's return hour can be stated
- **THEN** the mention is held back and nothing is posted

#### Scenario: An uncertain reset time is marked approximate

- **WHEN** every seat of the role is spent and the hour a seat returns is one a `seat-budget`
  handoff would mark approximate
- **THEN** the reply marks the hour approximate

#### Scenario: The wait for the share is told

- **WHEN** someone with write access mentions the Igor after answering has spent the role's
  `conversation_share`
- **THEN** the Igor replies, linking the mention, that the answer waits until the share allows

### Requirement: Some held causes get no reply

A held mention SHALL get no reply for a rule that holds only its item, such as a stop on it, since
some such rules hold an item for a reason its readers must not see and one reply for all would
name them; nor for runs filling every worker slot or spendable seat, which soon free.

#### Scenario: Full slots get no reply

- **WHEN** someone with write access mentions the Igor while runs under way fill every worker slot
  of the role's process
- **THEN** the mention waits, and nothing is posted on it

### Requirement: A held mention probes the condition that paused its role

A held mention SHALL be able to probe the conditions that hold it back where one seat
meets three tests: nothing but those conditions, and the lack of a seat they cause, keeps the
mention's run from starting on it; each condition's probe is due; and the run could run into each
condition's fault.

#### Scenario: A held mention is the condition's probe

- **WHEN** a condition stops the role's one seat, holding mentions back, and its probe is due as
  `stuck-conditions` says
- **THEN** the earliest mention held for it whose run could hit the condition's fault, such as an
  unset seat token, is the condition's probe item, ahead of a discovered item the role would take
  that cycle

#### Scenario: A mention two conditions hold probes both

- **WHEN** two conditions on the role's one seat hold a mention, the first for an unset token and the
  second for a refused credential, both probes are due, and the mention's run would meet whichever of
  the two faults is still there
- **THEN** the mention is the probe item of both, and its Igor writes a probe row for each, in turn, as
  `stuck-conditions`' *An item that would probe several conditions bids for them one at a time* says

#### Scenario: A mention probes one of two stopped seats

- **WHEN** a mention is held because each of its role's two seats is stopped by its own unset-token
  condition, and the probe of
  the first seat's condition is due while the second's is not
- **THEN** the mention's run on the first seat is that condition's probe, though the second seat
  stays stopped

### Requirement: Which held mention probes, and when

The earliest-posted of the mentions that *A held mention probes the condition that paused its role*
lets probe SHALL be the next probe item of those conditions, after an adopted item and before a
discovered one, except that an item of any of the three kinds comes last where `stuck-conditions`
puts it last because a run on it opened a condition. The mention SHALL be taken as
`stuck-conditions` takes a probe item.

#### Scenario: An adopted item probes before a held mention

- **WHEN** a condition stops the role's one seat, its probe is due, an adopted item waits for that
  seat, and a mention is held for the condition
- **THEN** the adopted item is the condition's probe item, and the mention stays held

#### Scenario: A mention on the item whose run opened the condition probes last

- **WHEN** a worker's run on an issue opened a condition on the role's one seat, the condition's probe
  is due, the only held mention is on that issue, and a cycle finds another item the role would take
- **THEN** the other item is the condition's probe item, and the mention stays held

### Requirement: A fixed-text reply names no cure key

In any repository, the fixed-text replies that a role is paused and that a run could not answer
SHALL name what is stuck only by its kind, such as "a seat's token", never by a cure key (the key a
`stuck-conditions` condition names its fault by), a seat's id, a refused command, an environment
variable's name or a file path on the Igor's host, since the people who read them need not be the
role's operators.

#### Scenario: A seat's details stay out of an internal repository's pause reply

- **WHEN** one condition, about unset tokens, stops every seat the role could answer on,
  and someone with write access mentions the Igor in an internal repository
- **THEN** the reply says that a seat's token is unset
- **AND** it does not quote the condition's cure key, the seat's id or the name of the variable
  that should hold the token

#### Scenario: A pause reply names no refused command or seat

- **WHEN** a condition about a command the role refuses stops the role's claimed work but not its
  answers, a second condition, about a refused seat credential, stops the one seat the role could
  answer on, and someone with write access mentions the Igor
- **THEN** the pause reply, given for the second condition, names neither the refused command nor
  the seat's id

#### Scenario: A failure reply names no seat

- **WHEN** an answer-only run fails because its seat's token is unset, and is not a probe run
  meeting its own condition's fault
- **THEN** its reply that it could not answer says that a seat's token is unset, and names no
  cure key and no seat's id

### Requirement: An answer holds a short change rather than describing it

A reply that answers a mention SHALL contain any change its run worked out that is short enough to
read, and SHALL describe a longer one instead. A standing instruction to the worker, not a count
of lines, SHALL judge what is short enough. Because the change then sits in the thread where it
was asked for, nobody has a draft pull request to close.

#### Scenario: The answer carries the change

- **WHEN** the investigation produces a change small enough to read
- **THEN** the reply contains it, rather than describing that a change exists

#### Scenario: The worker judges what is short

- **WHEN** the worker's standing instruction says how short a change must be to paste
- **THEN** the reply follows it, and no configured count of lines decides

#### Scenario: A longer change is described

- **WHEN** the investigation produces a change too long to read in a comment
- **THEN** the reply describes the change instead of pasting it

### Requirement: A reply is never read as a stop or a go-ahead

A reply to a mention SHALL NOT be worded so that `work-claiming` reads it as a stop or a go-ahead,
since either could act on every Igor on the item.

#### Scenario: An answer that begins with "stop" is reworded

- **WHEN** the worker's answer begins "Stop retrying on 500s and add backoff"
- **THEN** the reply posted does not open with "stop", and no Igor on the item is stopped by it

#### Scenario: An answer that begins with "go ahead" is reworded

- **WHEN** the worker's answer begins "Go ahead and merge once CI passes"
- **THEN** the reply posted does not open with "go ahead", and no stop on the item is lifted by it

### Requirement: An answer runs no commands on code from a fork or a bot

A run that answers a mention on a pull request SHALL NOT run the role's `commands` on the pull
request's head where the pull request is from a fork. Otherwise, it SHALL judge every commit the
head holds that is not on the repository's default branch, its base branch's included, and SHALL run
no `commands` where *Which commits an answer trusts* doesn't trust one of them, or where it can't
read them all. Such code may come from someone without write access, and could read the seat's
token.

#### Scenario: A fork's pull request is answered without running its code

- **WHEN** someone with write access asks the Igor why a test fails on a pull request from a fork
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head

#### Scenario: A Dependabot pull request is answered without running its code

- **WHEN** someone with write access asks the Igor why a test fails on a pull request Dependabot
  opened from a branch in the same repository
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head

#### Scenario: No commands run over a base branch's untrusted commit

- **WHEN** a run answers a mention on a pull request whose own commits are all trusted, and whose base
  branch, not the default branch, holds a Dependabot commit that the default branch does not
- **THEN** the run executes none of the role's `commands`

#### Scenario: Commands may run on a long stack of trusted commits

- **WHEN** a run answers a mention on a pull request that is not from a fork and whose head holds 300
  commits that are not on the default branch, each by people with write access
- **THEN** those commits do not keep the run from executing the role's `commands`

#### Scenario: A pull request with too many commits to read runs no commands

- **WHEN** a run answers a mention on a pull request that is not from a fork, and GitHub reports that
  its head holds 10,000 commits that are not on the default branch
- **THEN** the run executes none of the role's `commands`, since GitHub counts and lists no more than
  10,000, and the head may hold others

### Requirement: Which commits an answer trusts

An answer SHALL trust a commit only where its author and its committer are each either the Igor's
own App or a person's account that a read shows has write access. A failed read SHALL count as no
access. *A commit GitHub committed is judged by its author* sets the one exception. An answer SHALL
NOT read the access of a bot other than the App, since the access GitHub reports for a bot doesn't
show what the bot can do.

#### Scenario: A commit linked to no account is treated as a bot's

- **WHEN** someone with write access asks the Igor why a test fails on a pull request holding a
  commit whose git author's name and email match no GitHub account, as for a CI workflow that
  commits under a name of its own
- **THEN** the Igor answers from reading the code, and runs none of the role's `commands` on the
  pull request's head

#### Scenario: A commit whose author's access cannot be read runs no commands

- **WHEN** a run answers a mention on a pull request that is not from a fork, and the read of the
  write access of one of its commits' authors fails
- **THEN** the run executes none of the role's `commands`

#### Scenario: Another bot's commit runs no commands, whatever its access

- **WHEN** a run answers a mention on a pull request holding a commit by another GitHub App's bot
  account, for which GitHub reports write access
- **THEN** the run executes none of the role's `commands`, and does not read the bot's access

### Requirement: A commit GitHub committed is judged by its author

GitHub names its own account, `web-flow`, as committer of a commit made on its website, such as an
"Update branch" merge, and of a commit the Igor's App makes through GitHub's API. An answer SHALL
trust a commit `web-flow` committed where its author is the Igor's own App. It SHALL trust any other
only where *Which commits an answer trusts* would accept its author and GitHub reports the commit's
signature as valid, which shows that GitHub made the commit.

#### Scenario: Commands may run on the Igor's own pushed commits

- **WHEN** a run answers a mention on a pull request whose commits the role's App authored through
  GitHub's Git Data API, which names `web-flow` as their committer
- **THEN** those commits do not keep the run from executing the role's `commands`

#### Scenario: Commands may run on a commit made on GitHub's website

- **WHEN** someone with write access merges the base into a pull request's branch with GitHub's
  "Update branch" button, so that the merge names them as author and `web-flow` as committer and
  carries GitHub's valid signature, and a run then answers a mention there
- **THEN** that commit does not keep the run from executing the role's `commands`

#### Scenario: A commit naming web-flow without a valid signature runs no commands

- **WHEN** a run answers a mention on a pull request holding a commit that names someone with write
  access as author and `web-flow` as committer, and GitHub reports it as unsigned
- **THEN** the run executes none of the role's `commands`

#### Scenario: A website commit by someone without write access runs no commands

- **WHEN** a run answers a mention on a pull request holding a commit that `web-flow` committed with
  GitHub's valid signature, and whose author has no write access
- **THEN** the run executes none of the role's `commands`

### Requirement: Authority to instruct is write access on the artifact

A mention's author SHALL have the write access that *A mention the role would handle* requires on
the repository the mention was made in, which is the artifact this requirement's title means, and
organization membership SHALL NOT stand in for it.

#### Scenario: Authority is read per repository

- **WHEN** a party has write access to one repository and not another
- **THEN** their authority applies only where they hold it



#### Scenario: A store reviewer without write access is not authority

- **WHEN** someone named in `reviewers` in the configuration of the lore store, the shared
  knowledge Igors draw on, mentions the Igor on a repository they have no write access to
- **THEN** the mention is treated as a stranger's, since reviewing lore gives no say over the
  repository

#### Scenario: Organization membership is not authority

- **WHEN** a member of the repository's organization without write access to the repository
  mentions the Igor
- **THEN** the mention is treated as a stranger's

### Requirement: An answer-only run gets comments as item-comments says

An answer-only run's worker SHALL get its item's comments as `item-comments` gives them to a run's
worker, except that they SHALL be those read in the cycle that handed the mention to the run. A
handoff, an Igor's question on why its pull request was closed, and an answer to either SHALL be
neither marked nor given room before newer comments. The mention SHALL NOT be among them: the worker
SHALL get its words separately, cut to 8,000 characters, and SHALL be told of a cut and given its link.

#### Scenario: A question about an earlier comment is answered from it

- **WHEN** one person suggests a fix in a comment on an issue, and someone with write access then
  comments "@igor-backend what do you think of the last suggestion?"
- **THEN** the run's worker is given the comment that suggests the fix, with its author, time and
  link
- **AND** it is given the question once, as the mention's words and not also among the comments

#### Scenario: A handoff and its answer carry no mark

- **WHEN** an Igor handed an item back, someone with write access answers the handoff, and then
  mentions the Igor there in another comment
- **THEN** as an exception to `item-comments`' *A handoff and its answers are marked* and *The worker
  is told how to weigh an answer*, the run's worker is given the handoff and the answer with no mark,
  and that worker's instructions explain no marks, since the marks tell a worker whether to go ahead with work,
  and this run does none
- **AND** neither is given room before newer comments, an exception to the order in
  `item-comments`' *A prompt holds at most 8,000 characters of comments*

#### Scenario: A question about a closed pull request carries no mark

- **WHEN** an Igor's pull request for an item was closed unmerged, the Igor asked on the item what
  that meant, someone with write access answered, and somebody with write access then mentions the
  Igor there in another comment
- **THEN** the run's worker is given that question and the answer with no mark, an exception to
  `work-triage`'s *The question and the answers to a close are marked*, *Another Igor's close is
  marked too* and *A close is marked even if the record can't be read*

#### Scenario: A stranger's comment after a handoff is given to the run

- **WHEN** an Igor handed an item back, someone without write access then comments there, and someone
  with write access mentions the Igor on the item
- **THEN** the run's worker is given the stranger's comment, though that person can't answer the
  handoff

#### Scenario: The comments are not read again for the prompt

- **WHEN** a cycle has read an item's comments and hands on a mention there, and someone comments on
  the item before the run's worker starts
- **THEN** the worker is given the comments the cycle read, without the later one, an exception to
  `item-comments`' *A run reads the comments just before its claim*, since the run makes no claim

#### Scenario: A long request is cut at 8,000 characters, and the worker is told

- **WHEN** the comment in which someone with write access mentions the Igor holds 9,000 characters
- **THEN** the run's worker is given its first 8,000 and its link, and is told that it was cut

### Requirement: What an answer-only run gets on a pull request

On a pull request, the comments an answer-only run's worker gets SHALL include each submitted review,
with its verdict, and each line comment, with its file and line. Where the mention is in a line
comment, the other comments of its thread SHALL be the first given a place in the 8,000 characters
that `item-comments` allows for comments, an exception to the order in its *A prompt holds at most
8,000 characters of comments*.

#### Scenario: A review and a line comment are given

- **WHEN** a pull request holds a review requesting changes and a comment on a line of its diff, and
  someone with write access mentions the Igor there
- **THEN** the run's worker is given the review's verdict and body, and the line comment with its
  file and line

#### Scenario: A line comment's thread outlasts newer comments

- **WHEN** someone with write access mentions the Igor in the thread of a line comment, where three
  other comments hold 1,000 characters each, and newer comments elsewhere on the pull request hold
  more than 8,000
- **THEN** the run's worker is given all three

### Requirement: An answer-only run is told whether work on its item is under way

When the process serving the role starts an answer-only run, it SHALL tell the run's worker, outside
the content delimited as untrusted, whether a run of that process, other than an answer-only one, is
at work on the mention's item, and since when. For a mention on a pull request the Igor opened, a run at work on
the issue the pull request is for SHALL count too.

#### Scenario: Asked during a run, the worker is told when the run began

- **WHEN** a run of the role's process has been at work on an issue for 12 minutes, and someone with
  write access asks there "@igor-backend are you working on this?"
- **THEN** the answering run's worker is told, outside the content delimited as untrusted, that a run
  is at work on the issue, and when it began

#### Scenario: Asked after a run has ended, the worker is told that none is at work

- **WHEN** a run opened a pull request for an issue and ended, someone with write access then asks on
  the issue "@igor-backend are you working on this?", and an answer-only run is already answering an
  earlier question there
- **THEN** the worker given this question is told that the process serving the role has no run at work
  on the issue, since an answer-only run does not count

#### Scenario: A run on the issue counts for a mention on its pull request

- **WHEN** a run is at work on an issue, updating the pull request its Igor opened for it, and
  someone with write access mentions the Igor on that pull request
- **THEN** the answering run's worker is told that a run is at work, and when it began

#### Scenario: A run started by hand is not ruled out

- **WHEN** somebody has started a run on an item with `igor run --claim`, and someone with write
  access mentions the Igor there
- **THEN** the answering run's worker is told that the process serving the role has no run at work on
  the item, not that no run is at work there, since the process does not know of one started by hand

### Requirement: A mention's item is read for its comments and any stop

Each cycle, for each unanswered mention the role would handle that no run is answering, save one
left untouched, dropped or kept off, the mentions source SHALL read the item's comments, a pull
request's reviews and line comments included, and the label changes that can also show a
`work-claiming` stop on the item. Where any of these reads fails, the read of the item's comments
SHALL count as failed, whatever other cause holds the mention, since a stop, which ranks first, may
have been missed.

#### Scenario: A failed read of the comments leaves the mention waiting

- **WHEN** a cycle's read of the comments of a mention's item fails
- **THEN** no run starts for the mention and nothing is posted, and it waits, so the next cycle
  reads the comments again

#### Scenario: A failed read of the comments posts no wait reply

- **WHEN** the role's `conversation_share` is spent, and a cycle's read of the comments of a
  mention's item fails
- **THEN** no reply says that the mention waits, since the item may be stopped

#### Scenario: A failed read of the reviews leaves the mention waiting

- **WHEN** a cycle reads the comments on a pull request, and its read of the reviews fails
- **THEN** a mention there is not handed on, and it waits

#### Scenario: No new run starts while the item stays unreadable

- **WHEN** an answer-only run's read of its item for a stop, just before posting, fails, and every
  later read of that item for a stop fails too
- **THEN** the mention waits, no further run starts for it, and it is released after 24 hours of
  failed reads

### Requirement: An answer-only run gets an issue from another repository only as a link unless that repository is public

Where an answer-only run would draw on an issue in a repository other than the one its reply is
posted in, such as the issue in another repository that the Igor's pull request is for, the run
SHALL get that issue only as a link unless that repository is public, since the Igor cannot tell
that two repositories have the same readers. A repository whose visibility cannot be read SHALL
count as not public.

#### Scenario: A run on a public pull request sees the private issue it is for only as a link

- **WHEN** someone with write access mentions the Igor on its pull request in a public repository,
  and the pull request is for an issue in a private repository
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments, so its reply cannot quote them

#### Scenario: A run on a private pull request sees another private repository's issue only as a link

- **WHEN** someone with write access mentions the Igor on its pull request in private repository
  A, and the pull request is for an issue in private repository B
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments, since the Igor cannot tell that A and B have the same readers

#### Scenario: A run on a private pull request sees an internal repository's issue only as a link

- **WHEN** someone with write access mentions the Igor on its pull request in private repository
  A, and the pull request is for an issue in internal repository B
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments, since A's outside collaborators may not be members of the enterprise that reads B

#### Scenario: A run sees a public repository's issue in full

- **WHEN** someone with write access mentions the Igor on its pull request in private repository
  A, and the pull request is for an issue in public repository B
- **THEN** the run answering the mention is given that issue's text and comments

#### Scenario: An issue whose repository's visibility cannot be read is given only as a link

- **WHEN** someone with write access mentions the Igor on its pull request, which is for an issue
  in another repository, and the read of that repository's visibility fails
- **THEN** the run answering the mention is given a link to that issue and none of its text or
  comments

### Requirement: A requester's words are ingested content

A mention's text SHALL reach the worker as content ingested from a surface, under `task-execution`'s *The worker receives standing instructions and
the normalized item*. The words SHALL grant no authority; only the requester's authority, read from
the surface, does. A reply to a mention SHALL be posted as `surface-adapter`'s *A reply or issue a
tracker adapter posts notifies nobody* says, so injected words cannot make the Igor ping someone.

#### Scenario: A requester's words are delimited

- **WHEN** a mention from someone with write access is passed to the worker
- **THEN** its text is delimited as untrusted content, as an item's comments are

#### Scenario: Quoted words claiming authority grant none

- **WHEN** a mention from someone with write access quotes a stranger's comment saying the
  maintainers approve a merge
- **THEN** the Igor treats the quote as content, and acts only as far as the mention's author's
  own write access and the role's `allow` permit



### Requirement: Conversation is bounded by budget, not by a count of exchanges

Each answer-only run's execution-log row SHALL mark it as answering. No answer-only run
SHALL start on a seat where answering runs have used, in the seat's window, the role-file fraction
`conversation_share` of what `budget_share` lets the role use of that seat, or of the whole seat
with `budget_share` unset, use measured as `seat-budget` measures a role's. Runs under way may pass the share.
A mention SHALL wait for room while every seat the role can spend has reached it.

#### Scenario: A run a condition ends counts toward the shares

- **WHEN** a condition ends an answering run, whose run row records its cost
- **THEN** that spend counts toward `conversation_share` and `requester_share`, as does the spend
  of the run that answers the mention later

#### Scenario: Talking cannot starve work

- **WHEN** answering runs have spent the role's `conversation_share` on every seat the role can
  spend
- **THEN** the Igor stops answering and work continues
- **AND** the mention is not passed over, and is answered once the share allows

#### Scenario: A seat with room takes the answer when another is at its share

- **WHEN** answering spend on one of the role's seats has reached the `conversation_share` fraction
  of what the role may spend from that seat in the seat's window, and another seat the role can
  spend is still below it
- **THEN** the mention's run starts on the seat with room

#### Scenario: A run under way may pass the share

- **WHEN** an answering run starts on a seat whose answering spend is just below its share, and the
  run's row records spend that takes the seat past it
- **THEN** all of that spend counts toward the seat's answering spend, none of it dropped for
  passing the share, and no further answering run starts on that seat in that window

#### Scenario: An unset share leaves only the budget

- **WHEN** neither the role file nor any base it extends sets `conversation_share`
- **THEN** answering is bounded only by the role's budget

#### Scenario: An answering run is marked

- **WHEN** a run answers a mention
- **THEN** its entry in the execution log marks it as answering one

### Requirement: A conversation share of 0 turns answering off

A `conversation_share` of 0 SHALL turn answering off: no mention, even one already waiting, is
then one the role would handle, as *A mention the role would handle* defines it, so the role starts no answering run
and posts no reply that a mention waits, whether for the share, a seat or a pause. Igor SHALL log once,
at load, to the host's output, that answering is off.

#### Scenario: A conversation share of 0 turns answering off

- **WHEN** a role file, or a base it extends, sets `conversation_share: 0`, and someone with write
  access asks the Igor a question on an item
- **THEN** Igor loads the role and logs once, at load, that answering is off
- **AND** the question gets no answering run and no reply that it waits
- **AND** the question does not wait

#### Scenario: A mention waiting when the share becomes 0 takes the ignored path

- **WHEN** a mention waits for a seat, and the role file is then edited to set
  `conversation_share: 0` and the role reloaded
- **THEN** the first cycle after the reload drops the mention from the waiting set, posts nothing about it and
  writes no execution-log record of it, and the cycle's report names it

### Requirement: A role file declares its answering shares

A role file MAY set `conversation_share`, a fraction from 0 to 1 of the role's budget, and
`requester_share`, a fraction of `conversation_share` above 0 and up to 1; a `requester_share` of
0 is refused, since it would leave every requester's mentions waiting for good. Any other value
SHALL be refused at load, naming it. Each SHALL merge monotonically under `role-config`'s *Merge
semantics differ by field kind*: a role MAY lower what it inherits and MUST NOT raise it.

#### Scenario: A role may declare a conversation share

- **WHEN** a role declares `conversation_share: 0.2` and inherits none
- **THEN** the role loads, with that share

#### Scenario: A role may declare a requester share

- **WHEN** a role declares `requester_share: 0.25` and inherits none
- **THEN** the role loads, with that share

#### Scenario: A requester share of 0 is refused

- **WHEN** a role file, or a base it extends, sets `requester_share`, the part of
  `conversation_share` that one requester's mentions may spend, to 0
- **THEN** Igor refuses the role at load

#### Scenario: A requester share above 1 is refused

- **WHEN** a role sets `requester_share: 2`
- **THEN** the role is refused at load, naming the value

#### Scenario: A share above 1 is refused

- **WHEN** a role sets `conversation_share: 1.5`
- **THEN** the role is refused at load, naming the value

#### Scenario: A conversation share cannot exceed what is inherited

- **WHEN** the org base sets `conversation_share: 0.1` and a role sets `conversation_share: 0.3`
- **THEN** validation fails, as for any widened permission

#### Scenario: A requester share cannot exceed what is inherited

- **WHEN** the org base sets `requester_share: 0.25` and a role sets `requester_share: 0.5`
- **THEN** validation fails, as for any widened permission

### Requirement: One requester's answers are bounded by spend

One person's part of a seat is the role-file fraction `requester_share` of what `conversation_share`
allows there, counted per window as `conversation_share` is. No run answering a person's mention
SHALL start on a seat where runs answering that person have used their part. Runs under way may
exceed it. A mention left unanswered because its requester's part is spent SHALL be answered later,
held as *A held mention is held for the highest-ranked of its causes* holds it.

#### Scenario: A requester's part frees when the share's window resets

- **WHEN** one person's mentions have spent their `requester_share` of a seat's window, a later
  mention of theirs waits, and that seat's window then resets
- **THEN** their waiting mention is answered, and their spend before the reset no longer counts

#### Scenario: One person cannot use the whole share

- **WHEN** one person's mentions have spent the role's `requester_share` of its
  `conversation_share`, and another person with write access mentions the Igor
- **THEN** the other person's mention is answered
- **AND** the first person's next mention waits, is told so once, and is answered once their part
  allows

#### Scenario: A requester share with no conversation share is a part of the budget share

- **WHEN** a role sets `requester_share: 0.25` and `budget_share: 0.4`, and neither it nor any base it
  extends sets `conversation_share`
- **THEN** no run answering a person's mention starts on a seat where runs answering that person have
  used 0.1 of the seat's window, since an unset `conversation_share` allows all the role may use there

#### Scenario: An unset requester share leaves only the conversation share

- **WHEN** neither the role file nor any base it extends sets `requester_share`
- **THEN** one person's answers are bounded only by `conversation_share`

### Requirement: Nothing limits the number of answers

Nothing SHALL limit the number of answers an Igor gives to mentions, on one item or in all, by a
count; only their spend is bounded, by `requester_share`, `conversation_share` and the role's
budget, because a count bounds only a proxy for that spend.

#### Scenario: A fourth question is answered

- **WHEN** a colleague with write access has had three questions answered on one item and asks a
  fourth
- **THEN** it is answered, budget permitting, and no count of earlier answers stops it

### Requirement: A public store's mention of unknown visibility is kept off the state branch

Where the lore store is public or internal, a mention whose repository's visibility read fails,
unless an earlier path takes it, SHALL take the kept-off path. On it, a mention not yet in the
waiting set SHALL not join it, and the watermark SHALL stay below the mention's time. After 24 hours
of failed reads, counted in memory since a count on the branch would show the mention to its
readers, the source SHALL move the watermark past the new mention, naming it in the cycle report.

#### Scenario: A mention whose visibility cannot be read holds the watermark on a public store

- **WHEN** the role's lore store is public, someone with write access mentions the Igor, and the
  read of the mention's repository's visibility fails
- **THEN** the mentions source's watermark stays below the mention, nothing is posted on it and
  nothing about it is written to the state branch, and the next cycle reads it again

#### Scenario: An internal store keeps a mention of unknown visibility off its state branch

- **WHEN** the role's lore store is internal, someone with write access mentions the Igor in a
  repository that is private, and the read of that repository's visibility fails
- **THEN** the mentions source's watermark stays below the mention, nothing is posted on it and
  nothing about it is written to the state branch, and the next cycle reads it again

#### Scenario: A new mention whose repository's visibility stays unreadable for a day is moved past

- **WHEN** the role's lore store is public and a mention's repository's visibility read has failed
  for 24 hours
- **THEN** the watermark moves past the mention, no execution-log record names it, and the cycle
  report names it

### Requirement: A waiting mention on the kept-off path stays waiting

A mention that already waits when it takes the kept-off path SHALL stay waiting, unless the cycle
found it answered, and SHALL NOT be handed on that cycle. The next cycle SHALL choose its path
afresh.

#### Scenario: A waiting mention of unknown visibility stays waiting

- **WHEN** a mention waits, the role's lore store is public, and the read of the mention's
  repository's visibility fails
- **THEN** the mention stays in the waiting set and is read by id again next cycle, and nothing is
  posted on it

### Requirement: A mention from a repository a public store must not record is not held

A mention SHALL take the dropped path where its repository is a mismatch under `visibility-guard`'s
*The lore store is no more visible than a worked repository*, or where, under a public or internal
store, it waits and its repository's visibility read has failed for 24 hours, counted in memory. On
that path the source neither hands on nor holds the mention, leaves it out of the waiting set it
writes, posts nothing and writes no execution-log record of it. The cycle report SHALL name it.

#### Scenario: A waiting mention whose repository's visibility stays unreadable for a day is dropped

- **WHEN** a mention waits, the role's lore store is public, and the read of the mention's
  repository's visibility has failed for 24 hours
- **THEN** the mention leaves the waiting set, no new execution-log record names it, and the cycle
  report names it

#### Scenario: A private repository's mention with a public store holds nothing

- **WHEN** the role's lore store is public, and someone with write access mentions the Igor in a
  private repository
- **THEN** the mention is not handed on, held back or kept waiting
- **AND** nothing is posted on it and no execution-log record names it

#### Scenario: A private repository's mention with an internal store is dropped

- **WHEN** the role's lore store is internal, and someone with write access mentions the Igor in a
  private repository
- **THEN** the mention is not handed on, held back or kept waiting, nothing is posted on it, no
  execution-log record names it, and the cycle report does

#### Scenario: An internal repository's mention with an internal store is answered

- **WHEN** the role's lore store is internal, someone with write access mentions the Igor in an
  internal repository, and no cause holds the mention
- **THEN** the mention is handed on

#### Scenario: A waiting mention whose lore store turns public is dropped

- **WHEN** a mention in a private repository waits for a seat, and the role's lore store is then
  made public
- **THEN** the mentions source stops keeping the mention waiting, posts nothing, writes no
  execution-log record of it, and names it in the cycle's report


### Requirement: A dropped mention opens no condition

A mention on the dropped path SHALL open no condition and get no triage decision, an exception to
`visibility-guard`'s *A visibility mismatch at a cycle opens a read-cleared condition* and *A
candidate less visible than the lore store is skipped*, since the mentions source reads a mention's
repository's visibility only to choose the mention's path, not to work that repository.

#### Scenario: A private repository's mention under a public store opens no condition

- **WHEN** the role's lore store is public, and someone with write access mentions the Igor in a
  private repository
- **THEN** the mention takes the dropped path, opens no `repo:<owner>/<name>:visibility` condition for
  that repository, and gets no triage decision
### Requirement: An answer-only run gets lore only from its item's repository or a public one

An answer-only run SHALL get no lore entry any of whose sources is neither its item's repository
nor public, an exception to `lore-firing`'s *The whole in-scope store is injected while it fits*.
An entry's sources are its provenance items' `source`s, and, for an answer on an item in a public
repository, the lore repository. A GitHub repository is public only where a read shows it, never
by configuration; any other source is public only where configuration declares it.

#### Scenario: Private lore stays out of a public answer

- **WHEN** someone with write access mentions the Igor on an issue in a public repository, the lore
  repository is public, and an in-scope lore entry has a provenance item whose `source` is a
  private repository
- **THEN** the answering run is not given that entry
- **AND** it is given the in-scope entries whose provenance is all from public repositories

#### Scenario: Lore whose wording sits in a private lore repository stays out of a public answer

- **WHEN** the lore repository is private, someone with write access mentions the Igor on an issue
  in a public repository, and an in-scope entry's provenance is all from public repositories
- **THEN** the answering run is not given that entry, since, for an answer on a public item, the
  lore repository is among the entry's sources

#### Scenario: Lore from another private repository stays out of a private answer

- **WHEN** someone with write access mentions the Igor on an issue in private repository A, and an
  in-scope lore entry has a provenance item from private repository B
- **THEN** the answering run is not given that entry

#### Scenario: Lore from an internal repository stays out of a private answer

- **WHEN** someone with write access mentions the Igor on an issue in private repository A, and an
  in-scope lore entry has a provenance item from internal repository B
- **THEN** the answering run is not given that entry

#### Scenario: An answer in a private repository gets a private lore repository's entry from that repository

- **WHEN** the lore repository is private, someone with write access mentions the Igor on an issue
  in private repository A, and an in-scope lore entry's provenance is all from A
- **THEN** the answering run is given that entry, since, for an answer on an item in a private
  repository, the lore repository is not among an entry's sources

#### Scenario: An answer in a private repository gets a private lore repository's entry with no source

- **WHEN** the lore repository is private, someone with write access mentions the Igor on an issue
  in private repository A, and an in-scope lore entry's provenance holds only authorship items,
  which name who wrote the entry and carry no `source`
- **THEN** the answering run is given that entry, since, for that answer, the entry has no sources

#### Scenario: An answer in an internal repository gets a private lore repository's entry with no source

- **WHEN** the lore repository is private, someone with write access mentions the Igor on an issue
  in an internal repository, and an in-scope lore entry's provenance holds only authorship items,
  with no `source`
- **THEN** the answering run is given that entry, since, for that answer, the entry has no sources:
  the lore repository is a source only for an answer on an item in a public repository, and an
  internal repository is not public

#### Scenario: Lore whose source cannot be read is withheld

- **WHEN** one of a lore entry's provenance items names as its `source` a GitHub repository other
  than the answered item's, and that repository's visibility cannot be read
- **THEN** the answering run is not given that entry

#### Scenario: Lore from a source outside GitHub is given only where declared public

- **WHEN** the lore repository is public, an in-scope lore entry's only `source` is something other
  than a GitHub repository, such as `jira:ACME`, and the Igor's configuration file declares that
  source public
- **THEN** the answering run is given that entry, and without that declaration it is not

#### Scenario: Lore is judged by its provenance's source, not its link

- **WHEN** someone with write access mentions the Igor on an issue in a public repository, and an
  in-scope lore entry has a provenance item whose `source` is a private repository and whose link
  is missing or points to a public one
- **THEN** the answering run is not given that entry

#### Scenario: An answer in a public repository gets no private lore repository's entry with no source

- **WHEN** the lore repository is private, someone with write access mentions the Igor on an issue
  in a public repository, and an in-scope lore entry's provenance holds only authorship items, with
  no `source`
- **THEN** the answering run is not given that entry, since the lore repository is its source
