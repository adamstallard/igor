## ADDED Requirements

### Requirement: A recorded failure carries what a reader who was not there can act on

Where a cycle records a failure of its own to the state branch, the entry SHALL carry whatever
machine-readable identity the fault arrived with, such as an error code, a response status or an
exit status, and the origin of the fault: where it was raised, and each place where code re-threw it
before it was recorded. Both SHALL be readable separately from the sentence a person reads. The
entry SHALL NOT give a fault an identity it did not arrive with.

#### Scenario: A fault carrying a code

- **WHEN** a cycle records a failure whose fault carried a machine-readable identity
- **THEN** that identity is readable from the entry on its own
- **AND** reading it does not require parsing the sentence

#### Scenario: A fault carrying no code

- **WHEN** a cycle records a failure whose fault carried no machine-readable identity
- **THEN** the entry is still recorded, with the origin of the fault
- **AND** no identity is invented for it

#### Scenario: A cycle's own faults are what is governed

- **WHEN** a source will not answer, a credential cannot be read, a call throws or a write fails
  during a cycle, and the cycle records the failure
- **THEN** the entry carries the fault's origin, and its identity where it arrived with one

#### Scenario: An execution's outcome record is unchanged

- **WHEN** a run on a claimed item ends, whether it succeeded or failed, before its worker started
  or after
- **THEN** the record of its outcome holds what it would without this requirement, since a run's
  outcome is not a failure of the cycle's own

#### Scenario: A run's failure ends the cycle

- **WHEN** the failures of claimed items' runs end a cycle early, and a row of the execution log names
  them
- **THEN** that row holds what it would without this requirement, since each failure it names is a run's
  outcome

### Requirement: A failure entry holds only named fields

A *failure entry*, one failure of the cycle's own in its record on the state branch, SHALL hold a
sentence a person reads, the fault's identity where it arrived with one, and the fault's origin, and
nothing else.

#### Scenario: An error object that lists a program's arguments

- **WHEN** a program cannot be started, and the error object lists the arguments it was to be given
- **THEN** the failure entry holds the sentence, the identity and the origin
- **AND** it holds none of those arguments

### Requirement: Igor writes a failure entry's sentence itself

The sentence SHALL say what Igor was doing when the fault arrived and name what it was doing it to,
such as a source, a seat or an item's id. It SHALL NOT hold any of the fault's own message, because
a message can quote an item's text or a role's instructions, and anyone who can read the repository
can read the state branch.

#### Scenario: A model's answer cannot be read

- **WHEN** a triage call returns an answer that holds no verdict, and the error's message quotes it
- **THEN** the failure entry says that the triage call about that item failed
- **AND** it holds no part of the answer

#### Scenario: A program fails and prints why

- **WHEN** the command that fetches a seat's credential fails and prints an error
- **THEN** the failure entry names the seat and holds the command's exit status
- **AND** it holds neither the command nor what it printed

### Requirement: A status a program printed is part of the identity

Where a failed program printed an HTTP status or a named kind of error in a form Igor reads as a
value, such as a field of a JSON object, the failure entry SHALL hold that value in the fault's
identity, because without it a reader could not tell an expired credential from an outage.

#### Scenario: A triage call is refused for its credential

- **WHEN** the program Igor starts to make a triage call fails, and it printed the HTTP status 401 and
  the kind `authentication_error` as values
- **THEN** both are readable from the failure entry's identity

### Requirement: A fault's identity holds no prose

Each value in a fault's identity SHALL be a whole number, or a single word in the form Igor expects of
that value, such as `authentication_error`. Any other value SHALL be left out of the failure entry,
because a program can put any text in a field Igor reads. Leaving a value out is an exception to *A
recorded failure carries what a reader who was not there can act on* and *A status a program printed
is part of the identity*.

#### Scenario: A sentence where an error code belongs

- **WHEN** a fault's error code is a sentence that quotes an item's text
- **THEN** the failure entry holds the sentence Igor wrote and the fault's origin, and no error code

### Requirement: A fault's origin holds no absolute path

Where a fault's origin names a file, it SHALL give the file's path within Igor's own directory. For a
file outside it, the origin SHALL give the path from `node_modules` where the file is under a folder
of that name, and only the file's name where it is not, because an absolute path would publish the
machine's user and folder names.

#### Scenario: A fault raised outside Igor's directory

- **WHEN** a fault was raised in a file of a package installed outside Igor's own directory
- **THEN** the failure entry names the file by its path from `node_modules`

#### Scenario: A fault raised in a file of no package

- **WHEN** a fault was raised in a file outside Igor's own directory and under no `node_modules` folder
- **THEN** the failure entry holds the file's name and none of its folders

### Requirement: A fault of unknown origin says so

Where a caught fault does not say where it was raised, the failure entry SHALL say that the place is
unknown.

#### Scenario: What was thrown is not an error object

- **WHEN** a cycle records a fault that was thrown as a plain string, which carries no stack
- **THEN** the entry says that where it was raised is unknown
- **AND** where code wrapped the string in an error, the entry does not give that code's place as where
  the fault was raised

### Requirement: A fault reaches the record with its origin intact

A fault SHALL reach the record with its origin intact. Where it is re-thrown or re-described on the
way, the original SHALL be carried along rather than replaced by a description of it, because the
record can hold only what reached it.

#### Scenario: A fault wrapped before it was recorded

- **WHEN** a fault is re-thrown or re-described between where it was raised and where it is recorded
- **THEN** the entry names where it was raised, and every place that re-threw it
- **AND** the identity the original carried is readable from the entry

### Requirement: A recorded failure still yields one line for a live reader

Each failure SHALL still be shown as a single line to whoever is watching Igor run. That line SHALL
hold the start of the fault's own message, which the failure entry leaves out, because what Igor
prints as it runs is not on the state branch.

#### Scenario: A live reader sees the message

- **WHEN** a triage call fails, and the program that made it prints several lines saying why
- **THEN** whoever watches the run sees one line, holding the start of what it printed

### Requirement: A failed triage call leaves the candidate in the pool

Where a cycle makes a triage call about a candidate and that call fails, the candidate SHALL remain
among those a later cycle triages, though nothing about the item has changed. This is an exception
to *Watermarks reduce reconsideration without governing it*, under which an item seen once is not
triaged again until it changes. *The number of carried candidates is bounded* and *A run that looks
back leaves carrying alone* limit it.

#### Scenario: A failed call is not a verdict

- **WHEN** a cycle's triage call about a candidate fails, and the bound on carried candidates does
  not shed it
- **THEN** a later cycle asks about that candidate again
- **AND** nothing about the item has to change for it to be asked about

#### Scenario: A failure beside a verdict costs only its own candidate

- **WHEN** some of a cycle's triage calls fail and the rest return verdicts
- **THEN** the candidates that got verdicts are not asked about a second time
- **AND** the candidates whose calls failed are asked about again, except any the bound on carried
  candidates sheds

#### Scenario: A call that was never made is not a failed call

- **WHEN** a fault stops a triage call about a candidate being made at all
- **AND** no earlier failed call left that candidate carried, a case *A carried candidate never holds the
  source mark* covers
- **THEN** the candidate is not carried
- **AND** it is recorded as untriaged and holds its source's mark back, as *A candidate left untriaged
  is not a candidate triage decided about* requires

### Requirement: A failed candidate is carried by its id

Where a source's watermark, its *mark*, advances past a candidate whose triage call failed, the
candidate SHALL be *carried*: the cycle SHALL keep its id on the state branch beside the source's
mark, under the same key, which is what tells one source's mark from another's there. The cycle
SHALL change no candidate carried under a key that belongs to none of its own sources.

#### Scenario: Another source's carried candidates are left alone

- **WHEN** a cycle saves the marks of its own sources, and candidates are carried under a key that is
  not one of theirs
- **THEN** those candidates are still carried afterwards

### Requirement: A failed triage call is recorded as no verdict

Where a triage call about a candidate fails in a cycle that writes a record, the cycle SHALL record
that it reached no verdict on that candidate, with a reason that holds none of the fault's message.
The failure entry, which records the fault itself, MUST NOT be the only record the cycle leaves of
that candidate, and the candidate MUST NOT be recorded as decided about.

#### Scenario: The failure entry is not the whole record

- **WHEN** a candidate's triage call fails in a cycle that writes a record
- **THEN** the cycle records that no verdict was reached on that candidate, and why
- **AND** that reason holds no part of the fault's message
- **AND** nothing records it as skipped, out of lane, or otherwise decided about

### Requirement: A preview keeps no candidate for a later cycle

A preview, which is a cycle run only to show what it would claim, SHALL store no carried candidate
and clear none.

#### Scenario: A triage call fails in a preview

- **WHEN** a cycle runs to show what it would claim, and one of its triage calls fails
- **THEN** the state branch is as it was before the cycle

#### Scenario: A preview skips a carried candidate

- **WHEN** a preview's triage decides to skip a candidate that an earlier cycle carried
- **THEN** the candidate is still carried

### Requirement: A run that looks back leaves carrying alone

A run told to look back a number of days, instead of from the stored marks, saves no mark, so it
SHALL store no carried candidate and clear none, because the two are saved in one write.

#### Scenario: A triage call fails in a run that looks back

- **WHEN** a run is told to look back 30 days, and one of its triage calls fails
- **THEN** its record holds the failure
- **AND** the marks and the carried candidates are as they were before the run

#### Scenario: A run that looks back skips a carried candidate

- **WHEN** a run is told to look back 30 days, and its triage decides to skip a candidate that an
  earlier cycle carried
- **THEN** the candidate is still carried

### Requirement: A failed candidate older than a decided one is passed

Where a triage call failed in a cycle that saves its marks, and another candidate of the same
source, updated at the same time or later, got a verdict, the source's mark SHALL advance as though
the failed call had returned a verdict too, so that no candidate the cycle decided about is asked
about a second time.

#### Scenario: The mark still advances over a cycle that had a failure

- **WHEN** a source's triage calls in a cycle include one that failed and one about a newer candidate
  that returned a verdict, and nothing else holds that source's mark back
- **THEN** the mark advances over everything the cycle examined, the failed candidate included
- **AND** that candidate is the only one the next cycle triages again because of the failure

### Requirement: A failed candidate newer than any decided one holds the mark

Where a triage call failed in a cycle that saves its marks, and no candidate of the same source
updated at the same time or later got a verdict, the source's mark SHALL stay below the failed
candidate, unless that candidate was already carried. The cycle SHALL NOT start to carry that
candidate, because an outage of the model provider can fail more candidates than may be carried.

#### Scenario: The model provider is down

- **WHEN** every triage call a cycle makes fails, and more fail than the bound on carried candidates
  keeps
- **THEN** the next cycle offers every one of those candidates again
- **AND** no candidate is shed

#### Scenario: The model provider goes down partway through a cycle

- **WHEN** a cycle's first triage call about a source's candidates returns a verdict, and every later
  one fails, more of them than the bound on carried candidates keeps
- **THEN** the next cycle again offers every candidate whose call failed, and not the one that got the
  verdict
- **AND** no candidate is shed

#### Scenario: Another source got a verdict

- **WHEN** every call about one source's candidates failed, and a call about another source's candidate
  returned a verdict in the same cycle
- **THEN** the first source's mark still stays below the candidates whose calls failed

#### Scenario: A carried candidate fails again beside new ones

- **WHEN** every call about a source's candidates failed, and one of those candidates was carried from
  an earlier cycle
- **THEN** that candidate is still carried, and the mark does not move back below it

#### Scenario: Candidates that fail every time take every call

- **WHEN** the candidates a cycle asks about, as many as a cycle may, all fail in every cycle because
  of their own content
- **THEN** each cycle asks about the same candidates, and its record holds a failure entry for each
- **AND** no cycle triages a newer candidate of any source until an edit to one of them moves it later
  in the order or stops its call failing, or one of them is closed or no longer returned by its
  source's query

### Requirement: A carried candidate is offered from its source's query

Where a source's query returns a carried candidate, a cycle that starts from the stored marks SHALL
offer it to triage although the mark has passed it. Where the query's result is complete and the
candidate, carried when the cycle began, is not in it, a cycle that saves its marks SHALL stop
carrying it, because the source no longer offers the item. A run told to look back a number of days
does not start from the stored marks.

#### Scenario: A carried candidate is offered although the mark has passed it

- **WHEN** an earlier cycle carried a candidate whose call failed, and in a cycle that starts from the
  stored marks, the candidate's source returns it
- **THEN** that candidate is offered to triage even though its `updatedAt` is below the source's mark

#### Scenario: A run that looks back leaves out an older carried candidate

- **WHEN** a run is told to look back 3 days, and its source's query returns a carried candidate last
  updated 10 days ago
- **THEN** the run does not offer that candidate to triage, and it is still carried

#### Scenario: A carried item no longer matches the query

- **WHEN** a carried item was closed, relabelled or deleted since its triage call failed, and it is not
  in the complete result of its source's query in a cycle that saves its marks
- **THEN** the cycle does not offer it to triage, and stops carrying it

#### Scenario: Another process starts to carry an item meanwhile

- **WHEN** another Igor process, which shares the state branch, starts to carry an item after a cycle
  began, and the item is not in the complete result of that cycle's query
- **THEN** the item is still carried after the cycle saves its marks

#### Scenario: The query fails

- **WHEN** a source's query fails in a cycle
- **THEN** every candidate carried for that source is still carried

#### Scenario: The tracker cuts the result off

- **WHEN** more items match a source's query than the tracker returns for one search, and a carried
  candidate is not among those returned
- **THEN** the candidate is still carried

### Requirement: A carried candidate never holds the source mark

A carried candidate SHALL NOT hold its source's mark back, whatever keeps a cycle from triaging or
claiming it, because pulling the mark back below it would make later cycles triage again every
decided item that is newer than it. This is an exception to *A candidate left untriaged is not a
candidate triage decided about* and to *Watermarks reduce reconsideration without governing it*.

#### Scenario: No seat can pay when a carried candidate is offered

- **WHEN** a cycle offers a carried candidate, and no seat can pay for its triage call
- **THEN** the source's mark does not move back, and the candidate is still carried

#### Scenario: A carried item was edited, chosen and not claimed

- **WHEN** a carried item was edited since the mark passed it, triage chooses it, and the budget runs
  out before it is claimed
- **THEN** the source's mark is not held below it, and the candidate is still carried

### Requirement: Losing the carried record loses its candidates

Losing the record of carried candidates from the state branch SHALL cost no more than those
candidates, each of which might not be triaged again until its item changes. This is an exception to
*State is a cache and correctness never depends on it*.

#### Scenario: All discovery state is lost

- **WHEN** the marks and the carried candidates are deleted from the state branch, and a carried item
  was last updated too long ago for *A first run does not face the whole backlog* to consider it
- **THEN** that candidate is not offered to triage again until its item changes

### Requirement: A carried candidate clears once a cycle decides about it

When a cycle saves its marks, it SHALL stop carrying each candidate that it claimed, that triage
decided to skip, or whose claim the tracker refused. It SHALL also stop carrying a candidate that it
skipped before triage for a reason that never holds a mark back, such as the item being closed.

#### Scenario: A carried candidate clears when something is decided about it

- **WHEN** a cycle that saves its marks claims a carried candidate, its triage skips it, or the cycle
  skips it before triage because the item is closed
- **THEN** the candidate stops being carried
- **AND** a later cycle does not offer it again unless the item itself changes

#### Scenario: The tracker refuses the claim

- **WHEN** in a cycle that saves its marks, triage chooses a carried candidate, and the tracker refuses
  the claim
- **THEN** the candidate stops being carried

#### Scenario: A carried candidate is chosen and not claimed

- **WHEN** triage decides that a carried candidate is to be worked, and the cycle's budget runs out
  before the candidate is claimed
- **THEN** it is still carried, and a later cycle offers it again

#### Scenario: A skip that only waits

- **WHEN** a person told Igor to stop working on a carried candidate's item, and a cycle skips the
  candidate because Igor waits a set time after such a stop
- **THEN** it is still carried

### Requirement: The number of carried candidates is bounded

The number of candidates carried for each source SHALL be bounded, because a candidate whose own
content makes every triage call about it fail never reaches a decision. Where a source's bound sheds a
candidate, it SHALL shed the one of that source carried longest and, among those first carried in the
same cycle, the one whose item was updated longest ago.

#### Scenario: The bound sheds what has been carried longest

- **WHEN** more candidates of one source would be carried than the bound allows
- **THEN** what is shed is what has been carried longest, not what failed most recently

#### Scenario: More calls fail in one cycle than the bound keeps

- **WHEN** one cycle would start to carry more candidates of one source than the bound allows
- **THEN** those it sheds are the ones whose items were updated longest ago

### Requirement: A candidate the bound sheds is reported

Where the bound on carried candidates sheds one that its source's mark has passed, that candidate is
lost: it might not be triaged again until its item changes. The cycle SHALL report it both where a
person watching the run sees it and in the cycle's record on the state branch.

#### Scenario: A shed candidate is reported to whoever watches the run

- **WHEN** the bound sheds a carried candidate that its source's mark has passed
- **THEN** the cycle reports that it stopped carrying it where a person watching the run sees it
- **AND** its record on the state branch names the candidate

#### Scenario: The mark has not passed a shed candidate

- **WHEN** the bound sheds a carried candidate whose item was edited, and its source's mark is still
  earlier than the time of that edit
- **THEN** the cycle does not report the candidate as lost, and the next cycle offers it to triage

### Requirement: Carried candidates do not starve fresh ones

Carried candidates SHALL NOT prevent a cycle reaching candidates it has never triaged. A cycle that
is offered more carried candidates than its cap on model calls allows SHALL still triage fresh ones,
though that leaves carried ones with older updates untriaged. This is an exception to *A candidate
left untriaged is not a candidate triage decided about*, under which a cycle that reaches its cap
leaves the newest candidates untriaged.

#### Scenario: Carried candidates do not starve fresh ones

- **WHEN** a cycle is offered more carried candidates than its cap on model calls allows
- **THEN** it still triages candidates it has never triaged before

### Requirement: Carried candidates take their calls in random order

Where a cycle can make triage calls for only some of its carried candidates, it SHALL choose at random
which ones get a call, because in a fixed order the ones whose calls fail every time could take those
calls in every cycle. This is an exception to *A candidate left untriaged is not a candidate triage
decided about*, under which the candidates left without a call are the newest.

#### Scenario: The oldest carried candidates fail every time

- **WHEN** a source carries more candidates than get a call in one cycle, every cycle has at least one
  call for a carried candidate, and the calls for the ones with the oldest updates fail every time
- **THEN** over many cycles, each of its carried candidates gets a call
