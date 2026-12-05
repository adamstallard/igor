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
      The state branch holds one recorded time per role and repository. The list stops at the
      first pull request updated before that time, and keeps the unmerged ones closed after it
      that have no question yet. Once every kept close has its question, the recorded time moves
      to this list's start; otherwise it stays. With no time recorded, the first list records its
      own start and keeps nothing, so a close from before the Igor's first search is never found.
      A `--plan` preview writes no recorded time. Take each
      kept pull request's item number from its branch name, as in 1.1, and add the item to the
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

      On a Linear item, the last sentence reads "Any workspace member except guests and apps can
      reply here to restart its work, or close this issue to drop it."

- [ ] 2.2 Read the deferral from the item's own comments, not from `deferred.json`: the item is
      deferred while the Igor's question naming that pull request has no answer after it, and
      the question is posted only where no such question exists. A pruned or lost record then
      changes nothing
- [ ] 2.3 A hand-over standing when the close is found does not start work: the Igor asks its
      question instead. A writer who removes the label and adds it again after the
      question answers the question. The removal is a stop and answers nothing (task 3.2); the
      addition is a new hand-over made after the question, so it starts work as *A hand-over
      from before a close does not restart a closed pull request's item* allows
- [ ] 2.4 A restarted item opens its pull request on a branch the repository does not already
      hold, by adding `-2` to the name `branchFor` gives, or the lowest higher number free. Write
      that function here: the open change `follow-the-two-gate-workflow`, built after this one,
      names a taken branch the same way in *A branch name already taken gets a number* and reuses
      it

## 3. Who answers a deferral

- [ ] 3.1 A reply answers only where it is not a stop, its author is not a bot account, and the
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
      A null editor or actor is an edit no record attributes. An `UnlabeledEvent` removing the
      Igor's own label is a stop (`work-claiming`), which answers nothing
- [ ] 3.3 On Linear, report the author of a reply or edit as having write access where that
      user's `guest` and `app` fields are both false, and attribute an edit by the `actor` of the
      issue's history entry. A failed read of the user, or one that returns no user, is no write
      access. No Linear adapter exists on `main`, so neither this task nor test 5.8 can be built
      yet; the change that adds a Linear adapter builds both
- [ ] 3.4 Apply 3.1 to 3.3 to the handed-back deferrals `src/deferred.ts` keeps, as well as to a
      close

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
      question does
- [ ] 5.8 On Linear, a reply or attributed edit from a workspace member who is neither a guest nor
      an app user answers a deferral, and one from a guest, an app user or a user the adapter
      cannot read does not

## 6. Docs

- [ ] 6.1 With the code, reword `docs/architecture.md`'s "until a reply or an edit answers it" to
      say a reply or an edit from someone with write access
