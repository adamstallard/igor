## MODIFIED Requirements

### Requirement: Exactly one Igor takes a due probe, decided by the log after it writes

An Igor finding a probe due SHALL append a probe row and reread the log a probe settle interval
after it lands. It SHALL take that item only if the read shows its row deciding for each condition
key, as *A probe row ends with its run, its own void row or its lapse* says, no run row of the
cooldown meeting or clearing it, and any claim it takes holding, an answer-only run taking none;
else it voids its row. No other Igor SHALL take one for that probe, save as that requirement allows
at midnight.

#### Scenario: Two Igors find the probe due together

- **WHEN** two Igors in one scope read the probe as due, and each appends a probe row
- **THEN** only the Igor whose row comes first in storage order takes an item
- **AND** the other takes no item and appends a void row naming its own row

#### Scenario: A row that lands later does not change who decides

- **WHEN** an Igor's probe row is the oldest that has not ended, and another Igor's row lands after
  it in storage order
- **THEN** the first Igor's row still decides, for every Igor that reads both

#### Scenario: An answer-only probe item whose row decides is taken

- **WHEN** a held mention whose run is answer-only is a condition's probe item, its Igor's probe
  row names the mentioned item, and its reread shows that row deciding and no meeting or clearing
  run row of the cooldown
- **THEN** its Igor takes the item and posts the answer, with no claim, and its run row names its
  probe row

#### Scenario: An answer-only probe item whose row does not decide is not taken

- **WHEN** a held mention whose run is answer-only would be a condition's probe item, and its
  Igor's reread shows another Igor's probe row deciding
- **THEN** its Igor takes no item and voids its probe row
