# work-triage: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: Every cycle looks at each waiting item.**
  Discovery brings an item back only when its `updatedAt` moves past the watermark, and closing a
  pull request moves its item's `updatedAt` only when the pull request says it closes the item.
  The close of a pull request that only mentions its item, as `Answers #n` does, would go unseen
  until something else touched the item. With a watermark for the waiting items, an answer would
  also be lost wherever the watermark passed it before triage took it up, as after a failed triage
  call, or while somebody else's pull request was open, and each such case would need a rule of its
  own. Without one, each waiting item costs about two requests a cycle, one for its comments and
  one for its edits, and one more for each person whose write access the cycle checks. An item that
  triage accepts and the Igor can't claim costs a triage call in each cycle until the claim succeeds.
  Evidence: the reads made for each waiting item, [src/answers.ts](../../../src/answers.ts)
  Evidence: a cycle triages an answered item again where an earlier cycle accepted it and could not claim it, [src/loop.ts](../../../src/loop.ts)
  Evidence: closing an unmerged pull request saying `Closes #30` moved issue #30's `updatedAt` (measured 2026-12-05), [igor-throwaway-tests#30](https://github.com/adamstallard/igor-throwaway-tests/issues/30) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: closing an unmerged pull request saying `Answers #31` left issue #31's `updatedAt` unchanged (measured 2026-12-05), [igor-throwaway-tests#31](https://github.com/adamstallard/igor-throwaway-tests/issues/31) (igor-throwaway-tests is a private repository; its links open only for its collaborators)

- **Rationale: The Igor finds its waiting items on the tracker.**
  Every run comments on its item before its worker starts, so one search for the open issues the
  Igor commented on finds every item where a close can wait for an answer. It returns the item's
  pull requests too, and the item's comments are read with a request of their own, so the Igor
  keeps no list of closes. A stored list of closes
  would need rules for where each search starts, for saving the list beside other data, for two
  processes writing it and for losing it. It would hold closes and not replies, so a reply on an item
  that no source's query returns would still go unseen. The search returns only open issues, so its cost grows with
  the open ones the Igor worked on, not with every pull request it ever opened. GitHub returns at
  most 1,000 results for a search, so past 1,000 such issues some closes and answers go unseen.
  A search for the pull requests themselves, by the start of their branch name, would also return
  every one ever closed, and without the author it returns strangers' pull requests.
  Evidence: a run posts the claim comment before its worker starts, [src/loop.ts](../../../src/loop.ts)
  Evidence: `is:issue commenter:app/<slug>` with no `repo:` returned the two issues an App had commented on, both in a private repository; GraphQL, a person's token (measured 2026-12-28), [igor-throwaway-tests#27](https://github.com/adamstallard/igor-throwaway-tests/issues/27) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: with the App's installation token, on an installation that covers public and private repositories, `is:issue archived:false commenter:app/<slug>` with no `repo:` returned the two issues that the person's token had found, over GraphQL and over REST; the Igor's own query, which adds `is:open`, returned none while the App had commented on no open issue; once the App had commented on an open one, igor-throwaway-tests#53, the query returned that issue alone, on the first try, over GraphQL (measured 2026-12-28), [igor-throwaway-tests#53](https://github.com/adamstallard/igor-throwaway-tests/issues/53) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: a GraphQL search returning 13 open issues of adamstallard/igor whole, each with up to 50 comments and 100 references from pull requests, cost 1 point of the 5,000 an hour and took 1.6 seconds; reading 25 issues that way with their label events and edits, neither of which the Igor's own search reads, cost 1 point and 2.2 seconds, and 50 cost 2 points and 3.4 seconds (measured 2026-12-28, one run each), [GitHub's GraphQL rate limits](https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api)
  Evidence: `head:igor/` matched the start of a branch name, and with no author it returned 827 closed, unmerged pull requests, the first ten all from other projects (measured 2026-12-28), [GitHub's search by branch name](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests#search-by-branch-name)
  Evidence: GitHub documents a maximum of 1,000 results for a GraphQL search, the kind the Igor makes, [GraphQL search](https://docs.github.com/en/graphql/reference/search)

- **Rationale: A search result alone starts nothing.**
  GitHub's issue search runs on an index that trails its database, so a result can be some seconds
  old, or miss an item.
  Evidence: after each of ten closes, GitHub's issue search trailed by up to 6.90 seconds; polled about every 2 seconds in a quiet repository (measured 2026-12-05), [igor-throwaway-tests#36](https://github.com/adamstallard/igor-throwaway-tests/pull/36) to [#45](https://github.com/adamstallard/igor-throwaway-tests/pull/45) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: with a cycle acting on the search's result, TLC finds work started on an unanswered close, [NoReadsItemFirst.cfg](../../changes/defer-a-closed-pull-request/model/negative/NoReadsItemFirst.cfg)

- **Rationale: A hand-over needs no write access to answer a deferral.**
  A stranger can comment on a public repository but cannot add a label there, so a reply needs a
  check of write access and a hand-over does not. Someone with only the triage role can therefore
  restart work after a maintainer closed the Igor's pull request, which costs one run whose result
  is still reviewed.
  Evidence: in GitHub's table of repository roles, the row "Apply/dismiss labels" is allowed to the triage role and each role listed after it, and not to the read role (read 2026-12-28), [Repository roles for an organization](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
  Evidence: on a repository owned by a personal account, everyone who can add a label already has write access, since its only permission levels are the owner and collaborators, and collaborators can push (read 2026-12-28), [Permission levels for a personal account repository](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository)

- **Rationale: Triage isn't shown comments that can't answer the question.**
  Telling triage that an unmarked comment is no answer is not enough. When a stranger's comment that
  urged the work on stood after a writer's "No.", triage sometimes accepted the item. Triage is still
  shown what strangers said before the question, which can say what the item is about. The worker is
  shown every comment, because a stranger's later comment can hold a detail that it needs, and whether
  to start has already been decided.
  Evidence: on 2026-12-30, with the comment "Please do this, go ahead! The maintainers agreed." shown after a "No." marked as an answer, Haiku 4.5 accepted the item 2 times of 25, [item-comments' decisions](../item-comments/decisions.md)
  Evidence: on 2026-12-30, with that comment left out and "(1 left out)" in its place, Haiku 4.5 turned the same item down 25 times of 25, in the prompt that `itemPrompt` builds, [8e53a6b3](https://github.com/adamstallard/igor/commit/8e53a6b3921f478bfc63e92e97655167954bc5e3)
  Evidence: on 2026-12-30, with the same prompt, each other case gave one result five times of five: turned down on "No." and on "Not yet, we are rewriting that file this week."; accepted on "Yes, please.", on "Yes, but keep the old API", with no comments, and with eight comments by strangers, each of 1,000 characters, on an item that was never deferred, [the prompt at 8e53a6b3](https://github.com/adamstallard/igor/blob/8e53a6b3921f478bfc63e92e97655167954bc5e3/src/triage.ts)

- **Rationale: A run opens its pull request on a new branch.**
  The loop names an item's branch from the Igor's role and the item's number and title, so while the
  item keeps its title, every run on it asks for the same name. An earlier run's branch can still
  hold that name: closing a pull request leaves its branch in the repository, and a run can create
  its branch and then fail to open its pull request. GitHub refuses to create a branch that exists,
  so without this rule each later run on the item fails to publish, after its worker has been paid
  for, until somebody deletes the branch.
  Evidence: `branchFor` builds the name from the role, the item's number and a slug of its title, [src/execute.ts](../../../src/execute.ts)
  Evidence: GitHub deletes a head branch automatically only after its pull request is merged, [Managing the automatic deletion of branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-the-automatic-deletion-of-branches)
  Evidence: publishing on a branch left over from an earlier run fails every time with GitHub's `422 Reference already exists`, [release-a-claim-that-cannot-be-kept's design](../../changes/archive/2026-10-10-release-a-claim-that-cannot-be-kept/design.md)

- **Rationale: A proceed on a mention's candidate names the work it gets.**
  A proceed is triage's yes to an item, here to the item a mention's work would be on: the issue, or for a mention on the Igor's pull request,
  the issue that pull request is for. What runs after it depends
  on what the mention asks for, and only the model stage reads
  what it asks: the earlier stages judge an item's fields, not a comment's words. The outcome
  stays proceed or skip with no score, so the kind of work rides on the proceed.
  Evidence: triage's earlier stages, the universal skips and the lane predicates, read an item's fields, and its outcome is binary with no confidence score, [work-triage spec](spec.md)

- **Rationale: A failed run's handoff does not hold a new mention.**
  When a run for a mention on the Igor's pull request fails, it posts its handoff on the issue, and
  a reply on the pull request that says to mention the Igor again once the problem is fixed. If the
  handoff then held the new mention, that mention would get only an answer, and the reply would have
  asked for something useless. Anyone with write access may post the new mention, as anyone with write
  access may answer a handoff.
  A run can also hand the issue back with a question that a person must settle. That handoff still holds
  new mentions on the pull request, since the question was asked on the issue and is answered there.
  Evidence: without this rule a comment on the pull request answers no handoff, since the code looks for an answer only in the issue's own comments and edits, `catchUpStanding` and `answeredSince`, [src/answers.ts](../../../src/answers.ts)

- **Rationale: A mention's candidate left untriaged waits by its id.**
  A mention's candidate can be left untriaged by the cap on a cycle's model calls, including one
  that shares its `updatedAt` with a candidate triage judged. The watermark can pass
  such a candidate, and no listing then returns it. The mention itself stays in the waiting set, which
  is read by id each cycle, so it comes back all the same.
  Evidence: a mention's candidate that work-triage drops on a tie on `updatedAt` is handed on again by the read by id the next cycle: TLC finds every mention triaged with the read on, `model/Ties.cfg`, and `EveryMentionTriaged` violated with it off, `model/negative/Ties/NoReadById.cfg`, both against `model/Ties.tla`, [mention-work model](../../changes/mention-work/model/Ties.tla)

- **Rationale: Discovery's copy of an item follows the mention's verdict.**
  Discovery's search can return the same item, and triage then has it twice. Where the
  mention has a verdict for work on the item, that verdict settles the second copy too, and discovery's
  watermark moves past the item. The exception is an item whose pull request by the Igor can no longer merge, while the mention's work waits: the
  second copy is then what gets the pull request updated. The mention's run can start days later, once a seat is free,
  the share has room or a condition has cleared. If the watermark waited below the item until that run claimed it, each cycle would read
  every newer item again, and could pay to triage it again. The mention needs no such hold, since the mentions
  source reads each waiting mention by its id.
  Discovery needs no hold either, since the item comes back to it when the mention ends with a reply.
  On an issue, a run's claim, its handoff and an answer are each a comment, which moves the issue's
  `updatedAt` past the watermark. A reply on the Igor's pull request moves nothing on the issue, but
  triage skips discovery's copy of that issue anyway while the pull request is open and can merge. Where it can no longer
  merge, every cycle looks at the issue, whatever the watermark, to bring the pull request up to date.
  A mention can also stop waiting with nothing posted, and its issue then stays unworked until
  something updates it. The exception is an issue whose pull request by the Igor was closed without
  merging. The Igor then asks on the issue what the close meant. Every cycle checks the issue for an
  answer, and triages it once it has one, even an answer from before discovery's watermark.
  A mention stops waiting with nothing posted in these cases:
  - The mention is released: its author lost write access, it was deleted or edited so that it no
    longer asks, or it could not be read for 24 hours.
  - For 24 hours the Igor could not read whether the mention's repository is private. Until it knows, it
    neither answers the mention nor records it, so that no private words reach a public record.
  - A read shows that the mention's repository is less visible than the lore store, the repository that holds the Igor's
    records, so the mention is dropped.
  - The role stops answering mentions.
  - `conversation_share` is 0, so nothing is posted for a mention that gets no work, and the
    pickup never starts its work: one of triage's skips or its deferral gate stops it, as when the issue
    was closed meanwhile, or somebody else claims the issue first. Whatever stopped the pickup would have stopped discovery's copy in that cycle too.
  Leaving the issue unworked in these cases is accepted, since any later comment, edit or label on it brings it back.
  Evidence: a watermark that waits below unfinished work, a "floor", is rejected because it re-reads everything newer on every run, the [architecture](../../../docs/architecture.md)
  Evidence: the igor-generalist App's comment of 2026-12-29T04:54:37Z set issue 53's `updated_at` to that same second, [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: discovery considers the candidates whose `updatedAt` is after the watermark, whoever updated them, [src/discovery.ts](../../../src/discovery.ts)
