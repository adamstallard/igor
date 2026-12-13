## ADDED Requirements

### Requirement: A mention narrows what an Igor may do

A mention that may get work is one from someone with write access whose item nobody but the Igor
holds or is assigned, the item being an open issue with no work in flight or, for a mention on an
open artifact the Igor authored, the item that artifact is for. Such a mention SHALL get work only
where triage gives it work, claimed as *Work a mention gets is claimed first* says. Every other
mention SHALL get no work; one from someone with write access gets only `directed-interaction`'s
answer.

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

### Requirement: Work a mention gets is claimed first

Work a mention gets, acting on an option the Igor offered included, SHALL be claimed first, on the
item the work is for, which for an artifact the Igor authored is the item it is for, as *Work on an
Igor's own artifact claims the item the artifact is for* says. Filing an issue, which a filing run
does, claims nothing: see *A filing run takes no claim and is recorded as it starts and ends*.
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
Igor filed counts as an open issue, not as the Igor's artifact. Where the claim fails, the mention
SHALL get only an answer.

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

Where an open artifact the Igor authored, on which a mention asks for work, is for no item, or the
role's lore store, the repository holding its state branch, is public while the item's repository
is not public or its visibility cannot be read, that mention SHALL get only an answer, without
triage. With no item there is nothing to work; and `visibility-guard` skips an item in such a
repository before triage every cycle, so that mention would otherwise wait for good.

#### Scenario: An artifact for no item gets a reply

- **WHEN** someone with write access chooses an option on a pull request the Igor authored that
  is for no item
- **THEN** the Igor answers, and pushes nothing

#### Scenario: Work for a private issue while the store is public gets only an answer

- **WHEN** the role's lore store, whose repository holds the state branch, is public, and someone
  with write access chooses an option on the Igor's pull request for an issue in a private
  repository
- **THEN** the Igor answers the mention only, and claims and works nothing

### Requirement: A mention's pickup is not answering

A mention's pickup, a `work-claiming` pickup that a mention starts to do the work of an open issue,
SHALL NOT count as answering, an exception to *Conversation is bounded by budget, not by a count of
exchanges*: it spends as any pickup does, the share is checked only after triage tells a pickup
apart from answering, and a pickup still starts with `conversation_share` at 0. Every other run a
mention starts is answering, except a filing run, which spends nothing.

#### Scenario: Work on an open issue is not answering

- **WHEN** a mention gets an open issue worked
- **THEN** that run's spend counts as any pickup's, not against `conversation_share`

#### Scenario: Work on the Igor's own pull request is answering

- **WHEN** a mention gets the Igor to act on a chosen option on its own pull request
- **THEN** that run's spend counts against `conversation_share`

### Requirement: A mention's triage call is bounded by its requester's share

Where a role sets `requester_share` and `conversation_share` is above 0, a model call triaging a
mention that may get work SHALL count toward the role's budget and its requester's part of
`conversation_share` under *One requester's answers are bounded by spend*, its cost row naming the
mention's author as requester. Once that part is spent, the mention SHALL wait untriaged, with the
reply that it waits for the share. Without both settings, the call SHALL count only toward the
budget.

#### Scenario: A triage call's cost is charged to the person who asked

- **WHEN** a role sets `requester_share`, its `conversation_share` is above 0, and triage judges a
  mention that may get work
- **THEN** the execution log's cost row for that triage call names the mention's author as the
  requester, and its cost counts toward that author's part of `conversation_share`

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

#### Scenario: With no requester share set, triage is not gated

- **WHEN** a role leaves `requester_share` unset, answering has spent its `conversation_share`,
  and someone with write access asks its Igor to fix an open issue in its lane
- **THEN** a model call triages the mention, counted toward the role's budget, and the issue is
  picked up

### Requirement: A mention that may get work waits for triage even with answering off

A mention that may get work, handed on to triage or held back, SHALL wait until triage judges it,
as `directed-interaction`'s *A mention waits until it is answered* says, even with
`conversation_share` at 0, an exception to *A conversation share of 0 turns answering off*. Where
triage's verdict names a pickup or a filing, it SHALL wait until that run starts. Where it names
neither and the share is 0, it SHALL stop waiting, unanswered, posting nothing; otherwise it is
answered.

#### Scenario: A pickup held for a seat with answering off is not lost

- **WHEN** a role sets `conversation_share: 0`, someone with write access asks its Igor to fix an
  open issue triage would work, and no seat has headroom
- **THEN** no reply says the mention waits, it still waits, and the issue is picked
  up once a seat returns

#### Scenario: An answer held for a seat with answering off is released once triaged

- **WHEN** a role sets `conversation_share: 0`, someone with write access chooses an option on the
  Igor's pull request while no seat has headroom, and a seat then returns
- **THEN** triage's verdict classes the mention as answering, so it stops waiting, unanswered,
  and nothing is posted or run for it

### Requirement: A run doing work gets the issue it works in full

A pickup, or a run acting on a chosen option or doing other work on the Igor's own artifact, that a
mention starts SHALL get the issue it works in full, as a pickup of that issue would, and SHALL
post only where an ordinary pickup of that issue would. *An answer-only run gets an issue from
another repository only as a link unless that repository is public* covers answer-only runs alone.

#### Scenario: A run acting on a chosen option gets the private issue in full

- **WHEN** the role's lore store, the shared knowledge whose repository holds the state branch, is
  private, so that *Work on an Igor's own artifact claims the item the artifact is for* does not
  limit the mention to an answer, and someone with write access chooses one of the options the
  Igor offered in a question on its public pull request, whose issue is in a private repository,
  and the run that choice starts acts on the chosen option
- **THEN** that run gets the issue's text and comments, as a pickup of that issue would
- **AND** it posts only where a pickup of that issue would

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
before any run for the mention starts. Where the read itself fails, the mention SHALL wait with its
triage verdict until a read succeeds, or until the mentions source marks it unanswerable after 24
hours of failed reads, as for a failed read of the mention's author's write access in its own
repository.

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
would be on, the mention SHALL get only `directed-interaction`'s answer, so that no second worker
or claim goes to that item, unless triage gives it a filing, which works no item. The answer still
comes: under `directed-interaction`'s *An answer-only run takes a worker slot and a seat*, the
answer-only run runs beside that worker in a free slot, and the mention waits while no slot is
free.

#### Scenario: A request on the Igor's pull request while a worker works its issue

- **WHEN** a worker of the role's process is working an issue, and someone with write access, on
  the Igor's open pull request for that issue, asks the Igor to change the pull request
- **THEN** the Igor answers the mention, and no second worker or claim goes to the issue

### Requirement: A mention whose work is under way or done counts as answered

A handoff from a run that a mention started and that claimed the item SHALL link, and so answer,
the mention, except in three cases, where it SHALL NOT link it. First, a handoff because the run's
seat ran out of budget: a later cycle hands the mention on to be triaged again. Second, a handoff
from the mention's run as a condition's probe that met its fault again: the mention stays held
until the condition clears. Third, the case *A started-over run's handoff answers nothing* gives.

#### Scenario: A handoff answers the mention

- **WHEN** a run a mention started on an open issue hands the issue off
- **THEN** the handoff message links the mention, so the mention is answered while the item waits

#### Scenario: A handoff for a spent seat does not answer the mention

- **WHEN** a run a mention started holds a claim on the item, and its seat's budget runs out
- **THEN** the run hands the item back, releasing its claim, as `graceful-handoff` requires
- **AND** that handoff does not link or answer the mention, and a later cycle hands the mention on again
  and replies to it

### Requirement: An option a mention chose is acted on at most once

An option a mention chose SHALL be acted on at most once, so a mention that got its action stays
answered after the run that acted releases its claim.

#### Scenario: An answer that acted stays answered

- **WHEN** the Igor acted on a chosen option, posted its reply linking the mention, and released
  its claim
- **THEN** the mention still counts as answered, and the option is not acted on again

### Requirement: A run doing work for a mention is recorded where it starts and ends

A run doing work that a mention started SHALL write the start and end records that
`directed-interaction`'s *An answer-only run is recorded where it starts and ends* specifies. Its
end record SHALL say whether it replied, handed off answering the mention, handed off for a spent
seat, was stopped, failed, met its condition's fault again as a probe, found the mention
unanswerable, or was left to be started over as *A run that ends to be started over leaves its
mention waiting* says.

#### Scenario: A stopped pickup is not run again for its mention

- **WHEN** a stop ends a pickup a mention started, and the stop's cooldown later ends
- **THEN** the run's end record says it was stopped, and, since a stop counts as the mention's
  answer under `directed-interaction`, no run starts for that mention again

### Requirement: A run that ends to be started over leaves its mention waiting

A run doing work that a mention started SHALL post no reply, neither an answer nor the failure
reply, where it ends without publishing, leaving its item for a later run to start over, because a
step another requirement names could not be taken in its `igor serve` process, or because a stop
under `stuck-conditions`' *A stop ends the runs under way in its scope, unpublished, and they start
over* ended it. Its end record SHALL say so; that record answers nothing, so the mention waits.

#### Scenario: A run left to be started over posts nothing

- **WHEN** a run a mention started cannot take a step in the `igor serve` process running it,
  ends without publishing, and leaves its item to be started over
- **THEN** it posts no reply, its end record says it was left to be started over, the mention
  waits again, is handed on again, and is answered as any waiting mention is

### Requirement: A started-over run's handoff answers nothing

Where a run is left to be started over, and the cause that ended it requires a handoff, that
handoff SHALL NOT link or answer the mention, an exception to *A mention whose work is under way or done counts as answered*;
the mention waits for the later run.

#### Scenario: A required handoff from a run left to be started over answers nothing

- **WHEN** a run a mention started is left to be started over, and posts a handoff its cause
  requires
- **THEN** the handoff does not link the mention, and the mention waits for the later run

### Requirement: A failed work run says so

A run doing work that a mention started, which fails, SHALL post the could-not-answer reply that
`directed-interaction`'s *A mention being answered counts as being acted on* defines, linking the
mention, except where its seat's budget was spent, it was left to be started over, or it was a
stuck condition's probe meeting that fault again, which leaves the mention held. Where the run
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

### Requirement: A mention waiting for the share keeps its triage verdict

A mention waiting for the share, or held under a refused-command condition, SHALL keep its triage
verdict across cycles, recorded in the execution log as its kind of work and any chosen option,
with none of the mention's words, and its model stage SHALL NOT run again. Where, by the time its
run starts, the item the work is for is held by another party, closed or has work in flight other
than the Igor's own pull request, or the Igor's artifact the work is on is closed, that run SHALL
only answer.

#### Scenario: A waiting mention whose item changed gets only an answer

- **WHEN** someone with write access answers a question the Igor asked on a pull request it
  authored by choosing one of its options, in a comment that mentions the Igor and would start an
  answering run, while
  answering has spent the conversation share, and the pull request is closed before the share has
  room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

#### Scenario: A mention waiting for the share is not triaged again

- **WHEN** a mention waiting for the share is handed on again on a later cycle
- **THEN** it keeps its earlier triage verdict, recorded in the execution log so that a restart
  keeps it too, and no model call triages it again

#### Scenario: A waiting option choice whose pull request's issue someone else took gets only an answer

- **WHEN** a mention choosing an option on the Igor's pull request waits for the share, and
  another party claims the issue the pull request is for before the share has room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

### Requirement: A go-ahead that names an option chooses it

A go-ahead from someone with write access that lifts a stop and names an option the Igor recorded
SHALL choose that option and SHALL reach triage as a mention, an exception to three rules that keep
a go-ahead lifting a stop out of the mentions source: *A stop is read as a stop, never as a
request*, *Authority to instruct is write access on the artifact* and *A mentions source with no
watermark finds what still waits*. A stop naming an option stays only a stop.

#### Scenario: A go-ahead's option waits for a seat

- **WHEN** someone with write access comments "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while every seat of the role is spent
- **THEN** the stop is lifted at once
- **AND** the choice of option b is held back for a seat, with the reply giving the hour a seat is
  back

#### Scenario: A stop that names an option is only a stop

- **WHEN** someone with write access comments "@igor-backend stop, 2b" on a pull request where
  the Igor offered question 2
- **THEN** the Igor stops, as for any stop
- **AND** it does not act on option b

#### Scenario: A choice phrased as a go-ahead is still a choice

- **WHEN** someone with write access replies "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while a seat has headroom
- **THEN** the stop is lifted, and the Igor acts on option b of question 2

### Requirement: A go-ahead's chosen option is held as a mention is

Where no seat can pay for it or its role is paused, the choice a go-ahead names under *A go-ahead
that names an option chooses it* SHALL be held, with the seat-wait or pause reply, as any mention
is. This is an exception to `directed-interaction`'s *A mention waiting for a seat is told when one
returns* and *A mention waiting while its role is paused is told so*, which never hold back a
go-ahead that lifts a stop.

#### Scenario: A go-ahead's option waits for a pause

- **WHEN** someone with write access comments "@igor-backend go ahead with 2b" on a pull request
  where that Igor was stopped and offered question 2, while a condition pauses the role
- **THEN** the stop is lifted at once, and the choice of option b is held back with the pause reply

### Requirement: Under a refused-command condition a mention is held only once triage gives it work

While only conditions about a refused command stop the role, every mention that may get work SHALL
go to triage. Only one that triage gives work other than filing SHALL be held back, with its
verdict and the pause reply, an exception to *A mention waiting while its role is paused is told
so*. With `conversation_share` at 0, a pickup is held with no reply, and a mention given other work
but filing stops waiting, as *A mention that may get work waits for triage even with answering off*
says.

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

### Requirement: A filing request is filed under a refused-command condition

While only conditions about a refused command stop the role, a mention that triage gives a filing
SHALL be filed, and answered by its filing run's reply: `stuck-conditions`' *A refused-command
condition does not stop a filing run* lets the run go on.

#### Scenario: A filing request under a refused-command condition is filed

- **WHEN** a condition about a refused command stops the role, and someone with write access asks
  the Igor to file an issue, in a mention that may get work
- **THEN** the issue is filed and the mention answered, with no pause reply
- **AND** the filing run's row neither counts toward the condition nor clears it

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
Igor SHALL open an issue through `surface-adapter`'s *A tracker adapter opens an issue*, so no `@`
in it notifies, unless the execution log records one filed for the mention. It goes in the
repository of the issue the mention concerns (for the Igor's pull request, the issue it is for),
with what was asked, linking the mention and naming who asked. The run that files it SHALL NOT work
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

### Requirement: Filing an issue for a mention needs the `issue` action

A role without `issue` in `allow` SHALL NOT file an issue for a mention. A mention asking it for
one SHALL get only an answer-only run's answer, its worker told that the role may not file issues,
so that the answer says so.

#### Scenario: A role without the action files no issue

- **WHEN** a role whose `allow` lacks `issue` is asked by someone with write access to file an
  issue
- **THEN** the Igor files nothing, and answers that its role may not file issues

### Requirement: An issue filed elsewhere for a mention in a private or internal repository copies none of the mention's words

This requirement overrides *A person with write access can have an Igor file an issue* on carrying
what was asked. Where a mention on a repository that is not public (a private or internal one), or
whose visibility the run could not read, asks for an issue filed in another repository, the issue
SHALL link the mention and name who asked, under the fixed title "Issue requested in a mention",
and copy no words from the mention or its item, nor triage's title.

#### Scenario: An unread visibility copies no words

- **WHEN** a mention asks for an issue filed in another repository, and the read of the mention's
  repository's visibility fails
- **THEN** the issue links the mention and names who asked, under the fixed title, and copies none
  of the mention's words

#### Scenario: A private pull request's request reaches a public issue as a link

- **WHEN** the role claims on GitHub, and someone with write access, on the Igor's pull request in
  a private repository, asks for an issue, and the issue the pull request is for is in a public
  repository
- **THEN** the Igor files the new issue in that public repository, linking the mention and naming
  who asked
- **AND** it holds none of the words the mention or the pull request contain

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

#### Scenario: A lost question record fails safe

- **WHEN** the state branch lost the question record, and someone with write access replies
  mentioning the Igor and writing `2b`
- **THEN** the Igor acts on nothing, and replies that it has no record of that choice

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

### Requirement: A filing run starts no worker and spends nothing

A filing run, the run that files an issue for a mention, SHALL start no worker and make no model
call. The issue holds triage's title, the mention's words, the mention's link and who asked, save
as *An issue filed elsewhere for a mention in a private or internal repository copies none of the
mention's words* says, and of the item the mention is on and, where different, the issue it
concerns, only links. After triage, the run SHALL spend no seat or share, so waits for neither.

#### Scenario: A filing run does not wait for the share

- **WHEN** answering has spent the conversation share, and someone with write access, on an open
  issue nobody else holds, asks the Igor to file a new issue about what that issue discusses
- **THEN** the Igor files the issue and answers the mention without waiting, and spends nothing
  of the share
- **AND** the filing run starts no worker and makes no model call

#### Scenario: A filing run copies nothing but the mention's words

- **WHEN** someone with write access, on the Igor's pull request, asks the Igor to file an issue
- **THEN** the issue is filed in the repository of the issue that pull request is for, carrying the
  mention's words and links to the pull request and that issue, and none of either's text or
  comments

### Requirement: A mention with a filing verdict is not held for a seat

A mention whose triage verdict names a filing SHALL NOT be held back for want of a seat, an
exception to `directed-interaction`'s *A mention waiting for a seat is told when one returns*, since
its filing run spends no seat.

#### Scenario: A filing waits for no seat

- **WHEN** a mention's triage verdict names a filing, and then no seat of the role has headroom
- **THEN** the filing run starts, files the issue and replies, and no reply gives the hour a seat
  is back

### Requirement: A filing run a condition ends leaves its mention waiting

Where a condition other than a refused-command one ends a filing run under `stuck-conditions`' *A
stop ends the runs under way in its scope, unpublished, and they start over*, the run SHALL file
and post nothing more, and its end record SHALL say a condition ended it. That record SHALL NOT
count as the mention's answer, so the mention waits. If the run had filed the issue, once the
condition clears the serving process posts the fixed reply under *A filed issue with no reply gets
one*.

#### Scenario: A filing run a condition ends leaves its mention waiting

- **WHEN** a filing run is under way and a condition other than a refused-command one stops its
  role, ending the run before it calls `createIssue`
- **THEN** it files and posts nothing, its end record says a condition ended it, and once the
  role takes work again the mention is handed on and a filing run files the issue

### Requirement: A mention whose run would only answer stops waiting with answering off

With `conversation_share` at 0, a mention whose verdict was kept through a refused-command hold
SHALL stop waiting, unanswered, with nothing posted, where its run would now only answer: under *A
mention waiting for the share keeps its triage verdict*, where its item is held by another party,
closed or has work in flight, or its artifact is closed. Answering is off, so the answer is never
given, as with a verdict naming no work.

#### Scenario: A kept pickup whose issue closed stops waiting with answering off

- **WHEN** `conversation_share` is 0, a mention keeps a pickup verdict through a refused-command
  hold, and its issue is closed by the time its run would start
- **THEN** no run starts, nothing is posted, and the mention stops waiting

### Requirement: A filing run takes no claim and is recorded as it starts and ends

A filing run SHALL take no claim. It SHALL write the start and end records an answer-only run
writes under `directed-interaction`'s *An answer-only run is recorded where it starts and ends*,
the end record saying whether it filed the issue, found the issue filed, was stopped by a stop on
its mention's item, was ended by a condition, failed, or found the mention unanswerable. Until the
end record is written, while its process serves the role, no cycle SHALL start a second run for the
mention.

#### Scenario: A filing run claims nothing

- **WHEN** someone with write access, on an open issue, asks the Igor to file another issue
- **THEN** the filing run puts no claim on the open issue
- **AND** its start record keeps the next cycle from handing the mention on while it runs

#### Scenario: A filing run's end record says how it ended

- **WHEN** a filing run ends having filed the issue, having found it already filed, stopped,
  ended by a condition, having failed, or having found the mention unanswerable (deleted, or
  edited to drop the Igor)
- **THEN** its end record says which of the six it was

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
its content for want of a visibility read, and the filing run's listing finds no issue linking the
mention, the mention SHALL be triaged again for the title, an exception to *A mention with an
unfinished filing goes back to its filing run*.

#### Scenario: An intent written without its content gets a title from triage

- **WHEN** a filing run's intent record was written without its content, the run stopped before
  recording the issue's URL, and the listing finds no issue linking the mention
- **THEN** the mention is triaged again, and a filing run files with the title triage gives

### Requirement: A filing run passes the deferral gate, and a stop stops it

A mention on an item handed back that nobody has replied to since still gets its filing run, as
`work-triage`'s *A mention's candidate meets the deferral gate after its verdict* lets a filing
through the gate. Where the run's re-read of the mention's item, just before it calls
`createIssue`, finds a stop, the run SHALL file and post nothing, and its end record SHALL say it
was stopped. That end record SHALL count as the mention's answer, as an answer-only run's does, so
no later cycle files it.

#### Scenario: A filing request on a handed-back item is filed

- **WHEN** an issue was handed back and nothing has answered it, and someone with write access, on
  the Igor's pull request for that issue, asks the Igor to file another issue
- **THEN** the filing run files the issue, and the handed-back issue stays unworked

#### Scenario: A stop said before filing stops the filing run

- **WHEN** someone stops the Igor on the mention's item after a filing run starts and before it
  calls `createIssue`
- **THEN** the run files nothing and posts nothing, and its end record says it was stopped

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
- **THEN** the run still replies with the issue's link, and its end record says it filed the issue

#### Scenario: The fixed reply for a filed issue is posted after a stop

- **WHEN** the execution log records an issue filed for a mention, no reply answers the mention,
  and someone stopped the Igor on the mention's item after the filing run's last read before
  `createIssue`
- **THEN** the serving process still posts the fixed reply with the issue's link

### Requirement: A filing run records its intent before it files

A filing run SHALL record the mention, repository and title before calling `createIssue`, and the
issue's URL before replying. Where it finds an intent with no URL record, or `createIssue` fails,
it SHALL list, at least 60 seconds after the intent plus `createIssue`'s timeout, the issues the
App opened in the intent's repository since 150 seconds before the intent by GitHub's clock, and
where one links the mention, record its URL and reply with it. It SHALL never search for the issue.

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

#### Scenario: A lost state branch may cost a second issue

- **WHEN** a run files an issue for a mention, its process stops before the run replies, and the
  state branch, with the run's records, is lost
- **THEN** a later cycle may file a second issue for the mention, a duplicate accepted because it
  shows on the tracker and can be closed by hand

### Requirement: A filed issue with no reply gets one

Where the execution log records an issue filed for a mention, no reply answers the mention, it is
not marked unanswerable, and no run the mention started is under way, the process serving the role
SHALL post a fixed reply with the issue's link, starting no run and spending no share. While a
condition other than a refused-command one stops the role, it SHALL wait to post, as a stopped role
writes nothing outside the execution log. If the reply fails, it SHALL mark the mention
unanswerable.

#### Scenario: Filed, but the reply was never posted

- **WHEN** a mention asked for an issue, the execution log records an issue filed for it, and no
  reply from the role's bot account answers the mention
- **THEN** the serving process files nothing and posts a fixed reply with the issue's link,
  starting no run

#### Scenario: A fixed reply that fails marks the mention unanswerable

- **WHEN** the serving process posts the fixed reply with a filed issue's link, and the reply
  fails, as on a repository archived since the mention
- **THEN** the process marks the mention unanswerable, and the next cycle's report names it

### Requirement: A filing run that fails says so

Where `createIssue` fails and the listing finds no issue linking the mention, the filing run SHALL
reply, linking the mention, that it could not file the issue and that the mention's author may
mention the Igor again once the blocker is fixed, naming the blocker by its kind, such as issues
off, never by a cure key, extending *A fixed-text reply names no cure key* to this reply. It
answers the mention. If that reply fails, the run SHALL mark the mention unanswerable.

#### Scenario: A filing run that cannot open the issue says so

- **WHEN** a filing run's `createIssue` call is refused, as where issues are turned off in the
  repository
- **THEN** the run replies, linking the mention, that it could not file the issue and that the
  person may mention the Igor again once that is fixed
- **AND** the reply names the blocker by its kind and names no cure key
- **AND** its end record is marked failed, and no later cycle files for the mention

#### Scenario: A filing run whose reply fails marks the mention unanswerable

- **WHEN** a filing run files the issue and its reply fails, as on a repository archived since the
  mention
- **THEN** the run marks the mention unanswerable, and the next cycle's report names it
- **AND** the serving process posts no fixed reply for the mention, since it is marked
  unanswerable

### Requirement: A role that may not comment gets no work from a mention

A mention on a role whose `allow` lacks `comment` SHALL get no work, filing included, as it gets no
answer under `directed-interaction`'s *A role that may not comment answers no mention*.

#### Scenario: A role that may not comment starts nothing for a mention

- **WHEN** a role whose `allow` has `draft-pr` and lacks `comment` is asked by someone with write
  access, on an open issue in its lane that nobody holds, to fix it
- **THEN** the mention starts no run and nothing is posted for it
- **AND** the issue is still worked where discovery returns it

### Requirement: A role that claims elsewhere than GitHub gets only answers

A role whose claiming tracker is not GitHub, such as Linear, SHALL get no work from a mention,
filing included, and only `directed-interaction`'s answer, which claims nothing, since its claim,
and an issue it filed, would go through a Linear adapter the code on the repository's main branch
does not have.

#### Scenario: A role that claims on Linear answers a request for work

- **WHEN** a role whose claiming tracker is Linear is asked on GitHub, by someone with write
  access, to fix an open issue
- **THEN** its Igor answers the mention, and claims, files and works nothing for it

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
