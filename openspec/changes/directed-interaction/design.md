## Open Questions

### What bounds a runaway exchange on GitHub

An exchange can keep going between an Igor and a person with write access. Discord and Slack, by
contrast, moderate participants directly: mute, throttle, roles. On GitHub, locking a conversation still lets anyone with write access comment, so
it restrains neither such a person nor an Igor, which has write access too; blocking an account
is drastic. `conversation_share` bounds what an exchange spends, and a stop ends one; nothing
bounds its noise. *Recommended:* nothing for now, since no requirement of this change waits on
the answer.

### Whether U+200B keeps a copied `@` from notifying on Linear

Where the role claims on Linear, an issue a mention asks for is filed on Linear, and no `@` in
it may notify anybody. U+200B was measured only on GitHub; task 8.7b measures Linear before
filing there is built. If `@`, U+200B and a name still notifies on Linear, the fallback is to
write each copied `@` there as another character, such as the fullwidth `＠`. *Recommended:*
measure before any code files issues on Linear.

### Whether a private repository's words may be copied into Linear

Where the role claims on Linear, a mention on a private GitHub repository may have the Igor file an
issue on Linear carrying what was asked. People in the Linear workspace may lack access to the
repository, so the copied words reach readers the repository keeps out. No requirement stops this.
*Recommended:* from a private repository, the Linear issue carries a link to the mention and who
asked, not the words. The other choices are to accept the copy, since the organization chose
Linear as its claiming tracker, or to file nothing from a private repository.
