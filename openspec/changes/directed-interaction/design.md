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

### Whether submitting a review moves a pull request's `updated_at`

Task 1.1 reads review bodies only on pull requests that the `issues` listing returns since the
watermark, which finds a new review only if submitting it moves the pull request's `updated_at`.
No pull request on hand had a review as its last event, so this was not measured. If a review
does not move it, the fallback is to list the reviews of every open pull request each cycle,
which costs one call per open pull request. *Recommended:* measure once before building task 1.1.

### Whether "@igor stop ..." with more words is a stop or a request

`work-claiming` reads "@igor-backend stop" as a stop, whatever follows, and this change never
reads a stop as a request. So "@igor-backend stop retrying on 500s, add backoff" stops the Igor
and gets no answer, and "@igor-backend go ahead, but rename X" on a stopped item only lifts the
stop. *Recommended:* keep the stop grammar as it is, since a stop must stay easy and fail safe,
and the stop receipt shows the person what happened so they can rephrase. The alternative is to
read a stop or a go-ahead as one only when nothing but punctuation follows its phrase, and any
longer comment as a request.
