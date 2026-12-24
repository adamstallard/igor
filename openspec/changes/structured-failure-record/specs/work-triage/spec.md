## ADDED Requirements

### Requirement: A recorded decision carries both ages as numbers

Each entry a cycle records about a candidate, one left untriaged included, SHALL carry the
candidate's age and its idleness as they stood in the cycle that made the entry: the time since the
item was created, and the time since anything last happened on it. Both SHALL be present whichever
stage the candidate reached and whatever the outcome, because which of the two an age limit should
read can be judged only by comparing both across every entry.

#### Scenario: Both ages on every recorded decision

- **WHEN** a cycle writes its decision record
- **THEN** each entry in it carries the candidate's age and its idleness as numbers
- **AND** this holds whatever stage decided the candidate and whatever the outcome was

#### Scenario: Idleness is recorded for an item the age constraint let through

- **WHEN** a candidate passes the age constraint and is decided at a later stage
- **THEN** its idleness at the moment of that decision is readable from its entry

### Requirement: Each age is readable without the reason

A recorded decision's age and idleness SHALL each be readable as a number on its own rather than
phrased inside the reason, because a number inside a sentence cannot be counted, sorted or compared
across entries without a person reading each one.

#### Scenario: The ages are comparable across entries

- **WHEN** an operator inspects decision records over a period
- **THEN** both ages are determinable per decision without reading the reasons one at a time
- **AND** the two can be compared across every decision recorded, not only across the ones an age
  constraint rejected

### Requirement: The ages add to a decision's entry and replace nothing

Adding the ages to an entry SHALL change nothing else in it: the outcome, the stage and the reason
stay as *Every decision records its reason, including skips* requires. The reason SHALL keep saying
what it says: the numbers go beside it, not into it.

#### Scenario: An age-rejected item carries more than its prose

- **WHEN** a candidate is skipped by an age constraint
- **THEN** its entry carries both ages as numbers, separately from the reason
- **AND** the reason still states why it was excluded

### Requirement: Recording the ages changes no age limit

Recording the ages SHALL NOT make idleness a constraint, and SHALL NOT change what an age constraint
filters on.

#### Scenario: Recording idleness does not make it a constraint

- **WHEN** a candidate is idle enough that an idleness constraint would have treated it differently
- **THEN** whether it is skipped is unchanged by its idleness being recorded
