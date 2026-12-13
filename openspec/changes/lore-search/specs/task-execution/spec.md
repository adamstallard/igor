## MODIFIED Requirements

### Requirement: Only reversible artifacts are produced

Execution SHALL be confined to the artifact types the role's effective `allow` list permits,
which by default are reversible: draft pull requests and comments. The loop MUST NOT act on a
worker output outside that list, regardless of what the worker produced. The citations and
questions-branch files a run reports are outside the list: `lore-firing` alone governs their push.

#### Scenario: Permitted artifact produced

- **WHEN** a role allows draft pull requests and the worker produces one
- **THEN** the artifact is created

#### Scenario: Disallowed artifact refused

- **WHEN** the worker produces output implying an action outside the role's allow list
- **THEN** the loop does not perform that action
- **AND** the refusal is recorded

#### Scenario: Enforcement is at the loop, not the prompt

- **WHEN** the worker is instructed to stay within the action space but produces output outside it
- **THEN** the action is still refused by the loop

#### Scenario: A citation push needs no allow action

- **WHEN** a role's `allow` list names no action for citations
- **AND** its worker reports a citation that `lore-firing` lets the Igor push
- **THEN** the Igor pushes that citation all the same

#### Scenario: A questions-branch file push needs no allow action

- **WHEN** a role's `allow` list names no action for a questions branch
- **AND** its worker reports a questions-branch file that `lore-firing` lets the Igor push
- **THEN** the Igor pushes that file all the same

### Requirement: Transcripts and outcomes are captured to the state branch

Execution SHALL record the worker transcript, the reported cost, and the outcome. These SHALL
be written to the state branch, never to the destination's default branch. Transcripts of
two kinds of run are not recorded: in place of each, its state-branch path holds only a fixed line, set
by *A flagged run writes no transcript* for a flagged run and by *A run given an answer more private than the lore repository writes a fixed line in place of its transcript* for such a run.

#### Scenario: Transcript persisted off the main line

- **WHEN** execution completes for a run that is neither flagged nor given an answer more private
  than the lore repository
- **THEN** the transcript and outcome are written to the state branch
- **AND** the default branch is unchanged

#### Scenario: Cost recorded per invocation

- **WHEN** the worker reports its cost for an invocation
- **THEN** that figure is recorded and accumulated against the seat

### Requirement: The worker is given an explicit environment holding no credential but its seat's

Execution SHALL build the worker's environment, not inherit the Igor's, with no credential but the
token of the seat the work is charged to: never another seat's token or the credential the Igor
acts on its surfaces with. Where the seat's token source yields none, execution SHALL fail naming
that source and spawn no worker. Besides that token it SHALL pass only the search path, the worker's home
directory from `pinned-skills` (#174), the host's network settings and `IGOR_RUN`.

#### Scenario: The surface credential is absent

- **WHEN** a worker is spawned while the Igor holds a code-host token
- **THEN** that token is not in the worker's environment

#### Scenario: Only the chosen seat's token is present

- **WHEN** several seats are declared and one is chosen for an item
- **THEN** that seat's token is in the worker's environment
- **AND** no other seat's token is

#### Scenario: A seat whose token variable is unset fails loudly

- **WHEN** the chosen seat names a token variable that is not set
- **THEN** execution fails naming the variable
- **AND** no worker is spawned

#### Scenario: A seat whose file or command yields no token fails loudly

- **WHEN** the chosen seat names a file that cannot be read or is empty, or a command that
  fails, prints nothing, or is killed at its timeout
- **THEN** execution fails naming what was tried and why
- **AND** no worker is spawned

#### Scenario: A toolchain still runs

- **WHEN** a worker runs a build or a test in its working tree
- **THEN** the search path, home directory and network settings it needs are present

#### Scenario: The worker learns it runs in an Igor

- **WHEN** a worker is spawned
- **THEN** its environment holds `IGOR_RUN`, as *Execution marks each run for the inquisitor
  skill* sets it

### Requirement: A published artifact is kept mergeable

Where an artifact an Igor produced can no longer merge into its base, the Igor SHALL bring it
up to date, and SHALL do so on the artifact that exists rather than by replacing it. It SHALL
first have the code host merge the base into the artifact's branch. Where that comes out clean
the cycle for the item ends there; where it conflicts, a worker resolves it, except where `work-triage`'s flagged holds keep the
item from any run: there no worker runs until those holds are released.

#### Scenario: A conflict that has cleared costs no model

- **WHEN** the base is merged into an artifact reported as no longer merging, and the merge
  comes out clean after all
- **THEN** the artifact is brought up to date without invoking a worker

#### Scenario: A conflict is resolved, not regenerated

- **WHEN** bringing the base in conflicts
- **THEN** a worker resolves it on the existing artifact
- **AND** the artifact's history and any review on it survive

#### Scenario: An unresolvable conflict is handed off

- **WHEN** a conflict cannot be resolved within the role's action space or budget
- **THEN** the item is handed off, naming the artifact and what stands in the way

#### Scenario: Only the Igor's own artifact

- **WHEN** an artifact that cannot merge was produced by another party
- **THEN** the Igor does not act on it

## ADDED Requirements

### Requirement: Execution marks each run for the inquisitor skill

Execution SHALL set `IGOR_RUN=worker` in each worker's environment, and `IGOR_RUN=igor` in the
environment of an inquisitor run the Igor starts itself. Its value SHALL be one of those two words
and nothing else, and SHALL carry no secret.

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

A flagged run SHALL write no transcript to the state branch. Its transcript path, `transcripts/<tracker>/<repo>/<item>.md` on the state branch, SHALL hold only
the line "Transcript withheld: this run met, or may have met, a sensitive question. See the action
log." Its outcome, its cost and its ledger row SHALL still be written.

#### Scenario: A flagged run stores no transcript

- **WHEN** execution completes for a flagged run
- **THEN** no transcript of it is written to the state branch, and its transcript path holds only
  the withheld line
- **AND** its outcome, cost and ledger row are written

### Requirement: A run given an answer more private than the lore repository writes a fixed line in place of its transcript

Where `lore-firing`'s *A run given an answer more private than the lore repository writes its records without their content* covers a run that is not flagged, the Igor SHALL write to
the run's transcript path, in place of its transcript, only this line, which points to the run's action log
on the state branch:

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

### Requirement: A flagged run publishes no excerpt of its result

The pull request body of a flagged run SHALL carry no excerpt of a worker's result and no link to
a transcript.

#### Scenario: A flagged run publishes no excerpt of its result

- **WHEN** a flagged run publishes a pull request
- **THEN** its body holds no excerpt of the worker's result and no link to a transcript

### Requirement: A flagged run's refusal record keeps only its reason

A *refusal record*, written under `refusals/` on the state branch when the provider's reply names a
usage limit, SHALL keep for a flagged run only the limit and reset time the Igor read, or that the provider
refused. `lore-firing` applies this rule, and the flagged-run ledger-row and names-only log rules, to an unflagged run given
an answer more private than the lore repository. Any other run's refusal record
SHALL keep the provider's whole reply, redacted as #217 redacts state-branch writes.

#### Scenario: A refusal on a flagged run keeps only its reason

- **WHEN** the provider refuses a flagged run
- **THEN** its refusal record holds the limit and reset time Igor read, and none of the provider's
  text

#### Scenario: A refusal Igor could not parse says only that the provider refused

- **WHEN** the provider refuses a flagged run, and Igor read neither a limit nor a reset time
- **THEN** the refusal record says only that the provider refused the run

#### Scenario: A refusal on any other run keeps the provider's reply

- **WHEN** the provider refuses a run that is neither flagged nor given an answer more private than
  the lore repository
- **THEN** its refusal record holds the provider's whole reply, redacted

### Requirement: A flagged run's ledger row keeps only names and fixed words

A flagged run's ledger row SHALL keep each command the sandbox denied only as its *name*: its words
up to the first that does not start with a lowercase letter and hold only lowercase letters,
digits and hyphens, and at most three. Its `reason` SHALL hold only fixed words for the kind of reason, such as `error`,
`needs a person` or `silent after 10m`, never text the run produced. The row SHALL list no path the worker changed, only how many.

#### Scenario: A flagged run's ledger row keeps each denied command by name only

- **WHEN** the sandbox denies `gh issue comment 12 --body "…"` in a flagged run
- **THEN** the run's ledger row records the denied command as `gh issue comment`

#### Scenario: Any other run's ledger row keeps a denied command whole

- **WHEN** the sandbox denies `gh issue comment 12 --body "…"` in a run that is not flagged and
  whose ledger row `lore-firing` does not make a flagged run's
- **THEN** the run's ledger row records the whole command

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

### Requirement: A flagged run names no path it changed

Where another requirement has a run's recorded outcome or handoff name the paths its worker
changed, as for a worker killed mid-edit, a file whose name is not valid UTF-8 or a path the run
restored, a flagged run's outcome or handoff SHALL give only how many, since a path a worker chose
can hold the words of the sensitive question the run stopped on.

#### Scenario: A flagged run killed mid-edit records how many paths it changed

- **WHEN** a flagged run's worker is killed after changing two files
- **THEN** its recorded outcome says two paths changed, and names neither

#### Scenario: A flagged run's handoff over a restored path names none

- **WHEN** a flagged run's output would undo the base branch's change to a path, so the item is
  handed off rather than published
- **THEN** its handoff says how many such paths there are, and names none

### Requirement: A flagged run's action log keeps names only

Where a run keeps a log of its model steps' tool calls, a flagged run's log SHALL keep only each
call's tool name, a shell command's name, its exit code, and counts and timings, and never more than the log would keep for an unflagged run on that repository.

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

### Requirement: A two-phase run publishes nothing until it ends unflagged

Where #150 runs an execution in two phases, the Igor SHALL write to the state branch none of that
run's worker transcripts, its consistency read's report or its list of changed paths left out of
its commit, and open no pull request for it, until the whole run ends unflagged, since a flag can
come in its fix round. A run cut short SHALL start over, since resuming would need what it had
written to the state branch.

#### Scenario: A two-phase run flagged in its fix round has published nothing of its first worker

- **WHEN** a two-phase run's first worker finishes, its consistency read runs, and its fix round
  reports the flag
- **THEN** no transcript of any of its worker runs, no report of its read and no path left out of
  its commit is on the state branch, and no pull request of the run was opened

### Requirement: A run's ledger row is the row that records its end

Where a requirement names a run's ledger row, it SHALL mean the row that records the run's end:
a run's one run row, or for a two-phase run the row #150 counts as its run row, which is the
handoff's entry where a refused draft's step row failed to write. Code reading the ledger SHALL
take the counts, execution id, `reason` and flagged mark that requirements put in a run's ledger
row from that row only, never from a refused draft's step row that lands after the handoff's
entry.

#### Scenario: A refused draft's late step row is not read as the run's ledger row

- **WHEN** a refused draft's step row gets no answer on its last try, so the run writes the
  handoff's entry as the row that records its end, and the step row, which the code host had stored after all,
  then appears in the ledger with the run's counts, execution id, `reason` and flagged mark
- **THEN** code reading the ledger takes those from the handoff's entry, and reads the step row
  as no run

### Requirement: A two-phase run's flagged limits bind its ending row and every row after the flag

Where #150's *A two-phase probe run writes its run row at the step that observes its key* has a
run write a row while the run may yet be flagged, such as the row a spec-check probe writes
when it starts the spec-check script, that row SHALL hold no denied command and no changed path. A row written as the run ends
SHALL keep the run's denials as any run's row does. Once the run is flagged, *A flagged run's
ledger row keeps only names and fixed words* SHALL bind every row written after the flag.

#### Scenario: A probe's early row holds no denied command, and the ending row keeps names only

- **WHEN** a two-phase run that is the probe of `stuck-conditions`' spec-check condition, testing
  whether that condition still holds, writes an early row when it starts the spec-check script,
  and its later fix round meets a question about a secret, so the run is flagged
- **THEN** the early row holds no denied command and no changed path
- **AND** the row that ends the run keeps each denied command by name only and names no changed
  path

#### Scenario: A refused draft's single row, which records the step and ends the run, keeps the run's denials

- **WHEN** a two-phase run is the probe of `stuck-conditions`' drafts condition, the code host
  refuses its draft, and its role's `allow` lacks `pr`, so it cannot open the pull request ready
  instead and the run ends at the refusal, writing one row that both records the drafts key's step
  and ends the run
- **AND** the run is not flagged, and was given no answer more private than the lore repository,
  since `lore-firing` gives a run given such an answer a flagged run's ledger row, flagged or not
- **THEN** that row keeps each command the sandbox denied, whole, as any run's row does

#### Scenario: A refused draft's step row that lands after the handoff's entry keeps the run's denials

- **WHEN** a refused draft's step row, written as the run ends, has its write fail, so the run
  writes the handoff's entry as its ending row, and the step row then lands after it anyway
- **THEN** both rows keep the run's denials as any run's row does, since neither was written while
  the run could yet be flagged
