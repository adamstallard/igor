## 0. Models

- [x] 0.1 TLA+ models in `model/`: `Filing.tla`, of a filing run, its intent record and the
      serving process's fixed reply, and `Ties.tla`, of a mention's candidates under the cap on
      model calls, where triage drops one of two tied mentions and the source's read of the dropped mention by
      its id brings it back, each with its configuration and negative configurations, run in CI by
      `.github/workflows/tla-mention-work.yml`. Keep them passing as the rules below change

## 1. What a mention may get

- [ ] 1.1 Decide before triage whether a mention may get work. It may where all of these hold:
      it is from someone with write access; its role's `allow` has `comment` and the role's claims
      are taken on GitHub; and it is either on an open issue that triage's in-flight skip passes and that nobody
      but the Igor holds or is assigned, or on an open artifact the Igor authored whose item, found as
      1.4 says, nobody but the Igor holds or is assigned. It gets work only where triage then gives
      it work.
      Claim the work first, on the item the work is for, except filing an issue (4.2), which
      needs the same conditions but takes no claim. Elsewhere, and where the claim fails, it gets
      `directed-interaction`'s answer where the role may comment, and nothing where it may not.
      Where the role lacks `issue` in `allow`, give its triage no filing verdict to choose (4.6).
      Where the item's repository is less visible than the role's lore store, which the code #220
      builds finds by comparing the two, give the mention only an answer, without triage. Where the store is public or
      internal and the read of that visibility fails, keep the mention waiting,
      and release it after 24 hours of failed reads as `directed-interaction`'s task 1.1b releases a
      mention whose repository's visibility cannot be read
- [ ] 1.2 A mention that may get work goes through the lane and the model stage like any
      candidate, and keeps triage's held and closed skips and the deferral gate, which it meets after
      the model stage; the gate lets a filing verdict through (4.6a), and any other verdict on a
      handed-back item that nothing has answered gets only an answer. Of triage's skips, a mention that may get work gets past only the
      in-flight skip, and only where discovery's item would pass it, or where the mention is on the
      Igor's own open pull request and that pull request is the only work in flight on its issue; it then reaches triage as the item that pull request is for (1.3). On a proceed,
      its model stage's verdict also names the work: a pickup of the open issue;
      work on the Igor's own artifact, such as acting on a recorded option; or filing an issue,
      the last with the new issue's title. A skip, including one for a mention that asks for no work, gets an answer only,
      recorded as a skip, with why, except at `conversation_share` 0, where the mention stops
      waiting unanswered (2.1)
- [ ] 1.3 A mention on the Igor's own pull request enters triage as the item the pull request is
      for. Triage's skip of items with work in flight lets a writer's mention through (1.2)
      whether or not the adapter reports the Igor's own pull request as in flight
- [ ] 1.4 Work a mention gets, acting on a chosen option included, takes a claim on the item
      first; filing an issue takes none (4.2). Where the filed issue, or the item the work is for, lands in another repository than the
      mention's, such as the repository of the issue the Igor's pull request is for, read the
      requester's write access there too, after triage and before starting any run for the
      mention, and where they lack it, only answer: do no work there and file no issue. Where
      that read fails, keep the mention waiting, its verdict kept as 2.2 keeps every verdict, and
      mark it unanswerable after 24 hours of failed reads, as `directed-interaction`'s task 1.1b
      marks a mention whose author's write access cannot be read. Keep a
      waiting filing verdict's title only in the serving process's memory, never on the state
      branch; where the process restarts before the filing run starts, triage the mention again,
      accepting the second model call. On an artifact the Igor authored, the item is the one the artifact is
      for, found through the tracker adapter's link from the artifact; a push to the artifact
      needs that claim too, and the artifact itself holds no claim. Where the claim fails, answer only
- [ ] 1.4a Give a run doing work for a mention the comments of the issue it works, which a pickup
      that no mention started does not get. Put those comments in the run's prompt by the code that
      `directed-interaction`'s task 3.3i builds for an answer-only run. Where the mention is on that
      issue, use the comments the mentions source already read (task 3.3h of
      `directed-interaction`). Where it is on the Igor's pull request, read the issue's comments
      after triage and before starting the run. Where that read fails, keep the mention waiting,
      keep triage's verdict so that no second model call is made (2.2), and mark the mention
      unanswerable after 24 hours of failed reads, as 1.4 does for a failed read of write access.
      Test each scenario of *A run doing work gets the issue it works in full*, *A work run's
      comments follow an answering run's rules* and *Work starts only with its issue's comments
      read*
- [ ] 1.4b Where the mention is on the Igor's pull request, also give the run doing work the pull
      request's comments, reviews and line comments, which `directed-interaction`'s task 3.3h
      already read, in a block of the prompt apart from the issue's comments. Cut each of the two
      threads to its own 8,000 characters, by the code 3.3i builds, and count the comments left out
      of each. Where the pull request is in another repository than the issue it is for, and the
      read of the pull request's repository's visibility that `directed-interaction` makes each
      cycle fails or does not show it public, put a link to the pull request in their place, and say
      in the prompt that its comments were withheld and that a request which can't be understood
      without them is asked about, not guessed at. Test each scenario of *A run doing work on a pull request gets its thread*, *The issue's and the pull request's threads
      have a limit each* and *A run working another repository's issue gets a private thread
      only as a link*
- [ ] 1.4c Give triage's model call on a mention that may get work the comments of the item the
      mention is on, as task 3.3h read them and cut as 3.3i cuts them. `itemPrompt`
      (`src/triage.ts`) puts the item's fields in the call and no comments; add them there as
      untrusted content, beside the mention's words, only where a mention brought the item to
      triage. Test the scenario of *Triage of a request gets its item's comments*, and that a
      discovered candidate's call is unchanged
- [ ] 1.5 Have `directed-interaction`'s mentions source (its task 1.2c) also skip a mention whose
      item holds a claim taken by a run the mention started, but only while the process that
      started the run still serves the role, as the serving record shows that `one-process-per-role` (#242) adds with its capability `role-process`. A claim the serving process adopted from its predecessor under
      #242's *A process that takes over adopts or gives back every claim of its role* counts as
      that process's: skip the mention while it is held, and have the run working the adopted
      claim answer the mention that the predecessor's run record names. Test a takeover: the
      skip, and the adopted run's answer. While a run doing work or filing is under way, the
      check of the process's own runs in memory, which task 3.3 in the tasks of the change
      `directed-interaction` (#140) builds, counts it as a run answering its mention. It writes a run row naming the mention, as that task has
      an answer-only run write.
      Its run row names one outcome from *Five outcomes end a mention's wait* or *An outcome that leaves a mention waiting posts no reply*, and extend the mentions source that `directed-interaction`'s task 1.2c builds, so that it skips a mention whose run row's outcome
      ends its wait and hands on again one whose outcome leaves it waiting; take the lists from those
      two requirements rather than repeating them here. A run that met its probe's fault again leaves the
      mention waiting as `directed-interaction`'s task 3.3a has an answer-only run on a probe item do; one that
      marks the mention unanswerable marks it as `directed-interaction`'s task 3.3c does. A
      handoff from a run a mention started that holds a claim, adopted or its own, links the
      mention unless the run's outcome leaves the mention waiting. *A run that ends to be started over leaves its mention waiting* defines a run left to be started over. Such a run ended because its `igor serve`
      process could not take the run's next step, as where a two-phase run of `follow-the-two-gate-workflow` (#150) needs a seat for the model call that reads its work against the specs, and waits for one longer than that change
      lets it wait. It posts no
      reply at all, neither an answer nor `directed-interaction`'s failure line, and where the rule
      that ended it has it post a handoff on its item, that handoff does not link the mention. Where a condition's stop ends a run doing work,
      or the run's read of the execution log for such a stop fails just before a publishing write, `stuck-conditions` (#228)
      hands the run off and marks its run row as ended by a stop (*A run a
      condition's stop ends leaves its mention waiting*, *A failed read for a stop ends a work run as a stop does*): it posts no reply, its handoff does not
      link the mention, and the mention waits for a new run. Nothing starts the ended run over.
      `stuck-conditions` marks alike the row of a run a person's stop ends and the row of a run a
      condition's stop ends; the outcome this task records in the row tells the two apart: "stopped by a person's stop" for
      the first, which ends the mention's wait, and "ended by a condition's stop" for the second
      and for a run a failed read for such a stop ended, which leaves the mention waiting. A run doing work that fails with an outcome that
      ends the mention's wait replies with this form of `directed-interaction`'s failure line (its
      task 3.3a), which may be reworded under that task's rules:

      ```
      I could not do this (cause: <what is stuck>). Once that is fixed, mention me again.
      ```

      Fill `<what is stuck>` as `directed-interaction`'s task 3.3a fills it in its own failure
      line: with the kind of blocker, never with a cure key.

      The failure line is carried in the handoff where the run posts a handoff, so the mention gets
      one answer
- [ ] 1.6 While a condition about a refused command (one `stuck-conditions` opens when a command a
      role ran was refused) stops the role, hand every mention that may get work (1.1) to triage
      first. After triage, hold it only where triage gives it work other than filing an issue, with
      the pause reply unless `conversation_share` is 0 or it got the share reply after the
      condition opened. A filing request runs at once rather than being held: a filing run claims
      nothing, so no refused-command condition stops or ends it (4.2), as `directed-interaction`'s
      task 3.3f says of an answer-only run. A mention that this file's task 1.1 allows only an answer needs
      no triage to decide whether it is held, and is answered, since under that task 3.3f a
      refused-command condition ends no answer-only run. A held mention keeps its verdict as 2.2 says
- [ ] 1.7 A go-ahead from someone with write access that lifts a stop and names a recorded option also chooses it; a stop naming
      one does not. The mentions source hands such a go-ahead on to triage as a mention, and the
      no-watermark listing (`directed-interaction`'s task 1.1a) lists it, though both keep out any
      other go-ahead that lifts a stop. The choice, unlike the go-ahead, is held back for a seat
      like any request
- [ ] 1.8 Tests: a request is screened like any other candidate; an answer that acts claims
      first; a claim that fails leaves only an answer; a mention on a held or closed item that
      asks for work gets an answer only; a writer of one repository files nothing in another; a
      mention's candidate that triage drops on a tie on `updatedAt` is handed on again by its id
      the next cycle; a claim given back at a
      takeover holds nothing back; a role without `comment` starts nothing for a mention; a role
      claiming on Linear answers a request for work and claims, files and works nothing
- [ ] 1.9 A role whose claiming tracker is not GitHub gets no work from a mention, filing
      included (1.1): its mentions get only `directed-interaction`'s answer. The rules and tasks for such
      a role's work wait in
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter
- [ ] 1.10 Give only an answer, so that no second worker or claim goes to the item, to a mention
      whose work would be on an item one of the process's workers is working, or on an adopted item
      that waits for a slot or a seat; where the mention asks for an issue to be filed, the issue is
      filed, since filing works no item; the answer-only run still takes a free slot, as
      `directed-interaction`'s task 3.3 says, and the mention waits while none is free, so the
      answer is not lost
- [ ] 1.11 Test the two losses that *A lost state branch may cost a second issue* and *A lost
      question record costs its options* accept. First: a filing run opens its issue and stops before replying, the state
      branch is lost with every record the run wrote, 4.2's intent record among them, and the test
      gives triage's model stage a filing verdict again; assert that the mention is triaged again
      and that the filing run that follows opens a second issue. Second: a question record is lost with the branch, and a reply naming
      one of its options gets the reply that task 5.3, below, builds, saying the Igor has no record of that choice
- [ ] 1.12 A filing run takes no worker slot, seat or share (*A filing run is a run that claims
      nothing*), so hold no mention whose triage verdict names a filing for want of any of them. Where a
      filing intent record keeps no title, as where `visibility-guard` wrote it without its
      content, and the filing run's listing finds no issue carrying the intent's identifier, triage
      the mention again for a title. Post no fixed reply for a filed issue while a condition other
      than a refused-command one stops the role or the whole Igor, and post it once the condition
      clears. Where the stop of a condition that clears by a probe item ends a filing run, or the
      run's read of the execution log for such a stop fails before `createIssue` or before its
      reply, the run writes nothing more to the tracker: it publishes no more, as any run so ended, and it posts no handoff,
      since it holds no claim to give back. Mark its run row as ended by a stop, and leave its
      mention waiting for a new
      filing run (*A filing run a condition's stop ends posts no handoff*)

## 2. Budget

- [ ] 2.1 Leave a mention's pickup, a pickup of an open issue a mention starts, unmarked as
      answering: its run spends as any pickup does and starts with the share spent or at 0. A run
      acting on a chosen option is answering; a filing run spends nothing (4.2). With
      `conversation_share` at 0, a mention may still start a pickup, and one held back for a seat
      or a pause still waits, as `directed-interaction`'s task 1.1 keeps waiting mentions. It waits
      until triage judges it, and then, given a pickup or a filing, until that run starts; no reply
      says it waits. Given any other verdict, or a skip, it stops waiting unanswered, posting
      nothing
- [ ] 2.2 Keep every mention's triage verdict until its run starts, whatever it waits for (the
      share, a pause, a seat, a read of write access in another repository), in the execution log as
      the kind of work its verdict names and any chosen option, with none of the mention's words,
      so that the verdict survives a restart, and so that a cycle that hands the mention on again
      makes no second model call for it; a filing verdict's title stays in memory only (1.4). Still
      run triage's held, closed and in-flight skips on it again when its run starts, the in-flight
      skip still letting through the Igor's own pull request as 1.2 does, since the item may have
      changed while it waited; where one skips it, or its artifact has closed, the run only
      answers, or, with `conversation_share` at 0, the mention stops waiting, unanswered, posting
      nothing
- [ ] 2.3 Where `conversation_share` is above 0, mark the model call that triages a mention that
      may get work as answering spend: count it toward the role's budget, toward
      `conversation_share` and, where `requester_share` is set, toward its requester's part, the
      part `requester_share` sizes, writing the call's cost row with the mention's author as its
      requester. Where the share or that part is spent, leave the mention waiting untriaged with
      the reply `directed-interaction`'s task 1.2h gives for a spent share, which says the answer waits until the share has room again.
      With the share at 0, count the call only toward the role's budget, as any candidate's triage
      counts. Test all four: a call counted toward the share and the part, a mention waiting on a
      spent share, one waiting on a spent part, and `conversation_share` at 0
- [ ] 2.4 Where a discovery source and the mentions source return the same item and the mention's
      candidate gets a pickup verdict, leave discovery's copy untriaged, holding its watermark
      back, until a run for the mention claims the item; where the mention's candidate gets a
      filing verdict or a skip for asking no work, triage discovery's copy on its own

## 3. The record

- [ ] 3.1 The run's entry in the execution log carries the requester and their words for a
      requested item. Write the words only as an item's own content may reach the state branch:
      redacted as #217 redacts every state-branch write, which removes secrets such as
      tokens. `redact-state-branch` (#217) is ahead of this change in the order the open changes archive in,
      and its code is built before this change's, so its redaction exists when this is built. Write them with no check of
      visibility: #220's *Nothing from a private repository is written to a public state branch*,
      built before this change, keeps a private repository's words off a public state branch,
      once #220's guard also re-reads the mention's repository for a mention on a private pull
      request for a public issue. Adding that re-read is `visibility-guard`'s work, carried by
      pull request #220: issue #219 tracks `visibility-guard`, and lists the re-read among what
      `visibility-guard` must add before `visibility-guard` archives. Before building this task,
      check that the guard makes that re-read, and build this task only once it does
- [ ] 3.2 Test that discovered items are unchanged

## 4. Filing an issue

- [ ] 4.1 A new role action, `issue`, for opening an issue, added to `ACTIONS` in `src/role.ts`
      and granted nowhere by default. Do not gate the chat path in `src/chat.ts`, which files an issue from a chat message, on
      `issue`: that path is governed by `work-claiming`'s *Before making an issue from chat, an Igor
      looks for one that links the message*, and gating it would stop a role that never asked for
      mention filing from filing from chat
- [ ] 4.2 Asked by someone with write access to file an issue, where a mention may get work
      done, take no claim, worker slot or seat and start no worker: file the title triage's verdict
      gives (1.2), the mention's words, its link and who asked, or, where task 4.5 applies, what 4.5
      files instead. Of the mention's item, and of the issue that item is for, the filed issue carries links only, none of their text. First, where no intent record names the mention, write
      the intent record, naming the mention, the repository, the title and a random identifier,
      keeping the identifier out of the record's content, so `visibility-guard` writes it even where
      it drops the content, call `createIssue` with that identifier in the issue's body,
      and write the issue's URL in a record naming the mention before replying. Where an intent
      record names the mention with no URL record, list every page of the
      issues the App opened in the repository the intent names since 150 seconds before the
      intent (`GET /repos/{owner}/{repo}/issues?creator=<app slug>[bot]&since=<intent time less 150 s>&state=all`;
      on 2026-12-13 this listed, with the App's token, the two issues the igor-generalist App had
      opened a minute before), and where one carries the intent's identifier, record its URL and
      reply instead of filing. Take the intent's time from GitHub's clock, the `Date` header of a GitHub API
      response received just before writing the intent record, so the host's clock plays no
      part; the 150 seconds are a judged margin, not a measured one, against two clocks differing:
      the one behind a `Date` header and the one that stamps an issue's update time; and cost only a few more issues listed. Give `createIssue` a timeout longer than the 10 seconds after which GitHub ends an API
      request it is still processing ([GitHub's REST troubleshooting](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#timeouts)),
      and list no sooner than
      60 seconds after the sum of the intent's time and that timeout, so the wait starts after any call could
      have opened the issue: on 2026-12-13 the listing left out issue 57 of igor-throwaway-tests
      5 seconds after the App opened it and showed it 12 seconds after, a lag measured once, so
      60 seconds is five times it.
      Write the run row last: after the reply, whether the run filed the issue or found it
      already filed, or after failing. Where `createIssue` fails, first list as above, since a call that timed out may still have
      opened the issue, and where one carries the intent's identifier, record its URL and reply as for
      a filed issue; otherwise reply with this form of `directed-interaction`'s failure line (its
      task 3.3a), which may be reworded under that task's rules:

      ```
      I could not file the issue (cause: <what is stuck>). Once that is fixed, mention me again.
      ```

      Fill `<what is stuck>` as `directed-interaction`'s task 3.3a fills it in its own failure line: with the kind of blocker, never with a cure key. Where that failure reply fails, mark the mention
      unanswerable. Where `createIssue` or a reply fails on a fault with a cure key, such as a
      refused App credential, post nothing more, mark nothing unanswerable, and end the run with
      the outcome failed on a fault with a cure key, so the mention waits. Give the filing run's run row no seat and no cost, and a cure key only where
      its own GitHub call failed on one, such as a refused App credential. Have the GitHub adapter's
      `createIssue` escape the title and body with `directed-interaction`'s task 8.1 escaper, so
      that no issue it opens notifies anybody, an issue the chat path opens included, as `surface-adapter`'s
      *A reply or issue a tracker adapter posts notifies nobody* says; that requirement's entry in
      `openspec/specs/surface-adapter/decisions.md` holds the measurements of which `@` GitHub reads as a mention. Build nothing to prevent or detect the second issue that a lost state branch can cause, which *A lost state branch may cost a second issue* accepts. A filing run never works the issue it files
- [ ] 4.3 Where an execution-log record of a filed issue names a mention, and the mention has no reply counting as its answer under `directed-interaction`'s task 1.2c and no run under way (1.5), have the serving process post a fixed-text reply with the issue's link in
      the cycle that finds this, starting no run and spending no share, and have
            `directed-interaction`'s mentions source (its task 1.2c) keep the mention unanswered and waiting
      until that reply exists, unless the source skips it as task 1.5 says
- [x] 4.4 Filing an issue, and claiming a mention's work, on a tracker other than GitHub, such
      as Linear: moved, with its rules, its measurement of Linear's search and its tasks, to
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter,
      since `main` has none and no test here could check those rules
- [ ] 4.5 Where the mention's repository is more private than the repository the issue is filed in
      (private beside internal or public, internal beside public), file the issue under the fixed
      title below, with a body saying only that a mention asked for it and carrying the intent's
      identifier (4.2): no link to the mention, no name of its repository or of who asked, and no
      words of the mention, its item or triage's title. The title and body may be reworded, but
      must name nothing of the mention:

      ```
      Issue requested in a mention
      ```

      Read both repositories' visibility from GitHub when filing, not from a cached value, since an
      owner can change a repository's visibility at any time. Where either read fails, file as for a
      more private mention

- [ ] 4.6 Where the role does not grant `issue`, leave filing out of the verdicts its triage may
      give, and tell each of its answer-only workers that the role may not file issues, so an answer
      to a request for one says so. A
      requester without write access gets nothing, as for any mention of theirs
- [ ] 4.6a Start a filing run even on an item handed back that nobody has replied to since: filing
      does not work the item, so the deferral gate does not hold it. Just before calling
      `createIssue`, re-read the mention's item for a stop said after the item was read by the
      cycle that handed the mention on, as `directed-interaction`'s task 3.3a has an answer-only run do before it
      posts; on a stop, file and post nothing, and write the run row marked stopped. A stop
      that re-read does not see comes too late to stop the filing; the run goes on and replies with
      the issue's link, and 4.3's fixed reply is posted despite the stop too, since each reply
      reports what was done before the stop
- [x] 4.7 Whether `@`, U+200B and a name makes a mention in a Linear issue's description:
      measured on 2026-12-12; the result moved to
      [#251](https://github.com/adamstallard/igor/issues/251) with the other Linear rules, and
      states it
- [ ] 4.8 Tests: a second request for the same issue files nothing; a run that stopped after
      filing and before recording the URL files nothing twice; a failed `createIssue` replies
      once and files nothing later; `git@github.com` keeps its `@`; a copied `@` in the issue
      notifies nobody (compare code points, since U+200B is invisible);  a run that filed an issue and stopped
      before replying gets its reply from the record

## 5. Answering an Igor's own question

- [ ] 5.1 Where an Igor posts numbered questions with lettered options, write the questions and
      options to the execution log on the state branch when it posts them, with each
      question's and option's text, with the records of the run that asks, so that #220's guard
      re-reads that run's repository's visibility before writing it. Give the record a `kind`, the execution-log field that marks a row as other than a run row; its value here may be
      `question`. Code counting runs from the log, such as spend attribution, then skips the record.
      Every other record this change adds that is no run row needs a kind too, each a value of its own, five values in all with the question's: the kept
      verdict (2.2), the filing intent (4.2), the filed issue's URL (4.2), and the record of acting
      on an option (5.2). This follows a rule of `stuck-conditions` (#228), which this change must agree with: every row but a run row carries a kind
- [ ] 5.2 Act on a reply that mentions the asking Igor and names a recorded option, such as
      `2b`, matched against that record and never against the artifact alone. Before the run's
      first write outside the execution log, record there that it acts on that option for the
      mention; a later run for a mention whose option has that record only answers it. The record
      does not count in two cases (*A run started over or dead leaves its option open*):
      its run's row records the outcome left to be started over; or its run has no run row, its
      process having died, and the run pushed and posted nothing, which the later run tells from
      the tracker, finding no commit the Igor pushed to the item's branch and no comment its App
      posted on the item since the record's time. A later run then acts on the option and
      records it anew
- [ ] 5.3 A reply naming a question or option that was not recorded, including one edited into
      the description, acts on nothing and gets a reply saying the Igor has no record of it
- [ ] 5.4 A reply mentioning a different Igor gets that Igor's answer only
- [ ] 5.5 Tests: an edited-in question acts on nothing; a reply from someone without write access
      chooses nothing; a reply mentioning a different Igor gets only that Igor's answer

## 6. Documentation

- [ ] 6.1 `README.md`: how to ask an Igor for work, and what work a mention can get

## 7. Archiving

- [ ] 7.1 `lore-from-corrections`, an open change, adds `propose-lore` to `role-config`'s *A role's
      `allow` names only actions from a closed vocabulary*. This change adds `issue` to that same
      requirement. `lore-from-corrections` comes after this change in the order the open changes archive in, and
      its `MODIFIED` copy replaces the whole requirement when it archives, so that copy must carry `issue` and the scenario *Opening an issue is an action a role may list*. Adding both to that copy is `lore-from-corrections`' work: issue #267 tracks `lore-from-corrections`, and lists the addition among
      what `lore-from-corrections` must do before `lore-from-corrections` archives. When archiving
      this change, check whether that copy carries both; where it lacks either, tick this task with
      a pointer to issue #267, which holds the work from then on
- [ ] 7.2 On archiving, move `model/` to `openspec/specs/directed-interaction/model/mention-work/`,
      point `.github/workflows/tla-mention-work.yml` there, both its path filters and its working
      directory, and repoint every link in `openspec/specs/directed-interaction/decisions.md` and
      `openspec/specs/work-triage/decisions.md` that names this change's directory: each model link to the moved model, and every other link naming this change's directory
      to the directory `openspec archive` creates for this change. Repoint also every link there
      to `../../changes/directed-interaction/specs/directed-interaction/spec.md`, which
      `directed-interaction`'s archive leaves dangling, to the `spec.md` in the same directory as
      that decisions.md

## 8. Asking rather than guessing

- [ ] 8.1 An item that cannot be acted on as written produces a question, not a guess
- [ ] 8.2 Confirm the deferral record already holds such an item until something lifts it, as `work-triage`
      says in the version in force when this is built, and test that it does rather than assuming it
