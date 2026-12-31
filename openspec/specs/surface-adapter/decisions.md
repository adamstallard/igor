# surface-adapter: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A tracker adapter reads whether a party may write to a repository.**
  The permission endpoint's `permission` string reports `admin` for an admin and `write` for a
  maintainer, so comparing it to `"write"` would exclude admins, who have the most authority.
  The adapter therefore reads `user.permissions.push`, which is true for an admin.
  The adapter asks with a GitHub App's installation token, and GitHub fills in the field for such a
  token too: `true` for a collaborator whose access is write and no higher, `false` for a
  non-collaborator.
  Evidence: measured against the live collaborator permission endpoint, [c8a9ac8](https://github.com/adamstallard/igor/commit/c8a9ac8)
  Evidence: two reads of the collaborator permission endpoint with the igor-generalist App's installation token: on 2026-12-19 a collaborator on adamstallard/shared-skills with only write access came back with `permission: write`, `role_name: write` and `user.permissions.push: true`, and on 2026-12-13 the non-collaborator `octocat` on adamstallard/igor-throwaway-tests came back with every entry of `user.permissions` false, [152e387](https://github.com/adamstallard/igor/commit/152e3871)
- **Rationale: A mention is found by reading the repositories, not by search.**
  GitHub's `mentions:` search qualifier takes a user, and an App's bot account is not one: a
  search for `mentions:<slug>[bot]` finds nothing. Whether `mentions:<slug>` finds people's
  mentions of an App with no user of that name was not measured; reading the repositories
  does not depend on it. A review edit moves its pull request's `updated_at`, and GraphQL's `lastEditedAt`
  gives the edit's time, which REST's review does not, so reading every review body on a pull request listed since the source's watermark finds a
  mention an edit added.
  Evidence: on 2026-12-20 an edit to a review's body on PR 11 of igor-throwaway-tests moved the pull request's `updated_at` to the edit's time, and `issues?since=` listed the pull request, [directed-interaction design](../../changes/directed-interaction/design.md)
  Evidence: on 2026-10-04 `mentions:dependabot[bot]` and `mentions:github-actions[bot]` returned 0 results, against 3.9 million for `mentions:dependabot`, [bdc3dd4](https://github.com/adamstallard/igor/commit/bdc3dd4); the qualifier is defined for a user, [GitHub's search documentation](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests#search-by-mention)
- **Rationale: A mention in italics or bold counts.**
  GitHub takes Markdown's marks out of a text before it looks for mentions. An underscore that opens
  italics is a mark, so once it is out the `@` starts a word. An underscore inside a word is no mark: it
  stays, and the `@` after it is part of that word. Nobody has measured what GitHub does with an
  underscore before the `@` that no other underscore closes; the adapter counts no mention there. The
  adapter only looks for a later underscore that can close italics, and doesn't check which one that
  underscore closes. So the Igor can answer a comment such as `_@name see _this_`, in which GitHub may
  show no mention.
  Evidence: a public bug report says that GitHub's Markdown API rendered `italics _@octocat_ here` with a link to the account, as a mention, [integry/propr#4407](https://github.com/integry/propr/issues/4407)
  Evidence: on 2026-12-13 GitHub read no mention in `a_@` followed by an account's name, [issue 57](https://github.com/adamstallard/igor-throwaway-tests/issues/57) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
- **Rationale: A read of a mention follows only a renamed repository's redirect.**
  A renamed repository keeps its id and redirects its old address, so a mention there is the same
  mention at a new path. Following that redirect keeps a waiting mention from failing every read
  for 24 hours and being released unanswered under `directed-interaction`'s *A waiting mention no
  run can answer is released*. A transferred issue's old address also redirects, but to another
  repository, which may have other readers and another role, so the mention is no longer where it
  waited, whether it sits in the issue's body or in a comment, whose id the transfer changes.
  Evidence: GitHub redirects all of a renamed repository's existing information, issues included, to its new name, [GitHub docs](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)
  Evidence: on 2026-12-31, reading the comments of `denoland/deno_std`, the old name of a public repository renamed `denoland/std`, returned links under the new name, and a comment had the same id whichever name it was read by, [a comment read so](https://github.com/denoland/std/issues/1#issuecomment-438697548)
  Evidence: GitHub's REST API may answer any request with a redirect, a `301` meaning permanent, [GitHub docs](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api#follow-redirects)
  Evidence: on 2026-12-13 a REST read of a transferred issue at its old address answered `301` with its new one, and its comment got a new id and URL, [directed-interaction design](../../changes/directed-interaction/design.md)
- **Rationale: A reply or issue a tracker adapter posts notifies nobody.**
  Each `@` in a reply or an opened issue outside code is followed by U+200B, a zero-width space,
  so a mention's words that it repeats cannot make the Igor ping anybody. One rule serves both, so
  replies and issues cannot drift apart. An `@` inside a URL, or the first `@` in a
  word where a letter or digit comes before it, as in an email address, is left without U+200B: GitHub reads no mention there, and a
  U+200B would break a URL or address a reader copies. Writing `@` as `&#64;` does not work:
  it still mentions, since GitHub decodes the entity first. An `@` inside code is left as written,
  since GitHub does not read it as a mention there, so code the reply carries still works when
  copied.
  A backtick with no closing one opens no code, so the adapter's escaping still writes U+200B after an `@`
  that follows it. A package scope such as `@types/node` outside code gets U+200B, since it has the
  shape of a team mention, `@org/team`, which the adapter cannot tell from one. The cost is that a
  package name in prose carries a zero-width character, so a reader who copies it from the prose
  gets a name that does not resolve.
  Evidence: on 2026-12-05 in adamstallard/igor-throwaway-tests, `&#64;name` rendered a mention link and recorded a `mentioned` event, [issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23); `@`, U+200B and the name rendered as plain text with no `mentioned` event, [issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830); that form, posted by the igor-generalist App on issue 28, notified nobody, [issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28); the App's plain `@` on issue 27 notified within about 20 seconds, [issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: GFM reads a run of backticks that no later run of the same length closes as literal backticks, so it opens no code, [GFM spec, Code spans](https://github.github.com/gfm/#code-spans)
  Evidence: an `@` only inside an inline code span and a fenced block on PR 51 left the pull request out of `issues?mentioned=`, [directed-interaction design](../../changes/directed-interaction/design.md)
  Evidence: on 2026-12-13 in adamstallard/igor-throwaway-tests, the igor-generalist App opened issue 53 with `@`, U+200B and a name in its body, which recorded no `mentioned` event and notified nobody, and issue 54 with `@` and the name and no U+200B between them, which recorded a `mentioned` event and notified that account with reason `mention` about 20 seconds later (igor-throwaway-tests is a private repository; its links open only for its collaborators), [issue 53](https://github.com/adamstallard/igor-throwaway-tests/issues/53), [issue 54](https://github.com/adamstallard/igor-throwaway-tests/issues/54)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 56 of igor-throwaway-tests naming an account after an `@` only in a code span and a fenced block, which recorded no `mentioned` event and notified nobody, [issue 56](https://github.com/adamstallard/igor-throwaway-tests/issues/56) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 55 of igor-throwaway-tests naming a real GitHub account only in `https://example.com/@<name>/post` and in `build@<name>`, which recorded no `mentioned` event and notified nobody, [issue 55](https://github.com/adamstallard/igor-throwaway-tests/issues/55) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: on 2026-12-13 the igor-generalist App opened issue 57 of igor-throwaway-tests naming a real GitHub account right after each of `9@`, `cc.@`, `x-@` and `a_@`, so that a digit, `.`, `-` or `_` came just before the `@`; GitHub linked the names after `.` and `-` as mentions and recorded a `mentioned` event, and linked neither the name after `9@` nor the one after `a_@`, [issue 57](https://github.com/adamstallard/igor-throwaway-tests/issues/57) (igor-throwaway-tests is a private repository; its links open only for its collaborators)
  Evidence: GitHub mentions a team written `@org/team`, [GitHub's basic writing and formatting syntax](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#mentioning-people-and-teams)
