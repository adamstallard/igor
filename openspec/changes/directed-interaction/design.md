## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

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

### Whether a stop cancels a mention no run has started

With a watermark, a mention followed by a stop on its item, before any run started, is held while
the stop is in force, and answered once a go-ahead or the stop's cooldown lifts the stop. A
mentions source with no watermark cannot tell that mention from one whose run the stop ended, and a
mention whose run a stop ended counts as answered, so *A mentions source with no watermark finds
what still waits* drops both. So a source with a watermark answers such a mention, and one without
drops it. *Recommended:* keep the drop, since after a lost state branch the source cannot tell the
cases apart and rerunning stopped work is the costlier mistake; a person who still wants the answer
mentions the Igor again.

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
