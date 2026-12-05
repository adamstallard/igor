## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access, or between two Igors
stopping and answering each other. Discord and Slack moderate participants directly: mute,
throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Unmeasured: a copied `@` written as `&#64;` notifies nobody

*A person with write access can have an Igor file an issue* needs each `@` copied into the issue
to notify nobody. Task 8.7a measures `&#64;` before filing is built. If it notifies, the Igor
writes each copied `@` followed by a zero-width space instead, and 8.7a measures that.
*Recommended:* nothing to decide; this is listed because filing waits on the measurement.
