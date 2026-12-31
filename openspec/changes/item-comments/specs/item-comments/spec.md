## Purpose
Give the models that judge and work an item what people said about it in comments. This spec covers
which comments triage and the worker get, how they are delimited and cut, how an answer to the
Igor's own question is told from the rest of the thread, and what happens when the comments cannot
be read. A comment stays data, and nothing its text says grants authority. `work-triage` decides who
may restart work, when an item is deferred so that it waits for an answer, and what ends the
deferral.

## ADDED Requirements

### Requirement: An item's comments go to triage and to its run

Triage's model call about an item, and the worker of a run that works one, however the run started,
SHALL get the comments on that item, whoever wrote them, up to the limits below. They SHALL be in order,
oldest first, each with its author, time and link. People often say in a comment what the title and
body leave out.

#### Scenario: Triage is given a comment

- **WHEN** an item that reaches the model stage has a comment
- **THEN** triage's prompt holds the comment with its author, time and link

#### Scenario: A condition in a reply reaches the worker

- **WHEN** an Igor handed an item back, someone who can answer replies "yes, but keep the old API",
  and triage accepts the item
- **THEN** the worker's prompt holds that reply

#### Scenario: A run triage did not choose gets the comments too

- **WHEN** a person adds the Igor's label to an item that has comments, or names it to
  `igor run --claim`
- **THEN** the worker's prompt holds the comments

#### Scenario: A worker resolving a conflict gets the comments

- **WHEN** an Igor handed back a conflict on its own pull request, someone who can answer replies on
  the item saying which side to keep, and the Igor tries the conflict again
- **THEN** the worker's prompt holds that reply

#### Scenario: Comments on a pull request are not the item's

- **WHEN** a cycle finds the Igor's own pull request in conflict and starts a run to resolve it, and
  a person has commented on that pull request and not on the item it is for
- **THEN** the worker's prompt does not hold that comment

### Requirement: No comment can pass for anything else

Each comment SHALL be delimited as untrusted content. No text read from the item, its title and body
included, SHALL be able to end the block it stands in, start another comment, or give a comment a
mark, because anyone may be able to comment.

#### Scenario: A comment that holds a closing delimiter

- **WHEN** a comment holds the text that ends a comment or the item in the prompt
- **THEN** the prompt still holds that comment, and everything after it that was read from the item,
  inside the item's untrusted block

#### Scenario: A body that imitates a marked answer

- **WHEN** an item's body holds text in the form of a comment marked as an answer
- **THEN** the prompt shows that text as part of the body, and not as a comment

### Requirement: A handoff and its answers are marked

For each item, `work-triage`'s record of deferrals holds at most one handoff, this Igor's or
another's. Triage's and the worker's prompts SHALL mark it as the handoff, and SHALL mark as an
answer each comment that answers it (`work-triage`, *An item handed back is not re-worked until
something answers*). Only that record says which comment is a handoff, so where saving a newer one
failed, the recorded one SHALL still be marked. Where none is recorded, no comment SHALL be marked.

#### Scenario: A reply after a handoff

- **WHEN** an Igor handed an item back, and a reply then answers the deferral
- **THEN** in each prompt the first is marked as the handoff and the second as an answer

#### Scenario: Only an edit answers

- **WHEN** an Igor handed an item back, and only an edit to the item answers the deferral
- **THEN** in each prompt the handoff is marked, and no comment is marked as an answer

#### Scenario: Nothing has answered

- **WHEN** a person adds the Igor's label to an item that was handed back and that nothing answered
- **THEN** in the worker's prompt the handoff is marked, and no comment is marked as an answer

#### Scenario: A note after the handoff takes no mark

- **WHEN** an Igor handed an item back, and straight after posted a note that its label is still on
  the item
- **THEN** in each prompt the handoff is marked and the note is not

#### Scenario: Earlier comments carry no mark

- **WHEN** one person commented on an item before the Igor handed it back, and a second person's
  comment answers the handoff
- **THEN** only the second person's comment is marked as an answer

#### Scenario: A reply beside an edit

- **WHEN** a person replies to a handoff and also edits the item's title
- **THEN** the reply is marked as an answer

#### Scenario: An item that was never deferred

- **WHEN** an item with comments was never deferred
- **THEN** no comment in either prompt carries a mark

### Requirement: A run goes ahead unmarked if the record can't be read

Where a run's own request for the record of deferrals fails, the run SHALL go ahead, because a cycle or
a person has already chosen its item. Without the record, its prompt SHALL mark no comment as the
handoff or as an answer, an exception to *A handoff and its answers are marked*. So a "no" that came
too late for triage to weigh reaches the worker as a comment like any other.

#### Scenario: The record can't be read before a run

- **WHEN** a cycle has chosen an item that was handed back and answered, and GitHub answers the run's
  own request for the record of deferrals with a server error
- **THEN** the run goes ahead, and its prompt holds the handoff and the answer with no mark on either

### Requirement: Igors' claim messages are left out

The message with which an Igor, this one or another, announces its claim on an item SHALL be left
out of the prompts and SHALL NOT count as a comment left out. It stays on the item when the run
ends, and its "is working on it" would read as work under way. Every other comment of an Igor or
another bot SHALL be included, cut and counted as a person's is.

#### Scenario: A claim message is left out and the handoff kept

- **WHEN** an Igor claimed an item and then handed it back
- **THEN** each prompt holds the handoff and not the claim message, and says nothing of a comment
  left out

#### Scenario: Another Igor's claim message is left out

- **WHEN** another Igor announced its claim on an item, and triage judges the item
- **THEN** triage's prompt does not hold that message

#### Scenario: A stop receipt is kept

- **WHEN** a person told an Igor to stop, and the Igor replied that it let go of the item, with a link
  to the draft pull request that holds its unfinished work
- **THEN** each prompt holds that reply

#### Scenario: Another bot's comment is kept

- **WHEN** a bot that is no Igor comments on an item
- **THEN** each prompt holds that comment

#### Scenario: A comment that quotes a claim message

- **WHEN** a person's comment, or an Igor's handoff, quotes the whole text of a claim message, hidden
  marker included
- **THEN** each prompt holds that comment

### Requirement: A prompt holds at most 8,000 characters of comments

The comments in one prompt SHALL together hold at most 8,000 characters, counting what the prompt
writes about each, such as its author and link, so that a long thread adds a bounded cost to each
model call. Room SHALL go first to the handoff, then to the answers, then to the rest, each group
from the newest back.

#### Scenario: Only the newest comments of a long thread are given

- **WHEN** an item that was never deferred has twenty comments of 1,000 characters
- **THEN** each prompt holds the newest ones that fit, oldest first, and none older than those

#### Scenario: Many tiny comments

- **WHEN** an item has a thousand comments of one character
- **THEN** all that each prompt says about comments holds at most 8,000 characters, apart from the
  line that says how many were left out

#### Scenario: Other comments do not push an answer out

- **WHEN** twenty comments of 1,000 characters that answer nothing stand beside one answer
- **THEN** each prompt holds the answer and the handoff

### Requirement: The prompt says what was cut

Where a comment is cut or left out, the prompt SHALL say so: at a cut comment, that it was cut, and
for those left out, how many there were.

#### Scenario: A comment of 1,500 characters

- **WHEN** a comment that answers no deferral holds 1,500 characters
- **THEN** each prompt holds its first 1,000 with its link, and says that it was cut

#### Scenario: Older comments left out

- **WHEN** the limit leaves out twelve comments
- **THEN** each prompt says that twelve comments were left out

### Requirement: A comment is cut at 1,000 characters unless it is an answer

Each comment SHALL be cut to its first 1,000 characters, save one marked as an answer, which SHALL be
cut only where it passes the room left. A comment that is no answer and does not fit
whole in the room left, once cut to 1,000 characters, SHALL be left out.

#### Scenario: A long answer is given whole

- **WHEN** the only answer holds 5,000 characters
- **THEN** each prompt holds all of it

#### Scenario: Several answers pass the limit

- **WHEN** three answers hold 3,000 characters each
- **THEN** each prompt holds the newest two whole, and as much of the start of the oldest as fits

#### Scenario: An answer longer than the room left

- **WHEN** the only answer holds 9,000 characters
- **THEN** each prompt holds the handoff, and as much of the start of the answer as fits

### Requirement: Triage is told how to weigh an answer

Triage's instructions SHALL explain the marks. They SHALL say to turn an item down where its
answers, the newest counting most, say not to go ahead or not yet, and that no answer brings an item
outside the role's lane into that lane.

#### Scenario: Triage's instructions explain the marks

- **WHEN** triage judges an item
- **THEN** its system prompt explains the marks, says when to turn the item down, and says that no
  answer brings an item into lane

### Requirement: The worker is told how to weigh an answer

The worker's instructions SHALL explain the marks, and say to read what an answer says about how to
do the task as part of the item's description. In a run that starts new work on the item, they SHALL
also say to change nothing where the answers, the newest counting most, say not to go ahead or not
yet, save for a "no" that is outranked under *A person's go-ahead outranks an earlier no*.

#### Scenario: The worker's instructions explain the marks

- **WHEN** a worker is started on new work on an item
- **THEN** its system prompt explains the marks, says that an answer about how to do the task is part
  of the item's description, and says when to change nothing

#### Scenario: An earlier no doesn't stop an update to an open pull request

- **WHEN** a run resolves a conflict on the pull request the Igor has open for an item, and someone
  answered "no" on the item before that pull request was opened
- **THEN** the worker's instructions explain the marks, say that an answer about how to do the task
  is part of the item's description, and leave out the instruction to change nothing after a "no"

### Requirement: A person's go-ahead outranks an earlier no

Where a person started a run, by adding the Igor's label or by naming the item to `igor run --claim`,
the worker SHALL be told so, with the time the person did it, and that this outranks a comment from
before then that says not to go ahead.

#### Scenario: A label after a no

- **WHEN** someone answers a handoff with "no", and a person later adds the Igor's label to the item
- **THEN** the worker's prompt says when a person handed the item over, and that this outranks the
  earlier "no"

#### Scenario: A named item after a no

- **WHEN** someone answers a handoff with "no", and a person later names the item to
  `igor run --claim`
- **THEN** the worker's prompt says when that person started the run, and that this outranks the
  earlier "no"

#### Scenario: A run triage chose says no such thing

- **WHEN** triage chose the item
- **THEN** the worker's prompt says nothing of a person handing it over

### Requirement: A run reads the comments just before its claim

A run SHALL read its item's comments again just before it claims the item, because a cycle can work
items hours after it triaged them.

#### Scenario: A comment made after triage

- **WHEN** triage accepts an item, and a person comments on it before the run claims it
- **THEN** the worker's prompt holds that comment

### Requirement: Nothing starts on comments that could not be read

Where the read of an item's comments for triage fails, the Igor SHALL NOT make the triage call.
Where the read before a claim fails, the Igor SHALL NOT claim the item, even one that a person gave
it in the holder field, and `igor run --claim` SHALL say so. After either failure the Igor SHALL NOT
post on the item. This is an exception to `work-claiming`'s *A person can direct an Igor through the
holder field*. A later cycle considers the item again.

#### Scenario: The read before triage fails

- **WHEN** the read of an item's comments fails in a cycle, before triage
- **THEN** no model call is made about the item in that cycle

#### Scenario: The read before the claim fails

- **WHEN** triage accepts an item, and the read before its claim fails
- **THEN** nothing is posted on the item and no worker starts

#### Scenario: A named item's comments cannot be read

- **WHEN** a person names an item to `igor run --claim`, and the read of its comments fails
- **THEN** the command says so and ends without claiming the item

### Requirement: A cycle returns to an item it could not read

Where a cycle failed to read an item's comments, the next cycle SHALL consider the item again even if
nothing has changed it. This is an exception to `work-discovery`'s *Watermarks reduce reconsideration
without governing it*, by which a cycle does not consider a skipped item again until it changes.

#### Scenario: An unchanged item is considered again

- **WHEN** a cycle's read of an item's comments fails, before triage or before the claim, and nothing
  changes the item afterwards
- **THEN** the next cycle considers it again
