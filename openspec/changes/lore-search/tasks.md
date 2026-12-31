## 1. Remove the ban from the code

- [ ] 1.1 Delete the test *offers a worker no way to search the store* from
      `test/firing.test.ts`, and the line `lore-firing: No search affordance offered` from
      `openspec/spec-trace-baseline.txt`
- [ ] 1.2 Rewrite the header comment of `src/firing.ts` so it no longer says a worker has no
      search, and says instead that the worker never has to ask: lore is injected before it runs
- [ ] 1.3 A test that the rendered lore holds every active, in-scope entry allowed to fire, though
      no search asked for one
      (*Injection does not wait on a search*)
- [ ] 1.4 Firing drops a `project:` entry when the item's repository is more visible than the
      repository the scope names, before the firing budget is applied. One function in
      `src/firing.ts` decides it, and 2.4 calls the same function. Tests for each scenario of
      *A project entry does not fire into a more visible item's run*
- [ ] 1.5 Firing and `igor lore-search` drop any entry with even one source more private than the
      item's repository, in the same function as 1.4. An entry's sources are the repositories its
      provenance items' `source`s name, the field #100 adds, plus, where the item's repository is
      public, the lore repository, which holds every entry's wording. No source is ever parsed from
      a provenance item's `url`. The run's ledger row counts the entries 1.4 and 1.5 keep
      from firing, as a number alone. Tests for each scenario of *No entry reaches a run more
      visible than its sources* and *A run's ledger row counts the entries kept from it for
      visibility*
- [ ] 1.6 One visibility comparison helper, used by every comparison this change adds. By default
      it counts an unreadable repository as private where its content is compared, as an
      answer's, a question's or an entry's source, and as public where something is shown or
      written there; code for a requirement that states its own rule passes that rule instead.
      It counts `internal` as private always. Tests for *An unreadable visibility counts the safe way where a comparison does
      not say*

## 2. The search igor runs for its workers

- [ ] 2.1 One exported function in `src/firing.ts` that takes entries and the run's role and
      returns the `active` entries whose scope covers the role, using `scopeMatches`, the
      function firing uses. Tests for *A search never shows an out-of-scope entry*, *A search
      returns no entry that is not active* and *A search hit is not a firing*
- [ ] 2.3 `igor lore-search`: offered to every worker whatever its role's `commands`, reading its
      input on standard input, refusing empty input, and reaching the Igor on the channel *A run's search channel is kept to its worker* sets: under `igor
      serve`, a Unix socket of the Igor's user and the run's slot group, mode 0660, answering only
      a peer whose uid is the run's slot user's, read as 7.13 settles. The socket sits in a
      directory only the Igor's user can write, which the slot group may traverse, so no worker
      can replace the socket's path with a link to an Igor-owned file, such as the App key, before
      the Igor sets the socket's group and mode. `igor
      lore-search` finds it with no new variable, from what the worker's environment holds; record
      in design.md the place chosen and how the command finds it. A worker off the Igor's host,
      which #242 allows, gets no channel from this change; a change that runs a worker on another host
      gives it a channel only that worker and the Igor can reach. Role validation accepts a role whose own `commands` lists `igor lore-search` though the
      `commands` it inherits do not, and every worker gets the command whatever its role lists, as
      `role-config`'s *Any worker may run the lore search* requires. Tests for each scenario of
      `lore-firing`'s *An Igor runs its worker's lore searches* and *A run's search channel is kept
      to its worker*, `surface-adapter`'s *igor lore-search is the worker's command*, `lore-firing`'s *Search results never arrive as
      injected lore*, and `role-config`'s scenarios naming the command
- [ ] 2.4 The lore search: whole-word, case-ignored matching of the question's terms against
      each entry's `claim`, the `prose` field of its `conditions` and its body, ranked and capped as the inquisitor skill's filter 1 does, dropping
      an entry the single function of 1.4 and 1.5 keeps from firing. Tests for the scenarios of *igor
      lore-search matches lore as plain text*, *igor lore-search ranks and caps its lore hits as
      the inquisitor skill's first filter does* and *igor lore-search returns no entry kept from firing for
      visibility*
- [ ] 2.5 The Igor runs the inquisitor skill's `branch-search` from the copy in the worker's
      pinned skills directory (the `pinned-skills` change), with its own App token, on the item's
      repository's and the lore repository's questions branches, passing `--item` and never
      `--linear`, which would count a Linear item as private where it is a destination, and hands the script's JSON output to the worker unchanged apart
      from the hits it withholds. Where a call fails, the results name that branch as not searched
      and keep the other branch's hits. Against a stub script, write tests for the scenarios of
      *The Igor reads two questions branches with branch-search*, *A branch search that fails is
      named as not searched*, *igor holds no copy of the questions-branch search rules*, *The Igor
      withholds every hit from a more private questions branch* and *The Igor runs no skill script
      its worker could have written*
- [ ] 2.6 The Igor runs `miss-check` for a reply a worker names, reading the reply by its id and
      the record (4.4) of the handback it answers, and `file-answer` for each question it pushed to a more private
      repository, passing its answer as data, delimited as an item's text is. Tests for the scenarios of *The Igor checks a reply's miss file for its
      worker*, *The Igor runs a miss check only where its handback named*, *A later run gets
      only the answer to a question on a more private repository* and *Only the process holding a
      private question's handbacks file answers it*
- [ ] 2.7 Execution sets `IGOR_RUN` as *Execution marks each run for the inquisitor skill* says.
      Tests for its scenarios; the test for the Igor's own run waits on 3.6

## 3. What a run publishes

- [ ] 3.1 Define the worker's report, written to the outbox the `worker-user` change (#175)
      defines: citations by entry id, questions-branch files, lore entries, the category flag, and
      the mark that the report is whole. Every worker sends it on every run, whether or not its
      role runs the inquisitor, and so does each other model step igor runs in an execution, such
      as the prose and bug-hunter steps of `signed-publishing` (#153) once it lands (*Every model
      step of an execution counts as a worker run*)
- [ ] 3.2 The Igor mints an execution id and records it in the run's ledger row. A test for *A
      citation's run can be found from its execution id*
- [ ] 3.3 Citations: the Igor pushes allowed citations in shared-skills' citation format,
      refusing one that names no `active` in-scope entry. Tests for each scenario of *An Igor
      publishes the citations its worker reports*, *The Igor pushes only a citation of an active
      in-scope entry* and *A citation is not withheld for visibility*, and for *A citation push
      needs no allow action*
- [ ] 3.4 Questions-branch pushes: orphan creation, commit form, three retries, a refused push
      counted, fetching only to push. Tests for the scenarios of *The Igor commits and retries
      questions-branch pushes one way* and *The Igor fetches a questions branch only to push*
- [ ] 3.5 Questions-branch files: placement by the repository a question concerns, the checks
      before a push (format, `owner/repo`, #217's credential redaction called rather than
      copied, path taken, keys a run may not write, miss files that could back a reply),
      visibility, `asked_from` and `asked_in`. Tests for each scenario of the `lore-firing`
      requirements from *An Igor publishes the questions-branch files its worker reports* to *The
      Igor links each asked question's file to its handback*, and for *A questions-branch file
      push needs no allow action*
- [ ] 3.6 Once #211 specifies how an Igor runs the inquisitor skill itself and where that run's
      report goes, build *The Igor's own inquisitor run is held to a worker's rules* and its
      scenarios
- [ ] 3.7 The run's record counts what was not pushed, by reason and by refusal rule. Tests for
      *The run's record counts what the Igor did not push*
- [ ] 3.8 A person's answer: the Igor writes the comment's whole text, sets `authority` from the
      commenter's permission read with its App token, `answered_by` and `recorded_in` as the
      inquisitor's `log` command does, and `answers` from its handback record (4.4). Tests for
      each scenario of the `lore-firing` requirements *A person's answer is written by the Igor
      from the comment*, *The Igor sets an answer's authority from its author's access*, *The Igor pushes an answer only
      for a question its record holds* and *The Igor names an answered file only from its record*.
      An `answer_link` naming a comment on a Linear item is refused. Tests for *A comment on a
      Linear item is not taken as an answer*
- [ ] 3.9 A run's lore entries: proposed as `provisional` where the role allows `propose-lore`,
      checked for visibility and for an id an out-of-scope entry already holds, assigned and
      authored as *A run entry goes to whoever gave the answer it records* and *A run entry that records no person's answer names the Igor as its provenance author* say. Tests for each scenario of the
      `lore-review` requirements this change adds. No role can list `propose-lore` until
      `lore-from-corrections` adds it to the vocabulary, so until then the tests run against a
      role fixture that lists it
- [ ] 3.10 Before publishing a pull request, comment, handback or questions-branch file for a run
      that `file-answer` gave an answer from a repository more private than the item's
      repository, the Igor strips whitespace and Markdown markup from each line of the answer and of the
      text it would publish. The markup removed is list markers, checkboxes, heading `#`s,
      blockquote `>`s, emphasis and strikethrough marks, backticks, table pipes and rules, and a
      link's or image's square brackets and parentheses, keeping both its text and its URL. Where a line of that text equals an answer
      line with 6 or more characters left, it publishes none of that output and hands the item back. It
      compares no shorter answer line, and none that equals, stripped the same way, a line of a
      file in the item's repository at the run's base commit or, for a GitHub item, of the item's text or comments.
      Tests for *Which answer lines the line check compares*. Separately,
      where the answer is more private than the lore repository, whose visibility the state branch
      has, the Igor writes the run's ledger row, action log and transcript without their content,
      as #220's guard writes them on a mismatch, but keeps an action log of names only and a
      refusal record of the limit and reset time only, as for a flagged run. A run both flagged and
      given an answer more private than the lore repository writes only the flagged run's line from task 5.1. The Igor raises none of #220's conditions, which alert
      the operator to a store whose visibility no longer fits its repositories, since no
      repository's visibility has changed. In place of the transcript, the Igor writes this line to the run's transcript path.
      Its wording is the repository owner's, so it may not be reworded:

      ```text
      Transcript withheld: this run was given an answer from a more private repository. See the action log.
      ```

      The pull request body of a run given an answer from a repository more private than the
      item's repository carries no excerpt of the worker's result and no link to a transcript, as
      a flagged run's body carries none. Tests for *The loop publishes no line of an answer more private than the item's repository*, *A run given an answer from a repository more private than its item's publishes no excerpt of its result*, *A run given an answer more private than the lore repository writes its records without their content*, *A run given an answer more private than the lore repository keeps a flagged run's log, ledger row and refusal record* and *A run given an answer more private than the lore repository writes a fixed line in place of its transcript*

- [ ] 3.11 A Linear item's repository is the one igor runs its work in. Every visibility
      comparison uses that repository's visibility where the item is a destination, and counts the item as private where it
      is the source: for the log and miss files a run on it writes, their `asked_in` links, and a
      run entry the run draws from it. #220 decides how the item's words in a transcript or
      published text are handled. Tests for *The
      item's repository is where its work runs*, *A Linear item takes its work repository's
      visibility as a destination and stays private as a source* and *A Linear item's words take
      the most private level in its run's files*, once
      #161 gives igor a Linear item to run
- [ ] 3.12 A two-phase run making the writes #150 held applies 3.10's line check and no-excerpt
      rule where it got an answer more private than the item's repository, and *A run given an
      answer more private than the lore repository writes its records without their content*
      where it got one more private than the lore repository. Tests for *A two-phase run's held
      writes keep its privacy limits*
- [ ] 3.13 Build citations and every questions-branch file a run reports into #150's held
      store, where a two-phase run keeps its writes until it ends. #150's task 13.63 holds the
      citations. Of the questions-branch files it holds only those for a question that this
      change "stores aside rather than answers", in 13.63's words, so build the store to hold
      every questions-branch file a run reports. The
      Igor pushes a two-phase run's citations and files as the run ends, and only if it ends
      unflagged, so a flag raised by any step after the one that reported them keeps them unpushed. A test for *A flagged run pushes no citations* in a
      two-phase run whose worker reports a citation and which a later step then flags
- [ ] 3.14 Once #228 lands, each citation, questions-branch file and lore-entry pull request the
      Igor pushes for a run goes through #228's gate *A run rechecks the stop just before each
      write outside the execution log*, as #228's task 2.18 asks of this change. A test that the
      Igor pushes none of them for a run whose role or seat a stuck condition stopped just
      before the push

## 4. The handback

- [ ] 4.1 `composeHandoff` (`src/handoff.ts`) starts every handoff with the marker line, which
      no other comment the Igor posts starts with. Where the handoff answers a mention, put
      the line `In reply to <the mention's link>`, the first line that `replyTo` (`src/mentions.ts`)
      writes, directly below the marker line. Don't pass the handoff through `replyTo`, which breaks up
      HTML comments, and with them the handoff's own marks, which are HTML comments such as the marker
      line. A handoff that answers a mention must still notify nobody and never read as a stop or a
      go-ahead, so pass all of it but those marks, the `In reply to` line included, through
      `notifyingNobody` (`src/github-text.ts`) and `withoutCommands` (`src/signals.ts`), as `reply` in
      `src/github-mentions.ts` does, and test both.
      `repliesTo` (also in `src/mentions.ts`) looks for the `In reply to` line only on a comment's first
      line, so have it skip a first line that is the marker. Tests for *Every handoff comment starts with
      igor's handback marker* and *A handoff that answers a mention names it on its second line*
- [ ] 4.2 A handoff's questions sit in the three regions, each with its concerns line,
      person-required line and tag line, and a held-back question is not stated. Tests for each
      scenario of the `graceful-handoff` requirements from *A handoff declares its questions in
      three regions* to *A question's text holds no line saying its answer cannot be read*
- [ ] 4.3 Each question is posted exactly as its file holds it. A test for *A handback posts
      each question as its file holds it*
- [ ] 4.4 The handback record on the state branch: comment id and time; per question its number,
      hash, concerns line, repository, and pushed file's date and suffix; no text. A question's
      repository, concerns line and hash go under `handbacks/` in the state directory instead
      where that repository is more private than the lore repository, and under `igor run` nowhere, since a later worker could read them.
      Tests for *A handback question's number is its place in the list*, *The Igor records each
      handback's questions without their text* and *A more private question's repository stays on
      the host*. Each `handbacks/` file is mode 0600 in directories of mode 0700; a test for *A
      handbacks file is readable by the Igor's user alone*
- [ ] 4.5 A question about a more private repository is pushed to that repository's questions
      branch and not asked in the handback. Tests for *A question about a more private
      repository is asked on its own questions branch*
- [ ] 4.6 Before posting a handback on a Linear item, the Igor marks each question no later run
      could read an answer to, with the line *A Linear handback marks a question whose answer no
      later run can read* gives: every question where a later run's Igor would run no `branch-search`, as under an `igor run`,
      where the worker can write the `branch-search` script and so the Igor never runs it.
      Where a later run's Igor would run `branch-search`, it marks each question that *A Linear
      handback marks a question whose answer no later run can read* names: one whose file is
      bound for a questions branch other than the item's repository's and the lore repository's,
      or one the Igor's pre-push checks would refuse or withhold for visibility. Where at least one question
      is unmarked, the handback ends with the line *A Linear handback says where its answers are
      read* gives. Each line is word for word and may not be reworded without changing the
      requirement that gives it. Tests for each scenario of those two requirements

## 5. Flagged runs and flagged holds

- [ ] 5.1 The category flag and the completed report (3.1): a run is flagged as `task-execution`
      says. Tests for each scenario of the `task-execution` requirements from *A worker reports
      the categories its run met* to *A run's categories reach only the host's question file*. In
      place of a transcript, a flagged run writes this line to its transcript's path, which may
      not be reworded:

      ```text
      Transcript withheld: this run met, or may have met, a sensitive question. See the action log.
      ```

- [ ] 5.2 A flagged run's handoff and its question file on the host, opened without following a
      link. Tests for each scenario of the `graceful-handoff` requirements from *A flagged run's
      handoff states its reason only in fixed words* to *A question that cannot be kept does not
      stop the handoff*, and, since the question file is kept in the state directory, for the scenario
      *With neither STATE_DIRECTORY nor XDG_STATE_HOME set, the state directory is under the home
      directory*
- [ ] 5.3 Flagged holds: the record, entries, rebuild from the ledger, release by `igor release`
      or a writer's edit, deletes in a process's own directory, whether a run is gone part-way,
      judged by the serving process's start id or the `igor run`'s run lock (`pinned-skills`), and
      what opens the `release stuck` and `hold mismatch` notices, which 5.5 builds. No worker resolves a conflict on a flagged-held item's pull request until its flagged holds
      are released, and a released item stays a candidate until a cycle triages it with no flagged
      hold open, whatever the watermark says. Tests for each
      scenario of the `work-triage` requirements. Keep to the TLA+ model in `model/`, which the `tla-lore-search` workflow
      runs: the tests and code keep to its invariants, and build one comparison of the record with
      the ledger, not a rule for each kind of mismatch
- [ ] 5.4 `igor release`'s role argument, through which it acts as that role's App, and its
      flags with the names `docs/deployment.md`'s runbook uses: `--files-gone`,
      `--delete-unnamed`, `--batch` and `--directory`. Where the implementation
      names one otherwise, change the guide in the same pull request
- [ ] 5.5 The three notices, `question not kept`, `release stuck` and `hold mismatch`, built
      beside `src/conditions.ts`'s conditions and not as condition keys: rebuilt each cycle,
      written to no branch, listed beside the conditions by `igor conditions <role>`, which reads
      the ledger as that role's App with `igor run`'s credentials for it. A release is stuck on
      another state directory where the hold entry's id differs from the serving process's
      state-directory id. That id is read from #242's serving record (*A serving process rewrites
      its serving record every 5 minutes*), which #242 must extend to carry it, as #204 lists. A refused delete is read from the state
      directory's `refused-paths` file, which every refused move or delete appends a line to, as
      graceful-handoff's *A refused move or delete is recorded only on the host* says, and counts
      while its item's hold is open. Tests for each scenario of the `stuck-conditions`
      requirements and of that graceful-handoff requirement
- [ ] 5.6 `worker-user`'s task 8.3 gives `deploy/docker-compose.yml` its `STATE_DIRECTORY`
      setting and trees volume. Check that they leave `flagged-questions` writable by the image's
      user and not hidden by the trees volume; change them only by citing that task
- [ ] 5.7 A flagged two-phase run under #150 gives only how many paths it left out of its commit,
      in its reply on the pull request and in the pull request's body, and names none. A test for
      *A two-phase run flagged in its fix round names no left-out path*
- [ ] 5.9 The prompt of #150's consistency read ends with igor's fixed instruction to send the
      completed report 3.1 defines, as 8.1's MODIFIED delta of #150's read-prompt
      requirement has it. A test for that delta's scenario
- [ ] 5.10 No cycle starts #150's consistency read on a flagged-held item's pull request until
      the item is released. A test for *A read due on a flagged-held item's pull request waits for the release*
- [ ] 5.11 A model step of a two-phase run ended by a seat's limit, a person's stop, #228's stop
      on a condition, the loss of the run's claim, a removed seat file or the death of the Igor's
      process flags nothing for its missing report, and the run keeps and publishes nothing that
      step wrote or ran, its action-log entries included; a step that ends by itself without its
      whole report still flags the run. Where the step's outbox holds a flag, read it before #150's
      task 13.70 discards the outbox, so the flag still flags the run. Tests for each scenario of *A two-phase step cut off from outside flags nothing for
      its missing report*

## 6. Identity

- [ ] 6.1 `igor identity <role>` prints `igors/<role>.yaml`'s contents from the App's credentials
      and, where the role acts on Linear, its Linear app user. Tests for *igor identity prints
      the file a role's setup adds*
- [ ] 6.2 At startup `igor run` and `igor serve` read `igors/<role>.yaml` from the lore
      repository's default branch and refuse to start unless it is byte for byte what `igor
      identity <role>` prints, comparing text, never parsing the file as YAML. Tests, through
      `igor identity`'s output and the startup check, for each scenario of *An Igor's identity is
      published in a file on the lore repository*, *The identity file has one exact form* and *An
      Igor refuses to start without its own identity entry*

## 7. Facts to check before anyone relies on them

- [ ] 7.1 Once `pinned-skills`, `worker-user` and shared-skills #25 and #128 have landed, whether
      a worker running the inquisitor skill reaches filter 1 through `igor lore-search`. If not,
      file an issue against shared-skills #128 before any worker relies on lore search
- [ ] 7.2 Under `igor serve`, `worker-user`'s start check already keeps the lore checkout
      unreadable to the worker. Under `igor run` the worker can read it, since the worker runs as
      the Igor's own user (`worker-user`), so before this change is archived file an issue: such a
      worker can see entries outside its role's scope, and entries withheld for visibility, with no
      search at all
- [ ] 7.3 Whether a worker allowed only `Bash(igor lore-search)` can run `igor lore-search
      --miss-check` too, and whether it can feed the command its standard input (search text, or a
      reply's surface and id) in a form that keeps it out of shell expansion, such as a quoted
      heredoc. If `--miss-check` is refused, give miss checks a form the permission admits; if
      standard input cannot be fed safely, give the command another way to take it. Do either
      before any worker relies on it, and record the form that works, changed or not, in
      shared-skills #128's task 0.6
- [ ] 7.4 Once igor PR #202 sets the path of the scribe's decision records, file an issue to add
      them to *igor lore-search matches lore as plain text* and to its ranking, as filter 1
      treats an `accepted` record as an answer
- [ ] 7.5 Whether a run the provider refuses over a usage limit ever ends with its worker's
      completed report. If none does, file an issue: a refused run's refusal record then never
      keeps the reply the provider sent
- [ ] 7.6 Once 3.1 and 5.1 are built, how reliably a worker sends its whole-marked report on a
      run that met no question. If workers often omit it, file an issue: those runs lose their
      transcripts, pull request summaries and refusal replies
- [x] 7.7 Whether the Igor's App installation can read who made each kind of edit to an item, as
      #141 reads it. It can, measured in adamstallard/igor-throwaway-tests#29 (2026-12-05): the
      App's installation token reads the body and comment editor through GraphQL (`editor`,
      `lastEditedAt`, `userContentEdits{editor editedAt}`), the `actor` of the title, label and
      assignee events through REST, and the collaborator permission endpoint, exactly as a
      person's token does. The code that reads an edit's author respects two facts the measurement
      found. Body and comment edits are attributable only through GraphQL; REST records no event
      for them. In each body's and comment's `userContentEdits`, the oldest node is the original
      text, not an edit: its `editedAt` is the creation time and its editor the author, so the
      code skips that node by position (*An item's original text is not an edit*). Not measured:
      an editor without write access, and an App as editor. The code reads both as it reads any
      editor, so neither starts a release, since one has no write access and the other is a bot
- [ ] 7.8 Whether Claude Code keeps per-user state under `HOME` outside `~/.claude` and
      `~/.claude.json`, which `pinned-skills` resets. If it does, file an issue against
      `pinned-skills`
- [ ] 7.9 How igor, a Node program, opens each path component under `flagged-questions` and
      `handbacks/` without following a link and without racing a same-user worker: Node's `fs` has no
      `openat2` or directory-relative calls, and `O_NOFOLLOW` guards only the last component.
      Choose a mechanism, and open a file with `O_NONBLOCK` and check it with `fstat` before
      writing
- [ ] 7.10 How the state-directory id file is created only once when two processes sharing the
      directory start together, such as by an exclusive create, and that it survives a
      recreated Docker container
- [x] 7.11 Whether a Linear comment keeps `<!-- igor:handback -->` as its first line. It does,
      measured on 2026-12-05 in a Linear workspace (issue FRO-344, comment
      a000b2f9-a578-49ba-989a-79bd373fed9f): a comment posted with that first line read back with
      it exactly, and so did an issue description. Linear handoffs keep the marker form. The write
      and read went through Linear's MCP server, which converts Markdown to Linear's stored
      document and back; 7.14 measured the GraphQL path igor posts through. Whether Linear's UI
      hides the line was not checked
- [x] 7.12 The form of a Linear comment's URL, which *The Igor links each asked question's file
      to its handback* states. Measured on 2026-12-20 on Linear issue FRO-344 (comment
      3b381c18-e77c-41d6-b886-cc0f1d24ce85, posted through GraphQL `commentCreate` and read back
      with a `comment` query): the comment's `url` is
      `https://linear.app/<workspace>/issue/<TEAM>-<n>/<slug of the issue's title>#comment-<first 8 hex digits of the comment's id>`,
      a form igor could only rebuild from the issue's title, so the requirement takes the URL
      Linear returns
- [x] 7.13 How the Igor reads the uid of a search-channel peer, which Node 26's `net` gives no
      way to read. Measured on 2026-12-05 on macOS with Node 26.3.0: `getpeereid` from
      `/usr/lib/libSystem.B.dylib`, called through the experimental `node:ffi` module under
      `--experimental-ffi` on the accepted socket's descriptor, returned the connecting process's
      uid. That descriptor came from `socket._handle.fd`, which Node does not document. On Linux
      the call is `getsockopt` with `SO_PEERCRED`, reading `uid` from `struct ucred`
      ([unix(7)](https://man7.org/linux/man-pages/man7/unix.7.html)). Measured on 2026-12-20 in a
      Linux container (Docker's `node:26-slim`, Node 26.15.1): `getsockopt(fd, SOL_SOCKET,
      SO_PEERCRED)` from `libc.so.6`, called through `node:ffi` under `--experimental-ffi` on
      `socket._handle.fd` with Buffers for the `struct ucred` and its length, returned uid 1000 for
      a client running as uid 1000 while the server ran as root. So `node:ffi` reads the peer's uid
      on both platforms; build on it, running igor under `--experimental-ffi`, unless a native
      addon making the same call on each platform is chosen instead. `igor run` needs neither
      `node:ffi` nor an addon: its worker runs as the Igor's own user, so a uid check could not
      tell the worker from the Igor

- [x] 7.14 Whether a comment posted through Linear's GraphQL `commentCreate`, as igor's Linear
      adapter would post one, keeps `<!-- igor:handback -->` as its first line. It does, measured
      on 2026-12-20 on FRO-344: comment 3b381c18-e77c-41d6-b886-cc0f1d24ce85, posted that way as
      the Linear app user of the agent that measured it, read back through a `comment` query with that line first in
      `body`, unchanged

## 8. Before archiving

- [ ] 8.1 Several changes archive before this one. Three of them are the changes that pull
      requests #150, #140 and #220 of this repository carry, and the delta and the citations this
      task asks for below are of those three changes' requirements. This change's exceptions to other
      capabilities' rules are requirements of their own, as the Constraint entries in the
      `decisions.md` of `role-config`, `task-execution`, `surface-adapter` and `work-triage`
      require, so it carries no copy of those rules to update. Write this one delta of a
      requirement another change adds:
      - #150's `two-phase-workflow` requirement *The read's run is a worker's run whose prompt is
        the read's brief alone*: a MODIFIED delta that adds to the read's prompt igor's fixed
        instruction to send a completed report, with a RENAMED entry if the title's "brief alone"
        no longer fits, as *Every model step of an execution
        counts as a worker run* requires of the read, with the scenario *A read's prompt asks for
        its completed report*.

      Then cite #140's write-access read in *The Igor sets an answer's authority from its author's access*
      and in `work-triage`'s *A flagged hold is released only by the operator or a writer's edit*, and cite #220's reading of a repository's visibility wherever this change reads one, in place of
      its own, and
      run #204's archive check with this change at its place in #204's archive order
- [ ] 8.2 Point `.github/workflows/tla-lore-search.yml`'s paths and working directory, and
      `docs/architecture.md` §3.4.2's path to the model, at the model's archived place, so TLC
      keeps running on it
- [ ] 8.3 Archive only after shared-skills #25 and #128 merge, and point each mention of their
      requirements at shared-skills' `openspec/specs/inquisitor/spec.md`
- [ ] 8.4 Archive only after `lore-from-corrections` archives. Then, wherever this change cites
      `lore-from-corrections` by name, in `role-config`'s and `lore-review`'s mentions of *An Igor
      may propose what it was taught* and of `propose-lore`'s definition, name instead the
      capability where that requirement then lives
