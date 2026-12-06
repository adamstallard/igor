## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether a mention whose run failed on the Igor's setup is answered later

When a run answering a mention fails on the Igor's setup, such as an unset seat token, the run
replies that it could not answer. That reply answers the mention, so no later run answers it. A
discovered item that fails the same way is never suppressed (`work-triage`), and a run that
fails on a spent seat budget is retried. *Recommended:* keep the reply as the answer: the person
learns the Igor could not help and can ask again once it is fixed, while retrying a setup fault
every cycle tells nobody anything. The alternative is to reply once and still retry the mention
once the fault is gone, which needs the mentions source to tell when the fault is gone.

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
