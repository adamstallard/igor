## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### What a mention gets while its role is stopped by a condition or ahead of pace

A `stuck-conditions` condition, a fault counted from the handoffs an Igor posts, stops the role
or seat it covers from taking new items. `budget-pacing`'s pace check stops a role ahead of pace
for a cycle. Neither rule says whether a mention is held back with the watermark kept, answered
anyway, or told it waits. Answering anyway has a cost: an answer-only run takes no claim and
posts no handoff, so a seat failing on the condition's fault never builds up the handoffs the
condition is counted from, and each new mention starts another run that fails the same way.
*Recommended:* hold the mention back as a spent seat does and reply once, saying the role is
paused rather than giving an hour, since answering through a stopped role repeats the fault the
condition exists to stop.

### How a serving process on another host tells an `igor run` still holds a mention

A start record from an `igor run` blocks the mention while that run holds its run lock, a file
on the host the run started on. A serving process (`igor serve`, as #242's `role-process`
defines it) on another host cannot read that lock. Treating the record as held there means a
crashed `igor run` blocks the mention for good; treating it as gone means a live run's mention is
answered twice. *Recommended:* the start record names the run's id and host, and a serving
process on another host treats it as held until an end record appears or a set time has passed,
the longest an `igor run` may last, which this change would add as a constant.

### What keeps a reply on a public repository from carrying trusted context

A reply carries the worker's answer to the thread, and on a public repository anyone can read
it. A question from someone with write access, or a stranger's comment the worker reads, can
steer the worker into pasting lore from a private lore store or the role's instructions.
*Recommended:* where the item's repository is public, give the worker no lore from a private
store, for the reason a private repository's words are kept off a public state branch. A role's
instructions are written to be read on its own repositories, so they stay in the worker's
context.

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
