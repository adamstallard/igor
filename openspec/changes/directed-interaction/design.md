## Open Questions

### Whether U+200B keeps a copied `@` from notifying on Linear

Where the role claims on Linear, an issue a mention asks for is filed on Linear, and no `@` in
it may notify anybody. U+200B was measured only on GitHub; task 8.7b measures Linear before
filing there is built. If `@`, U+200B and a name still notifies on Linear, the fallback is to
write each copied `@` there as another character, such as the fullwidth `＠`. *Recommended:*
measure before any code files issues on Linear.

### Whether Linear finds an issue by a link in its description

Before filing, the Igor looks for an issue that already links the mention, so a mention read
again after its reply was lost files no second issue. That search was measured only on GitHub;
task 8.2c measures Linear. If Linear cannot find an issue by a link in its description, the
fallback keeps `work-claiming`'s rule that a check made before acting, not a record of handled
messages, prevents a duplicate; here the check is for the Igor's own reply linking the mention: the Igor posts its reply on GitHub first, saying it is filing an issue, then files it
and adds the link to the reply. A crash between the two leaves the mention answered and no issue
filed, which the person can see and ask again. *Recommended:* measure
before any code files issues on Linear.

### Whether update kinds other than a comment-only review show as late

The mentions source reads from 120 seconds before its watermark because a comment-only review's
update showed 10 to 12 seconds late. Approvals, reviews by someone other than the pull request's
author, line comments and comment edits were not measured; task 1.1 says to measure each once
before its code is written. If one lags longer, the fallback is a larger margin, ten times its
lag. *Recommended:* measure them before task 1.1 is built.

### Whether an installation token reads write access for every collaborator

The mentions source reads a mention's author's write access from `user.permissions.push` with
the role's App installation token. That token has read only an admin's permission so far; a
person's token returned `push: false` for a non-collaborator and HTTP 404 for a login that does
not exist. Task 2.0c is to read, with the installation token, a collaborator with write access
only and a non-collaborator. If the token cannot read such people, every read of their write
access fails, so each of their mentions is held and then released unanswered after 24 hours,
named in the cycle report; the fallback is to read the collaborator list instead. *Recommended:* measure before task 2.1 is
built.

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
