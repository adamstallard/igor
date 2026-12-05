# Redact every write to the state branch

## Why

The state branch is as visible as its repository, so on a public repository anyone can read
it. An error message can quote a token, or a URL with credentials in it: a git command echoing
its remote, or a provider's response. Without credential redaction, every record on the branch
carries such text as it comes (#213).

## What Changes

- `task-execution` gains credential redaction: six requirements define the rule, and two more
  say where it runs: over every state-branch write and every comment, title, body and commit
  message an Igor posts to a tracker or code host, and nowhere else.
