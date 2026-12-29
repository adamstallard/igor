## ADDED Requirements

### Requirement: A mention narrows what an Igor may do

A mention that may get work is one from someone with write access, on an item nobody but the
Igor holds or is assigned, to a role whose `allow` has `comment` and whose claims are taken on
GitHub. The item is an open issue that triage's in-flight skip passes or, for a mention on an open artifact the
Igor authored, the item that artifact is for. Such a mention SHALL get work only where triage gives
it work. Every other mention SHALL get no work, filing included, and at most an answer.

#### Scenario: Asked for help on an item somebody holds

- **WHEN** the person an item is assigned to, who has write access, mentions the Igor on it
- **THEN** the Igor investigates and answers
- **AND** it does not claim the item, and the assignee keeps it

#### Scenario: Asked for work on a closed item

- **WHEN** someone with write access asks the Igor to fix something on a closed issue
- **THEN** the Igor answers, and does not reopen or work the issue

#### Scenario: Asked to work on a pull request the Igor did not author

- **WHEN** someone with write access mentions the Igor on a person's pull request and asks it to
  change the code
- **THEN** the Igor answers, and changes nothing on the pull request

#### Scenario: A colleague with write access directs work

- **WHEN** someone with write access asks the Igor to act within its lane and permissions, on
  an open issue nobody else holds or is assigned, with no work in flight
- **THEN** it acts

#### Scenario: A role that may not comment starts nothing for a mention

- **WHEN** a role whose `allow` has `draft-pr` and lacks `comment` is asked by someone with write
  access, on an open issue in its lane that nobody holds, to fix it
- **THEN** the mention starts no run and nothing is posted for it
- **AND** the issue is still worked where discovery returns it

#### Scenario: A role that claims on Linear answers a request for work

- **WHEN** a role whose claiming tracker is Linear is asked on GitHub, by someone with write
  access, to fix an open issue
- **THEN** its Igor answers the mention, and claims, files and works nothing for it

### Requirement: A filing run is a run that claims nothing

A filing run, the run that files an issue for a mention, SHALL start no worker, make no model call
and take no claim, worker slot, seat or share. A mention whose triage verdict names a filing SHALL
NOT be held for want of a seat, a share or a free worker slot, an exception to *A held mention is
held for the highest-ranked of its causes*. A filing run SHALL be a run that claims no item under
`stuck-conditions`' *A run that claims nothing is held to every condition but a refused command's*.

#### Scenario: A filing run waits for no share once triaged

- **WHEN** triage gave a mention a filing verdict, and answering then spends the conversation share
  before the filing run starts
- **THEN** the filing run starts, files the issue and answers the mention, and spends nothing of
  the share
- **AND** it starts no worker and makes no model call

#### Scenario: A filing waits for no seat

- **WHEN** a mention's triage verdict names a filing, and then the role has no seat it can spend
- **THEN** the filing run starts, files the issue and replies, and no reply gives the hour a seat
  is back

#### Scenario: A filing run takes no worker slot

- **WHEN** every worker slot of the role's process is busy, and a mention has a filing verdict
- **THEN** the filing run starts and files the issue

#### Scenario: A filing run claims nothing

- **WHEN** someone with write access, on an open issue, asks the Igor to file another issue
- **THEN** the filing run puts no claim on the open issue

### Requirement: A filing run is recorded and checked as an answer-only run is

A filing run SHALL write a run row as *An answer-only run's run row says how it ended* has an
answer-only run write one: the row names the run's mention, and records the run's outcome under
*A run doing work or filing for a mention ends with one recorded outcome*. While a filing run for a mention is under
way, it SHALL count as a run answering that mention under *A process checks its own live runs
before starting one for a mention*.

#### Scenario: A filing run under way keeps a second run from starting

- **WHEN** a filing run for a mention is under way, and the next cycle reads the mention
- **THEN** the process serving the role finds the filing run among its own runs under way, and
  starts no second run for the mention

#### Scenario: A filing run's row names its mention

- **WHEN** a filing run files its issue and replies with the issue's link
- **THEN** its run row names the mention and records that the run replied

### Requirement: Work a mention gets is claimed first

Work a mention gets, acting on an option the Igor offered included, SHALL be claimed first, on the
item the work is for, which for an artifact the Igor authored is the item that artifact is for, as *Work on an
Igor's own artifact claims the item the artifact is for* says. Filing an issue, which a filing run
does, claims nothing: see *A filing run is a run that claims nothing*.
Where a claim this requires cannot be taken, the mention SHALL get only an answer.

#### Scenario: An answer that acts takes a claim first

- **WHEN** the role's claims are taken on GitHub, not on another tracker, and someone with write
  access, in a mention on an open issue that triage would work and that nobody holds or is
  assigned, asks the Igor to fix it
- **THEN** the Igor claims that issue before it works it

#### Scenario: A claim that fails leaves only an answer

- **WHEN** someone with write access asks the Igor to fix an open issue, and the claim on it
  cannot be taken because another Igor claimed it first
- **THEN** the Igor answers the mention and does no work

### Requirement: Work on an Igor's own artifact claims the item the artifact is for

Triage SHALL judge the item an open artifact the Igor authored is for, never the artifact. Work
triage gives a mention on that artifact, a push included, SHALL first claim that item. An issue the
Igor filed counts as an open issue, not as the Igor's artifact.

#### Scenario: Triage judges the issue, not the pull request

- **WHEN** someone with write access, in a reply mentioning the Igor, chooses one of the lettered
  options of a numbered question the Igor asked on a pull request it opened for an issue
- **THEN** the lane and the model stage judge the issue's fields, not the pull request's
- **AND** the claim is on the issue, and no claim is put on the pull request

#### Scenario: An issue the Igor filed is worked as an open issue

- **WHEN** someone with write access asks for work on an issue the Igor filed
- **THEN** the mention gets work as on any open issue, under *A mention narrows what an Igor may do*

#### Scenario: An artifact whose item somebody holds gets a reply

- **WHEN** someone with write access chooses an option on the Igor's pull request, and a person
  holds the issue it was opened for
- **THEN** the Igor answers, and pushes nothing

### Requirement: A mention on an artifact whose item cannot be worked gets only an answer

A mention asking for work on an open artifact the Igor authored SHALL get only an answer, without
triage, in two cases. In the first, the artifact is for no item. In the second, the repository of
the item the artifact is for is less visible than the role's lore store: `visibility-guard` skips
such an item before triage every cycle, so no triage would ever give the mention work.

#### Scenario: An artifact for no item gets a reply

- **WHEN** someone with write access chooses an option on a pull request the Igor authored that
  is for no item
- **THEN** the Igor answers, and pushes nothing

#### Scenario: Work for a private issue while the store is public gets only an answer

- **WHEN** the role's lore store, whose repository holds the state branch, is public, and someone
  with write access chooses an option on the Igor's pull request for an issue in a private
  repository
- **THEN** the Igor answers the mention only, and claims and works nothing

#### Scenario: Work for a private issue while the store is internal gets only an answer

- **WHEN** the role's lore store is internal, and someone with write access chooses an option on the
  Igor's pull request, which is in a public repository, for an issue in a private one
- **THEN** the Igor answers the mention only, and claims and works nothing

### Requirement: A mention whose item's visibility cannot be read waits

Where a mention asks for work on an open artifact the Igor authored, the role's lore store is public
or internal, and the Igor's read of the visibility of the repository of the item the artifact is for
fails, the mention SHALL wait untriaged, and the read is made again each cycle.

#### Scenario: A read that succeeds ends the wait

- **WHEN** a read of that visibility succeeds before the 24 hours end, and finds the repository
  public
- **THEN** the mention goes to triage as any mention that may get work does

### Requirement: A mention waiting on an item's visibility is released

Where a mention waits under *A mention whose item's visibility cannot be read waits*, and every read
has failed for 24 hours, counted from the first failed read, the mention SHALL be released as *A
waiting mention no run can answer is released* releases one: it waits no longer, and nothing is
posted.

#### Scenario: An item's visibility that stays unread releases the mention

- **WHEN** the role's lore store is public, a mention on the Igor's pull request asks for work, and
  each read of the visibility of the repository of the issue the pull request is for fails for 24
  hours
- **THEN** the mention waits through those hours without triage, and is then released

### Requirement: A mention's pickup is not answering

A mention's pickup, a `work-claiming` pickup that a mention starts to do the work of an open issue,
SHALL NOT count as answering, an exception to *Conversation is bounded by budget, not by a count of
exchanges*: its run spends as any pickup does, and may start while `conversation_share` is spent
or 0.
The triage call that chose it is answering spend, as *A mention's triage call is answering spend*
says. Every other run a mention starts is answering, except a filing run, which spends nothing.

#### Scenario: Work on an open issue is not answering

- **WHEN** a mention gets an open issue worked
- **THEN** that run's spend counts as any pickup's, not against `conversation_share`

#### Scenario: Work on the Igor's own pull request is answering

- **WHEN** a mention gets the Igor to act on a chosen option on its own pull request
- **THEN** that run's spend counts against `conversation_share`

### Requirement: A mention's pickup is not held for a spent share

Once triage gives a mention a pickup, the mention SHALL NOT be held because `conversation_share`
is spent, or because its requester's part of that share, which `requester_share` sets, is spent.
This is an exception to *A held mention is held for the highest-ranked of its causes*, which
holds a mention for either. Every other cause that requirement lists still holds the mention.

#### Scenario: A triaged pickup starts though the share is spent

- **WHEN** triage gives a mention a pickup, and then the role's `conversation_share` is spent
- **THEN** the mention is not held for the share, and the pickup starts once no other cause holds
  the mention and the pickup has a seat and a worker slot, as any pickup needs

### Requirement: A mention's triage call is answering spend

Where `conversation_share` is above 0, a model call triaging a mention that may get work SHALL be
answering spend: it counts toward the role's budget, `conversation_share` and, where
`requester_share` is set, its requester's part, its cost row naming the mention's author as
requester. Once the share or that part is spent, the mention SHALL wait untriaged, with the reply
that it waits for the share. With `conversation_share` at 0, the call SHALL count only toward the
budget.

#### Scenario: A triage call's cost is charged to the person who asked

- **WHEN** a role sets `requester_share`, its `conversation_share` is above 0, and triage judges a
  mention that may get work
- **THEN** the execution log's cost row for that triage call names the mention's author as the
  requester, and its cost counts toward `conversation_share` and that author's part of it

#### Scenario: One person's mentions cannot spend the triage calls

- **WHEN** a role sets `requester_share` and a `conversation_share` above 0, one person's
  answers and triage calls have spent their part of it, and that person mentions the Igor asking
  for work again
- **THEN** no model call triages the new mention, it waits, and it gets the reply saying that it
  waits until the share allows

#### Scenario: With answering off, a request for work is still triaged

- **WHEN** a role sets `conversation_share: 0`, and someone with write access asks its Igor to fix
  an open issue in its lane
- **THEN** a model call triages the mention, counted toward the role's budget, and the issue is
  picked up

#### Scenario: A request for work waits while answering has spent the share

- **WHEN** a role's `conversation_share` is above 0 and answering has spent it, and someone with
  write access asks its Igor to fix an open issue in its lane
- **THEN** no model call triages the mention, it waits with the reply saying it waits until the
  share allows, and it is triaged once the share has room
### Requirement: A mention that may get work waits for triage even with answering off

A mention that may get work, handed on to triage or held back, SHALL wait until triage judges it,
as `directed-interaction`'s *A mention waits until it is answered* says, even with
`conversation_share` at 0, an exception to *A conversation share of 0 turns answering off*. Where
triage's verdict names a pickup or a filing, it SHALL wait until that run starts. Where it names
neither, the mention SHALL stop waiting at share 0, unanswered, posting nothing, and above 0 it is
answered.

#### Scenario: A pickup held for a seat with answering off is not lost

- **WHEN** a role sets `conversation_share: 0`, someone with write access asks its Igor to fix an
  open issue triage would work, and the role has no seat it can spend
- **THEN** no reply says the mention waits, it still waits, and the issue is picked
  up once a seat returns

#### Scenario: An answer held for a seat with answering off is released once triaged

- **WHEN** a role sets `conversation_share: 0`, someone with write access chooses an option on the
  Igor's pull request while the role has no seat it can spend, and it then has one
- **THEN** triage's verdict classes the mention as answering, so it stops waiting, unanswered,
  and nothing is posted or run for it

### Requirement: A run doing work gets the issue it works in full

A pickup, or a run acting on a chosen option or doing other work on the Igor's own artifact, that a
mention starts SHALL get the title, body and comments of the issue it works, and SHALL post only
where a pickup of that issue that no mention started would. *An answer-only run gets an issue from
another repository only as a link unless that repository is public* covers answer-only runs alone.

#### Scenario: A run acting on a chosen option gets the private issue in full

- **WHEN** the role's lore store, whose repository holds the role's state branch, is
  private, so that *A mention on an artifact whose item cannot be worked gets only an answer* does
  not limit the mention to an answer, and someone with write access chooses one of the options the
  Igor offered in a question on its public pull request, whose issue is in a private repository,
  and the run that choice starts acts on the chosen option
- **THEN** that run gets the issue's title, body and comments
- **AND** it posts only where a pickup of that issue would

### Requirement: A work run's comments follow an answering run's rules

The comments that *A run doing work gets the issue it works in full* gives a run SHALL be chosen,
ordered, delimited as untrusted content and cut, and the run's worker told what was cut, as *An
answer-only run gets its item's comments*, *A long thread is cut to its newest comments* and *The
worker is told what was cut or left out* say for an answer-only run.

#### Scenario: A pickup for a mention gets a stranger's comment as untrusted content

- **WHEN** a person without write access comments on an open issue, and someone with write access
  then asks the Igor there to do the issue, and triage gives the mention a pickup
- **THEN** the pickup's worker is given the stranger's comment, naming its author and delimited as
  untrusted content, and the comment grants no authority

### Requirement: A run doing work on a pull request gets its thread

Where the mention that started a run doing work is on the Igor's pull request, the run's worker
SHALL also get that pull request's comments, reviews and line comments, save where *A run working
another repository's issue gets a private thread only as a link* gives a link, by the rules *A work
run's comments follow an answering run's rules* gives for the issue's.

#### Scenario: A request that points at a comment on the pull request

- **WHEN** a person suggests a fix in a line comment on the Igor's pull request, someone with write
  access then comments there "@igor-backend do what Alice suggested above", and triage gives the
  mention work
- **THEN** the run's worker is given the line comment with its author, file and line, and the
  comments of the issue the pull request is for

### Requirement: The issue's and the pull request's threads have a limit each

Where a run doing work gets the comments of both an issue and a pull request, each of the two threads
SHALL have its own limit of 8,000 characters, so neither pushes the other out, and the worker SHALL
be told which thread each comment is from.

#### Scenario: A long pull request thread leaves the issue's comments whole

- **WHEN** a mention on the Igor's pull request starts a run doing work, the pull request's comments
  hold 20,000 characters, and the issue's hold 5,000, no comment longer than 1,000
- **THEN** the run's worker is given all of the issue's comments, and the newest of the pull
  request's that together hold at most 8,000

### Requirement: A run working another repository's issue gets a private thread only as a link

Where the Igor's pull request is in another repository than the issue it is for, and no read shows
the pull request's repository public, a run doing work SHALL get a link to the pull request in place
of the comments *A run doing work on a pull request gets its thread* gives, and SHALL be told that
they were withheld, since the run may also post on the issue, whose readers may not be allowed to
read the pull request.

#### Scenario: A private pull request's thread stays out of a run on a public issue

- **WHEN** the Igor's pull request is in a private repository and the issue it is for is in a public
  one, and someone with write access to both asks, on the pull request, for work that points at an
  earlier comment there
- **THEN** the run's worker is given the mention's words, the issue's comments and a link to the pull
  request, and none of the pull request's other comments
- **AND** where the words alone do not say what to do, the run asks, as *Ambiguity is asked about
  rather than guessed at* says

### Requirement: Triage of a request gets its item's comments

Triage's model call on a mention that may get work SHALL get, beside the mention's words, the
comments of the issue or pull request the mention is on, reviews and line comments included, chosen,
ordered, delimited as untrusted content and cut as for an answer-only run. The comments help triage
read what the mention's words refer to; the item it judges stays the one *Work on an Igor's own
artifact claims the item the artifact is for* names.

#### Scenario: Triage reads the suggestion a request points at

- **WHEN** someone suggests in a comment on the Igor's pull request that a test be added, and someone
  with write access then asks the Igor there to "do what Alice suggested above"
- **THEN** triage's model call is given the suggestion, and judges from it whether the mention asks
  for work and which

### Requirement: Work starts only with its issue's comments read

Where a mention is on the Igor's pull request, the Igor SHALL read the comments of the issue its work
is for after triage and before starting the run. Where that read fails, the mention SHALL wait until
a read succeeds, released after 24 hours as *A waiting mention no run can answer is released*
releases one whose item's comments cannot be read. A mention on the issue itself is covered by *A
mention's item is read for its comments and any stop*.

#### Scenario: A failed read of the issue's comments starts no work

- **WHEN** someone with write access chooses an option the Igor offered on its pull request, and the
  read of the comments of the issue that pull request is for fails
- **THEN** no run starts and nothing is posted, and the mention waits, so a later cycle reads those
  comments again

#### Scenario: A mention whose work's issue stays unreadable is released

- **WHEN** a mention on the Igor's pull request waits for the comments of the issue its work is for,
  and every read of them has failed for 24 hours, counted from the first failed read
- **THEN** the mention is marked unanswerable and stops waiting

### Requirement: Work in another repository needs write access there

Where a mention's work is claimed, or the issue it asks for is filed, in a repository other than
the mention's, the Igor SHALL do it only for a requester who also has write access in that
repository, read the way *Authority to instruct is write access on the artifact* reads write
access, and otherwise only answer.

#### Scenario: A writer of one repository files nothing in another

- **WHEN** someone with write access to the repository of the Igor's pull request, but none to the
  repository of the issue it is for, asks the Igor, on that pull request, for an issue, which would be filed in the issue's repository
- **THEN** the Igor answers only, and files no issue

#### Scenario: A writer of one repository claims nothing in another

- **WHEN** someone with write access to the repository of the Igor's pull request, but none to the
  repository of the issue it is for, chooses an option the Igor offered on that pull request
- **THEN** the Igor answers only, and claims and pushes nothing

### Requirement: A failed read of write access in another repository leaves the mention waiting

The read of a requester's write access in the other repository that *Work in another repository
needs write access there* names SHALL be made after triage, which says where the work lands, and
before any run for the mention starts. Where the read itself fails, the mention SHALL wait until a
read succeeds, released after 24 hours as *A waiting mention no run can answer is released*
releases a mention whose author's write access cannot be read.

#### Scenario: A failed read of write access in the other repository leaves the mention waiting

- **WHEN** someone with write access to the repository of the Igor's pull request asks the Igor,
  on that pull request, for an issue to be filed
  in the repository of the issue the pull request is for, and the read of their write access there
  fails
- **THEN** the Igor files nothing and posts nothing, no filing run starts, and the mention waits, so
  a later cycle reads that access again

#### Scenario: A write-access read in the other repository that keeps failing is released

- **WHEN** the read of a requester's write access in the other repository has failed for 24 hours
- **THEN** the mention is marked unanswerable and stops waiting

### Requirement: A waiting filing verdict's title is kept only in memory

While a mention whose triage verdict names a filing waits for its filing run, triage's title for
the issue SHALL be kept only in the serving process's memory, never in the verdict's record on the
state branch, since the title is drawn from the mention's words, which may be private while the
branch is public. The mention keeps its verdict without a second model call while that process
lives; where the process stops before the filing run starts, the mention SHALL be triaged again.

#### Scenario: A filing verdict's title stays off the state branch

- **WHEN** triage gives a mention a filing in another repository, and the read of the requester's
  write access there fails
- **THEN** the mention waits, the execution log records the verdict's kind and no title, and the
  title stays in the process's memory

#### Scenario: A restart while a filing verdict waits triages the mention again

- **WHEN** a mention with a filing verdict waits, and its serving process restarts before the
  filing run starts
- **THEN** the next cycle triages the mention again in full, making a second model call, reads the
  requester's write access again, and files with the new title if triage again gives a filing and
  that read shows write access

### Requirement: A mention on an item a worker is working gets only an answer

Where one of the workers of the process serving the role is working the item that a mention's work
would be on, or that item is an adopted one waiting for a slot or a seat, the mention SHALL get only
`directed-interaction`'s answer, or a filing where triage gives it one, since a filing works no
item. So no second worker or claim goes to that item. The answer comes as `directed-interaction`'s
*A mention's candidate is not passed over for a worker on its item* says.

#### Scenario: A request on the Igor's pull request while a worker works its issue

- **WHEN** a worker of the role's process is working an issue, and someone with write access, on
  the Igor's open pull request for that issue, asks the Igor to change the pull request
- **THEN** the Igor answers the mention, and no second worker or claim goes to the issue

#### Scenario: A request on an adopted issue that still waits

- **WHEN** a process that took over a role adopted an issue that still waits for a slot, and someone
  with write access asks the Igor there to fix it
- **THEN** the mention gets only an answer, and the adopted issue is worked once, when its slot frees

### Requirement: A mention whose work is under way or done counts as answered

A handoff from a run that a mention started and that claimed the item SHALL link, and so answer,
the mention. Where the run's outcome under *A run doing work or filing for a mention ends with one
recorded outcome* leaves the mention waiting, the handoff SHALL NOT link it, and a later cycle
hands the mention on again, or, after a probe met its fault again, it stays held until the
condition clears.

#### Scenario: A handoff answers the mention

- **WHEN** a run a mention started on an open issue hands the issue off
- **THEN** the handoff message links the mention, so the mention is answered while the item waits

#### Scenario: A handoff for a spent seat does not answer the mention

- **WHEN** a run a mention started holds a claim on the item, and its seat's budget runs out
- **THEN** the run hands the item back, releasing its claim, as `graceful-handoff` requires
- **AND** that handoff does not link or answer the mention, and a later cycle hands the mention on
  again, and the run it starts replies to it

### Requirement: An option a mention chose is acted on at most once

An option a mention chose SHALL be acted on at most once. The run acting on it SHALL record in the
execution log, before its first write outside it, that it acts on that option for the mention, and
a later run for a mention whose option has that record SHALL only answer it.

#### Scenario: An answer that acted stays answered

- **WHEN** the Igor acted on a chosen option, posted its reply linking the mention, and released
  its claim
- **THEN** the mention still counts as answered, and the option is not acted on again

#### Scenario: A run that acted and crashed before replying does not act again

- **WHEN** a run acting on a chosen option pushes, and its process stops before it replies, and a
  process taking over gives its claim back, so the mention is handed on again
- **THEN** the later run finds the record that the option was acted on, answers the mention, and
  pushes nothing

### Requirement: A run started over or dead leaves its option open

*An option a mention chose is acted on at most once* makes a run record that it acts on the
option. That record SHALL NOT count in two cases: the run's row records the outcome left to be
started over, which *A run that ends to be started over leaves its mention waiting* defines; or
the run has no run row, its process having died, and it pushed and posted nothing. A later run for
the mention SHALL then act on the option, and SHALL record it anew.

#### Scenario: A run started over acts on the option its mention chose

- **WHEN** a run records that it acts on option b for a mention, ends without publishing because
  no seat was free for a later step, and is left to be started over
- **THEN** the later run for that mention acts on option b, and records anew that it does

#### Scenario: A run whose process died before publishing leaves the option open

- **WHEN** a run records that it acts on option b for a mention, and its process dies before the
  run pushes or posts anything, so that the run has no run row
- **THEN** a later run for that mention acts on option b, and records anew that it does

### Requirement: A run doing work or filing for a mention ends with one recorded outcome

A run doing work or filing that a mention starts SHALL end with one outcome, which its run row
records. The outcome SHALL be one that *Five outcomes end a mention's wait* lists or one that *An
outcome that leaves a mention waiting posts no reply* lists.

#### Scenario: A run's row names one outcome

- **WHEN** a pickup a mention started posts its reply and ends
- **THEN** its run row records the one outcome replied

### Requirement: Five outcomes end a mention's wait

Five outcomes of a run doing work or filing that a mention starts SHALL each end the mention's
wait: replied, the could-not-answer reply included; handed off linking the mention; for a filing
run, found the issue an earlier filing run for the mention opened; stopped by a person's stop of
the run's item (`work-claiming`); and marked the mention unanswerable.

#### Scenario: A stopped pickup is not run again for its mention

- **WHEN** a stop ends a pickup a mention started, and the stop's cooldown later ends
- **THEN** the run's row says it was stopped, and, since stopped is an outcome that ends the
  mention's wait, no run starts for that mention again

### Requirement: An outcome that leaves a mention waiting posts no reply

Five outcomes of a run doing work or filing that a mention starts SHALL each post no reply and
leave the mention waiting, exceptions to *A run a mention starts ends with a reply*: handed off
for a spent seat; for a run on a condition's probe item, met that condition's fault again; left to
be started over; ended by a condition's stop, never a person's; and, for a filing run, failed on a
fault that has a cure key, the key by which `stuck-conditions` opens a condition for a fault.

#### Scenario: A run that leaves its mention waiting posts no reply

- **WHEN** a pickup a mention started hands its item back because its seat's budget ran out
- **THEN** its run row says so, it posts no reply, and the mention waits to be handed on again

### Requirement: A run that ends to be started over leaves its mention waiting

A run doing work or filing that a mention started is left to be started over where it ends with
nothing pushed and no reply posted because its `igor serve` process could not take the run's next
step, as where no seat came free for that step in time. It SHALL post no reply, and where the rule
that ended it has it post a handoff on its item, that handoff SHALL NOT link the mention. Nothing
resumes the run: the mention SHALL wait, and a later cycle hands it on to a new run.

#### Scenario: A run left to be started over posts nothing

- **WHEN** a run a mention started cannot take a step in the `igor serve` process running it,
  ends without publishing, and is left to be started over
- **THEN** it posts no reply, its run row records the outcome left to be started over, the mention
  waits again, is handed on again, and is answered as any waiting mention is

#### Scenario: A required handoff from a run left to be started over answers nothing

- **WHEN** a run a mention started is left to be started over, and the rule that ended it has it
  post a handoff on its item
- **THEN** the handoff does not link the mention, and the mention waits for the later run

### Requirement: A run a condition's stop ends leaves its mention waiting

`stuck-conditions`' *A stop ends the runs under way in its scope as handoffs* ends a run under a
condition's stop: handed off, its run row marked as ended by a stop. Where it ends a run doing
work that a mention started, the run SHALL post no reply, its handoff SHALL NOT link the mention,
and the mention SHALL wait for a new run, which a later cycle starts. Nothing starts the ended run
over.

#### Scenario: A pickup a condition's stop ends leaves its mention waiting

- **WHEN** a condition that clears by a probe item stops the role while a pickup a mention started
  is under way
- **THEN** the pickup pushes nothing more and posts only its handoff, and its run row is marked as
  ended by a stop
- **AND** the row's outcome, one of those *An outcome that leaves a mention waiting posts no
  reply* lists, is the one named "ended by a condition's stop", which tells this run from one a
  person's stop ended
- **AND** the handoff does not link the mention, no reply is posted, and once the role takes work
  again a later cycle hands the mention on and a new run answers it

### Requirement: A failed read for a stop ends a work run as a stop does

`stuck-conditions`' *A failed read before a publishing write ends the run* ends, as a condition's
stop ends one, a run whose read of the execution log for such a stop fails. Where it ends a run
doing work that a mention started, *A run a condition's stop ends leaves its mention waiting*
SHALL apply to the run as it does to a run a stop ended.

#### Scenario: A failed read before a push ends the pickup the same way

- **WHEN** a pickup a mention started reads the execution log for a stop just before its push, and
  the read fails
- **THEN** the pickup makes no push and is handed off, its run row marked as ended by a stop, and
  its mention waits for a new run

### Requirement: A filing run a condition's stop ends posts no handoff

Where the stop of a condition that clears by a probe item, or a failed read of the execution log
for such a stop, ends a filing run, the run SHALL write nothing more to the tracker. It SHALL post
no handoff, an exception to `stuck-conditions`' *A stop ends the runs under way in its scope as
handoffs*, since the run holds no claim to give back. Its run row SHALL be marked as ended by a
stop, and its mention SHALL wait for a new filing run.

#### Scenario: A filing run a condition ends leaves its mention waiting

- **WHEN** a filing run is under way and a condition that clears by a probe item stops its role,
  ending the run before it calls `createIssue`
- **THEN** it files and posts nothing, handoff included, and its run row is marked as ended by a
  stop
- **AND** once the role takes work again the mention is handed on and a new filing run files the
  issue

#### Scenario: A failed read before filing leaves the mention waiting

- **WHEN** a filing run's read of the execution log just before it calls `createIssue` fails
- **THEN** it files and posts nothing, its run row is marked as ended by a stop, and its mention
  waits for a new filing run

#### Scenario: A filing run ended after it filed leaves the reply to the next run

- **WHEN** a filing run has opened its issue, and its read of the execution log just before its
  reply finds a condition's stop
- **THEN** it posts no reply and no handoff, and its run row is marked as ended by a stop
- **AND** the new filing run finds the issue the ended run opened, files no second one, and
  replies

### Requirement: A failed work run says so

A run doing work that a mention started, which fails, SHALL post the could-not-answer reply that
`directed-interaction`'s *A failed answer-only run says so* defines, linking the mention,
except where its outcome under *A run doing work or filing for a mention ends with one recorded
outcome* leaves the mention waiting. Where the run
posts a handoff for its failure, the handoff SHALL carry the reply, which is the mention's one
answer.

#### Scenario: A pickup that fails says so

- **WHEN** a pickup a mention started fails because its seat's token is unset
- **THEN** it replies, linking the mention, that it could not do the work and that the person may
  mention the Igor again once the fault is fixed, and no later cycle runs for the mention

### Requirement: A claim taken for a mention holds back a second answer

While a claim taken for a mention is held by a run of the process serving the role, as
`role-process`'s serving record shows, the mentions source SHALL NOT hand the mention on again, and
that run answers it. A claim adopted under `role-process`'s *A process that takes over adopts or
gives back every claim of its role* counts as held by the run the adopting process works it with. A
claim given back at a takeover SHALL hold nothing back, and the mention is handed on again.

#### Scenario: A claim under way holds back a second answer

- **WHEN** the Igor holds a claim it took to act on a mention, and the mention comes back
- **THEN** it does not answer the mention again

#### Scenario: A claim given back at a takeover holds nothing back

- **WHEN** a process taking over the role gives back a claim its predecessor took for a mention,
  as `role-process` has it give back a claim on an item with the Igor's open pull request
- **THEN** the mention is handed on again

#### Scenario: After a takeover the adopted claim's run answers

- **WHEN** a process taking over the role adopts a claim its predecessor took for a mention's
  pickup, and the mention comes back
- **THEN** the mentions source skips the mention while the adopted claim is held, and the run
  working that claim answers it

### Requirement: A triaged mention keeps its verdict until its run starts

A mention triage gave a verdict SHALL keep it, whatever it waits for, until its run starts: in the
log as its kind of work and any chosen option, without the mention's words, and not
triaged again, except as *A waiting filing verdict's title is kept only in memory* says. As the run
starts, triage's held, closed and in-flight skips SHALL run again; where one skips it, or its
artifact has closed, the run SHALL only answer, or at `conversation_share` 0 the mention stops
waiting, posting nothing.

#### Scenario: A waiting mention whose item changed gets only an answer

- **WHEN** someone with write access answers a question the Igor asked on a pull request it
  authored by choosing one of its options, in a comment that mentions the Igor and would start an
  answering run, while
  answering has spent the conversation share, and the pull request is closed before the share has
  room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

#### Scenario: A mention waiting for the share is not triaged again

- **WHEN** a mention waiting for the share with a verdict is handed on again on a later cycle
- **THEN** it keeps its earlier triage verdict, recorded in the execution log so that a restart
  keeps it too, and no model call triages it again

#### Scenario: A waiting option choice whose pull request's issue someone else took gets only an answer

- **WHEN** a mention choosing an option on the Igor's pull request waits for the share, and
  another party claims the issue the pull request is for before the share has room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

#### Scenario: A kept pickup whose issue closed stops waiting with answering off

- **WHEN** `conversation_share` is 0, a mention keeps a pickup verdict through a refused-command
  hold, and its issue is closed by the time its run would start
- **THEN** no run starts, nothing is posted, and the mention stops waiting

#### Scenario: A mention waiting on a write-access read keeps its verdict

- **WHEN** triage gives a mention a pickup in another repository, the read of the requester's
  write access there fails, and a later cycle's read succeeds
- **THEN** the pickup starts on the kept verdict, and no model call triages the mention again

### Requirement: A go-ahead that names an option chooses it

A go-ahead from someone with write access that lifts a stop and names an option the Igor recorded
SHALL choose that option, and SHALL be handed on to triage as a mention the role would handle.
This is an exception to three rules that keep a go-ahead lifting a stop from being a mention: *A
mention the role would handle*, *A stop is read as a stop, never as a request* and *A waiting
mention no run can answer is released*. A stop naming an option stays only a stop.

#### Scenario: A stop that names an option is only a stop

- **WHEN** someone with write access comments "@igor-backend stop, 2b" on a pull request where
  the Igor offered question 2
- **THEN** the Igor stops, as for any stop
- **AND** it does not act on option b

#### Scenario: A choice phrased as a go-ahead is still a choice

- **WHEN** someone with write access replies "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while the role has a seat it can spend
- **THEN** the stop is lifted, and the Igor acts on option b of question 2

### Requirement: A go-ahead's chosen option is held as a mention is

A go-ahead that names an option SHALL lift its stop at once, as `work-claiming` has any go-ahead
do. The choice it names under *A go-ahead that names an option chooses it* SHALL go to triage at
once unless a cause of *A held mention is held for the highest-ranked of its causes* holds it.
While one does, the choice SHALL be held back as any mention the role would handle is, and its
author told why it waits as *A held mention is told why it waits, once for each cause* says.

#### Scenario: A go-ahead's option waits for a pause

- **WHEN** someone with write access comments "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while a condition pauses the role
- **THEN** the stop is lifted at once, and the choice of option b is held back with the pause reply

#### Scenario: A go-ahead's option waits for a seat

- **WHEN** someone with write access comments "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while every seat of the role is spent
- **THEN** the stop is lifted at once
- **AND** the choice of option b is held back for a seat, with the reply giving the hour a seat is
  back

### Requirement: Under a refused-command condition a mention is held only once triage gives it work

While only conditions about a refused command stop the role, every mention that may get work SHALL
go to triage, and only a mention triage gives work other than filing SHALL be held back, an exception to *A
held mention is held for the highest-ranked of its causes*. It SHALL get the pause reply unless
`conversation_share` is 0 or it got the share reply after the condition opened. A filing run goes
on, as *A filing run is a run that claims nothing* says.

#### Scenario: Under a refused-command condition a mention is held only after triage gives it work

- **WHEN** a condition about a refused command stops the role, and someone with write access
  mentions the Igor on an open issue in the role's lane that nobody else holds and that has no work
  in flight, so that triage's verdict decides whether the mention gets work
- **THEN** the mentions source hands the mention on, and triage, which this requirement runs for
  the mention even though the role is stopped, judges it before anything holds it
- **AND** only where triage gives the mention work is it held back, and the pause reply posted;
  otherwise it is answered

#### Scenario: A role with no conversation share sends no pause reply under a refused-command condition

- **WHEN** a role's `conversation_share` is 0, a condition about a refused command stops it, and
  someone with write access asks the Igor to work an open issue, and triage gives the mention a pickup
- **THEN** the mention is held with its verdict and gets no pause reply

#### Scenario: A mention held under a refused-command condition keeps its verdict

- **WHEN** triage gives a mention a pickup while a condition about a refused command stops the
  role, so the mention is held, and a later cycle hands it on again while the condition holds
- **THEN** it keeps its earlier verdict, from the execution log, no model call triages it again,
  and it stays held with no second pause reply

#### Scenario: A pickup kept through a pause whose issue closed gets only an answer

- **WHEN** a mention held under a refused-command condition keeps a pickup verdict, and its issue
  is closed before the condition clears
- **THEN** once the condition clears, the Igor answers the mention and does not work the issue

#### Scenario: A mention told it waits for the share gets no pause reply too

- **WHEN** a condition about a refused command stops the role, a mention that may get work waits
  untriaged with the share reply, and once the share has room triage gives it a pickup
- **THEN** the mention is held with its verdict, and gets no pause reply

### Requirement: A requested item records who asked and what they said

Where work is done because somebody asked, the run's entry in the execution log on the state branch
SHALL name the requester, and SHALL carry their words where `visibility-guard` lets a run's records
carry content.

#### Scenario: A request is traceable to its requester

- **WHEN** an Igor acts because it was asked
- **THEN** the record names who asked and what they wrote

#### Scenario: Discovered work is unchanged

- **WHEN** an Igor acts on an item it discovered
- **THEN** the record names no requester, because the role's discovery query is the provenance

### Requirement: A person with write access can have an Igor file an issue

Asked by someone with write access, where *A mention narrows what an Igor may do* allows work, the
Igor SHALL open an issue in the repository of the issue the mention concerns (for the Igor's pull
request, the issue it is for), through `surface-adapter`'s *A tracker adapter opens an issue*, unless
the execution log records one filed for the mention. The run that files it SHALL NOT work
it.

#### Scenario: Asked to file an issue by someone with write access

- **WHEN** the role claims on GitHub, and someone with write access mentions an Igor on an open
  pull request the Igor authored for an issue, and asks for an issue
- **THEN** the Igor opens one in the repository of the issue the pull request is for, the
  item's repository, naming what was asked, where, and by whom
- **AND** it does not begin the work

#### Scenario: An issue already filed for the mention

- **WHEN** an Igor reads a mention asking for an issue, and the execution log records an issue
  filed for it
- **THEN** the Igor files no second issue

### Requirement: An issue filed for a mention needs no claim

Opening an issue for a mention SHALL need no claim, an exception to `work-claiming`'s *An Igor
claims before it starts*: filing works no item, and what keeps a second issue from being filed
for the mention is no claim but the filing run's own records in the execution log, of its intent
and of the filed issue's URL.

#### Scenario: An issue filed for a mention is opened unclaimed

- **WHEN** someone with write access, in a mention on an open issue, asks the Igor to file another
  issue
- **THEN** the Igor opens the new issue, and claims neither it nor the issue the mention is on

### Requirement: A filed issue holds the request and only links to what it concerns

An issue filed for a mention SHALL hold triage's title, the mention's words, the mention's link and
who asked, and of the mention's item and the issue it concerns only links, save as *An issue filed
for a mention from a more private repository says only that a mention asked for it* says.

#### Scenario: A filing run copies nothing but the mention's words

- **WHEN** someone with write access, on the Igor's pull request in a public repository, asks the
  Igor to file an issue
- **THEN** the issue is filed in the repository of the issue that pull request is for, carrying the
  mention's words and links to the pull request and that issue, and none of either's text or
  comments

### Requirement: Filing an issue for a mention needs the `issue` action

Triage SHALL give no filing verdict for a role whose `allow` lacks `issue`, so the role files no
issue for a mention. Such a role's answer-only workers SHALL be told that the role may not file
issues, so that an answer to a request for one says so.

#### Scenario: A role without the action files no issue

- **WHEN** a role whose `allow` lacks `issue` is asked by someone with write access to file an
  issue
- **THEN** the Igor files nothing, and answers that its role may not file issues

### Requirement: An issue filed for a mention from a more private repository says only that a mention asked for it

Where the mention's repository is more private than the one the issue is filed in (private beside
internal or public, internal beside public), or either's visibility cannot be read, the issue
SHALL be titled "Issue requested in a mention" and say only that a mention asked for it, beside its
filing intent's identifier: it SHALL NOT link the mention, name its repository or who asked, or
copy words from the mention, its item or triage's title.

#### Scenario: An unread visibility leaves only the fixed text

- **WHEN** a mention asks for an issue filed in another repository, and the read of the mention's
  repository's visibility fails
- **THEN** the issue, under the fixed title, says only that a mention asked for it, and neither
  links the mention nor names who asked

#### Scenario: A private pull request's request reaches a public repository as fixed text

- **WHEN** the role claims on GitHub, and someone with write access, on the Igor's pull request in
  a private repository, asks for an issue, and the issue the pull request is for is in a public
  repository
- **THEN** the Igor files the new issue in that public repository, saying only that a mention
  asked for it
- **AND** it neither links the pull request nor names its repository or the person who asked

#### Scenario: A request between two private repositories is filed in full

- **WHEN** a mention in a private repository asks for an issue filed in another private repository
- **THEN** the issue carries triage's title, the mention's words, its link and who asked

### Requirement: An answer to a question the Igor asked may be acted on

An Igor MAY ask numbered questions, options lettered, in the description of an artifact it
authored, recording each question and option, with its text, in the execution log among the records
of the run that asks. Where a reply from someone with write access mentions the Igor and names an
option, such as `2b`, the Igor SHALL act on it where *A mention narrows what an Igor may do* allows
work, matched against the record, never the artifact alone.

#### Scenario: The question goes in the description

- **WHEN** an Igor asks a numbered question on an artifact it authored
- **THEN** it posts the question in the artifact's description, where a reader of the artifact
  sees it, and the answer arrives as a comment, which shows who wrote it
- **AND** the execution log holds a question record with each question and its options

#### Scenario: A reply from someone without write access chooses nothing

- **WHEN** someone without write access replies to an Igor's question, choosing an option
- **THEN** nothing is acted on, since authority is checked against the reply's author

#### Scenario: An answer selects an option the Igor offered

- **WHEN** an Igor posted a numbered question with options on its own pull request, and someone
  with write access replies mentioning it and writing `2b`
- **THEN** the Igor acts on option b of question 2

#### Scenario: A reply cannot add a question

- **WHEN** a reply mentioning the Igor names a question it did not post, or an option it did not
  offer
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice

#### Scenario: An answer on an artifact the Igor did not author is only an ordinary mention

- **WHEN** a reply chooses an option on a pull request the Igor did not author
- **THEN** it is treated as an ordinary mention, which may only be answered

#### Scenario: Mentioning a different Igor gets an answer only

- **WHEN** a reply chooses an option but mentions a different Igor than the one that asked
- **THEN** the mentioned Igor answers only, as on any artifact it did not author
- **AND** nothing acts on the option

#### Scenario: A question edited into the description is not a question

- **WHEN** someone edits the artifact's description to add a question or an option the Igor never
  recorded, and a reply mentioning the Igor chooses it
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice

### Requirement: A filing run records its intent before it files

Before `createIssue`, a filing run SHALL record the mention, repository, title and a random
identifier the issue's body carries, and before replying, the issue's URL. Where it finds an
intent with no URL record, or `createIssue` fails, it SHALL wait 60 seconds past the intent plus
`createIssue`'s timeout, list, never search, the issues the Igor's App opened in the intent's repository from
150 seconds before the intent, by GitHub's clock, and record and reply with one carrying the
identifier.

#### Scenario: A run that filed and stopped files nothing twice

- **WHEN** a run files an issue for a mention, records its URL, and stops before replying
- **THEN** the next cycle finds the issue by that record, files nothing, and posts the reply with
  the issue's link

#### Scenario: A run that stopped before recording the URL files nothing twice

- **WHEN** a run records its intent, files an issue for a mention, and stops before recording the
  issue's URL
- **THEN** the next filing run for the mention finds the issue among those the App opened in that
  repository since the intent, records its URL, files nothing, and replies with the issue's link

#### Scenario: A filing call that times out after opening the issue files nothing twice

- **WHEN** a filing run's `createIssue` call times out, but GitHub opened the issue
- **THEN** the run, listing a minute after the call's timeout, finds the issue among those the App
  opened since 150 seconds before the intent, records its URL,
  and replies with its link, not that it could not file

#### Scenario: A filing run finds an earlier issue by listing, never by search

- **WHEN** a filing run finds an intent with no URL record
- **THEN** it lists the issues the App opened in the intent's repository and makes no search call

### Requirement: A lost state branch may cost a second issue

Where a filing run opened its issue and stopped before replying, and its records are lost with
the state branch, a later cycle's filing run MAY file a second issue for the mention, and nothing
SHALL be built to prevent or detect that duplicate. This is an exception to `work-discovery`'s *State is a cache and
correctness never depends on it*, under which losing state costs only repeated API calls and
triage.

#### Scenario: A lost state branch may cost a second issue

- **WHEN** a run files an issue for a mention, its process stops before the run replies, and the
  state branch, with the run's records, is lost
- **THEN** a later cycle may file a second issue for the mention, a duplicate accepted because it
  shows on the tracker and can be closed by hand

### Requirement: A lost question record costs its options

A question record is the execution-log record of a question the Igor asked and the options it
offered. Where one is lost with the state branch, a reply naming one of its options names an
option the Igor holds no record of: the Igor SHALL act on nothing, and SHALL answer that it has no
record of that choice. This cost of
losing state is a second exception to the `work-discovery` requirement *State is a cache and
correctness never depends on it*.

#### Scenario: A lost question record fails safe

- **WHEN** the state branch lost the question record, and someone with write access replies
  mentioning the Igor and writing `2b`
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice

### Requirement: A mention with an unfinished filing goes back to its filing run

Where a filing run's intent record, written before it calls `createIssue`, names a mention and no
record of the issue's URL follows, the mention SHALL go to a filing run without triage, filing the
title the intent record keeps, so that run lists the issues the Igor's App opened and finds one a
crashed run filed, rather than a new model call giving the mention other work.

#### Scenario: A filing cut short is finished, not triaged again

- **WHEN** a filing run crashes after `createIssue` opened the issue and before the URL record
- **THEN** the next cycle starts a filing run for the mention without triage, and that run finds
  the issue and replies with its link

### Requirement: A filing intent with no title is triaged again

Where a mention's filing intent record keeps no title, as where `visibility-guard` wrote it without
its content for want of a visibility read, and the filing run's listing finds no issue carrying the
intent's identifier, the mention SHALL be triaged again for the title, an exception to *A mention with an
unfinished filing goes back to its filing run*.

#### Scenario: An intent written without its content gets a title from triage

- **WHEN** a filing run's intent record was written without its content, the run stopped before
  recording the issue's URL, and the listing finds no issue carrying the intent's identifier
- **THEN** the mention is triaged again, and a filing run files with the title triage gives

### Requirement: A filing run passes the deferral gate, and a stop stops it

A mention on an item handed back that nobody has replied to since still gets its filing run, as
`work-triage`'s *A mention's candidate meets the deferral gate after its verdict* lets a filing
through the gate. Where the run's re-read of the mention's item, just before it calls
`createIssue`, finds a stop, the run SHALL file and post nothing, and its run row SHALL say it
was stopped.

#### Scenario: A filing request on a handed-back item is filed

- **WHEN** an issue was handed back and nothing has answered it, and someone with write access, on
  the Igor's pull request for that issue, asks the Igor to file another issue
- **THEN** the filing run files the issue, and the handed-back issue stays unworked

#### Scenario: A stop said before filing stops the filing run

- **WHEN** someone stops the Igor on the mention's item after a filing run starts and before it
  calls `createIssue`
- **THEN** the run files nothing and posts nothing, and its run row says it was stopped

### Requirement: A filed issue's link is posted despite a stop

Once a filing run has opened the issue, its reply with the issue's link SHALL be posted even where
a stop on the mention's item is said after the run's re-read of the item just before
`createIssue`. The fixed reply that *A filed issue with no reply gets one* posts SHALL be posted
despite such a stop too. Both are an exception to `directed-interaction`'s *A stop is read as a stop,
never as a request*, which holds answers back, because the reply reports an action finished before
the stop.

#### Scenario: A mention whose issue was opened before a stop still gets the link

- **WHEN** a filing run has called `createIssue` and the issue is open, and someone then stops the
  Igor on the mention's item
- **THEN** the run still replies with the issue's link, and its run row records that it replied

#### Scenario: The fixed reply for a filed issue is posted after a stop

- **WHEN** the execution log records an issue filed for a mention, no reply answers the mention,
  and someone stopped the Igor on the mention's item after the filing run's last read before
  `createIssue`
- **THEN** the serving process still posts the fixed reply with the issue's link

### Requirement: A filed issue with no reply gets one

Where the execution log records an issue filed for a mention, no reply answers the mention, it is
not marked unanswerable, and no run the mention started is under way, the process serving the role
SHALL post a fixed reply with the issue's link, starting no run and spending no share. If the reply
fails, it SHALL mark the mention unanswerable, save on a fault with a cure key, where the mention
waits.

#### Scenario: Filed, but the reply was never posted

- **WHEN** a mention asked for an issue, the execution log records an issue filed for it, and no
  reply from the role's bot account answers the mention
- **THEN** the serving process files nothing and posts a fixed reply with the issue's link,
  starting no run

#### Scenario: A fixed reply that fails marks the mention unanswerable

- **WHEN** the serving process posts the fixed reply with a filed issue's link, and the reply
  fails, as on a repository archived since the mention
- **THEN** the process marks the mention unanswerable, and the next cycle's report names it

### Requirement: A filed issue's fixed reply waits out a condition

*A filed issue with no reply gets one* has the serving process post a fixed reply. That reply
SHALL wait while a condition stops the role or the whole Igor, a refused App credential's
condition included. A refused-command condition alone does not make it wait: such a condition is
about a command a worker ran, and the reply runs none.

#### Scenario: The fixed reply waits out a condition on the role

- **WHEN** the execution log records an issue filed for a mention with no reply, and a condition
  on an unset seat token stops the role
- **THEN** the serving process posts nothing while the condition holds, and posts the fixed reply
  once it clears

#### Scenario: The fixed reply waits out a refused App credential

- **WHEN** the execution log records an issue filed for a mention with no reply, and the Igor's App
  credential is refused, opening the Igor-scoped condition
- **THEN** the serving process posts nothing while the condition holds, marks nothing
  unanswerable, and posts the fixed reply once it clears

### Requirement: A filing run that fails says so

Where `createIssue` fails and the listing finds no issue with the intent's identifier, the filing
run SHALL reply, linking the mention, that it could not file the issue, naming the blocker by kind,
never by cure key, and that the Igor may be mentioned again once it is fixed. If that reply fails,
it SHALL mark the mention unanswerable. Where `createIssue` or the reply fails on a fault with a
cure key, such as a refused App credential, the run SHALL instead post nothing more.

#### Scenario: A filing run that cannot open the issue says so

- **WHEN** a filing run's `createIssue` call is refused, as where issues are turned off in the
  repository
- **THEN** the run replies, linking the mention, that it could not file the issue and that the
  person may mention the Igor again once that is fixed
- **AND** the reply names the blocker by its kind and names no cure key
- **AND** its run row records the failure and that the run replied, and no later cycle files for
  the mention

#### Scenario: A filing run whose reply fails marks the mention unanswerable

- **WHEN** a filing run files the issue and its reply fails, as on a repository archived since the
  mention
- **THEN** the run marks the mention unanswerable, and the next cycle's report names it
- **AND** the serving process posts no fixed reply for the mention, since it is marked
  unanswerable

#### Scenario: A filing run whose App credential is refused leaves its mention waiting

- **WHEN** a filing run's `createIssue` call is refused because the Igor's App credential is
  refused
- **THEN** the run posts nothing and marks nothing unanswerable, and the mention waits
- **AND** once the condition the refusal opened clears, a filing run lists the issues the App
  opened since the intent, and files or replies as it finds

### Requirement: Ambiguity is asked about rather than guessed at

Where an item cannot be acted on as written, an Igor SHALL say what it needs rather than choose
an interpretation, and the number of such questions SHALL NOT be capped. The item then waits as
`work-triage`'s *An item handed back is not re-worked until something answers* says.

#### Scenario: An item that does not say enough

- **WHEN** a worker cannot act on an item as written
- **THEN** the message on the item says what would let it proceed

#### Scenario: A second question is asked too

- **WHEN** a person's answer still leaves the item unclear
- **THEN** the Igor asks again, and nothing stops it at a count
