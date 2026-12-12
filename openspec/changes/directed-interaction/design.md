## Open Questions

### Whether GitHub lists a comment edit's update late

The mentions source reads from 150 seconds before its watermark: ten times the longest delay
measured, 14 seconds for an approval to reach `issues?since=`, rounded up. A factor of ten leaves
room for delays longer than the few seen, at the cost of re-reading that much more. A comment
edit's delay was not measured. If it is over 15 seconds, a tenth of the margin, the margin would
need to be ten times that delay. *Recommended:* build task 1.1 with 150 seconds and measure an
edit's delay within that task, raising the margin only if the edit is slower.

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
  comment-only review by the pull request's author was. On 2026-12-12, on a pull request one GitHub App opened, a second App's approval showed in `issues?since=` 14 seconds late, so the margin rose from 120 to 150 seconds. Each
  update kind was measured once, accurate to about 1.5 seconds either way.
- **A copied `@` on Linear.** Linear turned a plain `@` and an account name in an issue's
  description, written through its API, into a user mention. U+200B after the `@` kept it plain
  text, so task 8.2's rule of writing U+200B after every `@` in a filed issue holds on Linear too.
- **Finding a filed issue on Linear.** Linear's `searchIssues`, and a filter on the description containing the link, found an issue by the GitHub comment link in its description, as a filed issue carries the link to its mention. Each found it on the first search, made 11 seconds after the issue was made; a sooner search was not tried. The Igor searches only when a later cycle reads the mention again, long after any filing.

## Known Limits

### A private repository's words reach the state branch in three records

On a public state branch, three records of this change carry a private repository's words. An
answering run's transcript goes to the state branch, as `task-execution` records every worker's,
and it carries the mention's words. A question record holds each question's and option's text. And
a mention waiting for the conversation share keeps its triage verdict in the execution log, which
may quote the mention; task 5.0 keeps that verdict only for such a mention, so that handing it on
again needs no second model call. The link rule of *A requested item records who asked and what
they said* covers none of the three: it puts a link in place of the words only in the requested
item's own record in the execution log. This closes when #220 archives: its *Nothing from a private
repository is written to a public state branch* covers all three.

### Lore more private than the item can reach a public reply

A reply on a public repository can repeat lore the worker was given, and `lore-firing` in force
filters lore by scope alone, the roles an entry applies to, with no check of how private the
entry's source is. This closes when #216 archives: its *No entry reaches a run more visible than
its sources* withholds every lore entry, of any scope, from a run whose item's repository is
more visible than even one of the entry's sources.
