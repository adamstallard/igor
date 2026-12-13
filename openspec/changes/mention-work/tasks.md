## 1. What a mention may get

- [ ] 1.1 A mention gets work done only where triage would work the item and nobody else holds or
      is assigned it: an open artifact the Igor authored, or an open issue with no work in
      flight. Claim the work first, on the item the work is for, except filing an issue (4.2), which
      needs the same conditions but takes no claim. Elsewhere, and where the claim fails, it gets
      `directed-interaction`'s answer
- [ ] 1.2 A mention that may get work goes through the lane and the model stage like any
      candidate, and keeps triage's held and closed skips. It gets past only the in-flight skip,
      and only on the Igor's own open pull request, so it reaches that pull request. Its model
      stage's verdict also says whether it asks for work; one that asks for none gets an answer
      only, recorded as a skip, with why
- [ ] 1.3 A mention on the Igor's own pull request enters triage as the item the pull request is
      for. Triage's skip of items with work in flight lets a writer's mention through (1.2)
      whether or not the adapter reports the Igor's own pull request as in flight
- [ ] 1.4 Work a mention gets, acting on a chosen option included, takes a claim on the item
      first; filing an issue takes none (4.2). Where the filed issue, or the item the work is for, lands in another repository than the
      mention's, such as the repository of the issue the Igor's pull request is for, read the
      requester's write access there too, and where they lack it, only answer: do no work there
      and file no issue. On an artifact the Igor authored, the item is the one the artifact is
      for, found through the tracker adapter's link from the artifact; a push to the artifact
      claims it too, and the artifact holds no claim. Where the claim fails, answer only
- [ ] 1.5 Have `directed-interaction`'s mentions source (its task 1.2c) also skip a mention whose
      item holds a claim taken by a run the mention started, but only while the process that
      started the run still serves the role, as #242's serving record shows, in the way
      `directed-interaction`'s task 3.3 skips a start record only while the process that wrote it
      still serves the role. A handoff from such a run links the
      mention and answers it, unless posted when the run's seat was spent. A run doing work starts as any pickup does and writes no answer-only start or end
      record (`directed-interaction`'s task 3.3), so where its reply fails, mark the mention
      unanswerable on the run's own row in the execution log, as `directed-interaction`'s task 3.3c does on an answer-only run's end record, and have the
      mentions source skip a mention whose run row marks it so
- [ ] 1.6 While a condition about a refused command (one `stuck-conditions` opens when a command a
      role ran was refused) stops the role, hand every mention that may get work (1.1) to triage
      first. After triage, hold it, with the pause reply, only where triage gives it work other
      than filing an issue. A filing request runs at once, since a filing run runs no command and
      so cannot test the fault. Mark a filing run's row so it neither counts
      toward the condition nor clears it, as `directed-interaction`'s task 1.2h does for answer-only runs. A mention that task 1.1 allows only an answer needs no triage to decide whether it is held (*Under a refused-command
      condition a mention is held only once triage gives it work* sends only a mention that may get
      work to triage), and is
      answered, as `directed-interaction`'s task 1.2h says. Keep a held mention's verdict in the
      execution log, as 2.2 does, so a cycle that hands it on again makes no second model call
- [ ] 1.7 A go-ahead from someone with write access that lifts a stop and names a recorded option also chooses it; a stop naming
      one does not. The choice, unlike the go-ahead, is held back for a seat like any request
- [ ] 1.8 Tests: a request is screened like any other candidate; an answer that acts claims
      first; a claim that fails leaves only an answer; a mention on a held or closed item that
      asks for work gets an answer only; a writer of one repository files nothing in another; a
      mention's candidate that ties on `updatedAt` is not dropped; a claim left by a crashed
      process holds nothing back
- [ ] 1.9 Give a role whose claiming tracker is not GitHub no mentions source, and log that once
      at load. The rules and tasks for such a role wait in
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter

## 2. Budget

- [ ] 2.1 Leave a mention's pickup, a pickup of an open issue a mention starts, unmarked as
      answering: it spends as any pickup does. A run that files an issue, and one acting on a chosen
      option, are answering. Check the share after triage, so a
      mention that triage hands on as a pickup is never held for the share, while one asking
      only for an issue to be filed from that open issue is. With `conversation_share` at 0, a
      mention may still start a pickup, and one held back for a seat or a pause still keeps the
      watermark below it, though no reply says it waits
- [ ] 2.2 Keep the triage verdict of a mention waiting for the share in the execution log, so that
      the verdict survives a restart, and so that a cycle that hands the mention on again makes no
      second model call for it. Still run triage's held
      and closed skips on it again
      when its run starts, since the item may have changed while it waited; where one skips it,
      the run only answers

## 3. The record

- [ ] 3.1 The run's entry in the execution log carries the requester and their words for a
      requested item. Write the words only as an item's own content may reach the state branch:
      redacted as #217 redacts every state-branch write, which removes secrets such as
      tokens. #217 archives and is built before this change in the archive order issue #204 sets,
      so its redaction exists when this is built. Write them with no check of
      visibility: #220's *Nothing from a private repository is written to a public state branch*,
      built before this change, keeps a private repository's words off a public state branch
- [ ] 3.2 Test that discovered items are unchanged

## 4. Filing an issue

- [ ] 4.1 A new role action, `issue`, for opening an issue, added to `ACTIONS` in `src/role.ts`
      and granted nowhere by default. Do not gate the chat path in `src/chat.ts`, which files an issue from a chat message, on
      `issue`: that path is governed by `work-claiming`'s *Before making an issue from chat, an Igor
      looks for one that links the message*, and gating it would stop a role that never asked for
      mention filing from filing from chat
- [ ] 4.2 Asked by someone with write access to file an issue, where a mention may get work
      done, take no claim. First write the answer-only start record (`directed-interaction`'s task
      3.3); write its end record after replying, or after finding the issue already filed. Before
      filing, look in the execution log for a record of an issue filed for the mention, and file one
      only if no record names the mention: in the repository of the issue the work is for, naming what was
      asked, where, and by whom. Write the filed issue's URL to the execution log, in a record
      naming the mention, before posting the reply. In the GitHub adapter's `createIssue`, so that
      every issue it opens notifies nobody, the chat path's included, write U+200B (zero-width
      space) right after every `@` in the title and body: copied words or not, inside code or not,
      as `surface-adapter`'s *A tracker adapter opens an issue* says. Unlike a reply, whose code a
      reader may copy and so keeps its `@`s, an issue quotes text. Do not wrap copied
      words in a code span instead: a backtick or blank line in them would end the span early and
      leave the rest able to mention. Accept the second issue that a lost state branch can cause between filing and replying, as
      *A filed issue is found by its record, not by search* does. Do not work the
      issue. Use the adapter's `createIssue`, which the chat path already uses
- [ ] 4.3 Where an execution-log record of a filed issue names a mention, and the mention has no reply counting as its answer under `directed-interaction`'s task 1.2c and no run under way (1.5), have the serving process post a fixed-text reply with the issue's link in
      the cycle that finds this, starting no run and spending no share, and have
            `directed-interaction`'s mentions source (its task 1.2c) keep the mention unanswered, holding
      its watermark, until that reply exists, unless 1.5 skips it
- [x] 4.4 Filing an issue, and claiming a mention's work, on a tracker other than GitHub, such
      as Linear: moved, with its rules, its measurement of Linear's search and its tasks, to
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter,
      since `main` has none and no test here could check those rules
- [ ] 4.5 Where the mention is on a repository that is not public (a private or internal one) and the issue is filed in another
      repository, file the issue with a link to
      the mention and the requester's name only, copying no words.
      Read the repository's visibility from GitHub when filing, not from a cached value, since an
      owner can change a repository's visibility at any time. Where that read fails, copy no
      words, as for a repository that is not public

- [ ] 4.6 Decline where the role does not grant the action, and do nothing for a requester
      without write access
- [x] 4.7 Whether `@`, U+200B and a name makes a mention in a Linear issue's description:
      measured on 2026-12-12; the result moved to
      [#251](https://github.com/adamstallard/igor/issues/251) with the other Linear rules, and
      states it
- [ ] 4.8 Tests: a second request for the same issue files nothing; a copied `@` in the issue
      notifies nobody (compare code points, since U+200B is invisible);  a run that filed an issue and stopped
      before replying gets its reply from the record

## 5. Answering an Igor's own question

- [ ] 5.1 Where an Igor posts numbered questions with lettered options, write the questions and
      options to the execution log on the state branch when it posts them, with each
      question's and option's text. Give the record a `kind`, the execution-log field that marks a row as other than a run row, such
      as `question`, so that code counting runs from the log, such as spend attribution, skips it
- [ ] 5.2 Act on a reply that mentions the asking Igor and names a recorded option, such as
      `2b`, matched against that record and never against the artifact alone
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
