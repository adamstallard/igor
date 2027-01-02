# Role-keyed watermark

Builds on: structured-failure-record (adamstallard/igor#99)
Builds on: redact-state-branch (adamstallard/igor#217)

## Why

Every role in a destination shares one watermark per source, so an item that one role's lane rejects
falls behind the watermark, and no other role polling that source is offered it until something updates
it ([#104](https://github.com/adamstallard/igor/issues/104)).

## What Changes

- Each role keeps its own watermarks, and the ids of the items that its watermarks passed although their
  triage call failed, in a file of its own on the state branch, `discovery/<role>.json`.
