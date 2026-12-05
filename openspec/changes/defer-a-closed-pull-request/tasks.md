## 1. Finding the close

- [ ] 1.1 From the timeline `inFlightFrom` already walks (`src/github-adapter.ts`), recognise a
      pull request that is closed, unmerged, authored by the Igor's account, and on a branch
      `branchFor` named for the item, with or without a suffix such as the number task 2.3 adds.
      Read every cross-reference, paging past the first 20 the query reads today
- [ ] 1.2 Do this only for a candidate, after the skips for a closed item, for an item another
      party holds and for work in flight
- [ ] 1.3 Post the question without a claim, and only in a cycle whose model stage runs. Until it
      is posted, the close alone keeps the item from being worked, and a failed post is retried
      on a later cycle
- [ ] 1.4 A merged pull request, or one opened by anybody else, is not a close

## 2. Asking, and deferring

- [ ] 2.1 The first time a close is found, post the question on the item. **Carried verbatim; may
      be reworded only with the owner's agreement:**

      ```
      **<role>**'s pull request <ref> was closed without being merged, so it has stopped working
      on this. Should it try a different approach, or leave it? Reply here to restart it.
      ```

- [ ] 2.2 Read the deferral from the item's own comments, not from `deferred.json`: the item is
      deferred while the Igor's question naming that pull request has no answer after it, and
      the question is posted only where no such question exists. A pruned or lost record then
      changes nothing
- [ ] 2.3 A restarted item opens its pull request on a branch the repository does not already
      hold, by adding `-2` to the name `branchFor` gives, or the lowest higher number free. Write
      that function here: the open change `follow-the-two-gate-workflow`, built after this one,
      names a taken branch the same way in *A branch name already taken gets a number* and reuses
      it

## 3. Who answers a deferral

- [ ] 3.1 A reply answers only where it is not a stop, its author is not a bot account, and the
      permission read that the change `directed-interaction`, built first, provides (`surface-adapter`'s *A tracker adapter reads
      whether a party may write to a repository*) reports write access. A failed read is no write access
- [ ] 3.2 An edit answers only where a record names a writer as its editor: `userContentEdits`'
      `editor` for the body, and the `actor` of `RenamedTitleEvent`, `LabeledEvent`,
      `UnlabeledEvent`, `AssignedEvent` and `UnassignedEvent` for the rest. Each carried its
      editor or actor when read on this repository's issues on 2026-12-05. A null editor or actor
      is an edit no record attributes
- [ ] 3.3 Apply 3.1 and 3.2 to the handed-back deferrals `src/deferred.ts` keeps, as well as to a
      close

## 4. Tests

Each test carries `@scenario work-triage: <Scenario name>` for each scenario it checks.

- [ ] 4.1 A closed, unmerged Igor pull request defers its item and posts the question once, and
      a lost record neither restarts it nor asks again
- [ ] 4.2 A writer's answer restarts it although the close is still linked, the restarted run
      publishes on a new branch, and a second close asks again
- [ ] 4.3 A merged one, one opened by somebody else, one on an item another party holds, and one
      on an item with somebody else's open pull request, do nothing; a cycle with no seat to pay for triage posts no question
      and a failed post is retried
- [ ] 4.4 A reply from someone without write access, from a bot, or whose permission read fails,
      and a writer's stop, leave any deferral in place; a writer's reply lifts it
- [ ] 4.5 An edit by an item's own author without write access, by a bot, or one no record
      attributes, leaves any deferral in place; one by a writer lifts it
- [ ] 4.6 Closing the item removes it from discovery, and nothing is asked

## 5. Docs

- [ ] 5.1 With the code, reword `docs/architecture.md`'s "until a reply or an edit answers it" to
      say a reply or an edit from someone with write access
