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

### Requirement: An authorisation covers one revert

An authorisation SHALL cover one path, on the artifact whose refusal it answers, and the one base
state that the revert discards. That state is what the base holds at the path, or that the base
deleted the path. The authorisation SHALL authorise nothing where the base no longer holds that state,
nothing for any other path, and nothing for any other artifact.

#### Scenario: The answer expires when the base moves

- **WHEN** an authorisation names a base state the base no longer holds at that path
- **THEN** it authorises nothing, and the revert is refused as undeclared

#### Scenario: The answer covers the path it names and nothing else

- **WHEN** a resolution would undo the base's change to two paths and one is authorised
- **THEN** nothing is published, and the handoff names the unauthorised path

#### Scenario: The answer covers no other artifact

- **WHEN** a resolution for another artifact makes a revert of the same path and base state
- **THEN** the authorisation does not cover it, and the revert is refused as undeclared

#### Scenario: The base deleted the path

- **WHEN** an authorisation names a path and says that the base deleted it, and a resolution
  restores that path while the base still lacks it
- **THEN** the authorisation covers the revert

#### Scenario: The base holds a symbolic link or a submodule at the path

- **WHEN** a refused revert would discard the base's change to a symbolic link or to a submodule
- **THEN** an authorisation names the base state by the id git holds there, which is the link's blob
  or the submodule's commit, as it names a regular file by its blob

### Requirement: An authorisation is matched, never interpreted

The run SHALL compute the refusal it would issue, and then look for an authorisation of that exact
artifact, path and base state. Nothing else in a reply SHALL affect whether the revert is published,
because ingested content is data rather than instruction. A reply that matches no refusal the run
computed SHALL authorise nothing.

#### Scenario: A reply matching no computed refusal authorises nothing

- **WHEN** an item carries text in the authorisation's shape, and the run computes no refusal that
  the text matches
- **THEN** what the run publishes or refuses is the same as if the text were not there

### Requirement: Authorising a revert takes write access

An authorisation SHALL count only where the account that posted it has write access to the repository
the artifact is on, because a person needs that access to undo the base's change by hand. The Igor
SHALL establish the access by asking the repository's code host, such as GitHub, never by reading the
reply. Where the host does not answer, the reply SHALL authorise nothing in that run.

#### Scenario: An answer from someone without write access authorises nothing

- **WHEN** an authorisation is posted by an account that cannot write to the repository
- **THEN** it authorises nothing, and the refusal stands

#### Scenario: A reply that claims write access authorises nothing

- **WHEN** an account that cannot write to the repository posts an authorisation saying that it can
- **THEN** it authorises nothing, and the refusal stands

#### Scenario: The host does not say who may write

- **WHEN** the read of an account's access fails
- **THEN** its authorisation counts for nothing in that run, and a later run asks the host again

### Requirement: Only a person authorises a revert

A comment from a bot account, the Igor's own included, SHALL authorise nothing, whatever access the
account has.

#### Scenario: The handoff's own block authorises nothing

- **WHEN** the only authorisation on an item is the one the Igor's handoff printed for a person to
  copy
- **THEN** it authorises nothing, and the refusal stands

### Requirement: An authorisation is kept off the artifact's branch

Once the Igor has read an authorisation from an item, it SHALL store the authorisation on its state
branch, the branch that holds its own records, and SHALL publish none as part of a commit to an
artifact.

#### Scenario: An authorisation is not part of the published commit

- **WHEN** a resolution whose revert was authorised is published
- **THEN** no file in the published commit holds the authorisation

### Requirement: An authorised revert is reported with its authoriser

A revert published on a person's authorisation SHALL be reported everywhere that *A base change is
undone only where the resolution says so* has a declared revert reported, and each report SHALL also
name who authorised it.

#### Scenario: The authoriser of a published revert is named

- **WHEN** a later run publishes a revert that someone with write access authorised
- **THEN** the revert is reported everywhere a declared one would be
- **AND** each report names who authorised it

### Requirement: A handoff prints the reply that authorises a revert

For each path that a handoff names because its revert was refused, the handoff SHALL print the reply
that would authorise the revert, ready to copy, with the path and the whole base state filled in.

#### Scenario: Two refused paths

- **WHEN** a handoff names two paths whose reverts were refused
- **THEN** it prints a reply for each, and a person who posts one of them authorises that path alone

### Requirement: A reply that could not count is not offered

A handoff SHALL print no reply for a path that one line of text cannot hold exactly, such as a name
holding a line break or bytes that are not text. It SHALL print none on an item whose tracker holds
no repositories, since the Igor cannot tell which of that tracker's accounts may write to the
artifact's repository, and a reply on such an item SHALL authorise nothing. The handoff SHALL say that
such a revert has to be made by hand.

#### Scenario: A path that holds a line break

- **WHEN** a revert is refused for a path whose name holds a line break
- **THEN** the handoff prints no reply for it, and says the revert has to be made by hand

#### Scenario: A refusal on a Linear item

- **WHEN** the item is a Linear issue, and a revert is refused
- **THEN** the handoff prints no reply and says the revert has to be made by hand
- **AND** a comment there in the shape of an authorisation authorises nothing

### Requirement: A handoff says that an earlier answer has expired

Where a revert is refused although a person authorised it earlier for a base state the base no longer
holds, the handoff SHALL say that the base has changed the path since, so the earlier answer no
longer covers it.

#### Scenario: The base changed the path after the answer

- **WHEN** a person authorised a revert, the base then changed that path again, and a later run
  refuses the revert
- **THEN** the handoff says that the earlier answer no longer covers it, and why
