## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access, or between two Igors
stopping and answering each other. Discord and Slack moderate participants directly: mute,
throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### What a mention on GitHub may get where the role claims on another tracker

`work-claiming` lets an organization take its claims on Linear while its code is on GitHub. This
change's requirement *A mention narrows what an Igor may do* gives a mention work only where the
role takes its claims on the item's own tracker. So in such an organization, a mention on GitHub
never gets work. The Igor files no issue on Linear for it, though the chat path does for a chat
message, and it never acts on an option it offered (a lettered choice in a numbered question it
asked) on its own GitHub pull request. Mentions made on Linear itself are not covered either: the
mentions source and the permission read work on repositories, which a Linear issue does not
have. *Recommended:* state the mentions source as GitHub-only for now, and widen that
requirement so a mention on GitHub may have the Igor file an issue on the claiming tracker, as a
chat message can. Acting on an option would still need the role to claim on GitHub.
