## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether someone who mentions the Igor on an item the role would work is told when a seat returns

The reply giving the hour a seat returns waits for a cycle whose discovery does not return the
item, because `work-triage`'s scenario *Nothing is posted to an item nobody claimed* forbids
commenting on a candidate while no seat has headroom. But a candidate left untriaged holds its
source's watermark below it, so discovery returns it every cycle until a seat returns. A mention
on an item in the role's query and lane therefore never gets that reply, and waits in silence.
*Recommended:* amend that scenario in this change to except this reply. #171 also carries the
requirement that holds the scenario, so #171's copy would need the same exception. The
alternative is to accept the silence for items the role would work, which it works once a seat
returns.

### Whether a role that claims on Linear asks numbered questions

A role that claims on Linear has every artifact on GitHub, where a chosen option gets only an
answer, since work needs the role to claim on the mentioned item's own tracker, so its numbered questions invite choices it will always refuse. *Recommended:* such a role
asks none; settle it when a Linear adapter is built, since no role can claim on Linear before then.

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
