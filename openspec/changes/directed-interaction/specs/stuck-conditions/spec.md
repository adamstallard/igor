## ADDED Requirements

### Requirement: An answer-only probe item is taken without a claim

An answer-only run answers a mention and takes no claim. Where the item one answers is a
condition's probe item, its Igor SHALL take it on the two log checks of *Exactly one Igor takes a
due probe, decided by the log after it writes* alone: its probe row deciding for each condition key
it bids on, and no run row of the cooldown that met the condition or counts as clearing it. The
mentioned item SHALL be the item its probe row names.

#### Scenario: An answer-only probe item whose row decides is taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its Igor's reread
  of the log after its probe row lands shows that row deciding, and no run row of the cooldown
  that met the condition or counts as clearing it
- **THEN** its Igor takes the item and posts the answer, with no claim, and its run row names its
  probe row

#### Scenario: An answer-only probe item whose row does not decide is not taken

- **WHEN** the item an answer-only run answers would be a condition's probe item, and its Igor's
  reread of the log shows another Igor's probe row deciding
- **THEN** its Igor takes no item and appends a void row naming its own probe row
