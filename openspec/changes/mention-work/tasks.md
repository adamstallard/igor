## 0. Models

- [x] 0.1 TLA+ models in `model/`: `Filing.tla`, of a filing run, its intent record and the
      serving process's fixed reply, and `Ties.tla`, of a mention's candidates under the cap on
      model calls, where triage drops one of two tied mentions and the source's read of the dropped mention by
      its id brings it back, each with its configuration and negative configurations, run in CI by
      `.github/workflows/tla-mention-work.yml`. Keep them passing as the rules below change

## 1. What a mention may get

- [ ] 1.1 Decide before triage whether a mention may get work. It may where all of these hold:
      it is from someone with write access; its role's `allow` has `comment` and the role's claims
      are taken on GitHub; and it is either on an open issue with no work in flight that nobody but
      the Igor holds or is assigned, or on an open artifact the Igor authored whose item, found as
      1.4 says, nobody but the Igor holds or is assigned. It gets work only where triage then gives
      it work.
      Claim the work first, on the item the work is for, except filing an issue (4.2), which
      needs the same conditions but takes no claim. Elsewhere, and where the claim fails, it gets
      `directed-interaction`'s answer where the role may comment, and nothing where it may not.
      Where the role lacks `issue` in `allow`, give its triage no filing verdict to choose (4.6).
      Where the role's lore store is public and the item's repository is read as not public, give
      the mention only an answer, without triage; where that read fails, keep the mention waiting,
      as `directed-interaction`'s tasks 1.1 and 1.1b keep a mention whose repository's visibility
      read failed, releasing it after 24 hours
- [ ] 1.2 A mention that may get work goes through the lane and the model stage like any
      candidate, and keeps triage's held and closed skips and the deferral gate, which it meets after
      the model stage; the gate lets a filing verdict through (4.6a), and any other verdict on a
      handed-back item that nothing has answered gets only an answer. Of triage's skips, a mention that may get work gets past only the
      in-flight skip, and only where it is on the Igor's own open pull request and that pull
      request is the only work in flight on its issue; it then reaches triage as the item that pull request is for (1.3). On a proceed,
      its model stage's verdict also names the work: a pickup of the open issue;
      work on the Igor's own artifact, such as acting on a recorded option; or filing an issue,
      the last with the new issue's title. A skip, including one for a mention that asks for no work, gets an answer only,
      recorded as a skip, with why
- [ ] 1.3 A mention on the Igor's own pull request enters triage as the item the pull request is
      for. Triage's skip of items with work in flight lets a writer's mention through (1.2)
      whether or not the adapter reports the Igor's own pull request as in flight
- [ ] 1.4 Work a mention gets, acting on a chosen option included, takes a claim on the item
      first; filing an issue takes none (4.2). Where the filed issue, or the item the work is for, lands in another repository than the
      mention's, such as the repository of the issue the Igor's pull request is for, read the
      requester's write access there too, after triage and before starting any run for the
      mention, and where they lack it, only answer: do no work there and file no issue. Where
      that read fails, keep the mention waiting with its triage verdict, only its kind and any
      chosen option, in the execution log, as 2.2 keeps a verdict, and mark it unanswerable after 24 hours of failed reads, as
      `directed-interaction`'s task 1.1b marks a mention whose author's write access cannot be read. Keep a
      waiting filing verdict's title only in the serving process's memory, never on the state
      branch; where the process restarts before the filing run starts, triage the mention again,
      accepting the second model call. On an artifact the Igor authored, the item is the one the artifact is
      for, found through the tracker adapter's link from the artifact; a push to the artifact
      needs that claim too, and the artifact itself holds no claim. Where the claim fails, answer only
- [ ] 1.5 Have `directed-interaction`'s mentions source (its task 1.2c) also skip a mention whose
      item holds a claim taken by a run the mention started, but only while the process that
      started the run still serves the role, as #242's serving record shows, in the way
      `directed-interaction`'s task 3.3 skips a start record only while the process that wrote it
      still serves the role. A claim the serving process adopted from its predecessor under
      #242's *A process that takes over adopts or gives back every claim of its role* counts as
      that process's: skip the mention while it is held, and have the run working the adopted
      claim answer the mention, which the predecessor's run record names. Test a takeover: the
      skip, and the adopted run's answer. A handoff from a run a mention started that holds a
      claim, adopted or its own, links the mention and answers it, unless posted when the run's seat was spent. A run doing work starts as any pickup does and also writes start and end records
      naming the mention, as `directed-interaction`'s task 3.3 has an answer-only run write, its
      end record saying whether it replied, handed off answering the mention, handed off for a
      spent seat, was stopped, failed, was the probe of a stuck condition and met that condition's fault again (posting no
      failure reply and leaving the mention held until the condition's next probe or its clearing, as
      `directed-interaction`'s task 1.2h has a probe answer-only run do), found the mention unanswerable (marked so, as `directed-interaction`'s task 1.1b marks a mention,
      which then stops waiting), or was left to be started over. A run left to be started over, one that ends without publishing because a step could
      not be taken in the `igor serve` process running it, such as #150's consistency read
      waiting for a seat longer than #150 lets it wait, posts no
      reply at all, neither an answer nor `directed-interaction`'s failure line, as *A run that ends to be started over leaves its mention waiting*
      says, and a handoff that the cause ending it requires does not link the mention. A run doing
      work that fails for any cause but those three (a spent seat, a probe meeting its fault
      again, being left to be started over) replies with this form of
      `directed-interaction`'s failure line (its task 3.3a), which may be reworded under that task's
      rules:

      ```
      I could not do this (cause: <what is stuck>, fixed in <the role's or the organization's> configuration). Once that is fixed, mention me again.
      ```

      The failure line is carried in the handoff where the run posts a handoff, so the mention gets
      one answer. Each end-record outcome listed above answers the mention except three: the
      probe's, which leaves it held, handed off for a spent seat, and left to be started over. So
      `directed-interaction`'s task 1.2c skips a mention whose run replied, handed
      off answering it, was stopped, failed with its reply, or marked it unanswerable, and hands on
      again one whose run handed off for a spent seat or was left to be started over
- [ ] 1.6 While a condition about a refused command (one `stuck-conditions` opens when a command a
      role ran was refused) stops the role, hand every mention that may get work (1.1) to triage
      first. After triage, hold it, with the pause reply, only where triage gives it work other
      than filing an issue. A filing request runs at once rather than being held: a mention is held under such a
      condition so that a run able to test the fault waits for the condition's probe, and a
      filing run claims nothing, so `directed-interaction`'s task 1.2h marks its row `claimless`
      and no refused-command condition reads it; its row carries a cure key only where its own
      GitHub call failed (4.2). A mention that task 1.1 allows only an answer needs no triage to decide whether it is held (*Under a refused-command
      condition a mention is held only once triage gives it work* sends only a mention that may get
      work to triage), and is
      answered, as `directed-interaction`'s task 1.2h says. Keep a held mention's verdict in the
      execution log, as 2.2 does, so a cycle that hands it on again makes no second model call,
      and, as 2.2 does, run triage's held, closed and in-flight skips on it again when its run starts
- [ ] 1.7 A go-ahead from someone with write access that lifts a stop and names a recorded option also chooses it; a stop naming
      one does not. The mentions source hands such a go-ahead on to triage as a mention, and the
      no-watermark listing (`directed-interaction`'s task 1.1a) lists it, though both keep out any
      other go-ahead that lifts a stop. The choice, unlike the go-ahead, is held back for a seat
      like any request
- [ ] 1.8 Tests: a request is screened like any other candidate; an answer that acts claims
      first; a claim that fails leaves only an answer; a mention on a held or closed item that
      asks for work gets an answer only; a writer of one repository files nothing in another; a
      mention's candidate that triage drops on a tie on `updatedAt` is handed on again by its id
      the next cycle; a claim left by a crashed
      process holds nothing back; a role without `comment` starts nothing for a mention; a role
      claiming on Linear answers a request for work and claims, files and works nothing
- [ ] 1.9 A role whose claiming tracker is not GitHub gets no work from a mention, filing
      included (1.1): its mentions get only `directed-interaction`'s answer. The rules and tasks for such
      a role's work wait in
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter
- [ ] 1.10 Give only an answer, so that no second worker or claim goes to the item, to a mention
      whose work would be on an item one of the process's workers is working; a filing request
      there is filed, since filing works no item; the answer-only run
      still takes a free slot, as `directed-interaction`'s task 3.3 says, and the mention waits while
      none is free, so the answer is not lost
- [ ] 1.11 Add to `work-discovery`'s *State is a cache and correctness never depends on it* the
      second issue a lost state branch may cost despite 4.2's intent record, as this change's
      `work-discovery` delta says
- [ ] 1.12 Hold no mention whose triage verdict names a filing for want of a seat. Where a filing
      intent record keeps no title, as where `visibility-guard` wrote it without its content, and
      the filing run's listing finds no issue linking the mention, triage the mention again for a title. Post
      no fixed reply for a filed issue while a condition that clears by a probe item, other than a
      refused-command one, stops
      the role, and post it once the condition clears. Treat a run doing work on an item that
      a `stuck-conditions` stop ends, under `stuck-conditions`' *A stop ends the runs under way
      in its scope, unpublished, and they start over* (added by probe-claim, #228), as left to be
      started over (1.5); this does not cover a filing run. A refused-command condition ends no filing
      run; where another condition's stop ends one, write its end record marked ended by a
      condition, which answers nothing, so the mention waits. With `conversation_share` at 0,
      where a kept verdict's run would now only answer, its item being closed, held by another
      party or with work in flight when the run starts, let the mention stop waiting, unanswered

## 2. Budget

- [ ] 2.1 Leave a mention's pickup, a pickup of an open issue a mention starts, unmarked as
      answering: its run spends as any pickup does and starts with the share spent or at 0. A run
      acting on a chosen option is answering; a filing run spends nothing (4.2). With
      `conversation_share` at 0, a mention may still start a pickup, and one held back for a seat
      or a pause still waits, as `directed-interaction`'s task 1.1 keeps waiting mentions. It waits
      until triage judges it, and then, given a pickup, until the pickup starts; no reply says it
      waits
- [ ] 2.2 Keep the triage verdict of a mention waiting for the share in the execution log, as the
      kind of work its verdict names (work on the Igor's own artifact; a pickup or a filing verdict
      never waits for the share once triaged) and any chosen option, with none of the mention's
      words, so that the verdict survives a restart, and so that a cycle that hands the mention on
      again makes no second model call for it. Still run triage's held, closed and in-flight skips
      on it again when its run starts, the in-flight skip still letting through the Igor's own pull
      request as 1.2 does, since the item may have changed while it waited; where one skips it,
      the run only answers
- [ ] 2.3 Where `conversation_share` is above 0, mark the model call that triages a mention that
      may get work as answering spend: count it toward the role's budget, toward
      `conversation_share` and, where `requester_share` is set, toward its requester's part, the
      part `requester_share` sizes, writing the call's cost row with the mention's author as its
      requester. Where the share or that part is spent, leave the mention waiting untriaged with
      `directed-interaction`'s task 5.0a reply, which says the answer waits until the share allows.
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
      tokens. #217 archives and is built before this change in the archive order issue #204 sets,
      so its redaction exists when this is built. Write them with no check of
      visibility: #220's *Nothing from a private repository is written to a public state branch*,
      built before this change, keeps a private repository's words off a public state branch,
      once #220's guard also re-reads the mention's repository for a mention on a private pull
      request for a public issue, which the archive order issue #204, in its list of what each
      change owes, requires #220's author to add
- [ ] 3.2 Test that discovered items are unchanged

## 4. Filing an issue

- [ ] 4.1 A new role action, `issue`, for opening an issue, added to `ACTIONS` in `src/role.ts`
      and granted nowhere by default. Do not gate the chat path in `src/chat.ts`, which files an issue from a chat message, on
      `issue`: that path is governed by `work-claiming`'s *Before making an issue from chat, an Igor
      looks for one that links the message*, and gating it would stop a role that never asked for
      mention filing from filing from chat
- [ ] 4.2 Asked by someone with write access to file an issue, where a mention may get work
      done, take no claim and start no worker: file the title triage's verdict gives (1.2),
      the mention's words, its link and who asked, or, where task 4.5 applies, what 4.5 files instead, and carry only links to
      the mention's item and to the issue it concerns. First write the answer-only start record
      (`directed-interaction`'s task 3.3). Then, where no intent record names the mention, write
      the intent record, naming the mention, the repository and the title, call `createIssue`,
      and write the issue's URL in a record naming the mention before replying. Where an intent
      record names the mention with no URL record, list every page of the
      issues the App opened in the repository the intent names since 150 seconds before the
      intent (`GET /repos/{owner}/{repo}/issues?creator=<app slug>[bot]&since=<intent time less 150 s>&state=all`;
      on 2026-12-13 this listed, with the App's token, the two issues the igor-generalist App had
      opened a minute before), and where one links the mention, record its URL and reply instead
      of filing. Take the intent's time from GitHub's clock, the `Date` header of a GitHub API
      response received just before writing the intent record, so the host's clock plays no
      part; the 150 seconds are a judged margin, not a measured one, against the clock behind a
      `Date` header and the clock that stamps an issue's update time differing, and cost only a few more issues listed. Give `createIssue` a timeout longer than the 10 seconds after which GitHub ends an API
      request it is still processing ([GitHub's REST troubleshooting](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#timeouts)),
      and list no sooner than
      60 seconds after the sum of the intent's time and that timeout, so the wait starts after any call could
      have opened the issue: on 2026-12-13 the listing left out issue 57 of igor-throwaway-tests
      5 seconds after the App opened it and showed it 12 seconds after, a lag measured once, so
      60 seconds is five times it.
      Write the end record after replying, after finding the issue already filed, or after
      failing. Where `createIssue` fails, first list as above, since a call that timed out may still have
      opened the issue, and where one links the mention, record its URL and reply as for a filed
      issue; otherwise reply with this form of `directed-interaction`'s failure line (its
      task 3.3a), which may be reworded under that task's rules:

      ```
      I could not file the issue (cause: <what is stuck>, fixed in <the role's or the organization's> configuration). Once that is fixed, mention me again.
      ```

      Leave out the "fixed in" clause where the failure has no cure key, such as a timeout, as
      task 3.3a says. Where that failure reply fails, mark the mention
      unanswerable. Give the filing run's run row no seat and no cost, and a cure key only where
      its own GitHub call failed on one, such as a refused App credential. In the GitHub adapter's
      `createIssue`, so that every issue it opens notifies nobody, the chat path's included, escape
      the title and body with `directed-interaction`'s task 8.1 escaper, as `surface-adapter`'s
      *A reply or issue a tracker adapter posts notifies nobody* says. On 2026-12-13, in issues the App opened, GitHub read no mention of an
      account written right after a letter (issue 55 of igor-throwaway-tests), a digit or `_` (issue
      57), and did read a mention of one written after `.` or `-` (issue 57), as replies showed too. Do not wrap copied words in a code span
      instead: a backtick or blank line in them would end the span early and leave the rest able
      to mention. Accept the second issue that a lost state branch can cause, as *A filing run
      records its intent before it files* does. Do not work the issue
- [ ] 4.3 Where an execution-log record of a filed issue names a mention, and the mention has no reply counting as its answer under `directed-interaction`'s task 1.2c and no run under way (1.5), have the serving process post a fixed-text reply with the issue's link in
      the cycle that finds this, starting no run and spending no share, and have
            `directed-interaction`'s mentions source (its task 1.2c) keep the mention unanswered and waiting
      until that reply exists, unless the source skips it as task 1.5 says
- [x] 4.4 Filing an issue, and claiming a mention's work, on a tracker other than GitHub, such
      as Linear: moved, with its rules, its measurement of Linear's search and its tasks, to
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter,
      since `main` has none and no test here could check those rules
- [ ] 4.5 Where the mention is on a repository that is not public (a private or internal one) and the issue is filed in another
      repository, file the issue with a link to
      the mention and the requester's name only, under the fixed title below, copying no words, triage's
      title included. The title may be reworded, but must name no words of the mention:

      ```
      Issue requested in a mention
      ```

      Read the repository's visibility from GitHub when filing, not from a cached value, since an
      owner can change a repository's visibility at any time. Where that read fails, copy no
      words, as for a repository that is not public

- [ ] 4.6 Where the role does not grant `issue`, leave filing out of the verdicts its triage may
      give, and tell each of its answer-only workers that the role may not file issues, so an answer
      to a request for one says so. A
      requester without write access gets nothing, as for any mention of theirs
- [ ] 4.6a Start a filing run even on an item handed back that nobody has replied to since: filing
      does not work the item, so the deferral gate does not hold it. Just before calling
      `createIssue`, re-read the mention's item for a stop said after the item was read by the
      cycle that handed the mention on, as `directed-interaction`'s task 3.3a has an answer-only run do before it
      posts; on a stop, file and post nothing, and write the end record marked stopped. A stop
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
      re-reads that run's repository's visibility before writing it. Give the record a `kind`, the execution-log field that marks a row as other than a run row, such
      as `question`, so that code counting runs from the log, such as spend attribution, skips it
- [ ] 5.2 Act on a reply that mentions the asking Igor and names a recorded option, such as
      `2b`, matched against that record and never against the artifact alone. Before the run's
      first write outside the execution log, record there that it acts on that option for the
      mention; a later run for a mention whose option has that record only answers it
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
      requirement. `lore-from-corrections` archives after this change in #204's order, and a
      `MODIFIED` copy replaces the whole requirement, so its copy must carry `issue` and the scenario *Opening an issue is an action a role may list*. Before
      `lore-from-corrections` archives, check that it does; if not, its author adds `issue` to its
      copy, as #204's line for it says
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
