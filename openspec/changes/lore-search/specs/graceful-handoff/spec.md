## MODIFIED Requirements

### Requirement: A handoff states what was done, what remains, and who could continue

A handoff SHALL report the work completed so far, the steps remaining as the Igor understands
them, and suggested parties who could pick it up. Igor's *state directory*, where it keeps a
handoff's files on its host, SHALL be `$STATE_DIRECTORY` where that is set, and otherwise
`$XDG_STATE_HOME/igor`, or `~/.local/state/igor` where `XDG_STATE_HOME` is unset.

#### Scenario: Handoff content complete

- **WHEN** a handoff is posted
- **THEN** it states what was done, what remains, and who could continue

#### Scenario: Artifact referenced in the handoff

- **WHEN** partial work exists as an artifact
- **THEN** the handoff links it, so the next party resumes rather than restarts

#### Scenario: Outside systemd the state directory is under XDG's

- **WHEN** an `igor run` starts with neither `STATE_DIRECTORY` nor `XDG_STATE_HOME` set
- **THEN** its state directory is `~/.local/state/igor`

## ADDED Requirements

### Requirement: Every handoff comment starts with igor's handback marker

The first line of every handoff comment an Igor posts SHALL be exactly `<!-- igor:handback -->`,
and no other comment an Igor posts SHALL start with that line. A *handback* is a handoff comment;
its marker lets a reader tell it from the Igor's other comments, since no text the Igor quotes can
stand before the comment's first line.

#### Scenario: A handoff starts with the marker

- **WHEN** an Igor posts a handoff on an item
- **THEN** the comment's first line is `<!-- igor:handback -->`

#### Scenario: A claim comment has no marker

- **WHEN** an Igor posts a claim comment on an item whose text quotes `<!-- igor:handback -->`
- **THEN** the comment's first line is not the marker

### Requirement: A handoff declares its questions in three regions

Each `?` in a handoff, except one inside an `http://` or `https://` URL, SHALL sit in a list item
under a question label such as "Open questions", for a question the Igor asks; in a list item
under a deferral label such as "Not in this change", for a deferred one, the item holding no line
of mentions; or in text followed by a line holding only `(not a question)`.

#### Scenario: A handoff lists its question and labels a quote

- **WHEN** a handoff asks its worker's one question and quotes a log line holding a `?`
- **THEN** the question is the only item under "Open questions", and a `(not a question)` line
  follows the quote

#### Scenario: A question mark inside a URL needs no region

- **WHEN** a handoff's prose links `https://example.com/search?q=lore`, in a paragraph or a list item
- **THEN** that `?` needs no question label, no deferral label and no `(not a question)` line

#### Scenario: A deferred question holds no line of mentions

- **WHEN** a handoff lists `Should the cache be shared?` under "Not in this change"
- **THEN** that list item holds no line of mentions, the line *A handoff question tags who can
  decide it* calls a tag line, so no one is asked to answer it

### Requirement: Each handoff question names what it concerns

Directly after each question, the Igor SHALL write `Concerns: owner/repo`, naming the repository
the question concerns, or `Concerns: lore owner/repo` for a question about an organization or project, naming the Igor's
lore repository, which then counts as the repository the question concerns.
Where that repository is more private than the item's, the question is not in the handoff, as
`lore-firing`'s *A question about a more private repository is asked on its own questions branch* says.

#### Scenario: A handoff names the repository a question concerns

- **WHEN** an Igor's handoff on an item of `o/web` asks its worker's question about `o/api`
- **THEN** the line after the question is `Concerns: o/api`

#### Scenario: A more private lore repository is not named

- **WHEN** a handoff on an item of a public repository asks a question about an organization, and the Igor's lore repository is private
- **THEN** the handoff holds neither the question nor a concerns line

### Requirement: A handoff question keeps its person-required line

Where a worker's report puts a person-required line, `Inquisitor: a person must decide this
(required by <skill>).`, after a question, the Igor SHALL copy it into the handoff after that
question and after any line linking an earlier decision the question relates to.

#### Scenario: A handoff keeps a question's person-required line

- **WHEN** a worker's report holds a question with the person-required line of the spec-trace
  skill after it
- **THEN** the handoff carries that line after the question

### Requirement: A handoff question tags who can decide it

Under each question it asks, the Igor SHALL put a tag line, a line holding only mentions, naming
the person shared-skills' *A question in a post tags one person who can decide, if there is one*
names. Where that rule names no one, the question SHALL go untagged; the *answer service*, the inquisitor skill's session in which a person answers agents'
questions (shared-skills #128), shows an
untagged handoff question to the assignee of its issue or pull request.

#### Scenario: A question is tagged for the approver of its related decision

- **WHEN** a handoff question relates to an earlier decision whose pull request `alice`, a writer
  of the repository it concerns, approved
- **THEN** the question's tag line mentions `@alice`

### Requirement: A Linear handback says where its answers are read

A handback on a Linear item with at least one question left unmarked by *A Linear handback marks
a question whose answer no later run can read* SHALL end with this line, after its questions,
since the Igor takes no comment on a Linear item as an answer (*A comment on a Linear item is not
taken as an answer*):

```text
igor reads answers to these questions only from GitHub, not from people's replies on this Linear issue. Answer each one through the inquisitor's answer service, which records it on the question's questions branch, unless the question says no later igor run can read its answer.
```

#### Scenario: A Linear handback names where to answer

- **WHEN** an Igor that runs `branch-search` hands back a Linear issue whose work igor runs in the
  private `o/api`, with a question asked whose file would go to `o/api`'s questions branch
- **THEN** the handback's last line is the line above, word for word

#### Scenario: A handback whose every question is marked does not name the answer service

- **WHEN** under an `igor run` whose worker can write the pinned `branch-search` script, which the
  Igor therefore never runs (`lore-firing`), an Igor hands back a Linear issue with two questions asked
- **THEN** each question carries the line saying no later run can read its answer, and the
  handback does not end with the line naming the answer service

### Requirement: A Linear handback marks a question whose answer no later run can read

On a Linear item, the Igor SHALL put this line after a question's tag line, or last where it has
none, where before posting it finds that no later run could read the answer: where a later run's Igor would run no `branch-search`, as under
an `igor run` whose worker can write the script; where the question's file would go to a questions branch other
than the item's repository's and the lore repository's; or where its pre-push checks would refuse
the file or withhold it for visibility.

```text
No later igor run can read an answer to this question.
```

#### Scenario: A question filed on a third repository's branch is marked

- **WHEN** an Igor hands back a Linear issue whose work igor runs in the private `o/web`, asking a
  question whose file would go to the private `o/api`'s questions branch
- **THEN** that question carries the line above, and a question whose file would go to `o/web`'s
  branch does not

#### Scenario: A question whose file would be withheld for visibility is marked

- **WHEN** an Igor hands back a Linear issue whose work igor runs in the public `o/web`, asking a
  question about `o/web`
- **THEN** that question carries the line above, since a Linear item's question file goes to no
  public branch (`lore-firing`'s *A Linear item's words take the most private level in its run's
  files*)

#### Scenario: A question whose file would be refused is marked

- **WHEN** an Igor hands back a Linear issue, and the file of one of its questions holds a key the
  questions-branch format forbids, such as `conditions`
- **THEN** that question carries the line above


### Requirement: A question whose context some readers cannot see is held back

A worker's report, and the handoff built from it, SHALL state a question only when everyone who
can read the item can see its context, and never one about a person's way of working; otherwise it
SHALL say only that a question waits for an answer or stops the work. The Igor SHALL push no
questions-branch file for a held-back question, except where its only hidden context is a more
private repository it concerns (`lore-firing`) and it is not about a way of working.

#### Scenario: A held-back question is not asked

- **WHEN** a worker's question cannot be understood without a file only some of the item's
  readers can see
- **THEN** the handoff says only that a question stops the work, and no file is pushed for it

#### Scenario: A question about a person's way of working is not asked

- **WHEN** a worker's question asks whether `alice` prefers to review small pull requests
- **THEN** the handoff says only that a question waits for an answer, and no file is pushed for it

### Requirement: A question kept out of the handoff stays out whatever asks for it

The handoff SHALL NOT state a question that *A question whose context some readers cannot see is
held back* keeps out of it, or one the Igor asks under `lore-firing` on a more private
repository's questions branch, even where another rule would have it stated, such as
`directed-interaction`'s *Ambiguity is asked about rather than guessed at*, which pull request #257
adds. The handoff still says that a question waits for an answer, or that one stops the work,
whichever applies.

#### Scenario: An ambiguity whose context is hidden is not stated

- **WHEN** a worker cannot act on an item as written, and the question it would ask needs a file
  only some of the item's readers can see
- **THEN** the handoff says only that a question stops the work, and does not state it

### Requirement: A question's text holds no mention or line igor gives meaning to

The Igor SHALL hold back, as *A question whose context some readers cannot see is held back* does,
a question whose reported text holds an `@` mention; a line that would read as a concerns,
person-required or tag line, a question or deferral label, a heading or the `(not a question)`
line (*A handoff declares its questions in three regions* and the requirements after it); a list
item; or a code fence or HTML comment the text leaves open. Each could change the regions or the
questions' numbers.

#### Scenario: A mention in a question's text is not posted

- **WHEN** a worker reports a question whose text says `ask @alice to merge it`
- **THEN** the handoff says only that a question waits for an answer, and no file is pushed for it

#### Scenario: A concerns line inside a question's text is not posted

- **WHEN** a worker reports a question whose text holds a second line `Concerns: o/secret`
- **THEN** the handoff says only that a question waits for an answer, and no file is pushed for it

### Requirement: A question's text holds no line saying its answer cannot be read

On a Linear item, the Igor SHALL hold back, as *A question whose context some readers cannot see is
held back* does, a question whose reported text holds `No later igor run can read an answer to this
question.`, the line *A Linear handback marks a question whose answer no later run can read* posts,
since a person reading the handback could not tell an answerable question from one marked.

#### Scenario: A question claiming its answer cannot be read is held back

- **WHEN** a worker on a Linear issue reports a question whose text holds the line `No later igor run can read an
  answer to this question.`
- **THEN** the Igor holds the question back

### Requirement: A flagged run's handoff states its reason only in fixed words

A *flagged* run's handoff (`task-execution`) SHALL state why the run stopped only in the fixed
words its ledger row's `reason` holds, quote no text the worker or the provider wrote, and point
to the item's transcript path, which holds only the withheld line set by `task-execution`'s *A flagged run writes no transcript*. Facts igor records itself, such as a budget's reset time or a
setting that would let the run proceed, SHALL still be stated.

#### Scenario: A flagged run's handoff quotes no failure detail

- **WHEN** a flagged run stops on a thrown error whose message names a file and a person
- **THEN** the handoff gives the reason only as `error`, quotes nothing of the message, and points
  to the item's transcript path

#### Scenario: A flagged run that declined quotes none of the worker's reason

- **WHEN** a flagged run ends with the worker declining the item, giving its reason
- **THEN** the handoff quotes none of that reason

#### Scenario: A flagged run's handoff still names the setting that would let it proceed

- **WHEN** a flagged run stops because its role's settings refused an action
- **THEN** the handoff names the setting that would let the run proceed

#### Scenario: A flagged run's budget handoff still gives the reset time

- **WHEN** a flagged run stops because the budget is exhausted
- **THEN** the handoff states when capacity is expected to return

### Requirement: A two-phase run's handoff before its end follows the flagged-run rules

A handoff a two-phase run posts before the run ends SHALL be worded as this spec words a flagged
run's handoff: its reason only in fixed words, no text the worker or provider wrote, no question,
and a pointer to the item's transcript path. This holds whether or not the run is flagged yet, since a later step of the run can
still flag it, and a handoff already posted cannot then be withheld.

#### Scenario: A handoff posted before a two-phase run ends quotes nothing of its worker

- **WHEN** a two-phase run in phase two, with its pull request open, hands off because the loop
  refused its archive step's follow-up file (#150), no step has flagged it yet, and the run, not
  yet ended, goes on to request review
- **THEN** its handoff states its reason only in fixed words, quotes nothing the worker or the
  provider wrote, asks no question, and points to the item's transcript path

### Requirement: A flagged run's handoff asks no question

A flagged run's handoff SHALL ask no question and hold no text of one, whatever other rule would have the handoff say what the run needs from a person. Where the run stopped on a
question it could not settle, the handoff SHALL give the reason `needs a person`, and the Igor
SHALL add no label that hands the item to another role, such as the inquisitor role #211 plans.

#### Scenario: A flagged run that stopped on a question posts no question

- **WHEN** a flagged run stops on a question it could not settle
- **THEN** its handoff asks nothing, holds none of the question's text, gives the reason `needs a
  person`, and points to the item's transcript path
- **AND** it carries no label that routes the item to an inquisitor role

### Requirement: A flagged run keeps the question it stopped on on its host

A flagged run that stops on a question SHALL write
`flagged-questions/<tracker>/<repo>/<item>/<name>.md` under the state directory, with the
`<tracker>/<repo>/<item>` of the item's transcript path and a random `<name>`, mode 0600, owned by the Igor's user, in
directories of mode 0700. The Igor SHALL NOT push, post or publish the file or its text. Under `igor run` the run writes no
such file (*Under igor run a flagged run keeps nothing on the host*).

#### Scenario: A flagged run's question is kept on the host, never pushed

- **WHEN** a flagged run of item 12 in `acme/api`, on GitHub, stops on a question, with
  `STATE_DIRECTORY` set to `/var/lib/igor`
- **THEN** the Igor writes `/var/lib/igor/flagged-questions/github/acme/api/12/<name>.md`, mode
  0600, in directories of mode 0700
- **AND** nothing the Igor pushes, posts or publishes holds the question's text

#### Scenario: A later flagged run's question is kept beside the first

- **WHEN** a later flagged run of the same item stops on another question
- **THEN** that question is kept in a file of its own, with a random name of its own

### Requirement: The question file names categories, never their questions

The question file SHALL record every category the run's flag listed, each once, marked where it
belongs to a question the run stopped on. It SHALL hold the text of each stopped question with no
category, and no text of one with a category. Where the flag marks a value that is not one of the
three category words, the file SHALL say that a stopped question's category could not be read,
without the value.

#### Scenario: A kept question names its category, not its text

- **WHEN** a flagged run stops on a question the inquisitor gives the category `personal`
- **THEN** the question's file holds `personal`, marked, and none of the question's text

#### Scenario: A run stopped on two questions lists both

- **WHEN** a flagged run stops on two questions, one with the category `secret` and one with none
- **THEN** the file lists `secret`, marked, and the second question's text

#### Scenario: An unreadable category is named as unreadable

- **WHEN** a flagged run stops on a question, and the flag marks it `secrets`, which is none of the
  three category words
- **THEN** the question file says that a stopped question's category could not be read, and does
  not hold `secrets`

#### Scenario: A category met but not stopped on is recorded unmarked

- **WHEN** a flagged run meets a `secret` question it decides, then stops on a `personal` one
- **THEN** the file records `secret` unmarked and `personal` marked

### Requirement: The question file keeps its execution's session logs beside it

When the execution ends, and before it writes the question file, the Igor SHALL move every copy
of a step's session log that `pinned-skills` (#174) makes on the host into the directory that
file goes in, mode 0600, each named with the file's `<name>` as its prefix. The file SHALL list
each copy, or say that a step's log has no copy or that its move was refused.

#### Scenario: Session-log copies carry the question file's name

- **WHEN** a flagged run keeps its question as `flagged-questions/github/acme/api/12/<name>.md`
- **THEN** each session-log copy moved beside it has a name starting with `<name>`

#### Scenario: A step's log with no copy is named as missing

- **WHEN** #174 made no copy of one step's session log in a flagged execution
- **THEN** the question file says that step's log was not copied, in place of its path

### Requirement: Igor opens no link under flagged-questions

For each create, move or delete under `flagged-questions`, and for each move's source, the Igor
SHALL open every path component from the state directory down without following a link, and SHALL
refuse where a component is a link, or the file exists and is not a regular file or has more than
one hard link, or a path component is `.`, `..` or empty. Opening a file to check it SHALL NOT
block, even where the file is a pipe.

#### Scenario: A link under flagged-questions is not followed

- **WHEN** a worker running as the Igor's user replaces `flagged-questions/github` with a symbolic
  link, and a flagged run of a GitHub item then stops on a question
- **THEN** the Igor writes nothing through the link and counts the write as failed

#### Scenario: A state directory replaced by a link is refused

- **WHEN** the Igor's state directory has been replaced by a symbolic link
- **THEN** a flagged run's write under it is refused and counts as failed

#### Scenario: A link above the state directory is followed

- **WHEN** the operator's `$XDG_STATE_HOME` passes through a symbolic link
- **THEN** the Igor writes the question file under its state directory as usual

#### Scenario: A hard-linked file under flagged-questions is refused

- **WHEN** a file with more than one hard link exists where a question file is to be written
- **THEN** the Igor writes nothing to it and counts the write as failed

#### Scenario: A pipe planted as the question file is refused without blocking

- **WHEN** a named pipe has been planted where a question file is to be written
- **THEN** the Igor writes nothing to it, counts the write as failed, and posts the handoff
  without waiting

#### Scenario: A path component that climbs is refused

- **WHEN** the operator runs `igor release backend github/acme/../12`
- **THEN** the Igor refuses the path and deletes nothing

### Requirement: A refused move or delete is recorded only on the host

A refused move or delete SHALL leave its path in place, and the Igor SHALL record the refusal, its
item and the path only on the host: in its own log, and as a line in the file `refused-paths`
directly in its state directory, mode 0600, appended without following a link; where that file is
a link, the log alone records it. A refused move of a session-log copy SHALL NOT count as a
failed write of the question file; the question file says that copy is missing.

#### Scenario: A refused move of a session-log copy leaves the question kept

- **WHEN** #174's copy of one of a flagged run's session logs is a symbolic link
- **THEN** the Igor moves nothing through it, and records the copy's path and its item only in the
  Igor's own log and the state directory's `refused-paths` file
- **AND** the question file says that copy is missing, and the ledger row's `reason` is `needs a
  person`

#### Scenario: A refused delete is written to refused-paths

- **WHEN** the Igor refuses to delete a flagged hold's question file because the file has two hard
  links
- **THEN** the state directory's `refused-paths` file, mode 0600, gains a line naming the item and
  the path

#### Scenario: A refused-paths file that is a link is not written through

- **WHEN** a delete is refused and the state directory's `refused-paths` is a symbolic link
- **THEN** the Igor writes nothing through the link and records the refusal in its own log alone

### Requirement: The state directory keeps a random id

The Igor SHALL create, the first time it uses a state directory, a random *state-directory id* in a
file directly in it, mode 0600, and keep it, creating and reading it without following a link. An id file that is a link, has several hard links, is not a regular file or cannot be read
counts as no id, and `work-triage`'s
*A run with no readable state-directory id keeps no file* applies. 

#### Scenario: The state-directory id is created once and kept

- **WHEN** the Igor first uses a state directory that holds no id
- **THEN** it creates a random id there, and every later process using that directory reads it

#### Scenario: An id file that is a link counts as no id

- **WHEN** the state directory's id file is a symbolic link
- **THEN** the Igor treats the directory as having no id

### Requirement: Under igor run a flagged run keeps nothing on the host

Under `igor run`, where any worker could read a kept file, every flagged run SHALL delete each
session-log copy `pinned-skills` (#174) made of its execution. For one stopping on a question, the
Igor SHALL write no question file, give its ledger row the `reason` `needs a person, question not
kept` and, with a readable state-directory id, add a flagged-hold entry naming that id and a
question file never written; that hold opens no `question not kept` notice, as nothing failed.

#### Scenario: A flagged run under igor run keeps no question

- **WHEN** a flagged run under `igor run`, whose state-directory id the Igor can read, stops on a
  `personal` question
- **THEN** no file under `flagged-questions` holds it, and no copy of the execution's session logs
  is left on the host
- **AND** its handoff gives the reason `needs a person`, its ledger row gives `needs a person,
  question not kept`, and no `question not kept` notice opens
- **AND** its flagged-hold entry names its state-directory id, which is what keeps that notice
  from counting it

#### Scenario: A flagged run under igor run that did not stop leaves no log copy

- **WHEN** a flagged run under `igor run` met a `secret` question it decided, and finished
- **THEN** no copy of its execution's session logs is left on the host

#### Scenario: A hold under igor run is held and released like any other

- **WHEN** a flagged run under `igor run` has stopped on a question
- **THEN** the record holds its entry, naming the state directory's id, and the item is
  flagged-held until `igor release` or a writer's edit releases it, clearing the entry as for any
  hold whose question was not kept

### Requirement: A question that cannot be kept does not stop the handoff

Where the Igor cannot write the question file, it SHALL still post the handoff at once, write the
ledger row's `reason` as `needs a person, question not kept`, write the path only to its own log
on the host, and open the `question not kept` notice (`stuck-conditions`).

#### Scenario: A question that cannot be kept does not block the handoff

- **WHEN** a flagged run stops on a question, and its state directory is read-only
- **THEN** the handoff posts as it would otherwise, giving the reason `needs a person`
- **AND** the ledger row's `reason` is `needs a person, question not kept`, and the
  `question not kept` notice opens
