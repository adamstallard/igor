# surface-adapter: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A tracker adapter reads whether a party may write to a repository.**
  The permission endpoint's `permission` string reports `admin` for an admin and `write` for a
  maintainer, so comparing it to `"write"` would exclude admins, who have the most authority.
  The adapter therefore reads `user.permissions.push`, which is true for an admin.
  Evidence: measured against the live collaborator permission endpoint, [c8a9ac8](https://github.com/adamstallard/igor/commit/c8a9ac8)
  Evidence: on 2026-12-05 an App installation token read `permission: admin` from that endpoint for an admin, which shows an installation token can call the endpoint; `user.permissions.push` was not recorded then, [igor-throwaway-tests#29](https://github.com/adamstallard/igor-throwaway-tests/issues/29) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
- **Rationale: A mention is found by reading the repositories, not by search.**
  GitHub's `mentions:` search qualifier takes a user, and an App's bot account is not one: a
  search for `mentions:<slug>[bot]` finds nothing. Whether `mentions:<slug>` finds people's
  mentions of an App with no user of that name was not measured; reading the repositories
  does not depend on it.
  Evidence: on 2026-10-04 `mentions:dependabot[bot]` and `mentions:github-actions[bot]` returned 0 results, against 3.9 million for `mentions:dependabot`, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4); the qualifier is defined for a user, [GitHub's search documentation](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests#search-by-a-user-thats-mentioned-within-an-issue-or-pull-request)
- **Rationale: A reply or issue a tracker adapter posts notifies nobody.**
  Each `@` in a reply or an opened issue outside code is followed by U+200B, a zero-width space,
  so a mention's words that it repeats cannot make the Igor ping anybody. One rule serves both, so
  replies and issues cannot drift apart. An `@` inside a URL or right after a
  letter, digit or `_` is left without U+200B: GitHub reads no mention there, and a U+200B would
  break a URL or address a reader copies. Writing `@` as `&#64;` does not work:
  it still mentions, since GitHub decodes the entity first. An `@` inside code is left as written,
  since GitHub does not read it as a mention there, so code the reply carries still works when
  copied.
  Evidence: on 2026-12-05 in adamstallard/igor-throwaway-tests, `&#64;name` rendered a mention link and recorded a `mentioned` event, [issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23); `@`, U+200B and the name rendered as plain text with no `mentioned` event, [issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830); that form, posted by the igor-generalist App on issue 28, notified nobody, [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28); the App's plain `@` on issue 27 notified within about 20 seconds, [issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: an `@` only inside an inline code span and a fenced block on PR 51 left the pull request out of `issues?mentioned=`, [directed-interaction design](../../changes/directed-interaction/design.md)
- **Rationale: A tracker adapter opens an issue.**
  The adapter decodes each entity GitHub reads as `@` to `@`, then writes U+200B after each
  `@` outside code in an issue it opens, so that a name the issue quotes notifies nobody. Inside code,
  found as GitHub's Markdown finds it, an `@` stays as written, since GitHub reads no mention
  there, so code can be copied; a stray backtick opens no code, so it cannot shield a mention, and
  where the adapter cannot tell, it writes U+200B. An `@` inside a URL or right after a letter,
  digit or `_` also stays as written, so a reader can copy the URL or an address such as
  `git@github.com`; GitHub read none of these as a mention. An `@` after `.` or `-` gets U+200B,
  since GitHub did read those as mentions. A package scope such as `@types/node` outside code
  gets U+200B, since it has the shape of a team mention, `@org/team`, which the adapter cannot
  tell it from. The cost is that a package name in prose carries a zero-width character, so a
  reader who copies it from the prose gets a name that does not resolve.
  Evidence: on 2026-12-13 in adamstallard/igor-throwaway-tests, the igor-generalist App opened issue 53 with `@`, U+200B and a name in its body, which recorded no `mentioned` event and notified nobody, and issue 54 with the bare name, which recorded a `mentioned` event and notified that account with reason `mention` about 20 seconds later (igor-throwaway-tests is a private repository; its links open only for its collaborators), [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53), [issue 54](https://github.com/adamstallard/igor-throwaway-tests/issues/54)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 55 of igor-throwaway-tests naming an account only in `https://example.com/@<name>/post` and in `build@<name>`, which recorded no `mentioned` event and notified nobody, [issue 55](https://github.com/adamstallard/igor-throwaway-tests/issues/55)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 56 of igor-throwaway-tests naming an account after an `@` only in a code span and a fenced block, which recorded no `mentioned` event and notified nobody, [issue 56](https://github.com/adamstallard/igor-throwaway-tests/issues/56)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 57 of igor-throwaway-tests naming an account after `9@`, `cc.@`, `x-@` and `a_@`; GitHub linked the names after `.` and `-` as mentions and recorded a `mentioned` event, and linked neither of the others, [issue 57](https://github.com/adamstallard/igor-throwaway-tests/issues/57)
  Evidence: GitHub mentions a team written `@org/team`, [GitHub's basic writing and formatting syntax](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#mentioning-people-and-teams)
