## MODIFIED Requirements

### Requirement: The whole in-scope store is injected while it fits

Where the `active`, in-scope entries that *A project entry does not fire into a more visible
item's run* and *No entry reaches a run more visible than its sources* both allow to fire fit within the configured token budget, all of them SHALL be injected. No ranking,
cap, index, or conflict resolution SHALL be applied.

Selecting needs a rule, and any rule written before there is data to test it is a guess.

#### Scenario: Everything in scope reaches the worker

- **WHEN** the in-scope entries total less than the budget
- **AND** none is barred from the item's run by its project scope's repository or by its sources
- **THEN** all of them are injected

#### Scenario: Two contradictory entries both reach the worker

- **WHEN** two active entries give conflicting guidance
- **THEN** both are injected
- **AND** neither is suppressed by a retrieval rule, because the contradiction is a store
  defect for review rather than a choice for retrieval

### Requirement: Exceeding the budget is reported, never silently resolved

Where the entries allowed to fire, as *The whole in-scope store is injected while it fits* defines
them, exceed the token budget, the run SHALL report the overage — the
count, the size, and the budget — and MUST NOT drop entries to fit.

A dropped lesson is invisible, so reporting hands the problem to someone who can decide.

#### Scenario: Overage reported with its numbers

- **WHEN** the in-scope entries allowed to fire exceed the budget
- **THEN** the count, total size, and budget are reported

#### Scenario: No silent truncation

- **WHEN** the in-scope entries allowed to fire exceed the budget
- **THEN** no subset is chosen and injected in place of the whole

## ADDED Requirements

### Requirement: Lore reaches the worker unbidden, beside a search it may run

The entries that *The whole in-scope store is injected while it fits* injects SHALL reach the
worker without its asking: the worker MUST NOT be required to request them, though it may also
search (*An Igor runs its worker's lore searches*).

#### Scenario: Entries present without being requested

- **WHEN** a worker begins an item and matching entries exist
- **THEN** those entries are already in its context
- **AND** it issued no query to obtain them

#### Scenario: Injection does not wait on a search

- **WHEN** a worker is offered a search over the store and never uses it
- **AND** the entries allowed to fire fit the firing budget
- **THEN** those entries are in its context all the same

### Requirement: A project entry does not fire into a more visible item's run

An entry scoped `project:` SHALL NOT fire into a run whose item's repository is more visible than
the repository the scope names: of the repositories the role works whose name after the `/` is
the scope's short name, the most private, or any one where several tie, since only visibility is
compared.

#### Scenario: A project entry about a more private repository does not fire

- **WHEN** a run works an item in public repository Y
- **AND** an `active` entry is scoped `project:` naming private repository X, a repository the
  running role works
- **THEN** the entry is not injected into the worker
- **AND** it does not count toward the firing budget

#### Scenario: An unreadable visibility keeps a project entry from firing

- **WHEN** a run works an item in a public repository, and the Igor cannot read the visibility
  of the repository an `active` entry's `project:` scope names
- **THEN** that entry does not fire into the run

#### Scenario: An unreadable item visibility keeps a private project entry from firing

- **WHEN** the Igor cannot read the visibility of the repository a run's item is in
- **AND** an `active` entry's `project:` scope names a private repository the role works
- **THEN** that entry does not fire into the run

#### Scenario: A project scope names the more private of two sources with its name

- **WHEN** the running role's sources include a private and a public repository that share the
  short name `api`
- **AND** a run works an item in a public repository
- **THEN** an `active` entry scoped `project:api` does not fire into that run

### Requirement: No entry reaches a run more visible than its sources

No lore entry SHALL fire into, or be returned by `igor lore-search` to, a run whose item's
repository, or for a Linear item its work repository, is more visible than one of the
entry's sources: its provenance's `source`s, plus the lore repository where the item's
repository is public. A source that is a GitHub repository SHALL count as public only where a
GitHub read shows it public, and a source of another kind only where configuration declares it
public.

#### Scenario: A global entry from a private repository is withheld from a public item's run

- **WHEN** a run works an item in the public `o/web`, and an `active` `global` entry's provenance
  `source` is `github:o/api`, a private repository
- **THEN** the entry does not fire into the run and does not count toward the firing budget
- **AND** `igor lore-search` neither returns it to that run nor counts or mentions it

#### Scenario: A public item's run gets no entry from a private lore repository

- **WHEN** a run works an item in the public `o/web`, the lore repository is private, and an
  `active` entry's provenance `source` is `github:o/docs`, a public repository
- **THEN** the entry does not fire into the run, since the lore repository, which holds the
  entry's wording, is among its sources

#### Scenario: A private item's run gets a private lore repository's entry from that item's repository

- **WHEN** a run works an item in the private `o/api`, the lore repository is private, and an
  `active` entry's provenance `source` is `github:o/api`
- **THEN** the entry fires into the run, since for a run on a private item the lore repository is
  not among an entry's sources

#### Scenario: A public item's run gets no sourceless entry from a private lore repository

- **WHEN** an `active` entry of any scope, such as `role:`, has a provenance of only authorship items, each written by a
  person and carrying no `url` and no `source`, the lore repository is private, and a run works an
  item in the public `o/web`
- **THEN** the entry does not fire into the run

#### Scenario: One private source among several withholds an entry

- **WHEN** a run works an item in the public `o/web`, and an `active` entry's provenance `source`s
  are `github:o/docs`, a public repository, and `github:o/api`, a private one
- **THEN** the entry does not fire into the run

#### Scenario: An entry whose source cannot be read is withheld

- **WHEN** a run works an item in the public `o/web`, and the Igor cannot read the visibility of
  the repository an `active` entry's provenance `source` names
- **THEN** the entry does not fire into the run

#### Scenario: A source naming no GitHub repository is withheld unless declared public

- **WHEN** a run works an item in the public `o/web`, and an `active` entry's provenance `source`
  is `jira:ACME`, which configuration does not declare public
- **THEN** the entry does not fire into the run

#### Scenario: This rule does not withhold an entry from a run as private as its sources

- **WHEN** a run works an item in the private `o/web`, and an `active` `global` entry's provenance
  `source` is `github:o/api`, a private repository
- **THEN** this requirement does not withhold the entry, so it fires into the run unless another
  rule withholds it
- **AND** where the run only answers a mention, `directed-interaction`'s *An answer-only run gets
  lore only from its item's repository or a public one* withholds it, since that rule withholds
  lore whose source is neither the item's own repository nor public, so an internal repository's
  lore is withheld too

### Requirement: A run's ledger row counts the entries kept from it for visibility

The run's ledger row SHALL count the `active`, in-scope entries that *A project entry does not fire
into a more visible item's run* or *No entry reaches a run more visible than its sources* keeps
from firing into the run, once each. It SHALL name none of them: no id, title or text.

#### Scenario: Two entries kept from a public item's run are counted, not named

- **WHEN** a run works an item in the public `o/web`, and two `active` `global` entries in its
  role's scope each have a provenance `source` of `github:o/api`, a private repository
- **THEN** the run's ledger row counts two entries kept from firing for visibility
- **AND** it holds neither entry's id, title or text

### Requirement: The item's repository is where its work runs

A run's *item's repository* SHALL be the GitHub repository holding its item or, for a Linear
issue, the repository igor runs the item's work in. An agent
works *during an Igor's run* when it works for an Igor under its role: as its worker, or as an
inquisitor run the Igor starts itself with no worker.

#### Scenario: A Linear item's repository is the one its work runs in

- **WHEN** an Igor works a Linear issue, and igor runs that work in `o/web`
- **THEN** the item's repository is `o/web`

### Requirement: A Linear item takes its work repository's visibility as a destination and stays private as a source

Where igor compares a Linear item's visibility, the item SHALL take its work repository's
visibility as a destination, where a run's output or question ends up: in what a run on it may be
shown or given, what its handback may ask, and as the level *The loop publishes no line of an answer more private than the item's repository* checks an answer's
repository against. As a source, it SHALL count as private, as *A Linear item's words take the most
private level in its run's files* says.

#### Scenario: A Linear run on a public repository is shown no private lore branch

- **WHEN** igor runs a Linear issue's work in the public `o/web`, and the lore repository is private
- **THEN** the worker receives no hit from the lore repository's questions branch

#### Scenario: A Linear run on a public repository publishes no line of a private answer

- **WHEN** igor runs a Linear issue's work in the public `o/web`, a later run on the issue is given
  through `file-answer` the answer to an earlier question on the private `o/api`, and that later
  run's pull request would hold a line of the answer
- **THEN** the Igor publishes no pull request, and hands the item back giving as its reason only that the output held text from a more private repository

### Requirement: A Linear item's words take the most private level in its run's files

Where a run on a Linear item writes a log or miss file, the item, as the place the file's question
was asked from, SHALL count as private, the most private level, for that file, its `asked_in` link and
the source repositories of a lore entry the run proposes from the item
(*A run entry's source repositories are those it was drawn from*), so only a private lore
repository receives the entry.

#### Scenario: A Linear question's file stays off a public branch

- **WHEN** igor runs a Linear issue's work in the public `o/web`, and the worker reports the log file
  recording a handback question about `o/web`
- **THEN** the Igor pushes nothing for it, and the run's record counts one withheld file

### Requirement: A search during a run keeps to the role's scope

A search the Igor makes for a run SHALL return no entry whose scope does not cover the run's
role, nor give any count or mention of one. An entry's scope *covers* a
role when it is `global`, `role:` naming that role, or `project:` naming a repository that role
works.

#### Scenario: A search never shows an out-of-scope entry

- **WHEN** a search during a run matches an entry scoped to another role, or to a project the
  run's role does not work
- **THEN** that entry is not returned
- **AND** the results give no count or mention of it

### Requirement: A search returns only active entries, as data

A search during a run SHALL return only `active` entries, and SHALL return its results as search
output delimited as data, as `task-execution` delimits an item's text, never in the channel that
carries injected lore. A search hit SHALL NOT be recorded as a firing.

#### Scenario: A search returns no entry that is not active

- **WHEN** a search during a run matches an in-scope `provisional` entry, an in-scope
  `deprecated` entry and an in-scope `active` entry
- **THEN** only the `active` entry is returned

#### Scenario: Search results never arrive as injected lore

- **WHEN** a search during a run returns entries
- **THEN** they reach the agent as search output, delimited as data as an item's text is
- **AND** none is placed in the channel that carries injected lore

#### Scenario: A search hit is not a firing

- **WHEN** a search during a run returns an entry
- **THEN** no firing is recorded for that entry

### Requirement: An Igor runs its worker's lore searches

igor SHALL give every worker `igor lore-search`, which for a search takes no argument and reads a
question, or terms to search for, on standard input; `--miss-check` asks for a miss check instead.
The Igor, not the worker, SHALL run each search for the role of the run whose *channel*, the connection from the command to its Igor, carried it (*A run's search channel is kept to its worker*). The command SHALL write nothing, record no firing and make
no citation.

#### Scenario: A worker searches lore through its Igor

- **WHEN** a worker runs `igor lore-search` with a question's text on its standard input
- **THEN** the Igor searches the lore store it injects from and the two questions branches of
  *The Igor reads two questions branches with branch-search* for the run's role
- **AND** the worker receives the in-scope matches, as search output

#### Scenario: Empty input is refused

- **WHEN** a worker runs `igor lore-search` with nothing on its standard input
- **THEN** the command exits with an error and searches nothing

#### Scenario: The search command takes its role from its channel

- **WHEN** a worker's request to `igor lore-search` names another run or role
- **THEN** the Igor ignores that name and searches for the role of the run whose channel
  carried the request

#### Scenario: The search command writes nothing

- **WHEN** a worker runs `igor lore-search`
- **THEN** nothing is written to any repository or the state branch, no firing is recorded, and
  no citation is made

### Requirement: A worker off the Igor's host gets no search channel

Where #242 runs a run's worker on a host other than the Igor's, the Igor SHALL give that worker no
search channel, and the worker's `igor lore-search`, finding none, SHALL say that lore was not
searched.

#### Scenario: A worker on another host is told lore was not searched

- **WHEN** a run's worker runs on a host other than its Igor's, and runs `igor lore-search`
- **THEN** the command says lore was not searched, and the Igor answers no search for that worker

### Requirement: A run's search channel is kept to its worker

Under `igor serve`, only the run's worker SHALL be answered on the run's search channel: a Unix
socket of mode 0660, owned by the Igor's user and the group of the run's slot user, the user #242
gives each worker, on which the Igor answers only a peer the socket reports as that slot user.
Under `igor run` the channel is the same socket, and the Igor also answers other processes of its
own user.

#### Scenario: Under igor serve no other process is answered on a run's search channel

- **WHEN** a run is under `igor serve`, and a worker of another run, or another process of the
  Igor's own user, such as the worker of a separate `igor run` started as that user on the same
  host, sends a request on this run's search channel
- **THEN** the Igor answers nothing on it

#### Scenario: A run's search socket admits only its slot group

- **WHEN** under `igor serve` the Igor opens the search channel of a run whose worker runs on the
  Igor's host as the slot user `igor-worker-backend-2`
- **THEN** the channel is a Unix socket of mode 0660, owned by the Igor's user and `igor-worker-backend-2`'s group
- **AND** the worker user of another slot cannot connect to it

#### Scenario: Under igor run the search channel is not kept apart

- **WHEN** under `igor run` another process of the Igor's own user sends a request on a run's
  search channel
- **THEN** the Igor answers it for that run's role, since it cannot tell that process from the
  worker

### Requirement: igor lore-search matches lore as plain text

The command SHALL search for the question's terms in the store's entries as the run read it. A
question's terms are its words, split at each character that is no Unicode letter or digit,
lowercased, each counted once. A term SHALL match where it equals a whole word of an entry's
`claim`, the `prose` field of its `conditions`, or its body, case ignored; the globs in its
`conditions.paths` are not searched. No model or embedding SHALL take part.

#### Scenario: The search matches whole words, case ignored

- **WHEN** a worker runs `igor lore-search` with the text "Retry backoff"
- **AND** one in-scope entry's body holds "retry" and another's claim holds "retrying"
- **THEN** the first matches the term `retry` and the second does not
- **AND** no model or embedding took part

#### Scenario: The search does not match an entry's paths

- **WHEN** a worker runs `igor lore-search` with the text "migrations"
- **AND** an in-scope entry's `conditions.paths` holds `db/migrations/**`, and neither its
  `claim`, its `prose` field nor its body holds the word
- **THEN** the entry is not returned

#### Scenario: The search command searches the store as the run read it

- **WHEN** an entry is deprecated on the lore repository after the run read the store
- **AND** the worker then runs `igor lore-search` with text that matches it
- **THEN** the result shows the entry as it was when the run read the store

### Requirement: igor lore-search ranks and caps its lore hits as the inquisitor skill's first filter does

The command SHALL put first the hits matching the most terms, ties in any order; keep at most 20; and say when that cap left some out. Every rule that keeps a hit out SHALL apply before the cap.

#### Scenario: The search ranks by how many terms match

- **WHEN** a worker runs `igor lore-search` with the text "retry backoff limit"
- **AND** one in-scope entry's body holds all three terms and another's claim holds one
- **THEN** both are returned, the first ranked above the second

#### Scenario: The search returns at most twenty lore hits and says so

- **WHEN** a worker runs `igor lore-search` and 25 in-scope entries match the text
- **THEN** the results hold the 20 that match the most terms
- **AND** they say that some were left out

#### Scenario: A filtered result takes no place among the twenty

- **WHEN** a worker runs `igor lore-search`, and 15 entries the run may see and 10 entries
  outside the role's scope match the text
- **THEN** the results hold the 15
- **AND** they do not say that any were left out

### Requirement: igor lore-search returns no entry kept from firing for visibility

The command SHALL NOT return an entry that *A project entry does not fire into a more visible
item's run* or *No entry reaches a run more visible than its sources* keeps from the run, nor give
any count or mention of one.

#### Scenario: A project entry about a more private repository is not returned

- **WHEN** a worker on an item in public repository Y runs `igor lore-search`
- **AND** an entry scoped `project:` naming private repository X, a repository the run's role
  works, matches the text
- **THEN** the results neither include that entry nor count or mention it

### Requirement: The Igor reads two questions branches with branch-search

For each search, unless *The Igor runs no skill script its worker could have written* forbids it,
the Igor SHALL run the inquisitor skill's `branch-search`, from its worker's pinned copy (`pinned-skills`) with the Igor's own credentials, on the item's repository's questions branch and on its lore repository's, naming
each branch as shared-skills #128 sets. On both calls it SHALL pass the item's repository as `--item`,
and never `--linear`, and return each hit as the script labelled it.

#### Scenario: A worker's search gets the item's questions branch from its Igor

- **WHEN** a worker on an item of `o/api` runs `igor lore-search`
- **THEN** the Igor runs `branch-search` twice, each with `--item o/api`, once on the
  questions branch of `o/api` and once on that of the Igor's lore repository, with its own
  credentials
- **AND** the worker receives each hit as the script labelled it, having fetched nothing itself

#### Scenario: A Linear item's search passes its work repository

- **WHEN** a worker on a Linear item whose work runs in `o/web` runs `igor lore-search`
- **THEN** the Igor runs `branch-search` on both questions branches, each call with `--item o/web`
  and no `--linear`, so the script judges hits by `o/web`'s visibility

### Requirement: The Igor runs no skill script its worker could have written

Where the worker's user can write any file under the directory holding `branch-search`,
`miss-check` or `file-answer`, which holds every module the script loads, or any directory above
that one, the Igor SHALL NOT run that script. It SHALL report a search's branches as not searched, a miss check as failed,
and an answer it could not fetch as not given to the later run, which is told so.

#### Scenario: A writable script is not run with the Igor's credentials

- **WHEN** under `igor run` the worker runs as the Igor's own user, who can write the pinned
  `branch-search` script
- **THEN** the Igor runs no `branch-search`, and the search names both questions branches as not
  searched

#### Scenario: A writable miss-check script fails the miss check

- **WHEN** the worker's user can write the pinned `miss-check` script, and a worker asks for a
  miss check on a reply
- **THEN** the Igor runs no `miss-check`, and reports the miss check as failed

#### Scenario: A writable file-answer script gives the later run no answer

- **WHEN** the worker's user can write the pinned `file-answer` script, and a later run starts on
  an item an earlier question of which the Igor pushed to a more private repository's branch
- **THEN** the Igor runs no `file-answer`, and that run is told the Igor could not fetch any answer

### Requirement: A branch search that fails is named as not searched

A `branch-search` call that fails, times out or cannot start, as on a host without Python or the
skill, SHALL be reported in the results as that questions branch not searched, and the lore
search SHALL still return its hits. A `file-answer` call that fails, times out or cannot start SHALL tell the later
run it serves that the Igor could not fetch any answer.

#### Scenario: A failed branch search is named as not searched

- **WHEN** the Igor's `branch-search` call on the item's repository fails or times out
- **THEN** the results say that the item's repository's questions branch was not searched
- **AND** they still hold the lore hits and the other branch's hits

#### Scenario: A branch search that cannot start is named as not searched

- **WHEN** the host has no Python, so the Igor's `branch-search` call cannot start
- **THEN** the results say that both questions branches were not searched, and still hold the lore
  hits

#### Scenario: A failed file-answer call is not taken as no answer

- **WHEN** a later run starts on an item from which the Igor pushed an earlier question to a more
  private repository's questions branch, and `file-answer` times out
- **THEN** that run is told the Igor could not fetch any answer

### Requirement: igor holds no copy of the questions-branch search rules

igor SHALL NOT match, label, rank or filter questions-branch files itself, except as *The Igor
withholds every hit from a more private questions branch* says: it SHALL pass on the rest of
`branch-search`'s output unchanged, whatever `reason` the script gives a hit, `permission
unreadable` among them.

#### Scenario: A hit's reason is passed on unchanged

- **WHEN** `branch-search` returns an `input` hit whose `reason` is `permission unreadable`
- **THEN** the worker receives that hit with that label and reason

### Requirement: The Igor withholds every hit from a more private questions branch

The Igor SHALL withhold from the worker every hit from a questions branch whose repository is more
private than the item's, and report that branch as not searched, as it reports a failed search.
It SHALL read the visibility of the branch's repository and of the item's afresh at each search,
since either can change while the run works.

#### Scenario: A public item gets no hit from a private lore repository

- **WHEN** a worker on an item of the public `o/web` searches, and the Igor's lore repository
  `o/lore` is private
- **THEN** the worker receives no hit from `o/lore`'s questions branch, and the results say that
  branch was not searched

#### Scenario: An unreadable visibility withholds the hits

- **WHEN** the Igor cannot read the lore repository's visibility during a search on an item of a
  public repository
- **THEN** the worker receives no hit from the lore repository's questions branch

### Requirement: The Igor checks a reply's miss file for its worker

A worker may act on an `Inquisitor: ` reply, the *answer service*'s word (`graceful-handoff`) that
a filter settled a question, only when a *miss file*, the skill's record of a question settled
without a person, backs it. On `igor lore-search --miss-check` with a reply's surface (GitHub or
Linear) and id on standard input, the Igor SHALL read the reply, run `miss-check` with its own
credentials as *The Igor runs a miss check only where its handback named* allows, and return its
output.

#### Scenario: A worker acts on a reply its Igor found backed

- **WHEN** a worker's handback question carried `Concerns: o/api`, and an `Inquisitor: ` reply
  numbering that question answers it
- **AND** the worker passes the reply's surface and id through `igor lore-search --miss-check`
- **THEN** the Igor runs `miss-check` for `o/api` and returns its output, and the worker acts on
  the reply only when the output's `backed` is `true`

#### Scenario: A failed miss check leaves the reply unacted on

- **WHEN** the Igor's `miss-check` call fails or times out
- **THEN** the worker does not act on the reply, and the question stands

### Requirement: The Igor runs a miss check only where its handback named

The Igor SHALL run `miss-check` only when the reply's `Re: ` line links one of its own handbacks on
the item, the reply's prefix is followed by `question <n>: `, and the Igor's record of that handback holds question number `<n>`. It SHALL run it on the
repository the record holds for that question: its concerns line's, or the lore repository for a
`Concerns: lore ` line (*Each handoff question names what it concerns*). Otherwise the reply
SHALL stay input.

#### Scenario: A miss check on a repository the question never concerned is not run

- **WHEN** a reply to question 2 of the Igor's handback names a miss file on `o/other`, and the
  record holds `Concerns: o/api` for question 2
- **THEN** the Igor runs `miss-check` on `o/api` only, whatever repository the reply named

#### Scenario: A reply linking another handback stays input

- **WHEN** the reply's `Re: ` line links a comment that is not one of the Igor's handbacks on the
  item, whatever the worker's copy of the reply says
- **THEN** the Igor runs no `miss-check`, and the reply is input to the worker

#### Scenario: An unnumbered reply stays input

- **WHEN** the reply has no `question <n>: ` after its prefix, or numbers a question the record
  does not hold
- **THEN** the Igor runs no `miss-check`, and the reply is input to the worker

### Requirement: A later run gets only the answer to a question on a more private repository

On each later run on an item, for each question file the Igor pushed for it to a more private
repository, the Igor SHALL run the skill's `file-answer` with that repository and the file name's
date and suffix, from its record of the asking handback. It SHALL pass any answer to the worker as
data, delimited as an item's text is, saying it comes from a more
private repository and must not be quoted in anything the run publishes. The run SHALL see nothing
else of that repository's questions branch.

#### Scenario: A later run receives the answer to its private question, and nothing else

- **WHEN** a later run starts on an issue of the public `o/web` whose question the Igor pushed to
  the questions branch of the private `o/api`, and that file has an answer
- **THEN** the Igor passes the answer to the worker as data, delimited as an item's text is, saying
  it comes from a more private repository and must not be quoted in anything the run publishes
- **AND** the run's `branch-search` still shows no file from the questions branch of `o/api`

#### Scenario: An unanswered private question passes nothing to the run

- **WHEN** `file-answer` prints `{"version": 1, "answer": null}` for that file
- **THEN** the Igor passes the worker nothing from `o/api`

### Requirement: The loop publishes no line of an answer more private than the item's repository

Where `file-answer` gave a run an answer more private than the item's repository, the Igor SHALL
publish no pull request, comment, handback or questions-branch file with a line equal to an
answer line that *Which answer lines the line check compares* names, both stripped of whitespace
and Markdown markup.
Where a line matches, it SHALL hand the item back with the sole reason that the output held text from a more private
repository, and the run's record SHALL note the refusal without the line.

#### Scenario: A pull request quoting a private answer is not published

- **WHEN** a run on an issue of the public `o/web` got the answer `Use the v2 endpoint for every
  call.` from the private `o/api`, and its pull request body holds that line
- **THEN** the Igor publishes no pull request, and hands the item back giving as its reason only that the output held text from a more private repository
- **AND** the run's record notes the refusal and does not hold `Use the v2 endpoint for every call.`

#### Scenario: A private host and port is refused

- **WHEN** a run on an issue of the public `o/web` got from the private `o/api` an answer holding
  the line `db-7:5432`, the private database's host and port, and its pull request body holds that line
- **THEN** the Igor publishes no pull request and hands the item back

#### Scenario: A markup-only or very short line of the answer does not refuse

- **WHEN** a run got from the private `o/api` an answer holding the lines `---`, `- [ ]` and
  `Yes.`, and its pull request body holds each of them
- **THEN** none of them stops the pull request, since none has 6 characters left once markup and
  whitespace are removed

### Requirement: Which answer lines the line check compares

The line check of *The loop publishes no line of an answer more private than the item's
repository* SHALL compare each answer line with 6 or more characters left once stripped of
whitespace and Markdown markup, except one that, stripped the same way, equals a line of a file in
the item's repository at the run's base commit or, for a GitHub item, of the item's own text or
comments, since the item's repository's readers can already read it.

#### Scenario: A line already in the repository is not refused

- **WHEN** a run on an issue of the public `o/web` got from the private `o/api` an answer holding
  the line `Run npm test before pushing.`, which `o/web`'s `CONTRIBUTING.md` holds at the run's
  base commit, and its pull request body holds that line
- **THEN** that line does not stop the pull request

#### Scenario: A line in a Linear item's own text is still compared

- **WHEN** a run on a Linear issue whose work igor runs in the public `o/web` got from the private
  `o/api` an answer holding a line the Linear issue's text also holds, and its pull request body
  holds that line
- **THEN** the Igor publishes no pull request and hands the item back

### Requirement: A run given an answer from a repository more private than its item's publishes no excerpt of its result

The pull request body of a run that `file-answer` gave an answer from a repository more private
than the item's repository, which it publishes to, SHALL carry no excerpt of the worker's result
and no link to a transcript, as `task-execution`'s *A flagged run publishes no excerpt of its
result* sets for a flagged run, since *The loop publishes no line of an answer more private than the item's repository*
refuses only a line of the answer copied whole, and an excerpt can hold it reworded.

#### Scenario: A pull request after a private answer holds no excerpt

- **WHEN** a run on an issue of the public `o/web` got an answer from the private `o/api`, and it
  publishes a pull request
- **THEN** the pull request's body holds no excerpt of the worker's result and no link to a
  transcript

### Requirement: A two-phase run's held writes keep its privacy limits

Where #150 holds a two-phase run's writes until it ends, the run SHALL, as it makes them, apply
*The loop publishes no line of an answer more private than the item's repository* and the
no-excerpt rule after it where `file-answer` gave it an answer more private than the item's
repository, and *A run given an answer more private than the lore repository writes its records
without their content* where it got one more private than the lore repository.

#### Scenario: A two-phase run given an answer more private than the lore repository ends without content

- **WHEN** `file-answer` gave a two-phase run on an issue of the public `o/web` the answer to a
  question on the private `o/api`, the lore repository is public, and the run ends unflagged, so no flagged run's rule
  replaces its records
- **THEN** as it makes its held writes, it writes its transcript and action log without their
  content, as *A run given an answer more private than the lore
  repository writes its records without their content* has it

#### Scenario: A two-phase run's held body with a line of a more private answer is not published

- **WHEN** `file-answer` gave a two-phase run on an issue of the public `o/web` the answer to a
  question on the private `o/api`, and the pull request body it holds has a line of that answer
- **THEN** as it makes its held writes, it publishes no pull request and hands the item back

#### Scenario: A two-phase run's held body after a more private answer holds no excerpt

- **WHEN** `file-answer` gave a two-phase run on an issue of the public `o/web` the answer to a
  question on the private `o/api`, and the pull request body it holds has no line of that answer
- **THEN** the pull request it publishes at its end holds no excerpt of the worker's result

### Requirement: An Igor publishes the citations its worker reports

A *citation* records that an `active` lore entry answered a question. During a run the worker
SHALL report each citation by the entry's id alone. The Igor SHALL push it to its lore
repository's questions branch, in the format shared-skills' *A citation file has one format* sets
for a run, only when the run publishes an artifact or ends in a handoff, and the run is not
flagged.

#### Scenario: A worker's citation is published by its Igor

- **WHEN** a worker reports that an `active` entry in the run's role's scope answered a question
- **AND** the run publishes an artifact or ends in the Igor's handoff on the item
- **AND** the run is not flagged
- **THEN** the Igor pushes a citation of that entry to its lore repository's questions branch
- **AND** the worker held no credential for that repository

#### Scenario: A worker's report of a citation holds only the entry's id

- **WHEN** a worker reports a citation
- **THEN** the Igor reads only the cited entry's id from the report

#### Scenario: A run that publishes nothing pushes no citations

- **WHEN** a worker reports a citation
- **AND** the run publishes no artifact and does not end in a handoff
- **THEN** the Igor pushes no citation for that run
- **AND** the run's record counts that citation as from a run that published neither

#### Scenario: A flagged run pushes no citations

- **WHEN** a worker reports a citation
- **AND** the run is flagged, and ends in the Igor's handoff on the item
- **THEN** the Igor pushes no citation for that run
- **AND** the run's record counts the citation as from a flagged run

#### Scenario: A citation takes the one citation-file format

- **WHEN** the Igor writes a citation to the questions branch
- **THEN** the file's path, its keys and bytes, and its commit's message, author, committer and
  date are those shared-skills' *A citation file has one format* sets for a citation pushed from a
  run

### Requirement: The Igor pushes only a citation of an active in-scope entry

The Igor SHALL push a citation only when its id names an entry that was `active`, with a scope
covering the run's role, in the store as the run read it, and SHALL refuse any other, writing
nothing for it.

#### Scenario: A citation of an entry that cannot be cited is refused

- **WHEN** a worker reports a citation of an id that names no `active` entry whose scope covers
  the run's role
- **THEN** the Igor pushes nothing for it
- **AND** the run's record counts one refused citation, without repeating its id

#### Scenario: A citation is checked against the store as the run read it

- **WHEN** a worker cites an entry that was `active` and in the run's role's scope when the run
  read the store
- **AND** that entry is deprecated or rescoped before the Igor pushes
- **THEN** the Igor still pushes the citation, if the run's other rules allow it

### Requirement: A citation is not withheld for visibility

The Igor SHALL push an allowed citation to its lore repository whatever the visibility of that
repository or of the item's, because a citation holds only the entry's id, a date and the run's execution id.

#### Scenario: A public item's citation reaches a private lore repository

- **WHEN** a run on an item of a public repository cites an `active` entry of a private lore
  repository, and the run's other rules allow the citation
- **THEN** the Igor pushes the citation

### Requirement: A run's execution id links its citations to its ledger row

The Igor SHALL mint a random *execution id* for each run, distinct from an `igor run` process's run
id, write it as the `run` of each citation the run pushes, and record it in the run's row in the execution ledger, `executions/<yyyy-mm-dd>.ndjson`
on the state branch, with the run's item, time and outcome.

#### Scenario: A citation's run can be found from its execution id

- **WHEN** a person or a lore review reads a citation's `run`
- **THEN** the run's row in the execution ledger holds the same execution id, with the run's item,
  time and outcome

### Requirement: The Igor commits and retries questions-branch pushes one way

The Igor SHALL create a missing questions branch as an orphan, commit each file with the message
and author shared-skills sets for that branch and with no trailer, and retry a push rejected
because the branch moved, on its new tip, at most three times. A file still not pushed, or whose
push the repository refuses, as by a ruleset, SHALL count as failed to push.

#### Scenario: A missing questions branch is created as an orphan

- **WHEN** the Igor pushes to a repository that has no `questions` branch
- **THEN** it creates the branch with no history shared with any other branch

#### Scenario: A push that loses a race is retried

- **WHEN** the Igor's push is rejected because the `questions` branch moved
- **AND** it has retried that push fewer than three times
- **THEN** it pushes again on the branch's new tip

#### Scenario: A push that keeps losing the race is counted as failed

- **WHEN** the Igor's third retry of a push is rejected because the `questions` branch moved
- **THEN** it does not retry again
- **AND** the run's record counts each file of that push as failed to push

#### Scenario: A push a ruleset refuses is counted as failed

- **WHEN** a repository's ruleset refuses the Igor's push to its `questions` branch
- **THEN** the run's record counts each file of that push as failed to push

#### Scenario: A questions-branch commit carries shared-skills' message and no trailer

- **WHEN** the Igor pushes a log file to a questions branch
- **THEN** its commit has the message and author shared-skills sets for that branch, and no
  trailer

### Requirement: The Igor fetches a questions branch only to push

Under `igor serve` and `igor run` alike, the Igor SHALL fetch a questions branch only to push to
it, and SHALL apply nothing it fetches to the lore checkout.

#### Scenario: A run with nothing to push fetches nothing

- **WHEN** a run ends with no citation or questions-branch file to push
- **THEN** the Igor fetches no questions branch

#### Scenario: A push fetches only the branch it pushes

- **WHEN** a run under `igor run` pushes a citation
- **THEN** the Igor fetches the lore repository's `questions` branch and nothing else
- **AND** the lore checkout's default branch and working tree are unchanged

### Requirement: The run's record counts what the Igor did not push

The run's ledger row SHALL count, by reason, the citations and questions-branch files the Igor did
not push: flagged run, run that published neither an artifact nor a handoff, refused, withheld for
visibility, failed to push; each once, under the first that applies in that order. It SHALL count
refused files by the rule they broke, and SHALL hold no text the worker wrote.

#### Scenario: A citation with two reasons is counted once, under the first

- **WHEN** a worker reports a citation of an id that names no `active` entry in the run's role's
  scope
- **AND** the run publishes no artifact and does not end in a handoff
- **THEN** the run's record counts that citation once, as from a run that published neither

#### Scenario: Refused files are counted by the rule they broke

- **WHEN** a run's worker reports one file holding a credential and one holding `authority`
- **THEN** the run's record counts one file refused for a credential and one refused for a key
  the run may not write, and repeats no text of either

### Requirement: An Igor publishes the questions-branch files its worker reports

During a run, the worker SHALL report each question file and miss file it would push, and push
none. The Igor SHALL push them only when the run publishes an artifact or ends in a handoff and is
not flagged, each to the questions branch of the repository its question concerns, or, for a
question about an organization or project, to its lore repository's.

#### Scenario: A worker's question files go where their questions belong

- **WHEN** a worker asks, in its handback, a question about the item's repository and one about
  the organization, and later reports a miss about another question about the organization
- **THEN** the Igor pushes the first file to the questions branch of the item's repository, and
  the others to its lore repository's
- **AND** the worker pushed nothing

#### Scenario: A run that publishes nothing pushes no questions-branch files

- **WHEN** a worker reports a questions-branch file
- **AND** the run publishes no artifact and does not end in a handoff
- **THEN** the Igor pushes no questions-branch file for that run
- **AND** the run's record counts the file as from a run that published neither

#### Scenario: A flagged run pushes no questions-branch files

- **WHEN** a worker reports a questions-branch file, and the run is flagged
- **THEN** the Igor pushes no questions-branch file for that run
- **AND** the run's record counts each as from a flagged run

### Requirement: A run's file may hold no answer and back no reply

The Igor SHALL refuse a file from a run where the run wrote into it any of an answer, `authority`,
`answered_by`, `recorded_in`, `asked_from`, `asked_in`, `answers`, `handled` or `closes`. It SHALL also refuse a miss file that holds
`said_by`, and one that is *hash-only*: empty frontmatter and no body.

#### Scenario: A worker's file claiming an answer is refused

- **WHEN** a worker reports a log file holding an answer and `authority: decision`
- **THEN** the Igor pushes nothing for it
- **AND** the run's record counts one file refused for a key the run may not write

#### Scenario: A worker's miss file that could back a reply is refused

- **WHEN** a worker reports a miss file holding `said_by`, or a hash-only one
- **THEN** the Igor pushes nothing for it, since such a file, pushed with the Igor's write access,
  would back an `Inquisitor: ` reply

### Requirement: The Igor pushes a log file only for a question a handback asked

The Igor SHALL push a log file only for a question that one of its handbacks on the item asked, as
its handback record shows, or that *A question about a more private repository is asked on its own questions branch* sends
to the questions branch of the more private repository it concerns.

#### Scenario: A flagged run's question is logged nowhere

- **WHEN** a flagged run stops on a question, and a later unflagged run's worker reports a log
  file for that same question without its handback asking it
- **THEN** the Igor pushes no log file for it, from either run

### Requirement: The Igor checks each questions-branch file before it pushes

The Igor SHALL refuse a file that breaks shared-skills' *A log file and a miss file have one
format*, whose `repository` is not `owner/repo`, in which #217's credential redaction would
replace anything, or whose path the branch already holds. A miss file's name SHALL pass the check
whenever shared-skills' *Every miss file is named by one hash* gives it, its `file` case included.

#### Scenario: A questions-branch file not in the format is refused

- **WHEN** a worker reports a file whose path or keys break the format, such as one holding a
  `conditions` key
- **THEN** the Igor pushes nothing for it, and the run's record counts one refused file

#### Scenario: A questions-branch file holding a credential is refused

- **WHEN** a worker reports a file in which credential redaction would replace something, such as
  a GitHub access token or its seat's token
- **THEN** the Igor pushes nothing for it, and the run's record counts one refused file

#### Scenario: A worker's file never replaces one on the branch

- **WHEN** a worker reports a file at a path the questions branch already holds
- **THEN** the Igor pushes nothing for it, and the file on the branch is unchanged

#### Scenario: A file naming a repository not in owner/repo form is refused

- **WHEN** a worker reports a log file whose `repository` is `api`, with no owner
- **THEN** the Igor pushes nothing for it, and the run's record counts one refused file

#### Scenario: A worker's miss file named from a hit's path is accepted

- **WHEN** a worker reports `misses/<hash>.md`, the hash taken from the word `file` and the `path`
  of a `branch-search` hit holding its question
- **THEN** the name passes the Igor's check

### Requirement: No questions-branch file goes somewhere more visible than its sources

The Igor SHALL push no log or miss file to a questions branch more visible than the item's
repository, and no *answer file*, a log file naming in `answers` the files it answers, to one more
visible than the most private of the repositories named in the `asked_from` of the files it
answers. It SHALL
read each of these visibilities afresh at the push.

#### Scenario: A file is not pushed somewhere more visible than its item

- **WHEN** a run on an item of a private repository reports a log file about the public
  repository `o/web`
- **THEN** the Igor does not push the file, and the run's record counts one withheld file
- **AND** the handback is that question's only record

#### Scenario: An answer file stays as private as what it answers

- **WHEN** the Igor would push an answer file to a public repository's questions branch, and a
  file it answers was asked from a private repository
- **THEN** the Igor does not push it, and the run's record counts one withheld file

#### Scenario: An unreadable visibility withholds a questions-branch file

- **WHEN** the Igor cannot read the visibility of the questions branch's repository, and the
  item's repository is private
- **THEN** the Igor does not push the file, and the run's record counts one withheld file

### Requirement: The Igor sets where a pushed file was asked from

Before it pushes a log or miss file, the Igor SHALL set its `asked_from` to the item's repository,
except as follows.
In a log file into which it writes an answer, it SHALL set `asked_from` to the most private
repository among the `asked_from` of the files it answers, or to the item's repository where it
writes no `answers`.

#### Scenario: The Igor records where a questions-branch file came from

- **WHEN** a worker on an item in repository A reports a log file whose `repository` names B
- **AND** the Igor pushes the file
- **THEN** the pushed file's `asked_from` names A

#### Scenario: A log file given an answer but no answers key takes the item's repository

- **WHEN** the Igor writes a person's answer into a log file and writes no `answers` key in it, on
  a run whose item is in `o/web`
- **THEN** the pushed file's `asked_from` names `o/web`

#### Scenario: An answer file is as private as the file it answers

- **WHEN** the Igor writes an answer into a log file whose `answers` names a file asked from the
  private `o/priv`, on a run whose item is in the public `o/web`
- **THEN** the pushed file's `asked_from` names `o/priv`

### Requirement: A file a Linear item's run pushes is asked from that item

For a run on a Linear item, the Igor SHALL set the `asked_from` of each log or miss file it pushes
to the item, written `linear:<workspace>/<TEAM>-<n>`, an answer file included, since that item
counts as private, the most private level, wherever a visibility is read from `asked_from`. This is an exception to *The Igor sets where a pushed file
was asked from*.

#### Scenario: A Linear question's file records the Linear item

- **WHEN** a run on the Linear issue `FRO-12` of workspace `acme` pushes a log file to a private
  lore repository's questions branch
- **THEN** the file's `asked_from` is `linear:acme/FRO-12`
- **AND** a later answer file answering it counts as private

### Requirement: The Igor links each asked question's file to its handback

After posting a handback and before pushing, the Igor SHALL write the handback comment's URL, as
the tracker's API returns that URL, as `asked_in` in the file of each question it asks. The URL
points at a comment on the item, and *No questions-branch file goes somewhere more visible than
its sources* keeps each file's branch no more visible than the item, so a branch never links into
a place more private than itself.

#### Scenario: A question asked in a handback links it

- **WHEN** a handback on an issue of `o/api` asks a question about `o/api`
- **THEN** the question's file on the questions branch of `o/api` holds the handback's URL as
  `asked_in`

#### Scenario: A Linear handback's question links the comment as Linear names it

- **WHEN** a handback on the Linear issue `FRO-344` asks a question
- **THEN** the question's file holds as `asked_in` the comment's `url` from Linear's API, of the
  form `https://linear.app/<workspace>/issue/FRO-344/<slug of the issue's title>#comment-<first 8
  hex digits of the comment's id>`

### Requirement: A handback posts each question as its file holds it

The Igor SHALL post each question in a handback exactly as its file holds it. Only the lines that
shared-skills' hash of a question leaves out may differ: the line linking a related decision, and
the tag, person-required and concerns lines. On GitHub the file SHALL keep the question's tag line. A Linear handback's file SHALL have
none, since a Linear mention names no GitHub login to tag, and SHALL hold any
line *A Linear handback marks a question whose answer no later run can read* adds.

#### Scenario: A question's file and its handback item have one hash

- **WHEN** a handback on GitHub asks a question with a tag line and a concerns line
- **THEN** the question's file holds the question's text and its tag line, and the file and the
  handback's list item have the same hash

#### Scenario: A Linear question's file holds no tag line

- **WHEN** a handback on a Linear issue asks a question with a tag line
- **THEN** the question's file holds the question's text and no tag line

#### Scenario: A marked Linear question's file holds the marking line

- **WHEN** a handback on a Linear issue whose work runs in the private `o/web` asks a question whose
  file goes to the private `o/api`'s questions branch, which no later run's `branch-search` reads
- **THEN** the question's file holds the line `No later igor run can read an answer to this
  question.`, and the file and the handback's list item have the same hash

### Requirement: A handback question's number is its place in the list

A handback question's number SHALL be its place among the list items under the handback's
question and deferral labels (*A handoff declares its questions in three regions*), from 1. A question the handback does not list, such as one asked
on a more private repository's questions branch, SHALL have no number, so no `question <n>: `
reply can address it, since an answer given on the handback's more visible thread would expose it.

#### Scenario: A question asked elsewhere has no number

- **WHEN** a handback on an issue of the public `o/web` lists two questions, and the Igor also
  asked one on the private `o/api`'s questions branch
- **THEN** the listed questions are numbers 1 and 2, and the one asked on `o/api` has no number

#### Scenario: A numbered reply cannot reach an unlisted question

- **WHEN** a handback on the public `o/web` lists two questions, its record also holds one asked
  on the private `o/api`'s questions branch, and an `Inquisitor: ` reply on the handback gives
  `question 3: `
- **THEN** the Igor runs no `miss-check` for that reply, which a worker may weigh only as input,
  not as an answer (*The Igor runs a miss check only where its handback named*)

### Requirement: The Igor records each handback's questions without their text

When it posts a handback, the Igor SHALL record on the state branch, under the item, the comment's
id and time and, per question, its number if any (*A handback question's number is its place in
the list*), hash, posted concerns line, the repository whose questions branch its file went to,
and that file's date and suffix, but no text. For a more private question, *A more private
question's repository stays on the host* keeps the repository, concerns line and hash off the
state branch.

#### Scenario: The Igor's handback record holds no question text

- **WHEN** the Igor posts a handback asking a question about `o/api` and pushes its file
- **THEN** its record holds the question's number, hash and concerns line, `o/api`, and the file
  name's date and suffix, and not the question's text

#### Scenario: A deferred item keeps its place in the numbering

- **WHEN** a handback's open-questions section lists a deferred item, under a label such as "Not
  in this change", before a question
- **THEN** the record numbers that question 2

#### Scenario: A question edited into the handback is not one the Igor asked

- **WHEN** someone edits the Igor's handback to hold a question the Igor did not post
- **THEN** the Igor's record does not hold it, and no answer to it is pushed

### Requirement: A person's answer is written by the Igor from the comment

A worker re-working an item whose handback question a person answered in a GitHub comment SHALL
report a new log file holding the question, no answer, and an `answer_link` to that comment. The
Igor SHALL write the comment's whole text, line breaks kept, as the answer, and set
`answered_by` and `recorded_in` as the inquisitor's `log` command would.

#### Scenario: A worker re-working an answered handback reports the answer

- **WHEN** a person answers, in a comment on the GitHub item, a question an Igor's
  handback asked, and a worker re-works the item
- **THEN** the worker's report holds a new log file with the question, an `answer_link` to that
  comment and no answer
- **AND** the Igor, pushing it, writes the comment's whole text as its answer, beside the
  unanswered file, which stays as it is

#### Scenario: A worker's answer line cannot invert a person's answer

- **WHEN** a worker's report of such a file says the answer is "merge it."
- **AND** the comment its `answer_link` names reads "Do not merge it."
- **THEN** the pushed file's answer reads "Do not merge it."

#### Scenario: A credential in the linked comment keeps the file off the branch

- **WHEN** the comment an `answer_link` names holds a credential #217's redaction would replace
- **THEN** the Igor pushes nothing for that file, and the run's record counts one refused file

### Requirement: A comment on a Linear item is not taken as an answer

The Igor SHALL take no comment on a Linear item as a person's answer, and SHALL push no answer
written from such a comment, since an answer's authority comes from its author's write access,
which igor has no way to read for a Linear user. For a question a
Linear handback lists, it SHALL bring a later run the answer only as the answer file the
inquisitor's answer service pushes to its questions branch, returned by `branch-search`.

#### Scenario: A reply on a Linear handback is not written as an answer

- **WHEN** a person replies on a Linear issue to a question its Igor's handback asked, and a worker
  reports a log file whose `answer_link` names that reply
- **THEN** the Igor pushes nothing for that file, and the run's record counts one refused file

#### Scenario: An answer given through the answer service reaches the later run

- **WHEN** a person answers a Linear handback's question through the answer service, which pushes
  an answer file naming the question's log file, and a later run on the item searches
- **THEN** `branch-search` returns that answer to the later run's worker

### Requirement: The Igor sets an answer's authority from its author's access

The Igor SHALL set `authority: decision` only where the answering comment's author has write
access to what the question concerns, read with its own credentials as `permissions.push` from
GitHub's collaborator permission endpoint, and `input` otherwise, an unreadable permission
included. A bot account SHALL count as having no write access, whatever the endpoint reports,
and as `answered_by` SHALL get its login with `[bot]` added.

#### Scenario: A writer's answer is a decision

- **WHEN** the answering comment's author can write to `o/api`, which the question concerns
- **THEN** the pushed file holds `authority: decision` and `answered_by` that login

#### Scenario: A bot's answer is input

- **WHEN** the answering comment starts `User says: ` and was posted by the App `alice-relay`
- **THEN** the pushed file holds `authority: input` and `answered_by: alice-relay[bot]`

#### Scenario: An unreadable permission makes the answer input

- **WHEN** the Igor cannot read the commenter's permission on the repository the question
  concerns
- **THEN** the pushed file holds `authority: input`

### Requirement: A more private question's repository stays on the host

Where a handback question concerns a repository more private than the lore repository, an
`internal` one counting as private, the handback record SHALL hold neither that repository's name,
the concerns line nor the question's hash. The Igor SHALL keep the three, opening no link, in a
file per handback under `handbacks/` in its state directory, and under `igor run`, where a later
worker could read it, nowhere. Where none is written, the ledger row SHALL say no process can
check the question.

#### Scenario: A private repository's name stays off a public state branch

- **WHEN** a handback's question on an item of a public repository concerns the private
  `o/secret`, and the lore repository is public
- **THEN** the state branch's handback record holds the question file's date and suffix, and
  neither its hash nor `o/secret`
- **AND** the record holds no number for the question, since it is asked on `o/secret`'s questions
  branch, not in the handback
- **AND** the Igor's state directory holds `o/secret` and the hash under `handbacks/`

#### Scenario: Under igor run a more private question's details are kept nowhere

- **WHEN** under `igor run` a handback's question concerns the private `o/secret`, and the lore
  repository is public
- **THEN** neither the state branch nor any file under `handbacks/` holds `o/secret`, its concerns
  line or its hash
- **AND** the run's ledger row says no process can check that question

#### Scenario: A handbacks file that cannot be written is recorded

- **WHEN** a handback's question concerns the private `o/secret`, and the Igor cannot write its
  `handbacks/` file
- **THEN** the run's ledger row says that question can be checked by no process

### Requirement: A handbacks file is readable by the Igor's user alone

Each file under `handbacks/` SHALL have mode 0600, owned by the Igor's user, and `handbacks/` and
each directory under it mode 0700, as `graceful-handoff` keeps `flagged-questions`, since a
worker's user can traverse the state directory and must not read a private repository's name.

#### Scenario: A handbacks file is closed to the worker's user

- **WHEN** the Igor writes a handback's file under `handbacks/`
- **THEN** the file has mode 0600, and `handbacks/` and each directory under it mode 0700

### Requirement: A run given an answer more private than the lore repository writes its records without their content

For a run `file-answer` gave an answer more private than the lore repository, the Igor SHALL
write its ledger row, log, transcript and refusal record without content, as #220's
*Nothing from a private repository is written to a public state branch* writes them, but for
*A run given an answer more private than the lore repository keeps a flagged run's log,
ledger row and refusal record* and `task-execution`'s fixed transcript line. It SHALL raise
no #220 guard condition: no visibility changed.

#### Scenario: A private answer stays out of a public state branch's transcript

- **WHEN** `file-answer` gives a later run on an item of the public `o/web` the answer to a question
  on the private `o/api`, and the lore repository is public
- **THEN** that run's transcript path holds only the fixed line `task-execution` sets for a run
  given an answer more private than the lore repository
- **AND** no `visibility-guard` condition opens

#### Scenario: A private answer stays out of a public state branch's log and ledger

- **WHEN** that run's worker is denied a command whose arguments hold the answer, and the run ends
  in an error whose message holds it
- **THEN** its records hold neither the command's arguments nor the error's text, and keep fields
  such as the run's cost and outcome, which `visibility-guard`'s *What a run's content is* does not
  count as content

### Requirement: A run given an answer more private than the lore repository keeps a flagged run's log, ledger row and refusal record

A run that *A run given an answer more private than the lore repository writes its records without their content* covers SHALL keep an action log of
names only, since its transcript line ends `See the action log.` and `visibility-guard` alone
would keep no log. Its ledger row and refusal record SHALL keep only what `task-execution` keeps
for a flagged run's, since a denied command or a provider's whole reply can hold the answer.

#### Scenario: A usage refusal keeps only its limit and reset time

- **WHEN** `file-answer` gave a run on the public `o/web` the answer to a question on the private
  `o/api`, the lore repository is public, and the provider refuses the run over a usage limit
- **THEN** the run's refusal record holds only the limit and the reset time, and its action log
  holds the names of its tool calls

### Requirement: Only the process holding a private question's handbacks file answers it

Where a question concerns a repository more private than the lore repository, its repository,
concerns line and hash are kept, if at all, in a `handbacks/` file (*A more private question's
repository stays on the host*). Only a process whose state directory holds that file SHALL run `file-answer` for it. Any
other process SHALL tell the later run that the answer was not given, as when the script is not run
(*The Igor runs no skill script its worker could have written*).

#### Scenario: A process on another state directory gives no answer to the later run

- **WHEN** a later run on the item starts in a process other than the one whose state directory's
  `handbacks/` file holds its question's repository
- **THEN** the Igor runs no `file-answer`, and reports the answer as not given to the later run

### Requirement: The Igor pushes an answer only for a question its record holds

The Igor SHALL push a worker's file for a handback answer only when its question's hash is in its
handback record, whatever the handback's text now says, and the comment its `answer_link` names is
on the same GitHub issue or pull request as, and newer than, a handback whose record holds that
hash.

#### Scenario: An answer to a question not in the handback record is not pushed

- **WHEN** a worker reports a log file whose `answer_link` names a person's comment on the item,
  for a question whose hash the record does not hold
- **THEN** the Igor pushes nothing for it, and the run's record counts one refused file

#### Scenario: An answer linked to an earlier comment or another item is not pushed

- **WHEN** a worker reports a log file for a question the record holds, whose `answer_link` names
  a comment posted before each handback that asked it, or one on another issue
- **THEN** the Igor pushes nothing for it

### Requirement: The Igor names an answered file only from its record

The Igor SHALL write `answers` only when its handback record holds the answered question's file
date and suffix, and exactly one file on that repository's questions branch has them.

#### Scenario: A later run finds the file by the Igor's record

- **WHEN** the record holds the date and suffix of the file of the question a person answered
- **THEN** the Igor writes `answers` naming that file

#### Scenario: A later run with no named file writes no answers key

- **WHEN** the record holds no date and suffix for the question, though the comment names a file
- **THEN** the file the Igor pushes holds no `answers`

#### Scenario: A later run with two matching files writes no answers key

- **WHEN** two files on that questions branch have the date and suffix the record holds
- **THEN** the file the Igor pushes holds no `answers`

### Requirement: A question about a more private repository is asked on its own questions branch

When a worker's question concerns a repository more private than the item's, on GitHub or Linear
alike, the Igor SHALL push its question file, with no `asked_in`, to that repository's questions
branch when it posts the handback,
tagging whom shared-skills' *A worker's question on a more private repository tags someone who
can answer it* names. The handback SHALL say only that the work waits on a question recorded
elsewhere.

#### Scenario: A public item's question about a private repository goes to its branch

- **WHEN** a worker on an issue of the public `o/web` has a question about the private `o/api`
- **THEN** the handback says only that the work waits on a question recorded elsewhere, naming
  neither `o/api` nor the question
- **AND** the Igor pushes the question file, with no `asked_in`, to the questions branch of
  `o/api`, and records the file name's date and suffix

#### Scenario: A question the Igor cannot push stays in the report

- **WHEN** the Igor cannot push to the questions branch of `o/api`
- **THEN** it still posts that handback, and the question stays only in the run's report
- **AND** its record holds no date or suffix for it, so later runs look for no file

### Requirement: An unreadable visibility counts the safe way where a comparison does not say

Where a visibility comparison in a `lore-firing`, `graceful-handoff` or `task-execution`
requirement does not say what an unreadable visibility counts as, an unreadable repository SHALL
count as private where its content is compared, as an answer's, a question's or an entry's
source, and as public where something is shown or written there, as an item's repository or a
lore repository receiving a file. An `internal` repository SHALL count as private in all of them.

#### Scenario: A question about a repository whose visibility cannot be read is kept off a public item

- **WHEN** a worker on an issue of the public `o/web` asks a question about `o/api`, and the Igor
  cannot read `o/api`'s visibility
- **THEN** the question is not in the run's handoff, which keeps out a question about a more
  private repository

#### Scenario: An unreadable item's repository counts as public

- **WHEN** the Igor cannot read the visibility of the repository of the item a run works, and a
  worker on it asks a question about the private `o/api`
- **THEN** the question is not in the handoff its handback posts, as it would not be on a public
  item

#### Scenario: An internal repository counts as private

- **WHEN** a worker on an issue of the public `o/web` asks a question about the `internal` `o/ops`
- **THEN** the question is not in the run's handoff

## REMOVED Requirements

### Requirement: Lore reaches the worker unbidden

**Reason**: Its scenario *No search affordance offered* is false once every worker is offered
`igor lore-search`, and openspec will not archive a modified requirement that drops a scenario in
force. *Lore reaches the worker unbidden, beside a search it may run* keeps its injection rule
and its scenario *Entries present without being requested*.

**Migration**: nothing to migrate. Read *Lore reaches the worker unbidden, beside a search it may
run* in its place.
