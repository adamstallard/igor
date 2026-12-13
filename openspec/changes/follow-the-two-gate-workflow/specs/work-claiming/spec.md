## ADDED Requirements

### Requirement: Resuming a two-phase artifact is not a claim of a hand-over

Where a person hands an item to an Igor through its holder field while the Igor's own two-phase
artifact (`two-phase-workflow`) for it is open, *An item handed to an Igor waits for work
already in flight* SHALL NOT keep the Igor from claiming it for any resume
`two-phase-workflow` gives that artifact, and the Igor SHALL NOT post that requirement's comment.
Releasing the claim SHALL leave the person's holder entry in place; only a stop takes it off (*A
stop cancels a hand-over*).

#### Scenario: Resuming a two-phase artifact is not a claim of the hand-over

- **WHEN** a person adds `igor:frontend` to an issue while the `frontend` Igor's own phase-one
  pull request for it awaits review, and that pull request is then approved
- **THEN** the Igor claims the issue for phase two, as `two-phase-workflow` says
- **AND** the claim for phase two draws no comment about the hand-over; the hand-over's one
  comment is the one
  *A hand-over during an open two-phase artifact is told what a close does* requires
- **AND** the label stays on the issue when the Igor releases the claim

#### Scenario: A resumed two-phase run gives its claim back and keeps a person's label

- **WHEN** an Igor runs a revision or phase two on its own two-phase pull request, on an issue
  whose `igor:<role>` label a person added, and the run ends other than by a stop
- **THEN** the label is still on the issue afterwards

### Requirement: A hand-over during an open two-phase artifact is told what a close does

Where a person hands an item to an Igor while the Igor's own two-phase artifact for it is open,
the Igor SHALL post one comment on the item that names that artifact. The comment SHALL carry
the sentence that #141's `work-claiming` requirement *A hand-over waiting on the Igor's own pull request says a
close is asked about* adds:
that if the artifact is closed without merging,
the Igor asks what the close meant rather than starting again. The Igor SHALL post no other
comment about the hand-over.

#### Scenario: A hand-over during phase one is told about a close

- **WHEN** a person adds `igor:frontend` to an issue while the `frontend` Igor's own phase-one
  pull request for it awaits review
- **THEN** the Igor posts one comment naming that pull request and saying that if it is closed
  without merging, the Igor asks what the close meant rather than starting again

### Requirement: A run that ends without publishing releases without a message

Where `two-phase-workflow` has a run end without publishing (*A run that ends without
publishing is started over*), the Igor SHALL release its claim and SHALL NOT say so on the item,
whatever *A claim that cannot be kept is given back, out loud* says, save that a release that
fails is still said as that requirement has it. This silence withholds no handoff a rule in
force has such a run post.

#### Scenario: A read the budget refused ends the run with a silent release

- **WHEN** a run's worker has committed and the budget gate does not admit its read within the
  hour the run waits
- **THEN** the claim is released, and no message about the release is posted on the item

### Requirement: Only a hand-over after the merge, by a person with write access, builds a spec merged unapproved

Where an Igor's phase-one artifact (`two-phase-workflow`) merged carrying no actionable
approval, a hand-over of its item SHALL direct the Igor to build only where a person with write
access to the repository made it after the merge, whatever *A person can direct an Igor through
the holder field* and *A hand-over that waited for work in flight takes effect once it closes*
say.

#### Scenario: A hand-over that waited for the spec pull request does not start the build

- **WHEN** a person added the Igor's label while the Igor's phase-one pull request was open,
  and that pull request then merged carrying no actionable approval
- **THEN** the hand-over does not start phase two, and the Igor asks on the item whether to
  build the merged specification, as `two-phase-workflow` has it

### Requirement: A hand-over from before an implementation merged does not start the item again

Once an Igor's phase-two artifact for an item has merged, a hand-over of
that item made before the merge SHALL NOT restart it, an exception to *A
hand-over that waited for work in flight takes effect once it closes*. One made after the
merge, by adding the Igor's label on GitHub, SHALL direct the Igor as *A person can
direct an Igor through the holder field* has it, requiring its maker's write access only where *A hand-over from before a close does not restart a closed pull request's item* does.

#### Scenario: A label that outlived the implementation starts nothing

- **WHEN** a person added the Igor's label to an item, the Igor's implementation for it merged
  after that, and the item is still open with that label
- **THEN** the Igor does not claim the item

#### Scenario: A label added after the implementation merged directs the Igor

- **WHEN** a person adds the Igor's label to an item after the Igor's implementation for it
  merged
- **THEN** the Igor claims the item on the next cycle that finds it, and starts work

### Requirement: A two-phase reply or review request the loop makes itself needs no claim

Whatever *An Igor claims before it starts* says of producing an artifact for an unclaimed
item, the loop SHALL take no claim for four things `two-phase-workflow` has it do between
runs: answering an approval of a specification that holds other paths, asking a reviewer it
could not ask when the run ended, making the writes a run left after its push, and asking
whether to build a specification merged unapproved.

#### Scenario: The late request for review takes no claim

- **WHEN** a cycle requests review from a role reviewer whose permission could not be read
  before
- **THEN** it posts no claim on the item

#### Scenario: The reply to an approval of a specification that holds other paths takes no claim

- **WHEN** a cycle answers an approval of a phase-one artifact whose changes hold paths outside
  the specification path, which `two-phase-workflow`'s *An approval of a specification that holds
  other paths is answered, not built* has it answer
- **THEN** it posts no claim on the item

#### Scenario: A late finish takes no claim

- **WHEN** a cycle makes the writes a run record lists for a run killed after its push
- **THEN** it posts no claim on the item

#### Scenario: The question about a specification merged unapproved takes no claim

- **WHEN** a cycle asks on an item whether to build its specification, merged without an
  approval
- **THEN** it posts no claim on the item
