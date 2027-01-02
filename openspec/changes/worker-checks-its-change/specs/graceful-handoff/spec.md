## ADDED Requirements

### Requirement: A handoff with nothing changed quotes the worker's report

Where a worker that was not resolving a conflict changed nothing and its run did not fail, the handoff SHALL quote
everything the worker reported, up to the limit in *A very long report is cut, and the handoff says so*.
It SHALL leave out a result that states an error, because that text is the provider's and explains
nothing about the item. The quotation SHALL follow all that Igor itself writes in the handoff.

#### Scenario: A short answer comes before a longer paragraph

- **WHEN** a worker that changed nothing reports "Already fixed.", and then a longer paragraph
- **THEN** the handoff quotes both, in that order, after Igor's own lines

#### Scenario: The explanation is in the second paragraph

- **WHEN** a worker's report says in its first paragraph that it changed nothing, and in its second why
- **THEN** the handoff quotes both paragraphs

#### Scenario: A result states an error

- **WHEN** a worker emits three results, and only the second states an error
- **THEN** the handoff quotes the first result's text, followed by the third's

#### Scenario: Nothing is left to post

- **WHEN** a worker that changed nothing reported no text, or only results that state an error
- **THEN** the handoff says that the Igor read the item and found nothing it could usefully change
- **AND** it quotes nothing

### Requirement: A very long report is cut, and the handoff says so

Where the text to quote is longer than 4,000 characters, the handoff SHALL quote only its start, and
SHALL say that the report is too long to post whole. The quoted start SHALL hold from 2,000 to 4,000
characters. Within that range it SHALL end at the last place where a paragraph ends, or else where a
line ends, or else between two words, or else at 4,000 characters.

#### Scenario: A very long report is cut

- **WHEN** a worker that changed nothing reports 15,000 characters in short paragraphs
- **THEN** the handoff quotes at most 4,000 characters, ending with a whole paragraph
- **AND** the line that introduces the quotation says that the report is too long to post whole

#### Scenario: A short paragraph comes before a very long list

- **WHEN** a worker that changed nothing reports a paragraph of 13 characters, and then a list of 10,000
  characters with no empty line in it
- **THEN** the quoted start ends with the last whole line of the list that fits in 4,000 characters

### Requirement: Igor never obeys or recognizes quoted words

Nothing in the report that a handoff quotes SHALL count as a request to stop an Igor, or as one of the
hidden markers by which an Igor recognizes its own comments.

#### Scenario: The report holds a marker and a stop

- **WHEN** a worker's report holds Igor's claim marker, and a line that mentions the Igor and says "stop"
- **THEN** the handoff that quotes it stops no Igor, and does not count as a claim
