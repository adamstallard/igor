## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access, or between two Igors
stopping and answering each other. Discord and Slack moderate participants directly: mute,
throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### What work a mention may get on the Igor's own two-phase pull request

The open change [#150](https://github.com/adamstallard/igor/pull/150), which archives after this
one, lets a role work each item in two phases: phase one opens a pull request holding only the
specification, and phase two, started only by an approving review, adds the code. A role sets
this as its `workflow`, `one-phase` or `two-phase`. This change's requirement *A mention narrows
what an Igor may do* lets a mention from someone with write access get work done on any open pull
request the Igor wrote. So a mention asking for code on a phase-one pull request would push code
there, starting phase two with no approval. *Recommended:* #150 adds that a mention on a two-phase
pull request neither starts phase two nor pushes code past phase one, and this change stays as it
is, so a one-phase role's pull request can still be revised on request.

### Whether a store reviewer without write access may direct an Igor by a mention

The lore store's configuration names `reviewers`, the people who review lore. This change counts
write access alone as authority to direct an Igor, as `docs/architecture.md` §5.4 says: an Igor
never exceeds the requester's own reach. #150's *Authority is read from the code host and fails
closed* also counts those store reviewers, so their approval starts phase two, whose code they
could not push themselves. *Recommended:* mentions keep write access alone, and #150 either drops
store reviewers or records why an approval differs from an instruction.
