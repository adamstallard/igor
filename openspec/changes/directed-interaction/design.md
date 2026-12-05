## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access, or between two Igors
stopping and answering each other. Discord and Slack moderate participants directly: mute,
throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether a mention may push code onto the Igor's own phase-one pull request

The open change [#150](https://github.com/adamstallard/igor/pull/150), which archives after this
one, lets a role work each item in two phases: phase one opens a pull request holding only the
specification, and phase two, started only by an approving review, adds the code. A role sets
which it uses as its `workflow`, `one-phase` or `two-phase`. #150 already says no mention starts phase two.
But this change's requirement *A mention narrows what an Igor may do* lets a mention from someone
with write access get work done on any open pull request the Igor wrote, and nothing stops that
work from being code on a phase-one pull request. *Recommended:* #150 adds that a mention's work
on a phase-one pull request changes only the specification. Narrowing this change instead would
stop every role's pull request, a one-phase role's included, from being revised on request.

### Whether a mention that may only be answered goes through the lane and the model stage

*A requested candidate enters triage as an ordinary candidate* screens every mention by the
role's lane, and then by triage's model stage, whose verdict keeps an item only if it is in lane
and worth doing. Yet this change's scenarios answer a question on a person's pull request or on a closed
issue, which a typical lane, such as one requiring an `ai` label, excludes. So such a mention is
dropped with no reply. *Recommended:* a mention that may only be answered skips the lane and
the model stage, since an answer changes nothing; a mention that gets work is screened as now.

### Whether a store reviewer without write access may direct an Igor by a mention

The lore store's configuration names `reviewers`, the people who review lore. This change counts
write access alone as authority to direct an Igor, as `docs/architecture.md` §5.4 says: an Igor
never exceeds the requester's own reach. #150's *Authority is read from the code host and fails
closed* also counts those store reviewers, so their approval starts phase two, whose code they
could not push themselves. *Recommended:* mentions keep write access alone, and #150 either drops
store reviewers or records why an approval differs from an instruction.

### Unmeasured: a copied `@` written as `&#64;` notifies nobody

*A person with write access can have an Igor file an issue* needs each `@` copied into the issue
to notify nobody. Task 8.7a measures `&#64;` before filing is built. If it notifies, the Igor
writes each copied `@` followed by a zero-width space instead, and 8.7a measures that.
*Recommended:* nothing to decide; this is listed because filing waits on the measurement.
