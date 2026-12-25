# Redact every write to the state branch

## Why

The state branch is as visible as its repository, so on a public repository anyone can read
it. An error message can hold a token, or a URL with credentials in it, as when a git command
echoes its remote's URL, or when the message is the model provider's response. Without
credential redaction, every record that holds such a message carries it unredacted (#213).

## What Changes

- `task-execution` gains credential redaction: its requirements define the rule, require it
  on every state-branch write and every comment, title, body and commit message an Igor
  posts to a tracker or code host, and list the text credential redaction leaves as written, such as the contents of files.
