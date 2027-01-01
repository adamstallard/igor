## ADDED Requirements

### Requirement: A mention narrows what an Igor may do

A mention that may get work is one by a person with write access, to a role that allows `comment` and
claims on GitHub, about an item nobody but the Igor holds or is assigned. The mention is
on that item, where the item is an open issue for which no pull request is open, not even the Igor's, or on an open
artifact the Igor authored for that item, in the item's repository. Such a
mention SHALL get work only where triage gives it. Any other mention SHALL get at most an answer.

#### Scenario: Asked for help on an item somebody holds

- **WHEN** the person an item is assigned to, who has write access, mentions the Igor on it
- **THEN** the Igor investigates and answers
- **AND** it does not claim the item, and the assignee keeps it

#### Scenario: Asked for work on a closed item

- **WHEN** someone with write access asks the Igor to fix something on a closed issue
- **THEN** the Igor answers, and does not reopen or work the issue

#### Scenario: Asked on an issue whose pull request conflicts

- **WHEN** the Igor's open pull request for an issue can no longer merge into its base, and someone
  with write access asks the Igor on the issue to fix the issue
- **THEN** the mention gets only an answer, and no second pull request is opened
- **AND** the Igor still brings the pull request up to date when discovery finds the issue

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

### Requirement: Filing an issue for a mention is not a run

Where triage's verdict on a mention names a filing, the process serving the role SHALL start filing
the issue itself, in the cycle that gave the verdict, with no run. So a filing takes no claim, worker
slot, seat or share, writes no run row, and is held back by no open `stuck-conditions` condition. Its records in the execution log
SHALL be only its intent, its URL record, its failed tries and any record that marks the mention
unanswerable.

#### Scenario: A filing waits for nothing once triaged

- **WHEN** triage's verdict on a mention names a filing, and by then the role has no seat it can
  spend, answering has spent the conversation share, and every worker slot is busy
- **THEN** the process files the issue and replies with its link

#### Scenario: A condition that opens after triage does not stop a filing

- **WHEN** a condition on an unset seat token stops the role after triage's verdict named a filing,
  and before the issue is opened
- **THEN** the process files the issue and replies with its link

#### Scenario: A filing claims nothing

- **WHEN** someone with write access, on an open issue, asks the Igor to file another issue
- **THEN** the Igor opens the new issue, and claims neither it nor the issue the mention is on

#### Scenario: A filing writes no run row

- **WHEN** a filing opens the issue a mention asked for and replies with its link
- **THEN** the execution log holds the filing's intent and its URL record, and no run row for it

### Requirement: One filing at a time for a mention

While a filing of its own for a mention is under way, the process SHALL start no other filing and no
run for that mention, and only that filing SHALL post to it. The same SHALL hold in a cycle whose
read of the mention came before the filing ended, or less than 60 seconds after, since that read may
not show the filing's reply. The process SHALL check this in its own memory, as *A process checks
its own live runs before starting one for a mention* has it check its runs.

#### Scenario: A filing under way keeps a second one from starting

- **WHEN** a filing for a mention is waiting to list the issues the App opened, and the next cycle
  reads the mention
- **THEN** that cycle starts no second filing and no run for the mention

#### Scenario: A mention whose filing ends mid-cycle gets no second link

- **WHEN** a cycle reads a mention as unanswered, and the filing for that mention then replies with
  the issue's link and ends, before the cycle starts anything for the mention
- **THEN** that cycle posts no second link, and starts no filing and no run for the mention

#### Scenario: A mention whose reply does not show yet gets no second reply

- **WHEN** a filing replies that it could not file the issue and ends, and a cycle that reads the
  mention 10 seconds later does not see the reply
- **THEN** that cycle starts no filing for the mention and posts nothing to it

### Requirement: Work a mention gets is claimed first

A run doing work for a mention, such as acting on an option, SHALL first take a claim on the item the
work is for. For work on an artifact the Igor authored, *Work on an Igor's own artifact claims the
item the artifact is for* says which item that is. Where somebody else gets the claim, the mention
SHALL get only an answer. Any other failure of the claim SHALL end the run, and *How a run doing work ends* applies.

#### Scenario: An answer that acts takes a claim first

- **WHEN** the role's claims are taken on GitHub, not on another tracker, and someone with write
  access, in a mention on an open issue that triage would work and that nobody holds or is
  assigned, asks the Igor to fix it
- **THEN** the Igor claims that issue before it works it

#### Scenario: A claim that fails leaves only an answer

- **WHEN** someone with write access asks the Igor to fix an open issue, and the claim on it
  cannot be taken because another Igor claimed it first
- **THEN** the Igor answers the mention and does no work

#### Scenario: A claim the tracker did not answer is tried again

- **WHEN** triage gives a mention a pickup, and its claim fails because the tracker answers with a
  server error
- **THEN** nothing is posted, the mention waits with its verdict, and a later cycle tries the claim
  again, even where `conversation_share` is 0

#### Scenario: A claim refused for the Igor's setup leaves the mention waiting

- **WHEN** a mention's first pickup ends because GitHub refuses the pickup's claim on the issue,
  and that refusal is a *fault*, a problem with a cure key
- **THEN** nothing is posted to the mention, which waits, and the run counts as a failed try

### Requirement: Work on an Igor's own artifact claims the item the artifact is for

Triage SHALL judge the item an open artifact the Igor authored is for, never the artifact. Work
triage gives a mention on that artifact, such as a push, SHALL first claim that item, save a filing. An issue the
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

A mention on an open artifact the Igor authored SHALL get only an answer, as one that may get no
work, in two cases: the artifact is for no item, or the artifact is in another repository than the
item it is for. The Igor opens each artifact in its item's repository, so the second case arises
only where a person moves one of them afterwards, as by transferring the issue.

#### Scenario: An artifact for no item gets a reply

- **WHEN** someone with write access chooses an option on a pull request the Igor authored that
  is for no item
- **THEN** the Igor answers, and pushes nothing

#### Scenario: A pull request whose issue was transferred gets a reply

- **WHEN** the issue that the Igor's open pull request is for is transferred to another repository,
  and someone with write access then asks the Igor, on the pull request, to change it
- **THEN** the Igor answers, claims nothing and pushes nothing

#### Scenario: A pull request in another repository gets no issue filed

- **WHEN** the Igor's open pull request is in another repository than the issue it is for, and
  someone with write access asks the Igor there to file an issue
- **THEN** the Igor answers, and files nothing in either repository

### Requirement: A mention's pickup is not answering

A mention's pickup, a `work-claiming` pickup that a mention starts to do the work of an open issue,
SHALL NOT count as answering: its run spends as any pickup does, and may start while
`conversation_share` is spent or 0. Every other run a mention starts, such as one acting on an
option, is answering: *Conversation is bounded by budget, not by a count of exchanges* and *One
requester's answers are bounded by spend* SHALL apply to it as to an answer-only run.

#### Scenario: Work on an open issue is not answering

- **WHEN** a mention gets an open issue worked
- **THEN** that run's spend counts as any pickup's, not against `conversation_share`

#### Scenario: Work on the Igor's own pull request is answering

- **WHEN** a mention gets the Igor to act on a chosen option on its own pull request
- **THEN** that run's spend counts against `conversation_share`, and its execution-log row is marked
  as answering

#### Scenario: A requester whose part is spent waits to have an option acted on

- **WHEN** a person chooses an option on the Igor's pull request, triage gives the mention that work,
  and on every seat the role can spend, runs answering that person have used the person's part
- **THEN** no run starts for the mention until the person's part has room again

### Requirement: A mention's pickup is not held for a spent share

Once triage gives a mention a pickup, the mention SHALL NOT be held because `conversation_share`
is spent, or because its requester's part of that share, which `requester_share` sets, is spent.
This is an exception to *A held mention is held for the highest-ranked of its causes*, which
holds a mention for either. Every other cause it lists still does. If
the pickup can't start, as when somebody else claimed the item, the answer given instead waits for the share.

#### Scenario: A triaged pickup starts though the share is spent

- **WHEN** triage gives a mention a pickup, and then the role's `conversation_share` is spent
- **THEN** the mention is not held for the share, and the pickup starts once no other cause holds
  the mention and the pickup has a seat and a worker slot, as any pickup needs

### Requirement: A mention's triage call is answering spend

Unless `conversation_share` is 0, a model call triaging a mention that may get work SHALL be
answering spend. It counts toward the role's budget, toward `conversation_share` where that is set,
and toward the part `requester_share` gives the mention's author, where that is set; its cost row
names the author as requester. Once the share or that part is spent, the mention SHALL wait
untriaged, with the reply given for a spent share. At a share of 0, the call SHALL count only toward
the budget.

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

A mention that may get work SHALL wait until triage judges it, as *A mention waits until it is
answered* says. At `conversation_share` 0 it SHALL still be one the role would handle, an exception to
*A mention the role would handle* and *A conversation share of 0 turns answering off*, under which the
role handles no mention at that share.

#### Scenario: A pickup held for a seat with answering off is not lost

- **WHEN** a role sets `conversation_share: 0`, someone with write access asks its Igor to fix an
  open issue triage would work, and the role has no seat it can spend
- **THEN** no reply says the mention waits, it still waits, and the issue is picked
  up once a seat returns

### Requirement: With answering off, a mention that gets no work is marked unanswerable

At `conversation_share` 0, a mention that may get work can still end up with none: triage gives it
neither a pickup nor a filing, or another requirement of this capability gives it only an answer, as
where somebody else gets the claim. Where it does, the Igor
SHALL post nothing, since answers are off at that share, and SHALL mark the mention unanswerable, as *A waiting mention no run can answer is released* marks one. It then no longer
waits, and no later cycle triages it again.

#### Scenario: A mention that got no work is not triaged twice

- **WHEN** a role sets `conversation_share: 0`, triage gives a mention neither a pickup nor a filing,
  and the next cycle reads the mention again, since each cycle also reads the last few minutes before
  the source's watermark
- **THEN** the mentions source finds it marked unanswerable and skips it, and no model call triages it

#### Scenario: An answer held for a seat with answering off is released once triaged

- **WHEN** a role sets `conversation_share: 0`, someone with write access chooses an option on the
  Igor's pull request while the role has no seat it can spend, and it then has one
- **THEN** triage's verdict is to act on the option, which is answering and is off at that share, so
  nothing is posted or run for the mention, and it is marked unanswerable and stops waiting

#### Scenario: A pickup whose claim fails with answering off stops waiting

- **WHEN** a role sets `conversation_share: 0`, triage gives a mention a pickup, and another Igor
  claims the issue first
- **THEN** the mention stops waiting, and nothing is posted or run for it

### Requirement: A run doing work gets the mention's words

The worker of a run doing work that a mention starts SHALL get the mention's words,
cut to the length, and with the link, that *An answer-only run gets comments as item-comments says*
gives. The worker SHALL also get what any run working the same issue gets, including the comments
`item-comments` gives. Where `work-triage`'s record of deferrals holds a
handoff of the issue, a mention there that answers the recorded handoff SHALL be among those comments,
marked as an answer.

#### Scenario: A mention that answers a handoff is marked as an answer

- **WHEN** the Igor `igor-backend` handed an issue back
  and the handoff was recorded, someone with write access then comments there
  "@igor-backend go on, but keep the old API", and triage gives the mention a pickup
- **THEN** the pickup's worker is given the mention's words, and is given that comment among the
  issue's comments, marked as an answer

#### Scenario: A long request for work is cut at 8,000 characters

- **WHEN** the comment that asks for the work holds 9,000 characters
- **THEN** the run's worker is given its first 8,000 and its link, and is told that it was cut

### Requirement: A run doing work on a pull request gets its thread

Where the mention that started a run doing work is on the Igor's pull request, the run's worker
SHALL also get that pull request's other comments, reviews and line comments, as *What an
answer-only run gets on a pull request* gives them to an answer-only run.

#### Scenario: A request that points at a comment on the pull request

- **WHEN** a person suggests a fix in a line comment on the Igor's pull request, someone with write
  access then comments there "@igor-backend do what Alice suggested above", and triage gives the
  mention work
- **THEN** the run's worker is given the line comment with its author, file and line, and the
  comments of the issue the pull request is for

### Requirement: A run doing work runs no commands on untrusted code

A run doing work for a mention on the Igor's pull request SHALL follow *An answer runs no commands on
code from a fork or a bot* as an answer-only run does. Where that keeps it from running the role's
`commands`, it SHALL still do the work, without them.

#### Scenario: An option is acted on over a bot's commit without running commands

- **WHEN** the Igor's pull request holds a commit from another bot, and someone with write
  access chooses there an option the Igor offered
- **THEN** the run acts on the option, and runs none of the role's `commands` on the pull request's
  head

### Requirement: The issue's and the pull request's threads have a limit each

Where the prompt of a run doing work for a mention, or of the mention's triage, holds the comments of
both an issue and a pull request, each of the two threads SHALL have the 8,000 characters that `item-comments`' *A prompt holds at most 8,000 characters of
comments* allows a prompt, an exception to that requirement, so that neither pushes the other out.
The prompt SHALL say which thread each comment is from.

#### Scenario: A long pull request thread leaves the issue's comments whole

- **WHEN** a mention on the Igor's pull request starts a run doing work, the pull request has twenty
  other comments of 1,000 characters, and the issue has five of 1,000
- **THEN** the run's worker is given all five of the issue's comments, and the newest of the pull
  request's that fit in 8,000 characters
- **AND** its prompt says which comments are from the issue and which from the pull request

### Requirement: Triage of a request gets its words and its thread

Triage's model call on a mention that may get work SHALL get the mention's words, cut as *A run doing
work gets the mention's words* cuts them. Where the mention is on the Igor's pull request, the call
SHALL also get that pull request's other comments, as *A run doing work on a pull request gets its
thread* gives them to a run. The item triage judges stays the one *Work on an Igor's own artifact
claims the item the artifact is for* names.

#### Scenario: Triage reads the suggestion a request points at

- **WHEN** someone suggests in a comment on the Igor's pull request that a test be added, and someone
  with write access then asks the Igor there to "do what Alice suggested above"
- **THEN** triage's model call is given the suggestion, and judges from it whether the mention asks
  for work and which

### Requirement: Triage of a request hides no pull request comment for its author

For a mention on the Igor's open pull request, triage's prompt SHALL NOT leave out a comment on that
pull request because of who wrote it, since the request may point at what a stranger or a bot said
there. The limit of 8,000 characters still applies. This is an exception to `work-triage`'s *Triage isn't
shown comments that can't answer the question*, which SHALL still hold for the issue's comments.

#### Scenario: A stranger's suggestion on the pull request is shown to triage

- **WHEN** an Igor handed an issue back, a later run opened a pull request for it, a person without
  write access suggests a fix on that pull request, and someone with write access asks the Igor there
  to do what that person suggested
- **THEN** triage's model call is given the suggestion

#### Scenario: A stranger's suggestion on a handed-back issue is not shown to triage

- **WHEN** an Igor handed an issue back, a person without write access then suggests a fix on the
  issue, and someone with write access asks the Igor there to do what that person suggested
- **THEN** triage's model call is given the request, and not the suggestion
- **AND** where triage gives the mention a pickup, the pickup's worker is given both

### Requirement: An answer of no on the issue does not turn down a request on the Igor's pull request

Triage's instructions tell it to turn an item down where a person's answer to a handoff says not to
go ahead. For a mention on the Igor's open pull request, they SHALL leave that out, an exception to
`item-comments`' *Triage is told how to weigh an answer*. Such a "no" says not to start the issue's
work, which the pull request has already started. One said after the pull request was opened is left
out too: a stop, or closing the pull request, is what ends that work.

#### Scenario: A choice on a pull request opened after a no

- **WHEN** someone answered "no" to a handoff on an issue, a person later added the Igor's label, the
  run that followed opened a pull request, and someone with write access chooses there an option the
  Igor offered
- **THEN** triage is not told to turn the request down for the "no", and gives the mention that work

### Requirement: A run on the Igor's pull request does not stop at an answer of no on the issue

A run that a mention on the Igor's open pull request starts SHALL count as one that starts no new
work under `item-comments`' *The worker is told how to weigh an answer*, an exception to that
requirement, for the reason *An answer of no on the issue does not turn down a request on the Igor's pull request* gives.

#### Scenario: The worker acts on a choice made after a no

- **WHEN** someone answered "no" to a handoff on an issue, a pull request for it was opened later, and
  a run acts on an option that someone with write access chose on that pull request
- **THEN** the run's worker is not told to stop at the "no", and it acts on the option

### Requirement: A mention waits while its issue's comments cannot be read

Where a read of an issue's comments fails, `item-comments`' *Nothing starts on comments that could
not be read* stops a mention's triage call or claim. The mention SHALL then
wait and get no answer. Once 24 hours have
passed since the first failed read and none has worked since, the mention SHALL be released as
*A waiting mention no run can answer is released* has it.

#### Scenario: A failed read of the issue's comments starts no work

- **WHEN** someone with write access chooses an option the Igor offered on its pull request, triage
  gives the mention that work, and the read of the issue's comments just before the claim fails
- **THEN** no run starts and nothing is posted, and the mention keeps its verdict and waits, so a
  later cycle reads those comments again without a second model call

#### Scenario: A mention whose work's issue stays unreadable is released

- **WHEN** a mention on the Igor's pull request waits for the comments of the issue its work is for,
  and every read of them has failed for 24 hours, counted from the first failed read
- **THEN** the mention is marked unanswerable and stops waiting

### Requirement: A mention on an item a worker is working gets only an answer

Except as *A mention that waited for its share lets a worker finish first* says, where a worker of the
role's process is working the item that a mention's work would be on, or that item is an adopted one
waiting for a slot or a seat, the mention SHALL get only an answer, or a filing where triage gives it
one, unless the claim there was taken for this mention. So the item gets no second worker or claim.
*A mention's candidate is not passed over for a worker on its item* has it answered meanwhile.

#### Scenario: A request on the Igor's pull request while a worker works its issue

- **WHEN** a worker of the role's process is working an issue, and someone with write access, on
  the Igor's open pull request for that issue, asks the Igor to change the pull request
- **THEN** the Igor answers the mention, and no second worker or claim goes to the issue

#### Scenario: A request on an adopted issue that still waits

- **WHEN** a process that took over a role adopted an issue that still waits for a slot, and someone
  with write access asks the Igor there to fix it
- **THEN** the mention gets only an answer, and the adopted issue is worked once, when its slot frees

### Requirement: A mention that waited for its share lets a worker finish first

Where a mention keeps a work verdict from an earlier cycle, and its author was told that it waits
for `conversation_share` or their part of it, the mention SHALL also wait while a worker of the role's
process works the item or an adopted claim on it waits. This is an exception to *A mention's candidate
is not passed over for a worker on its item*. Once that claim is released, the mention SHALL get the
work its verdict names, if *A waiting mention's item is checked again before its run* lets it.

#### Scenario: An option chosen before a conflict is acted on after it

- **WHEN** a mention that chose an option on the Igor's pull request waits because
  `conversation_share` is spent, the Igor has replied that it waits, and the share has room again while a worker is resolving a conflict on
  that pull request
- **THEN** while that worker runs, the mention gets neither an answer nor another reply about waiting, and
  no second worker starts on the pull request's issue
- **AND** once that worker has ended and released its claim, with the pull request still open, the Igor
  acts on the option without triaging the mention again

### Requirement: How a run doing work ends

The first row to fit a run doing work SHALL decide whether it replies, its mention's state and
whether it is a *failed try*:

|Ended by|Replies|Mention|Failed try|
|-|-|-|-|
|a stop by a person|no|answered|no|
|a cut-off (*Cut-offs and failed tries*)|no|waiting|no|
|a reply it can't post, for any cause|no|unanswerable|no|
|a *fault*, the mention's third|yes|answered|yes|
|another fault|no|waiting|yes|
|another problem on the Igor's side|no|waiting|no|
|success, or any other end|yes|answered|no|

#### Scenario: A pickup that a person stops is not run again for its mention

- **WHEN** a person's stop ends a pickup a mention started, and the stop's cooldown later ends
- **THEN** the run posts only `work-claiming`'s stop receipt, its row records the mention
  answered, and no run starts for that mention again

#### Scenario: A pickup whose seat runs out is run again

- **WHEN** a pickup a mention started hands its item back because its seat's budget ran out
- **THEN** the handoff does not link the mention, no reply is posted, and the mention waits for a
  new run

#### Scenario: A pickup whose reply cannot be posted stops waiting

- **WHEN** a pickup a mention started opens a pull request, and its reply fails because the
  conversation on the issue was locked meanwhile
- **THEN** the run's row records the mention unanswerable, and no later cycle starts a run for it

#### Scenario: The third refused command ends the wait

- **WHEN** two pickups a mention started each ended because the role does not allow a command they
  need; between them, other items' runs succeeded, which keeps a condition from opening; and a third
  pickup ends the same way
- **THEN** the third pickup's handoff links the mention, and its line on what is stuck says that the
  role does not allow a command, does not name the command, and invites the person to mention the
  Igor again once that is fixed
- **AND** the third run's row records the mention answered, and no later cycle starts a run for it

#### Scenario: A pickup refused a command is run again

- **WHEN** a pickup a mention started hands its item back because the role does not allow a command
  it needs, and no condition about that command is open
- **THEN** the mention waits and a later cycle starts a new run for it
- **AND** where a condition about the command opens while the mention waits, that condition holds the
  mention, and the reply that the role is paused is posted

#### Scenario: A pickup that opens a pull request answers the mention

- **WHEN** a pickup a mention started opens a pull request for the issue
- **THEN** the run replies, linking the mention, and its row records the mention answered

#### Scenario: A pickup that fails says so

- **WHEN** a pickup a mention started fails because the repository's rules refuse its push, a refusal
  that meets none of the tests of *What counts as a problem on the Igor's side*
- **THEN** its handoff links the mention, and says that the Igor could not do the work and that the
  person may mention it again once the rules allow the push
- **AND** no later cycle starts a run for the mention

### Requirement: What counts as a problem on the Igor's side

A problem that ends a run or a filing SHALL count as on the Igor's side where at least one of these holds, and otherwise not:

- it is a *fault*: it has a cure key, the key by which `stuck-conditions` opens a condition;
- it is one after which *How an answer-only run ends* leaves a mention waiting, such as a spent seat;
- it is one for which *A held mention is held for the highest-ranked of its causes* holds every mention,
  not only those on one item.

#### Scenario: A rule that stops all the role's runs is on the Igor's side

- **WHEN** a pickup a mention started ends because of a rule that is not a stuck condition, has no
  cure key and stops all the role's runs
- **THEN** the problem counts as on the Igor's side, since a rule that stops the
  role's runs holds every mention the role would handle
- **AND** the run posts no reply, the mention waits, and the run is no failed try

### Requirement: Cut-offs and failed tries

The row of a run doing work SHALL name its mention and record the mention's state, and its
failed tries SHALL be counted from them and from those that filings record. A run is *cut off*
where its process stopped, a condition stopped it, a check for either stop
failed, it got no seat, its seat's file was removed or budget spent, the tracker did not answer its claim, or `two-phase-workflow` (pull request #150) has the work started
over. A fault SHALL use up a
try even in a condition's probe.

#### Scenario: Different faults count together

- **WHEN** a mention's first pickup ended on an unset seat token, its second on a refused command,
  and its third on an unset seat token
- **THEN** the third pickup's reply says that a seat's token is unset, and the mention stops waiting

#### Scenario: A new mention starts its own count

- **WHEN** a mention stopped waiting after its third failed try, the fault is still there, and the
  same person mentions the Igor again on the item, asking for the same work
- **THEN** the new mention's first pickup that ends on that fault posts no reply, and the new mention
  waits

#### Scenario: Spent seats use up no tries

- **WHEN** a role has three seats, each nearly spent, and three pickups in a row for one mention each
  end because their seat's budget ran out
- **THEN** none counts as a failed try, and the mention waits for a seat to have room again

#### Scenario: A run cut off by its process or a stop uses up no try

- **WHEN** two pickups for a mention each ended on an unset seat token, a third ended because its
  process stopped, a fourth because a condition's stop ended it, a fifth
  ended in a way after which `two-phase-workflow` (pull request #150) has its work started over, and a
  sixth ends on an unset seat token
- **THEN** the mention still waits after the third, the fourth and the fifth, and the sixth replies and
  ends its wait

#### Scenario: A third failed try that is a condition's probe replies

- **WHEN** a condition about a refused command holds a mention that has two failed tries, and the
  mention's next pickup, as the condition's probe, is refused the command again
- **THEN** the pickup replies that it could not do the work, and the mention stops waiting, an exception
  to *A failed answer-only run says so*, under which a mention that meets the fault again as the probe
  stays held
- **AND** the condition stays open

### Requirement: A run doing work replies where it was asked

Where the table of *How a run doing work ends* says that a run replies, the
run SHALL post one reply, linking the mention, where the mention was written. A handoff posted on that
issue or pull request SHALL be the reply. A reply on the Igor's pull request SHALL link the handoff on
the issue, if there is one. A run that does not reply SHALL link the mention in no handoff, an exception to *A run a mention
starts ends with a reply*.

#### Scenario: A handoff answers the mention

- **WHEN** a run a mention started on an open issue hands the issue off because the issue does not
  say enough to act on
- **THEN** the handoff links the mention, no other reply is posted, and the run's row records the
  mention answered

#### Scenario: A handoff on the issue is linked where the person asked

- **WHEN** someone with write access asks, on the Igor's pull request, for a change, and the run
  hands the issue off because a person must first choose between two designs
- **THEN** the handoff is posted on the issue, and the mention gets one reply on the pull request,
  which links the handoff
- **AND** the run's row records the mention answered

### Requirement: A failed run's handoff may ask for a new mention

A run that failed at a mention's work, other than by handing the item back with a question for a person,
SHALL have in its reply a line that says the Igor could not do the work, names the kind of thing that is
stuck and no more, and invites the person to mention the Igor again once that is fixed. A handoff that is the reply SHALL give that invitation even where it
defers nothing, an exception to `graceful-handoff`'s *A handoff that defers its item says how to restart it*.

#### Scenario: A refused command's last handoff asks for a new mention

- **WHEN** a mention's third failed try ends because the role does not allow a command it needs, so
  its handoff is the mention's reply, and the item is not deferred, since `work-triage` defers no item
  for a refused command
- **THEN** the handoff says that the person may mention the Igor again once that is fixed

### Requirement: An option a mention chose is acted on at most once

An option SHALL be acted on at most once, whichever mentions choose it. A run acting on an option SHALL,
just before the push that carries it out, record in the execution log the artifact, the question's number,
the option's letter and the commit it is about to push. Where that write fails, it SHALL push nothing.
Once the artifact's branch has held the commit such a record names, a later run for a mention that
chooses the option SHALL only answer the mention.

#### Scenario: An answer that acted stays answered

- **WHEN** the Igor acted on a chosen option, posted its reply linking the mention, and released
  its claim
- **THEN** the mention still counts as answered, and the option is not acted on again

#### Scenario: A run that acted and crashed before replying does not act again

- **WHEN** a run acting on a chosen option pushes, and its process stops before it replies, and a
  process taking over gives its claim back, so the mention is handed on again
- **THEN** the later run finds the record that the option was acted on, answers the mention, and
  pushes nothing

#### Scenario: An option that could not be recorded is not pushed

- **WHEN** a run acting on option b has its commit ready, and its write of the option's record to the
  execution log fails
- **THEN** the run does not push that commit

#### Scenario: A second mention choosing the same option gets only an answer

- **WHEN** the Igor pushed for option b of question 2, and another mention on the same pull request
  then writes `2b`
- **THEN** the Igor pushes nothing, and answers that it has already acted on that option

### Requirement: An option no run acted on stays open

Where the artifact's branch has held no commit that a record of acting on an option names, or there is no
such record, a run for a mention that chose the option SHALL act on it and record it anew, whatever has
been posted since. Whether the mention still needs a run is for *An answered mention is not answered
again* to say. Where the Igor cannot read whether the branch held a recorded commit, it SHALL start no
run for the mention in that cycle, and SHALL check again in the next.

#### Scenario: A run started over acts on the option its mention chose

- **WHEN** a run for a mention that chose option b ends without pushing because no seat was free for
  a later step
- **THEN** the later run for that mention acts on option b, and records that it does

#### Scenario: A run whose process died before publishing leaves the option open

- **WHEN** a run records that it acts on option b for a mention, and its process dies before the
  push
- **THEN** a later run for that mention acts on option b, and records anew that it does

#### Scenario: A reply about waiting for a seat does not use up the option

- **WHEN** a run acting on option b for a mention dies before its push, and a later cycle posts
  a reply to the mention that says only that the Igor has no seat to answer it yet
- **THEN** once a seat returns, a later run for that mention acts on option b

#### Scenario: A failed try leaves the option open to a new mention

- **WHEN** a run acting on option b fails before its push, hands the issue back and replies on the pull
  request that it could not do the work, and someone with write access then mentions the Igor on that
  pull request, choosing option b
- **THEN** the handoff does not hold the new mention, as `work-triage`'s *A failed run's handoff does
  not hold a new mention* says, and a run for the new mention acts on option b

#### Scenario: A run stopped by a condition after its push leaves nothing to act on

- **WHEN** a run acting on option b pushes, and a condition's stop then ends it before it replies
- **THEN** the branch has held the recorded commit, so the later run for that mention answers it and
  pushes nothing

#### Scenario: A failed read of the branch leaves the mention waiting

- **WHEN** an option has a record, and the read of whether the branch held its commit fails
- **THEN** no run starts for the mention in that cycle, and the mention waits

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

### Requirement: A triaged mention keeps its verdict while it waits

A mention SHALL keep the verdict triage gave it, even a skip, unless it is a filing, and SHALL NOT be
triaged again while it waits, whatever it waits for. Where a run for the mention ends and the mention
still waits, it SHALL keep the verdict too. The execution log SHALL hold the verdict's kind of work, any
chosen option and when the text that triage read was last changed, without the mention's words.

#### Scenario: A mention waiting for the share is not triaged again

- **WHEN** a mention waiting for the share with a verdict is handed on again on a later cycle
- **THEN** it keeps its earlier triage verdict, recorded in the execution log so that a restart
  keeps it too, and no model call triages it again
- **AND** that record holds none of the mention's words

#### Scenario: A mention whose pickup a problem on the Igor's side ended is not triaged again

- **WHEN** a pickup a mention started ends because its seat's budget ran out, and a seat then returns
- **THEN** a later cycle starts a new pickup for the mention, and no model call triages it again

### Requirement: An edited mention is triaged again before its work

A run doing work for a mention SHALL act on the mention's text as it reads when the run starts. Where
the verdict a mention keeps is on an earlier text, that verdict SHALL NOT count, and the mention SHALL
be triaged again, as one with no verdict, before any work starts. This is an exception to *A triaged mention keeps its
verdict while it waits*. An edit made after the run starts SHALL change nothing in that run.

#### Scenario: A choice changed while it waits is the one acted on

- **WHEN** someone with write access writes `2b` in a mention on the Igor's pull request, triage gives
  it the work of acting on option b, and its author changes `2b` to `2a` while the mention waits for a
  seat
- **THEN** triage judges the mention again, and the run that follows acts on option a and not on option b

#### Scenario: A request edited into a question gets no work

- **WHEN** a mention with a pickup verdict waits for a seat, and its author edits it so that it only
  asks a question
- **THEN** triage judges the mention again and finds that it asks for no work, so the Igor answers it
  and does not claim the issue

#### Scenario: A choice changed during the run changes nothing in it

- **WHEN** a run is acting on option b for a mention, and the mention's author changes `2b` to `2a`
- **THEN** the run carries out option b and replies
- **AND** the mention is then answered, and *An answered mention is not answered again* has the Igor
  ignore an edit to an answered mention, so choosing option a takes a new mention

### Requirement: A waiting mention's item is checked again before its run

Just before a run doing work for a mention starts, triage's held, closed and in-flight skips and its
deferral gate SHALL run again on the item, as they did at triage, so the Igor's own pull request still
isn't work in flight. Where one of them stops the work, or the artifact the
mention is on has closed, no such run SHALL start, and the mention SHALL get only an answer or, at
`conversation_share` 0, be marked unanswerable with nothing posted.

#### Scenario: A waiting mention whose item changed gets only an answer

- **WHEN** someone with write access mentions the Igor on its pull request, choosing an option it
  offered, the mention waits because the conversation share is spent, and the pull request is closed
  before the share has room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

#### Scenario: A waiting pickup on an issue handed back since gets only an answer

- **WHEN** a mention with a pickup verdict waits for a seat, a person has the Igor work the issue with
  `igor run --claim` meanwhile, and that run hands the issue back because it does not say enough to
  act on
- **THEN** once a seat returns, the deferral gate holds the issue, since nothing has answered the
  handoff, so the Igor answers the mention and does not work the issue

#### Scenario: A waiting option choice whose pull request's issue someone else took gets only an answer

- **WHEN** a mention choosing an option on the Igor's pull request waits for the share, and
  another party claims the issue the pull request is for before the share has room again
- **THEN** once the share has room, the Igor answers the mention and pushes nothing

#### Scenario: A kept pickup whose issue closed stops waiting with answering off

- **WHEN** `conversation_share` is 0, a mention keeps a pickup verdict through a refused-command
  hold, and its issue is closed by the time its run would start
- **THEN** no run starts, nothing is posted, and the mention stops waiting

### Requirement: A go-ahead that names an option chooses it

A go-ahead from someone with write access that mentions the Igor, lifts a stop and names an option the
Igor recorded SHALL choose that option, and SHALL be handed on to triage as a mention the role would handle.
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

#### Scenario: A go-ahead that mentions no Igor chooses nothing

- **WHEN** someone with write access writes "go ahead with 2b", mentioning no Igor, on a pull request
  where the Igor was stopped and offered question 2
- **THEN** the stop is lifted, and the Igor does not act on option b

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

### Requirement: A condition on the role's work holds no mention before triage

An open `stuck-conditions` condition on what the role may do as work, such as a refused command or an `allow`
with neither `draft-pr` nor `pr`, SHALL hold no mention before triage, and afterwards only one that triage gave
work other than filing an issue, an exception to *A held mention is held for the highest-ranked of its causes*.
A mention it holds SHALL get the pause reply, except as
*When a condition on the role's work gives no pause reply* says.

#### Scenario: A question is answered by a role that may not open a pull request

- **WHEN** the condition `role:<name>:allow` stops the role, and someone with write access asks the Igor a
  question on an open issue where the mention may get work
- **THEN** triage judges the mention before anything holds it, gives it no work, and the Igor answers it

#### Scenario: Under a refused-command condition a mention is held only after triage gives it work

- **WHEN** a condition about a refused command stops the role, and someone with write access
  mentions the Igor on an open issue in the role's lane that nobody else holds and that has no work
  in flight, so that triage's verdict decides whether the mention gets work
- **THEN** the mentions source hands the mention on, and triage, which this requirement runs for
  the mention even though the role is stopped, judges it before anything holds it
- **AND** only where triage gives the mention work is it held back, and the pause reply posted;
  otherwise it is answered

#### Scenario: A mention held under a condition on the role's work keeps its verdict

- **WHEN** triage gives a mention a pickup while a condition on what the role may do as work stops the
  role, so the mention is held, and a later cycle hands it on again while the condition holds
- **THEN** it keeps its earlier verdict, from the execution log, no model call triages it again,
  and it stays held with no second pause reply

### Requirement: When a condition on the role's work gives no pause reply

Where *A condition on the role's work holds no mention before triage* has a mention
held, the mention SHALL get no pause reply in two cases: `conversation_share` is 0, so the role answers no
mention; or, after the condition opened, the mention already got the reply that it waits for the share. This is an exception to *A
held mention is told why it waits, once for each cause*.

#### Scenario: A role whose conversation share is 0 sends no pause reply when its work is held

- **WHEN** a role's `conversation_share` is 0, a condition on what it may do as work stops it, and
  someone with write access asks the Igor to work an open issue, and triage gives the mention a pickup
- **THEN** the mention is held with its verdict and gets no pause reply

#### Scenario: A mention told it waits for the share gets no pause reply too

- **WHEN** a condition on what the role may do as work stops it, the Igor then replies to a
  mention, which triage has not judged, that it waits for the share, and once the share has room triage gives
  the mention a pickup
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
Igor SHALL open an issue in the mention's repository, through `surface-adapter`'s *A tracker adapter opens an issue*, unless
the execution log records one filed for the mention. Filing the issue SHALL NOT start work on it.

#### Scenario: Asked to file an issue by someone with write access

- **WHEN** the role claims on GitHub, and someone with write access mentions an Igor on an open
  pull request the Igor authored for an issue, and asks for an issue
- **THEN** the Igor opens one in the pull request's repository, naming what was asked, where, and by
  whom
- **AND** it does not begin the work

#### Scenario: An issue already filed for the mention

- **WHEN** an Igor reads a mention asking for an issue, and the execution log records an issue
  filed for it
- **THEN** the Igor files no second issue

### Requirement: A filed issue holds the request and only links to what it concerns

An issue filed for a mention SHALL hold triage's title, the mention's words, the mention's link and
who asked. It SHALL link the issue or pull request the mention is on and, for the Igor's pull
request, the issue that pull request is for. The body of the filed issue SHALL hold no text
of that issue or pull request but the mention's words. The title MAY draw on that text.

#### Scenario: A filed issue's body copies only the mention's words

- **WHEN** someone with write access, on the Igor's pull request, asks the Igor to file an issue
- **THEN** the body of the issue filed carries the mention's words and links to the pull request and the issue it is for, and no other text or comment of either

#### Scenario: A filing's title says what the thread suggested

- **WHEN** a stranger suggests on the Igor's pull request that a flaky test be fixed, and someone with write
  access asks the Igor there to file an issue for that suggestion
- **THEN** the issue filed has the title triage gave it, which names the flaky test
- **AND** its body holds none of the suggestion's words, only the link to the pull request where they are

### Requirement: Filing an issue for a mention needs the `issue` action

Triage SHALL give no filing verdict for a role whose `allow` lacks `issue`, so the role files no
issue for a mention. Such a role's answer-only workers SHALL be told that the role may not file
issues, so that an answer to a request for one says so.

#### Scenario: A role without the action files no issue

- **WHEN** a role whose `allow` lacks `issue` is asked by someone with write access to file an
  issue
- **THEN** the Igor files nothing, and answers that its role may not file issues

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

### Requirement: A question's number is used once on an artifact

An Igor SHALL number each new question on an artifact higher than every question it has recorded for
that artifact and every numbered question in the artifact's description, so that a choice such as `2b`
names one question.

#### Scenario: A later run's question takes the next number

- **WHEN** a run asked question 1 on the Igor's pull request, a later run rewrote the pull request's
  description without that question, and the later run asks a question of its own
- **THEN** the new question is question 2
- **AND** a reply writing `1b` names an option of the first question

#### Scenario: A number that only the description holds is not reused

- **WHEN** the last question the Igor's records hold for its pull request is question 2, a person has written a
  question numbered 4 into the description, and a run asks a new question
- **THEN** the new question is question 5

### Requirement: A filing records its intent before it files

Each time before it calls `createIssue`, a filing SHALL record a new intent: the mention, the
repository, the title, a new random identifier that the issue's body carries, and two
times: that of the last change to the mention's text that triage had read, and that of the read of the
mention's item in the cycle that gave the filing verdict, since only a later stop counts. Once the issue is open, and before replying, it
SHALL record the issue's URL.

#### Scenario: A filing cut off before its reply files nothing twice

- **WHEN** a filing opens an issue for a mention and records its URL, and its process stops before
  it replies
- **THEN** the next cycle finds the issue by that record, files nothing, and replies with its link

### Requirement: A filing looks for an issue it may already have opened

Where a filing finds an intent with no URL record, or its `createIssue` call fails, it SHALL wait
until 60 seconds past the intent's time plus `createIssue`'s timeout, then list, never search, the
issues the Igor's App opened in the intent's repository from 150 seconds before the intent, by
GitHub's clock. Where one carries the identifier, the filing SHALL record its URL and open no other.
Where none does, it SHALL open one, or, if its call just
failed, follow *A filing that fails says so*.

#### Scenario: A filing cut off before the URL record files nothing twice

- **WHEN** a filing records its intent and opens an issue, and its process stops before recording
  the issue's URL
- **THEN** the next cycle goes on with the filing without triage, finds the issue among those the App
  opened, records its URL, files nothing, and replies with its link

#### Scenario: A filing call that times out after opening the issue files nothing twice

- **WHEN** a filing's `createIssue` call times out, but GitHub opened the issue
- **THEN** the filing, listing a minute after the call's timeout, finds the issue, records its URL,
  and replies with its link, and posts no reply that it could not file

#### Scenario: A filing whose listing fails leaves the rest to a later cycle

- **WHEN** a filing finds an intent with no URL record, and its listing of the App's issues fails
- **THEN** it files and posts nothing, and a later cycle lists again

#### Scenario: A filing finds an earlier issue by listing, never by search

- **WHEN** a filing finds an intent with no URL record
- **THEN** it lists the issues the App opened in the intent's repository and makes no search call

### Requirement: A lost state branch may cost a second issue

Where a process stopped after it opened a mention's issue and before it replied, and the filing's
records are lost with the state branch, a later cycle MAY file a second issue for the mention, and nothing
SHALL be built to prevent or detect that duplicate. This is an exception to `work-discovery`'s *State is a cache and
correctness never depends on it*, under which losing state costs only repeated API calls and
triage.

#### Scenario: A lost state branch may cost a second issue

- **WHEN** a process files an issue for a mention and stops before it replies, and the state branch,
  with the filing's records, is lost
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

### Requirement: An unfinished filing is finished, not triaged again

Where a mention is neither answered nor marked unanswerable, and its latest intent has no URL record,
the process SHALL go on with the filing, without triage, at the next cycle that takes the mention down
the held or handed-on path (*Each cycle takes a mention down one path*). If the listing finds no issue
with the intent's identifier, the filing SHALL open one under the intent's title, unless *An
unfinished filing that cannot go on is triaged again* applies.

#### Scenario: A filing taken up again records a new intent

- **WHEN** a filing's process stops before `createIssue` opens an issue, and a later cycle's listing
  finds none
- **THEN** the filing records a new intent with a new identifier before it calls `createIssue`, so
  that a listing after that call waits from the new intent's time

#### Scenario: An unfinished filing waits while the store's visibility cannot be read

- **WHEN** a filing is unfinished, and the cycle's read of the lore store's visibility fails, so the
  cycle leaves every mention untouched
- **THEN** that cycle files, records and posts nothing for the mention, and a later one goes on

### Requirement: An unfinished filing that cannot go on is triaged again

A filing whose listing finds no issue cannot go on in three cases: the mention's text was changed after
triage read it; the intent has no title, because `visibility-guard` left it out of a public state branch; or the
role's `allow` no longer has `issue`. The filing SHALL then open no issue and SHALL NOT be taken up
again, and the mention SHALL be triaged as one with no verdict.

#### Scenario: A mention edited while its filing was cut off is triaged again

- **WHEN** a filing's process stops before `createIssue` opens an issue, the mention's author then
  edits the mention to ask for a different issue, and a later cycle's listing finds no issue with the
  intent's identifier
- **THEN** triage judges the mention's new text, and where it gives a filing, the issue is filed with
  the new title and the new words

#### Scenario: An edit after the issue was filed changes nothing

- **WHEN** a filing's process stops after `createIssue` opened the issue, and the mention's author then
  edits the mention
- **THEN** a later cycle's listing finds the issue, no second one is filed, and the reply links it

#### Scenario: An intent written without its content gets a title from triage

- **WHEN** `visibility-guard` had an intent record written without its title, the process stopped
  before recording the issue's URL, and the listing finds no issue carrying the intent's identifier
- **THEN** the mention is triaged again, and where triage gives a filing, the issue is filed with the
  title it gives

#### Scenario: A role that lost the `issue` action files nothing unfinished

- **WHEN** a filing's process stops before `createIssue` opens an issue, `issue` is then taken out of the
  role's `allow`, and a later cycle's listing finds no issue with the intent's identifier
- **THEN** no issue is opened, triage gives no filing verdict, and the mention is answered that the
  role may not file issues

### Requirement: A stop before the issue is opened prevents the filing

Just before calling `createIssue`, and before replying that it could not file, a filing SHALL check
the mention's item for a stop aimed at its Igor. Only a stop made since triage read the item, at the
time the intent holds, SHALL count. On a stop the filing SHALL file and post nothing, and mark the
mention unanswerable, whatever *How a run doing work ends* gives a run. If the item cannot be read,
the filing SHALL end, for a later cycle to finish.

#### Scenario: A stop said before the issue is opened

- **WHEN** someone stops the Igor on the mention's item after triage's verdict named a filing and
  before the filing calls `createIssue`
- **THEN** nothing is filed or posted, and no later cycle files for the mention

#### Scenario: A stop said while a failed filing lists

- **WHEN** a filing's `createIssue` call fails, and someone stops the Igor on the mention's item before
  the filing has listed the App's issues and found none
- **THEN** no reply that it could not file is posted, and no later cycle files for the mention

#### Scenario: A new process knows which stop counts

- **WHEN** a process takes up a filing that an earlier process left unfinished, and a stop on the
  mention's item was said after the item read whose time the intent holds
- **THEN** it opens no issue and posts nothing

#### Scenario: A failed read for a stop leaves the filing to a later cycle

- **WHEN** a filing's read of the mention's item for a stop fails, just before it would call
  `createIssue`
- **THEN** it opens no issue and posts nothing, and a later cycle goes on with the filing

### Requirement: Taking the Igor's label off stops a filing

Where anyone but the Igor takes the Igor's label off the mention's item after triage read the item, and
before the issue is opened, the filing SHALL count that as a stop aimed at its Igor, though no run is at work. The removal SHALL put none of the item's other mentions
on hold. This is an exception to `work-claiming`'s *On GitHub, a label removed by anyone but the Igor is a stop*,
which counts only a removal while a run of the Igor is at work.

#### Scenario: A label taken off during a filing stops it

- **WHEN** a person put the Igor's label on the mention's item, no run has claimed the item yet, and the
  person takes the label off again after triage's
  verdict named a filing and before the filing calls `createIssue`
- **THEN** nothing is filed or posted, and no later cycle files for the mention
- **AND** the Igor still answers the item's other mentions, since the removal is a stop for the filing alone

### Requirement: A filed issue's link is posted once, despite a stop

Once an issue's URL is recorded, the filing SHALL reply to the mention with the issue's link, in a
fixed text. Where no reply then answers the mention and it is not marked unanswerable, the next cycle
that takes it down the held or handed-on path SHALL post that reply. A stop said after
the issue was opened SHALL NOT hold it back, an exception to *A stop is read as a stop, never as a
request*, because it reports what was done before the stop.

#### Scenario: A mention whose issue was opened before a stop still gets the link

- **WHEN** a filing's `createIssue` call has opened the issue, and someone then stops the Igor on the
  mention's item
- **THEN** the reply with the issue's link is still posted, by the filing or by a later cycle

### Requirement: A filing that fails says so

Where a filing's reply cannot be posted, or its `createIssue` call fails and its listing finds no issue,
the table of *How a run doing work ends* SHALL apply as to a run, and the execution log SHALL hold the
filing's failed tries. Where the mention
waits, a later cycle SHALL go on with the filing. A reply with no issue opened SHALL link the mention, say that the Igor could not file one, name the blocker only by its kind, and invite the
person to mention the Igor again once the blocker is fixed.

#### Scenario: A filing that cannot open the issue says so

- **WHEN** a filing's `createIssue` call is refused because issues are turned off in the repository
- **THEN** the filing replies, linking the mention, that it could not file the issue and that the
  person may mention the Igor again once the blocker is fixed
- **AND** no later cycle files for the mention

#### Scenario: A filing's failure reply names only the kind of blocker

- **WHEN** GitHub refuses a filing's `createIssue` call because issues are turned off in the repository,
  with an error message that names the call it refused
- **THEN** the filing's reply says what kind of problem stopped it, and does not quote GitHub's message

#### Scenario: A filing whose reply fails ends the wait

- **WHEN** a filing opens the issue and its reply fails because the repository was archived since the
  mention
- **THEN** the mention is marked unanswerable, the next cycle's report names it, and no later cycle
  posts the link

#### Scenario: A filing whose App credential is refused waits

- **WHEN** a filing's `createIssue` call is refused because GitHub refuses the Igor's App credential
- **THEN** the filing's listing is refused too, and the filing ends, posting nothing and recording no
  failed try
- **AND** once GitHub accepts the credential again, a cycle finishes the filing

#### Scenario: A filing that a fault ends is tried again

- **WHEN** GitHub refuses the first `createIssue` call for a mention with a refusal that has a cure key,
  and the filing's listing finds no issue
- **THEN** the filing posts nothing and records a failed try, and the mention waits
- **AND** a later cycle goes on with the filing

#### Scenario: A filing's third failed try ends the wait

- **WHEN** two failed tries are recorded for a mention, GitHub then refuses the filing's `createIssue`
  call with a refusal that has a cure key, and the filing's listing finds no issue
- **THEN** the filing replies, linking the mention, that it could not file the issue and that the person
  may mention the Igor again once the blocker is fixed
- **AND** no later cycle files for the mention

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
