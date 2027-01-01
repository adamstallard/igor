Builds on: provenance-names-its-source (adamstallard/igor#100)

# Lore search

## Why

A worker may need a recorded lore entry that was not put in its context before it ran. The
inquisitor skill, run before an agent asks a person anything, also searches lore and the
`questions` branches where earlier questions and answers are logged. A worker holds no GitHub
credential and must not see entries outside its role's scope, so igor must run those searches for
it and publish what its run reports. A question about a secret, a vulnerability or a person must
stay off every public record.

## What Changes

- igor runs its workers' lore and questions-branch searches, publishes the citations, question
  files and lore entries a run reports, works no item again that a run met a sensitive question on
  and handed back, until a person releases it, and sets `IGOR_RUN` so the inquisitor skill knows it runs
  for an Igor.
