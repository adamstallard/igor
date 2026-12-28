## 1. Finding the close

- [x] 1.0 A TLA+ model of the search for closes, the record of closes, the question and the
      answers, `model/ClosedPullRequests.tla`, run in CI by
      `.github/workflows/tla-closed-pull-requests.yml`. Its opening comment says what it leaves out.
      TLC must find a violation in each file in `model/negative/`: `TwoProcesses.cfg` runs a second
      process, `NoKeepOthersCloses.cfg` does too and turns off one rule, and each of the others turns
      off one rule. Keep the model passing as the rules change
- [ ] 1.1 From the timeline `inFlightFrom` already walks (`src/github-adapter.ts`), recognise a
      pull request that is closed, unmerged, authored by the Igor's account, and on a branch whose
      name starts with the loop's branch prefix, the role and the item's number
      (`igor/<role>/<number>-`). Match that prefix, not the whole name `branchFor` gives, since
      `branchFor` takes its slug from the item's current title, which may have changed.
      Read every cross-reference, paging past the first 20 the query reads today. The first page
      comes with the timeline read triage already makes; each further page is a request of its
      own, made only for an item with more than 20 cross-references
- [ ] 1.2 Do this only for a candidate, after the skips for a closed item, for an item another
      party holds and for work in flight, and post no question while a stop directed at the Igor
      holds on the item
- [ ] 1.3 Post the question without a claim, and not in a cycle where the budget gate, asked
      whether the role has a seat, names none. Until it
      is posted, the close alone keeps the item from being worked, and a failed post is retried
      on a later cycle
- [ ] 1.4 A merged pull request, or one opened by anybody else, is not a close
- [ ] 1.5 Each cycle, in each repository of *Which repositories are searched for closes*, list the
      closed pull requests the Igor's account opened on `igor/<role>/` branches, reusing the closed
      half of the scan `reconcile` makes (`src/github.ts`), which reads them newest update first.
      "Mark" below is the spec's search mark.
      - **Which repositories:** those the role's sources name, and those of the items their queries
        returned this cycle. First read the visibility of the store and of each with the code of the
        change `visibility-guard`, built first, and leave out each repository the Igor may not work
        this cycle by that code's answer, as where a read got no answer. The record of a repository
        left out stays as it was.
      - **What is stored:** the state branch holds, per role and repository, a mark and, for each
        close found but not yet handled, its pull request's number and its item's. Keep the mark and
        the closes in the file that holds discovery's watermarks (`src/discovery.ts`), so that the
        write that saves the watermarks at the cycle's end saves them too, and no write saves one
        without the others. Store each repository's part, and look it up, under the repository's
        name as `redact` returns it, as the change `redact-state-branch`, built first, has
        `sourceKey` do for a watermark: every key written to the state branch is redacted, so a
        lookup under a name that redaction changes would find nothing. The mark is the newest
        `updated_at` among all the closed pull requests the scan read, before it keeps only this
        Igor's. It is GitHub's time, so a wrong local clock cannot skip a close.
      - **What each search reads:** back to 150 seconds before the mark (`work-triage`'s decision
        record has the measurements). Page by `updated_at`, which is never earlier than `closed_at`,
        and keep only pull requests whose `closed_at` is in that range, so a comment on an old closed
        pull request does not bring it in. A close read twice needs no record of the first time: the
        item's own comments show whether it was asked about or answered (task 2.2).
      - **Moving the mark:** a search moves it even while some closes are still unhandled. It leaves
        the mark where it was when a request fails, or when a search of several pages had a closed
        pull request reopened during it, since the reopening can hide another pull request behind a
        page boundary. `listPullRequests` already detects the second case for `reconcile`, and
        reports it as `complete: false`.
      - **With no mark stored,** the search starts at the beginning of the look-back window
        discovery uses on a first run. Store that time as the mark where the search saw no newer
        update, so that the next search starts there and not at a later window.
      - **Candidates:** the item of each unmerged close found, and of each stored close, joins the
        cycle's candidates whatever the watermark says. The item is the one whose number is in the
        branch name, as in 1.1.
      - **A close found on a candidate item** (1.1) whose question was not posted this cycle, for any
        reason, is stored too. A search doesn't find one from before its start, and once the
        watermark passes the item, only the stored close brings it back.
      - **When a stored close is dropped:** once its question is posted; once a writer's reply or
        edit, or any person's hand-over, made after the close answers it, or once a run of `igor run
        --claim`, its claim posted after the close, ends without a stop (task 2.6); once its pull
        request is open again or merged; or once triage finds the item closed, held by someone else
        (`heldByOthers` in `src/predicate.ts`, which counts a person's assignment where the Igor's
        label is not on the issue), or gone, as when it was deleted or moved to another repository.
        While the item has somebody else's open pull request, the close stays stored and nothing is
        asked.
      - **What the save does to the file as it stands** (*A save over a changed record drops no
        close* and *A save over a changed record keeps the earlier search mark*): other roles and
        other processes write this file too, so build the new content from what the file holds at
        the save, and again from the newer content where another process writes first, as
        `updateDiscoveryState` and `settle` (`src/discovery.ts`) do in the change
        `structured-failure-record`. Compare the role's closes and marks and its sources' watermarks
        in the file with what the cycle read at its start. Where they are the same, write the
        cycle's own. Where they differ, or that read got no answer, write the union of the file's
        closes and the cycle's, and for each repository the earlier of the two marks, or the only
        one there is. Whether or not the file has changed, save the watermarks as `settle` in the
        change `structured-failure-record` does, which leaves the watermark of a source whose query
        failed as the file holds it. Leave every other role's entries, and the record of each
        repository that the visibility reads left out, as the file holds them too.
      - **A `--plan` preview** writes nothing to the record.
      - **A run with `--since`** makes no search, reads no stored close and writes nothing to the
        record. `src/loop.ts` already skips the watermarks for it (`sinceDays`). It still applies 1.1 to each
        item it considers, so an unanswered close there is asked about and the item is not worked.
        Where that question fails to post, nothing new is stored for it.
      - **A run with `--claim`** runs no cycle, so it makes no search and never reaches the save.

      Most cycles make one request per repository, besides the visibility reads

## 2. Asking, and deferring

- [ ] 2.1 The first time a close is found, post the question on the item. **Post this text exactly;
      review may reword it:**

      ```
      **<role>**'s pull request <ref> was closed without being merged, so **<role>** has stopped
      working on this. Should it try a different approach?
      - A reply here from someone with write access has **<role>** work on this again, if it
        fits the role.
      - Anyone who can add labels here can add `igor:<role>`, after removing it if it is already
        there, and **<role>** starts work whether or not this fits the role.
      - Closing this issue drops it.
      ```

      That text is for an item that a source's query returned this cycle. *The question offers only
      an answer the Igor would see* gives every other item one of the next two texts, in place of
      the one above. A query that failed this cycle returned nothing. **Post each exactly; review
      may reword it.** Where a source names the item's repository:

      ```
      **<role>**'s pull request <ref> was closed without being merged, so **<role>** has stopped
      working on this. Should it try a different approach? A reply here won't restart the work, because
      **<role>** doesn't watch this issue for replies. Instead:
      - Anyone who can add labels here can add `igor:<role>`, after removing it if it is already
        there, and **<role>** starts work whether or not this fits the role.
      - Closing this issue drops it.
      ```

      Where no source names it, `<item>` being the item's id, such as `github:acme/api#12`:

      ```
      **<role>**'s pull request <ref> was closed without being merged, so **<role>** has stopped
      working on this. Should it try a different approach? A reply or a label here won't restart the
      work, because **<role>** doesn't watch this issue. Instead:
      - Whoever runs **<role>** can have it work on this again with
        `igor run <role> --claim <item>`.
      - Closing this issue drops it.
      ```

      Whether a query returned the item is read from the results of the sources' own queries, never
      from the search for items with the Igor's label (`findDirected` in `src/loop.ts`) or from a
      stored close.

- [ ] 2.2 Read the deferral from the item's own comments, not from `deferred.json`: the item is
      deferred while nothing on the item answers after the close of the Igor's pull request,
      and the question is posted only where the Igor has not asked about that pull
      request since that close and nothing has answered. A pruned or lost record then changes nothing
- [ ] 2.3 A hand-over made before the close does not start work: the Igor asks its
      question instead. A person who, after the close, removes the Igor's `igor:<role>` label
      and adds it again answers the deferral, whether or not the question is posted yet, and
      the question is then not posted. The removal is a stop and answers nothing (task 3.2); the
      addition is a new hand-over made after the close, so it starts work as *A hand-over from
      before a close does not restart a closed pull request's item* allows. Make no
      permission read for a hand-over, whether it follows a close or is on a handed-back item
- [ ] 2.4 *A run opens its pull request on a new branch*: every run that opens a pull request for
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

- [ ] 2.5 Where the work in flight is the Igor's own pull request, the waiting notice
      (`inFlightNotice` in `src/claiming.ts`) says what a close does, worded so; review may reword
      it:

      ```
      **<role>** was asked to take this, but its own pull request <ref> is already open for it. **<role>** takes this up once <ref> is merged, if this is still open then. If <ref> is closed without being merged, **<role>** asks here what that meant instead.
      ```

      Test: *Handed over while the Igor's own pull request is open*

- [ ] 2.6 *A run of `igor run --claim` answers its item's close* and *Two kinds of `igor run
      --claim` runs answer no close*: `igor run --claim` (`src/cli.ts`) claims the item without
      looking for an unanswered close. Wherever the Igor reads whether something answered a close,
      count its own claim comment, the one that holds `CLAIM_MARKER` (`src/claiming.ts`), posted
      after the close unless a stop of that run followed it: a stop receipt (`RECEIPT_MARKER`), or
      somebody other than the Igor removing the Igor's label while the run was at work. The claim
      need not show that `--claim` made it. A cycle claims an item only after something else has
      answered the close, so its claim counts too and changes nothing. The claim of a catch-up holds
      `CATCH_UP_MARKER` instead and answers nothing. The run stores nothing about the close. A cycle
      that finds the claim asks nothing. A stop can cancel the answer while the run is at work, so
      until the run has ended the cycle keeps the close stored. The run has ended once the item no
      longer carries the Igor's label, which a run takes off when it hands the item back or fails,
      or once the Igor's new pull request for the item is open. The cycle then drops the close,
      unless a stop ended the run

## 3. Who answers a deferral

- [ ] 3.1 A reply answers only where it is not a stop (a reply telling the Igor to stand down,
      `work-claiming`), its author is not a bot account (REST
      `user.type` `Bot`, GraphQL `__typename` `Bot`, as `directed-interaction`'s task 2.7 reads
      it), and the
      permission read that the change `directed-interaction`, built first, provides (`surface-adapter`'s *A tracker adapter reads
      whether a party may write to a repository*) reports write access. A failed read is neither an
      answer nor the lack of one: task 3.5 has the item wait
- [ ] 3.2 An edit answers only where a record names a writer as its editor: GraphQL's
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
      Igor's own label is a stop (`work-claiming`), which answers nothing. A `LabeledEvent` by which
      a person adds the Igor's own label is a hand-over, which task 2.3 covers and this task does not
- [ ] 3.3 Apply 3.1 and 3.2 to every deferral: the item's deferral after a close (section 2),
      and a deferral after a handoff, which `src/deferred.ts` records in `deferred.json`
- [ ] 3.4 In `composeHandoff` (`src/handoff.ts`), end the reason with this sentence where the handoff
      defers the item and the run did not start from a person's label. **Post this text exactly;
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
        try again next cycle" where all three hold: the run did not start from a person's label, it
        published nothing, and the message names no cure key. A run can hold a cure key and still
        meet the third, when it fails on something else, such as releasing its claim, and the
        message names only that failure. Where one does not hold, the present wording stays, which
        already never says "It will not retry".
      - **A catch-up,** a run that brings the Igor's own pull request up to date, never counts as
        started from a person's label, even where the item carries one. Where it defers the item,
        its handoff's reason ends with the whole sentence in the block above

- [ ] 3.5 *An answer that could not be read is looked for again*, *An answer that could not be read
      keeps a carried item carried* and *An answer that could not be read starts nothing*: where no
      answer was found and a read that could have shown one failed (the item's comments, its edit
      history or events, or a commenter's or editor's permission), skip the item with `held: true`,
      as `dropStopped` in `src/loop.ts` does for comments it cannot read, so the source's watermark
      stays below it. `dropDeferred` works an item whose comments it cannot read; change that. Set
      `held` on an item discovery returned as new since the watermark, which keeps the watermark
      below it. Set it too on an item that the change `structured-failure-record` carries by its id
      because its triage call failed. There `held` only keeps the item carried, since that change's
      save stops carrying an item skipped without it, and never holds the watermark for a carried
      one. An item that only a stored close brought in needs no `held`, since that close brings it
      in again next cycle. Its last update can be older than the watermark, so holding the watermark
      for it would move the watermark back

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
      [#31](https://github.com/adamstallard/igor-throwaway-tests/issues/31)). Task 1.5 is the
      trigger this result calls for

- [x] 4.2 Close ten unmerged pull requests and poll task 1.5's listing of closed pull requests,
      sorted by update time, to measure how long after each `closed_at` the close appears in it.
      Each appeared 0.69 to 2.07 seconds after, upper bounds given a poll every 2 seconds and a
      `closed_at` truncated to the second, with `updated_at` equal to `closed_at`. GitHub's issue
      search, which 1.5 does not use, trailed by up to 6.90 seconds (measured 2026-12-05,
      igor-throwaway-tests #36 to #45). These delays are far inside the 150 seconds of task 1.5

## 5. Tests

Each test carries `@scenario <capability>: <Scenario name>` for each scenario it checks.

- [ ] 5.1 A closed, unmerged Igor pull request defers its item and posts the question once, and
      a lost record neither restarts it nor asks again
- [ ] 5.2 A writer's answer restarts it although the close is still linked, the restarted run
      publishes on a new branch, and after a second close, of another pull request or of the same
      one reopened, the Igor asks again
- [ ] 5.3 A merged one, one opened by somebody else, one on an item another party holds, and one
      on an item with somebody else's open pull request, do nothing; a cycle with no seat to pay for triage posts no question
      and a failed post is retried
- [ ] 5.4 A reply from someone without write access or from a bot, and a writer's stop, leave any
      deferral in place; a writer's reply lifts it, and an item outside
      the role's lane is then still skipped by triage
- [ ] 5.5 An edit by an item's own author without write access, by a bot, or one no record
      attributes, leaves any deferral in place; one by a writer lifts it
- [ ] 5.6 Closing the item removes it from discovery, and nothing is asked
- [ ] 5.7 A label added while the Igor's pull request was open does not restart the item once that
      pull request closes unmerged; a person who removes the label and adds it again
      after the close restarts the item, before or after the question, with or without write
      access, and the stored close is then dropped (1.5). On an item handed back with no close, a label added
      by someone without write access starts work too
- [ ] 5.8 A question that fails to post every cycle does not stop the search's mark from moving, and
      its item is still considered. A search with no mark stored finds only closes within the
      look-back window, not an older one commented on since. A first search that saw no closed pull
      request stores the start of the look-back window as the mark. A search that fails partway, or
      during which a closed pull request was reopened, leaves the mark as it was. Where an update
      makes an item a candidate, the Igor finds on it a close from before the look-back window, and
      the question fails to post, a later cycle posts it. One write saves the marks, the closes and
      the watermarks, and where it fails, the next cycle finds the close again. Where another
      process saved a close after the cycle read the file, the cycle's save keeps that close. A
      cycle whose read of the file at its start got no answer keeps the closes in it and the earlier
      search mark. A close that such a save kept, although its question was posted, is dropped next
      cycle and not asked about again. A run with `--since` makes no search, asks about an
      unanswered close on an item it considers, and leaves the closes, the marks and the watermarks
      as they were, also where the question fails to post. Where redaction alters a repository's
      name, the next cycle still finds the repository's mark and closes. Two roles that search one
      repository keep separate marks
- [ ] 5.9 Both visibilities are read before each search, also where no query returned an item of the
      repository. A cycle does not search a repository whose candidates `visibility-guard` keeps the
      Igor from working or whose visibility read fails, and writes nothing about its closes. A
      repository no source names is searched in a cycle where a query returned an item of it. A stop
      holds the question back for as long as the stop holds; a close whose item was deleted or moved
      is dropped
- [ ] 5.10 A close on an item with somebody else's open pull request is asked about as soon as that
      pull request is closed without merging, and a close whose pull request is reopened before the question is posted is dropped
- [ ] 5.11 Where the handoff defers the item, it ends its reason with task 3.4's sentence, word for
      word, for each of these: a failed run and a run that found nothing to do, neither started from
      a person's label; and a catch-up that could not resolve a conflict, once on an item with a
      person's label and once without. The existing tests in `test/handoff.test.ts` and
      `test/loop.test.ts` that expect "It will not retry" all concern deferred items and
      runs not started from a person's label; they expect task 3.4's sentence instead. A failure that defers nothing, publishes nothing and names no cure key says
      "It will try again next cycle", where the run did not start from a person's label
- [ ] 5.12 Task 3.4 leaves the wording of these handoffs unchanged: that of a run started from a
      person's label, of a spent budget, of a failure whose message names a cure key, of a run that
      found nothing to do and recorded a cure key, and of a run that published its pull request and
      then could not finish. Where a run did not start from a person's label, task 3.4's
      sentence appears exactly where `shouldDefer` answers true, for every kind of reason, with and
      without a cure key

- [ ] 5.13 Where the name `branchFor` gives is taken, a run opens its pull request from the name with
      `-2`, and from `-3` where that is taken too. This holds whether a closed pull request's branch
      or one a failed run left has the name, and the older branch still points at its commit. A `422 Reference already exists`
      moves to the next name, and any other 422 fails the run. Where opening the pull request fails
      after the branch was created, the loop gets the name that was created. An item whose pull
      request was opened though the answer was lost is skipped as work in flight, also when it is
      handed over by label
- [ ] 5.14 A writer's reply whose permission read fails leaves the item unworked and unasked about,
      holds the source's watermark below it, and lifts the deferral in the next cycle whose read
      succeeds. Where another reply's author was read as a writer, the item goes through triage at
      once. A failed read of the item's comments, or of its edit history, does the same as a failed
      permission read. An item carried since its triage call failed is still carried after a cycle in
      which one of these reads fails, and the watermark does not move back for it

- [ ] 5.15 `igor run --claim` works an item whose close nobody has answered. A cycle that reads the
      item after the claim, while the run works or after it ended with a pull request, a handoff or
      a failure, posts no question about that close. It keeps a stored close while the run works and
      drops it once the run has ended. After a run that was stopped, the question is posted once the
      stop no longer holds, also where a cycle read the item while the run worked. After a run that
      ended before its claim comment was posted, and after a catch-up's claim, the close is still
      unanswered. A second close, made after the claim, is asked about

- [ ] 5.16 The question carries task 2.1's first text where a source's query returned the item that
      cycle, its second where none did, also where the query failed, and its third where no source
      names the item's repository either. An item that only the label search or a stored close
      brought in gets the second or the third. After the second text, the Igor's label, removed and
      added again, starts work. An item that leaves the query after the first text is asked nothing
      more, and a writer's reply on it starts no work, but the Igor's label, removed and added
      again, starts work

## 6. Docs

- [ ] 6.1 With the code, reword `docs/architecture.md`'s "until a reply or an edit answers it" and
      `README.md`'s "left quiet until somebody answers" to say a reply or an edit from someone with
      write access, or a person's hand-over
- [ ] 6.2 At archive, reword `work-triage`'s Purpose, which says an item handed back stays out
      until "answered by anyone", to say that a writer's reply or edit, or a
      person's hand-over, answers, and to name the deferral of an item whose
      Igor pull request was closed unmerged
- [ ] 6.3 In the commit that archives this change, move its `model/` directory to
      `openspec/specs/work-triage/model/`, where spec-check keeps a capability's models. Change
      `.github/workflows/tla-closed-pull-requests.yml` to match: its two `paths` lists, `MODEL` and its
      opening comment. In `openspec/specs/work-triage/decisions.md`, repoint each link to the model
