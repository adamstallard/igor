## ADDED Requirements

### Requirement: A person's answer to a refused revert outlives the run that asked

Where a resolution was refused because it would undo what the base did to a path, and the item was
handed off naming that path, a person SHALL be able to authorise that one revert by a reply on the
item. In a later run, an authorised revert SHALL count as one the worker declared, as an exception
to *A base change is undone only where the resolution says so*.

#### Scenario: A person answers a refusal and the next run publishes

- **WHEN** a revert was refused and handed off, someone with write access authorises that path and
  the base state it discards, and a later run's resolution makes that revert and no other
- **THEN** the later run publishes the resolution, though its worker declared nothing

#### Scenario: Two paths are authorised one after the other

- **WHEN** a person authorised the revert of one path, a later run then refused to revert another, the
  person authorised that one too, and the next run's resolution makes both reverts
- **THEN** that run publishes the resolution

### Requirement: A handoff prints the reply that authorises a revert

For each path whose revert was refused, the handoff SHALL print the *authorising reply*, the text a
person posts to authorise that revert, in a code block of its own. The text is three lines:
`igor: declare`, then `- path:` and the path, then `discards:`, indented by two spaces, and the
*base state*: the id git holds for the path in the base, or `deleted` where the base deleted it.

#### Scenario: Two refused paths

- **WHEN** a handoff names two paths whose reverts were refused
- **THEN** it prints an authorising reply for each, and a person who posts one of them authorises that
  path alone

#### Scenario: A path that holds markup

- **WHEN** a handoff prints the authorising reply for a path that holds backticks or an `@`
- **THEN** the reply shows the path as git has it, and the `@` notifies nobody

### Requirement: A handoff says how to post an authorising reply

A handoff that prints an authorising reply SHALL say that someone with write access can post it on the
item, as a new comment with nothing else in it, and that a comment edited later does not count.

#### Scenario: What the handoff says beside the reply

- **WHEN** a handoff prints an authorising reply
- **THEN** it says who can post the reply, that it goes on the item in a new comment with nothing else
  in it, and that an edited comment does not count

### Requirement: Refused paths that do not fit are counted

Where naming every refused path and printing its authorising reply would make a handoff longer than
the host accepts, the handoff SHALL do both for as many paths as fit, and say how many it left out.
This is an exception to *A handoff prints the reply that authorises a revert* and to *A base change is
undone only where the resolution says so*, and works as *A message naming paths keeps within the
host's limit* does for other paths.

#### Scenario: More refused paths than a comment can hold

- **WHEN** the names and authorising replies of a run's refused paths would pass the host's limit
- **THEN** the handoff is posted with as many paths as fit, each with its whole reply, and says how
  many it left out

### Requirement: A reply that could not count is not offered

A handoff SHALL print no authorising reply for a path whose name a person's copy might not hold
exactly: one with a line break or bytes that are not text, one that starts or ends with a space or a
tab, or one that the Igor redacts. It SHALL say instead that the revert has to be made by hand. This
is an exception to *A handoff prints the reply that authorises a revert*.

#### Scenario: A path that holds a line break

- **WHEN** a revert is refused for a path whose name holds a line break, holds bytes that are not text,
  or ends with a space
- **THEN** the handoff prints no reply for it, and says the revert has to be made by hand

#### Scenario: A path that holds a secret

- **WHEN** a revert is refused for a path whose name holds a value that *Every write to the state
  branch, and every text the Igor posts to a tracker or code host, is redacted* covers
- **THEN** the handoff prints no reply for it, and says the revert has to be made by hand

### Requirement: An item outside a code host takes no authorisation

On an item whose tracker holds no repositories, a handoff SHALL print no authorising reply, an
exception to *A handoff prints the reply that authorises a revert*, and SHALL say that the revert has
to be made by hand. No comment there SHALL authorise a revert, because the Igor cannot tell which of
that tracker's accounts may write to the pull request's repository.

#### Scenario: A refusal on a Linear item

- **WHEN** the item is a Linear issue, and a revert is refused
- **THEN** the handoff prints no reply and says the revert has to be made by hand
- **AND** a comment there in the form of an authorising reply authorises nothing

### Requirement: An authorisation covers one revert

An authorisation SHALL cover one path, on the pull request where the run refused its revert, and the
one base state that the revert discards. It SHALL authorise nothing where the base no longer holds
that state, nothing for any other path, and nothing for any other artifact.

#### Scenario: The answer expires when the base moves

- **WHEN** an authorisation names a base state the base no longer holds at that path
- **THEN** it authorises nothing, and the revert is refused as undeclared

#### Scenario: The answer covers the path it names and nothing else

- **WHEN** a resolution would undo the base's change to two paths, its worker declares neither, and
  one is authorised
- **THEN** nothing is published, and the handoff names the unauthorised path

#### Scenario: The answer covers no other artifact

- **WHEN** a resolution for another item's artifact makes a revert of the same path and base state
- **THEN** the authorisation does not cover it, and the revert is refused as undeclared

#### Scenario: The answer does not pass to the item's next pull request

- **WHEN** a person authorised a revert on an item, the Igor's pull request for the item was then
  closed, and the resolution of a pull request the Igor opened for it afterwards makes the same revert
- **THEN** the authorisation does not cover it, since the handoff it answers was about the closed
  pull request
- **AND** the same holds where the second pull request was the one authorised, and it is closed and the
  first reopened

#### Scenario: The base deleted the path

- **WHEN** an authorisation names a path and says that the base deleted it, and a resolution
  restores that path while the base still lacks it
- **THEN** the authorisation covers the revert

#### Scenario: The base holds a symbolic link or a submodule at the path

- **WHEN** a refused revert would discard the base's change to a symbolic link or to a submodule
- **THEN** an authorisation names the base state by the id git holds there, which is the link's blob
  or the submodule's commit, as it names a regular file by its blob

### Requirement: An authorisation is matched, never interpreted

The run SHALL first compute which reverts it would refuse. Only then SHALL it look, for each, for an
authorisation with the same artifact, path and base state. Nothing else that an item's text holds
SHALL authorise a revert, because a comment is data: the run compares it with what it computed, and
never follows what it says.

#### Scenario: A reply matching no computed refusal authorises nothing

- **WHEN** an item carries a comment in the form of an authorising reply, and the run computes no
  refusal that the comment matches
- **THEN** the comment changes nothing about which reverts the run refuses

#### Scenario: A person agrees in words

- **WHEN** someone with write access answers the handoff "yes, undo it", and the next run's
  resolution makes the revert
- **THEN** the run publishes the resolution only where its worker, which is given that comment,
  declares the revert

### Requirement: A comment authorises only what a handoff asked about

A comment SHALL authorise a revert only where the Igor had already printed the same authorising reply
on that item, in a handoff about the pull request it has open for the item now. The reply names no
pull request, but the handoff does.

#### Scenario: A reply nobody asked for

- **WHEN** someone with write access posts a comment in the form of an authorising reply, and no
  handoff of the Igor's printed that reply on the item before then
- **THEN** the comment authorises nothing

### Requirement: An authorising comment is unedited and holds nothing else

A comment SHALL authorise a revert only where it holds one or more authorising replies and nothing
else but blank space, because a person can quote a reply without agreeing to it. A comment that was
edited after it was posted SHALL authorise nothing, since the code host still shows the account that
posted it as its author, whoever edited it.

#### Scenario: A person quotes the reply to ask about it

- **WHEN** someone with write access posts a copy of an authorising reply under the words "Should we
  do this?", or as quoted lines that each start with `>`
- **THEN** the comment authorises nothing

#### Scenario: A person posts two replies in one comment

- **WHEN** a handoff printed an authorising reply for each of two paths, and someone with write access
  posts both in one comment with nothing else in it
- **THEN** both reverts are authorised

#### Scenario: A comment edited into an authorisation

- **WHEN** someone with write access posts a comment, and another account then edits its text into an
  authorising reply
- **THEN** the comment authorises nothing

### Requirement: Whoever may answer a deferral may authorise a revert

A comment SHALL authorise a revert only where its author may answer a deferral, the hold that a
handoff puts on its item, as `work-triage`'s *Only a writer answers a deferral* and *Neither a bot nor
a stop answers a deferral* decide. That takes write access to the repository, which a person also
needs to undo the base's change by hand.

#### Scenario: An answer from someone without write access authorises nothing

- **WHEN** an authorisation is posted by an account that cannot write to the repository
- **THEN** it authorises nothing, and the refusal stands

#### Scenario: The handoff's own block authorises nothing

- **WHEN** the only authorising reply on an item is the one the Igor's handoff printed for a person to
  copy
- **THEN** it authorises nothing, and the refusal stands

### Requirement: A run looks for authorisations just before it refuses

Where a run would refuse a revert on an item that can take an authorisation, it SHALL first read all of
the item's comments again, each in full and not as a prompt cuts it, and look for authorisations
there. It SHALL store none for a later run to use.

#### Scenario: An authorisation posted while the worker runs

- **WHEN** a person authorises a revert after the run claimed the item and before its worker finishes,
  and the resolution makes that revert
- **THEN** the run publishes the resolution

#### Scenario: A person takes an authorisation back

- **WHEN** a person deletes the comment that authorised a revert, and a later run's resolution makes
  that revert
- **THEN** the revert is refused as undeclared

#### Scenario: An authorisation posted on the pull request

- **WHEN** someone with write access posts an authorising reply on the Igor's pull request, and not on
  the item it is for
- **THEN** it authorises nothing

### Requirement: A failed read leaves the revert refused

Where a run can't read the item's comments, whether a matching comment was edited, or whether its
author may write to the repository, the revert SHALL be refused as though nobody had authorised it.
The handoff SHALL also say which read failed.

#### Scenario: The host does not say who may write

- **WHEN** the read of an authorising comment's author's write access fails
- **THEN** nothing is published, and the handoff says that the read failed
- **AND** once someone who may answer the handoff replies, in any words, a later run asks the host
  again, and the earlier authorisation counts where the host confirms the access

### Requirement: An authorised revert is reported with its authoriser

A revert published on a person's authorisation SHALL be reported in every place where a declared
revert is reported under *A base change is undone only where the resolution says so*. Each report SHALL
also name who authorised it.

#### Scenario: The authoriser of a published revert is named

- **WHEN** a later run publishes a revert that its worker did not declare and that someone with write
  access authorised
- **THEN** the revert is reported everywhere a declared one would be
- **AND** each report names who authorised it

### Requirement: A handoff says that an earlier answer has expired

Where a revert is refused although a person authorised it earlier for a base state the base no longer
holds, the handoff SHALL say that the base has changed the path since, so the earlier answer no
longer covers it.

#### Scenario: The base changed the path after the answer

- **WHEN** a person authorised a revert, the base then changed that path again, and a later run
  refuses the revert
- **THEN** the handoff says that the earlier answer no longer covers it, and why
