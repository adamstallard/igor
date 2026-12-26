## ADDED Requirements

### Requirement: A citation or questions-branch file a run reports needs no allow action

The Igor SHALL push each citation and questions-branch file a run reports wherever `lore-firing`
lets it, whatever the role's effective `allow` list names. This is an exception to *Only
reversible artifacts are produced*, which confines execution to the artifact types `allow` permits.

#### Scenario: A citation push needs no allow action

- **WHEN** a role's `allow` list names no action for citations
- **AND** its worker reports a citation that `lore-firing` lets the Igor push
- **THEN** the Igor pushes that citation all the same

#### Scenario: A questions-branch file push needs no allow action

- **WHEN** a role's `allow` list names no action for a questions branch
- **AND** its worker reports a questions-branch file that `lore-firing` lets the Igor push
- **THEN** the Igor pushes that file all the same

### Requirement: Execution marks each run for the inquisitor skill

Execution SHALL set `IGOR_RUN=worker` in each worker's environment, and `IGOR_RUN=igor` in the
environment of an inquisitor run the Igor starts itself. Its value SHALL be one of those two words
and nothing else, and SHALL carry no secret. Passing `IGOR_RUN` is an exception to *The worker is given an
explicit environment holding no credential but its seat's* and to #171's *Nothing beyond a
toolchain's needs is passed*.

#### Scenario: A worker's environment marks it as in an Igor's run

- **WHEN** a worker is spawned
- **THEN** its environment holds `IGOR_RUN=worker`, and that variable holds nothing else

#### Scenario: The Igor's own inquisitor run is marked as in an Igor's run

- **WHEN** the Igor runs the inquisitor skill itself, with no worker
- **THEN** that run's environment holds `IGOR_RUN=igor`

### Requirement: The Igor's own inquisitor run is held to a worker's rules

When the Igor runs the inquisitor skill itself, with no worker, that run SHALL search only through
`igor lore-search`, and every rule for a worker's report, flag, citations and questions-branch
files SHALL apply to it as to a worker's run.

#### Scenario: The Igor's own inquisitor run searches through igor lore-search

- **WHEN** the Igor runs the inquisitor skill itself, and an
  entry outside the role's scope matches the question
- **THEN** the inquisitor skill's first filter, its lore search, goes through `igor lore-search`, and that entry is not shown

#### Scenario: The Igor's own inquisitor run that met a categorized question is flagged

- **WHEN** the Igor runs the inquisitor skill itself and meets a question with a category
- **THEN** the run is flagged, writes no transcript, and pushes no citation

### Requirement: A worker reports the categories its run met

During a run, the worker SHALL report a flag listing each category it met, from shared-skills'
list `vulnerability`, `secret` and `personal`, each once. It SHALL mark each category that belongs
to a question the run stopped on, and hold no question or answer. The Igor SHALL take a value as a category only when
it is exactly one of those words.

#### Scenario: The worker's report of a categorized question names only its category

- **WHEN** a worker's run met a `secret` question it decided, then stopped on a `personal`
  question
- **THEN** the flag lists `secret` and `personal`, each once, with `personal` marked as the
  stopped question's
- **AND** it holds no question or answer

#### Scenario: A value outside the list is no category

- **WHEN** a worker's flag lists `secret; see attached`
- **THEN** the Igor records no category for that value, and the run is flagged all the same

### Requirement: A run is flagged when it met a category or lacks its completed report

A run, the whole execution of an item, SHALL be *flagged* when any of its worker runs reports a flag that lists any value, a category or
not, or when a worker run ends before the Igor has that run's *completed report*: its whole report, holding among the rest its citations and its flag, marked by the worker as
whole, written to the outbox the `worker-user`
change defines. A report the Igor cannot tell is whole SHALL count as not
completed. The provider's own reply is no report.

#### Scenario: A report the Igor cannot tell is whole counts as cut short

- **WHEN** the provider refuses a run over a usage limit
- **AND** the worker's report reached the Igor without the worker's mark that it is whole
- **THEN** the run is flagged

#### Scenario: A worker run that ends without its completed report counts as flagged

- **WHEN** a worker run goes silent or is stopped before the Igor has its completed report
- **THEN** the run is flagged

### Requirement: A two-phase step cut off from outside flags nothing for its missing report

A model step of #150's two-phase run is *cut off from outside* when a seat's limit, a person's
stop, #228's stop on a condition, the loss of the run's claim, a removed seat file or the death of
the Igor's process ends it. Such a step SHALL flag nothing for lacking its completed report, an
exception to *A run is flagged when it met a category or lacks its completed report*.

#### Scenario: A read a seat's limit cut off flags nothing

- **WHEN** a seat's limit cuts a first run's consistency read off before its whole report, and
  #150 runs the read again on another seat, which sends its whole report with no flag
- **THEN** the run is not flagged, and nothing the cut-off read wrote is kept or published

#### Scenario: A fix round a stop ends flags nothing

- **WHEN** a person's stop is said on the item while a revision's fix round runs, before its
  whole report, and no other step has flagged the run
- **THEN** the run is not flagged, and nothing the fix round wrote is kept or published

#### Scenario: A read whose seat file is removed flags nothing

- **WHEN** a revision's consistency read is ended because its seat's file is removed, and #150
  runs the read again on another seat, which sends its whole report with no flag
- **THEN** the run is not flagged, and nothing the first read wrote or ran is kept or published

#### Scenario: An archive step a lost claim ends flags nothing

- **WHEN** a phase-two run's claim is found lost while its archive step runs, and no other step
  has flagged the run
- **THEN** the run is not flagged, the draft pull request the run offers holds nothing the
  archive step wrote, and the run's action log holds no entry of that step

#### Scenario: A fix round the Igor's process dies during flags nothing

- **WHEN** the Igor's process dies while a first run's fix round runs
- **THEN** nothing of the run is published, and no flagged hold is put on the item

#### Scenario: A read that exits on its own without its whole report still flags the run

- **WHEN** a two-phase run's consistency read exits by itself, with no seat's limit, stop, lost
  claim, removed seat file or death of the Igor's process ending it, before it has written its
  whole report
- **THEN** the run is flagged

### Requirement: Nothing a cut-off two-phase step wrote or ran is kept

The Igor SHALL keep and publish nothing a two-phase step cut off from outside wrote or ran, no
change, report, transcript or action-log entry, an exception to #188's *The action log covers
every model step of the run*.

#### Scenario: A fix round a seat's limit cut off leaves no entry

- **WHEN** a seat's limit cuts off a revision's fix round after it ran `npm test`
- **THEN** the run's action log holds no entry for that call

### Requirement: A flag a cut-off step wrote still flags the run

A flag in what a two-phase step wrote before it was cut off from outside SHALL still flag the run,
an exception to *Nothing a cut-off two-phase step wrote or ran is kept*.

#### Scenario: A flag a cut-off step wrote still flags the run

- **WHEN** a seat's limit cuts a fix round off after it wrote the flag into its report, and before
  it marked the report whole
- **THEN** the run is flagged, and nothing else the fix round wrote is kept or published

### Requirement: Every model step of an execution counts as a worker run

Each model step igor runs in an execution besides its worker runs, such as one that writes a
pull request body, SHALL send a completed report as a worker does and count as a worker run,
except a step that runs a prompt fixed in igor's code and is given no text of the item, its
repository or an earlier run.
Every rule for a flagged run SHALL cover the whole execution, any summary of an earlier worker run
included.

#### Scenario: An execution counts as flagged when any of its worker runs does

- **WHEN** an execution starts two worker runs, and the second reports the flag or ends before
  the Igor has its completed report
- **THEN** no transcript of either is written, and a pull request the execution publishes holds
  no summary or excerpt of either

#### Scenario: A later model step that meets a category flags the execution

- **WHEN** a worker run completes its report without the flag, and the step that writes the pull
  request body reports the flag
- **THEN** the execution is flagged

#### Scenario: A later model step that sends no completed report flags the execution

- **WHEN** a worker run completes its report without the flag, and the step that writes the pull
  request body ends before the Igor has that step's completed report
- **THEN** the execution is flagged

#### Scenario: A fixed-prompt step on no item text is not a worker run

- **WHEN** after a worker run, igor runs a model step whose prompt is fixed in its code and holds
  no text of the item, its repository or the worker run, and that step sends no report
- **THEN** the execution is not flagged for that step

### Requirement: A flagged run writes no transcript

A flagged run SHALL write no transcript to the state branch, an exception to *Transcripts and outcomes are captured to the state branch*. Its transcript path, `transcripts/<tracker>/<repo>/<item>.md` on the state branch, SHALL hold only
the line "Transcript withheld: this run met, or may have met, a sensitive question. See the action
log." Its outcome, its cost and its ledger row SHALL still be written.

#### Scenario: A flagged run stores no transcript

- **WHEN** execution completes for a flagged run
- **THEN** no transcript of it is written to the state branch, and its transcript path holds only
  the withheld line
- **AND** its outcome, cost and ledger row are written

### Requirement: A run given an answer more private than the lore repository writes a fixed line in place of its transcript

Where `lore-firing`'s *A run given an answer more private than the lore repository writes its
records without their content* covers a run that is not flagged, the Igor SHALL write only this
line to the run's transcript path, in place of its transcript, an exception to *Transcripts and
outcomes are captured to the state branch*. The line points to the run's action log on the state
branch:

```text
Transcript withheld: this run was given an answer from a more private repository. See the action log.
```

#### Scenario: A run given an answer more private than the lore repository names why its transcript is withheld

- **WHEN** `file-answer` gives a run on an item of the public `o/web` the answer to a question on
  the private `o/api`, and the lore repository is public
- **THEN** the run's transcript path holds only the line above

#### Scenario: A flagged run given an answer more private than the lore repository keeps the flagged line

- **WHEN** a run that `file-answer` gave an answer more private than the lore repository is also
  flagged
- **THEN** its transcript path holds only the line *A flagged run writes no transcript* sets

### Requirement: A flagged run's records and posts hold none of its text

What igor writes or posts about a flagged run, on the state branch or in a pull request body,
comment, reply or label, SHALL hold no text, path, argument or output its model steps produced or
read, only igor's fixed words, command names, counts, timings, and kinds of reason or outcome such
as `error`. This holds too in records and posts other changes add, an exception to each rule that
would put such text in them. It does not hold in the
commits the run pushes, which are its work.

#### Scenario: A flagged run publishes no excerpt of its result

- **WHEN** a flagged run publishes a pull request
- **THEN** its body holds no excerpt or summary of the worker's result and no link to a transcript

#### Scenario: A table another change adds to a flagged run's pull request names commands only

- **WHEN** a flagged run's pull request body holds a table, added by another change, of the
  commands the sandbox denied and the paths outside the item's scope
- **THEN** the table names each denied command only by its name, as *A flagged run's ledger row
  keeps only names and fixed words* defines a command's name, and gives the number of such paths,
  naming none

### Requirement: A flagged run gives only a count of its paths

Where *A limit does not destroy what the worker already produced*, *A change is not published
under a name that is not text*, *A base change is undone only where the resolution says so* or
#150's two-phase workflow makes a run's outcome, handoff, reply or pull request body name paths,
a flagged run's SHALL give only the number of paths, an exception to each rule listed here.

#### Scenario: A flagged run killed mid-edit records how many paths it changed

- **WHEN** a flagged run's worker is killed after changing two files
- **THEN** its recorded outcome says two paths changed, and names neither

#### Scenario: A flagged run's handoff over a restored path names none

- **WHEN** a flagged run's output would undo the base branch's change to a path, which this spec
  hands off rather than publishes
- **THEN** its handoff says how many such paths there are, and names none

#### Scenario: A flagged run's file with a name that is not text is not named

- **WHEN** a flagged run changes a file whose name is not valid UTF-8, so the item is handed off
  rather than published
- **THEN** its handoff says one path has a name that is not text, and names no path

#### Scenario: A two-phase run flagged in its fix round names no left-out path

- **WHEN** a two-phase run left two changed paths out of its commit, and its fix round reports
  the flag
- **THEN** as the run ends, its reply on the pull request and the pull request's body, wherever
  either would name left-out paths, say two paths were left out and name neither

### Requirement: A flagged run's refusal record keeps only its reason

A *refusal record*, written under `refusals/` on the state branch when the provider's reply names a
usage limit, SHALL keep for a flagged run only the limit and reset time the Igor read, or, where it
read neither, only that the provider refused.

#### Scenario: A refusal on a flagged run keeps only its reason

- **WHEN** the provider refuses a flagged run
- **THEN** its refusal record holds the limit and reset time Igor read, and none of the provider's
  text

#### Scenario: A refusal Igor could not parse says only that the provider refused

- **WHEN** the provider refuses a flagged run, and Igor read neither a limit nor a reset time
- **THEN** the refusal record says only that the provider refused the run

### Requirement: Any other run's refusal record keeps the provider's reply

The refusal record of a run that is not flagged, and whose refusal record `lore-firing`'s second
private-answer rule, *A run given an answer more private than the lore repository keeps a flagged
run's log, ledger row and refusal record*, does not make a flagged run's, SHALL keep the provider's
whole reply, redacted as #217 redacts state-branch writes, except as *A refusal record #220
withholds keeps only its reason* sets out.

#### Scenario: A refusal on any other run keeps the provider's reply

- **WHEN** the provider refuses a run that is neither flagged nor given an answer more private than
  the lore repository
- **THEN** its refusal record holds the provider's whole reply, redacted

### Requirement: A refusal record #220 withholds keeps only its reason

Where #220's *Nothing from a private repository is written to a public state branch* withholds a
run's content, the run's refusal record SHALL keep only what a flagged run's does.

#### Scenario: A withheld run's refusal keeps only the limit and reset time

- **WHEN** #220 withholds the content of an unflagged run that the provider refuses over a usage
  limit
- **THEN** its refusal record holds only the limit and the reset time Igor read

### Requirement: A flagged run's ledger row keeps only names and fixed words

A flagged run's ledger row SHALL keep each command the sandbox denied only as its *name*: its words
up to the first that does not start with a lowercase letter and hold only lowercase letters,
digits and hyphens, and at most three. Its `reason` SHALL hold only fixed words for the kind of reason, such as `error`,
`needs a person` or `silent after 10m`, never text the run produced. The row SHALL list no path the worker changed, only how many.

#### Scenario: A flagged run's ledger row keeps each denied command by name only

- **WHEN** the sandbox denies `gh issue comment 12 --body "…"` in a flagged run
- **THEN** the run's ledger row records the denied command as `gh issue comment`

#### Scenario: Any other run's ledger row keeps a denied command whole

- **WHEN** the sandbox denies `gh issue comment 12 --body "…"` in a run that is not flagged, that
  no rule of `lore-firing` gives a flagged run's ledger row, and whose content #220 does not
  withhold
- **THEN** the run's ledger row records the whole command, as `task-execution` already has it

#### Scenario: A flagged run's ledger row keeps only the kind of its reason

- **WHEN** a flagged run ends with a thrown error whose message quotes the item's text
- **THEN** the row's `reason` holds only `error`, and the row gives how many paths the worker
  changed but names none

#### Scenario: A flagged run killed for a limit keeps the limit's kind and duration

- **WHEN** a worker is killed after producing nothing for 10 minutes
- **THEN** the row's `reason` names only the kind of hang and the duration, such as `silent after
  10m`

#### Scenario: A question that cannot be kept is recorded in fixed words

- **WHEN** a flagged run stops on a question, and the Igor cannot keep it on its host
- **THEN** the row's `reason` is `needs a person, question not kept`, with no path and no text of
  the question

### Requirement: A flagged run's action log keeps names only

Where a run keeps a log of its model steps' tool calls, a flagged run's log SHALL keep only each
call's tool name, the *name* of a shell command as the ledger-row rule below defines it, the
call's exit code, and counts and timings. It SHALL never keep more than #188 keeps for an
unflagged run on that repository, which for a private repository in a public store is no log.
This is an exception to #188's *An action log entry records one tool call and its result*.

#### Scenario: A flagged run's action log keeps names only

- **WHEN** a flagged run ran `cat notes.txt`, where an unflagged run's log would keep commands
- **THEN** its log holds the tool name, `cat` and the exit code, and no argument, path, content or
  output

### Requirement: A run's categories reach only the host's question file

The Igor SHALL write the categories of a run's flag, with their marks, only into the question file
`graceful-handoff` keeps on its host, and SHALL NOT write them to the ledger, the state branch, a
comment or a label.

#### Scenario: A reported category reaches only the host file

- **WHEN** a worker reports the flag with the category `secret`, marked as the stopped question's
- **THEN** `secret` appears in the question's file on the Igor's host, with its mark
- **AND** it appears in no ledger row, nothing on the state branch, no comment and no label

