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

### Whether Linear finds an issue by a link in its description

Before filing, the Igor looks for an issue that already links the mention, so a mention read
again after its reply was lost files no second issue. That search was measured only on GitHub;
task 8.2c measures Linear. If Linear cannot find an issue by a link in its description, the
fallback is to record each issue filed on Linear for a mention in the execution log, which lives
on the state branch, and check that record; losing the state branch then loses the record, and a
duplicate issue is accepted. *Recommended:* measure
before any code files issues on Linear.
