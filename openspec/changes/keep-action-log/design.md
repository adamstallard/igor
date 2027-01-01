## Open Questions

Claude Code's session transcripts answer both questions, but the output stream that Igor reads has
been checked for only one failing shell command. Task 1.1 measures the rest.

1. **Does the stream mark a command that Claude Code moved to the background because it ran past
   its timeout?** In the transcripts, the result of such a call carries a `backgroundTaskId`. If
   the stream carries it too, the log will leave open whether such a call failed, as it does for a
   command that the worker started in the background. If the stream does not, the log cannot tell
   such a command from one that finished, and will say that the call did not fail.
2. **Does the stream flag every failed call with `is_error`?** The transcripts do. If the stream
   leaves the flag off a tool's failures, the log will leave open whether that tool's calls
   failed.
