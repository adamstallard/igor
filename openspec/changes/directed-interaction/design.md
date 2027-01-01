## What measurement showed

Each entry names the requirements whose GitHub behaviour it measured. A requirement that rests on
GitHub behaviour no entry measured is listed under *Waiting* below.

- **The margin**, for *An Igor learns it was addressed by being mentioned*. The design assumed
  GitHub lists every update kind within 12 seconds, as it listed a comment-only review by the pull request's author. On 2026-12-12, on a pull request one GitHub App opened, a second App's
  approval showed in `issues?since=` 14 seconds late, so the margin, ten times the longest lag
  rounded up, rose from 120 to 150 seconds. A comment edit reached `issues?since=` 4 seconds
  after the edit, stamped with the edit's own time, well inside 150 seconds. Each update kind was
  measured once, accurate to about 1.5 seconds either way.
- **Searching for mentions of an App's bot account finds none, and searching for what an App opened finds those items**, for *A mention is
  found by reading the repositories, not by search* and *An Igor learns it was addressed by being
  mentioned*. On 2026-10-04 `mentions:dependabot[bot]` returned no results (`surface-adapter`'s
  decisions.md). On 2026-12-05 `repo:adamstallard/igor-throwaway-tests author:app/igor-generalist`
  returned the App's three issues and its pull request, so the repositories holding what the
  Igor opened are found by search (task 1.2e).
- **A review edit**, for *A mention is found by reading the repositories, not by search* and *An
  Igor learns it was addressed by being mentioned*. REST gives a review only `submitted_at`, so a
  review edit carries no time of its own. On 2026-12-20 a person with admin access edited, in
  GitHub's web interface, the body of review 6427796525, which the igor-generalist App had posted on PR 11 of
  igor-throwaway-tests at 02:30:17Z, to add an `@` mention. A read at 03:33:51Z showed
  the review's `lastEditedAt` at 03:33:19Z, where it had been null; the pull request's `updated_at`
  at 03:33:19Z in REST and GraphQL, where an earlier edit of its description had left 03:19:27Z;
  and `issues?state=all&since=2026-12-20T03:20:00Z` listing the pull request at 03:33:19Z. So a
  review edit moves its pull request's `updated_at` to the edit's time, and the source, which reads
  every review body on a pull request it lists, finds a mention the edit added. The edit recorded
  no new `mentioned` event, perhaps because the App's bot account had been mentioned on that pull
  request before; either way an added mention can record none, so the source reads no timeline
  events to find mentions.
- **What GitHub reports of a commit made on its website**, for *A commit GitHub committed is judged by
  its author*. A permission read of `web-flow` on adamstallard/igor gave `permission: read` and
  `push: false` on 2026-12-19, so the committer's access can't show that such a commit is trusted. On
  2026-12-30, over REST:
  - Commit 7d969cd6 in adamstallard/igor, a merge made on the website, had a person as `author`,
    `web-flow` as `committer`, and `commit.verification` with `verified: true` and `reason: valid`.
  - The listing of a pull request's commits gave the same for the five merges "Merge branch 'dev' into
    …", the message "Update branch" writes, in
    [home-assistant/core#200769](https://github.com/home-assistant/core/pull/200769),
    [#200763](https://github.com/home-assistant/core/pull/200763) and
    [#200740](https://github.com/home-assistant/core/pull/200740).
  - All 38 commits of 20 pull requests in cli/cli carried `verification` in that listing, so no second
    read is needed.
  - The commit of [cli/cli#15367](https://github.com/cli/cli/pull/15367) named `web-flow` as both
    `author` and `committer` with `verified: false` and `reason: unsigned`: anyone can write that
    committer into a commit.
  - Commits that agents made for a person, in
    [cli/cli#15432](https://github.com/cli/cli/pull/15432) (Copilot) and
    [vercel/next.js#104036](https://github.com/vercel/next.js/pull/104036) (v0), named the person as
    `author` and `web-flow` as `committer`, with a valid signature. Only a `Co-authored-by` line named
    the agent.
- **The permission read**, for *Authority to instruct is write access on the artifact*. The
  igor-generalist App's installation token read an admin on igor-throwaway-tests on 2026-12-05,
  as `permission: admin`; the non-collaborator `octocat` there on 2026-12-13, as `permission:
  none` with every entry of `user.permissions`, `push` included, `false`; and a collaborator with
  write access only on adamstallard/shared-skills on 2026-12-19, as `permission: write`, `role_name: write` and
  `user.permissions.push: true`. So the token reads `push` as `true` for write access and `false`
  without it; the admin read recorded only `permission`.
- **A transferred issue**, for *A waiting mention no run can answer is released*. On 2026-12-13,
  issue 52 of igor-throwaway-tests, with one comment, was transferred to a second private
  throwaway repository, where it became issue 1. A REST read of the issue at its old address
  answered `301` with its new address. The issue's id and node id changed, and so did the
  comment's: its id went from 7665082775 to 7665084159 and its URL to the new repository, and the
  old comment id answered `404` in REST and resolved to nothing in GraphQL. The comment kept its
  author, body and `created_at`. So a held mention whose issue was transferred fails every read,
  and is released after 24 hours, as any mention that cannot be read is. Answering where the
  issue went would mean following the redirect, finding the mention again by author and
  `created_at`, and reading its author's write access in a repository where that access can
  differ and where the App may not be installed. That path is not built. The mention's author is
  not told, since a reply would need the same path; where the role reads the new repository, the
  author can mention the Igor again there, though nothing prompts them to, and where it does not,
  the request is lost. The untold author and the lost request are accepted rather than build the path.
- **A deleted comment**, for *A waiting mention no run can answer is released*. On 2026-12-13 the
  igor-generalist App posted comment 7668357965 on issue 31 of igor-throwaway-tests and deleted
  it. Read by id with the App's installation token, REST
  `GET /repos/adamstallard/igor-throwaway-tests/issues/comments/7668357965` answered `404 Not Found`,
  and GraphQL `node(id: "IC_kwDOUZis-c8AAAAByRHbTQ")` returned `null` with a `NOT_FOUND` error. These
  are the answers the transferred issue's comment gave at its old id, so a deleted mention fails
  every read and is released after 24 hours, and the read cannot tell a deletion from a transfer.
- **How to write an `@` so that it notifies nobody**, for *A reply or issue a tracker adapter posts notifies nobody*. On
  2026-12-05, `&#64;name` still mentioned
  ([issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23)); `@`, U+200B, then
  the name rendered as plain text with no `mentioned` event
  ([issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830)),
  and posted by the igor-generalist App it notified nobody
  ([issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28)).
- **Where an `@` mentions someone**, for *A reply or issue a tracker adapter posts notifies nobody* and *A
  mention is found by reading the repositories, not by search*. On 2026-12-13, in issues the
  igor-generalist App opened in igor-throwaway-tests, GitHub read no mention in an `@` inside a
  URL or written right after a letter (both on issue 55), or right after a digit or `_` (issue
  57), and did mention an account written after `.` or `-` (issue 57). Each case was measured
  once. So the reply escaper leaves an `@` in a URL as written, and the first `@` of a word where it is
  right after a letter or digit. It adds U+200B to one after `_`, because in `_@alice_` GitHub reads
  the `_` as the start of italics, and mentions `alice`. The source's matcher counts
  an `@` after `.` or `-` as a mention, and one after a letter or digit as none. One after `_` it counts
  only where the `_` opens italics or bold.
- **An `@` inside code**, for *A reply or issue a tracker adapter posts notifies nobody*. A comment on PR 51 in
  igor-throwaway-tests naming an account only in an inline code span and in a fenced block left
  the pull request out of `issues?mentioned=` for that account, which lists every item where
  GitHub found a mention of it. So GitHub did not read either as a mention, and task 8.1's rule
  leaving an `@` in a reply's code as written holds.
- **Why the escaper uses no Markdown parser**, for *A reply or issue a tracker adapter posts notifies
  nobody*. On 2026-12-30 the code spans that micromark 4 finds were compared with those of cmark-gfm
  0.29.0.gfm.13, a build of GitHub's own library. They differ even on ordinary prose: in
  ``Use ``` to open a fence, then `npm i` and `@types/node`.`` micromark reads the last span as code,
  and cmark-gfm as text, where its `@` would notify. An escaper that used micromark, with a check
  added for each difference found, still let mentions through in shapes no check covered. So the
  escaper takes text for code or a URL only where task 8.1's plain rules on lines show it to be one.
  2,500,000 texts, put together at random from backticks, fences, lists, footnotes, links, tables,
  HTML, addresses and mentions, went through an escaper with those rules. cmark-gfm read no mention in
  what came out, and 737,000 of the texts still had an `@` with no U+200B.

  The cost is that the escaper adds a U+200B to some real code, which a reader who copies it gets too:
  - in a code span that is in a table, runs over two lines, or shares a paragraph with HTML or a link;
  - in a fence of tildes, in a quote, on a list marker's line or indented four spaces, and in all code
    after any of these fences;
  - in all code after an HTML tag or comment. A browser takes everything after a tag with an unclosed
    quote, such as `<p align='center>`, for part of the tag, blank lines and code included;
  - in all code after a paragraph that shows a tag in a code span and also holds a `[` or a `|`.
- **Which commits a pull request's head holds beyond the default branch**, for *An answer runs no
  commands on code from a fork or a bot*. Measured over REST on 2026-12-30:
  - [vercel/next.js#104036](https://github.com/vercel/next.js/pull/104036) is based on the branch of
    another pull request. Its commit listing gave its own 10 commits. `compare/canary...<head>`,
    `canary` being the default branch, gave those and 8 more, the base branch's.
  - `compare` gives each commit's `author`, `committer` and `commit.verification`, as the listing does.
  - `compare` gives 100 commits a page. Its pages gave all 283 commits that this change's branch held
    beyond `main`, the same set as `git rev-list`, and all 8,783 of cli/cli's `v2.0.0...trunk`. The
    pull request listing stops at 250.
  - For two longer ranges, vercel/next.js's `v13.0.0...canary` and NixOS/nixpkgs' `24.05...25.05`,
    `total_commits` was exactly 10,000 for both, and the pages ended there. So 10,000 is taken as the
    most GitHub counts, and a range with that count may hold more.
- **How GitHub times a line comment drafted before its review**, for *A mention's `updatedAt` is when
  its text last changed* and *An Igor learns it was addressed by being mentioned*. On 2026-12-30 comment
  [5054317011](https://github.com/rust-lang/rust/pull/168120#discussion_r5054317011) had the
  `created_at` 10:14:10Z, when it was drafted, and the `updated_at` 10:24:34Z, when its review was
  submitted. `pulls/168120/comments?since=` with 10:20:00Z listed it. So the source finds a mention
  however long before the review it was drafted. A stop in a line comment counts from its review's
  submission, since nobody could read it before.
- **What an Igor answers when asked if it is working**, for *An answer-only run is told whether work
  on its item is under way*. On 2026-12-29 Claude Sonnet 5, the model Igor's runs use by default, was
  asked "@igor-backend are you working on this?" with a draft of the answering prompt and no tools.
  "Before", the model saw the comments in which the Igor had claimed the item, and was told nothing
  about runs. "After", those were hidden and it got one of the two texts of task 3.3i.

  | Asked on | Right answer | Before, right | After, right |
  | --- | --- | --- | --- |
  | an issue, its run under way | yes | 5 of 5 | 5 of 5 |
  | an issue the Igor handed back | no | 5 of 5 | 5 of 5 |
  | (a) an issue whose run ended after opening a pull request | no | 0 of 5 | 15 of 15 |
  | (b) an issue whose pull request a run finished updating, a person's label left on | no | 0 of 5 | 15 of 15 |
  | the Igor's pull request, a run under way | yes | not tried | 5 of 5 |
  | the Igor's pull request, no run under way | no | not tried | 5 of 5 |

  In 5 of the 30 "After" answers for (a) and (b), the model wrongly added that no run had started
  yet. Six other wordings of the text for no run under way were tried on (a) and (b). With each, at
  least 3 of every 10 answers said that no run had started yet or promised to start the work.

*Waiting.* *A waiting mention no run can answer is released* assumes that reading a comment on a
deleted item by id fails; the rule releases on any failure, and only a deleted comment was
measured, since deleting an issue takes an administrator of the repository,
which the App is not. *A run a mention starts ends with a
reply* assumes that a reply on an archived repository fails, which GitHub documents and was not
measured. Each of those two rules acts on any failure, whatever error GitHub returns.
Under *An answer-only run reads for a stop once, just before posting*, a stop said during the run keeps it from posting only when the run reads for the stop at its end, which is acceptable
only if such runs are short. Task 3.3g measures how long they last once they exist. If the
longest outlasts `surface-adapter`'s claim checkpoint interval, at which a claimed run looks for a
`work-claiming` stop on its item, whoever does task 3.3g files an issue to have answer-only runs
also look for a stop at that interval.

## No mention is taken up before #220

An answering run's transcript carries the mention's words and its item's comments to the state branch, as `task-execution`
records every worker's, so text from a private repository could reach a state branch in a
public or internal one. No cycle takes up a mention before #220's code is in (task 10.1). #220's *Nothing from a private
repository is written to a public state branch* then keeps the text of any repository less
visible than the lore store out of what is written to the state branch, transcripts included.

## Known gap: a mention lost while there is no watermark

*A public store's mention of unknown visibility is kept off the state branch* has the next cycle read
such a mention again. In one case it doesn't, and the code does not handle that case. It needs a public or internal lore store, and a mentions source with no
watermark, as at a role's first start or after the state branch is lost. A cycle finds a mention but
can't read the visibility of the mention's repository, so it writes neither the mention nor a
watermark. The next cycle, still without a watermark, lists open items only, as *A mentions source with
no watermark finds what still waits* says. If the mention's item was closed in between, that cycle
doesn't find the mention: it goes unanswered, and no cycle report names it.

A fix would keep the mention itself in memory. For each such mention, the source already keeps there
the time at which the reads of its repository's visibility began to fail. With the mention beside that
time, the next cycle could read it by its id, as it reads a waiting one, and would need no listing to
find it. A restart in between would still lose the mention.

Writing a watermark just below the mention instead does not work. The next cycle then lists every
change since that watermark, which can be 30 days back, on closed items too. It then hands on old mentions
on those closed items, which the rule for a source with no watermark leaves unanswered on purpose.
