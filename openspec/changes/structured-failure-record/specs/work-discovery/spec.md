## ADDED Requirements

### Requirement: A recorded failure carries what a reader who was not there can act on

Where a cycle records a failure of its own to the state branch, the entry SHALL carry whatever
machine-readable identity the fault arrived with, such as an error code, a response status or an
exit status, and the origin of the fault: where it was raised, and the descriptions that code added
around it before it was recorded. Both SHALL be readable separately from the sentence a person
reads.

#### Scenario: A fault carrying a code

- **WHEN** a cycle records a failure whose fault carried a machine-readable identity
- **THEN** that identity is readable from the entry on its own
- **AND** reading it does not require parsing the sentence

#### Scenario: A cycle's own faults are what is governed

- **WHEN** a source will not answer, a credential cannot be read, a call throws or a write fails
  during a cycle, and the cycle records the failure
- **THEN** the entry carries the fault's origin, and its identity where it arrived with one

#### Scenario: An execution's outcome record is unchanged

- **WHEN** a run on a claimed item ends, whether it succeeded or failed, before its worker started
  or after
- **THEN** the record of its outcome holds what it would without this requirement, since a run's
  outcome is not a failure of the cycle's own

### Requirement: A failure entry holds what a console would have shown

A failure entry SHALL hold no less than printing the caught fault to a console would have shown,
except what a bound on the entry's length shortens, or what Igor replaces because it is a
credential.

#### Scenario: An entry no bound shortens

- **WHEN** a cycle records a failure that quotes no credential, and the entry is within whatever
  bound the record applies
- **THEN** everything that printing the caught fault to a console would have shown is in the entry

### Requirement: A fault of unknown origin says so

Where a caught fault does not say where it was raised, the failure entry SHALL say that the place is
unknown.

#### Scenario: What was thrown is not an error object

- **WHEN** a cycle records a fault that was thrown as a plain string, which carries no stack
- **THEN** the entry holds the string and says that where it was raised is unknown

### Requirement: A fault with no identity is recorded without one

Where a cycle records a fault that arrived with no machine-readable identity, the entry SHALL still
carry the fault's origin, and SHALL NOT give the fault an invented identity.

#### Scenario: A fault carrying no code

- **WHEN** a cycle records a failure whose fault carried no machine-readable identity
- **THEN** the entry is still recorded, with the origin of the fault
- **AND** no identity is invented for it

### Requirement: A fault reaches the record with its origin intact

A fault SHALL reach the record with its origin intact. Where it is re-thrown or re-described on the
way, the original SHALL be carried along rather than replaced by a description of it, because the
record can hold only what reached it.

#### Scenario: A fault wrapped before it was recorded

- **WHEN** a fault is re-thrown or re-described between where it was raised and where it is recorded
- **THEN** the entry names where it was raised, not only the outermost description
- **AND** the identity the original carried is readable from the entry

### Requirement: A recorded failure still yields one line for a live reader

A failure entry SHALL still yield the single line a live reader gets. The structured parts are for
the record and the line is for whoever is watching a run. Adding the structured parts MUST NOT cost
the line, and keeping the line MUST NOT cost the structured parts.

#### Scenario: A live reader still gets a sentence

- **WHEN** a cycle's failures are shown to somebody watching the run
- **THEN** each one renders as a single line

### Requirement: A bounded failure entry keeps its identity and origin

Where a failure entry is bounded, the identity and the origin SHALL survive the bound, because a
reader acts on those two. What SHALL be shortened first is everything else in the entry, such as the
rest of the stack. The one part of the origin that MAY be cut is the end of a long description
wrapped around the fault, and the entry SHALL then say that it was cut.

#### Scenario: A bounded entry keeps the two things a reader acts on

- **WHEN** an entry is shortened to stay within whatever bound the record applies
- **THEN** the identity and the origin are still present
- **AND** what was shortened is the fuller trace

#### Scenario: A description longer than the bound

- **WHEN** a description wrapped around the fault is longer than the record allows one description to
  be, such as one quoting a command's whole output
- **THEN** the entry keeps the start of that description and says that it was cut

### Requirement: A failed triage call leaves the candidate in the pool

Where a cycle makes a triage call about a candidate and that call fails, the candidate SHALL remain
among those a later cycle triages, though nothing about the item has changed, unless a cycle drops
it to stay within *The number of carried candidates is bounded*. A candidate kept this way is
*carried*. This is an exception to *Watermarks reduce reconsideration without governing it*, under
which an item seen once is not triaged again until it changes.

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
- **THEN** the candidate is not carried
- **AND** it is recorded as untriaged and holds its source's mark back, as *A candidate left untriaged
  is not a candidate triage decided about* requires

### Requirement: A failed triage call is recorded as no verdict

Where a triage call about a candidate fails, the cycle SHALL record that it reached no verdict on
that candidate, with the reason. The failure entry MUST NOT be the only record the cycle leaves of
that candidate, and the candidate MUST NOT be recorded as decided about.

#### Scenario: The failure entry is not the whole record

- **WHEN** a candidate's triage call fails
- **THEN** the cycle records that no verdict was reached on that candidate, and why
- **AND** nothing records it as skipped, out of lane, or otherwise decided about

### Requirement: A preview keeps no candidate for a later cycle

A preview, which is a cycle run only to show what it would claim, SHALL store no carried candidate and
clear none, and SHALL record no failed triage call. A preview already writes no decision record and
advances no watermark.

#### Scenario: A triage call fails in a preview

- **WHEN** a cycle runs to show what it would claim, and one of its triage calls fails
- **THEN** the state branch is as it was before the cycle

### Requirement: The source mark advances past a failed triage call

Where a triage call failed in a cycle that is not a preview, the source's watermark, its mark, SHALL
advance as though that call had returned a verdict, so no candidate the cycle decided about is asked
about a second time.

#### Scenario: The mark still advances over a cycle that had a failure

- **WHEN** a cycle's triage calls include one that failed, and nothing else holds that source's
  mark back
- **THEN** the mark advances over everything the cycle examined, the failed candidate included
- **AND** that candidate is the only one the next cycle triages again because of the failure

### Requirement: A failed candidate is carried by its identity

A candidate whose triage call failed SHALL be carried by its identity rather than by the source
mark. The cycle SHALL keep that identity on the state branch beside the source's mark, under the
same key, which is what tells one source's mark from another's there. It SHALL change no carried
candidate kept under another key. A later cycle that reads that mark SHALL offer the candidate to
triage although the mark has passed it.

#### Scenario: A carried candidate is offered although the mark has passed it

- **WHEN** a cycle begins and an earlier cycle carried a candidate whose call failed
- **THEN** that candidate is offered to triage even though its `updatedAt` is below the source's
  mark

#### Scenario: Another source's carried candidates are left alone

- **WHEN** a cycle saves the marks of its own sources, and candidates are carried under a key that is
  not one of theirs
- **THEN** those candidates are still carried afterwards

### Requirement: A carried candidate is read by its identity

A cycle SHALL read each candidate it carries from the tracker by the candidate's identity, whether
or not a source's query returns it, because a query may no longer match an item that was closed or
relabelled.

#### Scenario: A carried item is closed

- **WHEN** a carried item was closed since its triage call failed, and its source's query returns only
  open items
- **THEN** the next cycle reads the item, skips it as closed, and stops carrying it

### Requirement: A carried candidate never holds the source mark

A carried candidate SHALL NOT hold its source's mark back, whatever keeps a cycle from triaging or
claiming it. This is an exception to *A candidate left untriaged is not a candidate triage decided
about*, because the mark has already passed the candidate, and pulling the mark back below it would
have every item decided since triaged again.

#### Scenario: No seat can pay when a carried candidate is offered

- **WHEN** a cycle offers a carried candidate, and no seat can pay for its triage call
- **THEN** the source's mark does not move back, and the candidate is still carried

### Requirement: Losing the carried record loses its candidates

Losing the record of carried candidates from the state branch SHALL cost no more than those
candidates, each of which no cycle triages again until its item changes. This is an exception to
*State is a cache and correctness never depends on it*, under which losing state costs only repeated
calls.

#### Scenario: A carried record that is lost

- **WHEN** the record of a carried candidate vanishes from the state branch, and the source's mark
  does not
- **THEN** the candidate stays below its source's mark and is not offered again until its item changes

### Requirement: A carried candidate clears once a cycle decides about it

The record of a carried candidate SHALL clear as soon as a cycle claims the candidate, or triage
decides to skip it. It SHALL clear too where one of the checks a cycle makes before triage skips the
candidate for a reason that would not hold the mark back for a candidate that is not carried, such
as the item being closed.

#### Scenario: A carried candidate clears when something is decided about it

- **WHEN** a cycle claims a carried candidate, triage skips it, or a check before triage skips it as
  closed
- **THEN** the candidate stops being carried
- **AND** a later cycle does not offer it again unless the item itself changes

#### Scenario: A carried candidate is chosen and not claimed

- **WHEN** triage decides that a carried candidate is to be worked, and the cycle's budget runs out
  before the candidate is claimed
- **THEN** it is still carried, and a later cycle offers it again

#### Scenario: A skip that only waits

- **WHEN** a person told Igor to stop working on a carried candidate's item, and a cycle skips the
  candidate because Igor waits a set time after such a stop
- **THEN** it is still carried

### Requirement: The number of carried candidates is bounded

The number of candidates carried SHALL be bounded, because a candidate whose own content reproduces
the fault never reaches a decision. Where the bound sheds a candidate, it SHALL shed the one carried
longest, rather than one whose call began failing recently.

#### Scenario: The bound sheds what has been carried longest

- **WHEN** more candidates would be carried than the bound allows
- **THEN** what is shed is what has been carried longest, not what failed most recently

### Requirement: A candidate the bound sheds is reported

Where the bound on carried candidates sheds one, that candidate is lost, because its source's mark
has already passed it. The cycle SHALL report what it stopped carrying where a person watching the
run sees it, and SHALL NOT write it only to the cycle's record on the state branch.

#### Scenario: A shed candidate is reported to whoever watches the run

- **WHEN** the bound sheds a carried candidate
- **THEN** the cycle reports that it stopped carrying it where a person watching the run sees it

### Requirement: Carried candidates do not starve fresh ones

Carried candidates SHALL NOT prevent a cycle reaching candidates it has never triaged. A cycle that
is offered more carried candidates than it has capacity for SHALL still triage fresh ones, though
that leaves older ones untriaged. This is an exception to *A candidate left untriaged is not a
candidate triage decided about*, under which a cycle that reaches its cap leaves the newest
candidates untriaged.

#### Scenario: Carried candidates do not starve fresh ones

- **WHEN** a cycle is offered more carried candidates than its triage capacity would leave room for
- **THEN** it still triages candidates it has never triaged before
