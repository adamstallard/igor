# directed-interaction: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: Authority to instruct is write access on the artifact.**
  A bot account's mention is ignored by the account's type, not by its permission read. The
  collaborator record reports an installed App's bot account as having no write access, yet the
  App writes through its installation, so the record says nothing about what the App can do.
  Ignoring bots also keeps one Igor from directing another through a mention. This stands until
  someone needs Igors to question each other.
  Evidence: on 2026-10-04 the collaborator permission endpoint on this repository returned `permission: none` and `push: false` for `dependabot[bot]` and `github-actions[bot]`, two installed Apps, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4)
  Evidence: #156 settles that on GitHub every Igor is a GitHub App, and rules out one Igor's review acting on another Igor's work, [#156](https://github.com/adamstallard/igor/pull/156)
- **Rationale: A run a mention starts ends with a reply.**
  This requirement puts the worker's answer in a reply on the item, and a reply on a public
  repository is public. A worker cannot be relied on not to repeat what it read, so a worker
  answering there must not be shown lore, the notes a role's lore store gives its runs, more
  private than the item. `lore-firing` keeps that guard for every run, a mention's run
  included, so this change adds no rule of its own on what a reply may carry.
  Evidence: a Linear item takes its work repository's visibility as a destination, and the Igor withholds every hit from a more private questions branch, [#216](https://github.com/adamstallard/igor/pull/216)
- **Rationale: An Igor learns it was addressed by being mentioned.**
  The mentions source reads from 120 seconds before its watermark, because GitHub lists a pull
  request's new update time some seconds after a review, stamped with the review's earlier time,
  so a read from the watermark exactly would pass over that review for good. 120 seconds is ten
  times the longest delay measured; the wide margin costs only re-reading two minutes of changes,
  of which the source drops by id each mention it handed on that is already answered.
  Evidence: on 2026-12-05 a comment-only review moved its pull request's `updated_at` in REST, GraphQL and search, but the new value showed 10 to 12 seconds after the review, stamped with the review's `submitted_at`, and `issues?since=` still left the pull request out 4 seconds after, [PR 35 in igor-throwaway-tests](https://github.com/adamstallard/igor-throwaway-tests/pull/35)
- **Rationale: A mention waiting for a seat is told when one returns.**
  The reply giving the hour a seat is back is posted even on an item a discovery query returns,
  as an exception to `work-triage`'s ban on commenting on a candidate while no seat has headroom.
  Without that exception, the ban would block the reply on every cycle for an item in the role's
  query and lane: triage cannot judge such an item without a seat, so it holds discovery's
  watermark below it and is a candidate again each cycle. The person who mentioned the Igor
  there would hear nothing until a seat was back and the reply no longer mattered.
  Evidence: a candidate left untriaged holds its source's watermark back, [work-triage spec](../work-triage/spec.md)
- **Rationale: A mention being answered counts as being acted on.**
  A failed run's reply counts as the mention's answer, so the mention stops being acted on once
  it is posted. A run that fails for any reason but a spent seat budget, such as an unset seat
  token, posts that reply, inviting the person to mention the Igor again once the fault is fixed;
  a new mention brings the retry. Retrying the first mention each cycle would fail silently while
  the fault lasts, and the person would never learn of it; retrying it once the fault is gone
  would need the mentions source to tell when that is. Only a spent seat budget is known to end
  on its own, at the seat's reset, so a run that failed on it posts nothing and is retried.
  An `igor run`'s run lock is a file on the host the run started on, so a serving process on
  another host cannot read it. The start record therefore names the run's id and host, and
  that process waits for the end record or for `task-execution`'s abandoned-tree threshold,
  which bounds how long an `igor run` may last: waiting
  forever would let a crashed run block the mention for good, and not waiting would answer a
  live run's mention twice.
  Evidence: each `igor run` holds a lock on its own file in Igor's state directory, [#174](https://github.com/adamstallard/igor/pull/174)
  Evidence: the abandoned-tree threshold is above the longest a worker's tree can be in use, [task-execution spec](../task-execution/spec.md)
  Evidence: a used-up seat's window resets so it can be spent again, [seat-budget spec](../seat-budget/spec.md)
  Evidence: decided on 2026-12-05 in the review of this change, [#140](https://github.com/adamstallard/igor/pull/140)
- **Rationale: A mention waiting while its role is paused is told so.**
  A condition stops a role because its fault would repeat on every item, and an answering run
  would repeat it too, so the mention waits. The one reply tells the person why nothing is
  coming and, where the condition names a cure, what would fix it; a second reply each cycle
  would only add noise to a thread nobody can unblock by waiting. Whatever else keeps the role
  from new work for a cycle, such as a pace check, holds back an answering run's spend the same
  way, so the mention waits for it too.
  Evidence: a condition stops its scope taking new items and says what would cure it, [stuck-conditions spec](../stuck-conditions/spec.md)
- **Rationale: A mention narrows what an Igor may do.**
  An assignee counts as a holder because `work-claiming`'s *An item someone else holds is not
  claimed* forbids claiming an item assigned to a person, while on GitHub an Igor's claim is its
  `igor:<role>` label, which names no person, so the requirement names "holds or is assigned"
  separately.
  Evidence: the in-force requirement, [work-claiming spec](../work-claiming/spec.md)
- **Rationale: An issue filed off GitHub from a private repository carries no words.**
  People in the claiming tracker's workspace may have no access to the repository, so copying a
  private repository's words there would show them to readers the repository keeps out. A link
  shows them only to whoever can open the mention.
  Evidence: a private repository's issues are visible only to people given access to it, [GitHub's repository visibility docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)
- **Rationale: An answer to a question the Igor asked may be acted on.**
  A reply chooses an option in a comment that mentions the Igor, not by ticking a checkbox in the
  description. Who ticked a box shows only in GraphQL's edit history, while the mentions source
  lists comments over REST, where each one names the author whose write access the Igor checks.
  A reply that chooses an option but mentions a different Igor gets only that Igor's answer,
  since it did not author the artifact; a person who wants that Igor's role to do the work opens
  an issue for that role, or asks for one to be filed. So no Igor acts on another Igor's artifact
  because a person chose one of its options.
  Evidence: GitHub reports who edited a description only through GraphQL's `userContentEdits`, [GitHub's GraphQL reference](https://docs.github.com/en/graphql/reference/interfaces#comment)
  Evidence: #156 settles that on GitHub every Igor is a GitHub App, and rules out one Igor's review acting on another Igor's work, [#156](https://github.com/adamstallard/igor/pull/156)
- **Rationale: A person with write access can have an Igor file an issue.**
  The issue goes in the item's own repository, so words from a private repository stay where only
  its collaborators can read them. Filing grants nothing, since a person with write access could
  open the issue themselves. Where the role claims on another tracker, the issue goes there
  instead, the tracker where `work-claiming` files a chat request's issue; from a private
  repository it then carries only a link, as the entry *An issue filed off GitHub from a private repository carries no words* explains. No `@` in the issue notifies anybody, which keeps the people a
  request names from being pinged by an issue they did not ask for. Each `@` is followed by
  U+200B, a zero-width space, rather than the copied words being wrapped in a code span, which a
  backtick or blank line in them would end early. Writing `@` as `&#64;` does not work either: it
  still mentions, since GitHub decodes the entity first. The accepted cost is that the hidden character copies with the text,
  so a literal search for `@name` misses the issue.
  Evidence: a private repository's issues are visible only to people given access to it, [GitHub's repository visibility docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility); write access includes opening issues, [GitHub's repository roles](https://docs.github.com/en/organizations/managing-user-access-to-your-organizations-repositories/managing-repository-roles/repository-roles-for-an-organization)
  Evidence: on 2026-12-05 in adamstallard/igor-throwaway-tests, `&#64;name` rendered a mention link and recorded a `mentioned` event, [issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23); `@`, U+200B and the name rendered as plain text with no `mentioned` event, [issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830); that form, posted by the igor-generalist App, notified nobody, whereas the App's plain `@` on issue 27 notified within about 20 seconds, [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28)
