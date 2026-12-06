## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether a held mention may be a stuck condition's probe

A condition clears only when, after a cooldown, its scope takes one probe item that does not
fail the same way (`stuck-conditions`). The mentions source holds every mention back while a
condition stops the role, so a role whose only incoming work is mentions never takes a probe,
the condition never clears, and its held mentions are never answered. *Recommended:* let the
first held mention be the probe once the cooldown has passed, since answering it tests the
fault as a discovered item would.

### Whether this change reverses #242's rule that `igor run` is not coordinated with a served role

#242's decision 3 says `igor run` is a dev tool, that the docs say not to point it at a served
role, and that nothing else coordinates the two; coordinating them is one of its non-goals. This
change does coordinate them, in three ways: a start record names the `igor run`'s host, a
serving process on another host waits for that run, and every run reads the mention's records
again before it starts. *Recommended:* keep this change's rules, and have #242 drop the
non-goal. Otherwise, when a person runs `igor run` for one mention on a served role, the mention
gets two replies, one from that run and one from the serving process.

### What happens to a mention that can no longer be answered

The watermark stays below a mention until it is answered. A mention on an item since deleted or
transferred, or in a repository since archived, or for a role whose App was removed, can never
be answered, so it pins the watermark for good and every later read covers everything since.
*Recommended:* when a reply fails because the item or repository can no longer take one, or the
role's App can no longer post there, write an end record marking the mention unanswerable, which stops it holding the watermark, and say
so in the cycle's report.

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
