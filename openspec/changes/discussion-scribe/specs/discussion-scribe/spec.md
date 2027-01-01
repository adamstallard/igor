## Purpose

Let a team brainstorm and decide together in a shared discussion while the scribe keeps the record.
The scribe is an Igor, an AI teammate with one configured role. It summarises the discussion,
writes each decision into a repository, answers from that record, and suggests the work a decision
calls for. It files a piece of work once a person with authority confirms that work.

## ADDED Requirements

### Requirement: A discussion has a home repository, which decides who has authority in it

A scribe is an Igor whose role watches a discussion: a channel or document where people talk.
Each discussion SHALL have a home repository, which the role configures and which holds the
discussion's index. A person SHALL have authority in the discussion when
`directed-interaction`'s authority rule grants them authority over that home repository.

#### Scenario: Authority in a discussion is authority over its home repository

- **WHEN** a person has write access to a discussion's home repository and asks the scribe for
  a summary
- **THEN** the scribe treats them as having authority in the discussion

### Requirement: Authority off the code host is read through a mapped account

On a surface that is not the code host, the scribe SHALL find the person's code-host account
through a configured mapping from surface accounts to code-host logins. The mapping SHALL be keyed
by the surface's permanent account id, such as the numeric Discord user id, and never by a name,
because a person can change their name.

#### Scenario: A name taken over from someone else gives no authority

- **WHEN** a Discord user takes the display name of a person whose account id is mapped
- **THEN** the scribe treats them as having no authority

#### Scenario: A person with no mapping

- **WHEN** a person whose surface account maps to no code-host account asks the scribe for a
  summary
- **THEN** the scribe treats them as having no authority

### Requirement: A scribe summarises a discussion at intervals or when asked

The scribe SHALL summarise the discussion at intervals, and when a person with authority asks.
A request brings the next scheduled summary forward, so none is posted at that summary's original
time, and later summaries keep their schedule. Until that original time has passed, another
request from a person with authority SHALL bring no further summary forward, and SHALL be answered
with a link to the latest summary.

#### Scenario: A person with authority asks for a summary

- **WHEN** a person with authority asks the scribe for a summary
- **THEN** it summarises the discussion so far, budget permitting, as its next scheduled
  summary would

#### Scenario: A summary brought forward replaces the scheduled one

- **WHEN** summaries are due at 09:00 each day, and a person with authority asks for one at 15:00
  on Monday
- **THEN** the scribe posts it on Monday, posts none at 09:00 on Tuesday, and posts the next at
  09:00 on Wednesday

#### Scenario: A second request before the original time

- **WHEN** a summary was brought forward, and a person with authority asks for another before the
  time that summary was first scheduled for
- **THEN** the scribe posts no summary, and answers with a link to the latest one

#### Scenario: A person without authority asks for a summary

- **WHEN** a person without authority asks the scribe for a summary
- **THEN** no summary is posted on account of the request

### Requirement: An interval with nothing new gets no summary

The scribe SHALL post no scheduled summary when no person has posted in the discussion since its
last one.

#### Scenario: A silent discussion

- **WHEN** a scheduled summary is due and no person has posted since the last summary
- **THEN** the scribe posts nothing and spends no model usage on a summary

### Requirement: A role sets how often its scribe summarises

A role file MAY set `summary_hours`, the hours from one scheduled summary to the next, as a number
above 0. Any other value SHALL be refused at load, naming it. Where neither the role file nor a
base it extends sets it, 24 SHALL apply. It merges by override under `role-config`'s *Merge
semantics differ by field kind*, so the role file's value replaces a base's.

#### Scenario: No interval is set

- **WHEN** neither the scribe's role file nor any base it extends sets `summary_hours`
- **THEN** a scheduled summary is due every 24 hours

#### Scenario: A role sets its own interval

- **WHEN** the organization's base sets `summary_hours: 24` and the scribe's role sets
  `summary_hours: 4`
- **THEN** a scheduled summary is due every 4 hours

#### Scenario: An interval of 0 is refused

- **WHEN** a role sets `summary_hours: 0`
- **THEN** the role is refused at load, naming the value

### Requirement: The scribe posts nothing for a message not addressed to it

The scribe SHALL NOT post in response to an individual message that does not address it. It
posts in the discussion only its summaries, its answers to people who address it, and the
questions, suggestions and notices other requirements here call for.

#### Scenario: A busy discussion is summarised, not answered message by message

- **WHEN** many messages arrive in a watched discussion between two summaries
- **THEN** the scribe posts nothing in response to them individually
- **AND** its next summary covers them

### Requirement: On Discord a message addresses the scribe by mention or reply

On Discord, a message SHALL address the scribe only when it mentions the scribe's bot account or is
made with Discord's reply feature to a message the scribe posted. Where a rule asks whether a
message mentions the scribe, such a reply SHALL count, except under *Anyone in the discussion can
stop the scribe*, which has a rule of its own for a reply.

#### Scenario: The scribe's name with no mention

- **WHEN** a person writes "the scribe should note this" in the channel, with no mention of its bot
  account, and not as a reply to a message the scribe posted
- **THEN** the message does not address the scribe, which posts nothing in response

### Requirement: Summaries draw on the role's `budget_share`

The scribe's summaries SHALL draw on its role's budget, which `budget_share` caps under
`seat-budget`, and SHALL stop when that budget is spent. A summary's spend SHALL NOT count toward
`conversation_share`, the part of the role's budget that `directed-interaction` lets answers use,
because a summary answers nobody.

#### Scenario: Budget spent

- **WHEN** the scribe's role has spent what `budget_share` lets it spend on every seat it may use
- **THEN** the scribe posts no further summary until one of those seats has room for the role again

#### Scenario: A summary does not count toward the share for answers

- **WHEN** the scribe spends model usage to read a discussion and write its summary
- **THEN** that usage counts toward the role's `budget_share`
- **AND** it does not count toward `conversation_share`

### Requirement: A summary is the scribe's own work and answers nobody

A summary is the scribe's own work, posted on its schedule, and SHALL answer nobody. Where a
request brought it forward, posting it SHALL settle that request, and the scribe owes no other
reply. Three `directed-interaction` rules therefore apply to the scribe's answers and not to its
summaries: *A mention the role would not handle is ignored*, *A run a mention starts ends with a
reply* and *A mention narrows what an Igor may do*.

#### Scenario: A summary brought forward is still scheduled work

- **WHEN** a person with authority mentions the scribe to ask for a summary, and it posts the
  next scheduled summary early
- **THEN** the rule that a mention narrows what an Igor may do does not limit that summary
- **AND** the scribe posts no separate reply to the request

### Requirement: A summary says what it could not read

A summary SHALL say which messages it could not read, where the surface withheld their content.
Where the scribe cannot tell whether content was withheld, the summary SHALL say that some
content may be missing, and SHALL NOT say that every message was read.

#### Scenario: Unreadable messages are named

- **WHEN** the surface withholds the content of some messages from the scribe
- **THEN** the summary says those messages were not read

#### Scenario: Withheld content cannot be told apart

- **WHEN** the surface returns empty messages and the scribe cannot tell whether their content
  was withheld
- **THEN** the summary says that some content may be missing

### Requirement: A discussion's record lives in a repository, never only in chat

Everything the scribe records SHALL be written to files in a repository. A summary the scribe
posts in the discussion SHALL link the index it updated. 

#### Scenario: A summary updates the record

- **WHEN** the scribe summarises a discussion in which something was decided or a question was
  raised
- **THEN** the discussion's index is updated in its home repository
- **AND** the summary posted in the discussion links the index

### Requirement: The scribe writes only what its role's `allow` lists

The scribe SHALL write a record, whether a decision's MADR (Markdown Architectural Decision Record)
or an index, only where its role's `allow` has `record`. It SHALL post in the discussion only where
`allow` has `post`, and pin a message only where it has `pin`. In a discussion, `post` SHALL stand
for `comment` wherever `directed-interaction` asks for `comment`.

#### Scenario: A role that may not write records

- **WHEN** the `allow` of the scribe's role lacks `record`
- **THEN** the scribe writes no MADR and pushes no index, and records
  the refusal, naming `record`, as `task-execution`'s *Only reversible artifacts are produced*
  records any action outside a role's allow list

#### Scenario: A role that may not post or pin

- **WHEN** the `allow` of the scribe's role lacks `post`, or lacks `pin`
- **THEN** the scribe does not post, or does not pin
- **AND** it records the refusal, naming the action its role lacks, as `task-execution`'s *Only
  reversible artifacts are produced* records any action outside a role's allow list

#### Scenario: A role that may post and not write records

- **WHEN** a summary is due, and the `allow` of the scribe's role has `post` and lacks `record`
- **THEN** the scribe posts no summary, because a summary links the index it updated

#### Scenario: A role with no `comment` answers in its discussion

- **WHEN** a person with authority asks the scribe a question in the discussion, and the `allow` of
  its role has `post` and lacks `comment`
- **THEN** the scribe answers there

### Requirement: Each discussion has one index, kept as a file and linked from the discussion

The scribe SHALL keep one index per discussion, as a file in the discussion's home repository. The
file SHALL be `discussions/<surface>-<discussion id>.md` on the branch `igor-discussions`, which
holds nothing but indexes. The scribe SHALL push to that branch directly, with no pull request,
so that the index a summary links is current when the summary is posted.
Where the surface allows pinning, the scribe SHALL pin a link to the index in the discussion.

#### Scenario: An update to the index needs no pull request

- **WHEN** the scribe updates a discussion's index
- **THEN** it commits the file to `igor-discussions` in the home repository and pushes it
- **AND** it opens no pull request and writes nothing to the default branch

#### Scenario: Someone joining finds the record

- **WHEN** a person joins a discussion on a surface that allows pinning
- **THEN** the pinned link leads to the index

#### Scenario: A surface without pinning

- **WHEN** the surface does not allow pinning
- **THEN** the index is reached through the link in the latest summary

### Requirement: An index lists decisions, open questions and dispatched work

A discussion's index SHALL list:

- each decision, in one line giving its MADR's status and linking that MADR, the file that
  records the decision, wherever it lives. Until the MADR's pull request merges, the line links the
  pull request instead;
- each open question, with the person who owns it, or a note that nobody owns it yet;
- each issue or OpenSpec change dispatched, with its link.

The index SHALL NOT restate a decision's reasoning, which belongs to its MADR.

#### Scenario: A new decision appears in the index

- **WHEN** a decision's MADR is drafted
- **THEN** the index gains a line for it linking the MADR and showing its status, `proposed`
- **AND** that line does not restate the decision's reasoning

#### Scenario: A MADR whose pull request has not merged

- **WHEN** the index gains a line for a MADR whose pull request is open
- **THEN** the line links the pull request
- **AND** once the pull request has merged, a link to the file replaces that link

#### Scenario: An open question has an owner or says it has none

- **WHEN** the scribe records an open question
- **THEN** the index names the person who owns it, or says that nobody owns it yet

#### Scenario: A decision recorded in another repository

- **WHEN** a discussion's decision is recorded in a repository other than its home repository
- **THEN** the index line links the MADR in that other repository

### Requirement: Each decision has a MADR of its own

Each decision SHALL be recorded in its own MADR (Markdown Architectural Decision Record), a
numbered file such as `docs/decisions/NNNN-title.md`. A MADR SHALL hold:

- a status: `proposed`, `accepted`, or superseded once a reversal of it is accepted;
- the context the decision was made in;
- the options considered, including any rejected alternative and why it was rejected;
- the outcome and its consequences;
- links to the discussion and to whatever was dispatched from it.

#### Scenario: A drafted decision is proposed, with every part

- **WHEN** the scribe records a decision the discussion reached
- **THEN** its MADR has status `proposed`
- **AND** it holds the context, the options with any rejected alternative and why, the outcome,
  the consequences, and a link to the discussion

### Requirement: A MADR is accepted only on approval

The scribe SHALL write a MADR as `proposed`. It SHALL mark the MADR `accepted` only when a person
with authority over the repository holding the MADR, under `directed-interaction`'s rule,
approves it, and SHALL record everyone with that authority who approves it.

#### Scenario: Approval accepts a decision

- **WHEN** a person with authority over the repository holding a `proposed` MADR approves it
- **THEN** its status becomes `accepted`
- **AND** the MADR names who approved

#### Scenario: Approval from someone without authority accepts nothing

- **WHEN** a person without authority over that repository approves a `proposed` MADR
- **THEN** its status stays `proposed`

#### Scenario: A second person approves

- **WHEN** a MADR is `accepted`, and a second person with authority names the approving option of
  the scribe's question about it
- **THEN** the MADR stays `accepted`, and names both people, the first approver first

### Requirement: An approval counts only for the MADR as it was when asked about

An approval SHALL count only while the MADR is as it was when the scribe asked about it, so that a
person approves the text they were shown. As an exception, a change the scribe itself makes to the
MADR's status, approvers or links SHALL void no approval and no open question. Where someone
approves a `proposed` MADR that has changed since, the scribe SHALL ask again about the changed
text.

#### Scenario: A MADR changed after its question

- **WHEN** someone pushes a change to a `proposed` MADR after the scribe's question about it, and a
  person with authority then names the option that approves it
- **THEN** the MADR stays `proposed`, and the scribe asks again about the changed text

### Requirement: A MADR reaches its repository by pull request

The scribe SHALL open a pull request for each MADR it drafts, in the repository that holds the
MADR. It SHALL make a later change to the MADR on that pull request while it is open. Once that
pull request has merged or been closed, the scribe SHALL open a new one for the change. Where a
pull request was closed without merging, the MADR's line in the discussion's index SHALL say that.

#### Scenario: A drafted MADR gets a pull request

- **WHEN** the scribe drafts a MADR
- **THEN** it opens a pull request adding the file, and writes nothing to the default branch

#### Scenario: A MADR is accepted after its file has merged

- **WHEN** a person with authority approves a `proposed` MADR whose pull request has merged
- **THEN** the scribe opens a new pull request that changes the MADR's status to `accepted`

#### Scenario: An accepted MADR's pull request is closed unmerged

- **WHEN** a person closes the pull request of an `accepted` MADR without merging it
- **THEN** the MADR stays `accepted`, and the scribe opens no new pull request until the MADR next
  changes
- **AND** the index line says that the pull request was closed without merging

### Requirement: Merging a MADR's pull request accepts nothing

An approval that *A MADR is accepted only on approval* counts SHALL make a MADR `accepted` at once,
whether or not a pull request holding it has merged. Merging a pull request SHALL never count as an
approval, because it only delivers the file.

#### Scenario: A pull request merged with no approval

- **WHEN** a person merges the pull request of a `proposed` MADR that nobody has approved in the
  discussion
- **THEN** the MADR stays `proposed`

#### Scenario: An approval before the merge

- **WHEN** a person with authority approves a MADR whose pull request is still open
- **THEN** the MADR is `accepted`, and the scribe changes its status on that pull request

### Requirement: On Discord the scribe asks for approval as a numbered question

On Discord, the scribe SHALL post a numbered question with lettered options whenever it needs a
person to approve a MADR or to confirm that suggested work may be filed. A
question about a MADR SHALL link the commit that holds the text it asks about. The scribe SHALL
record the question and its options when it posts them. It SHALL never use a question's number again
in the same discussion; if its record is lost, it SHALL read the used numbers from its own posts.

#### Scenario: A drafted decision is put to the discussion

- **WHEN** the scribe drafts a MADR from a discussion on Discord
- **THEN** it posts a numbered question asking whether to accept the MADR, with a lettered option
  that approves it
- **AND** it holds a record of that question and its options

#### Scenario: A question's number is not used again

- **WHEN** the scribe posts a question in a channel where it has already posted question 2, answered
  or not
- **THEN** the new question has a number other than 2

### Requirement: A post too long for one Discord message is posted in parts

Where a post exceeds Discord's limit for one message, the scribe SHALL post it as several messages.
A question SHALL include the full text of any work it asks to file, and offer its options in the
last part. No option SHALL count until every part is posted. Where a part of a question cannot be
posted, the scribe SHALL say that the question is void, and ask it again under a new number.

#### Scenario: A long issue is shown in full

- **WHEN** the scribe suggests an issue whose body is longer than one Discord message can hold
- **THEN** it posts the whole body across several messages, and the last one offers the options

#### Scenario: A part fails to post

- **WHEN** the second of question 4's three parts cannot be posted, and a person with authority
  replies `4b` to the first part
- **THEN** nothing is accepted and nothing is filed
- **AND** the scribe says that question 4 is void, and asks it again as question 5

#### Scenario: A long summary

- **WHEN** a summary is longer than one Discord message can hold
- **THEN** the scribe posts all of it, across several messages

### Requirement: On Discord a person approves by a reply naming an option

On Discord, a person SHALL approve a MADR or confirm suggested work only by a *choice*: a message
addressed to the scribe that names an option of one of its questions, such as `2b`. The scribe SHALL
match it against the options it recorded, and never against the question's text on Discord, which
can be edited. A choice SHALL count only when its author is no bot and has the authority that the
approval or the confirmation takes.

#### Scenario: A reply names the approving option

- **WHEN** the scribe's question 2 offers option b, which accepts a MADR, and a person with
  authority over the repository holding that MADR replies `2b`
- **THEN** the MADR's status becomes `accepted`

#### Scenario: A reply that names no option approves nothing

- **WHEN** a person with authority replies "sounds good" to the scribe's question
- **THEN** nothing is accepted and nothing is filed

#### Scenario: An option the scribe did not record approves nothing

- **WHEN** a reply names an option the scribe has no record of, though the question's text on
  Discord shows it
- **THEN** nothing is accepted and nothing is filed

#### Scenario: A message that is not addressed to the scribe

- **WHEN** a person with authority posts `2b` in the channel, neither replying to the scribe's
  message nor mentioning the scribe
- **THEN** nothing is accepted and nothing is filed

### Requirement: A choice is not a mention

A choice SHALL NOT be a mention under `directed-interaction`, whose requirements on mentions, on
triage and on `conversation_share` SHALL NOT apply to it. So the scribe acts on it without triage,
because the person has already approved the exact text, and even where `conversation_share` is 0 or
spent, because matching a choice calls no model. Whatever else the message says SHALL still be read
as a mention.

#### Scenario: A confirmation in a channel files work

- **WHEN** a person with authority chooses the option that files a suggested issue
- **THEN** the scribe files the issue without asking triage

#### Scenario: Approving where answers are turned off

- **WHEN** the scribe's role has a `conversation_share` of 0, and a person with authority chooses
  the option that accepts a MADR
- **THEN** the MADR's status becomes `accepted`

#### Scenario: A choice with a question beside it

- **WHEN** a person with authority replies "2b, and why did we drop Redis?"
- **THEN** the scribe carries out option b of question 2
- **AND** it handles the question about Redis as a mention

### Requirement: Each choice is recorded, and each option carried out once

The scribe SHALL record each choice in the execution log before acting on it. Where it cannot act at
once, it SHALL act later: after a crash, once a stop lifts, or once a failed read of the author's
access succeeds. It SHALL carry out an option once, however many people choose it, and answer a
later choice of it with what was done. A message that names options of several questions SHALL be a
choice of each. One that names two options of the same question SHALL choose neither.

#### Scenario: One message confirms two issues

- **WHEN** a person with authority replies `2b, 3a`, and each option files a suggested issue
- **THEN** the scribe files both issues

#### Scenario: Two people choose the same option

- **WHEN** two people with authority each reply `2b`, which files a suggested issue
- **THEN** the scribe files the issue once, and answers the later reply with the issue's link

#### Scenario: A crash after an approval

- **WHEN** the scribe records a choice that accepts a MADR, and its process stops before the MADR's
  status changes
- **THEN** the next run changes the status to `accepted`

#### Scenario: Two options of one question

- **WHEN** a person with authority replies `2a, 2b`
- **THEN** the scribe carries out neither, and asks which one the person means

#### Scenario: A choice in a message that is also a stop

- **WHEN** a person with authority posts "@scribe 2b, and stop asking about Redis"
- **THEN** the scribe stops, and carries out option b of question 2 once the stop lifts

#### Scenario: The author's access cannot be read

- **WHEN** a person chooses an option, and the read of that person's access fails
- **THEN** nothing is accepted or filed, and the scribe reads the access again on a later cycle

### Requirement: Filed work is matched to its choice, not to its message

Before it files work for a choice, the scribe SHALL record an intent, as `directed-interaction`'s
*A filing records its intent before it files* describes, and put the intent's identifier in the body
of the issue or pull request. It SHALL look for work it already filed by that identifier, not by the
message's link, since one message can confirm two issues. This is an exception to `work-claiming`'s
*Before making an issue from chat, an Igor looks for one that links the message*.

#### Scenario: A crash between two issues one message confirmed

- **WHEN** a person replies `2b, 3a`, each filing an issue, and the scribe's process stops after it
  files the first
- **THEN** the next run files the second, and no second copy of the first

#### Scenario: A crash after opening an OpenSpec change

- **WHEN** the scribe opens the pull request of a confirmed OpenSpec change, and its process stops
  before it records the pull request's URL
- **THEN** the next run finds that pull request by the intent's identifier in its body, and opens no
  second one

### Requirement: Off Discord nothing is accepted or filed

In a discussion on any surface but Discord, the scribe SHALL mark no MADR `accepted` and file no
work, because only on Discord is it settled how a person approves or
confirms. This narrows *A MADR
is accepted only on approval*.

#### Scenario: An approval in a Slack channel

- **WHEN** a person with authority writes in a Slack discussion that they approve a `proposed` MADR
- **THEN** the MADR stays `proposed`

#### Scenario: A confirmation in a Slack channel

- **WHEN** a person with authority writes in a Slack discussion that a suggested issue may be filed
- **THEN** nothing is filed

### Requirement: A reversal takes effect only once accepted

A decision that reverses an accepted one SHALL be a new MADR. Once that new MADR is accepted, the
earlier MADR's status SHALL become `superseded by` the new one's number, linking the new MADR,
since each repository numbers its MADRs separately. *A more visible MADR is superseded with no link*
sets the one exception.

#### Scenario: A reversal supersedes only once accepted

- **WHEN** a discussion reverses an accepted decision
- **THEN** the scribe drafts a new MADR for the reversal, and the earlier MADR stays `accepted`
- **AND** once the new MADR is accepted, the earlier one's status is `superseded by` its number,
  linking it

### Requirement: A more visible MADR is superseded with no link

Where the earlier MADR is in a repository more visible than the one holding the MADR that reverses
it, the earlier one's status SHALL become `superseded` alone. Neither that MADR nor the pull
request that changes its status SHALL link the new one, give its number or say what it decides. The
new MADR SHALL link the earlier one.

#### Scenario: A private discussion reverses a public decision

- **WHEN** a MADR in a private home repository, reversing an accepted MADR in a public repository,
  is accepted
- **THEN** the public MADR's status is `superseded`
- **AND** nothing in the public repository links the new MADR, gives its number or says what it
  decides
- **AND** the new MADR links the public one

### Requirement: Accepting a reversal takes authority over both repositories

Where a new MADR reverses one held in another repository, the scribe SHALL mark the new one
`accepted` only when the person approving it has authority over both repositories, because
accepting it also changes the earlier one's status. This narrows *A MADR is accepted only on
approval*.

#### Scenario: A reversal approved with authority over one repository only

- **WHEN** a MADR in the lore repository reverses an accepted MADR in another repository, and a
  person with write access only to the lore repository approves it
- **THEN** the new MADR stays `proposed` and the earlier one stays `accepted`

### Requirement: A record lives in the repository its decision concerns

The scribe SHALL write a decision's MADR in the repository the decision concerns. A decision
concerning several repositories SHALL be recorded in the team's lore repository, which
`docs/architecture.md` §6.7 makes the home of everything specific to the team. A decision
concerning no repository SHALL be recorded in the discussion's home repository. *A MADR stays home
where another repository's readers may differ* sets the exception.

#### Scenario: A decision about one repository

- **WHEN** a public discussion decides something about one public repository
- **THEN** the MADR is written in that repository

#### Scenario: A decision across repositories

- **WHEN** a private discussion decides something affecting two repositories
- **THEN** the MADR is written in the team's lore repository

#### Scenario: A decision about no repository

- **WHEN** a discussion names who leads the team's next meeting, which concerns no repository at
  all
- **THEN** the MADR is written in the discussion's home repository

### Requirement: A MADR stays home where another repository's readers may differ

The scribe SHALL put a new MADR outside the discussion's home repository only in two cases: the
discussion is public and so is the other repository, or the discussion is not public and the other
repository is the team's lore repository. In every other case, and where it
cannot read that repository's visibility or cannot write to it, it SHALL write the MADR in the home
repository, naming
each repository the decision concerns.

#### Scenario: A private discussion's decision concerns another private repository

- **WHEN** a discussion with a private home repository decides something about another private
  repository
- **THEN** the MADR is written in the home repository, naming the other one, because the scribe
  cannot tell whether the two have the same readers

#### Scenario: A private discussion's decision concerns a public repository

- **WHEN** a decision in a discussion with a private home repository concerns a public repository
- **THEN** no MADR is written in that public repository
- **AND** the MADR is written in the home repository, naming the public one

#### Scenario: A public discussion's decision concerns a private repository

- **WHEN** a public discussion decides something about a private repository
- **THEN** the MADR is written in the discussion's public home repository, where the scribe can
  quote it to that discussion

#### Scenario: A public discussion's decision spans repositories

- **WHEN** a public discussion decides something affecting two repositories, and the team's lore
  repository is private
- **THEN** the MADR is written in the discussion's home repository

#### Scenario: The visibility of the repository a decision concerns cannot be read

- **WHEN** a public discussion's decision concerns a repository whose visibility the scribe fails
  to read
- **THEN** the MADR is written in the home repository, naming the repository the decision concerns

#### Scenario: The scribe cannot write to the repository a decision concerns

- **WHEN** a public discussion's decision concerns a public repository in which the scribe's GitHub
  App is not installed
- **THEN** the MADR is written in the home repository, and says which repository it concerns and
  that the scribe cannot write to that one

### Requirement: A discussion's visibility must match its home repository

The scribe SHALL treat a discussion as private unless its role declares it public. Before it reads
or posts, it SHALL check that a discussion declared public has a public home repository, and that
any other has one that is not public. Where the two disagree, or the repository's visibility cannot
be read, the scribe SHALL read, write and post nothing for the discussion, and its cycle report
SHALL say why.

#### Scenario: A private discussion's home repository is public

- **WHEN** a discussion not declared public has a public home repository
- **THEN** the scribe writes no index and posts no summary
- **AND** its cycle report says that the discussion is private and its home repository is public

#### Scenario: A public discussion's home repository is private

- **WHEN** a discussion declared public has a private home repository
- **THEN** the scribe writes no index and posts no summary, and its cycle report says why

#### Scenario: The home repository's visibility cannot be read

- **WHEN** the read of the home repository's visibility fails
- **THEN** the scribe writes no index and posts no summary, and its cycle report says why

### Requirement: A private discussion's lore repository is no more visible than its home

Where a discussion is not public and the lore repository is more visible than its home repository,
or the lore repository's visibility cannot be read, the scribe SHALL read, write and post nothing
for the discussion, because the transcripts of the scribe's runs go to the lore
repository's state branch.
Public is more visible than internal, and internal than private.

#### Scenario: A private discussion with a public lore repository

- **WHEN** a role's discussion is not declared public and its lore repository is public
- **THEN** the scribe reads nothing from the discussion, and its cycle report says why

#### Scenario: A private home repository with an internal lore repository

- **WHEN** a role's discussion has a private home repository, and its lore repository is internal,
  which a whole enterprise can read
- **THEN** the scribe reads nothing from the discussion, and its cycle report says why

#### Scenario: The lore repository's visibility cannot be read

- **WHEN** a role's discussion is not declared public, and the read of its lore repository's
  visibility fails
- **THEN** the scribe reads nothing from the discussion, and its cycle report says why

### Requirement: Filed work holds text a person confirmed, and links

Every issue the scribe files SHALL hold only the text the question showed, a link to the message
that confirmed it, links to records in the repository it is filed in or in a public one, and lines
Igor's code adds, such as a signature. So SHALL an OpenSpec change filed outside the discussion's
home repository. For work filed outside it, the question's text SHALL NOT quote the discussion,
because the other repository's readers may not be the discussion's.

#### Scenario: Work filed in a public repository from a private discussion

- **WHEN** a confirmed issue from a discussion not declared public lands in a public repository
- **THEN** the issue links the confirming message and quotes nothing from the discussion
- **AND** its title and body are the ones the scribe's question showed

#### Scenario: An OpenSpec change in another private repository

- **WHEN** the scribe opens a confirmed OpenSpec change in a private repository that is not the
  discussion's home, for a decision whose MADR is in the private home repository
- **THEN** the change holds the text the question showed and links the confirming message
- **AND** it neither quotes the discussion nor links or names the MADR

### Requirement: A public discussion never gets a private record

In a discussion declared public, the only records the scribe SHALL draw on, for an answer or a
summary, are those in public repositories. *A scribe's run gets only lore its discussion may read*
sets the limit for lore.

#### Scenario: A public discussion asks about a private record

- **WHEN** a person in a discussion declared public asks about a decision recorded only in a
  private repository
- **THEN** the scribe's answer neither quotes nor links that record

### Requirement: A private discussion learns only that other private records exist

In a discussion that is not public, the scribe SHALL quote, paraphrase, link or name a record only
when the record is of that discussion, or is in the discussion's home repository or a public one.
Asked about any other, it SHALL say only that a record exists that it may not show in this
discussion, because even a link holds the record's title.

#### Scenario: Asked about a decision held in another private repository

- **WHEN** a person with authority asks about a decision another discussion recorded in a private
  repository that is not this discussion's home
- **THEN** the scribe answers that a record exists that it may not show in this discussion, with no
  link and no title

#### Scenario: A lore entry drawn from another private repository

- **WHEN** a person with authority asks a question that a lore entry answers, and the entry's
  provenance cites a private repository that is not this discussion's home
- **THEN** the scribe's answer neither links the entry nor says what it holds

### Requirement: A scribe's run gets only lore its discussion may read

A run for a discussion SHALL be given a lore entry only where each source its provenance names is
the discussion's home repository or public. For a public discussion the lore repository SHALL count
as a source too. `directed-interaction`'s *An answer-only run gets lore only from its item's
repository or a public one* says what is public. This is an exception to `lore-firing`'s *The whole
in-scope store is injected while it fits*.

#### Scenario: A summary in a public discussion

- **WHEN** the scribe summarises a public discussion, and the lore store holds an entry whose source
  is a private repository
- **THEN** the run that writes the summary is not given that entry

#### Scenario: A public discussion with a private lore store

- **WHEN** the scribe summarises a public discussion, and its role's lore repository is private
- **THEN** the run is given no lore, because the store's entries are not public

### Requirement: Text from the discussion is written as data

Text the scribe quotes or paraphrases from the discussion SHALL be written so it renders as text,
wherever the scribe writes it: in the discussion, a record, work it files, or a pull request or
commit message. Markup in it SHALL
NOT render as links, images or HTML. It SHALL NOT notify anyone it names. `surface-adapter`'s *A
reply or issue a tracker adapter posts notifies nobody* already sets that rule for an issue.

#### Scenario: A quoted mention notifies nobody

- **WHEN** a recorded argument contains an `@`-mention
- **THEN** the record shows the name without notifying its owner

#### Scenario: Markup in a message stays text

- **WHEN** a recorded message contains raw HTML or an image link
- **THEN** the record shows it as text

#### Scenario: A mention copied into a post notifies nobody

- **WHEN** a summary or a question quotes a message containing `@everyone` or a person's mention
- **THEN** it shows the mention as text and notifies nobody

### Requirement: The scribe leaves out anything that looks like a credential

The scribe SHALL copy nothing that looks like a password, key or access token from the discussion
into anything it posts, records, files or proposes. Where it leaves one out, the text SHALL say
"credential left out" in its place. Where the scribe misses one that *Credential
redaction covers what the scribe sends* recognises, that requirement puts `[redacted]` in its place.

#### Scenario: A password quoted in an argument

- **WHEN** a message the scribe records as an argument contains what looks like a password
- **THEN** the MADR holds the argument with "credential left out" where the password stood

### Requirement: Credential redaction covers what the scribe sends

`task-execution`'s credential redaction SHALL run over every text the scribe posts in a discussion,
over the contents of every file it commits, and over each file or branch name it makes from the
discussion's words, because a model writes these and could copy a credential into them. This is an
exception to `task-execution`'s *File contents, names, chat posts and the process log are left as
written*.

#### Scenario: A token in a Discord post is not sent

- **WHEN** a summary, question or answer the scribe is about to post on Discord holds a GitHub token
  or a seat's token
- **THEN** the message sent holds `[redacted]` where the token was

#### Scenario: A token in a committed record is not pushed

- **WHEN** an index, a MADR, a lore candidate or a file of an OpenSpec change holds a GitHub token
  when the scribe is about to commit it
- **THEN** the file as committed holds `[redacted]` where the token was

#### Scenario: A token in a decision's title

- **WHEN** a decision's title, from which the scribe names the MADR's file and branch, holds a
  GitHub token
- **THEN** neither name holds the token

### Requirement: The scribe's text is redacted before it is split or signed

Credential redaction SHALL run over the whole of a text the scribe posts or commits before the text
is shortened, split into messages, or given the `prose` footer that a role listing that skill needs.
Part of a secret is not recognised, and a change after signing would break the footer. Each
message of a split text SHALL be signed on its own.

#### Scenario: A token where a long question is split

- **WHEN** a question is posted in parts, and a secret that credential
  redaction recognises stands across the point where the
  scribe splits it
- **THEN** no part holds any piece of the secret

### Requirement: The scribe files work only after a person with authority confirms it

The scribe SHALL suggest each issue or OpenSpec change in the discussion, and SHALL file it only
after a person with authority, under `directed-interaction`'s rule, confirms it. A
confirmation SHALL NOT let the scribe file what its role's `allow` list does not permit, under
`task-execution`'s *Only reversible artifacts are produced*.

#### Scenario: Unconfirmed work is not filed

- **WHEN** the scribe has suggested an issue and nobody with authority has confirmed it
- **THEN** nothing is filed

#### Scenario: Confirmation cannot widen the role

- **WHEN** a person with authority confirms a dispatch whose filing action the scribe's role
  does not grant: `issue` for an issue, `draft-pr` or `pr` for an OpenSpec change
- **THEN** the scribe does not file it, and says which action its role lacks

### Requirement: Confirming work takes authority over its repository

The scribe SHALL file work only when the person confirming it has authority over each repository
the work concerns, and over the repository the work is filed in. Where the work concerns no
repository, the discussion's home repository stands for the one it concerns.

#### Scenario: Authority only where the issue is filed

- **WHEN** a suggested issue concerns one repository and would be filed in another, and a person
  with write access only to the one it is filed in confirms it
- **THEN** the scribe does not file it

#### Scenario: Authority only over the repository the work concerns

- **WHEN** a suggested issue concerns one repository and would be filed in another, and a person
  with write access only to the one it concerns confirms it
- **THEN** the scribe does not file it

#### Scenario: The work concerns no repository

- **WHEN** a suggested issue concerns no repository, and a person without write access to the
  discussion's home repository confirms it
- **THEN** the scribe does not file it

### Requirement: A scribe whose claiming tracker is Linear files no work

A scribe SHALL file no issue and open no OpenSpec change when its role's claiming tracker, the
tracker the role is configured to take claims on, is Linear. `directed-interaction`'s *A mention
narrows what an Igor may do* lets a person's request start work only for a role whose claiming
tracker is GitHub, and that limit holds for the scribe.

#### Scenario: A confirmation reaches a scribe whose claiming tracker is Linear

- **WHEN** a person with authority confirms a suggested issue, and the claiming tracker of the
  scribe's role is Linear
- **THEN** the scribe files nothing, and says that its role files no work

### Requirement: The scribe claims nothing for its records or filed work

The scribe SHALL NOT claim an issue it files, and SHALL take no claim to write a record or to file
an issue or OpenSpec change, because it files work for others and works on no item itself. This is
an exception to `work-claiming`'s *An Igor claims before it starts* and *An organization's Igors
claim on one tracker*.

#### Scenario: A filed issue is not claimed

- **WHEN** the scribe files a confirmed issue
- **THEN** it does not claim the issue

#### Scenario: A confirmed OpenSpec change is opened with no claim

- **WHEN** a person with authority confirms a suggested OpenSpec change on Discord
- **THEN** the scribe opens it and claims no item for it

### Requirement: Filed work is added to the index and its MADR

Once the scribe files an issue or OpenSpec change, it SHALL post a link to it in the discussion,
and link it from the index and from the MADR of the decision that called for the work.

#### Scenario: A filed issue is linked from the record

- **WHEN** the scribe files a confirmed issue
- **THEN** the index and the MADR link it

#### Scenario: A filed OpenSpec change is linked from the record

- **WHEN** the scribe opens a confirmed OpenSpec change
- **THEN** the index and the MADR link the change, and the scribe posts its link in the discussion

### Requirement: A decision that changes required behaviour is dispatched as an OpenSpec change citing its MADR

Where an accepted decision changes what a system is required to do, the scribe SHALL suggest an
OpenSpec change for it. The description of the pull request that opens the change SHALL link the
MADR, and so SHALL each entry the change adds to a capability's `decisions.md`, or the file the
repository keeps in its place, unless *Filed work holds text a person confirmed, and links* forbids
the link. Nothing in the change SHALL restate the MADR's reasoning.

#### Scenario: A confirmed change points at the decision

- **WHEN** an accepted decision changes required behaviour, and a person with the
  authority that confirming it takes confirms the suggested change
- **THEN** the scribe opens the OpenSpec change, linking the MADR in its pull request's description
  and in each entry the change adds to a capability's
  `decisions.md`
- **AND** the change does not restate the MADR's reasoning

#### Scenario: A decision that changes no behaviour gets no change

- **WHEN** an accepted decision only assigns an owner or rules out an option
- **THEN** the scribe suggests no OpenSpec change for it

### Requirement: A repository without OpenSpec gets an issue instead

Where the repository that a behaviour-changing decision concerns has no `openspec/` directory, the
scribe SHALL suggest an issue for it and no OpenSpec change.

#### Scenario: A decision about a repository without OpenSpec

- **WHEN** an accepted decision changes what a system must do, and its repository has no `openspec/`
  directory
- **THEN** the scribe suggests an issue

### Requirement: A post marked as a personal agent's output is a proposal, never an approval

The scribe SHALL record a post marked as produced by a person's own agent as a proposal, attributed
to that person. A post is marked by the marker that Igor defines for this, written in the post's
text. The account it comes from marks nothing. A marked post SHALL NOT approve a MADR or confirm a
dispatch, even when it appears under the person's own account. A post without that marking SHALL be
treated as the person's own.

#### Scenario: A personal agent's proposal is recorded

- **WHEN** a person posts what their own agent produced, marked as such
- **THEN** the scribe records it as a proposal, attributed to that person

#### Scenario: A personal agent's post cannot approve

- **WHEN** a post marked as a personal agent's output approves a `proposed` MADR
- **THEN** the MADR stays `proposed`

#### Scenario: A personal agent's post cannot confirm work

- **WHEN** a post marked as a personal agent's output names the option that files a suggested issue
- **THEN** nothing is filed

#### Scenario: A bot's unmarked post cannot approve

- **WHEN** a bot account replies with the option that approves a MADR, and its post has no marking
- **THEN** the MADR stays `proposed`, even where configuration maps the account to a GitHub login
  with write access

#### Scenario: An unmarked post counts as the person's

- **WHEN** a person with authority over the repository holding a `proposed` MADR approves it in
  a post with no such marking
- **THEN** the MADR becomes `accepted`

### Requirement: The scribe answers from the record

Asked what was decided, the scribe SHALL answer from the MADRs, the indexes and lore, and SHALL
link what it cites. Where the record holds no answer, it SHALL say so rather than reconstruct
one from the conversation. Whom it answers follows `directed-interaction`.

#### Scenario: A decision is cited with its reason

- **WHEN** a person with authority asks the scribe why something is done a certain way, and a
  MADR records it
- **THEN** the answer states the decision, its reason and the MADR's status, and links the MADR

#### Scenario: Nothing was recorded

- **WHEN** a person with authority asks about something no record covers
- **THEN** the scribe says that nothing was recorded, and does not guess

### Requirement: The scribe stays neutral

The scribe SHALL record each option with the arguments made for and against it, attributed to
whoever made them. It SHALL NOT add arguments of its own, rank options, or recommend one.

#### Scenario: Arguments are attributed

- **WHEN** two people argue for different options
- **THEN** the MADR records each argument under the person who made it

#### Scenario: Asked for its opinion

- **WHEN** a person with authority asks the scribe which option it prefers
- **THEN** it does not choose one, and points to the arguments recorded for each

### Requirement: An accepted decision that states a lasting rule becomes a lore candidate

Where an accepted MADR states a rule for future work, and the `allow` of the scribe's role has
`propose-lore`, the scribe SHALL propose a lore candidate for it.


#### Scenario: A decision with a lasting rule

- **WHEN** an accepted MADR records a rule that applies to future work, and the role's
  `allow` has `propose-lore`
- **THEN** the scribe proposes a lore candidate citing the MADR

#### Scenario: A role that may not propose lore

- **WHEN** an accepted MADR records a rule for future work, and the role's
  `allow` lacks `propose-lore`
- **THEN** the scribe produces no candidate, and records that its role lacks `propose-lore`

#### Scenario: A decision with no lasting rule

- **WHEN** an accepted MADR records a one-off choice
- **THEN** no lore candidate is proposed

### Requirement: A lore candidate has one provenance item per decision

The provenance of a lore candidate the scribe proposes SHALL be one item. `lore-store` counts a
lesson's support by its provenance items, so an item for each approver would count one decision
several times. That item cites the MADR, and its author is the first person the MADR
records as approving it.

#### Scenario: A decision several people approved

- **WHEN** the scribe proposes a lore candidate from a MADR that two people approved
- **THEN** the candidate's provenance is one item, whose author is the MADR's first approver

### Requirement: Anyone in the discussion can stop the scribe

A stop SHALL stop the scribe in the discussion at once. It takes effect from anyone, with no
authority required. A message is a stop when it mentions the scribe and says "stop" anywhere, or
when it is a reply to one of the scribe's messages and opens with "stop". No other message in the
discussion stops it. This is an exception to `work-claiming`'s *A stop is directed at the Igors it
names, or at every Igor if it names none*.

#### Scenario: A stop from someone without authority

- **WHEN** a person without authority replies "stop" to any message the scribe posted
- **THEN** until the cooldown passes or a person with authority posts a go-ahead, the scribe
  posts, writes and files nothing more for that discussion, except a link to work it filed before
  the stop

#### Scenario: A stop that mentions the scribe

- **WHEN** a person posts the message "@scribe please stop"
- **THEN** the scribe stops

#### Scenario: A sentence that only opens with "stop"

- **WHEN** a person posts "Stop using Redis for this", neither mentioning the scribe nor replying
  to it
- **THEN** the scribe does not stop

### Requirement: A link to work already filed is posted despite a stop

The scribe SHALL post the link to an issue, or to an OpenSpec change's pull request, that it filed
before a stop, even while it is stopped. For an issue that a mention asked for, the requirement *A
filed issue's link is posted once, despite a stop*, in `directed-interaction`, sets the same rule.

#### Scenario: A stop just after an issue was filed

- **WHEN** a stop is posted after the scribe filed a confirmed issue and before it posted the link
- **THEN** the scribe posts the issue's link and nothing else
- **AND** it links the issue from the index and the MADR once the stop has lifted

### Requirement: Only a person with authority lifts a stop early

A stopped scribe SHALL resume after its role's cooldown, the setting in `role-config` that says how
long a stop lasts, or earlier on a go-ahead from a person with authority. The go-ahead must mention
the scribe or reply to one of its messages. No other go-ahead SHALL lift the stop. This is an
exception to `work-claiming`'s *What follows a stop is read from the tracker, not from a second
command* and *A go-ahead lifts a stop only for the Igors it names*, where a bare go-ahead is
enough.

#### Scenario: A go-ahead from someone without authority

- **WHEN** the scribe was stopped, and a person without authority replies to it with a go-ahead
- **THEN** the scribe stays stopped until the cooldown passes

#### Scenario: A go-ahead from someone with authority

- **WHEN** the scribe was stopped, and a person with authority replies to it with a go-ahead before
  the cooldown passes
- **THEN** the scribe resumes at once

#### Scenario: A go-ahead meant for a colleague

- **WHEN** the scribe was stopped, and a person with authority posts "go ahead, Alice", neither
  mentioning the scribe nor replying to it
- **THEN** the scribe stays stopped
