## 1. Finding the close

- [x] 1.0 A TLA+ model of the search for waiting items, the question and the answers,
      `model/ClosedPullRequests.tla`, run in CI by `.github/workflows/tla-closed-pull-requests.yml`.
      Its opening comment says what it leaves out. TLC must find a violation in each file in
      `model/negative/`: `TwoProcesses.cfg` runs a second process, and each of the others turns off
      one rule. Keep the model passing as the rules change
- [x] 1.1 From the timeline `inFlightFrom` already walks (`src/github-adapter.ts`), recognise a
      pull request that is closed, unmerged, authored by the Igor's account, in the item's own
      repository, and on a branch whose name starts with the loop's branch prefix, the role and the
      item's number (`igor/<role>/<number>-`). Match that prefix, not the whole name `branchFor`
      gives, since `branchFor` takes its slug from the item's current title, which may have
      changed. Without the repository, the Igor's closed pull request for issue 12 of `acme/web`
      would match issue 12 of `acme/api` wherever it mentions that issue. The timeline event's
      `isCrossRepository` says whether the pull request is in another repository. Compare no
      repository names, since a rename changes them. Read every cross-reference, paging past the
      first 20 the query reads today. Triage already reads the timeline, and the first page comes
      with that read; each further page is a request of its own, made only for an item with more
      than 20 cross-references
- [x] 1.2 Look for a close only on a candidate, after the skips for a closed item, for an item another
      party holds and for work in flight, and post no question while a stop directed at the Igor
      holds on the item
- [x] 1.3 Post the question of 2.1 without a claim, and not in a cycle where the budget gate, asked
      whether the role has a seat, names none. Until it is posted, the close alone keeps the item
      from being worked. Store nothing about a post that failed: the next cycle finds the close
      again
- [x] 1.4 A merged pull request, or one that this Igor's own account did not open, is not a close
- [x] 1.5 The requirements *The Igor finds its waiting items on the tracker* and *Every cycle looks at each
      waiting item*: in each cycle that
      has the App's identity, run one more search beside the role's sources.
      - **The query** is `is:issue is:open archived:false commenter:app/<slug>`, where `<slug>` is
        the App's login without `[bot]`. It names no `repo:`. Every run posts its claim comment
        before its worker starts, so this query finds each open issue the Igor ran on. Run it with
        the Igor's own token, for the one installation `startApp` (`src/app.ts`) allows. Read every
        page of `GET /installation/repositories`, and drop a result whose repository is on none of
        them, since the search also returns public issues the App can't act on. Reuse the search
        `src/github-adapter.ts` makes for a source, with its page size and its limit of 1,000
        results. Each result's own repository is the item's.
      - **Which results to keep:** every item on which a pull request recognised as in 1.1 was closed
        unmerged, with none of the role's merged since the newest close. That is wider than the waiting
        items, since an item with anybody's pull request open is not one: ask nothing and start no
        work there. Such an item is kept for two reasons. A person who adds the Igor's label there is told that
        the Igor waits for that pull request, and a pull request of the Igor's own that no longer
        merges is brought up to date
      - **No watermark.** Make every waiting item a candidate in every cycle, whatever
        `discovery.json` holds, and store nothing about the search. Whether anything is left to do on one is read
        from the item and from `deferred.json`. An item that both this search and
        a source returned is one candidate, not two, and holds no source's watermark. A search that
        failed is one of the cycle's failures, and the rest of the cycle goes on
      - **The decision record** (*A waiting item with nothing new leaves no decision record*). The
        cycle's report lists and counts a skip, before the model stage, of an item this search
        keeps, only where a source returned the item as new, or a read of the item failed. The same
        holds for a skipped update of the Igor's own open pull request for such an item. The
        decision record is written from that report. A cycle whose report holds no skip and no other
        decision writes no decision record
      - **Hand-overs.** Add the waiting items that carry the Igor's label to those `findDirected`
        (`src/loop.ts`) judges.
      - **Read before acting.** Before posting the question, read the item, its pull requests and
        its comments again, by number, and post only if they still call for it. Do the same before
        `takeClaim` (`src/claiming.ts`) posts the claim comment on a waiting item, whether triage or
        a hand-over chose it, and claim only if something answers the newest close. This can't be
        left to `verifyClaim`: it reads no pull requests, and it runs after the claim comment, which
        would come too late. A run of `igor run --claim` makes no such check,
        since it needs no answer to the close
- [ ] 1.7 Once #99 (`structured-failure-record`) has merged: a cycle whose waiting-item search reached
      GitHub's limit of 1,000 results reports among its failures that it did, because the closes and
      the answers on the items past the limit go unseen. #99 adds `onCutOff`, a function that `search`
      is passed and calls where it reached that limit. Have `commented`, the search for waiting items
      (`src/github-adapter.ts`), take one as well, and add the failure to the cycle's report when it is
      called. Test a cycle at the limit and one below it
- [ ] 1.8 With #220 (`visibility-guard`), which records each item it skips because the item's
      repository is less visible than the lore store: where no source returned a waiting item as new,
      leave such a skip of it out of the decision record. Still open the condition, the recorded
      fault, that #220 opens on the repository. Test both

## 2. Asking, and deferring

- [x] 2.1 The first time a close is found, post the question on the item. **Post this text exactly;
      review may reword it:**

      ```
      **<role>**'s pull request <ref> was closed without being merged, so **<role>** has stopped
      working on this. Should it try a different approach?
      - If someone with write access replies here, **<role>** considers this again.
      - Anyone who can add labels here can add `igor:<role>`, after removing it if it is already
        there, and **<role>** starts work whether or not this fits the role.
      - Closing this issue drops it.
      ```

      After that text, post a blank line and, as the comment's last line, the hidden marker
      `<!-- igor:closed <owner>/<repo>#<number> -->`, which names the closed pull request. Tasks
      2.2 and 2.7 find the question by it, so store no link to the question
- [x] 2.2 Read the deferral from the item's own comments, not from `deferred.json`: the item is
      deferred while nothing on the item answers after the close of the Igor's pull request,
      and the question is posted only where the Igor has not asked about that pull
      request since that close and nothing has answered. The question counts as posted where the
      Igor's own account posted a comment after the close whose last line is 2.1's marker for that
      pull request. Neither needs the record in `deferred.json`; only a turned-down answer,
      below, does
      - **An answer triage turned down** (*A turned-down answer leaves nothing to ask*). The change
        `item-comments`, built first, stores the verdict under `declined` in the item's record in
        `deferred.json`, and its `dropDeferred` keeps the item from triage until a writer posts a
        newer comment that answers. Have `dropDeferred` do so too where the answer that triage
        turned down answered a close. As `item-comments` leaves it, `planCycle` stores a verdict
        only where the item's record holds a handoff or an earlier verdict of the role. Have
        `planCycle` store a verdict also where triage turned the item down on an answer to a close.
        That answer still counts as an answer to its close when the Igor decides whether to post
        the question. Where the record is lost, the item goes to triage once more, which is
        accepted, since it costs one model call
      - **What a verdict covers** is what had been read by the cycle whose triage gave it.
        `item-comments` stores with the verdict the last comment that cycle read. Store with it, as
        `closedAt`, the time of the newest close that cycle read, by the tracker's clock. Where the
        item has a close now, and its newest is later than `closedAt` or the verdict holds no
        `closedAt`, the verdict counts for nothing (*A new close outranks an earlier no*), and only an answer
        to that close sends the item to triage, a writer's edit included. A reply or an edit from
        before that close does not answer it
      - **What lifts a verdict.** While a verdict counts, no edit lifts it, whoever made it (*No
        edit reopens a declined item*). Only a writer's comment that answers lifts it, posted after
        the last comment that the verdict covers; a stop does not. A person adding the Igor's label, and `igor run
        --claim`, start work whatever the verdict, and do not lift it
- [x] 2.3 A hand-over, which is a person adding the Igor's label, made before the close does not start work: the Igor asks its
      question instead. A person who, after the close, removes the Igor's `igor:<role>` label
      and adds it again answers the deferral, whether or not the question is posted yet, and
      no question about that close is posted afterwards. The removal answers nothing (task 3.2); the
      addition is a new hand-over made after the close, so it starts work as *A hand-over from
      before a close does not restart a closed pull request's item* allows. Make no
      permission read for a hand-over, whether it follows a close or is on a handed-back item
- [x] 2.4 *A run opens its pull request on a new branch*: every run that opens a pull request for
      an item takes the name `branchFor` gives, or, where that is taken, the name with `-2`, `-3`
      and so on added.
      - **Create, don't look first.** `produce` (`src/github-adapter.ts`) has
        `createBranchWithFiles` (`src/github.ts`) make its commit once, then try to create the ref
        under each name in turn. It moves to the next name only on GitHub's
        `422 Reference already exists`; any other refusal fails the run as it does today. No name is read beforehand, so another process can't take one between a read and the
        creation. Never update or delete a ref that exists.
      - **Report the name used.** Return it to the loop, also where opening the pull request then
        fails, so that a handoff that mentions the branch gives the name this run created and not
        the older one.
      - **Numbering is asked for by the caller.** `propose` (`src/propose.ts`) also calls
        `createBranchWithFiles`, for lore entries, and doesn't ask for it, so there a taken name
        still fails. The open change `follow-the-two-gate-workflow`, built after this one, reuses
        the numbering.
      - **What it leaves alone.** A catch-up or a conflict resolution commits onto the Igor's
        existing pull request's branch and creates none.
      - **No second pull request.** Triage skips an item with an open pull request, and
        `findDirected` (`src/loop.ts`) keeps a handed-over one waiting. Both read the item's
        timeline, every page of it (1.1), so the next cycle finds a pull request that was opened
        though GitHub's answer was lost

- [x] 2.5 Where the work in flight is the Igor's own pull request, the waiting notice
      (`inFlightNotice` in `src/claiming.ts`) says what a close does, worded so; review may reword
      it:

      ```
      **<role>** was asked to take this, but its own pull request <ref> is already open for it. **<role>** takes this up once <ref> is merged, if this is still open then. If <ref> is closed without being merged, **<role>** asks here what that meant instead.
      ```

      Test: *Handed over while the Igor's own pull request is open*

- [x] 2.6 *`igor run --claim` works a deferred item*: `igor run --claim` (`src/cli.ts`) claims the item
      without looking for an unanswered close. No claim comment of the Igor's answers a close,
      whoever started the run. Where the run opens a pull request, no close is left to ask about
      until that pull request is closed. Where it ends otherwise, the next cycle asks, unless the Igor has already asked about that
      close or something has answered it

- [x] 2.7 The requirements *The question and the answers to a close are marked* and *Another Igor's
      close is marked too*, the second about a closed pull request that another Igor opened, with
      *Another Igor's close ends with a merge*: extend the marking that the change `item-comments`
      builds. Where neither this Igor nor another has a closed pull request for the item, leave that
      marking as it is. Otherwise count answers from a starting point. That is the newest close of
      this Igor's own pull request or the handoff recorded for the item in `deferred.json`,
      whichever is later, or the only one there is. Where there is neither, it is the newest close
      of another Igor's pull request for the item, under any role. A recorded handoff whose comment
      is gone, or whose record has no link to it, is dated by the record. Such a pull request is in
      the item's own repository, as task 1.1 reads that, and its branch name starts with
      `igor/<role>/<number>-`. Mark as answers only the comments that answer after that point. Where
      the point is the close, look for the question posted since, and give it the mark that a
      handoff gets. The question is a comment that ends with 2.1's marker and was posted by the
      account that opened the closed pull request

      The phrase `those marked "answer" reply to it.` stands in three texts of that change:
      triage's `systemPrompt`, and both texts of `workerSystemPrompt`, for new work and for
      resolving a conflict. In each, replace it with this, word for word:

      ```
      those marked "answer" reply to it, or to the closing, without merging, of a pull request for the item.
      ```

- [x] 2.8 *No question while the Igor's own run is at work* and *A crashed run does not silence the
      question*: after the read that task 1.5 makes before the question (*Read before acting*), and before
      posting the question, where the item carries the Igor's `igor:<role>` label, read who added it
      (`holderSetBy`, which `findDirected` in `src/loop.ts` also uses). Post nothing where the Igor
      itself added it less than `SWEEP_AFTER_MS` ago (`src/sweep.ts`), the longest a run can last
      with its clone and its push. That read is made only for an item with the label on it. A run on
      an item that already carried a person's label adds none, so a question can still be posted
      while that run is at work, which is accepted

- [x] 2.9 *A merged pull request ends earlier deferrals*. Store nothing: `standingOf`
      (`src/answers.ts`) compares the merge times of the Igor's own pull requests, which come with
      the item, with the time of the deferral. A handoff's time is that of its comment. A merge
      ends a verdict only where it came after everything the verdict rests on: the handoff, and
      the last comment and the close that the cycle which gave the verdict had read. The time the
      Igor recorded decides only for a handoff whose comment is gone. `catchUpStanding` applies
      the same rule, and so does `threadOf`, for *A deferral that a merge ended carries no mark*
- [x] 2.10 *A bot's hand-over answers no deferral* and *A hand-over that somebody takes back
      answers nothing*. `findDirected` (`src/loop.ts`) skips a bot's hand-over unless `standingOf`
      gives `none`, which means that nothing defers the item. So it skips one where the item is
      deferred, triage has not judged an answer yet, or the item could not be read. `handedOver`
      (`src/answers.ts`) counts a person's hand-over as taken back when anyone but the Igor's own
      account has removed the label since
- [x] 2.11 *Triage isn't shown comments that can't answer the question* and *Triage's prompt counts
      what it isn't shown*. `threadOf` (`src/answers.ts`) lists the comments, after the one marked
      as the handoff, whose authors can't answer, by the same reads of write access that decide the
      marks. Where no comment is marked, the list starts where the deferral did. `itemPrompt`
      (`src/triage.ts`) has `commentLines` leave those comments out and count them. The worker's
      prompts show them. A writer's stop is no answer, but triage is shown it, since its author
      could answer. Triage is also shown any Igor's question about a close, the one this Igor asked
      included (*An Igor's question is shown to triage*). For another Igor's close, both the marks
      and the list of comments left out ignore the close once a pull request for the item, that
      Igor's or this Igor's own, is merged after that close
- [x] 2.12 *A bot's hand-over lifts no stop* and *A handoff after a bot's label names a person's
      label*. Where a cycle claims an item because of its label, record in the cycle's candidate
      whether a bot added that label. A bot's hand-over is claimed as a person's is, but its worker
      is not told that a person gave it the item. Where a bot handed an item over after a stop, wait
      until the cooldown has run out, or somebody comments a go-ahead, before starting work on it or
      updating the Igor's pull request for it. Have `igor run --plan` list what bots handed over
      apart from what people did. Where a bot's label started a run and its handoff defers the item,
      end the handoff with the text below. A reviewer may reword it, the implementer may not:

      ```
      To have **<role>** try again, a person can add the `igor:<role>` label, after removing it if it is already there.
      ```
- [x] 2.13 *On GitHub, a label removed by anyone but the Igor is a stop*. No code: only a run looks
      for a removed label, and `findDirected` (`src/loop.ts`) reads the label's latest event alone.
      A test adds the label again, once as a bot and once as a person, after a person took it off
      while no run was at work

## 3. Who answers a deferral

- [x] 3.1 A reply answers only where it is not a stop (a reply telling the Igor to stand down,
      `work-claiming`), its author is not a bot account (REST
      `user.type` `Bot`, GraphQL `__typename` `Bot`), and a permission read reports write access.
      That read is `mayWrite` in the tracker adapter (`src/adapter.ts`), implemented for GitHub in
      `src/github.ts` as `surface-adapter`'s *A tracker adapter reads whether a party may write to a
      repository* says. The change `directed-interaction` (#140), which builds on this one, calls
      `mayWrite` too. A failed read is neither an answer nor the lack of one, so the cycle
      skips the item and a later one reads again (task 3.5)
- [x] 3.2 An edit answers only where GitHub's record of the edit names someone with write access as the
      one who made it: GraphQL's
      `userContentEdits { editor editedAt }` for the body, and the `actor` of `RenamedTitleEvent`,
      `LabeledEvent`, `UnlabeledEvent`, `AssignedEvent` and `UnassignedEvent` for the rest. Two
      facts shape the read:
      - The body's edits appear only in GraphQL; REST records no event for them, as for comment
        edits.
      - The oldest `userContentEdits` node is the original text, not an edit: its `editedAt` is
        the creation time and its `editor` the author. Skip it.

      An App's installation token reads all of these, with the same results as the repository
      owner's reads (measured 2026-12-05,
      [igor-throwaway-tests#29](https://github.com/adamstallard/igor-throwaway-tests/issues/29)).
      A null editor or actor, which no record attributes, and a bot editor or actor, by 3.1's
      test, answer nothing. An `UnlabeledEvent` removing the
      Igor's own label answers nothing, whether or not the removal stops a run. A `LabeledEvent` by which
      a person adds the Igor's own label is a hand-over, which task 2.3 covers and this task does not

      Read these records with a new method of the tracker adapter (`src/adapter.ts`), implemented
      for GitHub in `src/github-adapter.ts` and stubbed in the tests' trackers, that returns the
      edits made to an item after a given time. Each edit holds its time, its editor's login, as
      `loginOf` spells it and absent where GitHub names nobody, and whether a bot account made it.
      For a label event, it also holds the label and whether the event added or removed it, so that
      the Igor's own label can be told from the rest. Read the edits only for an item that a
      handoff or a close defers. Where a verdict of the role still counts (task 2.2), read no
      edits: none can send the item to triage, and the verdict alone shows that the close was
      answered. Where the read fails, task 3.5 skips the item with
      `held: true`
- [x] 3.3 Apply 3.1 and 3.2 to every deferral: the item's deferral after a close (section 2),
      and a deferral after a handoff, which `src/deferred.ts` records in `deferred.json`
- [x] 3.4 In `composeHandoff` (`src/handoff.ts`), end the reason with this sentence where the handoff
      defers the item and the run started neither from a label nor from `igor run --claim`. A run from
      a bot's label (2.12) or that command (3.6) has a sentence of its own. **Post this text exactly;
      Adam's review may reword it, the implementer may not:**

      ```
      Someone with write access can reply here to have **<role>** try again.
      ```

      It replaces "It will not retry" after a failure, and follows the worker's reason where a run
      found nothing to do.
      - **Pass `composeHandoff` the answer `shouldDefer` gives** (`src/deferred.ts`). The handoff's
        reason alone cannot tell whether the item is deferred. When a setting of the Igor's own has
        to change, the run records that setting's name, a cure key, and `shouldDefer` answers false
        for any run that recorded one. A run that found nothing to do can hold such a key while its
        reason names none; the handoff of that run gets no new sentence.
      - **A failure that defers nothing never says "It will not retry".** The handoff says "It will
        try again next cycle" where all three hold: the run started neither from a label nor from
        `igor run --claim`, it published nothing, and the message names no cure key. A run can hold a cure key and still
        meet the third, when it fails on something else, such as releasing its claim, and the
        message names only that failure. Where one does not hold, the present wording stays, which
        already never says "It will not retry".
      - **A catch-up,** a run that brings the Igor's own pull request up to date, never counts as
        started from a person's label, even where the item carries one. Where it defers the item,
        its handoff's reason ends with the whole sentence in the block above. A catch-up that
        `igor run --claim` started ends with task 3.6's sentence instead

- [x] 3.5 *An answer that could not be read is looked for again* and *An answer that could not be read starts nothing*: where no
      answer was found and a read that could have shown one failed (the item's comments, its edit
      history or events, or a commenter's or editor's permission), skip the item with `held: true`,
      as `dropStopped` in `src/loop.ts` does for comments it cannot read, so the source's watermark
      stays below it. Set `held` on an item discovery returned as new since the watermark, which
      keeps the watermark below it. A waiting item (task 1.5) holds no watermark: the next cycle looks
      at it again anyway
- [x] 3.6 *A handoff after `igor run --claim` names the command*: where `igor run --claim` started the
      run, a catch-up included, and the run published nothing, the handoff's reason ends with this
      sentence. Review may reword it; the implementer may not:

      ```
      To have **<role>** try again, run `igor run <role> --claim <item>` again.
      ```

      - `<item>` is the candidate's id, such as `github:acme/api#12`, the form `--claim` takes.
      - Pass `composeHandoff` that a person named the item. A run started from a person's label has
        its handoff end with what `relabelSentence` (`src/claiming.ts`) returns; put this sentence in
        the same places: after a failure, a run that found nothing to do, a spent budget and a failure
        that names a cure key. It replaces task 3.4's sentence and "It will try again next cycle".
        After a cure key it replaces " — so it comes back to this rather than waiting for a reply",
        as the relabel sentence does.
      - Use this sentence also where a source returns the item, since the command works there too.
        Telling the cases apart would take a search per source: `--claim` reads the item by its
        number and runs no source's query
      - A run that published its pull request keeps the present wording
- [ ] 3.7 *An answer that could not be read keeps a carried item carried*, with #99
      (`structured-failure-record`): set `held` as in 3.5 also on an item which that change carries
      by its id because its triage call failed. There `held` only keeps the item carried, since #99
      stops carrying an item that was skipped without `held`. For a carried item, `held` never holds
      the watermark. `dropDeferred` already sets `held` on every item it skips for a failed read.
      `saveMark` in `planCycle` decides what holds the watermark, so make `saveMark` pass over
      carried items

This change builds nothing for Linear items. Who answers a deferral on one, and the question's
wording there, are recorded in #251 for the change that adds a Linear adapter.

## 4. Before building

- [x] 4.1 Check whether closing a pull request that references an open issue moves the issue's
      `updatedAt`, and so brings it back past the watermark. It does only for a closing
      reference: closing a pull request with `Closes #30` moved #30's `updatedAt`, and closing
      one with `Answers #31` left #31's unchanged. REST and GraphQL agreed, and the close adds no
      timeline event to the issue, so the close cannot be found from the issue's own events: the
      `CrossReferencedEvent` already there only changes its `source.state` to `CLOSED` (measured 2026-12-05,
      [igor-throwaway-tests#30](https://github.com/adamstallard/igor-throwaway-tests/issues/30),
      [#31](https://github.com/adamstallard/igor-throwaway-tests/issues/31)). So task 1.5 looks at
      each waiting item in every cycle

- [x] 4.2 Check that task 1.5's search finds the issues an App commented on, in private repositories
      too, and what it costs. `commenter:app/<slug>` with no `repo:` returned both issues the App
      had commented on, in a private repository. A search reading 13 open issues whole, with their
      comments and pull requests, cost 1 point of GitHub's 5,000 an hour and took 1.6 seconds
      (measured 2026-12-28 with a person's token; `work-triage`'s decision record has the details)
- [x] 4.3 Check that task 1.5's query also works with an App's installation token, which 1.5 uses.
      It does, with no `repo:` in it. Once the App had commented on an open issue in a private
      repository, the query returned that issue and nothing else. Before that, when the App had
      commented only on the two issues of 4.2, both closed, the same search without `is:open`
      returned those two (measured 2026-12-28; `work-triage`'s decision record has the details)

## 5. Tests

Each test carries `@scenario <capability>: <Scenario name>` for each scenario it checks.

- [x] 5.1 A closed, unmerged pull request of the Igor's defers its item, the Igor posts the question once, and
      a lost record neither restarts it nor asks again
- [x] 5.2 A writer's answer restarts the item although the closed pull request is still linked to it, the restarted run
      publishes on a new branch, and after a second close, of another pull request or of the same
      one reopened, the Igor asks again
- [x] 5.3 The Igor neither defers the item nor asks where its pull request was merged, where the
      closed pull request was opened by somebody else, where it is the Igor's own for the issue of
      the same number in another repository, where another party holds the item, and where somebody
      else's pull request for the item is open. A cycle with no seat to pay for triage, or
      in which an open condition stops the role, posts no question, and a failed post is retried
- [x] 5.4 A reply from someone without write access or from a bot, and a writer's stop, leave any
      deferral in place; a writer's reply lifts it, and an item outside
      the role's lane is then still skipped by triage
- [x] 5.5 An edit by an item's own author without write access, by a bot, or one no record
      attributes, leaves any deferral in place; one by a writer lifts it, unless the role's triage
      has already turned the item down on an answer to that deferral
- [x] 5.6 Closing the item removes it from discovery, and nothing is asked
- [x] 5.7 A label added while the Igor's pull request was open does not restart the item once that
      pull request closes unmerged; a person who removes the label and adds it again
      after the close restarts the item, before or after the question, with or without write
      access. On an item handed back with no close, a label added
      by someone without write access starts work too
- [x] 5.8 A question that fails to post is posted by a later cycle, though nothing changes the item.
      A close from months ago is asked about, also on a role's first cycle. An item closed before
      the question and reopened later is asked about. A run with `--plan` asks nothing
- [x] 5.9 The search for waiting items (1.5) has no `repo:`. An item in a repository no source names is asked about, a
      writer's reply there sends it to triage, and the Igor's label there starts work. A result in a
      repository the App's installation does not cover is dropped. An item with an open pull request,
      or with one of the role's merged since the newest close, is no waiting item, and neither is
      an issue where the Igor commented and opened no pull request. A stop holds the question back
      for as long as the stop holds
- [x] 5.10 A close on an item with somebody else's open pull request is asked about as soon as that
      pull request is closed without merging. An item whose search result showed an unanswered close
      gets no question where the read before posting shows a writer's reply, a reopened pull request
      or a closed item. An item whose search result showed an answer is not worked where its pull
      request was reopened and closed again since, and gets the question instead. A waiting item
      with an unasked close that one cycle's search left out is asked about by the next cycle whose
      search returns it
- [x] 5.11 Where the handoff defers the item, it ends its reason with task 3.4's sentence, word for
      word, for each of these: a failed run and a run that found nothing to do, neither started from
      a label or from `igor run --claim`; and a catch-up that could not resolve a conflict, once on an item with a
      person's label and once without. The existing tests in `test/handoff.test.ts` and
      `test/loop.test.ts` that expect "It will not retry" all concern deferred items and
      runs not started from a label; they expect task 3.4's sentence instead. A failure that
      defers nothing, publishes nothing and names no cure key says "It will try again next cycle",
      where the run started neither from a label nor from `igor run --claim`. A run that
      `igor run --claim` started ends its handoff's reason with task 3.6's sentence, word for word,
      for each kind of reason 3.6 lists, and holds neither task 3.4's sentence nor "It will try again
      next cycle"
- [x] 5.12 Task 3.4 leaves the wording of these handoffs unchanged: that of a run started from a
      person's label, of a spent budget, of a failure whose message names a cure key, of a run that
      found nothing to do and recorded a cure key, and of a run that published its pull request and
      then could not finish. `shouldDefer` answers false for a spent budget and wherever the run
      recorded a cure key. Where a run started neither from a label nor from
      `igor run --claim`, the handoff holds task 3.4's sentence if `shouldDefer` answers true, and not
      otherwise, for every kind of reason, with and without a cure key

- [x] 5.13 Where the name `branchFor` gives is taken, a run opens its pull request from the name with
      `-2`, and from `-3` where that is taken too. This holds whether a closed pull request's branch
      or one a failed run left has the name, and the older branch still points at its commit. A `422 Reference already exists`
      moves to the next name, and any other 422 fails the run. Where opening the pull request fails
      after the branch was created, the loop gets the name that was created. An item whose pull
      request was opened though the answer was lost is skipped as work in flight, also when it is
      handed over by label
- [x] 5.14 A writer's reply whose permission read fails leaves the item unworked and unasked about,
      holds the source's watermark below it unless it is a waiting item, and lifts the deferral in the next cycle whose read
      succeeds. Where another reply's author was read as a writer, the item goes through triage at
      once. A failed read of the item's comments, or of its edit history, does the same as a failed
      permission read

- [x] 5.15 `igor run --claim` works an item whose close nobody has answered. While the run is at work, a
      cycle posts no question, and neither while its pull request is open. The question is posted
      after a run that ended with a handoff, a failure or a stop, and after one that ended before it
      posted its claim comment. After a stopped run it is posted once the stop no longer holds. A label that the Igor itself left on the item longer
      ago than a run can last does not hold the question back
- [x] 5.16 On an item that no source's query returns, a writer's answer reaches triage in a later cycle
      after each of these: a cycle with no seat, before the question was posted; a triage call that
      failed; and somebody else's pull request that was open when the answer came and was then
      closed. A cycle that finds nothing to do on a waiting item writes no decision record, and one
      that could not read the item does. While nothing new answers, a waiting item that triage
      turned down is not worked, nor is one that was handed back, however long ago that was
- [x] 5.17 A writer answers a close and triage turns the item down, once with the reply "no" and
      once with an edit alone. Later cycles then neither work the item, nor send it to triage, nor
      post the question. Check this also where the item's `updatedAt` moves, where the answer came
      before the question, and where anyone edits the item, a writer included, during or after the
      triage call. A writer's later reply sends the item to triage, unless it is a stop. A person's
      label and `igor run --claim` each start work on the item. Where the run they started ends
      with neither a pull request nor a handoff, a writer's edit afterwards sends nothing to
      triage. Then check a second close: the Igor asks about it, and a writer's edit after it sends
      the item to triage. Check both where the second close came during the triage call that turned
      the item down, where it came after a later reply had sent the item to triage, and where it
      closed the pull request of a run that the label started
- [x] 5.18 In triage's prompt and the worker's, the question gets the mark a handoff gets, and a
      "no" given before the question is marked as an answer. Another role's question gets the mark
      of a handoff too, and a reply to it that of an answer, where the reading role has neither a
      recorded handoff nor a closed pull request of its own for the item. Where the reading role has
      a handoff or a close of its own, a "no" to that handoff or close keeps its mark after the
      other role's close, and the other role's question is shown without a mark. A handoff from
      before the newest close carries no mark, and an answer from before the last handoff carries
      none. The question ends with 2.1's marker, and a comment that ends with it does not count as
      the question where an account other than the closed pull request's author posted it
- [x] 5.21 For task 2.9, a handoff, a close, and a "no" that triage turned the item down on no
      longer defer the item once a merge has followed them, and a handoff or such a "no" after the
      merge does. The merge of another Igor's pull request, a person's, or one in another
      repository changes nothing. While a handoff's comment exists, an Igor's clock that is hours
      off, either way, changes nothing. The random walk merges pull requests too
- [x] 5.22 For task 2.10, a bot's label starts no work on a deferred item, and does start it on an item
      that nothing defers. A person's label that a bot has taken off answers nothing
- [x] 5.24 For task 2.11, test each scenario of its two requirements. Also run triage's prompt
      itself against the model, with a "No." that a stranger's "go ahead" follows, and record the
      result in `work-triage`'s `decisions.md`
- [ ] 5.19 With #99 (`structured-failure-record`), for task 3.7: an item carried
      since its triage call failed is still carried after a cycle in which a read that task 3.5 lists fails. In
      that cycle the watermark moves up to an item of the same source that was updated later, and is
      not held below the carried one
- [ ] 5.20 With #220 (`visibility-guard`), which withholds a post about a private repository's item
      while the store, the repository that holds the Igor's records, is public: the Igor does not ask
      about such an item while the store is public, and asks once the store is private
- [x] 5.23 Test `work-triage`'s *A no to a close is marked without the record*, tagged with its name:
      have a worker's run fail to read the record of deferrals, and check that its prompt marks the
      question about the close and the reply that answers it. Check too that it marks neither once a
      later pull request of the role's, or of the role whose pull request was closed, is merged

## 6. Docs

- [x] 6.1 With the code, reword `docs/architecture.md`'s "until a reply or an edit answers it" and
      `README.md`'s "left quiet until somebody answers" to say a reply or an edit from someone with
      write access, or a person's hand-over, and that no edit answers once triage has turned the
      item down
- [ ] 6.2 At archive, reword `work-triage`'s Purpose, which says an item handed back stays out
      until "answered by anyone", to say that a writer's reply or edit, or a person's hand-over,
      answers, and that no edit does once triage has turned the item down. Have it also name the
      deferral of an item whose Igor pull request was closed unmerged
- [ ] 6.3 In the commit that archives this change, move its `model/` directory to
      `openspec/specs/work-triage/model/`, where spec-check keeps a capability's models. Change
      `.github/workflows/tla-closed-pull-requests.yml` to match: its two `paths` lists, `MODEL` and its
      opening comment. In `openspec/specs/work-triage/decisions.md`, repoint each link to the model
