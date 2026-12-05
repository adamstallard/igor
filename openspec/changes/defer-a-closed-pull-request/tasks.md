## 1. Finding the close

- [ ] 1.1 From the timeline `inFlightFrom` already walks (`src/github-adapter.ts`), recognise a
      pull request that is closed, unmerged, authored by the Igor's account, and on a branch whose
      name starts with the loop's branch prefix, the role and the item's number
      (`igor/<role>/<number>-`). Match that prefix, not the whole name `branchFor` gives, since
      `branchFor` takes its slug from the item's current title, which may have changed.
      Read every cross-reference, paging past the first 20 the query reads today. The first page
      comes with the timeline read triage already makes; each further page is a request of its
      own, made only for an item with more than 20 cross-references
- [ ] 1.2 Do this only for a candidate, after the skips for a closed item, for an item another
      party holds and for work in flight
- [ ] 1.3 Post the question without a claim, and not in a cycle where the budget gate, asked
      whether the role has a seat, names none. Until it
      is posted, the close alone keeps the item from being worked, and a failed post is retried
      on a later cycle
- [ ] 1.4 A merged pull request, or one opened by anybody else, is not a close
- [ ] 1.5 Each cycle, in each repository the role publishes to, list the closed pull requests
      the Igor's account opened on `igor/<role>/` branches, sorted by update time, newest first.
      The state branch holds, per role and repository, a recorded time T and a list of handled
      pull request numbers. Each API listing starts at the clock time L its request is made, and goes
      back to the first pull request updated more than 120 seconds before T. It keeps the
      unmerged ones closed after T minus 120 seconds that are not yet handled: not on the
      handled list, and with no question on their item (task 2.2). A close is handled once its
      question is posted, once a reply or edit that answers it follows the close, a
      writer's hand-over included (sections 2 and 3), or once triage found its item closed, held by someone else or with
      somebody else's open pull request, or found its item gone, as when it was deleted or moved
      to another repository; its number then joins the handled list. Once every
      kept close is handled, T becomes L, and the handled list keeps only pull requests closed
      after L minus 120 seconds; otherwise T stays and the list keeps every number. The 120
      seconds of overlap are there because GitHub can show a change only seconds after the time
      stamped on it: a review's `updated_at` appeared 10 to 12 seconds late (#252). A close
      lags less, at most about 2 seconds after its `closed_at` (task 4.2), so 120 seconds covers
      both with room to spare, and costs only a re-read of pull requests already handled.
      On GitHub the adapter links a pull request to its item by the item number in its branch
      name, as in 1.1. With no time recorded, as on a first run or after the record is lost, the list
      looks back over the window discovery uses on a first run (*A first run does not face the
      whole backlog*).
      A `--plan` preview writes no recorded time and adds nothing to the handled list. Add each
      kept pull request's item to the
      cycle's candidates whatever the watermark says. This is one request per repository per
      cycle, unless more pull requests changed than one page holds

## 2. Asking, and deferring

- [ ] 2.1 The first time a close is found, post the question on the item. **Post this text exactly;
      review may reword it:**

      ```
      **<role>**'s pull request <ref> was closed without being merged, so **<role>** has stopped
      working on this. Should it try a different approach? Someone with write access can reply
      here to restart its work, or close this issue to drop it.
      ```

- [ ] 2.2 Read the deferral from the item's own comments, not from `deferred.json`: the item is
      deferred while nothing on the item answers after the close of the Igor's pull request (task
      2.1), and the question is posted only where the Igor has not yet asked about that pull
      request and nothing has answered. A pruned or lost record then changes nothing
- [ ] 2.3 A hand-over made before the close does not start work: the Igor asks its
      question instead. A writer who, after the close, removes the Igor's `igor:<role>` label
      and adds it again answers the deferral, whether or not the question is posted yet, and
      the question is then not posted. The removal is a stop and answers nothing (task 3.2); the
      addition is a new hand-over made after the close, so it starts work as *A hand-over from
      before a close does not restart a closed pull request's item* allows
- [ ] 2.4 A restarted item opens its pull request on a branch the repository does not already
      hold, by adding `-2` to the name `branchFor` gives, or the lowest higher number free. Write
      that function here: the open change `follow-the-two-gate-workflow`, built after this one,
      names a taken branch the same way in *A branch name already taken gets a number* and reuses
      it
- [ ] 2.5 Two processes of the role can each post the question in the same cycle, since no
      claim separates them. When the Igor reads the item and finds more than one of its own
      questions about the same pull request, it deletes every one but the earliest

## 3. Who answers a deferral

- [ ] 3.1 A reply answers only where it is not a stop (a reply telling the Igor to stand down,
      `work-claiming`), its author is not a bot account (REST
      `user.type` `Bot`, GraphQL `__typename` `Bot`, as `directed-interaction`'s task 2.7 reads
      it), and the
      permission read that the change `directed-interaction`, built first, provides (`surface-adapter`'s *A tracker adapter reads
      whether a party may write to a repository*) reports write access. A failed read is no write access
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
      Igor's own label is a stop (`work-claiming`), which answers nothing
- [ ] 3.3 Apply 3.1 and 3.2 to every deferral: the item's deferral after a close (section 2),
      and a deferral after a handoff, which `src/deferred.ts` records in `deferred.json`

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
      igor-throwaway-tests #36 to #45). The 120-second overlap stays, as task 1.5 explains

## 5. Tests

Each test carries `@scenario <capability>: <Scenario name>` for each scenario it checks.

- [ ] 5.1 A closed, unmerged Igor pull request defers its item and posts the question once, and
      a lost record neither restarts it nor asks again
- [ ] 5.2 A writer's answer restarts it although the close is still linked, the restarted run
      publishes on a new branch, and a second close asks again
- [ ] 5.3 A merged one, one opened by somebody else, one on an item another party holds, and one
      on an item with somebody else's open pull request, do nothing; a cycle with no seat to pay for triage posts no question
      and a failed post is retried
- [ ] 5.4 A reply from someone without write access, from a bot, or whose permission read fails,
      and a writer's stop, leave any deferral in place; a writer's reply lifts it
- [ ] 5.5 An edit by an item's own author without write access, by a bot, or one no record
      attributes, leaves any deferral in place; one by a writer lifts it
- [ ] 5.6 Closing the item removes it from discovery, and nothing is asked
- [ ] 5.7 A label added while the Igor's pull request was open does not restart the item once that
      pull request closes unmerged; the label removed and added again by a writer after the
      close does, before or after the question, and the close then joins the handled list
- [ ] 5.8 Two of the Igor's questions about the same pull request leave one, the earliest

## 6. Docs

- [ ] 6.1 With the code, reword `docs/architecture.md`'s "until a reply or an edit answers it" to
      say a reply or an edit from someone with write access
- [ ] 6.2 At archive, reword `work-triage`'s Purpose, which says an item handed back stays out
      until "answered by anyone", to say a writer answers, and to name the deferral of an item whose
      Igor pull request was closed unmerged
- [ ] 6.3 Before archive, rewrite citations to requirements that changes archived earlier
      renamed or removed:
      - `seat-files` (#171) renames *The model stage does not run where no seat can pay for it*
        to *Triage's model call is made only where a seat can pay for it*. Change the citation
        in *The question about a closed pull request needs no claim* to the new name. #171 also
        drops the mode in which no seats are declared, so delete this change's scenario
        *Without declared seats the question is posted*, and drop "Where seats are declared,"
        from the requirement, which then always consults the gate
      - `one-process-per-role` (#242) copies the scenario "once that pull request closes, the
        label directs the Igor as for any hand-over" into *A claim that cannot be kept is given
        back, out loud*. Add that requirement to the list that *A hand-over from before a close
        does not restart a closed pull request's item* holds over, beside the three already
        there
