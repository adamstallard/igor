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
through a configured mapping from surface accounts to code-host logins. Issue #160 defines that
mapping for every Igor taking requests on Discord, and the scribe SHALL use one of the same kind
for each surface it watches.

#### Scenario: A person with no mapping

- **WHEN** a person whose surface account maps to no code-host account asks the scribe for a
  summary
- **THEN** the scribe treats them as having no authority

### Requirement: A scribe summarises a discussion at intervals or when asked

The scribe SHALL summarise the discussion at intervals, and when a person with authority asks.
A request brings the next scheduled summary forward, so none is posted at that summary's original
time, and later summaries keep their schedule.

#### Scenario: A person with authority asks for a summary

- **WHEN** a person with authority asks the scribe for a summary
- **THEN** it summarises the discussion so far, budget permitting, as its next scheduled
  summary would

#### Scenario: A person without authority asks for a summary

- **WHEN** a person without authority asks the scribe for a summary
- **THEN** no summary is posted on account of the request

### Requirement: A role sets how often its scribe summarises

A role file MAY set `summary_interval`, the time from one scheduled summary to the next. Where
neither the role file nor a base it extends sets it, 24 hours SHALL apply. It merges by override
under `role-config`'s *Merge semantics differ by field kind*, so the role file's value replaces a
base's.

#### Scenario: No interval is set

- **WHEN** neither the scribe's role file nor any base it extends sets `summary_interval`
- **THEN** the scribe posts a scheduled summary every 24 hours

#### Scenario: A role sets its own interval

- **WHEN** the organization's base sets `summary_interval` to 24 hours and the scribe's role sets
  it to 4 hours
- **THEN** the scribe posts a scheduled summary every 4 hours

### Requirement: The scribe posts nothing for a message not addressed to it

The scribe SHALL NOT post in response to an individual message that does not address it. It
posts in the discussion only its summaries, its answers to people who address it, and the
questions, suggestions and notices other requirements here call for.

#### Scenario: A busy discussion is summarised, not answered message by message

- **WHEN** many messages arrive in a watched discussion between two summaries
- **THEN** the scribe posts nothing in response to them individually
- **AND** its next summary covers them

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

A summary is the scribe's own work, posted on its schedule. It SHALL answer nobody, even when a
request brought it forward. Two `directed-interaction` rules therefore apply to the scribe's
answers and not to its summaries: *Authority to instruct is write access on the artifact*, under
which a stranger's mention gets no reply, and *A mention narrows what an Igor may do*.

#### Scenario: A summary brought forward is still scheduled work

- **WHEN** a person with authority mentions the scribe to ask for a summary, and it posts the
  next scheduled summary early
- **THEN** the rule that a mention narrows what an Igor may do does not limit that summary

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
posts in the discussion SHALL link the index it updated. A summary that exists only as a chat
message is not a record.

The scribe SHALL write a record, post in the discussion, pin a message or propose a lore
candidate only where its role grants that action.

#### Scenario: A summary updates the record

- **WHEN** the scribe summarises a discussion in which something was decided or a question was
  raised
- **THEN** the discussion's index is updated in its home repository
- **AND** the summary posted in the discussion links the index

#### Scenario: A role that may not write records

- **WHEN** the scribe's role does not grant the action that writes a record
- **THEN** the scribe writes nothing, and says which action its role lacks

#### Scenario: A role that may not post or pin

- **WHEN** the scribe's role does not grant the action that posts in the discussion, or the one
  that pins
- **THEN** the scribe does not post, or does not pin
- **AND** it records the refusal, naming the action its role lacks, as `task-execution`'s *Only
  reversible artifacts are produced* records any action outside a role's allow list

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

- each decision, in one line linking its MADR, the file that records it, wherever that MADR lives;
- each open question, with the person who owns it, or a note that nobody owns it yet;
- each issue or OpenSpec change dispatched, with its link.

The index SHALL NOT restate a decision's reasoning, which belongs to its MADR.

#### Scenario: A new decision appears in the index

- **WHEN** a decision's MADR is drafted
- **THEN** the index gains a line for it linking the MADR
- **AND** that line does not restate the decision's reasoning

#### Scenario: An open question has an owner or says it has none

- **WHEN** the scribe records an open question
- **THEN** the index names the person who owns it, or says that nobody owns it yet

#### Scenario: A decision recorded in another repository

- **WHEN** a discussion's decision is recorded in a repository other than its home repository
- **THEN** the index line links the MADR in that other repository

### Requirement: Each decision has a MADR of its own

Each decision SHALL be recorded in its own MADR (Markdown Architectural Decision Record), a
numbered file such as `docs/decisions/NNNN-title.md`. A MADR SHALL hold:

- a status: `proposed`, `accepted`, or `superseded by NNNN`;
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
approves it, and SHALL record who approved.

#### Scenario: Approval accepts a decision

- **WHEN** a person with authority over the repository holding a `proposed` MADR approves it
- **THEN** its status becomes `accepted`
- **AND** the MADR names who approved

#### Scenario: Approval from someone without authority accepts nothing

- **WHEN** a person without authority over that repository approves a `proposed` MADR
- **THEN** its status stays `proposed`

### Requirement: On Discord the scribe asks for approval as a numbered question

On Discord, the scribe SHALL post a numbered question with lettered options whenever it needs a
person to approve a MADR or to confirm that suggested work may be filed. It SHALL record the
question and its options when it posts them.

#### Scenario: A drafted decision is put to the discussion

- **WHEN** the scribe drafts a MADR from a discussion on Discord
- **THEN** it posts a numbered question asking whether to accept the MADR, with a lettered option
  that approves it
- **AND** it holds a record of that question and its options

### Requirement: A reply on Discord can have the scribe file work

Where a reply on Discord confirms suggested work by naming an option the scribe recorded, the
scribe SHALL file that work. This is an exception to `directed-interaction`'s *A mention narrows
what an Igor may do*, under which a mention starts work only when it is on an issue, or on an
artifact the Igor authored.

#### Scenario: A confirmation in a channel files work

- **WHEN** a person with authority replies on Discord naming the option that files a suggested
  issue
- **THEN** the scribe files the issue, though the reply is on no issue or pull request

### Requirement: On Discord a person approves by a reply naming an option

On Discord, a person SHALL approve a MADR or confirm suggested work only by a reply that names the
option that does so, such as `2b`. The scribe SHALL match the reply against the options it
recorded, and never against the question's text on Discord, which can be edited. A
reply SHALL count only when its author has the authority that *A MADR is accepted only on approval*
or *Confirming work takes authority over its repository* requires.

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

### Requirement: A reversal takes effect only once accepted

A decision that reverses an accepted one SHALL be a new MADR. Once that new MADR is accepted, the
earlier MADR's status SHALL become `superseded by` the new one's number.

#### Scenario: A reversal supersedes only once accepted

- **WHEN** a discussion reverses an accepted decision
- **THEN** the scribe drafts a new MADR for the reversal, and the earlier MADR stays `accepted`
- **AND** once the new MADR is accepted, the earlier one's status is `superseded by` its number

### Requirement: A record lives in the repository its decision concerns

The scribe SHALL write a decision's MADR in the repository the decision concerns. A decision
concerning several repositories SHALL be recorded in the team's lore repository, which
`docs/architecture.md` §6.7 makes the home of everything specific to the team.

#### Scenario: A decision about one repository

- **WHEN** a discussion decides something about one repository
- **THEN** the MADR is written in that repository

#### Scenario: A decision across repositories

- **WHEN** a discussion decides something affecting two repositories
- **THEN** the MADR is written in the team's lore repository

### Requirement: A record from a private discussion is not written to a public repository

The scribe SHALL treat a discussion as private unless its role declares it public. It SHALL NOT
write any record from a private discussion, a MADR or an index, into a public repository, and
SHALL say in the discussion that the record was refused and why.

#### Scenario: A private discussion's decision concerns a public repository

- **WHEN** a decision in a discussion not declared public concerns a public repository
- **THEN** no MADR is written in that public repository
- **AND** the scribe says in the discussion that the record was refused because the repository
  is public

#### Scenario: A private discussion's home repository is public

- **WHEN** a discussion not declared public has a public home repository
- **THEN** no index is written in that repository
- **AND** the scribe says in the discussion that the index was refused because the repository
  is public

### Requirement: Work filed in public never quotes a private discussion

An issue or OpenSpec change the scribe files in a public repository from a private discussion
SHALL link the discussion and SHALL NOT quote it.

#### Scenario: Work filed in a public repository from a private discussion

- **WHEN** a confirmed issue from a discussion not declared public lands in a public repository
- **THEN** the issue links the discussion and quotes nothing from it

### Requirement: A public discussion never gets a private record

In a discussion declared public, the only records the scribe SHALL draw on, for an answer or a
summary, are those in public repositories and in a public lore store.

#### Scenario: A public discussion asks about a private record

- **WHEN** a person in a discussion declared public asks about a decision recorded only in a
  private repository
- **THEN** the scribe's answer neither quotes nor links that record

### Requirement: Text from the discussion is written as data

Text the scribe quotes or paraphrases from the discussion SHALL be written so it renders as
text, wherever the scribe writes it: in a record, a summary, a filed issue, or a pull request
body. Markup in it SHALL NOT render as links, images or HTML of its own, and it SHALL NOT notify
anyone it names. For a filed issue, `surface-adapter`'s *A tracker adapter opens an issue* already
keeps the issue's text from notifying anyone.

#### Scenario: A quoted mention notifies nobody

- **WHEN** a recorded argument contains an `@`-mention
- **THEN** the record shows the name without notifying its owner

#### Scenario: Markup in a message stays text

- **WHEN** a recorded message contains raw HTML or an image link
- **THEN** the record shows it as text

#### Scenario: A mention copied into a summary notifies nobody

- **WHEN** a summary quotes a message containing an `@`-mention
- **THEN** it shows the name without notifying its owner

### Requirement: The scribe files work only after a person with authority confirms it

The scribe SHALL suggest each issue or OpenSpec change in the discussion, and SHALL file it only
after a person with authority, under `directed-interaction`'s rule, confirms it. A
confirmation SHALL NOT let the scribe file what its role's `allow` list does not permit, under
`directed-interaction`'s *Filing an issue for a mention needs the `issue` action* and
`task-execution`'s *Only reversible artifacts are produced*.

#### Scenario: A confirmed issue is filed

- **WHEN** the scribe suggests an issue and a person with authority over the target repository
  confirms it
- **THEN** the scribe files the issue

#### Scenario: Unconfirmed work is not filed

- **WHEN** the scribe has suggested an issue and nobody with authority has confirmed it
- **THEN** nothing is filed

#### Scenario: Confirmation cannot widen the role

- **WHEN** a person with authority confirms a dispatch whose filing action the scribe's role
  does not grant
- **THEN** the scribe does not file it, and says which action its role lacks

### Requirement: Confirming work takes authority over its repository

The scribe SHALL read a confirming person's authority on the repository the work concerns, even
when the issue is filed in another. Where the work concerns no repository, authority is read on
the discussion's home repository.

#### Scenario: Work filed outside the repository it concerns

- **WHEN** a suggested issue concerns one repository and would be filed in another, and a person
  with write access only to the one it is filed in confirms it
- **THEN** the scribe does not file it

### Requirement: A scribe whose claiming tracker is Linear files no issue

A scribe SHALL file no issue when its role's claiming tracker, the tracker the role is configured
to take claims on, is Linear. `directed-interaction`'s *A mention narrows what an Igor may do*
does work at a person's word only for a role whose claiming tracker is GitHub, and that holds for
filing an issue, which takes no claim.

#### Scenario: A confirmation reaches a scribe whose claiming tracker is Linear

- **WHEN** a person with authority confirms a suggested issue, and the claiming tracker of the
  scribe's role is Linear
- **THEN** the scribe files nothing, and says that its role files no issues

### Requirement: The scribe claims nothing for its records or filed work

The scribe SHALL NOT claim an issue it files, and SHALL take no claim to write a record or to file
an issue or OpenSpec change. `work-claiming`'s rule that an Igor claims an item before producing
an artifact for it governs an Igor that picks up a tracker item to work on, and the scribe picks
up none.

#### Scenario: A filed issue is not claimed

- **WHEN** the scribe files a confirmed issue
- **THEN** it does not claim the issue

### Requirement: Filed work is added to the index and its MADR

Once the scribe files an issue or OpenSpec change, it SHALL link what it filed from the index, and
from the MADR of the decision that called for the work.

#### Scenario: A filed issue is linked from the record

- **WHEN** the scribe files a confirmed issue
- **THEN** the index and the MADR link it

### Requirement: A decision that changes required behaviour is dispatched as an OpenSpec change citing its MADR

Where an accepted decision changes what a system is required to do, the scribe SHALL suggest an
OpenSpec change for it. A change it opens on confirmation SHALL link the MADR in each entry its
pull request adds to a capability's `openspec/specs/<capability>/decisions.md`, and SHALL NOT
restate the MADR's reasoning.

#### Scenario: A confirmed change points at the decision

- **WHEN** an accepted decision changes required behaviour, and a person with authority over
  the target repository confirms the suggested change
- **THEN** the scribe opens the OpenSpec change, linking the MADR in the entries its
  pull request adds to `decisions.md`
- **AND** the change does not restate the MADR's reasoning
- **AND** the index and the MADR link the change

#### Scenario: A decision that changes no behaviour gets no change

- **WHEN** an accepted decision only assigns an owner or rules out an option
- **THEN** the scribe suggests no OpenSpec change for it

### Requirement: A post marked as a personal agent's output is a proposal, never an approval

The scribe SHALL record a post marked as produced by a person's own agent as a proposal,
attributed to that person. Such a post SHALL NOT approve a MADR or confirm a dispatch, even when
it appears under the person's own account. A post without that marking SHALL be treated as the
person's own.

#### Scenario: A personal agent's proposal is recorded

- **WHEN** a person posts what their own agent produced, marked as such
- **THEN** the scribe records it as a proposal, attributed to that person

#### Scenario: A personal agent's post cannot approve

- **WHEN** a post marked as a personal agent's output approves a `proposed` MADR
- **THEN** the MADR stays `proposed`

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
- **THEN** the answer states the decision and its reason, and links the MADR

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

Where an accepted MADR states a rule for future work, and the scribe's role grants the action
that proposes lore, the scribe SHALL propose a lore candidate for it.
The candidate SHALL reach the store only through lore review, like any other.

#### Scenario: A decision with a lasting rule

- **WHEN** an accepted MADR records a rule that applies to future work, and the role grants the
  action that proposes lore
- **THEN** the scribe proposes a lore candidate citing the MADR

#### Scenario: A decision with no lasting rule

- **WHEN** an accepted MADR records a one-off choice
- **THEN** no lore candidate is proposed

### Requirement: A role that may not propose lore produces no candidate

Where the scribe's role does not grant the action that proposes lore, the scribe SHALL produce no
lore candidate. The refusal is recorded as `task-execution`'s *Only reversible artifacts are
produced* records any action outside a role's allow list.

#### Scenario: A role that may not propose lore

- **WHEN** an accepted MADR records a rule for future work, and the role does not grant the
  action that proposes lore
- **THEN** no candidate is produced, and the refusal is recorded

### Requirement: A lore candidate has one provenance item per decision

The provenance of a lore candidate the scribe proposes SHALL be one item. `lore-store` counts a
lesson's support by its provenance items, so an item for each approver would count one decision
several times. That item cites the MADR, and its author is the first person the MADR
records as approving it.

#### Scenario: A decision several people approved

- **WHEN** the scribe proposes a lore candidate from a MADR that two people approved
- **THEN** the candidate's provenance is one item, whose author is the MADR's first approver

### Requirement: Anyone in the discussion can stop the scribe

A stop posted in the discussion the scribe watches SHALL stop the scribe there at once. It
takes effect from anyone, with no authority required. A stop is worded as `work-claiming`'s
*Stop is unconditional and open to anyone* words one on an item: a message opening with "stop"
that names no Igor, or names the scribe. The scribe holds no claim, so the claiming tracker has
no item a stop could be posted on.

#### Scenario: A stop from someone without authority

- **WHEN** a person without authority posts a stop in the discussion
- **THEN** the scribe posts, writes and files nothing more for that discussion until the
  cooldown passes or a person with authority posts a go-ahead

### Requirement: Only a person with authority lifts a stop early

A stopped scribe SHALL resume after its role's cooldown, the time `role-config` keeps a stopped
item out of work, or earlier on a go-ahead posted in the discussion by a person with authority. A
go-ahead from anyone else SHALL NOT lift the stop.

#### Scenario: A go-ahead from someone without authority

- **WHEN** the scribe was stopped, and a person without authority posts a go-ahead
- **THEN** the scribe stays stopped until the cooldown passes
