## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether one requester's answers are bounded

*Nothing limits the number of answers* forbids any count that limits answers. But
`docs/architecture.md`, as this change ships it, still lists among work not built "Cap requests
per requester per period, so one enthusiastic person cannot consume a seat", and #162 plans to
build that cap. A count per requester per period is such a count. *Recommended:* keep the
requirement, and bound one requester by spend instead: a requester may use at most a fraction of
`conversation_share` that the role file sets. That would replace the architecture bullet in this change, and #162's
item 1 would be reworded to match. The alternative is to narrow the requirement to allow a count
per requester.

### Whether an App installation token can read write access

Every authority rule rests on the collaborator permission endpoint. The evidence that it can be
read was gathered before #156 decided that every Igor on GitHub is a GitHub App, so with another
kind of token, and an endpoint may refuse an installation token that a person's token passes. Task 2.0 checks once that an installation
token can read it. If it cannot, every read fails and nobody can direct an Igor, and the read needs a new design
before task 2.1 is built.
*Recommended:* make that one call before task 2.1 is built.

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
