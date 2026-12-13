## Open Questions

### Whether an installation token reads write access for every collaborator

The mentions source reads a mention's author's write access from `user.permissions.push` with
the role's App installation token. That token has read only an admin's permission so far; a
person's token returned `push: false` for a non-collaborator and HTTP 404 for a login that does
not exist. Task 2.0c is to read, with the installation token, a collaborator with write access
only and a non-collaborator. If the token cannot read such people, every read of their write
access fails, so each of their mentions is held and then released unanswered after 24 hours,
named in the cycle report; the fallback is to read the collaborator list instead. *Recommended:* measure before task 2.1 is
built.

## What measurement showed

- **The margin.** The design assumed GitHub lists every update kind within 12 seconds, as a
  comment-only review by the pull request's author was. On 2026-12-12, on a pull request one GitHub App opened, a second App's approval showed in `issues?since=` 14 seconds late, so the margin, ten times the longest lag rounded up, rose from 120 to 150 seconds. A comment
  edit reached `issues?since=` 4 seconds after the edit, stamped with the edit's own time, well
  inside 150 seconds. Each update kind
  was measured once, accurate to about 1.5 seconds either way.
- **Linear.** Two measurements on Linear were taken on 2026-12-12: whether a copied `@` in a
  Linear issue's description mentions anyone, and whether Linear's search finds an issue whose
  description links a request. Their results moved to
  [#251](https://github.com/adamstallard/igor/issues/251), with the rules for a role that claims
  on Linear that this change used to hold, for whoever adds a Linear adapter.
- **A transferred issue.** On 2026-12-13, issue 52 of igor-throwaway-tests, with one comment,
  was transferred to a second private throwaway repository, where it became issue 1. A REST read
  of the issue at its old address answered `301` with its new address. The issue's id and node id
  changed, and so did the comment's: its id went from 7665082775 to 7665084159 and its URL to the
  new repository, and the old comment id answered `404` in REST and resolved to nothing in
  GraphQL. The comment kept its author, body and `created_at`. Because the transfer kept those two fields, the source finds a transferred mention again by
  author and `created_at`, as *A mention whose item was transferred is answered where it went*
  requires.
- **An `@` inside code on GitHub.** A comment on PR 51 in igor-throwaway-tests naming an
  account only in an inline code span and in a fenced block left the pull request out of
  `issues?mentioned=` for that account, which lists every item where GitHub found a mention of it.
  So GitHub did not read either as a mention, and task 8.2's rule leaving an `@` in a reply's code
  as written holds.

## Known Limits

### A private repository's words reach the state branch in three records

On a public state branch, three records of this change carry a private repository's words. An
answering run's transcript goes to the state branch, as `task-execution` records every worker's,
and it carries the mention's words. A question record holds each question's and option's text. And
a mention waiting for the conversation share keeps its triage verdict in the execution log, and that
verdict may quote the mention; task 5.0 keeps that verdict only for such a mention, so that handing it on
again needs no second model call. The link rule of *A requested item records who asked and what
they said* covers none of the three: it puts a link in place of the words only in the requested
item's own record in the execution log. This closes when #220's implementation merges: its *Nothing from a private
repository is written to a public state branch* covers all three.

### A public reply's line check against a private issue comes with #216

*A reply built from a more private issue quotes none of its lines* uses the line check that #216
(`lore-search`) adds, which this change does not build. Until #216's implementation merges, a reply
built from an issue more private than the mention's repository, such as a public reply built from a
private issue, is not checked, and can quote it. #216's check compares a reply only with the
answers its `file-answer` step hands a run from a more private repository's lore. #216 itself must
widen the check to take such an issue's text and comments as a source too, which issue #204 lists
among what #216 owes; this change then passes the issue to that check.

### Lore more private than the item can reach a public reply

A reply on a public repository can repeat lore the worker was given, and `lore-firing` in force
filters lore by scope alone, the roles an entry applies to, with no check of how private the
entry's source is. This closes when #216's implementation merges: its *No entry reaches a run more visible than
its sources* withholds every lore entry, of any scope, from a run whose item's repository is
more visible than even one of the entry's sources.
