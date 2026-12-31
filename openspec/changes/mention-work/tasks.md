## 0. Models

- [x] 0.1 TLA+ models in `model/`: `Filing.tla`, of a filing, its records and the reply
      with the issue's link, and `Ties.tla`, of a mention's candidates under the cap on
      model calls, where triage drops one of two tied mentions and the source's read of the dropped mention by
      its id brings it back, each with its configuration and negative configurations, run in CI by
      `.github/workflows/tla-mention-work.yml`. Keep them passing as the rules below change

## 1. What a mention may get

The code that finds and answers mentions exists: `MentionsSource` (`src/mentions.ts`), `answerMention`
(`src/answering.ts`), `GitHubMentions` (`src/github-mentions.ts`) and `mentionStore`
(`src/mention-store.ts`). No cycle calls it until `directed-interaction`'s task 10.1 is done. The tasks
below extend it, so build them after that task.

- [ ] 1.1 Decide before triage whether a mention may get work. It may where all of these hold:
      it is from someone with write access; its role's `allow` has `comment` and the role's claims
      are taken on GitHub; and it is either on an open issue that has no open pull request, not even the Igor's, and that nobody
      but the Igor holds or is assigned, or on an open artifact the Igor authored whose item, found as
      1.4 says, nobody but the Igor holds or is assigned. It gets work only where triage then gives
      it work.
      Claim the work first, on the item the work is for, except filing an issue (4.2), which
      needs the same conditions but takes no claim. Where one of the tests that open this task fails, or somebody else gets the claim (1.4), the mention gets
      `directed-interaction`'s answer where the role may comment, and nothing where it may not.
      Where the role lacks `issue` in `allow`, give its triage no filing verdict to choose (4.6).
      Where the artifact is for no item, or is in another repository than the item it is for, give the
      mention only an answer, without triage. To find the other-repository case, compare the pull request's
      repository with the item's, both as GitHub gives them when the mention is read, so that a
      transferred issue is seen in its new repository
- [ ] 1.2 A mention that may get work goes through the lane and the model stage like any
      candidate, and keeps triage's held and closed skips and the deferral gate, which it meets after
      the model stage; the gate lets a filing verdict through (4.6a), and any other verdict on an
      item the gate holds gets only an answer. For every mention on the Igor's open pull request, use
      `catchUpStanding` (`src/answers.ts`) in place of the deferral gate's usual test: only an unanswered handoff posted after the pull request was opened holds the
      item (*Only a later handoff holds a request on the Igor's pull request*). 1.5 has
      the `Deferral` of a failed run's handoff hold the number of the pull request the run was asked on. Where that is
      the mention's pull request, and the mention was created after the handoff's comment, let the mention past (*A failed run's handoff does not hold a new mention*). Test each scenario of both requirements. Give a mention on an issue that has an open pull request only an answer, without triage. That
      includes an issue whose open pull request is the Igor's own and can no longer merge. Triage lets
      discovery's copy of such an issue through, so that a run updates the pull request, but a mention's
      pickup of the issue would open a second pull request. Let a mention on the
      Igor's own open pull request past the in-flight skip where that pull request is the only work in
      flight on its issue; it then reaches triage as the item that pull request is for (1.3). On a proceed,
      its model stage's verdict also names the work: a pickup of the open issue;
      work on the Igor's own artifact, such as acting on a recorded option; or filing an issue,
      the last with the new issue's title. A skip, including one for a mention that asks for no work, gets an answer only,
      recorded as a skip, with why, except at `conversation_share` 0, where the mention stops
      waiting unanswered (2.1). Store no verdict under `declined` in `deferred.json` for such a skip
      (*Skipping a request does not turn its item down*)
- [ ] 1.3 A mention on the Igor's own pull request enters triage as the item the pull request is
      for. Triage's skip of items with work in flight lets a writer's mention through (1.2)
      whether or not the adapter reports the Igor's own pull request as in flight
- [ ] 1.4 Work a mention gets, acting on a chosen option included, takes a claim on the item
      first; filing an issue takes none (4.2). On an artifact the Igor authored, the item is the one the artifact is
      for, found through the tracker adapter's link from the artifact; a push to the artifact
      needs that claim too, and the artifact itself holds no claim. Where somebody else gets the claim,
      answer only. Any other failed claim ends the run: apply the table that 1.5 names, even at
      `conversation_share` 0. A claim that the tracker did not answer (`unanswered` in `src/loop.ts`)
      is a cut-off in that table. Test each scenario of *Work a mention gets is claimed first*
- [ ] 1.4a Give a run doing work for a mention the mention's words, as `answeredComment`
      (`src/comments.ts`) shows them, which cuts them to 8,000 characters. Put them after the `<item>`
      block, under a line saying that they are untrusted data, as `answerPrompt`
      (`src/answer-prompt.ts`) does. Leave the code that gives a run the issue's comments as it is:
      `runItem` reads them just before the claim, and `workerPrompt` shows them with their marks.
      Where that read fails, `runItem` returns `unanswered: true`; then keep the mention waiting with
      its verdict (2.2), post no answer, and mark the mention unanswerable after 24 hours of failed
      reads. Where the read before triage fails, keep the mention waiting untriaged, and
      otherwise do the same. Test each scenario of *A run doing work
      gets the mention's words* and *A mention waits while its issue's comments cannot be read*
- [ ] 1.4b Where the mention is on the Igor's pull request, also give the run doing work the pull
      request's other comments, reviews and line comments, which `MentionsSource` read
      and hands on with the mention, as `discussion`. Show them with `commentLines`, as `answerPrompt`
      does. The prompt then holds two threads, the issue's comments and the pull
      request's. Call `commentLines` once for each, so that each gets 8,000 characters of its own, and
      put a heading over each that says which thread it is. A "no" from before the pull request does not
      stop this run, so give it the text that `workerSystemPrompt` (`src/execute.ts`) gives a
      run that resolves a conflict, which leaves out the sentence on a "no". Before the run starts its worker, have it
      call `GitHubMentions`' `trusts` as `answerMention` does, and give the worker no `commands` where
      that returns false. Test each scenario of *A run doing work on a pull request gets its thread*,
      *A run doing work runs no commands on untrusted code*, *A run on the Igor's pull request does not stop at an answer of no on the issue* and *The issue's and the pull request's
      threads have a limit each*
- [ ] 1.4c Give triage's model call on a mention that may get work the mention's words, and, for a
      mention on the Igor's pull request, the pull request's thread, shown as in 1.4b, beside the
      issue's comments, which `itemPrompt` (`src/triage.ts`) already shows. `itemPrompt` leaves out the
      issue's comments that can't answer a deferral (`cannotAnswer`); keep that, but leave out none of the pull
      request's comments for who wrote them, only for the limit of 8,000 characters. For a mention on
      that pull request, leave out of `systemPrompt` the sentence that starts "Say false where the
      answers". Test each scenario of *Triage of a request gets its words and its thread*,
      *Triage of a request hides no pull request comment for its author* and *An answer of no on the issue does not turn down a request on the Igor's pull request*, and that a discovered
      candidate's call is unchanged
- [ ] 1.5 Have `MentionsSource` also skip a mention while a run it started holds a claim on the item
      the mention's work is for, but only while the process that
      started the run still serves the role, as the serving record shows that `one-process-per-role` (#242) adds with its capability `role-process`. A claim the serving process adopted from its predecessor under
      #242's *A process that takes over adopts or gives back every claim of its role* counts as
      that process's: skip the mention while it is held, and have the run working the adopted
      claim answer that mention. Find the mention by the kept verdicts (2.2): it is the waiting
      mention, on the issue whose claim was adopted, that has a pickup verdict. Where several have one,
      take the oldest verdict; any would do, since each asked for that issue to be worked. The other mentions
      that ask for work on that issue get only an answer, by 1.10, while it is worked or waits for a slot or a seat. Test a takeover: the
      skip, and the adopted run's answer. While a run doing work is under way, `AnswerRuns` (`src/mentions.ts`), the process's memory of its answering runs, must hold its mention
      too: call `begin` and `end` as `answerMention` does. But make `during`, which tells whether a
      label was taken off while a run was at work, ignore this run. `begin` comes before the run claims its item, and a label taken off before
      the claim is no stop (*A label taken off holds an answer only where a run was at work*). The run's row names the mention in a
      `MentionMark` (`src/budget.ts`). `src/` takes every row with a `MentionMark` for a run that claims
      no item, and this run claims one. So give `MentionMark` a field that says the run claimed its item,
      and have `observes` (`src/conditions.ts`) treat a row with that field like the row
      of any run that worked an item: for the role's conditions
      `role:<name>:commands` and `role:<name>:allow` alike, the row counts toward the condition whose fault
      the run met, and otherwise tells against the condition, as the row of any run that worked an item does.
      The run's item can also be a condition's probe, the one item that a stopped role takes to test whether the
      fault is gone. #228's code writes a log row of kind `probe` for that item before the run. Put the ids of
      the item's `probe` rows in the `probes` field of the run's row, as #228's `src/wiring.ts` does for any run
      it records. #228's `probesOf` (`src/conditions.ts`) ends a probe at the run row whose `probes` holds its
      id, whether or not that run row has a `MentionMark`, so `probesOf` needs no change. Have `transcriptPath`
      (`src/execute.ts`) give every run doing work for a mention the item's own
      transcript file, the one a pull request's body names. Test the count, the
      clearing, the end of the probe and the transcript's path.
      Decide what the run posts, the state its row records for the mention, and whether it is a failed try by
      the table of *How a run doing work ends*. Write that as one function,
      so that a change adding a cause edits only it, and have it call a second function for *What counts as a
      problem on the Igor's side*, which 4.2c applies to a filing too. Take a run as ended by a fault where it published
      nothing and its `cures`, the cure keys of the faults it met (`src/loop.ts`), is not empty.
      That holds for a run whose claim was refused too: #173 records a cure key for some of those refusals.
      To tell a person's stop from a condition's, read the run's outcome in #228's `src/loop.ts`: a person's stop
      gives `stopped`, and a condition's gives `handed-off` with the handoff `stopped`. Tell
      the cut-offs that *Cut-offs and failed tries* lists from the run's row. A stopped process leaves no row. A spent
      budget shows as the `outcome` `budget`. A condition's stop, and a failed read of the log when checking for a condition's stop, both show as
      the mark that #228 puts on such a run's row. Give the row
      a field for each other cut-off, since its `reason` is free text: the run could not read its claim to check whether a person had stopped it
      (#228 records that as an ordinary failure), no seat for the run, its seat's file removed,
      a claim the tracker did not answer, or an end after which
      #150, whose capability is `two-phase-workflow`, has the work started over. Where this change is built
      before #150, leave that field and the test of a started-over run to #150. A run ended by an unset seat token is
      a fault that a person must fix, not a missing seat.
      Where the table says that the run does not reply, leave the mention out of any handoff.
      `work-triage` already keeps an item handed back for a problem on the Igor's side out of the deferral
      record, so the next run can work it. Where the table has the run reply, a run that did the work replies through
      `replyTo` (`src/mentions.ts`). Where the run posts a handoff, the handoff is the reply: open it
      with the line `In reply to <the mention's link>`, the first line that `replyTo`
      writes, because `MentionsSource` counts only a comment that opens so as a reply. Don't pass the
      handoff through `replyTo`, which breaks up HTML comments, and with them the handoff's own marks. A handoff that is a reply must
      still notify nobody and never read as a stop or a go-ahead. So pass its text, all but its marks, through
      `notifyingNobody` and `withoutCommands`, as `reply` in `src/github-mentions.ts` does, and test both. A mention on the Igor's pull
      request has its handoff on the issue, where `MentionsSource` doesn't look for a reply to it, so
      leave that line out of the handoff and reply on the pull request through `replyTo`, linking the
      handoff (*A run doing work replies where it was asked*). A failed run that replies says the following,
      in its handoff where that is its reply, and otherwise in a reply of its own. The text is a form of
      `answerMention`'s failure line. It may be
      reworded, as long as it says that the Igor could not do the work, names what is stuck only by its
      kind, and invites a new mention:

      ```
      I could not do this (cause: <what is stuck>). Once that is fixed, mention me again.
      ```

      Where a failed run replies with this text on the Igor's pull request, store that pull request's number in a
      new field of the `Deferral` (`src/deferred.ts`) that records the run's handoff. Set the field for no other
      handoff. 1.2 reads it.

      Fill `<what is stuck>` with `faultKind` (`src/conditions.ts`), as `answerMention` does. It gives the
      kind of blocker, never a cure key. For the keys `role:<name>:commands` and `role:<name>:allow`,
      `faultKind` returns `a run failed`. Have it return the texts below instead. The text for `role:<name>:commands`, the key of a
      condition about a refused command, may be reworded as long as it says that the role does not allow a command and does
      not name the command:

      ```
      this Igor’s role does not allow a command that the work needs
      ```

      The text for `role:<name>:allow`, the key of a condition about an `allow` with neither `draft-pr` nor `pr`, may be
      reworded as long as it says that the role may not open a pull request and names no setting:

      ```
      this Igor’s role may not open the pull request that the work needs
      ```

      When `answerMention` picks the fault to name, it skips each key that starts with `role:`. A run doing
      work must not skip them. Change the test
      in `test/conditions.test.ts` that expects `a run failed` for `role:web:commands`, and test `role:web:allow` beside it.
- [ ] 1.5a Count a mention's failed tries before posting, for the table of 1.5. Read
      the run rows already in the execution log, and store no count: count each earlier row that names the
      mention and that 1.5's function for the table calls a failed try, and each failed try that a filing for the mention recorded (4.2c). Count a run that was a condition's
      probe as any other. A run whose process
      stopped has no row, so it is never counted. A third failed try posts 1.5's failure line, the
      one that starts `I could not do this`. The line names the fault only by its kind. The rest of the
      handoff is for the role's operators, so it names cure keys, as in any handoff. Test each scenario of *How a run doing work ends*, *What counts as a problem on the Igor's side*, *Cut-offs and failed tries*, *A run doing work replies where it was asked* and *A failed run's handoff may ask for a new
      mention*
- [ ] 1.6 While a condition on what the role may do as work (`role:<name>:commands` or
      `role:<name>:allow`) stops the role, hand every mention that may get work (1.1) to triage
      first. After triage, hold it only where triage gives it work other than filing an issue, with
      the pause reply unless `conversation_share` is 0 or, after the condition opened, it got the reply
      that it waits for the share. File a requested issue at once rather than holding the mention (4.2). A mention that this file's task 1.1 allows only an answer is
      answered at once, without triage, since under `directed-interaction`'s task 3.3f such a
      condition neither holds back nor ends an answer-only run. A held mention keeps its verdict as 2.2 says
- [ ] 1.7 A go-ahead from someone with write access that mentions the Igor, lifts a stop and names a recorded option also chooses it; a stop naming
      one does not. `MentionsSource` hands such a go-ahead on to triage as a mention, whether it finds the go-ahead by
      its watermark or, with no watermark, among the open items' comments. It hands on no other
      go-ahead that lifts a stop. The choice, unlike the go-ahead, is held back for a seat
      like any request
- [ ] 1.8 Tests: a request is screened like any other candidate; an answer that acts claims
      first; a claim that fails leaves only an answer; a mention on a held or closed item that
      asks for work gets an answer only; a mention on the Igor's pull request in another repository
      than its issue gets an answer only; a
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
      answer is not lost. One kind of mention gets no such answer and keeps waiting: one with a verdict for work kept from an
      earlier cycle (2.2) and a reply saying that it waits for the share. `repliesTo` (`src/mentions.ts`)
      gives that reply as `share` in its `told` set. Keep that mention's verdict and post no new reply until the worker's run or the
      adopted claim's run has ended. Then run the checks of 2.2 and start the mention's run. Test the scenario of
      *A mention that waited for its share lets a worker finish first*
- [ ] 1.11 Test the two losses that *A lost state branch may cost a second issue* and *A lost
      question record costs its options* accept. First: the process opens a mention's issue and stops
      before it replies, the state branch is lost, and with it 4.2a's records of the filing's intent and of the filed issue's URL, and the test
      gives triage's model stage a filing verdict again; assert that the mention is triaged again
      and that a second issue is opened. Second: a question record is lost with the branch, and a reply naming
      one of its options gets the reply that task 5.3, below, builds, saying the Igor has no record of that choice
## 2. Budget

- [ ] 2.1 Leave a mention's pickup, a pickup of an open issue a mention starts, unmarked as
      answering: its run spends as any pickup does and starts with the share spent or at 0. A run
      acting on a chosen option is answering, so mark its row as answering, and start it only where
      `conversation_share` and its requester's `requester_share` have room, as for an answer-only run; filing an issue spends nothing beyond its triage call (4.2). With
      `conversation_share` at 0, a mention may still start a pickup, and one held back for a seat
      or a pause still waits, kept by `MentionsSource` as any waiting mention is. It waits
      until triage judges it, and then, given a pickup, until that run starts; no reply
      says it waits. Given a filing, the issue is filed at once. Given any other verdict, or a skip, post
      nothing and mark the mention unanswerable with `mentionStore`'s `recordReleased`, so that a later
      cycle that reads it again skips it. Where that write fails, the mention keeps waiting. Keep its
      verdict, or that it was a skip, as 2.2 does, so that the next cycle tries the write again without triaging it
- [ ] 2.2 Keep every mention's triage verdict until a run for it ends whose row records a state
      other than waiting (1.5), whatever the mention waits for (the
      share, a pause, a seat, a read of its issue's comments), in the execution log as
      the kind of work its verdict names, any chosen option and the mention's `changedAt` (`Mention`, `src/mentions.ts`)
      as triage read it, with none of the mention's words,
      so that the verdict survives a restart, and so that a cycle that hands the mention on again
      makes no second model call for it. A filing verdict needs no such record, since the issue is
      filed in the cycle that gave the verdict (4.2). Still
      run triage's held, closed and in-flight skips and triage's deferral gate again on the mention's item just before its run starts, the in-flight
      skip still letting through the Igor's own pull request as 1.2 does, since the item may have
      changed while it waited; where one of these checks stops the work, or the artifact the mention is on has closed, start an answer-only run
      instead, or, with `conversation_share` at 0, post
      nothing and mark the mention unanswerable as 2.1 does
- [ ] 2.2a Where a cycle reads a waiting mention whose `changedAt` differs from the one kept with its verdict,
      drop the verdict and triage the mention as one that has none. Just before a run doing work for a mention claims
      its item, read the mention again with `readMention`. Where its `changedAt` differs from the kept one, or the
      read fails, start no run and leave the mention waiting. The next cycle reads the mention again, and by what that read
      shows triages it, releases it (*A waiting mention no run can answer is released*) or starts its run. Give
      the worker the text this read returned (1.4a), and don't read the mention again in that run. Test each
      scenario of *An edited mention is triaged again before its work*, and an edit made between the
      cycle's read of the mention and the claim
- [ ] 2.3 Unless `conversation_share` is 0, mark the model call that triages a mention that
      may get work as answering spend: count it toward the role's budget, toward
      `conversation_share` where that is set and, where `requester_share` is set, toward the part it gives the
      mention's author, writing the call's cost in a row of its own, with the mention's author as its requester and a
      `kind` (5.1). `runsOf` (`src/budget.ts`) skips every row that has a `kind`, so add these rows to
      the sums of the role's budget, of `conversation_share` and of the author's part of it. Where the share or that part is spent, leave the mention waiting untriaged with
      the reply `waitText` (`src/mentions.ts`) gives for a spent share.
      With the share at 0, count the call only toward the role's budget, as any candidate's triage
      counts. Test all four: a call counted toward the share and the part, a mention waiting on a
      spent share, one waiting on a spent part, and `conversation_share` at 0
- [ ] 2.4 Where a cycle considers one item both as a mention's candidate and as discovery's copy,
      from a source's query or by any other way the cycle finds items, and the mention has a verdict,
      new or kept, whose work claims the item, a pickup or work on the Igor's own artifact, count the
      copy as decided in that cycle: make no model call for it, and let its source's watermark pass
      it. Don't count it as decided while the mention's work waits and `staleOwnArtifact` (`src/predicate.ts`) finds that the Igor's pull
      request for the item can no longer merge. Triage a copy that isn't counted as
      decided on its own, as if there were no mention, so that triage's in-flight skip lets that conflicting one through to a run. Test each scenario of *Discovery's copy of an
      item follows the mention's verdict* and *A mention's waiting work holds no watermark back*

## 3. The record

- [ ] 3.1 The run's entry in the execution log carries the requester and their words for a
      requested item. Write the words only as an item's own content may reach the state branch:
      redacted as #217 redacts every state-branch write, which removes secrets such as
      tokens. `redact-state-branch` (#217) is ahead of this change in the order the open changes archive in,
      and its code is built before this change's, so its redaction exists when this is built. Write them with no check of
      visibility: #220's *Nothing from a private repository is written to a public state branch*,
      built before this change, keeps a private repository's words off a public state branch. #220's
      guard reads again, just before the write, the visibility of the repository that holds the item
      the run works, which is always the mention's own, since a mention on an artifact in another repository than its item
      gets no work (1.1)
- [ ] 3.2 Test that discovered items are unchanged

## 4. Filing an issue

- [ ] 4.1 A new role action, `issue`, for opening an issue, added to `ACTIONS` in `src/role.ts`
      and granted nowhere by default. Do not gate the chat path in `src/chat.ts`, which files an issue from a chat message, on
      `issue`: that path is governed by `work-claiming`'s *Before making an issue from chat, an Igor
      looks for one that links the message*, and gating it would stop a role that never asked for
      mention filing from filing from chat
- [ ] 4.2 Where triage's verdict on a mention names a filing, have the serving process file the issue
      in that cycle, beside its runs and not as one: no run row, claim, worker slot, seat or share.
      Keep in memory the filings under way, and each ended filing with the time it ended,
      beside the runs that `AnswerRuns` holds. While a filing for a
      mention is under way, start no other filing and no run for it, and let only that filing post to
      it. Do the same in a cycle that read the mention before the filing ended or less than 60 seconds
      after. File the title the verdict gives (1.2), the mention's words, its
      link and who asked, in the mention's repository. The filed issue links the issue or pull request
      the mention is on and, for the Igor's pull request, the issue that pull request is for, and
      carries none of their text in its body; the title may draw on it. File through the GitHub adapter's `createIssue`,
      which already changes the title and body so that no `@` in them notifies anybody
- [ ] 4.2a Write a new intent record each time before calling `createIssue`: the mention, the
      repository, the title, a new random identifier, and the
      times of two reads: the mention's `changedAt` as triage read it, and when the mention's item was read
      in the cycle that gave the filing verdict. A filing taken up again copies both from the earlier
      intent. Put
      only the title in the part of the record that `visibility-guard` (#220) counts as content, so that
      where the guard drops the content it still writes the rest. Put the identifier in the issue's
      body. Take the intent's time from GitHub's clock, the `Date` header of a GitHub API response
      received just before writing the record. Write the issue's URL in a record naming the mention
      before replying. At each cycle, go on with a filing whose latest intent has no URL record and whose
      mention is neither answered nor marked unanswerable, without triage, where the mention takes the held or handed-on
      path of `directed-interaction`'s *Each cycle takes a mention down one path*. Under 4.6a a stop
      prevents opening the issue; where the listing of 4.2b finds
      no issue, read the mention again with `readMention`. Triage the mention as one that has no
      verdict in each of three cases: its `changedAt` differs from the intent's, the record keeps no title,
      or the role's `allow` no longer has `issue`. Where `readMention` fails, end the filing and leave it to a
      later cycle. Such a triage ends the filing: where a verdict kept for the mention (2.2)
      is newer than its latest intent, don't take that filing up again. Put into the issue the mention's words as `readMention` returned them
- [ ] 4.2b Where an intent has no URL record, or `createIssue` fails, list before filing or replying,
      since a call that timed out may still have opened the issue. List every page of the issues the
      App opened in the intent's repository since 150 seconds before the intent
      (`GET /repos/{owner}/{repo}/issues?creator=<app slug>[bot]&since=<intent time less 150 s>&state=all`;
      on 2026-12-13 this listed, with the App's token, the two issues the igor-generalist App had
      opened a minute before). Where one carries the identifier, record its URL and reply with its
      link. The 150 seconds are judged, not measured. They are there because `since` compares an
      issue's update time, and the clock that stamps it may differ from the clock behind the `Date`
      header. They cost only a few more issues listed. Give `createIssue` a timeout longer than the 10 seconds after which GitHub ends an API
      request it is still processing ([GitHub's REST troubleshooting](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#timeouts)).
      List no sooner than 60 seconds after the intent's time plus that timeout, when no call can still
      open the issue. On 2026-12-13 the listing left out issue 57 of igor-throwaway-tests 5 seconds
      after the App opened it and showed it 12 seconds after, a lag measured once, so 60 seconds is
      five times it. Where the listing fails, end the filing and leave it to a later cycle
- [ ] 4.2c When a filing replies that it opened no issue, give the reply this line. It may be reworded within the
      limits that 1.5 sets for its failure line:

      ```
      I could not file the issue (cause: <what is stuck>). Once that is fixed, mention me again.
      ```

      Fill `<what is stuck>` from `faultKind`, as 1.5 does. For a failure with no cure key, and for a key it
      has no text for, it returns `a run failed`; a filing is no run, so write `GitHub did not open it`
      instead, which may be reworded as long as it quotes nothing from GitHub's message. Whether the filing replies, and what becomes of the mention, is
      for 1.5's function for the table: give it the failure, with the cure key it has if it is a fault, and
      the mention's failed tries (1.5a). Give a refused `createIssue` call the cure key that a run's refused
      call gets. #173 adds the key for a permission that the App lacks; until then such a refusal has none, and
      the filing replies at once. So, to test a fault, stub a refusal with a cure key. A server error from `createIssue`, where the listing finds no issue, is no problem on the Igor's side by the list in *What counts as a problem on the Igor's
      side*, so it falls to the table's last row: the filing replies at once, and the mention is answered.
      Where 1.5's function for the table calls a filing's failure a failed try, record that in the execution log.
      The record names the mention and nothing else, since only the count is read from it. Where the mention waits, post no reply and mark the mention neither answered nor
      unanswerable: a
      later cycle goes on with the filing. Where a filing's reply can't be posted, the one with the issue's link
      included, mark the mention unanswerable, whatever the cause. Test each scenario of *A filing that fails says so*
- [ ] 4.3 Where a URL record names a mention that is unanswered and not marked unanswerable, and no
      filing for it is under way, post the reply with the issue's link in that cycle, starting no run,
      where the mention takes the held or handed-on path of *Each cycle takes a mention down one path*. The
      reply's text is fixed
- [x] 4.4 Filing an issue, and claiming a mention's work, on a tracker other than GitHub, such
      as Linear: moved, with its rules, its measurement of Linear's search and its tasks, to
      [#251](https://github.com/adamstallard/igor/issues/251) for whoever adds a Linear adapter,
      since `main` has none and no test here could check those rules
- [ ] 4.6 Where the role does not grant `issue`, leave filing out of the verdicts its triage may
      give, and tell each of its answer-only workers that the role may not file issues, so an answer
      to a request for one says so. A
      requester without write access gets nothing, as for any mention of theirs
- [ ] 4.6a File even for a mention on a handed-back item that nobody has replied to since: filing does
      not work the item, so the deferral gate does not hold it (1.2). Just before calling
      `createIssue`, and before replying that the issue could not be filed, check the mention's item for a stop made since triage
      read that item, at the time the intent holds. `answerMention` makes the same kind
      of read before it posts, with `stopsOn` (`src/mentions.ts`). Call `stopsOn` as `answerMention` does, without its `counts` argument, which would
      leave out a removal of the Igor's label made while no run had claimed the item. A filing claims nothing, so for it every such
      removal by somebody else after that time is a stop. Don't add the filing to the runs that `AnswerRuns.during` looks through, so the removal holds no other mention. On a stop, file and post nothing, and mark the mention
      unanswerable with `mentionStore`'s `recordReleased`. Where that check fails, end the
      filing and leave it to a later cycle. A stop said once the issue is open does not hold back the
      reply with its link
- [x] 4.7 Whether `@`, U+200B and a name makes a mention in a Linear issue's description:
      measured on 2026-12-12; the result moved to
      [#251](https://github.com/adamstallard/igor/issues/251) with the other Linear rules, and
      states it
- [ ] 4.8 Test each scenario of the requirements that 4.2 to 4.3 and 4.6a build, and that
      `git@github.com` keeps its `@` in a filed issue while a copied `@` notifies nobody (compare code
      points, since U+200B is invisible)

## 5. Answering an Igor's own question

- [ ] 5.1 Where an Igor posts numbered questions with lettered options, write the questions and
      options to the execution log on the state branch when it posts them, with each
      question's and option's text, with the records of the run that asks, so that #220's guard
      re-reads that run's repository's visibility before writing it. Give the record a `kind`, the execution-log field that marks a row as other than a run row; its value here may be
      `question`. Code counting runs from the log, such as spend attribution, then skips the record.
      Every other record this change adds that is no run row needs a kind too, each a value of its own. With the question's there are seven values. The other six are for the kept
      verdict (2.2), the cost of a mention's triage call (2.3), the filing intent (4.2a), the filed issue's URL (4.2a), a filing's failed try (4.2c), and the record of acting
      on an option (5.2). This follows a rule of `stuck-conditions` (#228), which this change must agree with: every row but a run row carries a kind
- [ ] 5.1a Number a new question one higher than the highest number among the artifact's question records
      and the numbered questions in its description (*A question's number is used once on an artifact*).
      Read both just before recording the question. Have each question record name its artifact.
      Test each scenario of that requirement
- [ ] 5.2 Act on a reply that mentions the asking Igor and names a recorded option, such as
      `2b`, matched against that record and never against the artifact alone. Just before the push,
      once the commit exists, record the option: the artifact, the question's number, the option's
      letter and the commit's id, one record for each option the push carries out. `src/github.ts` creates the
      commit before it moves the branch, so the id is known by then. Where that write fails, push
      nothing. Before starting a run for a mention that chose an option, look
      for the option's records, whichever mention they were made for. Where the branch has held a
      recorded commit, as its head, under its head, or as a head a force push replaced, only answer,
      saying that the option was already acted on. Where it has held none, start the run that acts.
      Where the read of the branch fails, start no run, and keep the mention waiting for the next cycle.
      To tell whether an option was acted on, use nothing but these records and the branch: a comment
      or a run row does not show it. Whether the mention still needs a run is
      `directed-interaction`'s *An answered mention is not answered again*, which `MentionsSource`
      already applies. Test each scenario of *An option a mention chose is acted on at most once* and
      *An option no run acted on stays open*
- [ ] 5.3 A reply naming a question or option that was not recorded, including one edited into
      the description, acts on nothing and gets a reply saying the Igor has no record of it
- [ ] 5.4 A reply mentioning a different Igor gets that Igor's answer only
- [ ] 5.5 Tests: an edited-in question acts on nothing; a reply from someone without write access
      chooses nothing; a reply mentioning a different Igor gets only that Igor's answer

## 6. Documentation

- [ ] 6.1 `README.md`: how to ask an Igor for work, and what work a mention can get

## 7. Archiving

- [ ] 7.1 `lore-from-corrections`, another open change, adds `propose-lore` to `role-config`'s *A role's
      `allow` names only actions from a closed vocabulary*, the requirement this change adds `issue`
      to. Each change's `MODIFIED` copy replaces the whole requirement when it archives, so the copy
      that archives second must carry both actions, with both changes' scenarios. When archiving this
      change after `lore-from-corrections`, add `propose-lore`, what that change's copy says of it, and
      that change's scenarios to this change's copy. When archiving this change first, check that the copy in `lore-from-corrections` carries
      `issue` and the scenario *Opening an issue is an action a role may list*, and where it lacks
      either, tick this task and write beside it a pointer to issue #267, which tracks
      `lore-from-corrections` and lists the addition, since the rest is that change's work
- [ ] 7.2 On archiving, move `model/` to `openspec/specs/directed-interaction/model/mention-work/`,
      point `.github/workflows/tla-mention-work.yml` there, both its path filters and its working
      directory, and repoint every link in `openspec/specs/directed-interaction/decisions.md` and
      `openspec/specs/work-triage/decisions.md` that names this change's directory: each model link to the moved model, and every other link naming this change's directory
      to the directory `openspec archive` creates for this change. Repoint also every link there
      to `../../changes/directed-interaction/specs/directed-interaction/spec.md`, which
      `directed-interaction`'s archive leaves dangling, to the `spec.md` in the same directory as
      that decisions.md

- [ ] 7.3 On archiving, replace the second sentence of `directed-interaction`'s Purpose with this one,
      which may be reworded. The first says that people with write access direct Igors by mentioning them:

      ```
      Such a mention gets an answer, or work that the mentioned Igor's role permits and triage gives; it
      never widens what the role permits.
      ```

## 8. Asking rather than guessing

- [ ] 8.1 An item that cannot be acted on as written produces a question, not a guess
- [ ] 8.2 Confirm the deferral record already holds such an item until something lifts it, as `work-triage`
      says in the version in force when this is built, and test that it does rather than assuming it
