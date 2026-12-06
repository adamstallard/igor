## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether a role ahead of pace holds its mentions

`budget-pacing`, an open change, has a role decline new work while it has spent more than its
pace line allows so far, which it calls working as intended: the role waits for the line to
catch up. This change's pause requirement, *A mention waiting while its role is paused is told
so*, holds mentions for any rule that stops new runs other than a spent seat or `budget_share`.
Once pacing lands, a mention made while the role is ahead of pace would be held and its author
told the role is paused, describing an expected wait as a pause. *Recommended:* exclude pacing
from the pause requirement and answer mentions while ahead of pace, since an answer's spend is
already bounded by `conversation_share`. The exclusion goes in that requirement, written by
whichever of the two changes archives second, since only then are both rules in the specs.

### Whether a role that claims on Linear asks numbered questions

A role that claims on Linear opens its pull requests on GitHub. An option chosen there gets only
an answer, since work needs the role to claim on the mentioned item's own tracker, and this role
claims on Linear. So any numbered question it asks invites a choice it must refuse.
*Recommended:* such a role asks none. Nothing needs this decided before task 8.2b builds a Linear
adapter, since no role can claim on Linear before then.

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

## Known Limits

### A private repository's mention words reach the state branch in a worker's transcript

An answering run's transcript goes to the state branch, as `task-execution` records every
worker's, and it carries the mention's words. On a public state branch, a private repository's
words then become public, though *A requested item records who asked and what they said* puts a
link in place of those words in the run's entry, its record in the execution log; the transcript
is a separate file that requirement does not cover. This closes when #220 archives: its *Nothing from a private
repository is written to a public state branch* covers the transcript.

### Lore more private than the item can reach a public reply

A reply on a public repository can repeat lore the worker was given, and `lore-firing` in force
filters lore by scope alone, the roles an entry applies to, with no check of how private the
entry's source is. This closes when #216 archives: its `lore-firing` requirements
withhold from every run any lore more private than the run's item.
