## Purpose

Igor's code runs the prose and bug-hunter steps a role lists around the text its model writes,
and verifies their signatures before it posts the text or commits the change.

## ADDED Requirements

### Requirement: Igor verifies what each skill in a role's list requires

Igor's code SHALL verify a role's published work by its `skills` list, one check per skill:

- **`prose`:** every model-written post SHALL carry a valid `prose ✓` footer, and every commit
  a `Prose:` trailer that matches its staged tree and message.
- **`bug-hunter`:** every commit SHALL carry a `Bug-hunter:` trailer and a `Bug-hunter-Tree:`
  trailer bound to its staged tree, even where nothing was hunted.

#### Scenario: A role listing prose has its posts and commits checked

- **WHEN** a role's `skills` is `[prose]` and it publishes a post and a commit
- **THEN** the post is published only with a valid footer, and the commit only with a matching
  `Prose:` trailer
- **AND** the commit needs no `Bug-hunter:` trailer

#### Scenario: A role listing bug-hunter has its commits checked

- **WHEN** a role's `skills` is `[bug-hunter]`, it publishes a commit, and bug-hunter's first
  triage finds something to hunt
- **THEN** the commit is made only with a `Bug-hunter:` trailer, and a `Bug-hunter-Tree:`
  trailer bound to the staged tree
- **AND** its posts are published without a footer check

#### Scenario: A change bug-hunter's triage skipped still needs the tree trailer

- **WHEN** a role's `skills` is `[bug-hunter]`, bug-hunter's first triage finds nothing to hunt
  in the change, and no extra iteration runs (an *extra iteration* is the one more bug-hunter
  run `task-execution` gives a prose pass's diff that bug-hunter's triage does not skip)
- **THEN** the commit is made only with its `Bug-hunter:` trailer and a `Bug-hunter-Tree:`
  trailer bound to the staged tree

### Requirement: A commit exempt from skill trailers is not checked for them

Igor SHALL make neither the `prose` nor the `bug-hunter` check of *Igor verifies what each skill in
a role's list requires* on a commit that `task-execution` says carries no skill
trailer: one of Igor's own bookkeeping commits, such as a merge, or an offer left by a lost claim.

#### Scenario: A merge commit is not refused for want of a trailer

- **WHEN** a role's `skills` is `[prose, bug-hunter]` and Igor merges the base into its branch
- **THEN** Igor publishes the merge commit, which carries none of the skills' trailers

### Requirement: A role is checked only for the skills it lists

A role SHALL NOT be checked for a skill it does not list, and publishes, for that skill, as it
does without this capability. A listed skill other than `prose` and `bug-hunter` gets no check from this
capability.

#### Scenario: A role listing neither publishes as before

- **WHEN** a role's `skills` lists neither `prose` nor `bug-hunter`
- **THEN** its posts and commits are published with no footer or trailer check

### Requirement: Igor runs prose's calls around the model step that writes

For a role whose `skills` lists `prose`, every text a model step writes for an Igor to publish
SHALL go through prose's pass, except as *Words the code quotes are not signed* and *Text #150's
code writes is not signed* say. It covers pull request descriptions, replies, questions, and any
other model-written post. The *prose pass* is the model step
writing the text between prose's two calls. The *pass token* is the one-use value the first call
prints and the second requires.

#### Scenario: The rule holds on every surface

- **WHEN** an Igor whose role lists `prose` posts model-written text to GitHub, Discord or Linear
- **THEN** the text carries a footer from prose's second call on that text

### Requirement: Igor's code runs both of prose's calls

Igor's code SHALL run both of prose's calls itself, as Igor's service user, from the pinned
skills directory (#174), with `GIT_DIR`, `GIT_WORK_TREE` and `GIT_INDEX_FILE` set to its own
git directory, tree and index, for a post as for a commit. Which tree and index a post that no
worker run precedes uses is open (proposal, *Still open*).

#### Scenario: Igor runs a post's calls with its own git directory

- **WHEN** Igor runs prose's first and second calls for a reply
- **THEN** it runs them as its service user, from the pinned skills directory, with `GIT_DIR`,
  `GIT_WORK_TREE` and `GIT_INDEX_FILE` set to its own git directory, tree and index

### Requirement: No model step runs a prose script or posts

No model step SHALL run a prose script or post, and no worker user SHALL be able to write
prose's token store. `igor run`, where #175 runs every step as Igor's own user, is the
exception to the token-store rule: there the steps can write the store, and the cold reader runs as that user, not as a
worker user.

#### Scenario: No model step posts

- **WHEN** a model step has a reply ready
- **THEN** it hands the reply to Igor's code, which signs and posts it, and makes no post itself

#### Scenario: A worker cannot issue a token

- **WHEN** a model step running as a worker user tries to write a file into prose's token store
- **THEN** the write fails, and no token exists that Igor's first call did not issue

### Requirement: Igor runs prose's first call before the step writes

The first call, `prose sign` for a post, SHALL run before the step writes, with the reader goals
a model wrote for that post, passed in a file (`--goals-file`), never on a command line. Igor
SHALL give the step the rules and the pass token the first
call prints, in its prompt on stdin, which SHALL tell it to quote untrusted text, such as an
item's or a person's words, in code spans.

#### Scenario: Untrusted text is quoted in a code span

- **WHEN** a model step writes a reply that quotes a commenter's words holding `@someone`
- **THEN** its prompt told it to quote those words in a code span, where the mention notifies
  no one

### Requirement: Igor reads every goals file, and a commit message goes through prose check

Igor SHALL read every goals file a model step writes, for a post or a commit, as #175's *Every file
read from the worker is a regular file with one link* requires of every file the worker user
wrote, and SHALL count a missing or empty goals file as a failed attempt. Which step a commit's
failed goals file goes back to is open (proposal, *For Adam* 2). A commit message goes through
prose's two calls with `prose check` in place of `prose sign`, as `task-execution` requires.

#### Scenario: A missing or empty goals file is a failed attempt

- **WHEN** the goals file a model step was to write for a reply is missing or empty
- **THEN** Igor counts a failed attempt

### Requirement: A post no worker run precedes gets its goals from a first turn

Where no worker run precedes a post, the step that writes the
post SHALL write its goals file in a first turn, before the first call, into an outbox Igor
gives it, and Igor SHALL resume that session (`claude -p --resume`) after the first call, with
the same `HOME` as the first turn, since the session is stored in that home.

#### Scenario: The step writes with the rules Igor's first call printed

- **WHEN** a model step is to compose a post that no worker run precedes
- **THEN** the step's first turn writes the post's goals file, and Igor runs `prose sign`'s
  first call on that file
- **AND** Igor resumes the step's session with the rules and the pass token the first call
  printed, in its prompt on stdin
- **AND** Igor, not the step, runs the second call on the post the step hands back

### Requirement: Igor runs prose's second call after a cold read

The second call, `prose sign --pass <token>`, SHALL run on the text the step hands back, on
stdin. Before it signs, Igor SHALL run a fresh model step whose whole prompt is the cold-read
brief it prints, exactly as printed, and SHALL give its report to the writing step, which SHALL
fix every finding and answer each line. Igor SHALL then run the second call again, on the fixed
text, with the report and answers; it appends a `prose ✓ <hash>` footer computed over that
text.

#### Scenario: A signature waits for a cold read

- **WHEN** Igor runs the second call on a reply and it prints a cold-read brief
- **THEN** a fresh model step reads the brief as its whole prompt, and the step that wrote the
  reply fixes what that read names
- **AND** Igor runs the second call again with the report and the answers, and only then has a
  signed reply

### Requirement: Text the Igor signs is redacted before it is signed

Credential redaction, #217's *Credential redaction replaces every credential the Igor knows*, SHALL
run over each text the Igor signs, a commit message included, before the text is signed, so that the
signature covers the text as posted. Where the redaction stands among prose's calls is open (proposal, *Still
open*).

#### Scenario: A signed reply quoting a token verifies as posted

- **WHEN** a model step writes a reply that quotes a GitHub token the Igor minted
- **THEN** the text signed holds `[redacted]` where the token was, and the reply posted is that text,
  which its footer verifies

### Requirement: The cold reader only reads

The cold reader SHALL run as the user the worker runs as, with no tool but Read on the worker's working
tree and on the skills directory for a commit, and no tool but Read on the skills directory for a post. Every
model step SHALL be granted Read on the skills directory: `skills_dir`, or where it does
not exist, the plugin directory `igor run` assembles (#174).

#### Scenario: The cold reader can only read

- **WHEN** Igor starts the cold reader for a commit
- **THEN** it runs as the user the worker runs as, can read the tree and the skills directory, and can run
  no command and edit no file

### Requirement: A kept answer to the cold read fails the check

The answers file answers each finding of the cold read, and each *understood line*, in which the
cold reader says what it took an item to mean. Where the file answers a finding with anything but `fixed`, or
an understood line with anything but `matches` or `fixed`, Igor SHALL count a failed check and SHALL
NOT pass the file to prose. Igor SHALL also count a failed check when prose's
second call, run with the answers, refuses for any reason.

#### Scenario: A kept finding is refused before prose sees it

- **WHEN** the answers file answers finding 3 with `3. kept (asked): the wording is clear`, the
  form prose's dispositions file gives a finding a person chose to keep
- **THEN** Igor counts a failed check and does not run the second call with it
- **AND** the text goes back to the step that wrote it

### Requirement: Text the code assembles is not signed

Text the code assembles from recorded state is not signed, and SHALL NOT be held to prose's
pass: handoffs, stop receipts and claim messages. `graceful-handoff` stays as it is.

#### Scenario: A handoff needs no model call

- **WHEN** an Igor hands off an item after its budget is exhausted, so no model call is possible
- **THEN** the code posts the handoff it assembled from recorded state, without a signature

### Requirement: Text #150's code writes is not signed

Text that Igor's code writes because `two-phase-workflow` requires it SHALL NOT be signed, even where
it quotes a run's words. In a pull request's body it SHALL stand in the opening block, and in a reply
outside the signed part, so that the signed part verifies. A handoff, a notice, and what #150's *late
finish* writes for a run that died after its push hold no signed part.

#### Scenario: A read's finding left open stands outside the signed description

- **WHEN** a two-phase run of a role that lists `prose` leaves a finding of its consistency read open
- **THEN** the body shows the finding in the opening block, unsigned, and `prose verify-post`
  accepts the description beneath it

#### Scenario: A reply lists the paths left out beneath its signed part

- **WHEN** a revision left two paths out of what it published, and its role lists `prose`
- **THEN** the reply holds the worker's text with its footer, and the code's list of the two paths
  outside the signed part

### Requirement: Words the code quotes are not signed

Someone's words that code-assembled text quotes are not signed either, and SHALL NOT be held
to prose's pass:

- bug-hunter's open decisions, in a pull request body's opening block (`task-execution`);
- the worker's reason for declining, quoted in a handoff;
- a person's request, in an issue Igor opens for them from chat, or from a mention under
  `mention-work`, the change that lets a mention start work (#257).

#### Scenario: A quoted reason for declining is not signed

- **WHEN** the code posts a handoff that quotes the worker's reason for declining
- **THEN** the quoted reason is posted as part of the handoff, with no signature of its own

### Requirement: The code verifies text before it publishes it

For a role whose `skills` lists `prose`, the code that publishes a model-written text SHALL run
`prose verify-post` on the exact text it is about to send, and MUST NOT publish text that
fails.

The code SHALL publish the verified text exactly. A pull request body is the one place the
code adds lines around it, and `task-execution`'s *The pull request description is written for
a reviewer and signed* sets out where they go and which span of the body `prose verify-post`
runs on.

#### Scenario: Signed text is published unchanged

- **WHEN** prose's second call returns text whose footer verifies
- **THEN** the code publishes exactly that text
- **AND** in a pull request body, the span between the opening block and
  `<!-- igor:evidence -->`, or to the end where there is no marker, is exactly that text, and
  anything from the marker on is the evidence section Igor's code assembled

#### Scenario: Text edited after signing is not published

- **WHEN** the text differs from what its footer was computed over
- **THEN** the code does not publish it

#### Scenario: Unsigned text is not published

- **WHEN** the text has no `prose ✓` footer
- **THEN** the code does not publish it

### Requirement: A failed check goes back to the model step, a bounded number of times

When a check fails, the code SHALL return the text to the model step that wrote it, with the
reason, and that step SHALL write it again. A commit's tree or
message mismatch, and a refused minting call, go back to no step, as `task-execution` requires.
After two failed attempts in total, the code SHALL publish none of the text and SHALL record
the failure, with each reason, to the state branch; for an item the Igor claimed, the handoff
the code assembles is still posted (`graceful-handoff`).

#### Scenario: A failure is sent back with its reason

- **WHEN** a text fails verification
- **THEN** the model step receives it back with the reason it failed
- **AND** writes it again, and Igor signs and checks it again

#### Scenario: A refused token gets a new first call

- **WHEN** prose's second call refuses the token for any text, such as a reply
- **THEN** Igor runs the first call again and gives the step the new rules and token

#### Scenario: A commit's tree mismatch goes back to no step

- **WHEN** a commit's uploaded tree differs from the tree its trailers name
- **THEN** no model step receives it back, and the item's failure is recorded

#### Scenario: Repeated failure publishes nothing

- **WHEN** a text for a claimed item fails its second attempt
- **THEN** none of the text is published, and the item gets the code's handoff
- **AND** the failure and its reasons are recorded to the state branch

### Requirement: A signing call may spend into the reserve as a follow-up

Under #150, every model call that signing makes between a worker's end and the run's push, the calls
of a commit's steps included, SHALL be passed to the budget gate as a call that follows the latest
model run before it, the worker's, a read's, a fix round's or the archive step's. #150's *A call
admitted with the run before it may spend into the reserve* then lets the gate admit it on that run's
seat.

#### Scenario: A cold read runs though the worker used up the seat's headroom

- **WHEN** a worker's run has ended under #150, and the role's only seat is then refused only
  because its remaining budget is held in reserve
- **THEN** the gate admits the calls that sign the commit and the description on that seat

### Requirement: A signing call no seat can take is no failed attempt

Under #150, where the budget gate refuses a signing step's call, or a seat's limit cuts the call off,
the step SHALL count neither as a failed attempt nor as a step that could not run. The run waits and
goes on as *A run waits for a seat in its process for up to an hour* and *A step the gate still
refuses costs the run and not the item* say.

#### Scenario: A description left unsigned for want of a seat does not hand the item off

- **WHEN** the gate refuses the cold read of a first run's description for the hour the run waits
- **THEN** the run pushes nothing, records no failed attempt and posts no handoff
- **AND** a later cycle takes the item

### Requirement: A signing call the provider refuses for a limit marks its seat full

Where the provider refuses a signing step's model call because the seat's usage limit for a window is
reached, the Igor SHALL record an observation of that window at 100%, as `seat-budget`'s *An observation records how full a
window was, and when it resets* has it for a worker's run, so that the gate admits no further call on
that seat until the window resets.

#### Scenario: A refused prose pass marks the seat's window full

- **WHEN** the provider refuses the prose pass because the seat's session window is exhausted
- **THEN** an observation at 100% of that window is recorded, with the reset the provider stated

### Requirement: A signing step that cannot run stops the role once it recurs

Under `igor serve`, where a signing step cannot run for a cause that needs a person, such as a
missing script of prose's or bug-hunter's, the run SHALL publish nothing it could not sign. Its
handoff SHALL name the script and record the cure key `instance:<role>@<host>:signing`, `stuck-conditions`' name for what
would cure the fault. The key's scope SHALL be the role's processes on that host. No other key is
recorded for that fault. `stuck-conditions` says when it stops the role and clears.

#### Scenario: A missing prose script stops the role after it recurs

- **WHEN** prose's script is missing from the skills directory of host `a`, and runs of role
  `dev` have ended there with a handoff recording `instance:dev@a:signing` as often as `stuck-conditions`
  needs to open a condition
- **THEN** the role's processes on host `a` take no new item, and name the key and what would cure it
- **AND** the role's processes on another host go on
